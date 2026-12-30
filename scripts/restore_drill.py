#!/usr/bin/env python3
"""Prove that a backup can be restored: open it in a fresh copy of the server and use it.

    python3 restore_drill.py BACKUP

Works on a copy, so the backup itself never changes. Nothing in it is printed.
Needs the packages in backend/requirements.txt.
"""
import json
import os
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import closing
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1] / "backend"


def rows(path: Path) -> int:
    with closing(sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)) as database:
        return database.execute("SELECT COUNT(*) FROM documents").fetchone()[0]


def call(base: str, path: str, body=None, cookie=""):
    request = urllib.request.Request(
        base + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Cookie": cookie},
    )
    with urllib.request.urlopen(request, timeout=20) as answer:
        return json.load(answer), (answer.headers.get("Set-Cookie") or "").split(";")[0]


def drill(backup: Path) -> None:
    before = rows(backup)
    with tempfile.TemporaryDirectory() as folder:
        restored = Path(folder) / "restored.sqlite3"
        shutil.copyfile(backup, restored)
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        base = f"http://127.0.0.1:{port}"
        # No Stripe or AI keys are passed on, so the drill can never reach either.
        environment = {
            "PATH": os.environ.get("PATH", ""),
            "SQLITE_PATH": str(restored),
            "DB_NAME": "foodtruck_production",
            "JWT_SECRET": secrets.token_hex(48),
            "COOKIE_SECURE": "false",
        }
        server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", str(port)],
            cwd=BACKEND, env=environment, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(60):
                try:
                    health, _cookie = call(base, "/api/")
                    break
                except OSError:
                    if server.poll() is not None:
                        raise RuntimeError("the server stopped when it opened the backup")
                    time.sleep(0.5)
            else:
                raise RuntimeError("the server did not start with the backup")
            if health.get("status") != "healthy":
                raise RuntimeError("the server is not healthy with the backup")
            if rows(restored) < before:
                raise RuntimeError("records went missing when the server opened the backup")
            owner = {"name": "Drill", "email": f"drill-{secrets.token_hex(6)}@example.com", "password": secrets.token_hex(12)}
            _, cookie = call(base, "/api/auth/register", owner)
            call(base, "/api/permits", {"name": "Drill permit", "category": "city"}, cookie)
            saved, _cookie = call(base, "/api/permits", cookie=cookie)
            if len(saved) != 1:
                raise RuntimeError("the restored server did not save new work")
        finally:
            server.terminate()
            server.wait(timeout=20)


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    try:
        drill(Path(sys.argv[1]))
    except (OSError, RuntimeError, sqlite3.Error) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return 1
    print("The backup opens in a fresh server, nothing is missing, and new work saves.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
