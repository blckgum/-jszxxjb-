"""Run an end-to-end check with a disposable local server, fictional users and a phone viewport."""

import socket
import tempfile
import threading
import time
import shutil
from pathlib import Path
import sys

import uvicorn
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from main import create_app


def check(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(5000)
    page.goto(url + "/phone")
    f = page.frame_locator("iframe")

    def click(text):
        f.get_by_text(text, exact=True).first.click()

    def switch(name):
        page.get_by_text(name + "端", exact=True).click()
        expect(f.locator(".profile")).to_contain_text(name + "端")

    click("教师端")
    expect(f.locator(".profile")).to_contain_text("教师端")
    for s in ["360,800", "430,932", "390,844"]:
        page.locator("select").select_option(s)
        assert f.locator("body").evaluate("b=>b.scrollWidth<=window.innerWidth")
    click("创建问卷")
    f.locator("[name=title]").fill("测试社团问卷")
    f.locator(".q").fill("参加哪个社团？")
    f.locator(".options").fill("篮球社\n书法社")
    f.locator("#mode").select_option("students")
    f.get_by_text("林小禾", exact=False).first.click()
    expect(f.locator("#count")).to_contain_text("1 名学生")
    click("确认发布")
    expect(f.locator("main")).to_contain_text("测试社团问卷")
    switch("学生")
    click("测试社团问卷")
    click("书法社")
    click("确认提交")
    expect(f.locator("#rows")).to_contain_text("已提交")
    click("反馈")
    click("提交反馈")
    f.locator("[name=teacher]").select_option(label="陈老师")
    f.locator("[name=title]").fill("测试反馈")
    f.locator("[name=body]").fill("报名成功了吗")
    f.locator("#write button").click()
    expect(f.locator("#rows")).to_contain_text("测试反馈")
    switch("教师")
    click("测试反馈")
    f.locator("[name=body]").fill("已经收到")
    click("发送回复")
    expect(f.locator("#rows")).to_contain_text("已回复")
    click("首页")
    click("测试社团问卷")
    click("查看收件明细")
    click("查看回答")
    expect(f.locator("#results")).to_contain_text("书法社")
    switch("管理员")
    click("账号管理")
    csv = "账号,姓名,角色,年级,班级,可管理学生账号\nnew001,演示一,学生,高一,1班,否\nnew002,演示二,学生,高一,1班,否"
    f.locator("input[type=file]").set_input_files(
        dict(name="roster.csv", mimeType="text/csv", buffer=csv.encode())
    )
    click("导入账号")
    expect(f.locator("code")).to_have_count(2)
    click("返回账号管理")
    f.locator("#find").fill("new00")
    expect(f.locator(".acc")).to_have_count(2)
    f.locator("#all").check()
    click("批量停用")
    expect(f.locator("#accounts")).to_contain_text("已停用")
    assert not errors, errors
    print(
        "Phone checks passed: sizes, survey, feedback, reply, results, import, bulk disable"
    )


if __name__ == "__main__":
    with (
        tempfile.TemporaryDirectory() as tmp,
        socket.socket() as sock,
        sync_playwright() as p,
    ):
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        server = uvicorn.Server(
            uvicorn.Config(create_app(tmp, True, False), log_level="error")
        )
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        for _ in range(200):
            if server.started:
                break
            time.sleep(0.05)
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        try:
            check(
                browser.new_page(viewport=dict(width=1024, height=960)),
                f"http://127.0.0.1:{port}",
            )
        finally:
            browser.close()
            server.should_exit = True
            thread.join(5)
