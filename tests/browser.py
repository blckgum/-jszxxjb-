"""Locate a Chromium-based browser for the optional Playwright smoke tests.

Order: HLY_BROWSER env var -> PATH (chromium/msedge/chrome) -> standard Windows
install paths. Playwright's bundled Chromium is not required: Edge or Chrome
work through ``executable_path`` and avoid downloading a second browser.
"""

import os
import shutil
from pathlib import Path

_STANDARD_PATHS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
)


def find_browser():
    explicit = os.environ.get("HLY_BROWSER")
    if explicit:
        if not Path(explicit).exists():
            raise RuntimeError(f"HLY_BROWSER 指向的浏览器不存在: {explicit}")
        return explicit
    for name in ("chromium", "chromium-browser", "msedge", "chrome"):
        found = shutil.which(name)
        if found:
            return found
    for path in _STANDARD_PATHS:
        if Path(path).exists():
            return path
    raise RuntimeError(
        "未找到 Chromium/Edge/Chrome 浏览器，请安装其中任意一个或设置 HLY_BROWSER"
    )
