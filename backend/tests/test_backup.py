"""The backup script: a sound copy while the app is saving, restored onto a fresh server."""
import re
import subprocess
import sys
import threading
from pathlib import Path

from fastapi.testclient import TestClient

import server
from sqlite_motor import AsyncSQLiteClient

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "backup_database.py"
ACCOUNT = {"email": "owner@example.com", "password": "taco-truck-1", "name": "Owner"}


def run(*arguments):
    return subprocess.run([sys.executable, str(SCRIPT), *map(str, arguments)], capture_output=True, text=True, timeout=60)


def start_server(path, monkeypatch):
    database = AsyncSQLiteClient(str(path))
    monkeypatch.setattr(server, "db", database["backup"])
    monkeypatch.setattr(server, "_failed_logins", {})
    return database, TestClient(server.app, base_url="https://testserver")


def test_a_backup_made_while_saving_restores_onto_a_fresh_server(tmp_path, monkeypatch):
    live, client = start_server(tmp_path / "live.sqlite3", monkeypatch)
    client.post("/api/auth/register", json=ACCOUNT)
    client.post("/api/permits", json={"name": "Before the backup", "category": "city"})

    stop = threading.Event()

    def keep_saving():
        while not stop.is_set():
            answer = client.post("/api/assessments", json={"progress": 1, "answers": {"a": "x" * 5_000}})
            assert answer.status_code == 200

    writer = threading.Thread(target=keep_saving)
    writer.start()
    try:
        made = [run(tmp_path / "live.sqlite3", "--dir", tmp_path / "backups") for _ in range(3)]
    finally:
        stop.set()
        writer.join()
    live.close()

    assert [result.returncode for result in made] == [0, 0, 0], [result.stderr for result in made]
    copies = sorted((tmp_path / "backups").iterdir())
    assert len(copies) == 3  # a new file each time
    printed = made[-1].stdout
    assert re.search(r"integrity ok, \d+ rows, SHA-256 [0-9a-f]{64}", printed)
    checked = run("--check", copies[-1])
    assert checked.returncode == 0 and checked.stdout == printed

    restored = tmp_path / "fresh-server" / "database.sqlite3"
    restored.parent.mkdir()
    restored.write_bytes(copies[-1].read_bytes())
    database, client = start_server(restored, monkeypatch)
    assert client.post("/api/auth/login", json=ACCOUNT).status_code == 200
    assert [permit["name"] for permit in client.get("/api/permits").json()] == ["Before the backup"]
    database.close()


def test_the_script_fails_loudly_and_creates_nothing_by_mistake(tmp_path):
    missing = run(tmp_path / "typo.sqlite3", "--dir", tmp_path / "backups")
    assert missing.returncode != 0 and "FAILED" in missing.stderr
    assert not (tmp_path / "typo.sqlite3").exists()
    assert not list(tmp_path.glob("backups/*"))

    damaged = tmp_path / "damaged.sqlite3"
    damaged.write_bytes(b"not a database" * 100)
    assert run("--check", damaged).returncode != 0
    assert run(damaged, "--dir", tmp_path / "backups").returncode != 0
    assert not list(tmp_path.glob("backups/*"))


def test_the_restore_drill_passes_a_good_backup_and_fails_a_bad_one(tmp_path, monkeypatch):
    drill = SCRIPT.with_name("restore_drill.py")
    database, client = start_server(tmp_path / "live.sqlite3", monkeypatch)
    client.post("/api/auth/register", json=ACCOUNT)
    made = run(tmp_path / "live.sqlite3", "--dir", tmp_path / "copies")
    copy = Path(made.stdout.splitlines()[0])
    whole = copy.read_bytes()

    good = subprocess.run([sys.executable, str(drill), str(copy)], capture_output=True, text=True, timeout=60)
    assert good.returncode == 0, good.stderr
    assert ACCOUNT["email"] not in good.stdout + good.stderr
    assert copy.read_bytes() == whole

    bad = tmp_path / "bad.sqlite3"
    bad.write_bytes(b"not a database" * 100)
    assert subprocess.run([sys.executable, str(drill), str(bad)], capture_output=True, timeout=60).returncode == 1
