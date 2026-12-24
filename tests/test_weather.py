import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import weather
from main import create_app

PAYLOAD = {
    "current": {
        "temperature_2m": 9.0,
        "relative_humidity_2m": 62,
        "weather_code": 2,
        "wind_speed_10m": 14.0,
    },
    "daily": {
        "time": ["2026-12-24"],
        "weather_code": [2],
        "temperature_2m_max": [12.0],
        "temperature_2m_min": [4.0],
        "precipitation_probability_max": [10],
    },
}


class Weather(unittest.TestCase):
    def setUp(self):
        weather.reset_cache()
        self.temp = tempfile.TemporaryDirectory()
        self.client = TestClient(create_app(self.temp.name, True, False))

    def tearDown(self):
        self.temp.cleanup()
        weather.reset_cache()

    def test_public_same_origin_route(self):
        with patch.object(weather, "fetch", return_value=PAYLOAD) as fetch:
            result = self.client.get("/api/weather")
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json(), PAYLOAD)
        fetch.assert_called_once_with(None, None)
        # 主路径同源；CSP 只额外放行 Open-Meteo 作为前端直连兜底。
        source = (Path(__file__).resolve().parents[1] / "web" / "weather.js").read_text(
            encoding="utf-8"
        )
        self.assertIn("'/api/weather'", source)
        self.assertIn("api.open-meteo.com", source)
        self.assertIn("getCurrentPosition", source)
        csp = result.headers.get("content-security-policy", "")
        self.assertIn("connect-src 'self' https://api.open-meteo.com", csp)

    def test_geolocation_coordinates_forwarded_and_cached_separately(self):
        with patch.object(weather, "fetch", return_value=PAYLOAD) as fetch:
            first = self.client.get("/api/weather?lat=39.9042&lon=116.4074")
            again = self.client.get("/api/weather?lat=39.90&lon=116.41")
            default = self.client.get("/api/weather")
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(again.status_code, 200, again.text)
        self.assertEqual(default.status_code, 200, default.text)
        self.assertEqual(
            fetch.call_args_list,
            [
                unittest.mock.call(39.9042, 116.4074),
                unittest.mock.call(None, None),
            ],
        )

    def test_lat_lon_must_be_paired_and_in_range(self):
        self.assertEqual(self.client.get("/api/weather?lat=30.74").status_code, 422)
        self.assertEqual(self.client.get("/api/weather?lon=121.34").status_code, 422)
        self.assertEqual(
            self.client.get("/api/weather?lat=100&lon=121.34").status_code, 422
        )
        self.assertEqual(
            self.client.get("/api/weather?lat=30.74&lon=200").status_code, 422
        )

    def test_cache_hit(self):
        with patch.object(weather, "fetch", return_value=PAYLOAD) as fetch:
            self.assertEqual(self.client.get("/api/weather").status_code, 200)
            self.assertEqual(self.client.get("/api/weather").status_code, 200)
        fetch.assert_called_once()

    def test_failure_without_cache_returns_503_and_negative_cache(self):
        with patch.object(weather, "fetch", side_effect=OSError("offline")) as fetch:
            first = self.client.get("/api/weather")
            second = self.client.get("/api/weather")
        self.assertEqual(first.status_code, 503)
        self.assertEqual(second.status_code, 503)
        self.assertIn("Retry-After", first.headers)
        fetch.assert_called_once()

    def test_stale_payload_is_served_when_refresh_fails(self):
        with patch.object(weather, "fetch", return_value=PAYLOAD):
            self.assertEqual(self.client.get("/api/weather").status_code, 200)
        # 让成功缓存过期
        weather._caches[weather._cache_key(None, None)]["at"] = 0
        with patch.object(weather, "fetch", side_effect=OSError("offline")):
            result = self.client.get("/api/weather")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), PAYLOAD)

    def test_upstream_url_includes_coordinates(self):
        with patch.dict("os.environ", {}, clear=False):
            url = weather._upstream_url(39.9042, 116.4074)
        self.assertIn("latitude=39.9042", url)
        self.assertIn("longitude=116.4074", url)
        default = weather._upstream_url()
        self.assertIn("30.74", default)
        self.assertIn("121.34", default)


if __name__ == "__main__":
    unittest.main()
