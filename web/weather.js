(function (global) {
  'use strict';

  const CACHE_KEY = 'hly_weather_v2';
  const CACHE_TTL = 30 * 60 * 1000; // 30 分钟
  // 主路径：同源代理，由后端 weather.py 访问 Open-Meteo 并缓存，避免 CSP 拦截、
  // 避免平板所在内网暴露第三方请求，也减少弱网下的等待。
  const API_URL = '/api/weather';
  // 兜底路径：后端代理不可用（或纯静态部署）时，浏览器直连 Open-Meteo。
  // 需要在 CSP 中允许该来源；无外网或 HTTP 局域网页面（混合内容）时仍会失败并回退示例数据。
  const DIRECT_URL = 'https://api.open-meteo.com/v1/forecast';
  const DEFAULT_POSITION = { lat: 30.74, lon: 121.34 }; // 上海金山
  const FIELDS = {
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  };

  // 上海金山离线/失败兜底示例数据
  function createFallbackData() {
    const today = new Date();
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getTime() + i * 86400000);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    });

    return {
      isFallback: true,
      updatedAt: Date.now(),
      location: '上海金山',
      current: {
        time: `${dates[0]}T12:00`,
        temperature_2m: 9,
        relative_humidity_2m: 62,
        weather_code: 2,
        wind_speed_10m: 14,
      },
      daily: {
        time: dates,
        weather_code: [2, 1, 3, 61, 2, 0, 1],
        temperature_2m_max: [12, 13, 11, 10, 11, 13, 14],
        temperature_2m_min: [4, 5, 6, 5, 3, 4, 5],
        precipitation_probability_max: [10, 5, 20, 75, 15, 0, 10],
      },
    };
  }

  // WMO 天气代码 -> 中文名称
  function weatherCodeLabel(code) {
    const map = {
      0: '晴',
      1: '大部晴朗',
      2: '多云',
      3: '阴',
      45: '雾',
      48: '冻雾',
      51: '毛毛雨',
      53: '小毛雨',
      55: '密毛雨',
      56: '冻毛雨',
      57: '强冻毛雨',
      61: '小雨',
      63: '中雨',
      65: '大雨',
      66: '冻雨',
      67: '强冻雨',
      71: '小雪',
      73: '中雪',
      75: '大雪',
      77: '雪粒',
      80: '阵雨',
      81: '中阵雨',
      82: '强阵雨',
      85: '阵雪',
      86: '强阵雪',
      95: '雷阵雨',
      96: '雷雨夹冰雹',
      99: '强雷雨冰雹',
    };
    return map[code] || '未知';
  }

  // WMO 天气代码 -> 图标分类
  function weatherIconKind(code) {
    if (code === 0 || code === 1) return 'sun';
    if (code === 2 || code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 95 && code <= 99) return 'thunder';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    return 'cloud';
  }

  // 校园穿衣与带伞建议（<= 40 字）
  function buildClothingAdvice(cur, todayMax, todayMin, rainProb) {
    const temp = Number(cur && cur.temperature_2m);
    const wind = Number(cur && cur.wind_speed_10m) || 0;
    const diff = Number(todayMax) - Number(todayMin);
    const rain = Number(rainProb) || 0;

    let wear = '校服配长袖打底';
    if (temp <= 5) {
      wear = '厚羽绒服加保暖内搭';
    } else if (temp <= 12) {
      wear = '冲锋衣或呢大衣叠穿';
    } else if (temp <= 19) {
      wear = '卫衣或薄外套校服';
    } else if (temp <= 26) {
      wear = '短袖校服备薄衫';
    } else {
      wear = '透气短袖注意防晒';
    }

    const tips = [];
    if (rain >= 60) {
      tips.push('有雨带伞');
    } else if (rain >= 30) {
      tips.push('备折叠伞');
    }
    if (wind >= 20) {
      tips.push('风大防寒');
    } else if (diff >= 10) {
      tips.push('温差大易着凉');
    }

    const advice = tips.length ? `${wear}，${tips.join('，')}。` : `${wear}，体感舒适。`;
    return advice.slice(0, 40);
  }

  // 读取有效缓存
  function getCached() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.updatedAt) return null;
      if (Date.now() - parsed.updatedAt > CACHE_TTL) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  // 写入缓存
  function setCached(data) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      }
    } catch {
      // 忽略隐私模式或配额异常
    }
  }

  // 读取设备定位；不支持、被拒绝或超时都返回 null，随后使用默认位置。
  // 浏览器要求安全上下文（HTTPS 或 localhost）才会允许定位。
  function geolocate() {
    return new Promise((resolve) => {
      if (!global.navigator || !global.navigator.geolocation) {
        resolve(null);
        return;
      }
      let settled = false;
      const finish = (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };
      const timer = setTimeout(() => finish(null), 3500);
      try {
        global.navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            const lat = Number(pos.coords.latitude);
            const lon = Number(pos.coords.longitude);
            finish(Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null);
          },
          () => {
            clearTimeout(timer);
            finish(null);
          },
          { enableHighAccuracy: false, timeout: 3000, maximumAge: 10 * 60 * 1000 },
        );
      } catch {
        clearTimeout(timer);
        finish(null);
      }
    });
  }

  async function fetchJson(url, timeoutMs) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        signal: controller ? controller.signal : undefined,
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || !json.current || !json.daily) {
        throw new Error('Invalid weather payload');
      }
      return json;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function directUrl(pos) {
    const query = [
      ['latitude', pos.lat.toFixed(4)],
      ['longitude', pos.lon.toFixed(4)],
      ['current', FIELDS.current],
      ['daily', FIELDS.daily],
      ['timezone', 'Asia/Shanghai'],
      ['forecast_days', '7'],
    ]
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    return `${DIRECT_URL}?${query}`;
  }

  // 加载天气数据：本地缓存 -> 设备定位 -> 本站 /api/weather -> 直连 Open-Meteo -> 兜底数据
  async function load(forceRefresh = false) {
    if (!forceRefresh) {
      const cached = getCached();
      if (cached) return cached;
    }

    if (typeof fetch !== 'function' || (global.location && global.location.protocol === 'file:')) {
      return createFallbackData();
    }

    const pos = await geolocate();
    const target = pos || DEFAULT_POSITION;
    const place = pos ? '当前位置' : '上海金山';
    let json = null;
    try {
      const query = pos
        ? `?lat=${encodeURIComponent(pos.lat)}&lon=${encodeURIComponent(pos.lon)}`
        : '';
      json = await fetchJson(API_URL + query, 6000);
    } catch {
      try {
        json = await fetchJson(directUrl(target), 6000);
      } catch {
        return createFallbackData();
      }
    }

    const data = {
      isFallback: false,
      updatedAt: Date.now(),
      location: place,
      current: json.current,
      daily: json.daily,
    };
    setCached(data);
    return data;
  }

  global.HLY_WEATHER = {
    load,
    getCached,
    weatherCodeLabel,
    weatherIconKind,
    buildClothingAdvice,
  };
})(window);
