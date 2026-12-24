"""Desktop browser smoke test. Use only against the loopback demo."""

import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from browser import find_browser

URL = "http://127.0.0.1:3000"


def inspect_desktop(page):
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    assert page.request.get(URL + "/api/config").json()["demo"]
    page.goto(URL)
    expect(page.locator("#login")).to_be_visible()

    def action(key):
        page.locator(f'[data-action="{key}"]:visible').first.click()

    def capture(name):
        if os.environ.get("HLY_SCREENSHOTS"):
            page.screenshot(
                path=str(Path(os.environ["HLY_SCREENSHOTS"]) / f"{name}.png"),
                animations="disabled",
            )

    def check_about():
        expect(page.locator(".hly-about")).to_contain_text("28届武治宇、28届彭梓轩")
        expect(page.locator(".hly-about")).not_to_contain_text("*")
        expect(page.locator(".hly-about footer b")).to_have_text([
            "Python", "Open-Meteo", "FastAPI", "SQLite", "OpenAI", "Google"
        ])
        expect(page.locator(".hly-about img")).to_have_count(7)
        for image in page.locator(".hly-about img").all():
            expect(image).to_have_js_property("complete", True)
            assert image.evaluate("img => img.naturalWidth > 0")
        expect(page.get_by_text("返回登录", exact=True)).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    expect(page.locator('[data-action="go:about"]')).to_have_count(0)
    capture("login-desktop")
    action("go:settings")
    action("go:settings/about")
    check_about()
    capture("about-desktop-light")
    action("close-about")
    expect(page).to_have_url(URL + "/#settings")
    action("back:login")
    action("demo:teacher")
    expect(page.locator(".hero-banner")).to_be_visible()
    capture("teacher-desktop")
    action("go:weather")
    expect(page.locator("#weather-page-root .wp-day-row")).to_have_count(7, timeout=30000)
    capture("weather-desktop")
    action("go:settings")
    expect(page.locator("#theme-desc-box")).to_be_visible()
    action("set-mode:dark")
    expect(page.locator("html")).to_have_attribute("data-mode", "dark")
    action("go:settings/about")
    check_about()
    expect(page.locator("#toast")).to_be_empty()
    capture("about-desktop-dark")
    page.go_back()
    expect(page).to_have_url(URL + "/#settings")
    action("go:settings/about")
    action("close-about")
    expect(page).to_have_url(URL + "/#settings")
    expect(page.locator(".settings-single-wrap")).to_be_visible()
    expect(page.locator(".sidebar-profile")).to_be_visible()
    action("go:home")
    expect(page.locator(".hero-banner")).to_be_visible()
    action("go:news")
    expect(page.locator("#rows")).to_be_visible()
    assert not errors, errors
    print(
        "Desktop login, teacher home, settings, day/night about, toolbar and browser back passed."
    )


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=find_browser())
        try:
            inspect_desktop(browser.new_page(viewport={"width": 1440, "height": 1000}))
        finally:
            browser.close()
