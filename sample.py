"""Fictional seed data, only for the separate --demo database."""

from db import now, password_hash, write
from publishing import Article, publish


def seed(db):
    with write(db):
        if db.execute("SELECT 1 FROM users").fetchone():
            return
        # These public credentials are intentionally exclusive to the demo.
        for username, name, role, grade, room, manager, dept, titles in [
            (
                "admin",
                "管理员",
                "admin",
                "",
                "",
                1,
                "民族教育管理办公室",
                '["主任/副主任"]',
            ),
            (
                "teacher",
                "陈老师",
                "teacher",
                "",
                "",
                1,
                "民族教育管理办公室",
                '["内派教师"]',
            ),
            (
                "teacher2",
                "林老师",
                "teacher",
                "高一",
                "1班",
                0,
                "民族教育管理办公室",
                '["班主任"]',
            ),
            (
                "student",
                "林小禾",
                "student",
                "高一",
                "1班",
                0,
                "新疆籍学生联合会",
                '["副部长"]',
            ),
        ]:
            db.execute(
                "INSERT INTO users(username,name,role,grade,room,manager,department,titles,password) VALUES(?,?,?,?,?,?,?,?,?)",
                (
                    username,
                    name,
                    role,
                    grade,
                    room,
                    manager,
                    dept,
                    titles,
                    password_hash("DemoOnly2026"),
                ),
            )
        # The other sample roster entries cannot be used to sign in.
        import secrets

        locked = password_hash(secrets.token_urlsafe(32))
        for i in range(1, 96):
            db.execute(
                "INSERT INTO users(username,name,role,grade,room,password) VALUES(?,?,'student',?,?,?)",
                (
                    f"test{i:03}",
                    ["王一帆", "周可欣", "李明远"][i - 1] if i <= 3 else f"同学{i:02}",
                    ["高一", "高二", "高三"][i // 32],
                    f"{i // 16 % 2 + 1}班",
                    locked,
                ),
            )
        teacher = dict(db.execute("SELECT * FROM users WHERE id=2").fetchone())
        articles = [
            (
                "news",
                "校园里的四季，等你来记录",
                "校园摄影作品征集",
                "从教室窗外的树影到运动场的夕阳，欢迎用照片分享你眼中的校园。请将作品交给美术老师。",
                [],
                "all",
            ),
            (
                "news",
                "书香校园 · 一起读一本好书",
                "阅读社招新",
                "每周三下午四点，我们在图书馆二楼共读。带上你正在读的书，和大家交换读书笔记。",
                [],
                "all",
            ),
            (
                "feedback",
                "图书馆开放时间调整建议已采纳",
                "感谢大家的建议",
                "本周起，图书馆将在周五延长开放至 18:00，欢迎来馆阅读。",
                [],
                "grade",
            ),
            (
                "notice",
                "关于本周班会时间调整的通知",
                "请提前安排好学习时间",
                "本周五班会调整至下午第三节课，地点为各班教室。请带好成长记录册。",
                [],
                "class",
            ),
            (
                "news",
                "校园文化节开幕，青春与热爱相遇",
                "校园动态",
                "文化节在学校礼堂拉开帷幕。\n\n本周还将举办社团展示、校园音乐会和创意市集，欢迎同学们参与。",
                [],
                "all",
            ),
            (
                "survey",
                "学生食堂满意度问卷",
                "校园生活调研",
                "请根据最近一周的用餐体验填写。本问卷为实名问卷。",
                [
                    dict(
                        label="你对食堂的整体体验满意吗？",
                        type="single",
                        options=["满意", "一般", "有待改善"],
                    ),
                    dict(
                        label="希望增加哪些品类？",
                        type="multiple",
                        options=["面食", "蔬果", "汤粥"],
                    ),
                    dict(label="还有其他建议吗？", type="long", required=False),
                ],
                "all",
            ),
            (
                "form",
                "周末校园活动报名",
                "请在活动前完成报名",
                "本周六上午 9 点在体育馆集合，每人限报一个项目。",
                [
                    dict(
                        label="选择你想参加的活动",
                        type="single",
                        options=["羽毛球", "篮球", "健步走"],
                    ),
                    dict(label="备注", type="short", required=False),
                ],
                "grade",
            ),
            (
                "notice",
                "关于校园文化节活动安排的通知",
                "校园文化节 · 活动指南",
                "各位同学：\n\n本周五下午 2 点，校园文化节将在学校大礼堂举行。请各班提前 10 分钟到场，按班级有序入座。\n\n一、社团成果展示\n二、校园音乐会\n三、优秀作品分享\n\n期待大家的参与！",
                [],
                "all",
            ),
        ]
        for i, (kind, title, subtitle, body, questions, mode) in enumerate(articles):
            a = {"mode": mode}
            if mode != "all":
                a["grade"] = "高一"
            if mode == "class":
                a["room"] = "1班"
            pid = publish(
                db,
                teacher,
                Article(
                    kind=kind,
                    public=kind == "news",
                    title=title,
                    subtitle=subtitle,
                    body=body,
                    questions=questions,
                    audience=a,
                    deadline=now() + 604800 if questions else None,
                ),
            )["id"]
            ts = now() - [300000, 220000, 165000, 120000, 82000, 32000, 7200, 1200][i]
            db.execute("UPDATE posts SET created=? WHERE id=?", (ts, pid))
            # Populate read receipts only. Never fabricate submitted forms.
            n = db.execute(
                "UPDATE recipients SET read_at=? WHERE post=? AND uid>4 AND uid<=?",
                (ts + 300, pid, 4 + [68, 62, 23, 12, 78, 53, 21, 72][i]),
            ).rowcount
            db.execute("UPDATE posts SET reads=? WHERE id=?", (n, pid))
        for uid, title, body, age in [
            (7, "体育馆周末开放时间", "请问本周六体育馆下午开放吗？", 8800),
            (6, "关于图书馆座位的建议", "建议在自习区增加一些靠窗的座位。", 3600),
            (
                5,
                "校园文化节志愿者报名",
                "老师好，请问在哪里报名参加文化节的志愿服务？",
                600,
            ),
        ]:
            db.execute(
                "INSERT INTO feedback(student,teacher,title,body,created) VALUES(?,2,?,?,?)",
                (uid, title, body, now() - age),
            )
