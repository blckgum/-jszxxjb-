import csv
import hashlib
import io
import json
import re
import secrets
import threading
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from db import audit, check, connection, dump, matches, now, password_hash, write

router = APIRouter(prefix="/api")
ID = Annotated[int, Field(ge=1, le=2**63 - 1)]
DB = Annotated[object, Depends(connection)]
PUBLIC = "id,username,name,role,grade,room,manager,active,must_change,department,titles,perms,duty,avatar"
DUMMY = password_hash(secrets.token_urlsafe())
HASH_WORKERS = threading.BoundedSemaphore(3)

DEPARTMENTS = ("", "新疆籍学生联合会", "民族教育管理办公室")
DEPT_TITLES = {
    "": (),
    "新疆籍学生联合会": ("无", "班长", "主席", "副主席", "部长", "副部长"),
    "民族教育管理办公室": (
        "主任/副主任",
        "主任",
        "副主任",
        "民族教育管理办公室主任",
        "民族教育管理办公室副主任",
        "内派教师",
        "班主任",
    ),
}


def default_scope(role, grade, room):
    if role == "admin" or (not grade and not room):
        return "all"
    if not room:
        return "grade"
    return "class"


def default_perms(role, grade="", room="", manager=0):
    is_admin = role == "admin"
    is_teacher = role == "teacher"
    is_staff = is_admin or is_teacher
    return {
        "publish": is_staff,
        "publish_scope": default_scope(role, grade, room),
        "notify_individual": is_staff,
        "reply_feedback": is_staff,
        "manage_accounts": bool(is_admin or manager),
        "view_summary": is_staff,
        "moderate": is_admin,
    }


def normalize_perms(raw, role, grade="", room="", manager=0):
    if role == "student":
        return default_perms(role, grade, room, 0)
    base = default_perms(role, grade, room, manager)
    if not isinstance(raw, dict):
        return base
    for k in (
        "publish",
        "notify_individual",
        "reply_feedback",
        "manage_accounts",
        "view_summary",
        "moderate",
    ):
        if k in raw:
            base[k] = bool(raw[k])
    if raw.get("publish_scope") in ("all", "grade", "class"):
        base["publish_scope"] = raw["publish_scope"]
    if role == "admin":
        base.update(
            {
                "publish": True,
                "publish_scope": "all",
                "notify_individual": True,
                "reply_feedback": True,
                "manage_accounts": True,
                "view_summary": True,
                "moderate": True,
            }
        )
    return base


def validate_dept_titles(department, titles):
    check(department in DEPARTMENTS, "所属部门无效", 422)
    allowed = DEPT_TITLES[department]
    cleaned = []
    for t in titles:
        t = str(t).strip()
        if not t:
            continue
        check(t in allowed, f"部门「{department or '无'}」不支持职务：{t}", 422)
        if t not in cleaned:
            cleaned.append(t)
    if department == "新疆籍学生联合会" and "无" in cleaned and len(cleaned) > 1:
        cleaned = [t for t in cleaned if t != "无"]
    return department, cleaned


def serialize_user(row):
    d = dict(row)
    try:
        titles = json.loads(d.get("titles") or "[]")
        if not isinstance(titles, list):
            titles = []
    except Exception:
        titles = []
    try:
        raw_perms = json.loads(d.get("perms") or "{}")
    except Exception:
        raw_perms = {}
    d["department"] = d.get("department") or ""
    d["titles"] = titles
    d["duties"] = "|".join(x for x in titles if x != "无")
    d["perms"] = normalize_perms(
        raw_perms, d["role"], d.get("grade", ""), d.get("room", ""), d.get("manager", 0)
    )
    d["manager"] = 1 if d["perms"]["manage_accounts"] else 0
    return d


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Login(Input):
    username: str = Field(min_length=1, max_length=48)
    password: str = Field(min_length=1, max_length=128)


class Change(Input):
    old: str = Field(max_length=128)
    new: str = Field(min_length=10, max_length=128)


class Import(Input):
    csv: str = Field(min_length=1, max_length=100000)


class Status(Input):
    active: bool


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def who(request: Request, db: DB):
    row = db.execute(
        f"""SELECT {PUBLIC} FROM users WHERE active=1 AND id=(
      SELECT uid FROM sessions WHERE digest=? AND expires>?)""",
        (digest(request.cookies.get("hly", "")), now()),
    ).fetchone()
    check(row, "请重新登录", 401)
    return serialize_user(row)


def user(me=Depends(who)):
    check(not me["must_change"], "请先修改初始密码")
    return me


def staff(me=Depends(user)):
    check(me["role"] in ("teacher", "admin"))
    return me


def publisher(me=Depends(user)):
    check(me["role"] == "admin" or me["perms"].get("publish"), "无权发布内容")
    return me


def moderator(me=Depends(user)):
    check(me["role"] == "admin" or me["perms"].get("moderate"), "无权进行信息管理审核")
    return me


def manager(me=Depends(user)):
    check(me["role"] == "admin" or me["manager"] or me["perms"].get("manage_accounts"))
    return me


User = Annotated[dict, Depends(user)]
Staff = Annotated[dict, Depends(staff)]
Publisher = Annotated[dict, Depends(publisher)]
Moderator = Annotated[dict, Depends(moderator)]
Manager = Annotated[dict, Depends(manager)]


def scope(me):
    if me["role"] == "admin":
        return "1", []
    where, params = ["role='student'"], []
    for key in ("grade", "room"):
        if me[key]:
            where.append(key + "=?")
            params.append(me[key])
    return " AND ".join(where), params


# The users table only stores a verifier for non-admins and fresh demo accounts.
VERIFIER = """CASE WHEN role='admin' AND password='' THEN
 (SELECT verifier FROM vault.admins v WHERE v.username=users.username)
 ELSE password END"""


@router.post("/login")
def login(payload: Login, request: Request, response: Response, db: DB):
    name = payload.username.strip().lower()
    ip = request.client.host if request.client else "unknown"
    keys = ("u:" + name, "ip:" + ip)
    with HASH_WORKERS:
        with write(db):
            db.execute("DELETE FROM failures WHERE at<=?", (now() - 600,))
            for key, limit in zip(keys, (8, 150)):
                count = db.execute(
                    "SELECT COUNT(*) FROM failures WHERE key=?", (key,)
                ).fetchone()[0]
                check(count < limit, "登录尝试过多，请稍后再试", 429)
            # Reserve an attempt before the expensive password verification.
            attempts = [
                db.execute("INSERT INTO failures VALUES(?,?)", (k, now())).lastrowid
                for k in keys
            ]
        row = db.execute(
            f"SELECT {PUBLIC},{VERIFIER} AS password FROM users WHERE username=?",
            (name,),
        ).fetchone()
        valid = matches(
            payload.password, row["password"] if row and row["password"] else DUMMY
        )
    check(valid and row and row["active"], "账号或密码有误，或账号已停用", 401)
    token = secrets.token_urlsafe(32)
    with write(db):
        check(
            db.execute(
                f"SELECT 1 FROM users WHERE id=? AND active AND {VERIFIER}=?",
                (row["id"], row["password"]),
            ).fetchone(),
            "请重新登录",
            401,
        )
        db.execute("DELETE FROM failures WHERE rowid IN (?,?)", attempts)
        db.execute(
            "DELETE FROM sessions WHERE expires<=? OR digest=?",
            (now(), digest(request.cookies.get("hly", ""))),
        )
        db.execute(
            "INSERT INTO sessions VALUES(?,?,?)",
            (digest(token), row["id"], now() + 28800),
        )
        audit(db, row["id"], "login", row["id"])
    response.set_cookie(
        "hly",
        token,
        max_age=28800,
        httponly=True,
        samesite="strict",
        secure=request.app.state.secure,
    )
    return serialize_user({key: row[key] for key in PUBLIC.split(",")})


@router.get("/me")
def profile(me=Depends(who)):
    return me


@router.post("/logout")
def logout(request: Request, response: Response, db: DB):
    db.execute(
        "DELETE FROM sessions WHERE digest=?", (digest(request.cookies.get("hly", "")),)
    )
    response.delete_cookie(
        "hly",
        httponly=True,
        samesite="strict",
        secure=request.app.state.secure,
    )
    return {"ok": True}


@router.post("/password")
def change(
    payload: Change, request: Request, response: Response, db: DB, me=Depends(who)
):
    check(
        len(payload.new.strip()) >= 10 and payload.old != payload.new,
        "请使用不同的新密码",
        422,
    )
    row = db.execute(
        f"SELECT password,{VERIFIER} AS verifier FROM users WHERE id=? AND active",
        (me["id"],),
    ).fetchone()
    check(row and row["verifier"], "请重新登录", 401)
    old = row["verifier"]
    with HASH_WORKERS:
        check(matches(payload.old, old), "原密码有误", 400)
        hashed = password_hash(payload.new)
    with write(db):
        if me["role"] == "admin" and not row["password"]:
            changed = db.execute(
                """UPDATE vault.admins SET verifier=?
                WHERE username=? AND verifier=? AND EXISTS
                (SELECT 1 FROM users WHERE id=? AND active AND role='admin')""",
                (hashed, me["username"], old, me["id"]),
            )
        else:
            changed = db.execute(
                "UPDATE users SET password=?,must_change=0 WHERE id=? AND password=? AND active",
                (hashed, me["id"], old),
            )
        check(changed.rowcount, "密码已更新，请重新登录", 401)
        db.execute("DELETE FROM sessions WHERE uid=?", (me["id"],))
        audit(db, me["id"], "password", me["id"])
    response.delete_cookie(
        "hly",
        httponly=True,
        samesite="strict",
        secure=request.app.state.secure,
    )
    return {"ok": True}


@router.get("/accounts")
def accounts(
    db: DB, me: Manager, q: str = "", offset: int = Query(default=0, ge=0, le=10**8)
):
    where, args = scope(me)
    where += " AND (instr(lower(name),lower(?)) OR instr(lower(username),lower(?)))"
    args.extend([q, q])
    total = db.execute("SELECT count(*) FROM users WHERE " + where, args).fetchone()[0]
    rows = db.execute(
        f"SELECT {PUBLIC},recovery_at FROM users WHERE {where} ORDER BY recovery_at DESC, id DESC LIMIT 50 OFFSET ?",
        [*args, max(0, offset)],
    )
    return {"items": [serialize_user(r) for r in rows], "total": total}


class PermsInput(Input):
    publish: bool = False
    publish_scope: Literal["all", "grade", "class"] = "class"
    notify_individual: bool = False
    reply_feedback: bool = False
    manage_accounts: bool = False
    view_summary: bool = False
    moderate: bool = False


def validate_publish_scope(role, grade, room, perms):
    if role != "teacher" or not (perms["publish"] or perms["reply_feedback"]):
        return
    scope = perms["publish_scope"]
    if scope in ("grade", "class"):
        check(grade, "发布范围限制到年级或班级时，请填写年级", 422)
    if scope == "class":
        check(room, "发布范围为仅班级时，请填写班级", 422)


class AccountCreate(Input):
    username: str = Field(min_length=3, max_length=40)
    name: str = Field(min_length=1, max_length=40)
    password: str = Field(default="", max_length=128)
    role: Literal["student", "teacher"]
    grade: str = Field(default="", max_length=40)
    room: str = Field(default="", max_length=40)
    department: str = Field(default="", max_length=40)
    titles: list[str] = Field(default_factory=list, max_length=10)
    perms: PermsInput | None = None

    @model_validator(mode="after")
    def clean_fields(self):
        self.username = self.username.strip()
        self.name = self.name.strip()
        self.grade = self.grade.strip()
        self.room = self.room.strip()
        self.department = self.department.strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{2,39}", self.username):
            raise ValueError("账号需为 3–40 位英文、数字或 ._-")
        if not self.name or not self.name.isprintable():
            raise ValueError("姓名无效")
        if self.room and not self.grade:
            raise ValueError("填写班级时需同时填写年级")
        if self.role == "student" and (not self.grade or not self.room):
            raise ValueError("学生账号需要填写年级和班级")
        if self.password and len(self.password.strip()) < 10:
            raise ValueError("自定义密码至少需要 10 位")
        return self


class AccountUpdate(Input):
    name: str = Field(min_length=1, max_length=40)
    password: str = Field(default="", max_length=128)
    role: Literal["student", "teacher"] | None = None
    grade: str = Field(default="", max_length=40)
    room: str = Field(default="", max_length=40)
    department: str = Field(default="", max_length=40)
    titles: list[str] = Field(default_factory=list, max_length=10)
    perms: PermsInput | None = None

    @field_validator("name", "grade", "room", "department")
    @classmethod
    def strip_text(cls, value):
        return value.strip()

    @model_validator(mode="after")
    def clean_fields(self):
        if not self.name or not self.name.isprintable():
            raise ValueError("姓名无效")
        if self.password and len(self.password.strip()) < 10:
            raise ValueError("新密码至少需要 10 位")
        return self


@router.post("/accounts", status_code=201)
def create_account(payload: AccountCreate, db: DB, me: Manager):
    if me["role"] != "admin":
        check(
            payload.role == "student"
            and (not me["grade"] or payload.grade == me["grade"])
            and (not me["room"] or payload.room == me["room"]),
            "仅可创建管理范围内的学生账号",
        )
    dept, titles = validate_dept_titles(payload.department, payload.titles)
    raw_perms = (
        payload.perms.model_dump()
        if payload.perms
        else default_perms(payload.role, payload.grade, payload.room, 0)
    )
    if me["role"] != "admin":
        # 非管理员不可授予高于默认学生权限的敏感管理权限
        raw_perms["manage_accounts"] = False
        raw_perms["moderate"] = False
    perms = normalize_perms(
        raw_perms,
        payload.role,
        payload.grade,
        payload.room,
        int(raw_perms.get("manage_accounts", False)),
    )
    raw_pwd = payload.password.strip()
    validate_publish_scope(payload.role, payload.grade, payload.room, perms)
    temp_pwd = raw_pwd if raw_pwd else ("H" + secrets.token_urlsafe(12))
    must_change = 1
    with HASH_WORKERS:
        hashed = password_hash(temp_pwd)
    with write(db):
        check(
            not db.execute(
                "SELECT 1 FROM users WHERE username=?", (payload.username,)
            ).fetchone(),
            f"账号已存在 {payload.username}",
            409,
        )
        uid = db.execute(
            """INSERT INTO users(username,name,role,grade,room,manager,department,titles,perms,password,must_change)
               VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (
                payload.username,
                payload.name,
                payload.role,
                payload.grade,
                payload.room,
                int(perms["manage_accounts"]),
                dept,
                dump(titles),
                dump(perms),
                hashed,
                must_change,
            ),
        ).lastrowid
        audit(db, me["id"], "create_account", uid)
    row = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (uid,)).fetchone()
    return {
        "user": serialize_user(row),
        "credentials": []
        if raw_pwd
        else [{"username": payload.username, "password": temp_pwd}],
    }


@router.patch("/accounts/{uid}")
def update_account(uid: ID, payload: AccountUpdate, db: DB, me: Manager):
    target(db, me, uid)
    existing = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (uid,)).fetchone()
    check(existing, "账号不存在", 404)
    # Partial updates must keep assignments from CSV and batch management.
    for key in ("grade", "room", "department"):
        if key not in payload.model_fields_set:
            setattr(payload, key, existing[key])
    if (
        "titles" not in payload.model_fields_set
        and payload.department == existing["department"]
    ):
        payload.titles = json.loads(existing["titles"] or "[]")
    check(not payload.room or payload.grade, "填写班级时需同时填写年级", 422)
    role_val = payload.role or existing["role"]
    check(
        role_val == existing["role"],
        "请为新角色单独建立账号，避免沿用旧身份的历史数据",
        422,
    )
    if me["role"] != "admin":
        check(
            role_val == "student"
            and (not me["grade"] or payload.grade == me["grade"])
            and (not me["room"] or payload.room == me["room"]),
            "仅可修改管理范围内的学生账号",
        )
    if role_val == "student":
        check(payload.grade and payload.room, "学生账号需要填写年级和班级", 422)
    dept, titles = validate_dept_titles(payload.department, payload.titles)
    raw_perms = (
        payload.perms.model_dump()
        if payload.perms
        else json.loads(existing["perms"] or "{}")
    )
    if me["role"] != "admin":
        raw_perms["manage_accounts"] = False
        raw_perms["moderate"] = False
    perms = normalize_perms(
        raw_perms, role_val, payload.grade, payload.room, existing["manager"]
    )
    validate_publish_scope(role_val, payload.grade, payload.room, perms)
    raw_pwd = payload.password.strip()
    hashed = None
    if raw_pwd:
        with HASH_WORKERS:
            hashed = password_hash(raw_pwd)
    with write(db):
        target(db, me, uid)
        if existing["titles"] != dump(titles):
            current = db.execute(
                "SELECT duty FROM users WHERE id=?", (uid,)
            ).fetchone()[0]
            if current not in titles:
                db.execute("UPDATE users SET duty='' WHERE id=?", (uid,))
        db.execute(
            """UPDATE users SET name=?,role=?,grade=?,room=?,manager=?,department=?,titles=?,perms=? WHERE id=?""",
            (
                payload.name,
                role_val,
                payload.grade,
                payload.room,
                int(perms["manage_accounts"]),
                dept,
                dump(titles),
                dump(perms),
                uid,
            ),
        )
        if hashed:
            db.execute(
                "UPDATE users SET password=?,must_change=1 WHERE id=?", (hashed, uid)
            )
        db.execute("DELETE FROM sessions WHERE uid=?", (uid,))
        audit(db, me["id"], "update_account", uid)
    row = db.execute(f"SELECT {PUBLIC} FROM users WHERE id=?", (uid,)).fetchone()
    return serialize_user(row)


HEADER = ["账号", "姓名", "角色", "年级", "班级", "可管理学生账号"]


STUDENT_DUTIES = {"班长", "主席", "副主席", "部长", "副部长"}
OFFICE = "民族教育管理办公室"
TEACHER_DUTIES = {
    OFFICE + "主任",
    OFFICE + "副主任",
    "主任/副主任",
    "内派教师",
    "班主任",
}
AVATAR_FILE = r"[一-龥a-zA-Z0-9_-]{1,60}\.(?:jpg|jpeg|png|webp)"


def csv_titles(role, options):
    if not options:
        return "", "[]"
    return ("新疆籍学生联合会" if role == "student" else OFFICE), dump(
        options.split("|")
    )


def parse_csv(text, me, root=None, update=False):
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff")), strict=True)
    columns = next(reader, None)
    check(
        columns in [HEADER, HEADER + ["职务"], HEADER + ["职务", "头像"]],
        "请核对 CSV 模板表头",
        422,
    )
    check(not update or len(columns) == 8, "更新资料需使用含职务、头像的八列模板", 422)
    rows, seen = [], set()
    for index, line in enumerate(reader, 2):
        if not line:
            continue

        def validate(ok, msg):
            check(ok, f"第 {index} 行，{msg}", 422)

        validate(len(line) == len(columns), "列数与表头不符")
        username, name, role, grade, room, grant, duties, avatar = [
            s.strip() for s in line
        ] + [""] * (8 - len(line))
        if role == "新疆籍学生":
            role = "学生"
        values = list(
            dict.fromkeys(s.strip() for s in re.split(r"[|、；;]", duties) if s.strip())
        )
        if role == "教师":
            values = [OFFICE + s if s in ("主任", "副主任") else s for s in values]
        validate(
            set(values) <= (STUDENT_DUTIES if role == "学生" else TEACHER_DUTIES),
            "职务与角色不匹配",
        )
        if avatar and not re.fullmatch(r"[一-龥a-zA-Z0-9]{1,2}", avatar):
            validate(
                re.fullmatch(AVATAR_FILE, avatar, re.I)
                and root
                and (root / "avatars" / avatar).is_file()
                and not (root / "avatars" / avatar).is_symlink(),
                "头像需为一至两个字，或已放入服务器头像目录的图片文件名",
            )
        validate(
            re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{2,39}", username),
            "账号需为 3–40 位英文、数字或 ._-",
        )
        validate(username.lower() not in seen, "账号重复")
        seen.add(username.lower())
        validate(
            name and all(len(s) <= 40 and s.isprintable() for s in (name, grade, room)),
            "姓名、年级或班级无效",
        )
        validate(
            role in ("学生", "教师") and grant in ("是", "否", ""), "角色或管理权限无效"
        )
        validate(not room or grade, "填写班级时需同时填写年级")
        if role == "学生":
            validate(grade and room and grant != "是", "学生需要年级和班级且不能授权")
        if me["role"] != "admin":
            check(
                role == "学生"
                and (not me["grade"] or grade == me["grade"])
                and (not me["room"] or room == me["room"]),
                "仅可导入管理范围内的学生",
            )
        rows.append(
            (
                username,
                name,
                {"学生": "student", "教师": "teacher"}[role],
                grade,
                room,
                int(grant == "是"),
                "|".join(values),
                values[0] if values and role == "教师" else "",
                avatar,
            )
        )
        validate(len(rows) <= 100, "每批最多导入 100 人")
    check(rows, "没有账号数据", 422)
    return rows


@router.post("/accounts/import")
def import_accounts(payload: Import, request: Request, db: DB, me: Manager):
    try:
        rows = parse_csv(payload.csv, me, request.app.state.root)
    except csv.Error:
        check(False, "CSV 格式错误", 422)
    check_names = (
        "SELECT username FROM users WHERE username IN ("
        + ",".join("?" for _ in rows)
        + ")"
    )
    names = [r[0] for r in rows]

    def available():
        conflict = db.execute(check_names, names).fetchone()
        if conflict:
            check(False, "账号已存在 " + conflict[0], 409)

    available()
    credentials = [
        {"username": r[0], "password": "H" + secrets.token_urlsafe(12)} for r in rows
    ]
    with HASH_WORKERS:
        hashes = [password_hash(item["password"]) for item in credentials]
    with write(db):
        available()
        db.executemany(
            """INSERT INTO users(username,name,role,grade,room,manager,department,titles,duty,avatar,password,must_change)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?,1)""",
            [
                (*r[:6], *csv_titles(r[2], r[6]), *r[7:], h)
                for r, h in zip(rows, hashes)
            ],
        )
        audit(db, me["id"], "import", len(rows))
    return credentials


def target(db, me, uid):
    where, args = scope(me)
    check(
        uid != me["id"]
        and db.execute(
            f"SELECT 1 FROM users WHERE id=? AND role!='admin' AND {where}",
            [uid, *args],
        ).fetchone(),
        "不可操作此账号",
    )


@router.post("/accounts/{uid}/status")
def status(uid: ID, payload: Status, db: DB, me: Manager):
    with write(db):
        target(db, me, uid)
        db.execute("UPDATE users SET active=? WHERE id=?", (payload.active, uid))
        db.execute("DELETE FROM sessions WHERE uid=?", (uid,))
        audit(db, me["id"], "enable" if payload.active else "disable", uid)
    return {"ok": True}


@router.post("/accounts/{uid}/reset")
def reset(uid: ID, db: DB, me: Manager):
    password = "H" + secrets.token_urlsafe(12)
    target(db, me, uid)
    with HASH_WORKERS:
        hashed = password_hash(password)
    with write(db):
        target(db, me, uid)
        db.execute(
            "UPDATE users SET password=?,must_change=1 WHERE id=?", (hashed, uid)
        )
        db.execute("DELETE FROM sessions WHERE uid=?", (uid,))
        audit(db, me["id"], "reset", uid)
    return {"password": password}


class Batch(Input):
    ids: list[ID] = Field(min_length=1, max_length=100)
    action: str = Field(pattern="^(enable|disable|reset|duties)$")
    duties: list[str] | None = Field(default=None, max_length=5)


@router.post("/accounts/batch")
def batch(payload: Batch, db: DB, me: Manager):
    ids = list(dict.fromkeys(payload.ids))

    def verify():
        for uid in ids:
            target(db, me, uid)

    if payload.action == "duties":
        check(
            payload.duties is not None and set(payload.duties) <= STUDENT_DUTIES,
            "学生职务无效",
            422,
        )
        options = list(dict.fromkeys(payload.duties))
        dept, titles = csv_titles("student", "|".join(options))
        with write(db):
            verify()
            for uid in ids:
                student = db.execute(
                    "SELECT duty FROM users WHERE id=? AND role='student'", (uid,)
                ).fetchone()
                check(student, "只能批量设置学生职务", 422)
                duty = (
                    student["duty"]
                    if student["duty"] in options
                    else (options[0] if len(options) == 1 else "")
                )
                db.execute(
                    "UPDATE users SET department=?,titles=?,duty=? WHERE id=?",
                    (dept, titles, duty, uid),
                )
                audit(db, me["id"], "batch_duties", uid)
        return {"total": len(ids), "credentials": []}
    check(payload.duties is None, "此操作不支持职务参数", 422)
    verify()
    credentials = []
    if payload.action == "reset":
        with HASH_WORKERS:
            for uid in ids:
                pwd = "H" + secrets.token_urlsafe(12)
                row = db.execute(
                    "SELECT username FROM users WHERE id=?", (uid,)
                ).fetchone()
                check(row, "不可操作此账号")
                credentials.append({"username": row[0], "password": pwd})
            hashes = [password_hash(item["password"]) for item in credentials]
    with write(db):
        verify()
        if payload.action == "reset":
            db.executemany(
                "UPDATE users SET password=?,must_change=1 WHERE id=?", zip(hashes, ids)
            )
        else:
            db.executemany(
                "UPDATE users SET active=? WHERE id=?",
                [(payload.action == "enable", uid) for uid in ids],
            )
        db.executemany("DELETE FROM sessions WHERE uid=?", [(uid,) for uid in ids])
        for uid in ids:
            audit(db, me["id"], "batch_" + payload.action, uid)
    return {"total": len(ids), "credentials": credentials}


class Selection(Input):
    duty: str = Field(max_length=20)


@router.post("/me/duty")
def choose_duty(payload: Selection, db: DB, me: User):
    check(me["role"] == "student")
    with write(db):
        options = db.execute(
            "SELECT titles FROM users WHERE id=?", (me["id"],)
        ).fetchone()[0]
        check(
            payload.duty in STUDENT_DUTIES and payload.duty in json.loads(options),
            "该职务未由老师分配",
        )
        db.execute("UPDATE users SET duty=? WHERE id=?", (payload.duty, me["id"]))
        audit(db, me["id"], "select_duty", payload.duty)
    return {"duty": payload.duty}


@router.get("/me/avatar")
def avatar(request: Request, me: User):
    name = me["avatar"]
    check(re.fullmatch(AVATAR_FILE, name, re.I), "没有照片", 404)
    path = request.app.state.root / "avatars" / name
    check(path.is_file() and not path.is_symlink(), "头像不存在", 404)
    return FileResponse(path)


@router.post("/accounts/profiles")
def update_profiles(payload: Import, request: Request, db: DB, me: Manager):
    try:
        rows = parse_csv(payload.csv, me, request.app.state.root, update=True)
    except csv.Error:
        check(False, "CSV 格式错误", 422)
    with write(db):
        for username, name, role, grade, room, grant, options, duty, photo in rows:
            row = db.execute(
                "SELECT * FROM users WHERE username=?", (username,)
            ).fetchone()
            check(row, "更新名单存在未知账号", 422)
            target(db, me, row["id"])
            check(
                (row["role"], row["grade"], row["room"], row["manager"])
                == (role, grade, room, grant),
                "更新资料不可更改角色、年级、班级或管理权限",
                422,
            )
            if row["duty"] in options.split("|"):
                duty = row["duty"]
            db.execute(
                "UPDATE users SET name=?, department=?, titles=?, duty=?, avatar=? WHERE id=?",
                (name, *csv_titles(role, options), duty, photo, row["id"]),
            )
            audit(db, me["id"], "profile", row["id"])
    return {"total": len(rows)}


class Recovery(Input):
    username: str = Field(min_length=1, max_length=48)


@router.post("/recovery")
def recover(payload: Recovery, request: Request, db: DB):
    # Same result for unknown, disabled and real users. Only a manager can issue a password.
    key = "recovery:" + (request.client.host if request.client else "local")
    with write(db):
        ts = now()
        db.execute("DELETE FROM failures WHERE at<=?", (ts - 600,))
        attempts = db.execute(
            "SELECT COUNT(*) FROM failures WHERE key=?", (key,)
        ).fetchone()[0]
        check(attempts < 30, "申请次数过多，请稍后再试", 429)
        db.execute("INSERT INTO failures VALUES(?,?)", (key, ts))
        db.execute(
            """UPDATE users SET recovery_at=? WHERE username=? AND active AND role!='admin'
                      AND recovery_at IS NULL""",
            (ts, payload.username.strip()),
        )
    return {"ok": True}
