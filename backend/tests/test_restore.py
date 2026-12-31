"""Local restore drill using synthetic records and a separate destination."""
import asyncio
import sqlite3

from sqlite_motor import AsyncSQLiteClient


def test_restore_consistent_snapshot(tmp_path):
    live, snapshot, restored = (tmp_path / name for name in ("live", "snapshot", "restored"))
    client = AsyncSQLiteClient(str(live))
    try:
        for owner in ("one", "two"):
            asyncio.run(client["app"].recipes.insert_one({"user_id": owner, "name": owner}))
        with sqlite3.connect(live) as source, sqlite3.connect(snapshot) as copy:
            source.backup(copy)
        asyncio.run(client["app"].recipes.insert_one({"user_id": "later"}))
    finally:
        client.close()

    with sqlite3.connect(snapshot) as source, sqlite3.connect(restored) as target:
        source.backup(target)
        assert target.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
    recovered = AsyncSQLiteClient(str(restored))
    try:
        recipes = recovered["app"].recipes
        for owner in ("one", "two"):
            assert asyncio.run(recipes.find_one({"user_id": owner}))["name"] == owner
        assert asyncio.run(recipes.find_one({"user_id": "later"})) is None
    finally:
        recovered.close()
