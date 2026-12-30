#!/usr/bin/env python3
"""Make a backup of the app's database, or check one. Uses only Python's standard library.

    python3 backup_database.py DATABASE [--dir FOLDER]   make a new, timestamped copy and check it
    python3 backup_database.py --check FILE              check a copy made earlier

The copy is made with SQLite's own backup feature, so it is whole even while the app is saving.
Copying the live file by hand is not: the copy can be damaged.
"""
import argparse
import hashlib
import os
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path


def open_existing(path: Path, mode: str) -> sqlite3.Connection:
    """Never creates a file, so a mistyped name cannot pass as an empty database."""
    if not path.is_file():
        raise RuntimeError(f"there is no file called {path}")
    return sqlite3.connect(f"{path.resolve().as_uri()}?mode={mode}", uri=True, timeout=30)


def check(path: Path) -> str:
    """One line about a sound database. Raises when it is not sound."""
    with closing(open_existing(path, "ro")) as database:
        result = [row[0] for row in database.execute("PRAGMA integrity_check")]
        if result != ["ok"]:
            raise RuntimeError(f"integrity check failed: {'; '.join(result[:3])}")
        rows = database.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1 << 20), b""):
            digest.update(block)
    return f"integrity ok, {rows} rows, SHA-256 {digest.hexdigest()}"


def backup(source: Path, folder: Path) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%fZ")
    target = folder / f"footruck-backup-{stamp}.sqlite3"
    # "mode=rw" lets SQLite tidy up after a crash before reading, and still creates nothing.
    with closing(open_existing(source, "rw")) as original:
        # Fails if the name is taken, so an earlier backup is never overwritten. Only the owner can read it.
        os.close(os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
        try:
            with closing(sqlite3.connect(target)) as copy:
                original.backup(copy)  # all in one step, so saves made meanwhile cannot restart it
            check(target)
        except BaseException:
            target.unlink(missing_ok=True)  # never leave a half-made or damaged copy looking usable
            raise
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("database", nargs="?", type=Path, help="the database to back up")
    parser.add_argument("--dir", type=Path, default=Path("."), help="where to put the copy (default: here)")
    parser.add_argument("--check", type=Path, metavar="FILE", help="check a backup instead of making one")
    args = parser.parse_args()
    if (args.database is None) == (args.check is None):
        parser.error("give either a database to back up, or --check FILE")
    try:
        path = args.check or backup(args.database, args.dir)
        print(f"{path}\n{check(path)}")
    except (OSError, RuntimeError, sqlite3.Error) as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
