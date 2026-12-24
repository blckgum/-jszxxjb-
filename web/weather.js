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
      wear = '冬季校服加厚羽绒服';
    } else if (temp <= 12) {
      wear = '冬季校服内搭毛衣或卫衣，加件保暖外套';
    } else if (temp <= 19) {
      wear = '校服外套配长袖或卫衣';
    } else if (temp <= 26) {
      wear = '短袖校服备件薄外套';
    } else {
      wear = '透气短袖校服，注意防晒';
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
  // 纯静态 file:// 演示模式跳过定位与 /api/weather，联网时直连 Open-Meteo，离线自动回退示例数据。
  async function load(forceRefresh = false) {
    if (!forceRefresh) {
      const cached = getCached();
      if (cached) return cached;
    }

    if (typeof fetch !== 'function') {
      return createFallbackData();
    }

    const isFile = Boolean(global.location && global.location.protocol === 'file:');
    const pos = isFile ? null : await geolocate();
    const target = pos || DEFAULT_POSITION;
    const place = pos ? '当前位置' : '上海金山';
    let json = null;
    if (isFile) {
      try {
        json = await fetchJson(directUrl(target), 5000);
      } catch {
        return createFallbackData();
      }
    } else {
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

  function windLevel(kmh) {
    const v = Number(kmh) || 0;
    if (v < 1) return { level: '0 级', label: '无风' };
    if (v < 6) return { level: '1 级', label: '软风' };
    if (v < 12) return { level: '2 级', label: '轻风' };
    if (v < 20) return { level: '3 级', label: '微风' };
    if (v < 29) return { level: '4 级', label: '和风' };
    if (v < 39) return { level: '5 级', label: '清风' };
    if (v < 50) return { level: '6 级', label: '强风' };
    return { level: '7 级+', label: '大风' };
  }

  // 生成手机天气 App 级详情（出行建议、穿衣分层、今日时段趋势、6 项生活指数）
  function buildWeatherDetail(data) {
    if (!data || !data.current || !data.daily) return null;
    const cur = data.current;
    const temp = Math.round(Number(cur.temperature_2m ?? 0));
    const humidity = Math.round(Number(cur.relative_humidity_2m ?? 60));
    const wind = Math.round(Number(cur.wind_speed_10m ?? 0));
    const code = Number(cur.weather_code ?? 2);
    const tmax = Math.round(Number(data.daily.temperature_2m_max?.[0] ?? temp));
    const tmin = Math.round(Number(data.daily.temperature_2m_min?.[0] ?? temp));
    const rain = Math.round(Number(data.daily.precipitation_probability_max?.[0] ?? 0));
    const diff = Math.max(0, tmax - tmin);
    const wl = windLevel(wind);

    // 体感温度近似估算（低温风寒 + 高温湿度闷热）
    let feelsLike = temp;
    if (temp <= 14 && wind >= 10) {
      feelsLike = Math.round(temp - Math.min(5, wind * 0.14));
    } else if (temp >= 25 && humidity >= 65) {
      feelsLike = Math.round(temp + (humidity - 55) * 0.08);
    }

    // 分层穿衣建议
    let wearTitle = '校服搭配';
    let wearItems = [];
    if (temp <= 3) {
      wearTitle = '厚冬装保暖';
      wearItems = ['冬季校服外面加厚羽绒服或棉服', '里面穿保暖内衣加毛衣或卫衣', '早晚挺冷，上学可以戴上围巾手套'];
    } else if (temp <= 10) {
      wearTitle = '校服加保暖外套';
      wearItems = ['冬季校服内搭毛衣或卫衣，加件保暖外套', '下身正常穿加绒长裤，运动鞋配厚袜子', '早晚教室外风凉，进出记得拉好拉链'];
    } else if (temp <= 18) {
      wearTitle = '校服薄外套';
      wearItems = ['校服外套配长袖 T 恤或卫衣', '教室内外温差明显，便于穿脱', '体育课可以备一件吸汗长袖'];
    } else if (temp <= 25) {
      wearTitle = '轻便春秋校服';
      wearItems = ['短袖或长袖校服，备一件薄开衫或外套', '透气运动鞋，午后阳光温和', '早晚略有凉意，课间注意别着凉'];
    } else {
      wearTitle = '夏季短袖校服';
      wearItems = ['透气短袖校服，室外活动注意防晒', '课间和体育课后记得多喝水', '教室开空调时可备一件薄外套'];
    }
    if (diff >= 10) wearItems[2] = `昼夜温差 ${diff}°C，早晚务必加衣`;

    // 出行与校园活动建议
    let travelTitle = '出行顺畅';
    const travelItems = [];
    if (rain >= 65) {
      travelTitle = '雨天小心慢行';
      travelItems.push('降水概率高，出门务必携带雨伞');
      travelItems.push('教学楼连廊与地面偏滑，上下学放慢脚步');
      travelItems.push('书包与平板注意防水保护');
    } else if (rain >= 30) {
      travelTitle = '建议随身带伞';
      travelItems.push('有阵雨可能，包里备一把折叠伞');
      travelItems.push('骑行或步行留意路面局部积水');
    } else {
      travelItems.push('今日降水概率低，上下学通行顺畅');
      travelItems.push('室外课间和放学活动条件良好');
    }
    if (wind >= 28) {
      travelTitle = '大风注意防风';
      travelItems.push(`阵风约 ${wind} km/h（${wl.level}），远离广告牌与大树`);
    } else if (code === 45 || code === 48) {
      travelTitle = '大雾注意能见度';
      travelItems.push('早晨能见度偏低，过马路留意来往车辆');
    } else if (rain < 65) {
      travelItems.push('早操/晨跑（07:40）前先热身活动关节');
    }

    // 今日 8 个时段温度曲线（基于当前温、当日最低/最高温与当前时刻平滑插值）
    const nowHour = new Date().getHours();
    const slots = [6, 8, 10, 12, 14, 16, 19, 22];
    const shape = [0.05, 0.25, 0.62, 0.88, 1.0, 0.86, 0.48, 0.2];
    let nearestIdx = 0;
    let bestDist = 99;
    slots.forEach((h, idx) => {
      const dist = Math.abs(h - nowHour);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = idx;
      }
    });
    const hourly = slots.map((h, idx) => {
      const est = Math.round(tmin + (tmax - tmin) * shape[idx]);
      const isNow = idx === nearestIdx;
      const slotCode = isNow
        ? code
        : rain >= 60 && h >= 12 && h <= 19
          ? 61
          : rain >= 35 && h >= 14 && h <= 18
            ? 3
            : h >= 19 || h <= 6
              ? (code === 0 ? 0 : 2)
              : code;
      return {
        label: isNow ? '现在' : `${String(h).padStart(2, '0')}:00`,
        temp: isNow ? temp : est,
        code: slotCode,
        kind: weatherIconKind(slotCode),
        rain: isNow ? rain : Math.max(0, Math.round(rain * (h >= 12 && h <= 19 ? 1 : 0.45))),
        isNow,
      };
    });

    const runOk = rain >= 60 ? '不宜户外' : wind >= 30 ? '偏大注意' : temp <= 2 ? '寒冷注意' : '适合晨跑';
    const runNote = rain >= 60 ? '建议改为室内拉伸' : wind >= 30 ? '注意逆风保暖' : temp <= 2 ? '做好充分热身' : '07:40 晨跑条件良好';
    const humNote = humidity >= 75 ? '偏潮湿' : humidity <= 35 ? '偏干燥' : '舒适';
    const humDesc = humidity >= 75 ? '空气潮润，注意通风' : humidity <= 35 ? '多喝温水注意补水' : '体感相对干爽';
    const rainLabel = rain >= 65 ? '必带雨伞' : rain >= 30 ? '建议备伞' : '无需带伞';

    const indices = [
      { label: '体感温度', value: `${feelsLike}°C`, note: feelsLike < temp ? '风寒效应偏凉' : feelsLike > temp ? '偏闷热注意通风' : '与实测基本一致' },
      { label: '昼夜温差', value: `${diff}°C`, note: diff >= 10 ? '温差较大，早晚添衣' : '温差温和，穿着舒适' },
      { label: '带伞指数', value: rainLabel, note: `降水概率 ${rain}%` },
      { label: '晨跑指数', value: runOk, note: runNote },
      { label: '空气湿度', value: `${humidity}% · ${humNote}`, note: humDesc },
      { label: '风力等级', value: `${wl.level} · ${wl.label}`, note: `风速 ${wind} km/h` },
    ];

    return {
      temp,
      feelsLike,
      tmax,
      tmin,
      diff,
      humidity,
      wind,
      windLevel: wl,
      rain,
      code,
      label: weatherCodeLabel(code),
      kind: weatherIconKind(code),
      location: data.location || '上海金山',
      isFallback: Boolean(data.isFallback),
      advice: buildClothingAdvice(cur, tmax, tmin, rain),
      clothing: { title: wearTitle, items: wearItems },
      travel: { title: travelTitle, items: travelItems },
      hourly,
      indices,
    };
  }

  global.HLY_WEATHER = {
    load,
    getCached,
    weatherCodeLabel,
    weatherIconKind,
    buildClothingAdvice,
    buildWeatherDetail,
  };
})(window);
