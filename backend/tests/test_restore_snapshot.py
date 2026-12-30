"""Rehearse a SQLite snapshot with synthetic records in a fresh database."""
import asyncio
import sqlite3
from contextlib import closing

from sqlite_motor import AsyncSQLiteClient


def test_snapshot_reopens_with_each_owners_plan(tmp_path):
    async def exercise():
        source = tmp_path / "source.db"
        target = tmp_path / "restored.db"
        client = AsyncSQLiteClient(str(source))
        try:
            for owner in ("one", "two"):
                await client["apollo"].plans.insert_one({"user_id": owner, "title": owner})
            with closing(sqlite3.connect(source)) as db, closing(sqlite3.connect(target)) as copy:
                db.backup(copy)
                assert copy.execute("PRAGMA integrity_check").fetchone() == ("ok",)
            await client["apollo"].plans.insert_one({"user_id": "later"})
        finally:
            client.close()
        restored = AsyncSQLiteClient(str(target))
        try:
            plans = restored["apollo"].plans
            for owner in ("one", "two"):
                assert (await plans.find_one({"user_id": owner}))["title"] == owner
            assert await plans.find_one({"user_id": "later"}) is None
        finally:
            restored.close()

    asyncio.run(exercise())
