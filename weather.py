"""同源天气代理。

浏览器默认只请求本站 ``/api/weather``（受 CSP 与内网边界保护），由服务端访问
Open-Meteo 并做内存缓存：默认成功缓存 30 分钟，失败后 60 秒内不重复请求上游，
有旧数据时优先返回旧数据，保证弱网/断网时页面仍能显示上一次的天气。

前端可通过 ``?lat=&lon=`` 传入设备定位结果；不传时使用环境变量
``HLY_WEATHER_LAT`` / ``HLY_WEATHER_LON``（默认上海金山）。
"""

import json
import os
import threading
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api")

UPSTREAM = "https://api.open-meteo.com/v1/forecast"
DEFAULT_LAT = "30.74"  # 上海金山
DEFAULT_LON = "121.34"
DEFAULT_TTL = 1800.0
DEFAULT_RETRY = 60.0
DEFAULT_TIMEOUT = 4.0
MAX_CACHE = 32

_lock = threading.Lock()
_caches = {}


def _env_float(name, default):
    try:
        return float(os.getenv(name, "") or default)
    except ValueError:
        return default


def _cache_key(lat, lon):
    if lat is None or lon is None:
        return (None, None)
    return (round(float(lat), 2), round(float(lon), 2))


def _upstream_url(lat=None, lon=None):
    latitude = (
        f"{float(lat):.4f}"
        if lat is not None
        else os.getenv("HLY_WEATHER_LAT", DEFAULT_LAT).strip() or DEFAULT_LAT
    )
    longitude = (
        f"{float(lon):.4f}"
        if lon is not None
        else os.getenv("HLY_WEATHER_LON", DEFAULT_LON).strip() or DEFAULT_LON
    )
    query = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_probability_max"
        ),
        "timezone": "Asia/Shanghai",
        "forecast_days": "7",
    }
    return UPSTREAM + "?" + urlencode(query)


def fetch(lat=None, lon=None):
    """Fetch the upstream forecast once and keep only the fields the UI uses."""
    timeout = _env_float("HLY_WEATHER_TIMEOUT", DEFAULT_TIMEOUT)
    request = Request(
        _upstream_url(lat, lon), headers={"User-Agent": "Hongliuyun/1.4"}
    )
    with urlopen(request, timeout=timeout) as response:
        data = json.load(response)
    if not isinstance(data, dict) or not data.get("current") or not data.get("daily"):
        raise ValueError("invalid weather payload")
    return {"current": data["current"], "daily": data["daily"]}


def _state(key):
    """Return the cache entry for *key*, bounded to MAX_CACHE locations."""
    state = _caches.get(key)
    if state is None:
        if len(_caches) >= MAX_CACHE:
            oldest = min(
                _caches,
                key=lambda k: _caches[k]["at"] or _caches[k]["failed_at"],
            )
            _caches.pop(oldest, None)
        state = {"at": 0.0, "payload": None, "failed_at": 0.0}
        _caches[key] = state
    return state


def reset_cache():
    with _lock:
        _caches.clear()


def _unavailable(retry):
    return HTTPException(
        status_code=503,
        detail="天气服务暂不可用",
        headers={"Retry-After": str(max(1, int(retry)))},
    )


def get_weather(lat=None, lon=None):
    key = _cache_key(lat, lon)
    now = time.time()
    ttl = max(0.0, _env_float("HLY_WEATHER_TTL", DEFAULT_TTL))
    retry = max(0.0, _env_float("HLY_WEATHER_RETRY", DEFAULT_RETRY))
    with _lock:
        state = _state(key)
        if state["payload"] is not None and now - state["at"] < ttl:
            return state["payload"]
        if now - state["failed_at"] < retry:
            if state["payload"] is not None:
                return state["payload"]
            raise _unavailable(retry)
    try:
        payload = fetch(lat, lon)
    except Exception:
        with _lock:
            state = _state(key)
            state["failed_at"] = now
            stale = state["payload"]
        if stale is not None:
            return stale
        raise _unavailable(retry) from None
    with _lock:
        state = _state(key)
        state.update(at=now, payload=payload, failed_at=0.0)
    return payload


@router.get("/weather")
def weather(
    lat: float | None = Query(default=None, ge=-90, le=90),
    lon: float | None = Query(default=None, ge=-180, le=180),
):
    if (lat is None) != (lon is None):
        raise HTTPException(status_code=422, detail="纬度和经度需同时提供")
    return get_weather(lat, lon)
