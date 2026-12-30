"""A small document store on SQLite, with the few MongoDB-style calls the API uses."""
from __future__ import annotations

import asyncio
import json
import re
import sqlite3
import threading
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any


_MISSING = object()

# Fields that identify one customer's records. Looking these up through an index keeps
# one request from loading every customer's documents into memory.
INDEXED_FIELDS = ("user_id", "email", "stripe_subscription_id", "session_id", "id")


class InvalidDocument(ValueError):
    """The document holds a number JSON cannot store, such as NaN or Infinity."""


class InvalidText(InvalidDocument):
    """Text holds half of a two-part character, which cannot be sent back to anyone."""


_HALF_CHARACTER = re.compile("[\ud800-\udfff]")


def _without_half_characters(value: Any) -> Any:
    if isinstance(value, str):
        return _HALF_CHARACTER.sub("\ufffd", value)
    if isinstance(value, list):
        return [_without_half_characters(item) for item in value]
    if isinstance(value, dict):
        return {_without_half_characters(key): _without_half_characters(item) for key, item in value.items()}
    return value


def _load(text: str) -> dict[str, Any]:
    """A stored document. Ones saved before half characters were refused are made readable."""
    document = json.loads(text)
    # They are written as \udxxx escapes, so most documents need no second look.
    return _without_half_characters(document) if "\\ud" in text else document


@dataclass
class InsertOneResult:
    inserted_id: str


@dataclass
class UpdateResult:
    matched_count: int = 0
    modified_count: int = 0
    upserted_id: str | None = None


@dataclass
class DeleteResult:
    deleted_count: int = 0


def _to_jsonable(value: Any) -> Any:
    """A copy that shares nothing with the original and holds only JSON types."""
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, (list, tuple, set)):
        return [_to_jsonable(item) for item in value]
    if isinstance(value, dict):
        return {str(key): _to_jsonable(item) for key, item in value.items()}
    return value


def _get_nested(document: dict[str, Any], dotted_key: str) -> Any:
    current: Any = document
    for part in dotted_key.split("."):
        if not isinstance(current, dict) or part not in current:
            return _MISSING
        current = current[part]
    return current


def _set_nested(document: dict[str, Any], dotted_key: str, value: Any) -> None:
    current = document
    *parents, last = dotted_key.split(".")
    for part in parents:
        if not isinstance(current.get(part), dict):
            current[part] = {}
        current = current[part]
    current[last] = _to_jsonable(value)


def _is_operator(value: Any) -> bool:
    return isinstance(value, dict) and any(str(key).startswith("$") for key in value)


def _match_operator(actual: Any, operator: str, expected: Any) -> bool:
    if operator == "$exists":
        return (actual is not _MISSING) is bool(expected)
    if operator == "$ne":
        return actual != expected
    if operator == "$ignore_case":
        return isinstance(actual, str) and actual.lower() == expected.lower()
    if actual is _MISSING or actual is None:
        return False
    if operator == "$gte":
        return actual >= expected
    if operator == "$lt":
        return actual < expected
    raise NotImplementedError(f"Unsupported query operator: {operator}")


def _matches(document: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, expected in query.items():
        actual = _get_nested(document, key)
        if _is_operator(expected):
            if not all(_match_operator(actual, operator, value) for operator, value in expected.items()):
                return False
        elif actual is _MISSING or actual != _to_jsonable(expected):
            return False
    return True


def _sort_key(document: dict[str, Any], field: str) -> tuple[int, Any]:
    # Records with no value count as the oldest.
    value = _get_nested(document, field)
    return (0, "") if value is _MISSING or value is None else (1, value)


def _apply_update(document: dict[str, Any], update: dict[str, Any], inserting: bool = False) -> dict[str, Any]:
    unknown = set(update) - {"$set", "$inc", "$push", "$setOnInsert"}
    if unknown:
        raise NotImplementedError(f"Unsupported update: {sorted(unknown)}")
    updated = _to_jsonable(document)
    if inserting:
        for key, value in update.get("$setOnInsert", {}).items():
            _set_nested(updated, key, value)
    for key, value in update.get("$set", {}).items():
        _set_nested(updated, key, value)
    for key, value in update.get("$inc", {}).items():
        current = _get_nested(updated, key)
        _set_nested(updated, key, value if current is _MISSING else current + value)
    for key, value in update.get("$push", {}).items():
        current = _get_nested(updated, key)
        _set_nested(updated, key, [*(current if isinstance(current, list) else []), value])
    return updated


def _document_from_query(query: dict[str, Any]) -> dict[str, Any]:
    document: dict[str, Any] = {}
    for key, value in query.items():
        if not _is_operator(value):
            _set_nested(document, key, value)
    return document


class AsyncSQLiteClient:
    def __init__(self, path: str):
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._connection = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.RLock()
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        with self._lock, self._connection:
            self._connection.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    database_name TEXT NOT NULL,
                    collection_name TEXT NOT NULL,
                    document_key TEXT NOT NULL,
                    document_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (database_name, collection_name, document_key)
                )
                """
            )
            # The primary key already covers this one, and every save had to update it too.
            self._connection.execute("DROP INDEX IF EXISTS idx_documents_collection")
            indexes = {field: f"json_extract(document_json, '$.{field}')" for field in INDEXED_FIELDS}
            indexes["email_ignore_case"] = f"lower({indexes['email']})"
            for name, expression in indexes.items():
                self._connection.execute(
                    f"""
                    CREATE INDEX IF NOT EXISTS idx_documents_{name}
                    ON documents (database_name, collection_name, {expression})
                    """
                )

    async def _run(self, func):
        """Run one complete read or change. It is saved whole, or not at all if anything fails."""
        def locked():
            with self._lock, self._connection:
                return func()

        return await asyncio.to_thread(locked)

    def __getitem__(self, database_name: str) -> "AsyncSQLiteDatabase":
        return AsyncSQLiteDatabase(self, database_name)

    def close(self) -> None:
        with self._lock:
            self._connection.close()


class AsyncSQLiteDatabase:
    def __init__(self, client: AsyncSQLiteClient, name: str):
        self.client = client
        self.name = name

    def __getitem__(self, collection_name: str) -> "AsyncSQLiteCollection":
        return AsyncSQLiteCollection(self.client, self.name, collection_name)

    async def stored_bytes(self, collection_names: tuple[str, ...], user_id: str) -> int:
        """How much one customer has stored. The JSON is plain ASCII, so characters are bytes."""
        marks = ",".join("?" * len(collection_names))

        def total():
            return self.client._connection.execute(
                f"SELECT COALESCE(SUM(LENGTH(document_json)), 0) FROM documents WHERE database_name = ? "
                f"AND collection_name IN ({marks}) AND json_extract(document_json, '$.user_id') = ?",
                (self.name, *collection_names, user_id),
            ).fetchone()[0]

        return await self.client._run(total)

    def __getattr__(self, collection_name: str) -> "AsyncSQLiteCollection":
        if collection_name.startswith("__"):
            raise AttributeError(collection_name)
        return self[collection_name]


class AsyncSQLiteCollection:
    """Methods that start with an underscore must run inside client._run, which holds the lock."""

    def __init__(self, client: AsyncSQLiteClient, database_name: str, collection_name: str):
        self.client = client
        self.database_name = database_name
        self.collection_name = collection_name

    def _find(self, query: dict[str, Any]) -> list[dict[str, Any]]:
        where = "database_name = ? AND collection_name = ?"
        params = [self.database_name, self.collection_name]
        for field in INDEXED_FIELDS:
            value = query.get(field)
            if isinstance(value, str):
                where += f" AND json_extract(document_json, '$.{field}') = ?"
                params.append(value)
        email = query.get("email")
        if _is_operator(email) and "$ignore_case" in email:
            where += " AND lower(json_extract(document_json, '$.email')) = lower(?)"
            params.append(email["$ignore_case"])
        rows = self.client._connection.execute(f"SELECT document_json FROM documents WHERE {where}", params)
        return [document for document in (_load(text) for (text,) in rows) if _matches(document, query)]

    def _write(self, document: dict[str, Any]) -> str:
        stored = _to_jsonable(document)
        key = str(stored.get("_id") or stored.get("id") or uuid.uuid4())
        stored.setdefault("_id", key)
        try:
            text = json.dumps(stored, sort_keys=True, separators=(",", ":"), allow_nan=False)
        except ValueError as error:
            raise InvalidDocument(str(error)) from error
        if "\\ud" in text and _without_half_characters(stored) != stored:
            raise InvalidText("half of a two-part character")
        self.client._connection.execute(
            """
            INSERT OR REPLACE INTO documents
            (database_name, collection_name, document_key, document_json, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (self.database_name, self.collection_name, key, text, datetime.now(timezone.utc).isoformat()),
        )
        return key

    def _delete(self, documents: list[dict[str, Any]]) -> DeleteResult:
        self.client._connection.executemany(
            "DELETE FROM documents WHERE database_name = ? AND collection_name = ? AND document_key = ?",
            [(self.database_name, self.collection_name, str(document["_id"])) for document in documents],
        )
        return DeleteResult(deleted_count=len(documents))

    async def insert_one(self, document: dict[str, Any]) -> InsertOneResult:
        return InsertOneResult(inserted_id=await self.client._run(lambda: self._write(document)))

    def find(self, query: dict[str, Any] | None = None, projection: dict[str, Any] | None = None) -> "AsyncSQLiteCursor":
        return AsyncSQLiteCursor(self, query or {}, projection or {})

    async def find_one(
        self,
        query: dict[str, Any],
        projection: dict[str, Any] | None = None,
        sort: list[tuple[str, int]] | None = None,
    ) -> dict[str, Any] | None:
        cursor = self.find(query, projection)
        for field, direction in sort or []:
            cursor.sort(field, direction)
        results = await cursor.to_list(1)
        return results[0] if results else None

    async def update_one(self, query: dict[str, Any], update: dict[str, Any], upsert: bool = False) -> UpdateResult:
        # Read, change and write under one lock, so simultaneous updates cannot erase each other.
        def update_document():
            document = next(iter(self._find(query)), None)
            if document is None:
                if not upsert:
                    return UpdateResult()
                return UpdateResult(upserted_id=self._write(
                    _apply_update({"_id": str(uuid.uuid4()), **_document_from_query(query)}, update, inserting=True)
                ))
            updated = _apply_update(document, update)
            if updated == document:
                return UpdateResult(matched_count=1)
            self._write(updated)
            return UpdateResult(matched_count=1, modified_count=1)

        return await self.client._run(update_document)

    async def delete_one(self, query: dict[str, Any]) -> DeleteResult:
        return await self.client._run(lambda: self._delete(self._find(query)[:1]))

    async def delete_many(self, query: dict[str, Any]) -> DeleteResult:
        return await self.client._run(lambda: self._delete(self._find(query)))

    async def keep_newest(self, query: dict[str, Any], keep: int) -> DeleteResult:
        """Delete all but the newest matching documents, so repeated saves cannot fill the disk."""
        def prune():
            newest_first = sorted(self._find(query), key=lambda item: _sort_key(item, "created_at"), reverse=True)
            return self._delete(newest_first[keep:])

        return await self.client._run(prune)

    async def count_documents(self, query: dict[str, Any]) -> int:
        return await self.client._run(lambda: len(self._find(query)))


class AsyncSQLiteCursor:
    def __init__(self, collection: AsyncSQLiteCollection, query: dict[str, Any], projection: dict[str, Any]):
        if any(projection.values()):
            raise NotImplementedError("Only leaving fields out is supported")
        self.collection = collection
        self.query = query
        self.left_out = list(projection)
        self._sorts: list[tuple[str, int]] = []

    def sort(self, field: str, direction: int = 1) -> "AsyncSQLiteCursor":
        self._sorts.append((field, direction))
        return self

    async def to_list(self, length: int | None = None) -> list[dict[str, Any]]:
        def load():
            documents = self.collection._find(self.query)
            for field, direction in reversed(self._sorts):
                documents.sort(key=lambda document: _sort_key(document, field), reverse=direction < 0)
            for document in documents[:length]:
                for field in self.left_out:
                    document.pop(field, None)
            return documents[:length]

        return await self.collection.client._run(load)
