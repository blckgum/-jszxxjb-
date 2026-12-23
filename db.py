"""SQLite store. Each HTTP request owns its connection."""

import hashlib
import json
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from fastapi import HTTPException, Request

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE,
 name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','teacher','student')),
 grade TEXT NOT NULL DEFAULT '', room TEXT NOT NULL DEFAULT '',
 manager INTEGER NOT NULL DEFAULT 0, password TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0,
 department TEXT NOT NULL DEFAULT '', titles TEXT NOT NULL DEFAULT '[]',
 perms TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS roster ON users(role,active,grade,room);
CREATE TABLE IF NOT EXISTS sessions(
 digest TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_uid ON sessions(uid);
CREATE TABLE IF NOT EXISTS failures(key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS throttle ON failures(key,at);
CREATE TABLE IF NOT EXISTS posts(
 id INTEGER PRIMARY KEY, author INTEGER NOT NULL REFERENCES users,
 kind TEXT NOT NULL, title TEXT NOT NULL, subtitle TEXT NOT NULL, body TEXT NOT NULL,
 questions TEXT NOT NULL, audience TEXT NOT NULL, created INTEGER NOT NULL, deadline INTEGER,
 total INTEGER NOT NULL, reads INTEGER NOT NULL DEFAULT 0, submitted INTEGER NOT NULL DEFAULT 0,
 updated INTEGER, review_status TEXT NOT NULL DEFAULT 'approved'
);
CREATE INDEX IF NOT EXISTS publications ON posts(author,id DESC);
CREATE INDEX IF NOT EXISTS categories ON posts(kind,id DESC);
CREATE TABLE IF NOT EXISTS recipients(
 post INTEGER REFERENCES posts, uid INTEGER REFERENCES users, read_at INTEGER,
 answers TEXT, sent_at INTEGER, PRIMARY KEY(post,uid)
);
CREATE INDEX IF NOT EXISTS inbox ON recipients(uid,post DESC,read_at,sent_at);
CREATE TABLE IF NOT EXISTS feedback(
 id INTEGER PRIMARY KEY, student INTEGER NOT NULL REFERENCES users, teacher INTEGER NOT NULL REFERENCES users,
 title TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL,
 reply_post INTEGER UNIQUE REFERENCES posts
);
CREATE INDEX IF NOT EXISTS feedback_student ON feedback(student,created DESC);
CREATE INDEX IF NOT EXISTS feedback_teacher ON feedback(teacher,reply_post,id DESC);
CREATE TABLE IF NOT EXISTS media(
 id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users, type TEXT NOT NULL,
 created INTEGER NOT NULL, post INTEGER REFERENCES posts
);
CREATE INDEX IF NOT EXISTS attachments ON media(post);
CREATE TABLE IF NOT EXISTS audit(
 id INTEGER PRIMARY KEY, actor INTEGER REFERENCES users, action TEXT NOT NULL,
 subject TEXT NOT NULL, created INTEGER NOT NULL
);
"""


def now():
    return int(time.time())


def connect(root):
    db = sqlite3.connect(
        Path(root) / "school.sqlite3",
        timeout=8,
        check_same_thread=False,
        isolation_level=None,
    )
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def init(root):
    root = Path(root)
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    (root / "media").mkdir(mode=0o700, exist_ok=True)
    db = connect(root)
    try:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(SCHEMA)
        cols = {r[1] for r in db.execute("PRAGMA table_info(posts)")}
        if "updated" not in cols:
            db.execute("ALTER TABLE posts ADD COLUMN updated INTEGER")
        if "review_status" not in cols:
            db.execute("ALTER TABLE posts ADD COLUMN review_status TEXT NOT NULL DEFAULT 'approved'")
        ucols = {r[1] for r in db.execute("PRAGMA table_info(users)")}
        if "department" not in ucols:
            db.execute("ALTER TABLE users ADD COLUMN department TEXT NOT NULL DEFAULT ''")
        if "titles" not in ucols:
            db.execute("ALTER TABLE users ADD COLUMN titles TEXT NOT NULL DEFAULT '[]'")
        if "perms" not in ucols:
            db.execute("ALTER TABLE users ADD COLUMN perms TEXT NOT NULL DEFAULT '{}'")
    finally:
        db.close()


def connection(request: Request):
    db = connect(request.app.state.root)
    try:
        yield db
    finally:
        db.close()


@contextmanager
def write(db):
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise


def check(condition, message="无权操作", status=403):
    if not condition:
        raise HTTPException(status, message)


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def password_hash(value, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(
        value.encode(),
        salt=bytes.fromhex(salt),
        n=2**15,
        r=8,
        p=3,
        maxmem=64 * 1024 * 1024,
    )
    return salt + ":" + digest.hex()


def matches(value, encoded):
    return secrets.compare_digest(password_hash(value, encoded.split(":")[0]), encoded)


def audit(db, actor, action, subject):
    db.execute(
        "INSERT INTO audit(actor,action,subject,created) VALUES(?,?,?,?)",
        (actor, action, str(subject), now()),
    )
