import json
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import Field, model_validator

from accounts import DB, ID, Input, Moderator, Publisher, Staff, User, default_perms
from db import audit, check, dump, now
from live import changing
from media import cleanup

router = APIRouter(prefix="/api")
Kind = Literal["notice", "news", "feedback", "form", "survey"]
FORMS = ("form", "survey")


class Audience(Input):
    mode: Literal["all", "grade", "class", "students"]
    grade: str = Field(default="", max_length=40)
    room: str = Field(default="", max_length=40)
    ids: list[ID] = Field(default_factory=list, max_length=500)

    @model_validator(mode="after")
    def consistent(self):
        wanted = {
            "all": (False, False, False),
            "grade": (True, False, False),
            "class": (True, True, False),
            "students": (False, False, True),
        }
        if (bool(self.grade), bool(self.room), bool(self.ids)) != wanted[self.mode]:
            raise ValueError("请选择正确的接收范围")
        return self


class Question(Input):
    label: str = Field(min_length=1, max_length=300)
    type: Literal["single", "multiple", "short", "long"]
    required: bool = True
    options: list[str] = Field(default_factory=list, max_length=30)

    @model_validator(mode="after")
    def valid(self):
        self.options = [s.strip() for s in self.options]
        if not self.label.strip() or any(not s or len(s) > 150 for s in self.options):
            raise ValueError("题目或选项为空或过长")
        if self.type in ("single", "multiple"):
            if len(set(self.options)) != len(self.options) or len(self.options) < 2:
                raise ValueError("选择题需要至少两个不重复的选项")
        elif self.options:
            raise ValueError("文本题不支持选项")
        return self


class Article(Input):
    kind: Kind
    public: bool = False
    title: str = Field(min_length=1, max_length=120)
    subtitle: str = Field(default="", max_length=200)
    body: str = Field(default="", max_length=100000)
    audience: Audience
    questions: list[Question] = Field(default_factory=list, max_length=80)
    media: list[str] = Field(default_factory=list, max_length=9)
    deadline: int | None = None

    @model_validator(mode="after")
    def valid(self):
        if not self.title.strip() or not (
            self.body.strip() or self.media or self.questions
        ):
            raise ValueError("请填写标题和内容")
        if (self.kind in FORMS) != bool(self.questions):
            raise ValueError("仅问卷和填报需要题目")
        if self.deadline is not None and (
            not self.questions or not now() < self.deadline < 4102444800
        ):
            raise ValueError("截止时间需晚于当前时间")
        return self


class Submission(Input):
    revision: ID | None = None
    answers: list[str | list[str] | None] = Field(max_length=80)


class Message(Input):
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=5000)
    teacher: ID


class Reply(Input):
    body: str = Field(min_length=1, max_length=10000)


class ReviewPayload(Input):
    status: Literal["approved", "rejected"]


def user_perms(me):
    raw = me.get("perms")
    if isinstance(raw, str):
        try:
            raw = json.loads(raw or "{}")
        except Exception:
            raw = {}
    if isinstance(raw, dict) and raw:
        return raw
    return default_perms(
        me["role"], me.get("grade", ""), me.get("room", ""), me.get("manager", 0)
    )


def eff_scope(me):
    p = user_perms(me)
    pscope = p.get("publish_scope") or (
        "all"
        if me["role"] == "admin"
        else ("class" if me.get("room") else "grade" if me.get("grade") else "all")
    )
    if me["role"] == "admin" or pscope == "all":
        return "1", []
    check(
        me.get("grade") and (pscope != "class" or me.get("room")),
        "发布范围缺少年级或班级，请联系管理员",
    )
    where, params = ["role='student'"], []
    if pscope == "grade":
        if me.get("grade"):
            where.append("grade=?")
            params.append(me["grade"])
        return " AND ".join(where), params
    for key in ("grade", "room"):
        if me.get(key):
            where.append(key + "=?")
            params.append(me[key])
    return " AND ".join(where), params


def recipients(db, me, a, allow_reply=False):
    p = user_perms(me)
    if not allow_reply:
        check(me["role"] == "admin" or p.get("publish"), "当前账号无发布权限")
        pscope = p.get("publish_scope", "class")
        if me["role"] != "admin":
            if a.mode == "students":
                check(p.get("notify_individual"), "当前账号无向个人发布通知权限")
            elif a.mode == "all":
                check(
                    pscope == "all" or bool(me.get("grade")),
                    "仅允许按允许的发布范围发送",
                )
            elif a.mode == "grade":
                check(pscope in ("all", "grade"), "当前账号仅限按班级范围发布")
    where, args = eff_scope(me)
    where += " AND active AND role='student'"
    if a.grade:
        where += " AND grade=?"
        args.append(a.grade)
    if a.room:
        where += " AND room=?"
        args.append(a.room)
    if a.ids:
        where += " AND id IN (" + ",".join("?" for _ in a.ids) + ")"
        args.extend(a.ids)
    ids = [r[0] for r in db.execute("SELECT id FROM users WHERE " + where, args)]
    if a.ids:
        check(len(ids) == len(set(a.ids)), "名单中含无权限或已停用的账号")
    check(ids, "该范围内没有可接收的学生", 422)
    return ids


@router.get("/groups")
def groups(db: DB, me: Publisher):
    where, args = eff_scope(me)
    return list(
        map(
            dict,
            db.execute(
                f"""SELECT grade,room,COUNT(*) AS total FROM users
                    WHERE {where} AND active AND role='student' GROUP BY grade,room ORDER BY grade,room""",
                args,
            ),
        )
    )


@router.get("/students")
def students(
    db: DB, me: Publisher, q: str = "", offset: int = Query(0, ge=0, le=10**8)
):
    where, args = eff_scope(me)
    return list(
        map(
            dict,
            db.execute(
                f"""SELECT id,username,name,grade,room FROM users
        WHERE {where} AND active AND role='student' AND (instr(lower(name),lower(?)) OR instr(lower(username),lower(?)))
        ORDER BY grade,room,id LIMIT 50 OFFSET ?""",
                [*args, q, q, offset],
            ),
        )
    )


@router.post("/audience")
def count(payload: Audience, db: DB, me: Publisher):
    return {"total": len(recipients(db, me, payload))}


def validate_audience(db, me, p, allow_reply=False):
    if p.public:
        check(
            p.kind == "news"
            and p.audience.mode == "all"
            and user_perms(me)["publish_scope"] == "all"
            and not me["grade"]
            and not me["room"],
            "只有全校范围的资讯可单独开放给游客",
        )
    return recipients(db, me, p.audience, allow_reply=allow_reply)


def publish(db, me, p, events=None, allow_reply=False):
    ids = validate_audience(db, me, p, allow_reply=allow_reply)
    scope_label = {
        "all": {
            "all": "全体学生",
            "grade": me["grade"],
            "class": me["grade"] + me["room"],
        }[user_perms(me)["publish_scope"]],
        "grade": p.audience.grade,
        "class": p.audience.grade + p.audience.room,
        "students": "指定学生",
    }[p.audience.mode]
    pid = db.execute(
        """INSERT INTO posts(author,kind,title,subtitle,body,questions,audience,created,deadline,total,public,audience_mode)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            me["id"],
            p.kind,
            p.title.strip(),
            p.subtitle,
            p.body,
            dump([q.model_dump() for q in p.questions]),
            scope_label,
            now(),
            p.deadline,
            len(ids),
            p.public,
            p.audience.mode,
        ),
    ).lastrowid
    db.executemany(
        "INSERT INTO recipients(post,uid) VALUES(?,?)", ((pid, uid) for uid in ids)
    )
    for item in p.media:
        linked = db.execute(
            "UPDATE media SET post=? WHERE owner=? AND id=? AND post IS NULL AND id NOT IN (SELECT media FROM scheduled_media)",
            (pid, me["id"], item),
        )
        check(linked.rowcount, "附件无效或已使用", 422)
    audit(db, me["id"], "publish", pid)
    if events:
        events.inbox.update(ids)
        events.views.add(me["id"])
    return {"id": pid, "total": len(ids)}


@router.post("/posts", status_code=201)
def create(request: Request, payload: Article, db: DB, me: Publisher):
    with changing(db, request) as events:
        return publish(db, me, payload, events)


@router.get("/home")
def home(db: DB, me: User):
    if me["role"] == "student":
        return dict(
            db.execute(
                """SELECT
            count(*) FILTER(WHERE kind='notice' AND read_at IS NULL) AS notices,
            count(*) FILTER(WHERE kind='feedback' AND read_at IS NULL) AS feedback,
            count(*) FILTER(WHERE kind IN ('survey','form') AND sent_at IS NULL
                          AND (deadline IS NULL OR deadline>?)) AS pending
            FROM recipients r JOIN posts p ON r.post=p.id WHERE r.uid=? AND p.deleted=0 AND p.review_status='approved'""",
                (now(), me["id"]),
            ).fetchone()
        )
    return dict(
        db.execute(
            """SELECT
        (SELECT COUNT(*) FROM posts WHERE author=? AND deleted=0) AS published,
        (SELECT COUNT(*) FROM feedback WHERE teacher=? AND deleted=0 AND reply_post IS NULL) AS pending""",
            (me["id"], me["id"]),
        ).fetchone()
    )


# Never serialize the recipient list, aggregate counts or answers of others to a student.
def post_query(me, detail=False, include_any=False):
    cols = "p.id,p.author,p.review_status,p.title,p.subtitle,p.kind,p.created,p.updated,p.revision,p.deadline,u.name AS publisher"
    if detail:
        cols += ",p.body,p.questions"
    source = " FROM posts p JOIN users u ON u.id=p.author"
    if me["role"] == "student":
        cols += ",r.read_at,r.sent_at"
        if detail:
            cols += ",r.answers"
        source += " JOIN recipients r ON r.post=p.id WHERE r.uid=? AND p.review_status='approved'"
    else:
        cols += ",p.total,p.reads,p.submitted,p.audience,p.audience_mode,p.public"
        source += " WHERE 1=1" if include_any else " WHERE p.author=?"
    return "SELECT " + cols + source + " AND p.deleted=0"


@router.get("/posts")
def posts(
    db: DB,
    me: User,
    kind: Kind | Literal["tools"] | None = None,
    state: Literal["unread", "pending", "todo"] | None = None,
    before: ID | None = None,
    limit: int = Query(20, ge=1, le=50),
):
    sql, args = post_query(me), [me["id"]]
    if kind == "tools":
        sql += " AND p.kind IN ('form','survey')"
    elif kind:
        sql += " AND p.kind=?"
        args.append(kind)
    if state:
        check(me["role"] == "student")
        unread = "(p.kind IN ('notice','feedback') AND r.read_at IS NULL)"
        pending = "(p.kind IN ('form','survey') AND r.sent_at IS NULL AND (p.deadline IS NULL OR p.deadline>?))"
        sql += (
            " AND "
            + {
                "pending": pending,
                "unread": unread,
                "todo": f"({unread} OR {pending})",
            }[state]
        )
        if state != "unread":
            args.append(now())
    if before is not None:
        sql += " AND p.id<?"
        args.append(before)
    return list(
        map(dict, db.execute(sql + " ORDER BY p.id DESC LIMIT ?", [*args, limit]))
    )


def get_post(db, me, pid, allow_mod=False):
    include_any = allow_mod and me["perms"]["moderate"]
    params = (pid,) if include_any else (me["id"], pid)
    row = db.execute(
        post_query(me, True, include_any) + " AND p.id=?", params
    ).fetchone()
    check(row, "内容不存在或无权访问", 404)
    result = dict(row)
    result["questions"] = json.loads(result["questions"])
    if result.get("answers"):
        result["answers"] = json.loads(result["answers"])
    result["media"] = list(
        map(
            dict,
            db.execute(
                "SELECT id,type,poster FROM media WHERE post=? ORDER BY rowid", (pid,)
            ),
        )
    )
    return result


@router.get("/posts/{pid}")
def detail(pid: ID, db: DB, me: User):
    return get_post(db, me, pid, allow_mod=True)


def mark(db, uid, pid):
    changed = db.execute(
        "UPDATE recipients SET read_at=? WHERE post=? AND uid=? AND read_at IS NULL",
        (now(), pid, uid),
    )
    if changed.rowcount:
        db.execute("UPDATE posts SET reads=reads+1 WHERE id=?", (pid,))
        return True
    else:
        check(
            db.execute(
                "SELECT 1 FROM recipients WHERE post=? AND uid=?", (pid, uid)
            ).fetchone(),
            "内容不存在",
            404,
        )


@router.post("/posts/{pid}/read")
def read(request: Request, pid: ID, db: DB, me: User):
    check(me["role"] == "student")
    with changing(db, request) as events:
        check(
            db.execute(
                "SELECT 1 FROM posts WHERE id=? AND review_status='approved' AND deleted=0",
                (pid,),
            ).fetchone(),
            "内容不存在",
            404,
        )
        if mark(db, me["id"], pid):
            events.views.update(
                (
                    me["id"],
                    db.execute(
                        "SELECT author FROM posts WHERE id=?", (pid,)
                    ).fetchone()[0],
                )
            )
    return {"ok": True}


def validate_answers(questions, answers):
    check(len(questions) == len(answers), "题目数与回答数不一致", 422)
    for i, (q, a) in enumerate(zip(questions, answers), 1):
        error = f"第 {i} 题未填写或格式错误"
        if a is None or a == [] or (isinstance(a, str) and not a.strip()):
            check(not q["required"], error, 422)
        elif q["type"] == "multiple":
            check(
                isinstance(a, list)
                and len(set(a)) == len(a)
                and set(a) <= set(q["options"]),
                error,
                422,
            )
        elif q["type"] == "single":
            check(isinstance(a, str) and a in q["options"], error, 422)
        else:
            check(
                isinstance(a, str)
                and len(a) <= (300 if q["type"] == "short" else 5000),
                error,
                422,
            )


@router.post("/posts/{pid}/submit")
def submit(request: Request, pid: ID, payload: Submission, db: DB, me: User):
    check(me["role"] == "student")
    with changing(db, request) as events:
        post = get_post(db, me, pid)
        check(post["kind"] in FORMS, "不支持填写", 422)
        check(not post["sent_at"], "已经提交，请勿重复提交", 409)
        check(not post["deadline"] or post["deadline"] > now(), "已截止", 409)
        # Legacy clients have no version and can only submit unchanged forms.
        check(
            (payload.revision or 1) == post["revision"],
            "内容已更新，请刷新后核对题目再提交",
            409,
        )
        validate_answers(post["questions"], payload.answers)
        mark(db, me["id"], pid)
        db.execute(
            "UPDATE recipients SET answers=?,sent_at=? WHERE post=? AND uid=?",
            (dump(payload.answers), now(), pid, me["id"]),
        )
        author = db.execute(
            "UPDATE posts SET submitted=submitted+1 WHERE id=? RETURNING author", (pid,)
        ).fetchone()[0]
        events.views.update((me["id"], author))
    return {"ok": True}


@router.get("/posts/{pid}/results")
def results(pid: ID, db: DB, me: Staff, offset: int = Query(0, ge=0, le=10**8)):
    check(me["perms"]["view_summary"], "无权查看汇总")
    get_post(db, me, pid, allow_mod=True)
    rows = db.execute(
        """SELECT u.name,u.username,u.grade,u.room,r.read_at,r.sent_at,r.answers
                FROM recipients r JOIN users u ON r.uid=u.id WHERE r.post=? ORDER BY r.uid LIMIT 50 OFFSET ?""",
        (pid, offset),
    )
    return [
        dict(row, answers=json.loads(row["answers"]) if row["answers"] else None)
        for row in rows
    ]


TEACHERS = """SELECT id,name,role,department,titles FROM users WHERE active AND role IN ('teacher','admin')
          AND (grade='' OR grade=?) AND (room='' OR room=?)
          AND (role='admin' OR COALESCE(json_extract(perms,'$.reply_feedback'),1))"""


@router.get("/teachers")
def teachers(db: DB, me: User):
    check(me["role"] == "student")
    rows = db.execute(
        TEACHERS + " ORDER BY role='admin' DESC,id", (me["grade"], me["room"])
    )
    return [dict(r, titles=json.loads(r["titles"])) for r in rows]


@router.post("/messages", status_code=201)
def message(request: Request, payload: Message, db: DB, me: User):
    check(me["role"] == "student")
    check(payload.title.strip() and payload.body.strip(), "请填写反馈标题与内容", 422)
    with changing(db, request) as events:
        check(
            db.execute(
                TEACHERS + " AND id=?", (me["grade"], me["room"], payload.teacher)
            ).fetchone()
        )
        last = db.execute(
            "SELECT MAX(created) FROM feedback WHERE student=?", (me["id"],)
        ).fetchone()[0]
        ts = now()
        if last and last + 3600 > ts:
            seconds = last + 3600 - ts
            raise HTTPException(
                429,
                f"每小时可提交一次，请在 {(seconds + 59) // 60} 分钟后重试",
                headers={"Retry-After": str(seconds)},
            )
        fid = db.execute(
            "INSERT INTO feedback(student,teacher,title,body,created) VALUES(?,?,?,?,?)",
            (me["id"], payload.teacher, payload.title.strip(), payload.body, ts),
        ).lastrowid
        events.inbox.add(payload.teacher)
        events.views.add(me["id"])
    return {"id": fid}


@router.get("/messages")
def messages(
    db: DB,
    me: User,
    before: ID | None = None,
    pending: bool = False,
    limit: int = Query(20, ge=1, le=50),
):
    student = me["role"] == "student"
    sql = """SELECT f.id,f.title,f.body,f.created,f.reply_post,u.name,u.grade,u.room
          FROM feedback f JOIN users u ON """
    sql += (
        "u.id=f.teacher WHERE f.student=?"
        if student
        else "u.id=f.student WHERE f.teacher=?"
    )
    args = [me["id"]]
    sql += " AND f.deleted=0"
    if pending:
        sql += " AND f.reply_post IS NULL"
    if before is not None:
        sql += " AND f.id<?"
        args.append(before)
    return list(
        map(dict, db.execute(sql + " ORDER BY f.id DESC LIMIT ?", [*args, limit]))
    )


@router.post("/messages/{fid}/reply")
def reply(request: Request, fid: ID, payload: Reply, db: DB, me: Staff):
    check(me["perms"]["reply_feedback"], "无权回复反馈")
    check(payload.body.strip(), "请填写回复", 422)
    with changing(db, request) as events:
        row = db.execute(
            "SELECT * FROM feedback WHERE id=? AND teacher=? AND deleted=0",
            (fid, me["id"]),
        ).fetchone()
        check(row, "反馈不存在", 404)
        check(not row["reply_post"], "已经回复", 409)
        post = publish(
            db,
            me,
            Article(
                kind="feedback",
                title=row["title"],
                subtitle="老师回复了你的反馈",
                body=payload.body,
                audience=Audience(mode="students", ids=[row["student"]]),
            ),
            events,
            allow_reply=True,
        )
        db.execute("UPDATE feedback SET reply_post=? WHERE id=?", (post["id"], fid))
    return post


@router.get("/messages/{fid}")
def get_message(fid: ID, db: DB, me: User):
    can_mod = me["role"] == "admin" or user_perms(me).get("moderate")
    student = me["role"] == "student"
    sql = """SELECT f.id,f.student,f.teacher,f.title,f.body,f.created,f.reply_post,u.name,u.grade,u.room,p.body AS reply
          FROM feedback f LEFT JOIN posts p ON p.id=f.reply_post JOIN users u ON """
    sql += "u.id=f.teacher" if student else "u.id=f.student"
    if can_mod:
        row = db.execute(sql + " WHERE f.deleted=0 AND f.id=?", (fid,)).fetchone()
    elif student:
        row = db.execute(
            sql + " WHERE f.deleted=0 AND f.student=? AND f.id=?", (me["id"], fid)
        ).fetchone()
    else:
        row = db.execute(
            sql + " WHERE f.deleted=0 AND f.teacher=? AND f.id=?", (me["id"], fid)
        ).fetchone()
    check(row, "反馈不存在", 404)
    return dict(row)


@router.get("/posts/{pid}/statistics")
def statistics(pid: ID, db: DB, me: Staff):
    """Compute whole-post totals, independently of the 50-row results pages."""
    check(me["perms"]["view_summary"], "无权查看汇总")
    db.execute("BEGIN")
    try:
        if me["role"] == "admin" or user_perms(me).get("moderate"):
            row = db.execute(
                "SELECT title,kind,audience,total,reads,submitted,questions FROM posts WHERE id=? AND deleted=0",
                (pid,),
            ).fetchone()
        else:
            row = db.execute(
                "SELECT title,kind,audience,total,reads,submitted,questions FROM posts WHERE id=? AND author=? AND deleted=0",
                (pid, me["id"]),
            ).fetchone()
        check(row, "内容不存在或无权访问", 404)
        result = dict(row)
        choices = []
        for number, q in enumerate(json.loads(result.pop("questions")), 1):
            if q["type"] in ("single", "multiple"):
                choices.append(
                    dict(
                        number=number,
                        label=q["label"],
                        type=q["type"],
                        counts=dict.fromkeys(q["options"], 0),
                        answered=0,
                    )
                )
        if choices:
            for r in db.execute(
                "SELECT answers FROM recipients WHERE post=? AND sent_at IS NOT NULL",
                (pid,),
            ):
                answers = json.loads(r[0])
                for choice in choices:
                    value = answers[choice["number"] - 1]
                    if value:
                        selected = value if isinstance(value, list) else [value]
                        for key in selected:
                            if key in choice["counts"]:
                                choice["counts"][key] += 1
                        choice["answered"] += 1
        for choice in choices:
            choice["options"] = [
                {"label": label, "count": count}
                for label, count in choice.pop("counts").items()
            ]
        return {**result, "choices": choices}
    finally:
        db.rollback()


class ArticleEdit(Input):
    questions: list[Question] | None = Field(default=None, max_length=80)
    deadline: int | None = None
    title: str = Field(min_length=1, max_length=120)
    subtitle: str = Field(default="", max_length=200)
    body: str = Field(default="", max_length=100000)
    add_media: list[str] = Field(default_factory=list, max_length=9)
    remove_media: list[str] = Field(default_factory=list, max_length=9)
    public: bool | None = None
    revision: ID | None = None


def editable(db, me, pid, events, revision, allow_mod=False):
    post = get_post(db, me, pid, allow_mod)
    events.views.add(post["author"])
    check(
        revision is None or revision == post["revision"],
        "内容已被修改，请重新打开",
        409,
    )
    events.views.add(me["id"])
    events.views.update(
        row[0] for row in db.execute("SELECT uid FROM recipients WHERE post=?", (pid,))
    )
    return post


def detach(db, pid, ids):
    for ident in ids:
        row = db.execute(
            "DELETE FROM media WHERE post=? AND id=? RETURNING id,backend,poster",
            (pid, ident),
        ).fetchone()
        check(row, "附件不属于该发布", 422)
        db.execute("INSERT INTO media_cleanup VALUES(?,?,?)", tuple(row))


@router.patch("/posts/{pid}")
def edit(pid: ID, payload: ArticleEdit, request: Request, db: DB, me: Publisher):
    with changing(db, request) as events:
        post = editable(db, me, pid, events, payload.revision)
        is_form = post["kind"] in FORMS
        title = payload.title.strip()
        check(title, "请填写标题", 422)

        new_questions = post["questions"]
        if payload.questions is not None:
            candidate = [q.model_dump() for q in payload.questions]
            if candidate != post["questions"]:
                check(
                    is_form and bool(candidate),
                    "仅问卷和填报需要题目，且至少保留一道题目",
                    422,
                )
                check(
                    post["submitted"] == 0,
                    "已有学生提交，不可修改题目（可修改标题、正文或截止时间）",
                    409,
                )
                new_questions = candidate

        new_deadline = post["deadline"]
        if "deadline" in payload.model_fields_set:
            if payload.deadline != post["deadline"]:
                if payload.deadline is not None:
                    check(is_form, "仅问卷和填报支持设置截止时间", 422)
                    check(
                        now() < payload.deadline < 4102444800,
                        "截止时间需晚于当前时间",
                        422,
                    )
                new_deadline = payload.deadline

        public = post["public"] if payload.public is None else payload.public
        check(
            not public
            or (
                post["kind"] == "news"
                and post["audience_mode"] == "all"
                and user_perms(me)["publish_scope"] == "all"
                and not me["grade"]
                and not me["room"]
            ),
            "该内容不可向游客公开",
        )
        detach(db, pid, payload.remove_media)
        for ident in payload.add_media:
            linked = db.execute(
                "UPDATE media SET post=? WHERE id=? AND owner=? AND post IS NULL AND id NOT IN (SELECT media FROM scheduled_media)",
                (pid, ident, me["id"]),
            )
            check(linked.rowcount, "附件无效或已使用", 422)
        count = db.execute(
            "SELECT count(*) FROM media WHERE post=?", (pid,)
        ).fetchone()[0]
        check(
            count <= 9
            and payload.title.strip()
            and (payload.body.strip() or count or new_questions),
            "请填写标题、正文或附件，最多 9 个附件",
            422,
        )
        db.execute(
            """UPDATE posts SET title=?,subtitle=?,body=?,updated=?,public=?,questions=?,deadline=?,
                    revision=revision+1 WHERE id=?""",
            (
                payload.title.strip(),
                payload.subtitle,
                payload.body,
                now(),
                public,
                dump(new_questions),
                new_deadline,
                pid,
            ),
        )
        if post["kind"] in ("notice", "news"):
            db.execute("UPDATE posts SET reads=0 WHERE id=?", (pid,))
            db.execute("UPDATE recipients SET read_at=NULL WHERE post=?", (pid,))
        audit(db, me["id"], "edit", pid)
        result = get_post(db, me, pid)
    for ident in payload.remove_media:
        cleanup(db, request.app.state.storage, ident)
    return result


def remove_post(db, pid, actor_id):
    # Called within a write transaction after checking post or linked-feedback ownership.
    ids = [r[0] for r in db.execute("SELECT id FROM media WHERE post=?", (pid,))]
    detach(db, pid, ids)
    db.execute("UPDATE feedback SET reply_post=NULL WHERE reply_post=?", (pid,))
    db.execute("DELETE FROM scheduled_posts WHERE post=?", (pid,))
    db.execute("DELETE FROM recipients WHERE post=?", (pid,))
    # Keep IDs reserved so old URLs cannot open a new publication.
    db.execute(
        """UPDATE posts SET deleted=1,public=0,title='',subtitle='',body='',audience='',
        questions='[]',submitted=0,total=0,reads=0,updated=? WHERE id=?""",
        (now(), pid),
    )
    audit(db, actor_id, "delete", pid)
    return ids


@router.delete("/posts/{pid}")
def delete(pid: ID, request: Request, db: DB, me: Staff, revision: ID | None = None):
    with changing(db, request) as events:
        editable(db, me, pid, events, revision, allow_mod=True)
        ids = remove_post(db, pid, me["id"])
    for ident in ids:
        cleanup(db, request.app.state.storage, ident)
    return {"ok": True}


def withdraw_feedback(fid, request, db, me, reply_only):
    with changing(db, request) as events:
        row = db.execute(
            "SELECT student,teacher,reply_post FROM feedback WHERE id=? AND deleted=0",
            (fid,),
        ).fetchone()
        check(row, "反馈不存在", 404)
        check(
            me["id"] == row["teacher" if reply_only else "student"]
            or me["perms"]["moderate"]
        )
        ids = []
        if row["reply_post"]:
            # The sender can withdraw their own feedback together with its linked reply.
            pid = row["reply_post"]
            ids = remove_post(db, pid, me["id"])
        else:
            check(not reply_only, "尚无回复", 404)
        if not reply_only:
            # Keep the timestamp for the rolling hourly feedback limit.
            db.execute(
                "UPDATE feedback SET deleted=1,title='',body='' WHERE id=?", (fid,)
            )
        events.views.update([row["student"], row["teacher"]])
        audit(db, me["id"], "recall_reply" if reply_only else "recall_message", fid)
    for ident in ids:
        cleanup(db, request.app.state.storage, ident)
    return {"ok": True}


@router.delete("/messages/{fid}")
def recall_message(fid: ID, request: Request, db: DB, me: User):
    return withdraw_feedback(fid, request, db, me, False)


@router.delete("/messages/{fid}/reply")
def recall_reply(fid: ID, request: Request, db: DB, me: Staff):
    return withdraw_feedback(fid, request, db, me, True)


PUBLIC_NEWS = "kind='news' AND public=1 AND deleted=0 AND review_status='approved'"


@router.get("/guest/news")
def guest_news(db: DB, before: ID | None = None):
    sql = "SELECT id,title,subtitle,created,updated FROM posts WHERE " + PUBLIC_NEWS
    args = []
    if before:
        sql += " AND id<?"
        args.append(before)
    return list(map(dict, db.execute(sql + " ORDER BY id DESC LIMIT 20", args)))


@router.get("/guest/news/{pid}")
def guest_detail(pid: ID, db: DB):
    row = db.execute(
        "SELECT id,title,subtitle,body,created,updated FROM posts WHERE "
        + PUBLIC_NEWS
        + " AND id=?",
        (pid,),
    ).fetchone()
    check(row, "资讯已下架或未公开", 404)
    items = db.execute(
        "SELECT id,type,poster FROM media WHERE post=? ORDER BY rowid", (pid,)
    )
    return dict(row, media=list(map(dict, items)))


@router.get("/guest/news/{pid}/media/{ident}")
def guest_media(pid: ID, ident: str, request: Request, db: DB, poster: bool = False):
    row = db.execute(
        """SELECT m.* FROM media m JOIN posts p ON p.id=m.post
                   WHERE m.post=? AND m.id=? AND """
        + PUBLIC_NEWS,
        (pid, ident),
    ).fetchone()
    check(row and (not poster or row["poster"]), "附件不存在", 404)
    return request.app.state.storage.response(
        row, request.headers.get("range"), poster=poster
    )


@router.get("/moderation/items")
def moderation_items(
    db: DB,
    me: Moderator,
    kind: str = "all",
    status: str = "all",
    q: str = "",
    offset: int = Query(0, ge=0, le=10**8),
):
    items = []
    q_low = q.strip().lower()
    if kind in ("all", "notice", "news", "form", "survey", "tools"):
        p_sql = """SELECT p.id,p.kind,p.title,p.subtitle,p.body,p.audience,p.created,p.review_status,p.revision,
                          u.name AS author_name,u.username AS author_username
                   FROM posts p JOIN users u ON u.id=p.author
                   WHERE p.deleted=0 AND p.kind!='feedback'"""
        args = []
        if kind == "tools":
            p_sql += " AND p.kind IN ('form','survey')"
        elif kind != "all":
            p_sql += " AND p.kind=?"
            args.append(kind)
        if status in ("approved", "pending", "rejected"):
            p_sql += " AND p.review_status=?"
            args.append(status)
        if q_low:
            p_sql += " AND (instr(lower(p.title),?) OR instr(lower(u.name),?) OR instr(lower(u.username),?))"
            args.extend([q_low, q_low, q_low])
        for r in db.execute(p_sql, args):
            d = dict(r)
            d["item_type"] = "post"
            d["snippet"] = (d.pop("body", "") or "")[:120]
            items.append(d)
    if kind in ("all", "feedback") and status in ("all", "approved"):
        f_sql = """SELECT f.id,'feedback' AS kind,f.title,'' AS subtitle,f.body,
                          ('发送给 ' || t.name) AS audience,f.created,'approved' AS review_status,
                          s.name AS author_name,s.username AS author_username,f.reply_post
                   FROM feedback f JOIN users s ON s.id=f.student JOIN users t ON t.id=f.teacher WHERE f.deleted=0"""
        f_args = []
        if q_low:
            f_sql += " AND (instr(lower(f.title),?) OR instr(lower(s.name),?) OR instr(lower(s.username),?))"
            f_args.extend([q_low, q_low, q_low])
        for r in db.execute(f_sql, f_args):
            d = dict(r)
            d["item_type"] = "feedback"
            d["snippet"] = (d.pop("body", "") or "")[:120]
            items.append(d)
    items.sort(key=lambda x: (x["created"], x["id"]), reverse=True)
    return {"items": items[offset : offset + 50], "total": len(items)}


@router.post("/moderation/posts/{pid}/review")
def moderation_review_post(
    pid: ID, payload: ReviewPayload, request: Request, db: DB, me: Moderator
):
    with changing(db, request) as events:
        row = db.execute(
            "SELECT author FROM posts WHERE id=? AND deleted=0 AND kind!='feedback'",
            (pid,),
        ).fetchone()
        check(row, "内容不存在", 404)
        db.execute(
            "UPDATE posts SET review_status=?,revision=revision+1 WHERE id=?",
            (payload.status, pid),
        )
        events.views.add(row["author"])
        events.views.update(
            r[0] for r in db.execute("SELECT uid FROM recipients WHERE post=?", (pid,))
        )
        audit(db, me["id"], "review_" + payload.status, pid)
    return {"ok": True, "status": payload.status}
