"""Bounded Excel import and export using the current account and result permissions."""

import csv
import io
import json
from datetime import datetime, timedelta, timezone
from zipfile import BadZipFile, ZipFile
from zlib import error as CompressionError

from defusedxml.common import DefusedXmlException
from fastapi import APIRouter, Request, Response
from openpyxl import Workbook, load_workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.utils.exceptions import InvalidFileException
from starlette.concurrency import run_in_threadpool

from accounts import DB, HEADER, ID, Manager, Staff, scope, serialize_user
from db import check
from publishing import get_post

router = APIRouter(prefix="/api")
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MAX_UPLOAD = 1024 * 1024
MAX_EXPORT_ROWS = 5000
BEIJING = timezone(timedelta(hours=8))


def xlsx_as_csv(content):
    stream = io.BytesIO(content)
    try:
        with ZipFile(stream) as archive:
            entries = archive.infolist()
            check(
                len(entries) <= 1000
                and sum(entry.file_size for entry in entries) <= 16 * MAX_UPLOAD,
                "工作簿解压后过大，请拆分名单",
                413,
            )
            check(
                "xl/vbaProject.bin" not in archive.namelist(),
                "请使用不含宏的 XLSX 文件",
                422,
            )
        stream.seek(0)
        book = load_workbook(stream, read_only=True, keep_links=False)
        try:
            check(len(book.worksheets) == 1, "请保留一张账号工作表", 422)
            sheet = book.worksheets[0]
            sheet.reset_dimensions()
            output = io.StringIO()
            writer = csv.writer(output)
            width = 0
            for index, cells in enumerate(sheet.iter_rows(max_col=9), 1):
                check(index <= 101, "每批最多导入 100 人", 422)
                line = []
                for cell in cells:
                    raw = cell.value
                    check(
                        cell.data_type not in ("f", "e"),
                        f"第 {index} 行含公式或错误值，请改成文本",
                        422,
                    )
                    check(
                        raw is None or isinstance(raw, (str, int)),
                        f"第 {index} 行含非文本内容",
                        422,
                    )
                    value = "" if raw is None else str(raw)
                    check(
                        len(value) <= 200 and "\n" not in value and "\r" not in value,
                        f"第 {index} 行单元格过长或包含换行",
                        422,
                    )
                    line.append(value)
                if index == 1:
                    while line and not line[-1]:
                        line.pop()
                    width = len(line)
                    check(
                        line in (HEADER, HEADER + ["职务"], HEADER + ["职务", "头像"]),
                        "请使用账号导入模板表头",
                        422,
                    )
                check(not any(line[width:]), f"第 {index} 行列数与表头不符", 422)
                if any(line):
                    writer.writerow(line[:width])
            check(width, "工作簿为空", 422)
            return output.getvalue()
        finally:
            book.close()
    except (
        BadZipFile,
        CompressionError,
        InvalidFileException,
        DefusedXmlException,
        KeyError,
        OSError,
        ValueError,
        TypeError,
        IndexError,
        OverflowError,
        SyntaxError,
        RuntimeError,
    ):
        check(False, "无法读取工作簿，请用账号模板另存为 XLSX", 422)


@router.post("/accounts/xlsx/preview")
async def preview_xlsx(request: Request, me: Manager):
    check(
        request.headers.get("content-type", "").split(";", 1)[0] == XLSX,
        "请上传 XLSX",
        415,
    )
    data = bytearray()
    async for chunk in request.stream():
        check(len(data) + len(chunk) <= MAX_UPLOAD, "XLSX 文件超过 1 MiB", 413)
        data.extend(chunk)
    return {"csv": await run_in_threadpool(xlsx_as_csv, data)}


def workbook_response(filename, sheet_name, heading, rows):
    book = Workbook(write_only=True)
    sheet = book.create_sheet(sheet_name)
    sheet.freeze_panes = "A2"
    with io.BytesIO() as output:
        # Explicit text cells preserve leading zeroes and prevent formula execution.
        def cells(row):
            for value in row:
                text = (
                    "" if value is None else ILLEGAL_CHARACTERS_RE.sub("", str(value))
                )
                cell = WriteOnlyCell(sheet, value=text)
                cell.data_type = "s"
                yield cell

        sheet.append(cells(heading))
        for row in rows:
            sheet.append(cells(row))
        book.save(output)
        return Response(
            output.getvalue(),
            media_type=XLSX,
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
            },
        )


@router.get("/accounts/xlsx/template")
def template(me: Manager):
    return workbook_response(
        "accounts-template.xlsx", "账号", HEADER + ["职务", "头像"], []
    )


@router.get("/accounts/xlsx/export")
def export_accounts(db: DB, me: Manager):
    where, args = scope(me)
    rows = db.execute(
        f"""SELECT username,name,role,grade,room,manager,titles,avatar,perms
        FROM users WHERE role IN ('student','teacher') AND {where} ORDER BY id LIMIT ?""",
        [*args, MAX_EXPORT_ROWS + 1],
    ).fetchall()
    check(len(rows) <= MAX_EXPORT_ROWS, "名录超过导出上限（5000 人）", 413)

    def values():
        for row in rows:
            user = serialize_user(row)
            yield (
                user["username"],
                user["name"],
                "学生" if user["role"] == "student" else "教师",
                user["grade"],
                user["room"],
                "是" if user["manager"] else "否",
                user["duties"],
                user["avatar"],
            )

    return workbook_response(
        "accounts.xlsx", "账号名录", HEADER + ["职务", "头像"], values()
    )


def local_time(stamp):
    return (
        datetime.fromtimestamp(stamp, BEIJING).strftime("%Y-%m-%d %H:%M:%S")
        if stamp is not None
        else ""
    )


@router.get("/posts/{pid}/results.xlsx")
def export_results(pid: ID, db: DB, me: Staff):
    check(me["perms"]["view_summary"], "无权查看汇总")
    post = get_post(db, me, pid, allow_mod=True)
    rows = db.execute(
        """SELECT u.name,u.username,u.grade,u.room,r.read_at,r.sent_at,r.answers
        FROM recipients r JOIN users u ON r.uid=u.id
        WHERE r.post=? ORDER BY r.uid LIMIT ?""",
        (pid, MAX_EXPORT_ROWS + 1),
    ).fetchall()
    check(len(rows) <= MAX_EXPORT_ROWS, "人数超过导出上限（5000 人）", 413)
    heading = [
        "姓名",
        "账号",
        "年级",
        "班级",
        "已读时间（北京时间）",
        "提交时间（北京时间）",
    ]
    heading.extend(q["label"] for q in post["questions"])

    def values():
        for row in rows:
            answers = json.loads(row["answers"]) if row["answers"] else []
            yield [
                *tuple(row)[:4],
                local_time(row["read_at"]),
                local_time(row["sent_at"]),
            ] + ["；".join(a) if isinstance(a, list) else a for a in answers]

    return workbook_response(f"results-{pid}.xlsx", "结果", heading, values())
