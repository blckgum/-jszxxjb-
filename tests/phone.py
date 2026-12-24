"""Run an end-to-end check with a disposable local server, fictional users and a phone viewport."""

import socket
import sys
import tempfile
import threading
import time
from pathlib import Path

import uvicorn
from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from main import create_app
from browser import find_browser


def check(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(10000)
    page.goto(url + "/phone")
    f = page.frame_locator("iframe")

    def click(text):
        f.get_by_text(text, exact=True).first.click()

    def action(key):
        f.locator(f'[data-action="{key}"]:visible').first.click()

    def switch(name):
        page.get_by_text(name + "端", exact=True).click()
        expect(page.locator("#roles button.active")).to_have_text(name + "端")

    for size in ["360,800", "430,932", "390,844", "1280,800", "800,1280"]:
        page.locator("select").select_option(size)
        expect(f.locator("#login")).to_be_visible()
        assert f.locator("body").evaluate("b=>b.scrollWidth<=window.innerWidth+1")
    page.locator("select").select_option("1280,800")
    page.locator("#rotate").click()
    expect(page.locator("#dim-label")).to_contain_text("竖屏")
    page.locator("#rotate").click()
    page.locator("select").select_option("390,844")
    switch("教师")
    action("go:create/form")
    f.locator("[name=title]").fill("测试社团问卷")
    f.locator(".q").fill("参加哪个社团？")
    f.locator(".options").fill("篮球社\n书法社")
    f.locator('label:has(input[name="aud_mode"][value="students"])').click()
    f.get_by_text("林小禾", exact=False).first.click()
    expect(f.locator("#count")).to_contain_text("1 名学生")
    click("确认发布")
    expect(f.locator("main")).to_contain_text("测试社团问卷")
    switch("学生")
    click("测试社团问卷")
    click("书法社")
    click("确认提交")
    expect(f.locator("#rows")).to_contain_text("已提交")
    action("go:feedback")
    action("go:write")
    f.locator('label:has(input[name="teacher"][value="2"])').click()
    f.locator("[name=title]").fill("测试反馈")
    f.locator("[name=body]").fill("报名成功了吗")
    f.locator("#write button").click()
    expect(f.locator("#rows")).to_contain_text("测试反馈")
    switch("教师")
    expect(f.locator(".shell")).to_have_attribute(
        "data-shell-key", "teacher|teacher|1|0|1|1"
    )
    click("测试反馈")
    f.locator("[name=body]").fill("已经收到")
    click("发送回复")
    expect(f.locator("#rows")).to_contain_text("已回复")
    action("go:home")
    click("测试社团问卷")
    click("查看收件明细")
    click("查看回答")
    expect(f.locator("#results")).to_contain_text("书法社")
    page.locator("select").select_option("1280,800")
    switch("管理员")
    action("go:accounts")
    action("acc-tab:import")
    csv = "账号,姓名,角色,年级,班级,可管理学生账号\nnew001,演示一,学生,高一,1班,否\nnew002,演示二,学生,高一,1班,否"
    f.locator("#import input[type=file]").set_input_files(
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
    page.locator("select").select_option("1280,800")
    action("go:moderation")
    expect(f.locator("#mod-search")).to_be_visible()
    assert page.evaluate("""async () => {
        const {init} = await import('/plugins/charts.min.js')
        const chart=init(document.createElement("div"),null,{width:240,height:160})
        chart.setOption({animation:false,series:[{type:'pie',data:[1,2]}]})
        const ok = chart.getDataURL().startsWith('data:image/png')
        chart.dispose()
        return ok
    }""")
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
        browser = p.chromium.launch(executable_path=find_browser())
        try:
            check(
                browser.new_page(viewport=dict(width=1024, height=960)),
                f"http://127.0.0.1:{port}",
            )
        finally:
            browser.close()
            server.should_exit = True
            thread.join(5)
