"use strict";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const root = $("#app");

/* ---------------- 主题模式与配色 (浅色 / 深色二态 + 5 套主题色 + 远山开关) ---------------- */
const MODE_KEY = "hly_mode";
const THEME_KEY = "hly_theme";
const MOUNTAINS_KEY = "hly_mountains";
const MOOD_KEY = "hly_mood";
const THEME_PRESETS = [
  {
    id: "burgundy",
    name: "金山绛红",
    light: "#8B2638",
    dark: "#D4586E",
    desc: "天山远山",
    introTitle: "金山绛红 · 天山远山",
    intro: "水墨勾勒天山远影，绛红沉淀金山校韵。从东海之滨到天山脚下，这一抹温润的红，陪伴每位学子跨越山海、笃行致远。",
  },
  {
    id: "tianshan",
    name: "赛里木蓝",
    light: "#245A8E",
    dark: "#6EA8E5",
    desc: "湖岸石碑",
    introTitle: "赛里木湖",
    intro: "赛里木湖——“净海”、“天池”，是天山海拔最高、面积最大的高山湖泊，也是大西洋暖湿气流最后眷顾的地方。愿这份澄澈与辽阔，常伴你在求学路上沉静思考。",
  },
  {
    id: "ink",
    name: "薰衣草紫",
    light: "#614A91",
    dark: "#B09EE0",
    desc: "伊犁花海",
    introTitle: "伊犁薰衣草",
    intro: "伊犁霍城与普罗旺斯、富良野齐名，是世界三大薰衣草产地之一。微风拂过连绵花海，带来故乡盛夏的芬芳，也抚平备考时的微澜。",
  },
  {
    id: "amber",
    name: "秋日胡杨",
    light: "#A66318",
    dark: "#E5B060",
    desc: "塔里木金秋",
    introTitle: "塔里木胡杨",
    intro: "塔里木河畔的胡杨林，生而千年不死，死而千年不倒，倒而千年不朽。在秋日金黄的光影里，愿你汲取这份扎根大漠的坚韧力量。",
  },
  {
    id: "pine",
    name: "夏日草原",
    light: "#246B4F",
    dark: "#67C59A",
    desc: "那拉提雪山",
    introTitle: "那拉提草原",
    intro: "被誉为“空中草原”的那拉提夏牧场，雪山、云杉、溪流与毡房相映成趣。愿这抹充满生机的青绿，为你注满昂扬的青春朝气。",
  },
];
let currentMode = "light";
let currentTheme = "burgundy";
let mountainsEnabled = true;
let moodEnabled = true;
let modeTransitionRunning = false;
let themeAssetsPreloaded = false;
let allThemeAssetsPreloaded = false;
const preloadedAssetSet = new Set();

function preloadUrls(urls) {
  urls.forEach((src) => {
    if (preloadedAssetSet.has(src)) return;
    preloadedAssetSet.add(src);
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    if (typeof img.decode === "function") img.decode().catch(() => {});
  });
}

function themeAssetPair(themeId) {
  const map = {
    burgundy: ["/static/mountains-light.png", "/static/mountains-dark.png"],
    tianshan: ["/static/theme-sayram-light.png", "/static/theme-sayram-dark.png"],
    ink: ["/static/theme-lavender-light.png", "/static/theme-lavender-dark.png"],
    amber: ["/static/theme-poplar-light.png", "/static/theme-poplar-dark.png"],
    pine: ["/static/theme-grassland-light.png", "/static/theme-grassland-dark.png"],
  };
  return map[themeId] || map.burgundy;
}

function preloadThemeAssets(includeAll = false) {
  if (navigator.connection && navigator.connection.saveData) return;
  if (includeAll && allThemeAssetsPreloaded) return;
  if (!includeAll && themeAssetsPreloaded) return;
  themeAssetsPreloaded = true;
  if (includeAll) allThemeAssetsPreloaded = true;
  const run = () => {
    const core = [
      ...themeAssetPair(currentTheme),
      "/static/campus-clocktower.png",
      "/static/campus-clocktower-dark.png",
    ];
    if (!includeAll) return preloadUrls(core);
    preloadUrls([
      ...core,
      ...themeAssetPair("burgundy"),
      ...themeAssetPair("tianshan"),
      ...themeAssetPair("ink"),
      ...themeAssetPair("amber"),
      ...themeAssetPair("pine"),
    ]);
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 1200 });
  else setTimeout(run, 400);
}

// HarmonyOS 3.0.0 WebView 不支持 CSS :has()，用轻量类名同步点选高亮状态
function syncChoicePills(scope = document) {
  scope.querySelectorAll(".choice-pill").forEach((pill) => {
    const inp = pill.querySelector("input");
    if (!inp) return;
    pill.classList.toggle("is-checked", Boolean(inp.checked));
    pill.classList.toggle("is-disabled", Boolean(inp.disabled));
  });
}
document.addEventListener("change", (e) => {
  const pill = e.target?.closest?.(".choice-pill");
  if (pill) syncChoicePills(pill.parentElement || document);
});

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEME_PRESETS.some((t) => t.id === saved)) return saved;
  } catch (e) {}
  return "burgundy";
}

function getSavedMountains() {
  try {
    return localStorage.getItem(MOUNTAINS_KEY) !== "off";
  } catch (e) {}
  return true;
}

function applyTheme(themeId, opts = {}) {
  const preset =
    THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0];
  currentTheme = preset.id;
  document.documentElement.setAttribute("data-theme", preset.id);
  if (opts.persist !== false) {
    try {
      if (preset.id === "burgundy") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, preset.id);
    } catch (e) {}
  }
  updateThemeButtons();
  if (opts.notify) toast(`已切换主题色：${preset.name}`);
}

function applyMountains(enabled, opts = {}) {
  mountainsEnabled = Boolean(enabled);
  document.documentElement.setAttribute(
    "data-mountains",
    mountainsEnabled ? "on" : "off",
  );
  if (opts.persist !== false) {
    try {
      if (mountainsEnabled) localStorage.removeItem(MOUNTAINS_KEY);
      else localStorage.setItem(MOUNTAINS_KEY, "off");
    } catch (e) {}
  }
  updateThemeButtons();
  if (opts.notify) toast(mountainsEnabled ? "已开启底部新疆风景装饰" : "已隐藏底部新疆风景装饰");
}

function getSavedMood() {
  try {
    return localStorage.getItem(MOOD_KEY) !== "off";
  } catch (e) {}
  return true;
}

function applyMood(enabled, opts = {}) {
  moodEnabled = Boolean(enabled);
  document.documentElement.setAttribute("data-mood", moodEnabled ? "on" : "off");
  if (opts.persist !== false) {
    try {
      if (moodEnabled) localStorage.removeItem(MOOD_KEY);
      else localStorage.setItem(MOOD_KEY, "off");
    } catch (e) {}
  }
  updateThemeButtons();
  if (opts.notify) {
    toast(moodEnabled ? "已开启节气与昼夜寄语" : "已关闭节气与昼夜寄语");
  }
}

/* ---------------- 节气 / 昼夜氛围（UTC+8 纯本地计算，零性能开销） ---------------- */
const SOLAR_TERMS = [
  ["小寒", 5.4055, "寒意渐深，早晚多添衣"],
  ["大寒", 20.12, "岁末天寒，静待春信"],
  ["立春", 3.87, "万物向阳，新芽初动"],
  ["雨水", 18.73, "春水初生，微风渐暖"],
  ["惊蛰", 5.63, "春雷初响，生机渐舒"],
  ["春分", 20.646, "昼夜均分，春色正好"],
  ["清明", 4.81, "春风和畅，晴空万里"],
  ["谷雨", 20.1, "雨生百谷，草木青翠"],
  ["立夏", 5.52, "风暖昼长，初夏已至"],
  ["小满", 21.04, "小满未满，静心耕耘"],
  ["芒种", 5.678, "夏风拂麦，忙碌而充实"],
  ["夏至", 21.37, "白昼最长，记得补水消暑"],
  ["小暑", 7.108, "暑气初盛，午后宜静心"],
  ["大暑", 22.83, "盛夏光年，注意防暑休息"],
  ["立秋", 7.5, "一叶知秋，微风渐凉"],
  ["处暑", 23.13, "暑气渐消，天高云淡"],
  ["白露", 7.646, "凉风至，白露生，秋意渐浓"],
  ["秋分", 23.042, "天朗气清，丹桂飘香"],
  ["寒露", 8.318, "寒露凝秋，早晚添件外套"],
  ["霜降", 23.438, "秋深霜重，胡杨正金"],
  ["立冬", 7.438, "冬日初临，热茶暖手"],
  ["小雪", 22.36, "初寒轻起，雪意远山"],
  ["大雪", 7.18, "天山覆雪，申城微寒"],
  ["冬至", 21.94, "昼短夜长，记得添衣，天山与申城同冬"],
];

const SEASON_LINES = {
  spring: ["春风入校园，万事皆可期", "草木蔓发，一步一景", "晴昼渐长，向阳而行"],
  summer: ["夏木阴阴，保持节奏稳步向前", "清风伴书声，静心亦清凉", "炽热夏日，照顾好自己"],
  autumn: ["秋光澄澈，适合阅读与沉淀", "风吹银杏落，学业正当时", "云淡风轻，天山与申城共秋"],
  winter: ["岁寒知松柏，冬日亦温暖", "窗外风凉，书桌前灯光刚好", "积蓄力量，静候下一个春天"],
};

function getSolarTermDate(year, idx) {
  const y = year % 100;
  const c = SOLAR_TERMS[idx][1];
  const day = Math.floor(y * 0.2422 + c) - Math.floor((y - 1) / 4);
  const month = Math.floor(idx / 2) + 1;
  return { month, day, name: SOLAR_TERMS[idx][0], line: SOLAR_TERMS[idx][2] };
}

// 重点传统节日、校园节点与新疆特色节日（含 2026–2029 公历对照表，零第三方日历依赖）
const SPECIAL_FESTIVALS = {
  // 新疆各民族特色节日（肉孜节/开斋节、古尔邦节/宰牲节、诺鲁孜节）
  "2026-03-20": ["肉孜节", "开斋欢聚，愿同学们平安喜乐、学业有成"],
  "2027-03-09": ["肉孜节", "开斋欢聚，愿同学们平安喜乐、学业有成"],
  "2028-02-26": ["肉孜节", "开斋欢聚，愿同学们平安喜乐、学业有成"],
  "2029-02-14": ["肉孜节", "开斋欢聚，愿同学们平安喜乐、学业有成"],
  "2026-05-27": ["古尔邦节", "节日吉祥，愿天山与申城的牵挂都温暖如常"],
  "2027-05-16": ["古尔邦节", "节日吉祥，愿天山与申城的牵挂都温暖如常"],
  "2028-05-05": ["古尔邦节", "节日吉祥，愿天山与申城的牵挂都温暖如常"],
  "2029-04-24": ["古尔邦节", "节日吉祥，愿天山与申城的牵挂都温暖如常"],
  // 春节、元宵、端午、中秋、重阳（2026–2029）
  "2026-02-16": ["除夕", "岁末守岁，祝老师与同学们新春安康"],
  "2026-02-17": ["春节", "新春快乐，万事顺遂，骏马奔腾向新程"],
  "2026-03-03": ["元宵节", "花灯如昼，愿团圆与好运常伴左右"],
  "2026-06-19": ["端午节", "粽叶飘香，祝大家平安顺遂、夏安"],
  "2026-09-25": ["中秋节", "海上生明月，天山与申城共此团圆"],
  "2026-10-18": ["重阳节", "秋高气爽，遥寄敬意与安康"],
  "2027-02-05": ["除夕", "岁末守岁，祝老师与同学们新春安康"],
  "2027-02-06": ["春节", "新春快乐，愿新一年温暖丰盈、步履生花"],
  "2027-02-20": ["元宵节", "灯火可亲，祝大家元宵喜乐"],
  "2027-06-09": ["端午节", "艾草清香，祝端午安康"],
  "2027-09-15": ["中秋节", "清辉万里，祝同学们中秋团圆快乐"],
  "2027-10-08": ["重阳节", "秋风送爽，岁岁常安康"],
  "2028-01-25": ["除夕", "岁末辞旧，祝新春平安顺遂"],
  "2028-01-26": ["春节", "新春快乐，万象更新"],
  "2028-02-09": ["元宵节", "花好月圆，元宵安康"],
  "2028-05-28": ["端午节", "粽香袅袅，端午安康"],
  "2028-10-03": ["中秋节", "明月寄情，天山申城共团圆"],
  "2029-02-12": ["除夕", "辞旧迎新，祝新春吉祥"],
  "2029-02-13": ["春节", "新春快乐，万事如意"],
  "2029-02-27": ["元宵节", "灯暖春夜，元宵快乐"],
  "2029-06-16": ["端午节", "五月端阳，祝安康顺意"],
  "2029-09-22": ["中秋节", "月圆人安，中秋快乐"],
};

// 特殊节日首页开场欢迎语（渲染为：`${greet}，${姓名}`）
const FESTIVAL_GREETINGS = {
  元旦: "元旦快乐",
  除夕: "除夕安康",
  春节: "春节快乐",
  元宵节: "元宵安康",
  妇女节: "节日快乐",
  诺鲁孜节: "诺鲁孜节快乐",
  肉孜节: "肉孜节快乐",
  劳动节: "劳动节快乐",
  青年节: "五四快乐",
  端午节: "端午安康",
  古尔邦节: "古尔邦节快乐",
  教师节: "教师节快乐",
  开学季: "新学期加油",
  中秋节: "中秋安康",
  国庆节: "国庆快乐",
  重阳节: "重阳安康",
  高考加油: "高考加油",
  期末季: "期末加油",
};

function getAmbientMood(tsMs = Date.now()) {
  const bj = new Date(tsMs + 28800000);
  const year = bj.getUTCFullYear();
  const month = bj.getUTCMonth() + 1;
  const day = bj.getUTCDate();
  const mins = bj.getUTCHours() * 60 + bj.getUTCMinutes();
  const ymd = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  let greet = "晚上好",
    daypart = "night",
    slotLine = "晚风安静，梳理今天的收获与疑问";
  if (mins >= 300 && mins < 480) {
    greet = "早安";
    daypart = "dawn";
    slotLine = "晨光刚起，新的一天慢慢开始";
  } else if (mins >= 480 && mins < 690) {
    greet = "上午好";
    daypart = "day";
    slotLine = "专注当下，课堂与思考都有回响";
  } else if (mins >= 690 && mins < 810) {
    greet = "中午好";
    daypart = "day";
    slotLine = "记得按时吃饭，歇一会儿再出发";
  } else if (mins >= 810 && mins < 1050) {
    greet = "下午好";
    daypart = "day";
    slotLine = "阳光正好，把手头的事稳步收尾";
  } else if (mins >= 1050 && mins < 1290) {
    greet = "晚上好";
    daypart = "dusk";
    slotLine = "晚风安静，梳理今天的收获与疑问";
  } else {
    greet = "夜深了";
    daypart = "night";
    slotLine = "早点休息，明天继续";
  }

  let chip = "";
  let line = "";
  let isTerm = false;

  // 1. 优先匹配传统节日、校园重要节点与新疆特色节日
  const fest = SPECIAL_FESTIVALS[ymd];
  if (fest) {
    chip = fest[0];
    line = fest[1];
    isTerm = true;
  } else if (month === 3 && day === 21) {
    chip = "诺鲁孜节";
    line = "迎春纳福，愿春风吹暖天山与申城校园";
    isTerm = true;
  } else if (month === 1 && day <= 3) {
    chip = "元旦";
    line = "一元复始，祝新的一年平安顺遂、学业进步";
    isTerm = true;
  } else if (month === 3 && day === 8) {
    chip = "妇女节";
    line = "致敬每一位温暖而坚韧的老师与女生";
    isTerm = true;
  } else if (month === 5 && day === 4) {
    chip = "青年节";
    line = "不负韶华，愿金中少年永远热忱向上";
    isTerm = true;
  } else if (month === 5 && day >= 1 && day <= 5) {
    chip = "劳动节";
    line = "致敬每一份辛勤付出，假期注意安全";
    isTerm = true;
  } else if (month === 6 && day >= 7 && day <= 9) {
    chip = "高考加油";
    line = "落笔生花，祝高三学长学姐金榜题名";
    isTerm = true;
  } else if (month === 9 && day === 10) {
    chip = "教师节";
    line = "桃李不言，祝敬爱的老师们节日快乐";
    isTerm = true;
  } else if (month === 9 && day >= 1 && day <= 7) {
    chip = "开学季";
    line = "新学期启程，欢迎回到金山中学校园";
    isTerm = true;
  } else if (month === 10 && day >= 1 && day <= 7) {
    chip = "国庆节";
    line = "山河锦绣，盛世华诞，假期注意安全";
    isTerm = true;
  } else if (month === 1 && day >= 10 && day <= 22) {
    chip = "期末季";
    line = "稳住节奏，认真复盘每一科";
    isTerm = true;
  }

  // 2. 节气当天及后 2 天突出显示节气
  if (!line) {
    const todayUtc = Date.UTC(year, month - 1, day);
    for (let i = 0; i < 24; i++) {
      const st = getSolarTermDate(year, i);
      const diff = Math.round((todayUtc - Date.UTC(year, st.month - 1, st.day)) / 86400000);
      if (diff >= 0 && diff <= 2) {
        chip = st.name;
        line = st.line;
        isTerm = true;
        break;
      }
    }
  }

  // 普通日子按季节轮换短句
  const seasonKey =
    month >= 3 && month <= 5
      ? "spring"
      : month >= 6 && month <= 8
        ? "summer"
        : month >= 9 && month <= 11
          ? "autumn"
          : "winter";
  if (!line) {
    const pool = SEASON_LINES[seasonKey];
    line = pool[(month * 31 + day) % pool.length];
  }
  const seasonLabel = { spring: "春日", summer: "夏日", autumn: "秋日", winter: "冬日" }[seasonKey];

  const timeGreet = greet;
  const festGreet = chip ? FESTIVAL_GREETINGS[chip] || "" : "";
  if (festGreet) greet = festGreet;

  return {
    greet,
    timeGreet,
    isFestival: Boolean(festGreet),
    daypart,
    slotLine,
    chip: chip || seasonLabel,
    line,
    isTerm,
  };
}

function updateThemeButtons() {
  $$('[data-action^="set-theme:"]').forEach((el) => {
    const id = el.dataset.action.split(":")[1];
    const active = currentTheme === id;
    el.classList.toggle("active", active);
    el.setAttribute("aria-checked", String(active));
  });
  $$('[data-action="toggle-mountains"]').forEach((el) => {
    el.classList.toggle("is-on", mountainsEnabled);
    el.setAttribute("aria-checked", String(mountainsEnabled));
    const st = el.querySelector(".switch-state-text");
    if (st) st.textContent = mountainsEnabled ? "已开启" : "已隐藏";
  });
  $$('[data-action="toggle-mood"]').forEach((el) => {
    el.classList.toggle("is-on", moodEnabled);
    el.setAttribute("aria-checked", String(moodEnabled));
    const st = el.querySelector(".switch-state-text");
    if (st) st.textContent = moodEnabled ? "已开启" : "已关闭";
  });
  const descBox = $("#theme-desc-box");
  if (descBox) descBox.innerHTML = themeIntroHtml(currentTheme);
}

function themeIntroHtml(themeId) {
  const t = THEME_PRESETS.find((x) => x.id === themeId) || THEME_PRESETS[0];
  return `<div class="theme-desc-title">${esc(t.introTitle || t.name)}</div><p class="theme-desc-text">${esc(t.intro || "")}</p>`;
}
function themeSwatches() {
  return `<div class="theme-grid" role="radiogroup" aria-label="主题颜色">
    ${THEME_PRESETS.map(
      (t) => `<button type="button" class="theme-swatch${currentTheme === t.id ? " active" : ""}" role="radio" aria-checked="${currentTheme === t.id}" data-action="set-theme:${t.id}">
        <span class="swatch-dots" aria-hidden="true">
          <i class="swatch-dot" style="background:${t.light};"></i>
          <i class="swatch-dot swatch-dot-sub" style="background:${t.dark};"></i>
        </span>
        <span class="swatch-meta">
          <b>${t.name}</b>
          <small>${t.desc}</small>
        </span>
        <span class="swatch-check" aria-hidden="true">${icon("check")}</span>
      </button>`,
    ).join("")}
  </div>`;
}

function getSavedModePref() {
  try {
    return localStorage.getItem(MODE_KEY) === "dark" ? "dark" : "light";
  } catch (e) {}
  return "light";
}

function prefersReducedMotion() {
  try {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch (e) {
    return false;
  }
}

function syncThemeToParent() {
  if (parent !== window) {
    parent.postMessage({ mode: currentMode }, location.origin);
  }
}

function commitModeDom(mode, persist) {
  currentMode = mode === "dark" ? "dark" : "light";
  const html = document.documentElement;
  html.setAttribute("data-mode", currentMode);
  const cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute("content", currentMode);
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) {
    tc.setAttribute("content", currentMode === "dark" ? "#121012" : "#F6F4F4");
  }
  if (persist) {
    try {
      if (currentMode === "light") localStorage.removeItem(MODE_KEY);
      else localStorage.setItem(MODE_KEY, "dark");
    } catch (e) {}
  }
  updateModeButtons();
  syncThemeToParent();
}

function applyModePref(mode, opts = {}) {
  const nextMode = mode === "dark" ? "dark" : "light";
  const persist = opts.persist !== false;
  const notify = Boolean(opts.notify);
  const triggerEl = opts.triggerEl || null;
  const changedVisual = nextMode !== currentMode;

  const done = () => {
    if (notify) {
      toast(nextMode === "dark" ? "已切换至深色模式" : "已切换至浅色模式");
    }
  };

  if (
    changedVisual &&
    triggerEl &&
    !prefersReducedMotion() &&
    typeof document.startViewTransition === "function" &&
    !modeTransitionRunning
  ) {
    const rect = triggerEl.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxR =
      Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      ) + 24;
    modeTransitionRunning = true;
    document.documentElement.classList.add("is-theme-vt");
    const vt = document.startViewTransition(() => {
      commitModeDom(nextMode, persist);
    });
    vt.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxR}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 240,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
    vt.finished.finally(() => {
      document.documentElement.classList.remove("is-theme-vt");
      modeTransitionRunning = false;
    });
    done();
    return;
  }

  commitModeDom(nextMode, persist);
  done();
}

function toggleMode(triggerEl) {
  const next = currentMode === "dark" ? "light" : "dark";
  applyModePref(next, { notify: true, triggerEl, persist: true });
}

function modeIcon() {
  return currentMode === "dark" ? icon("sun") : icon("moon");
}

function modeLabel() {
  return currentMode === "dark" ? "切换为浅色模式" : "切换为深色模式";
}

function modeSegmented(compact = false) {
  const items = [
    ["light", "sun", "浅色"],
    ["dark", "moon", "深色"],
  ];
  return `<div class="mode-segmented${compact ? " is-compact" : ""}" role="radiogroup" aria-label="外观模式">
    ${items
      .map(
        ([k, ic, text]) =>
          `<button type="button" class="mode-seg-btn${currentMode === k ? " active" : ""}" role="radio" aria-checked="${currentMode === k}" data-action="set-mode:${k}" title="切换为${text}模式">${icon(ic)}<span>${text}</span></button>`,
      )
      .join("")}
  </div>`;
}

function updateModeButtons() {
  $$('[data-action="mode"]').forEach((el) => {
    const isPill = el.classList.contains("mode-pill");
    const shortText = currentMode === "dark" ? "浅色模式" : "深色模式";
    el.setAttribute("aria-label", modeLabel());
    el.setAttribute("title", modeLabel());
    if (el.dataset.renderedMode !== currentMode) {
      el.dataset.renderedMode = currentMode;
      el.innerHTML = isPill
        ? `${modeIcon()}<span>${shortText}</span>`
        : modeIcon();
    }
  });
  $$('[data-action^="set-mode:"]').forEach((el) => {
    const k = el.dataset.action.split(":")[1];
    const active = currentMode === k;
    el.classList.toggle("active", active);
    el.setAttribute("aria-checked", String(active));
  });
}

/* ---------------- 文案与图标 ---------------- */
const label = {
  home: "首页",
  news: "资讯",
  notice: "通知",
  feedback: "反馈",
  tools: "填报工具",
  survey: "问卷",
  form: "填报",
  accounts: "账号管理",
  posts: "发布记录",
  scheduled: "定时发布",
  messages: "学生反馈",
  todo: "我的待办",
  profile: "个人中心",
  settings: "设置",
  weather: "天气",
  moderation: "信息管理",
};
const role = { student: "学生", teacher: "教师", admin: "管理员" };
const types = { single: "单选", multiple: "多选", short: "短答", long: "长答" };
const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  news: "M3 4h15v14q0 3 2 3H6q-3 0-3-3z M18 8h3v11q0 2-2 2 M7 8h7v4H7z M7 16h7",
  notice: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 2 4 0M12 3V2",
  tools: "M9 4H5v17h14V4h-4M9 2h6v4H9z M8 13l3 3 5-6",
  form: "M4 3h16v18H4z M4 9h16 M4 15h16 M10 9v12",
  survey: "M4 20h16 M6 16v-5m6 5V4m6 12V8",
  feedback: "M21 12a9 9 0 0 1-9 9H3l1.5-4A9 9 0 1 1 21 12zM8 10h8m-8 4h5",
  accounts:
    "M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M2 20v-1q0-5 7-5t7 5v1M17 5q5 3 0 6M18 14q4 1 4 6",
  arrow: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  back: "M15 5l-7 7 7 7",
  plus: "M12 4v16M4 12h16",
  megaphone: "M3 9h5L20 4v16L8 15H3z M8 9v6l2 6H6l-1-6M22 10v4",
  calendar:
    "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  key: "M14 14a6 6 0 1 0-4-4l-7 7v4h4v-3h3zM16 8h.1",
  upload: "M12 16V4m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  download: "M12 4v12m0 0-4-4m4 4 4-4M4 18v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2",
  trash: "M3 6h18M8 6V4h8v2m-1 0v14H9V6",
  close: "M18 6 6 18M6 6l12 12",
  eye: "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  eyeOff: "M3 3l18 18 M10.6 10.6a2 2 0 0 0 2.8 2.8 M9.9 5.2A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.1 4 M6.6 6.6A17 17 0 0 0 2.5 12s3.5 7 9.5 7a9.7 9.7 0 0 0 5.4-1.6",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
  sun: "M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  monitor: "M3 5h18v12H3z M8 21h8 M12 17v4",
  wifiOff: "M2 2l20 20 M8.5 16.5a5 5 0 0 1 7 0 M5 13a10 10 0 0 1 5.17-2.69 M14.83 10.31A10 10 0 0 1 19 13 M1.42 9a15.9 15.9 0 0 1 4.7-2.88 M10.71 5.05A16 16 0 0 1 22.58 9 M12 20h.01",
  refresh: "M21 12a9 9 0 1 1-2.64-6.36L21 8 M21 3v5h-5",
  copy: "M9 9h11v11H9z M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  check: "M5 13l4 4L19 7",
  printer: "M6 9V3h12v6 M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2 M6 14h12v7H6z",
  inbox: "M4 4h16v12l-3 4H7l-3-4z M4 13h5l2 2h2l2-2h5",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 6v6l4 2",
  alert: "M12 9v4m0 4h.01 M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 16v-4 M12 8h.01",
  palette: "M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 21 9.8C21 6 17 3 12 3Z M7.5 11.5h.01 M10.5 7.5h.01 M14.5 7.5h.01 M17 11h.01",
  sparkles: "M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8L12 3Z M19 17l.9 2.1L22 20l-2.1.9L19 23l-.9-2.1L16 20l2.1-.9L19 17Z",
  shield: "M12 3l7 3v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3Z M9 12l2 2 4-4",
  weather: "M6.5 18h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.6 8.4 3.8 3.8 0 0 0 6.5 18Z M12 3v1.5 M5.6 5.6l1.1 1.1 M18.4 5.6l-1.1 1.1",
};

const icon = (k) =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k] || paths.home}"/></svg>`;

const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const pad = (n) => String(n).padStart(2, "0");
function date(t, full = false) {
  const d = new Date(t * 1000 + 28800000);
  return (
    (full ? d.getUTCFullYear() + "-" : "") +
    pad(d.getUTCMonth() + 1) +
    "-" +
    pad(d.getUTCDate()) +
    " " +
    pad(d.getUTCHours()) +
    ":" +
    pad(d.getUTCMinutes())
  );
}

function todayStr() {
  const d = new Date(Date.now() + 28800000);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日 星期${"日一二三四五六"[d.getUTCDay()]}`;
}

function formatSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileExtLabel(name, mime) {
  const m = String(mime || "").toLowerCase();
  if (m === "image/jpeg" || m === "image/png" || m === "image/webp") return "IMG";
  if (m === "video/mp4") return "MP4";
  if (m === "application/pdf") return "PDF";
  const parts = String(name || "").split(".");
  if (parts.length > 1) return parts.pop().slice(0, 4).toUpperCase();
  return "FILE";
}

function guessMime(file) {
  const ext = String(file.name || "").split(".").pop().toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "csv") return "text/csv";
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const map = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    mp4: "video/mp4",
    txt: "text/plain",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    zip: "application/zip",
  };
  return map[ext] || "application/octet-stream";
}

/* ---------------- 全局状态与 API ---------------- */
let me = null,
  demo = false,
  counts = {},
  toastTimer = null,
  revision = 0,
  current = null,
  loadMore = null,
  loadedResults = [],
  groups = [],
  selected = new Set(),
  audRev = 0,
  searchRev = 0,
  stagedFiles = [], // { file, dataUrl, id }
  editingPost = null,
  removedMediaIds = new Set(),
  accountIds = new Set(),
  credentials = [],
  accOffset = 0,
  accRev = 0;

const safeInitial = (n) => esc((String(n || "?").trim() || "?")[0]);

function csvSafe(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}

function safeFileName(s) {
  return String(s || "导出")
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60) || "导出";
}

function toBeijingInputValue(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000 + 28800000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function parseBeijingDeadline(raw, label = "截止时间") {
  const s = String(raw || "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) throw Error(`${label}格式有误`);
  const [, yy, mo, dd, hh, mi, ss] = m;
  const y = Number(yy),
    month = Number(mo),
    day = Number(dd),
    hour = Number(hh),
    minute = Number(mi),
    second = Number(ss || "0");
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw Error(`${label}日期或时间无效`);
  }
  const iso = `${yy}-${mo}-${dd}T${hh}:${mi}:${ss || "00"}+08:00`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw Error(`${label}格式有误`);
  const check = new Date(ms + 28800000);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    throw Error("截止时间日期不存在，请重新选择");
  }
  return Math.floor(ms / 1000);
}

function presetDeadlineValue(preset) {
  const nowSec = Math.floor(Date.now() / 1000);
  const bj = new Date(nowSec * 1000 + 28800000);
  if (preset === "clear") return "";
  if (preset === "24h") return toBeijingInputValue(nowSec + 86400);
  if (preset === "3d") return toBeijingInputValue(nowSec + 3 * 86400);
  if (preset === "tomorrow20") {
    const t = new Date(Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate() + 1, 20, 0, 0));
    return toBeijingInputValue(Math.floor(t.getTime() / 1000) - 28800);
  }
  if (preset === "friday18") {
    const wd = bj.getUTCDay();
    let add = (5 - wd + 7) % 7;
    if (add === 0 && bj.getUTCHours() >= 18) add = 7;
    const t = new Date(Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate() + add, 18, 0, 0));
    return toBeijingInputValue(Math.floor(t.getTime() / 1000) - 28800);
  }
  return "";
}

const pwdField = (labelText, name, attrs) =>
  `<label>${labelText}<div class="pwd-wrap"><input type="password" name="${name}" ${attrs}><button type="button" class="pwd-toggle" data-action="toggle-pwd" aria-label="显示密码" aria-pressed="false">${icon("eye")}</button></div></label>`;

const student = () => me && me.role === "student";
const perms = () => (me && me.perms) || {};
const canPublish = () => Boolean(me && (me.role === "admin" || (!student() && perms().publish !== false) || (student() && perms().publish)));
const canManage = () =>
  Boolean(me && (me.role === "admin" || me.manager || perms().manage_accounts));
const canModerate = () => Boolean(me && (me.role === "admin" || perms().moderate));
const canViewSummary = () => Boolean(me && (me.role === "admin" || (!student() && perms().view_summary !== false) || perms().view_summary));
const canNotifyIndividual = () => Boolean(me && (me.role === "admin" || (!student() && perms().notify_individual !== false) || perms().notify_individual));
const publishScope = () => {
  if (!me || me.role === "admin") return "all";
  return perms().publish_scope || (me.room ? "class" : me.grade ? "grade" : "all");
};

const DEPARTMENTS = [
  { id: "", name: "无", titles: [] },
  {
    id: "新疆籍学生联合会",
    name: "新疆籍学生联合会",
    titles: ["无", "班长", "主席", "副主席", "部长", "副部长"],
  },
  {
    id: "民族教育管理办公室",
    name: "民族教育管理办公室",
    titles: ["民族教育管理办公室主任", "民族教育管理办公室副主任", "内派教师", "班主任"],
  },
];
let editingAccountId = null;
let accTab = "create";
let modKind = "all";
let modStatus = "all";
let modOffset = 0;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
let lastLightboxTrigger = null;
let slowNetCount = 0;
let isFlushingQueue = false;
let resultFilter = "all";
let accountStatusFilter = "all";
let accountRoleFilter = "all";
let loadedAccountsCache = [];
let loadedAccountsTotal = 0;
let csvPreviewRows = null;
let csvPreviewErrors = 0;
let draftTimer = null;

const btn = (action, title, cls = "", extra = "") =>
  `<button type="button" class="${cls}" data-action="${action}"${extra ? " " + extra : ""}>${title}</button>`;
const empty = (t, sub = "") =>
  `<div class="empty">${icon("inbox")}<b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
const skeletonRows = (n = 4) =>
  Array.from({ length: n })
    .map(
      () =>
        `<div class="skeleton-row" aria-hidden="true"><span class="sk sk-pill"></span><div class="sk-lines"><span class="sk sk-title"></span><span class="sk sk-sub"></span></div><span class="sk sk-state"></span></div>`,
    )
    .join("");

async function copyText(text, okMsg = "已复制到剪贴板") {
  const s = String(text ?? "");
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(s);
      toast(okMsg);
      return true;
    }
  } catch (e) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = s;
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (ok) {
      toast(okMsg);
      return true;
    }
  } catch (e) {}
  toast("复制失败，请手动选择复制");
  return false;
}

/* ---------------- 草稿自动暂存 & 离线待发队列 (sessionStorage，按用户隔离) ---------------- */
function userStoragePrefix(type) {
  return me ? `hly_${type}_${me.id}` : `hly_${type}_anon`;
}

function clearUserSessionData() {
  try {
    const uid = me ? me.id : null;
    const rm = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith("hly_draft_") ||
        k.startsWith("hly_queue_") ||
        (uid && k.includes(`_${uid}`))
      ) {
        rm.push(k);
      }
    }
    rm.forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
}

function saveDraft(scope, payload) {
  if (!me) return;
  try {
    sessionStorage.setItem(
      `${userStoragePrefix("draft")}_${scope}`,
      JSON.stringify({ at: Date.now(), data: payload }),
    );
  } catch (e) {}
}

function loadDraft(scope) {
  if (!me) return null;
  try {
    const raw = sessionStorage.getItem(`${userStoragePrefix("draft")}_${scope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function clearDraft(scope) {
  if (!me) return;
  if ($("form[data-draft-scope]")?.dataset.draftScope === scope) clearTimeout(draftTimer);
  try {
    sessionStorage.removeItem(`${userStoragePrefix("draft")}_${scope}`);
  } catch (e) {}
}

function formatDraftTime(ts) {
  const d = new Date(ts + 28800000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function getRetryQueue() {
  if (!me) return [];
  try {
    const raw = sessionStorage.getItem(userStoragePrefix("queue"));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function setRetryQueue(arr) {
  if (!me) return;
  try {
    if (!arr.length) sessionStorage.removeItem(userStoragePrefix("queue"));
    else sessionStorage.setItem(userStoragePrefix("queue"), JSON.stringify(arr));
  } catch (e) {}
  updateNetBar();
}

function enqueueRetry(item) {
  const q = getRetryQueue();
  const dedupeIdx = q.findIndex(
    (x) => x.path === item.path && x.method === item.method,
  );
  const entry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
    ...item,
  };
  if (dedupeIdx >= 0 && item.path === "messages") {
    throw Error("已有一条反馈待发送，本次内容保留在草稿中");
  }
  if (dedupeIdx >= 0) q[dedupeIdx] = entry;
  else q.push(entry);
  setRetryQueue(q);
}

function updateNetBar() {
  const bar = $("#net-bar");
  if (!bar) return;
  const offline = navigator.onLine === false;
  const queue = me ? getRetryQueue() : [];
  if (!offline && slowNetCount <= 0 && queue.length === 0) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }
  bar.hidden = false;
  if (offline) {
    bar.className = "net-bar is-offline";
    bar.innerHTML = `${icon("wifiOff")}<span>当前处于离线状态（校园网未连接）${queue.length ? ` · 已有 <b>${queue.length}</b> 项待发内容暂存` : " · 填写内容会自动保存为草稿"}</span>`;
  } else if (queue.length > 0) {
    bar.className = "net-bar is-queue";
    bar.innerHTML = `${icon("clock")}<span>网络已连接 · 有 <b>${queue.length}</b> 项待重试操作</span><span class="space"></span>${btn("retry-queue", `${icon("refresh")}<span>${isFlushingQueue ? "重试中…" : "立即重试"}</span>`, "net-bar-btn", isFlushingQueue ? "disabled" : "")}${btn("clear-queue", "清空", "net-bar-btn is-muted")}`;
  } else {
    bar.className = "net-bar is-slow";
    bar.innerHTML = `${icon("clock")}<span>校园网响应较慢，正在努力加载…</span>`;
  }
}

async function flushRetryQueue(silent = false) {
  if (!me || isFlushingQueue || navigator.onLine === false) return;
  const queue = getRetryQueue();
  if (!queue.length) return;
  const owner = me;
  isFlushingQueue = true;
  updateNetBar();
  const completed = new Set();
  let okCount = 0;
  for (const item of queue) {
    if (owner !== me) break;
    try {
      await api(item.path, item.body, item.method || "POST", { skipNetQueue: true });
      okCount++;
      completed.add(item.id);
    } catch (e) {
      if (e.status === 429) {
        toast(e.message);
      } else if (!e.isNetwork && !(e.status >= 502)) {
        completed.add(item.id);
        // 业务错误 (409/422 等) 不再无限重试，提示用户
        toast(`待发「${item.label || "操作"}」未成功：${e.message}`);
      }
    }
  }
  isFlushingQueue = false;
  if (owner !== me) return;
  const remaining = getRetryQueue().filter((item) => !completed.has(item.id));
  setRetryQueue(remaining);
  if (okCount > 0) {
    toast(`已自动补发 ${okCount} 项暂存操作`);
    if (remaining.length === 0) render().catch(() => {});
  } else if (!silent && remaining.length > 0) {
    toast(`仍有 ${remaining.length} 项待发，请检查网络连接`);
  }
}

function toast(s) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if ($("#toast")) $("#toast").textContent = "";
  }, 3600);
}

function uploadMediaWithProgress(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media", true);
    xhr.setRequestHeader("X-HLY", "1");
    xhr.setRequestHeader("Content-Type", guessMime(file));
    xhr.timeout = 120000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && typeof onProgress === "function") {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };
    xhr.onload = () => {
      let json = { detail: "服务器暂时无法响应" };
      try {
        json = JSON.parse(xhr.responseText || "{}");
      } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof onProgress === "function") onProgress(100);
        resolve(json);
      } else {
        if (xhr.status === 401) {
          me = null;
          go("login");
        }
        const err = Error(json.detail || "上传失败");
        err.status = xhr.status;
        reject(err);
      }
    };
    xhr.onerror = () => {
      const err = Error("网络连接中断，请稍后重试");
      err.isNetwork = true;
      reject(err);
    };
    xhr.ontimeout = () => {
      const err = Error("上传超时，请检查校园网信号");
      err.isNetwork = true;
      reject(err);
    };
    xhr.send(file);
  });
}

async function api(path, data, method, opts = {}) {
  const isFile = data instanceof File;
  if (isFile) {
    return uploadMediaWithProgress(data, opts.onProgress);
  }
  const headers = { "X-HLY": "1" };
  if (data !== undefined && data !== null) {
    headers["Content-Type"] = "application/json";
  }
  const slowTimer = setTimeout(() => {
    slowNetCount++;
    updateNetBar();
  }, 2200);
  let res;
  try {
    res = await fetch("/api/" + path, {
      method: method || (data !== undefined && data !== null ? "POST" : "GET"),
      headers,
      body:
        data !== undefined && data !== null ? JSON.stringify(data) : undefined,
    });
  } catch (e) {
    clearTimeout(slowTimer);
    if (slowNetCount > 0) {
      slowNetCount = Math.max(0, slowNetCount - 1);
    }
    updateNetBar();
    const err = Error(
      navigator.onLine === false
        ? "当前离线，请连接校园网后重试"
        : "网络连接失败，请稍后重试",
    );
    err.isNetwork = true;
    throw err;
  }
  clearTimeout(slowTimer);
  if (slowNetCount > 0) slowNetCount = Math.max(0, slowNetCount - 1);
  updateNetBar();

  const json = await res.json().catch(() => ({ detail: "服务器暂时无法响应" }));
  if (!res.ok) {
    if (res.status === 401 && path !== "login" && path !== "me") {
      me = null;
      go("login");
    }
    const err = Error(json.detail || "操作失败");
    err.status = res.status;
    throw err;
  }
  return json;
}

/* ---------------- 导航历史栈 ---------------- */
let navHistory = [],
  currentRoute = "",
  isGoingBack = false;

function resetNavHistory() {
  navHistory = [];
  currentRoute = "";
  isGoingBack = false;
}

function go(page) {
  if (location.hash === "#" + page) render();
  else location.hash = page;
}

function goBack(fallback = "home") {
  while (navHistory.length) {
    const prev = navHistory.pop();
    if (!prev || prev === currentRoute) continue;
    if (me && prev === "login") continue;
    if (student() && prev.startsWith("create/")) continue;
    if (!canManage() && prev === "accounts") continue;
    isGoingBack = true;
    go(prev);
    return;
  }
  const target = fallback || (me ? "home" : "login");
  isGoingBack = true;
  go(target);
}

/* ---------------- 页面骨架 (持久化侧栏/顶栏/底栏，切页仅更新内容区，避免闪烁与重排) ---------------- */
function syncNavActive(tab) {
  $$(".side-nav [data-nav-key]").forEach((el) => {
    const active = el.dataset.navKey === tab;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  $$(".bottom-nav [data-bnav-key]").forEach((el) => {
    const active = el.dataset.bnavKey === tab;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}

function shell(tab, body, opts = {}) {
  const back = opts.back || null;
  const titleText = opts.title || (tab ? label[tab] : "红柳云");
  const isHome = tab === "home" && !back;
  const badges = student()
    ? {
        notice: counts.notices,
        feedback: counts.feedback,
        tools: counts.pending,
      }
    : { feedback: counts.pending };

  const shortLabel = {
    home: "首页",
    news: "资讯",
    notice: "通知",
    tools: "填报",
    feedback: "反馈",
    accounts: "账号",
  };
  const navKeys = ["home", "news", "notice", "tools", "feedback"];
  const shellKey = `${me.username}|${me.role}|${canManage() ? 1 : 0}|${canModerate() ? 1 : 0}|${canPublish() ? 1 : 0}|${demo ? 1 : 0}`;
  const existingShell = root.querySelector(".shell");

  if (existingShell && existingShell.dataset.shellKey === shellKey) {
    syncNavActive(tab);
    navKeys.forEach((k) => {
      const countVal = badges[k] ? (badges[k] > 99 ? "99+" : String(badges[k])) : "";
      const sBtn = existingShell.querySelector(`.side-nav [data-nav-key="${k}"]`);
      if (sBtn) {
        let badge = sBtn.querySelector(".nav-badge");
        if (countVal) {
          if (!badge) {
            badge = document.createElement("span");
            badge.className = "nav-badge";
            sBtn.appendChild(badge);
          }
          if (badge.textContent !== countVal) badge.textContent = countVal;
        } else if (badge) {
          badge.remove();
        }
      }
      const bBtn = existingShell.querySelector(`.bottom-nav [data-bnav-key="${k}"]`);
      if (bBtn) {
        let dot = bBtn.querySelector(".dot");
        if (countVal) {
          if (!dot) {
            dot = document.createElement("i");
            dot.className = "dot";
            dot.setAttribute("aria-label", "有未读");
            bBtn.appendChild(dot);
          }
        } else if (dot) {
          dot.remove();
        }
      }
    });

    const tb = existingShell.querySelector(".topbar");
    if (tb) {
      tb.classList.toggle("is-home", isHome);
      tb.classList.toggle("is-back", Boolean(back));
      const mBrand = tb.querySelector(".mobile-brand");
      if (mBrand) {
        let span = mBrand.querySelector("span");
        if (isHome && !span) {
          span = document.createElement("span");
          span.textContent = "红柳云";
          mBrand.appendChild(span);
        } else if (!isHome && span) {
          span.remove();
        }
      }
      let backBtn = tb.querySelector(".back-btn");
      if (back) {
        if (!backBtn) {
          backBtn = document.createElement("button");
          backBtn.type = "button";
          backBtn.className = "back-btn";
          backBtn.innerHTML = `${icon("back")}<span>返回</span>`;
          const titleEl = tb.querySelector(".topbar-title");
          tb.insertBefore(backBtn, titleEl || null);
        }
        backBtn.setAttribute("data-action", "back:" + back);
      } else if (backBtn) {
        backBtn.remove();
      }
      const titleB = tb.querySelector(".topbar-title b");
      if (titleB && titleB.textContent !== titleText) {
        titleB.textContent = titleText;
      }
    }

    const sheet = existingShell.querySelector(".sheet");
    if (sheet) {
      const inner = sheet.querySelector(".sheet-inner");
      if (inner) inner.innerHTML = body;
    }
    window.scrollTo(0, 0);
    updateModeButtons();
    updateTopbarScroll();
    updateNetBar();
    syncChoicePills();
    return;
  }

  const sideNav = navKeys
    .map((k) =>
      btn(
        "go:" + k,
        `${icon(k)}<span class="nav-label-full">${label[k]}</span><span class="nav-label-short">${shortLabel[k]}</span>${badges[k] ? `<span class="nav-badge">${badges[k] > 99 ? "99+" : badges[k]}</span>` : ""}`,
        "nav-btn" + (tab === k ? " active" : ""),
        `data-nav-key="${k}"${tab === k ? ' aria-current="page"' : ""}`,
      ),
    )
    .join("");

  const extraSideNav =
    btn(
      "go:weather",
      `${icon("weather")}<span class="nav-label-full">天气</span><span class="nav-label-short">天气</span>`,
      "nav-btn" + (tab === "weather" ? " active" : ""),
      `data-nav-key="weather"${tab === "weather" ? ' aria-current="page"' : ""}`,
    ) +
    (canModerate()
      ? btn(
          "go:moderation",
          `${icon("shield")}<span class="nav-label-full">信息管理</span><span class="nav-label-short">审核</span>`,
          "nav-btn" + (tab === "moderation" ? " active" : ""),
          `data-nav-key="moderation"${tab === "moderation" ? ' aria-current="page"' : ""}`,
        )
      : "") +
    (canManage()
      ? btn(
          "go:accounts",
          `${icon("accounts")}<span class="nav-label-full">账号管理</span><span class="nav-label-short">${shortLabel.accounts}</span>`,
          "nav-btn" + (tab === "accounts" ? " active" : ""),
          `data-nav-key="accounts"${tab === "accounts" ? ' aria-current="page"' : ""}`,
        )
      : "");

  const bottomNav = navKeys
    .map((k) =>
      btn(
        "go:" + k,
        `${icon(k)}<span>${shortLabel[k]}</span>${badges[k] ? '<i class="dot" aria-label="有未读"></i>' : ""}`,
        "bnav-btn" + (tab === k ? " active" : ""),
        `data-bnav-key="${k}"${tab === k ? ' aria-current="page"' : ""}`,
      ),
    )
    .join("");

  const fabAction = student() ? "go:write" : canPublish() ? "go:create/notice" : "go:profile";
  const fabLabel = student() ? "提交反馈" : canPublish() ? "发布通知" : "个人中心";

  root.innerHTML = `
  <div class="shell" data-shell-key="${esc(shellKey)}">
    <aside class="sidebar" aria-label="主导航">
      <div class="brand sidebar-brand">
        <img class="brand-emblem" src="/static/emblem.png" alt="上海市金山中学校徽" decoding="async" />
        <div class="brand-meta">
          <span>红柳云</span>
          <small>上海市金山中学</small>
        </div>
      </div>

      ${btn(fabAction, `${icon("plus")}<span>${fabLabel}</span>`, "sidebar-fab", `aria-label="${fabLabel}" title="${fabLabel}"`)}

      <nav class="side-nav" aria-label="功能菜单">
        ${sideNav}
        ${extraSideNav}
        ${btn(
          "go:settings",
          `${icon("settings")}<span class="nav-label-full">设置</span><span class="nav-label-short">设置</span>`,
          "nav-btn nav-btn-subtle" + (tab === "settings" ? " active" : ""),
          `data-nav-key="settings"${tab === "settings" ? ' aria-current="page"' : ""}`,
        )}
      </nav>

      ${btn(
        "go:profile",
        `<span class="avatar">${safeInitial(me.name)}</span>
         <span class="sidebar-profile-meta">
           <b>${esc(me.name)}</b>
           <small>${role[me.role]} · ${esc(me.grade + me.room) || "全校范围"}</small>
         </span>`,
        "sidebar-profile",
        `title="个人中心 · ${esc(me.name)}" aria-label="个人中心"`,
      )}
    </aside>

    <div class="workspace">
      <header class="topbar${isHome ? " is-home" : ""}${back ? " is-back" : ""}">
        <div class="brand mobile-brand">
          <img class="brand-emblem" src="/static/emblem.png" alt="上海市金山中学校徽" decoding="async" />
          ${isHome ? "<span>红柳云</span>" : ""}
        </div>
        ${
          back
            ? btn("back:" + back, `${icon("back")}<span>返回</span>`, "back-btn")
            : ""
        }
        <div class="topbar-title"><b>${esc(titleText)}</b></div>
        <div class="space"></div>
        ${demo ? '<span class="demo-tag">演示</span>' : ""}
        <span class="topbar-date">${todayStr()}</span>
        ${btn("mode", modeIcon(), "mode-btn")}
        ${btn(
          "go:profile",
          `<span class="avatar">${safeInitial(me.name)}</span><span class="profile-role-text">${role[me.role]}端</span>${icon("down")}`,
          "profile-pill profile",
          `aria-label="个人中心（${role[me.role]}端）"`,
        )}
      </header>

      <div id="net-bar" class="net-bar" role="status" aria-live="polite" hidden></div>

      <main class="sheet">
        <div class="sheet-inner">${body}</div>
      </main>
    </div>

    <nav class="bottom-nav" aria-label="底部导航">${bottomNav}</nav>
  </div>`;
  updateModeButtons();
  updateTopbarScroll();
  updateNetBar();
}

/* ---------------- 列表行组件 ---------------- */
function section(title, target, rows) {
  return `<section class="card card-flush">
    <div class="section-head">
      <h2>${title}</h2>
      ${btn("go:" + target, `查看全部${icon("arrow")}`)}
    </div>
    ${rows || empty("暂无内容")}
  </section>`;
}

function postRow(p, back) {
  let text = "",
    status = "";
  if (student()) {
    const task = ["form", "survey"].includes(p.kind);
    text = task
      ? p.sent_at
        ? "已提交"
        : p.deadline && p.deadline <= Date.now() / 1000
          ? "已截止"
          : "待填写"
      : p.read_at
        ? "已读"
        : "未读";
    if (["待填写", "未读"].includes(text)) status = "unread";
    else if (["已提交", "已读"].includes(text)) status = "done";
  } else {
    text = ["form", "survey"].includes(p.kind)
      ? `${p.submitted}/${p.total} 已交`
      : `${p.reads}/${p.total} 已读`;
  }
  return btn(
    "go:detail/" + p.id + "/" + back,
    `<span class="badge ${p.kind}">${label[p.kind]}</span>
     <div class="info">
       <b>${esc(p.title)}</b>
       <div class="meta">${esc(student() ? p.publisher : p.audience)}<span>·</span>${date(p.created)}</div>
     </div>
     <span class="state ${status}">${text}</span>`,
    "item",
  );
}

function messageRow(m, back) {
  return btn(
    "go:message/" + m.id + "/" + back,
    `<span class="avatar">${safeInitial(m.name)}</span>
     <div class="info">
       <b>${esc(m.title)}</b>
       <div class="meta">${esc(m.name)}<span>·</span>${date(m.created)}</div>
     </div>
     <span class="state ${m.reply_post ? "done" : "unread"}">${m.reply_post ? "已回复" : "待回复"}</span>`,
    "item",
  );
}

/* ---------------- ① 登录页 ---------------- */
let weatherState = null;
let weatherLoading = false;

function weatherSvg(kind) {
  const paths = {
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6"/>',
    cloud: '<path d="M6.5 18h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.6 8.4 3.8 3.8 0 0 0 6.5 18Z"/>',
    rain: '<path d="M6.5 14.5h11a3.6 3.6 0 0 0 .7-7.1A5 5 0 0 0 8.2 6.1a3.4 3.4 0 0 0-1.7 8.4Z"/><path d="M9 17.5l-1 3M13 17.5l-1 3M17 17.5l-1 3"/>',
    snow: '<path d="M6.5 14h11a3.6 3.6 0 0 0 .7-7.1A5 5 0 0 0 8.2 5.6 3.4 3.4 0 0 0 6.5 14Z"/><circle cx="9" cy="18" r="1"/><circle cx="12.5" cy="19.5" r="1"/><circle cx="16" cy="18" r="1"/>',
    fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
    thunder: '<path d="M6.5 13.5h11a3.6 3.6 0 0 0 .7-7.1A5 5 0 0 0 8.2 5.1 3.4 3.4 0 0 0 6.5 13.5Z"/><path d="M13 13.5l-2.5 4h3L11.5 21"/>',
  };
  return `<svg class="w-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind] || paths.cloud}</svg>`;
}

function getWeatherSummary(data) {
  const api = window.HLY_WEATHER;
  if (!api || !data || !data.current || !data.daily) return null;
  const cur = data.current;
  const code = Number(cur.weather_code ?? 2);
  const label = api.weatherCodeLabel(code);
  const kind = api.weatherIconKind(code);
  const temp = Math.round(Number(cur.temperature_2m ?? 0));
  const tmax = Math.round(Number(data.daily.temperature_2m_max?.[0] ?? temp));
  const tmin = Math.round(Number(data.daily.temperature_2m_min?.[0] ?? temp));
  const rain = Number(data.daily.precipitation_probability_max?.[0] ?? 0);
  const advice = api.buildClothingAdvice(cur, tmax, tmin, rain);
  return {
    temp,
    tmax,
    tmin,
    rain,
    wind: Math.round(Number(cur.wind_speed_10m ?? 0)),
    humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
    label,
    kind,
    advice,
    place: data.location || "上海金山",
    isFallback: Boolean(data.isFallback),
  };
}

function loginWeatherHtml() {
  const s = getWeatherSummary(weatherState);
  if (!s) {
    return `<button type="button" class="login-weather-strip" data-action="open-weather">
      <span class="w-strip-main">${weatherSvg("cloud")}<b>上海金山</b><span class="muted">正在获取今日天气…</span></span>
    </button>`;
  }
  return `<button type="button" class="login-weather-strip" data-action="open-weather">
    <span class="w-strip-main">
      ${weatherSvg(s.kind)}
      <b>${s.temp}°C</b>
      <span>${esc(s.label)}</span>
      <span class="muted">${s.tmin}°–${s.tmax}°</span>
      <span class="w-strip-more">一周预报 ›</span>
    </span>
    <span class="w-strip-advice">${esc(s.advice)}</span>
  </button>`;
}

function heroWeatherRailHtml() {
  const s = getWeatherSummary(weatherState);
  if (!s) {
    return `<button type="button" class="hero-weather-rail" data-action="go:weather" aria-label="打开天气详情页">
      <span class="hw-top">${weatherSvg("cloud")}<b>--°</b></span>
      <span class="hw-cond">上海金山</span>
      <span class="hw-range muted">加载中…</span>
      <span class="hw-link">天气详情 ›</span>
    </button>`;
  }
  return `<button type="button" class="hero-weather-rail" data-action="go:weather" aria-label="打开天气详情页与出行穿衣建议">
    <span class="hw-top">${weatherSvg(s.kind)}<b>${s.temp}°</b></span>
    <span class="hw-cond">${esc(s.label)} · ${esc(s.place === "上海金山" ? "金山" : s.place)}</span>
    <span class="hw-range">${s.tmin}° / ${s.tmax}°</span>
    <span class="hw-lines" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="hw-link">天气详情 ›</span>
  </button>`;
}

function heroAdviceHtml() {
  const s = getWeatherSummary(weatherState);
  if (!s) {
    return `<div class="hero-advice-box"><span class="ha-label">穿衣建议</span><span class="ha-text">正在获取实时天气与穿衣建议…</span></div>`;
  }
  return `<div class="hero-advice-box">
    <span class="ha-label">穿衣建议</span>
    <span class="ha-text">${esc(s.advice)}</span>
    <span class="ha-meta">降水 ${s.rain}% · 湿度 ${s.humidity}% · 风速 ${s.wind} km/h</span>
  </div>`;
}

function paintWeatherSlots() {
  const loginSlot = $("#login-weather-slot");
  if (loginSlot) loginSlot.innerHTML = loginWeatherHtml();
  const railSlot = $("#hero-weather-slot");
  if (railSlot) railSlot.innerHTML = heroWeatherRailHtml();
  const adviceSlot = $("#hero-advice-slot");
  if (adviceSlot) adviceSlot.innerHTML = heroAdviceHtml();
  const wpSlot = $("#weather-page-root");
  if (wpSlot) wpSlot.innerHTML = weatherPageInnerHtml(weatherState);
}

function weatherPageInnerHtml(data) {
  const api = window.HLY_WEATHER;
  const d = api?.buildWeatherDetail?.(data);
  if (!d) {
    return `<section class="card wp-empty"><p class="muted">正在获取天气与出行建议…</p></section>`;
  }
  const days = data?.daily?.time || [];
  const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const allMin = Math.min(...(data.daily.temperature_2m_min || [d.tmin]).map(Number));
  const allMax = Math.max(...(data.daily.temperature_2m_max || [d.tmax]).map(Number));
  const span = Math.max(1, allMax - allMin);

  const hourlyHtml = d.hourly
    .map(
      (h) => `<div class="wp-hour-item${h.isNow ? " is-now" : ""}">
        <span class="wp-hour-time">${esc(h.label)}</span>
        ${weatherSvg(h.kind)}
        <b class="wp-hour-temp">${h.temp}°</b>
        <span class="wp-hour-rain">${h.rain >= 20 ? h.rain + "%" : "·"}</span>
      </div>`,
    )
    .join("");

  const weekRows = days
    .map((dateStr, i) => {
      const dt = new Date(dateStr + "T12:00:00");
      const dayName = i === 0 ? "今天" : i === 1 ? "明天" : weekday[dt.getDay()];
      const code = Number(data.daily.weather_code?.[i] ?? 2);
      const hi = Math.round(Number(data.daily.temperature_2m_max?.[i] ?? 0));
      const lo = Math.round(Number(data.daily.temperature_2m_min?.[i] ?? 0));
      const pr = Math.round(Number(data.daily.precipitation_probability_max?.[i] ?? 0));
      const leftPct = Math.max(0, Math.round(((lo - allMin) / span) * 100));
      const widthPct = Math.max(12, Math.round(((hi - lo) / span) * 100));
      return `<div class="wp-day-row${i === 0 ? " is-today" : ""}">
        <div class="wp-day-name"><b>${dayName}</b><small class="muted">${dateStr.slice(5)}</small></div>
        <div class="wp-day-cond">${weatherSvg(api.weatherIconKind(code))}<span>${esc(api.weatherCodeLabel(code))}</span></div>
        <div class="wp-day-rain">${pr >= 15 ? pr + "%" : ""}</div>
        <div class="wp-day-range">
          <span class="wp-lo muted">${lo}°</span>
          <span class="wp-bar-track"><i class="wp-bar-fill" style="left:${leftPct}%;width:${Math.min(100 - leftPct, widthPct)}%;"></i></span>
          <b class="wp-hi">${hi}°</b>
        </div>
      </div>`;
    })
    .join("");

  const indicesHtml = d.indices
    .map(
      (idx) => `<div class="wp-index-card">
        <span class="wp-idx-label muted">${esc(idx.label)}</span>
        <b class="wp-idx-value">${esc(idx.value)}</b>
        <small class="muted">${esc(idx.note)}</small>
      </div>`,
    )
    .join("");

  const sourceText = d.isFallback ? "离线示例数据 · 当前未连接气象源" : "实时数据 · 经本站天气代理（Open-Meteo）";
  const updTime = data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";

  return `
  <div class="weather-page stack">
    <section class="card wp-hero">
      <div class="hero-campus-bg" aria-hidden="true"></div>
      <div class="wp-hero-inner">
        <div class="wp-hero-top">
          <span class="wp-loc-badge">${esc(d.location)}</span>
          <span class="wp-src muted">${esc(sourceText)}${updTime ? " · 更新于 " + updTime : ""}</span>
          <div class="space"></div>
          ${btn("refresh-weather", `${icon("refresh")}<span>刷新</span>`, "soft")}
        </div>
        <div class="wp-hero-main">
          <div class="wp-temp-cluster">
            ${weatherSvg(d.kind)}
            <strong>${d.temp}°</strong>
          </div>
          <div class="wp-cond-meta">
            <h2>${esc(d.label)}</h2>
            <p>最高 ${d.tmax}° · 最低 ${d.tmin}° · 体感 ${d.feelsLike}°</p>
            <div class="wp-hero-pills">
              <span>降水 ${d.rain}%</span>
              <span>湿度 ${d.humidity}%</span>
              <span>${esc(d.windLevel.level)} ${d.wind} km/h</span>
            </div>
          </div>
        </div>
        <p class="wp-hero-summary">${esc(d.advice)}</p>
      </div>
    </section>

    <section class="wp-advice-grid">
      <article class="card wp-advice-card">
        <div class="wp-advice-head">
          <span class="wp-pill">穿衣建议</span>
          <h3>${esc(d.clothing.title)}</h3>
        </div>
        <ul class="wp-advice-list">
          ${d.clothing.items.map((t) => `<li>${esc(t)}</li>`).join("")}
        </ul>
      </article>
      <article class="card wp-advice-card">
        <div class="wp-advice-head">
          <span class="wp-pill is-travel">出行建议</span>
          <h3>${esc(d.travel.title)}</h3>
        </div>
        <ul class="wp-advice-list">
          ${d.travel.items.map((t) => `<li>${esc(t)}</li>`).join("")}
        </ul>
      </article>
    </section>

    <section class="card wp-section">
      <div class="wp-sec-head">
        <h3>今日时段变化</h3>
        <small class="muted">基于实况与今日高低温估算</small>
      </div>
      <div class="wp-hourly-strip">${hourlyHtml}</div>
    </section>

    <section class="card wp-section">
      <div class="wp-sec-head">
        <h3>未来 7 天预报</h3>
        <small class="muted">温度区间条按本周最低 / 最高温归一化</small>
      </div>
      <div class="wp-week-list">${weekRows}</div>
    </section>

    <section class="wp-indices-grid">${indicesHtml}</section>
  </div>`;
}

function weatherView() {
  if (!weatherState && window.HLY_WEATHER) {
    weatherState = window.HLY_WEATHER.getCached();
  }
  const body = `<div id="weather-page-root">${weatherPageInnerHtml(weatherState)}</div>`;
  shell("weather", body, { title: "天气", back: "home" });
  ensureWeatherLoaded();
}

function ensureWeatherLoaded(force = false) {
  if (!window.HLY_WEATHER) return;
  if (!weatherState && !force) {
    weatherState = window.HLY_WEATHER.getCached();
  }
  if (weatherLoading && !force) return;
  weatherLoading = true;
  window.HLY_WEATHER.load(force)
    .then((data) => {
      weatherState = data;
      paintWeatherSlots();
    })
    .finally(() => {
      weatherLoading = false;
    });
}

function openWeatherDialog() {
  const api = window.HLY_WEATHER;
  if (!api) return;
  let dlg = $("#weather-dlg");
  if (dlg) dlg.remove();
  dlg = document.createElement("dialog");
  dlg.id = "weather-dlg";
  dlg.className = "hly-dialog weather-dlg";

  const renderInner = (data) => {
    const s = getWeatherSummary(data);
    const days = data?.daily?.time || [];
    const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    const rows = days
      .map((dateStr, i) => {
        const dt = new Date(dateStr + "T12:00:00");
        const dayName = i === 0 ? "今天" : i === 1 ? "明天" : weekday[dt.getDay()];
        const code = Number(data.daily.weather_code?.[i] ?? 2);
        const hi = Math.round(Number(data.daily.temperature_2m_max?.[i] ?? 0));
        const lo = Math.round(Number(data.daily.temperature_2m_min?.[i] ?? 0));
        const pr = Math.round(Number(data.daily.precipitation_probability_max?.[i] ?? 0));
        return `<div class="wd-row${i === 0 ? " is-today" : ""}">
          <span class="wd-day"><b>${dayName}</b><small class="muted">${dateStr.slice(5)}</small></span>
          <span class="wd-cond">${weatherSvg(api.weatherIconKind(code))}<span>${esc(api.weatherCodeLabel(code))}</span></span>
          <span class="wd-rain muted">${pr}%</span>
          <span class="wd-temp"><b>${hi}°</b><span class="muted">/ ${lo}°</span></span>
        </div>`;
      })
      .join("");

    dlg.innerHTML = `<div class="stack wd-inner">
      <div class="flex">
        <div class="wd-head-copy">
          <b>${esc(data?.location || "上海金山")} · 一周天气</b>
          <small class="muted">${s?.isFallback ? "离线演示示例数据" : "实时来源：Open-Meteo 免费气象接口"}</small>
        </div>
        <div class="space"></div>
        <button type="button" class="link" data-w-refresh>刷新</button>
        <button type="button" class="link" data-dlg-close>关闭</button>
      </div>
      ${
        s
          ? `<div class="wd-now">
               <div class="wd-now-left">${weatherSvg(s.kind)}<strong>${s.temp}°C</strong><span>${esc(s.label)}</span></div>
               <div class="wd-now-stats muted">湿度 ${s.humidity}% · 风速 ${s.wind} km/h · 降水 ${s.rain}%</div>
             </div>
             <div class="hero-advice-box is-inline">
               <span class="ha-label">穿衣建议</span>
               <span class="ha-text">${esc(s.advice)}</span>
             </div>`
          : ""
      }
      <div class="wd-list">${rows || '<p class="muted">暂无天气数据</p>'}</div>
    </div>`;

    dlg.querySelectorAll("[data-dlg-close]").forEach((el) =>
      el.addEventListener("click", () => dlg.close()),
    );
    const rf = dlg.querySelector("[data-w-refresh]");
    if (rf) {
      rf.addEventListener("click", async () => {
        rf.textContent = "更新中…";
        const fresh = await api.load(true);
        weatherState = fresh;
        paintWeatherSlots();
        renderInner(fresh);
      });
    }
  };

  renderInner(weatherState);
  document.body.appendChild(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal();
  if (!weatherState) ensureWeatherLoaded(true);
}

function loginView() {
  const mood = getAmbientMood();
  if (!weatherState && window.HLY_WEATHER) {
    weatherState = window.HLY_WEATHER.getCached();
  }
  root.innerHTML = `
  <div class="login-shell" data-daypart="${moodEnabled ? mood.daypart : "day"}">
    <div class="login-card">
      <div class="login-brand-side">
        <div class="login-campus-bg" aria-hidden="true"></div>
        <div class="login-brand-content">
          <img class="login-logo brand-emblem" src="/static/emblem.png" alt="上海市金山中学校徽" />
          <p class="login-eyebrow">上海市金山中学</p>
          <h1>红柳云</h1>
          <p class="login-subtitle">新疆籍学生智慧管理系统</p>
          <div id="login-weather-slot">${loginWeatherHtml()}</div>
          ${moodEnabled ? `<p class="login-mood"><span class="term-chip${mood.isTerm ? " is-term" : ""}">${esc(mood.chip)}</span><span>${esc(mood.line)}</span></p>` : ""}
          <div class="login-mode-row">
            ${modeSegmented(true)}
          </div>
        </div>
      </div>

      <form id="login" class="login-form-side">
        <div>
          <h2>账号登录</h2>
          <p class="muted" style="margin-top:4px;">请使用学校分配的账号与密码登录</p>
        </div>
        <label>账号<input name="username" autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next" required placeholder="请输入账号"></label>
        ${pwdField("密码", "password", 'required autocomplete="current-password" enterkeyhint="done" placeholder="请输入密码"')}
        <button type="submit" class="primary" style="width:100%;height:44px;">登录</button>
        ${
          demo
            ? `<div class="login-demo-box">
                 <small>演示快捷登录 · 请勿录入真实学生信息</small>
                 <div class="flex">${Object.keys(role)
                   .map((k) => btn("demo:" + k, role[k] + "端", "soft"))
                   .join("")}</div>
               </div>`
            : ""
        }
      </form>
    </div>
    <footer class="login-foot">红柳云 · 上海市金山中学新疆籍学生智慧管理系统 · <button type="button" class="foot-link" data-action="go:settings">设置</button></footer>
  </div>`;
  updateModeButtons();
  ensureWeatherLoaded();
  preloadThemeAssets();
}

async function login(data) {
  me = await api("login", data);
  resetNavHistory();
  go(me.must_change ? "password" : "home");
}

/* ---------------- ② 首页 (学生端 / 教师管理员端) ---------------- */
function hero() {
  const mood = getAmbientMood();
  if (!weatherState && window.HLY_WEATHER) {
    weatherState = window.HLY_WEATHER.getCached();
  }
  const subMeta = student()
    ? `上海市金山中学 · ${esc(me.grade + me.room) || "新疆籍"}`
    : `当前有 ${counts.pending} 条学生反馈待回复 · 已发布 ${counts.published} 篇内容`;
  const subMood = moodEnabled ? (student() ? mood.line : mood.slotLine) : "";
  const cta = student()
    ? btn("go:write", `${icon("plus")}提交反馈`, "primary")
    : btn("go:create/notice", `${icon("plus")}发布通知`, "primary");
  setTimeout(() => {
    ensureWeatherLoaded();
    preloadThemeAssets();
  }, 0);
  return `
  <div class="hero-row hero-banner hero-split">
    <div class="hero-campus-bg" aria-hidden="true"></div>
    <div id="hero-weather-slot" class="hero-weather-slot">${heroWeatherRailHtml()}</div>
    <div class="hero-main">
      <div class="hero-main-top">
        <div class="hero-copy">
          <small>${icon("calendar")}${todayStr()}${moodEnabled ? `<span class="term-chip${mood.isTerm ? " is-term" : ""}">${esc(mood.chip)}</span>` : ""}</small>
          <h1>${esc(moodEnabled ? mood.greet : mood.timeGreet)}，${esc(me.name)}</h1>
          <p class="hero-sub-meta">${subMeta}</p>
          ${subMood ? `<p class="hero-sub-mood">${esc(subMood)}</p>` : ""}
        </div>
        <div class="hero-cta">${cta}</div>
      </div>
      <div id="hero-advice-slot">${heroAdviceHtml()}</div>
    </div>
  </div>`;
}

async function home(rev) {
  const [posts, other] = await Promise.all([
    api(student() ? "posts?state=todo&limit=5" : "posts?limit=5"),
    api(
      student() ? "posts?kind=news&limit=4" : "messages?pending=true&limit=4",
    ),
  ]);
  if (rev !== revision) return;

  let topArea = "";
  if (student()) {
    topArea = `<section class="metrics-grid">
      ${[
        ["notice/new", "未读通知", counts.notices, "查看通知 →"],
        ["feedback/new", "未读反馈", counts.feedback, "去查看 →"],
        ["tools/new", "待填项目", counts.pending, "去填报 →"],
      ]
        .map(([target, title, n, foot]) =>
          btn(
            "go:" + target,
            `<div class="metric-top">
               <span>${title}</span>
               <span class="badge ${n > 0 ? "notice" : ""}">${n > 0 ? "待处理" : "已清空"}</span>
             </div>
             <strong>${n}</strong>
             <div class="metric-foot"><span>点击进入</span><span>${foot}</span></div>`,
            "metric-card" + (n > 0 ? " is-active" : ""),
          ),
        )
        .join("")}
    </section>`;
  } else {
    const canManageAccounts = canManage();
    const kpis = `<section class="metrics-grid">
      ${btn(
        "go:posts",
        `<div class="metric-top"><span>已发布内容</span><span class="badge">全部</span></div>
         <strong>${counts.published}</strong>
         <div class="metric-foot"><span>含通知、资讯与问卷</span><span>查看记录 →</span></div>`,
        "metric-card",
      )}
      ${btn(
        "go:feedback",
        `<div class="metric-top"><span>待回复反馈</span><span class="badge ${counts.pending > 0 ? "notice" : ""}">${counts.pending > 0 ? "待处理" : "已清空"}</span></div>
         <strong>${counts.pending}</strong>
         <div class="metric-foot"><span>学生私信反馈</span><span>去处理 →</span></div>`,
        "metric-card" + (counts.pending > 0 ? " is-active" : ""),
      )}
      ${btn(
        canManageAccounts ? "go:accounts" : "go:password",
        `<div class="metric-top"><span>${canManageAccounts ? "账号与权限" : "安全设置"}</span><span class="badge">${role[me.role]}</span></div>
         <strong class="metric-text">${canManageAccounts ? "账号管理" : "修改密码"}</strong>
         <div class="metric-foot"><span>${canManageAccounts ? "导入名单 · 批量启停" : "更新登录密码"}</span><span>进入 →</span></div>`,
        "metric-card",
      )}
    </section>`;

    const quickItems = [
      ["notice", "发布通知", "推送公告与附件", "create/notice", "megaphone"],
      ["news", "发布资讯", "图文动态与文件", "create/news", "news"],
      ["form", "发布填报/问卷", "收集表、问卷与文件", "create/form", "form"],
      ["feedback", "发布反馈", "定向通知或答复", "create/feedback", "feedback"],
      canManageAccounts
        ? ["accounts", "账号管理", "导入/重置/停用", "accounts", "accounts"]
        : ["key", "修改密码", "管理登录口令", "password", "key"],
    ];
    const quick = `<section class="quick-grid">
      ${quickItems
        .map(([k, title, desc, target, ic]) =>
          btn(
            "go:" + target,
            `<span class="quick-glyph">${icon(ic)}</span>
             <span><b>${title}</b><small>${desc}</small></span>`,
            "quick-tile " + k,
          ),
        )
        .join("")}
    </section>`;
    topArea = kpis + quick;
  }

  const bento = `<div class="bento-grid">
    ${section(
      student() ? "我的待办" : "最近发布",
      student() ? "todo" : "posts",
      posts.map((p) => postRow(p, "home")).join(""),
    )}
    ${
      student()
        ? section(
            "最新资讯",
            "news",
            other.map((p) => postRow(p, "home")).join(""),
          )
        : section(
            "学生反馈",
            "feedback",
            other.map((m) => messageRow(m, "home")).join(""),
          )
    }
  </div>`;

  shell("home", hero() + topArea + bento, { title: "首页" });
}

/* ---------------- ③ 个人中心 & 修改密码 ---------------- */
function profile() {
  const body = `
  <section class="card stack">
    <div class="flex" style="gap:14px;">
      <span class="avatar" style="width:52px;height:52px;font-size:20px;">${safeInitial(me.name)}</span>
      <div>
        <h2 style="font-size:20px;">${esc(me.name)}</h2>
        <p class="muted">${role[me.role]} · ${esc(me.username)} · ${esc(me.grade + me.room) || "全校范围"}${me.department ? ` · ${esc(me.department)}${me.titles?.length ? `（${esc(me.titles.join(" / "))}）` : ""}` : ""}</p>
      </div>
    </div>
    <div class="stack" style="gap:8px;padding-top:10px;border-top:1px solid var(--border-color);">
      <span class="muted" style="font-weight:600;">外观模式</span>
      ${modeSegmented(false)}
    </div>
    <div class="flex" style="padding-top:8px;border-top:1px solid var(--border-color);">
      ${canManage() ? btn("go:accounts", `${icon("accounts")}<span>账号管理</span>`, "soft") : ""}
      ${canModerate() ? btn("go:moderation", `${icon("shield")}<span>信息管理</span>`, "soft") : ""}
      ${btn("go:settings", `${icon("settings")}<span>设置</span>`, "soft")}
      ${btn("go:password", "修改密码", "soft")}
      ${btn("logout", "退出登录", "danger-btn")}
    </div>
  </section>
  ${
    demo
      ? `<section class="card stack">
           <h3>切换演示身份</h3>
           <div class="flex">${Object.keys(role)
             .map((k) => btn("demo:" + k, role[k] + "端", "soft"))
             .join("")}</div>
           <small class="muted">演示密码 <code>DemoOnly2026</code> · 仅供虚构数据试用</small>
         </section>`
      : ""
  }`;
  shell("profile", body, { title: "个人中心", back: "home" });
}

function passwordView() {
  const body = `
  <form class="card stack" id="password">
    <h2>${me.must_change ? "首次登录，请修改临时密码" : "设置新密码"}</h2>
    ${pwdField("原密码", "old", 'required autocomplete="current-password" enterkeyhint="next"')}
    ${pwdField("新密码（至少 10 位）", "new", 'required minlength="10" maxlength="128" placeholder="至少 10 位，且不同于原密码" autocomplete="new-password" enterkeyhint="next"')}
    ${pwdField("确认新密码", "confirm", 'required minlength="10" maxlength="128" autocomplete="new-password" enterkeyhint="done"')}
    <div class="flex">
      <button type="submit" class="primary">修改并重新登录</button>
      ${btn("logout", "退出登录", "soft")}
    </div>
  </form>`;
  if (me.must_change) {
    root.innerHTML = `<div class="login-shell"><div style="width:100%;max-width:520px;">${body}</div></div>`;
  } else {
    shell("profile", body, { title: "修改密码", back: "profile" });
  }
}

/* ---------------- ③-b 设置与关于 ---------------- */
function aboutView() {
  root.innerHTML = `
  <main class="hly-about">
    <div class="about-wrap">
      <header class="about-bar">
        ${btn("close-about", `${icon("back")}<span>返回设置</span>`, "back-btn", 'aria-label="返回设置"')}
        <b>关于</b>
        <span class="space"></span>
        ${btn("mode", modeIcon(), "mode-btn")}
      </header>

      <section class="about-hero">
        <div class="hero-campus-bg" aria-hidden="true"></div>
        <div class="about-hero-inner">
          <div class="about-hero-head">
            <span class="about-logo-badge">
              <img width="44" height="44" src="/static/about-logo.svg" alt="红柳云">
            </span>
            <div class="about-hero-titles">
              <div class="about-kicker">上海市金山中学 · 红柳云</div>
              <h1>学生智慧管理系统</h1>
              <p class="about-version">v1.4</p>
            </div>
          </div>
          <p class="about-intro">本系统致力于通过数字化、信息化与智能化技术，构建高效、便捷、安全的学生综合管理平台。系统集学生信息管理、考勤记录、通知发布、活动管理及数据统计等功能于一体，优化日常管理流程，提升校园管理效率，推动学生管理工作的数字化转型。</p>
        </div>
      </section>

      <section class="about-credits">
        <p><b>策划</b>　28届王睿、罗玉英老师</p>
        <p><b>作者</b>　28届武治宇、28届彭梓轩</p>
        <small>由金山中学民族教育管理办公室监制</small>
        <footer>
          <h2>技术支持</h2>
          <div class="credit-vendors-grid">
            <div class="credit-vendor"><span class="credit-vendor-ico"><img src="/static/vendor/python.svg" alt="Python"></span><b>Python</b></div>
            <div class="credit-vendor"><span class="credit-vendor-ico"><img src="/static/vendor/open-meteo.svg" alt="Open-Meteo"></span><b>Open-Meteo</b></div>
            <div class="credit-vendor"><span class="credit-vendor-ico"><img src="/static/vendor/fastapi.svg" alt="FastAPI"></span><b>FastAPI</b></div>
            <div class="credit-vendor"><span class="credit-vendor-ico"><img src="/static/vendor/sqlite.svg" alt="SQLite"></span><b>SQLite</b></div>
            <div class="credit-vendor"><span class="credit-vendor-ico is-mono"><img src="/static/vendor/openai.svg" alt="ChatGPT"></span><b>OpenAI</b></div>
            <div class="credit-vendor"><span class="credit-vendor-ico"><img src="/static/vendor/gemini-color.svg" alt="Gemini"></span><b>Google</b></div>
          </div>
        </footer>
      </section>
    </div>
  </main>`;
  updateModeButtons();
  window.scrollTo(0, 0);
}

function settingsView() {
  preloadThemeAssets(true);
  const body = `
  <div class="settings-single-wrap">
    <section class="card stack">
      <div class="settings-head">
        ${icon("palette")}
        <div>
          <h2>外观与偏好设置</h2>
          <small class="muted">设置仅保存在当前设备浏览器，切换后即时生效</small>
        </div>
      </div>

      <div class="setting-block">
        <div class="setting-label">外观模式</div>
        ${modeSegmented(false)}
      </div>

      <div class="setting-block">
        <div class="setting-label">主题颜色</div>
        ${themeSwatches()}
        <div id="theme-desc-box" class="theme-desc-box" aria-live="polite">${themeIntroHtml(currentTheme)}</div>
      </div>

      <div class="setting-row">
        <div>
          <b>装饰开关</b>
          <small class="muted" style="display:block;">在全站页面底部展示淡淡的新疆风景</small>
        </div>
        <button type="button" class="toggle-switch${mountainsEnabled ? " is-on" : ""}" role="switch" aria-checked="${mountainsEnabled}" data-action="toggle-mountains">
          <span class="switch-state-text">${mountainsEnabled ? "已开启" : "已隐藏"}</span>
          <span class="switch-track" aria-hidden="true"><i class="switch-thumb"></i></span>
        </button>
      </div>

      <div class="setting-row">
        <div>
          <b>节气与昼夜寄语</b>
          <small class="muted" style="display:block;">按北京时间展示二十四节气、校园节点与时段问候</small>
        </div>
        <button type="button" class="toggle-switch${moodEnabled ? " is-on" : ""}" role="switch" aria-checked="${moodEnabled}" data-action="toggle-mood">
          <span class="switch-state-text">${moodEnabled ? "已开启" : "已关闭"}</span>
          <span class="switch-track" aria-hidden="true"><i class="switch-thumb"></i></span>
        </button>
      </div>
      <button type="button" class="setting-row" data-action="go:settings/about">
        <b>关于</b>${icon("arrow")}
      </button>
    </section>
  </div>`;

  if (!me) {
    root.innerHTML = `
    <div class="login-shell settings-guest-shell">
      <div class="settings-guest-wrap">
        <div class="settings-guest-bar">
          ${btn("back:login", `${icon("back")}<span>返回登录</span>`, "back-btn")}
          <b>设置</b>
          <span class="space"></span>
          ${btn("mode", modeIcon(), "mode-btn")}
        </div>
        ${body}
      </div>
    </div>`;
    updateModeButtons();
    updateThemeButtons();
  } else {
    shell("settings", body, { title: "设置", back: "home" });
    updateThemeButtons();
  }
}

/* ---------------- ④ 列表页 ---------------- */
async function listing(page, filter, rev) {
  const msgs = page === "feedback" && (student() ? filter === "mine" : !filter);
  const full = ["posts", "todo"].includes(page);
  const path = page + (filter ? "/" + filter : "");

  let controls = "";
  if (!student() && !full) {
    if (page === "tools") {
      controls = `<div class="flex">${canPublish() ? btn("go:create/form", `${icon("plus")}发布填报/问卷`, "primary") : ""}${canModerate() ? btn("go:moderation", `${icon("shield")}信息管理`, "soft") : ""}</div>`;
    } else if (canPublish() && page !== "feedback") {
      controls = btn("go:create/" + page, `${icon("plus")}发布${label[page]}`, "primary");
    } else if (canModerate() && page === "feedback") {
      controls = btn("go:moderation", `${icon("shield")}信息管理`, "soft");
    }
  }
  if (student() && page === "feedback") {
    controls = btn("go:write", `${icon("plus")}提交反馈`, "primary");
  }

  if (page === "posts" && !student()) {
    controls = btn("go:scheduled", "定时发布记录", "soft");
  }

  let tabs = [];
  if (page === "feedback") {
    tabs = student()
      ? [
          ["", "收到的反馈"],
          ["new", "未读"],
          ["mine", "我提交的"],
        ]
      : [
          ["", "学生反馈"],
          ["sent", "已发布"],
        ];
  } else if (student() && ["tools", "notice"].includes(page)) {
    tabs = [
      ["", "全部"],
      ["new", page === "tools" ? "待填写" : "未读"],
    ];
  }

  const headRow = `<div class="hero-row">
    <div>
      <h1>${label[page]}</h1>
      <p>${
        page === "news"
          ? "校园动态、图文报道与通知文件"
          : page === "notice"
            ? "重要公告与附件，点击详情自动标记已读"
            : page === "tools"
              ? "在线表单与问卷任务，提交后不可重复修改"
              : page === "feedback"
                ? "学生实名反馈与教师一对一回复"
                : "查看全部相关记录"
      }</p>
    </div>
    ${controls}
  </div>`;

  const query = msgs
    ? "messages?"
    : full
      ? "posts?" + (page === "todo" ? "state=todo" : "")
      : "posts?kind=" +
        page +
        (filter === "new"
          ? "&state=" + (page === "tools" ? "pending" : "unread")
          : "");
  const initialRows = await api(query);
  if (rev !== revision) return;
  const initialHtml =
    initialRows.map((r) => (msgs ? messageRow(r, path) : postRow(r, path))).join("") ||
    empty("暂无内容", "当前分类下还没有新的记录");
  let before = initialRows.length ? initialRows[initialRows.length - 1].id : null;

  const body =
    headRow +
    `<section class="card card-flush">
      ${tabs.length ? `<div class="tabs">${tabs.map(([k, t]) => btn("go:" + page + (k ? "/" + k : ""), t, (filter || "") === k ? "active" : "")).join("")}</div>` : ""}
      <div id="rows">${initialHtml}</div>
      <div id="more" style="padding:12px 16px;">${initialRows.length === 20 ? btn("more", "加载更多", "soft") : ""}</div>
    </section>`;

  shell(full ? "home" : page, body, {
    title: label[page],
    back: full ? "home" : null,
  });

  loadMore = async () => {
    if (!before) return;
    const rows = await api(query + "&before=" + before);
    if (rev !== revision) return;
    $("#rows").insertAdjacentHTML(
      "beforeend",
      rows.map((r) => (msgs ? messageRow(r, path) : postRow(r, path))).join(""),
    );
    $("#more").innerHTML =
      rows.length === 20 ? btn("more", "加载更多", "soft") : "";
    if (rows.length) before = rows[rows.length - 1].id;
  };
}

async function scheduledView(rev) {
  const data = await api("scheduled-posts");
  if (rev !== revision) return;
  const rows = data.map((item) => `
    <section class="card stack">
      <h2>${esc(item.title)}</h2>
      <small class="muted">${esc(label[item.kind])} · ${date(item.due, true)}</small>
      <div class="flex">
        <span class="state">${item.post ? "已发布" : item.error ? "发布失败" : "待发布"}</span>
        ${item.post
          ? btn("go:detail/" + item.post + "/scheduled", "查看详情", "soft")
          : btn("cancel-schedule:" + item.id, item.error ? "移除记录" : "取消定时发布", "soft")}
      </div>
      ${item.error ? `<p class="red">${esc(item.error)}</p>` : ""}
    </section>`).join("");
  shell("posts", `<div class="stack">${rows || '<p class="card muted">暂无定时发布记录</p>'}</div>`, {
    title: "定时发布记录",
    back: "posts",
  });
}

/* ---------------- ⑤ 详情页 (含内置 PDF 预览、问卷统计与管理端导出) ---------------- */
function questionHtml(q, i, answers) {
  const name = "q" + i,
    value = answers?.[i],
    req = q.required ? "required" : "";
  let inner = "";
  if (answers) {
    inner = `<div class="aside">${esc(Array.isArray(value) ? value.join("、") : value) || "未填写"}</div>`;
  } else if (q.type === "short") {
    inner = `<input name="${name}" maxlength="300" placeholder="请输入回答" ${req}>`;
  } else if (q.type === "long") {
    inner = `<textarea name="${name}" maxlength="5000" placeholder="请输入详细内容" ${req}></textarea>`;
  } else {
    inner = q.options
      .map(
        (s, j) =>
          `<label class="opt-card"><input name="${name}" type="${q.type === "single" ? "radio" : "checkbox"}" value="${j}"${q.type === "single" && q.required ? " required" : ""}><span>${esc(s)}</span></label>`,
      )
      .join("");
  }
  return `<fieldset class="q-fieldset" data-qid="${i}" data-type="${q.type}" data-required="${q.required ? "1" : "0"}"><legend>${i + 1}. ${esc(q.label)} ${q.required ? '<span class="red" aria-label="必填">*</span>' : ""}<small>${types[q.type]}</small></legend><div class="q-body stack">${inner}</div></fieldset>`;
}

function renderMediaAttachments(media) {
  if (!media || !media.length) return "";
  const images = [];
  const videos = [];
  const docs = [];
  media.forEach((f) => {
    const t = String(f.type || "").toLowerCase();
    if (t.startsWith("image/")) images.push(f);
    else if (t === "video/mp4") videos.push(f);
    else docs.push(f);
  });

  const singleMedia = images.length + videos.length === 1;
  const mediaGrid =
    images.length || videos.length
      ? `<div class="media-grid${singleMedia ? " media-single" : ""}">
          ${images
            .map(
              (f, idx) =>
                `<button type="button" class="media-img-btn" data-action="zoom:/api/media/${esc(f.id)}" aria-label="放大查看图片 ${idx + 1}"><img loading="lazy" alt="发布图片 ${idx + 1}" src="/api/media/${esc(f.id)}"></button>`,
            )
            .join("")}
          ${videos
            .map(
              (f) =>
                `<video controls playsinline preload="metadata" src="/api/media/${esc(f.id)}"></video>`,
            )
            .join("")}
        </div>`
      : "";

  const docCards = docs.length
    ? `<div class="file-cards">
        ${docs
          .map(
            (f, idx) => {
              const href = "/api/media/" + encodeURIComponent(f.id);
              const pdf = f.type === "application/pdf";
              if (pdf) {
                return `<a class="file-card" href="${href}" data-action="preview-pdf:${href}">
                  <span class="file-ext">${fileExtLabel("", f.type)}</span>
                  <span class="file-info">
                    <b>附件文件 ${idx + 1}</b>
                    <small>应用内全屏预览 PDF</small>
                  </span>
                  ${icon("file")}
                </a>`;
              }
              return `<div class="file-card is-static" aria-label="暂不支持在平板内直接打开">
                <span class="file-ext">${fileExtLabel("", f.type)}</span>
                <span class="file-info">
                  <b>附件文件 ${idx + 1}</b>
                  <small>${esc(f.type || "文件")} · 暂不支持平板内直接打开</small>
                </span>
                ${icon("file")}
              </div>`;
            },
          )
          .join("")}
      </div>`
    : "";

  return mediaGrid + docCards;
}

function ringChartSvg(pct, caption, sub, tone = "primary") {
  const safe = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safe / 100);
  return `<div class="ring-card">
    <svg class="ring-svg" viewBox="0 0 84 84" role="img" aria-label="${esc(caption)} ${safe}%">
      <circle class="ring-track" cx="42" cy="42" r="${r}" />
      <circle class="ring-arc is-${tone}" cx="42" cy="42" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 42 42)" />
      <text class="ring-num" x="42" y="42" dominant-baseline="central" text-anchor="middle">${safe}%</text>
    </svg>
    <div class="ring-meta">
      <b>${esc(caption)}</b>
      <small>${esc(sub)}</small>
    </div>
  </div>`;
}

function renderSummaryCharts(post, rows) {
  if (!post.questions.length || !rows.length) return "";
  const answeredRows = rows.filter((r) => Array.isArray(r.answers));
  if (!answeredRows.length) return "";
  return `<div class="card stack chart-panel">
    <div class="flex" style="justify-content:space-between;">
      <div>
        <h3>已加载回答统计（${answeredRows.length}${post.total ? ` / ${post.total}` : ""} 份）</h3>
        <small class="muted">柱状高亮项为当前最多人选择的选项</small>
      </div>
      ${btn("export-results", `${icon("download")}导出汇总 CSV`, "soft")}
    </div>
    ${post.questions
      .map((q, qi) => {
        if (q.type !== "single" && q.type !== "multiple") {
          const texts = answeredRows
            .map((r) => ({ n: r.name, g: r.grade + r.room, v: String(r.answers[qi] || "").trim() }))
            .filter((x) => x.v);
          return `<div class="stack chart-q" style="gap:6px;">
            <b>${qi + 1}. ${esc(q.label)} <small class="muted">${types[q.type]} · ${texts.length} 条回答</small></b>
            ${
              texts.length
                ? `<details class="text-answers-box"><summary>展开查看文本回答（${texts.length} 条）</summary><div class="stack" style="gap:8px;margin-top:8px;">${texts
                    .slice(0, 50)
                    .map(
                      (x) =>
                        `<div class="text-answer-item"><small>${esc(x.g)} · ${esc(x.n)}</small><p>${esc(x.v)}</p></div>`,
                    )
                    .join("")}${texts.length > 50 ? `<small class="muted">仅展示前 50 条，全部内容可导出 CSV 查看</small>` : ""}</div></details>`
                : `<small class="muted">暂无文本回答</small>`
            }
          </div>`;
        }
        const countsPerOpt = q.options.map((opt) =>
          answeredRows.filter((r) => {
            const a = r.answers[qi];
            return Array.isArray(a) ? a.includes(opt) : a === opt;
          }).length,
        );
        const maxCnt = Math.max(1, ...countsPerOpt);
        const bars = q.options
          .map((opt, oi) => {
            const cnt = countsPerOpt[oi];
            const pct = Math.round((cnt / answeredRows.length) * 100);
            const isTop = cnt > 0 && cnt === maxCnt;
            return `<div class="progress-row${isTop ? " is-top" : ""}">
              <div class="progress-meta"><span>${esc(opt)}</span><span class="tabular"><b>${cnt}</b> 人 (${pct}%)</span></div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`;
          })
          .join("");
        return `<div class="stack chart-q" style="gap:8px;"><b>${qi + 1}. ${esc(q.label)} <small class="muted">${types[q.type]}</small></b>${bars}</div>`;
      })
      .join("")}
  </div>`;
}

function renderFilteredResults(post) {
  const box = $("#results");
  if (!box) return;
  const hasQ = post.questions.length > 0;
  const filtered = loadedResults.filter((r) => {
    if (resultFilter === "submitted") return Boolean(r.sent_at);
    if (resultFilter === "read_only") return Boolean(r.read_at && !r.sent_at);
    if (resultFilter === "read") return Boolean(r.read_at);
    if (resultFilter === "unread") return !r.read_at;
    return true;
  });
  const countMap = {
    all: loadedResults.length,
    submitted: loadedResults.filter((r) => r.sent_at).length,
    read_only: loadedResults.filter((r) => r.read_at && !r.sent_at).length,
    read: loadedResults.filter((r) => r.read_at).length,
    unread: loadedResults.filter((r) => !r.read_at).length,
  };
  const chips = hasQ
    ? [
        ["all", "全部"],
        ["submitted", "已提交"],
        ["read_only", "已读未交"],
        ["unread", "未读"],
      ]
    : [
        ["all", "全部"],
        ["read", "已读"],
        ["unread", "未读"],
      ];
  const bar = $("#result-filter-bar");
  if (bar) {
    if (!loadedResults.length) {
      bar.innerHTML = "";
    } else {
      const pendingTarget = hasQ
        ? loadedResults.filter((r) => !r.sent_at)
        : loadedResults.filter((r) => !r.read_at);
      bar.innerHTML = `<div class="filter-bar">
        <div class="filter-chips" role="tablist" aria-label="筛选收件状态">
          ${chips.map(([k, t]) => btn("result-filter:" + k, `${t} <span class="chip-n">${countMap[k]}</span>`, "chip-btn" + (resultFilter === k ? " active" : ""))).join("")}
        </div>
        ${pendingTarget.length ? btn("copy-unsubmitted", `${icon("copy")}${hasQ ? `复制未交 (${pendingTarget.length})` : `复制未读 (${pendingTarget.length})`}`, "soft chip-copy") : `<span class="state done">当前已全部${hasQ ? "提交" : "已读"}</span>`}
      </div>`;
    }
  }
  box.innerHTML =
    filtered
      .map(
        (r) => `<div class="result-row">
          <div class="result-row-head">
            <b><span class="r-class">${esc(r.grade + r.room)}</span> ${esc(r.name)} <small class="muted">${esc(r.username)}</small></b>
            <span class="state ${r.sent_at ? "done" : r.read_at ? "" : "unread"}">${r.sent_at ? "已交 " + date(r.sent_at) : r.read_at ? "已读" : "未读"}</span>
          </div>
          ${r.answers ? `<details><summary>查看回答</summary><div class="stack" style="margin-top:8px;">${post.questions.map((q, i) => questionHtml(q, i, r.answers)).join("")}</div></details>` : ""}
        </div>`,
      )
      .join("") || (loadedResults.length ? empty("当前筛选下无记录", "切换上方状态查看其他学生") : "");
}

function getAnswerCompletion(form) {
  if (!form || !current || !current.questions) {
    return { total: 0, answered: 0, reqTotal: 0, reqAnswered: 0, firstMissing: -1, skippedOpt: 0 };
  }
  const values = new FormData(form);
  let answered = 0,
    reqTotal = 0,
    reqAnswered = 0,
    firstMissing = -1,
    skippedOpt = 0;
  current.questions.forEach((q, i) => {
    const sel = values.getAll("q" + i);
    const done =
      q.type === "multiple" || q.type === "single"
        ? sel.length > 0
        : String(sel[0] || "").trim().length > 0;
    const fs = form.querySelector(`fieldset[data-qid="${i}"]`);
    if (fs) {
      fs.classList.toggle("is-answered", done);
      if (done) fs.classList.remove("is-missing");
    }
    if (done) answered++;
    if (q.required) {
      reqTotal++;
      if (done) reqAnswered++;
      else if (firstMissing < 0) firstMissing = i;
    } else if (!done) {
      skippedOpt++;
    }
  });
  return {
    total: current.questions.length,
    answered,
    reqTotal,
    reqAnswered,
    firstMissing,
    skippedOpt,
  };
}

function updateAnswerProgress() {
  const form = $("#answer");
  const bar = $("#answer-progress");
  if (!form || !bar || !current || !current.questions) return;
  const st = getAnswerCompletion(form);
  const pct = st.total ? Math.round((st.answered / st.total) * 100) : 0;
  bar.innerHTML = `<div class="ap-top">
    <span class="tabular"><b>已答 ${st.answered} / ${st.total} 题</b>${st.reqTotal ? ` · 必填 ${st.reqAnswered}/${st.reqTotal}` : ""}</span>
    <span class="ap-right">
      ${st.firstMissing >= 0 ? btn("jump-missing", `跳到第 ${st.firstMissing + 1} 题`, "link ap-jump") : `<span class="state done">必填已齐</span>`}
      <b class="tabular ap-pct">${pct}%</b>
    </span>
  </div>
  <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>`;
  const sum = $("#answer-summary");
  if (sum) {
    sum.textContent =
      st.firstMissing >= 0
        ? `还有 ${st.reqTotal - st.reqAnswered} 道必填题未完成，提交前会定位到对应题目`
        : `必填已全部完成（共答 ${st.answered}/${st.total} 题${st.skippedOpt ? `，${st.skippedOpt} 道选填未填` : ""}）· 实名提交后不可修改`;
  }
}

function openAnswerReviewDialog() {
  const form = $("#answer");
  if (!form || !current) return;
  const st = getAnswerCompletion(form);
  let dlg = $("#answer-review-dialog");
  if (dlg) dlg.remove();
  dlg = document.createElement("dialog");
  dlg.id = "answer-review-dialog";
  dlg.className = "confirm-dialog";
  dlg.setAttribute("closedby", "any");
  dlg.setAttribute("aria-labelledby", "review-dlg-title");
  dlg.innerHTML = `<div class="stack">
    <div class="flex" style="justify-content:space-between;">
      <h2 id="review-dlg-title">提交前核对</h2>
      <button type="button" class="icon-close" data-dlg-close aria-label="关闭">${icon("close")}</button>
    </div>
    <p class="muted"><b>${esc(current.title)}</b></p>
    <div class="review-stats">
      <div><small>已答题目</small><strong class="tabular">${st.answered}/${st.total}</strong></div>
      <div><small>必填完成</small><strong class="tabular">${st.reqAnswered}/${st.reqTotal}</strong></div>
      <div><small>选填跳过</small><strong class="tabular">${st.skippedOpt}</strong></div>
    </div>
    ${
      st.firstMissing >= 0
        ? `<div class="staged-warn">仍有 ${st.reqTotal - st.reqAnswered} 道必填题未填写（例如第 ${st.firstMissing + 1} 题），请返回补充后再提交。</div>`
        : `<p class="muted">本次为<b>实名提交</b>，提交后不可重复修改，请确认填写无误。</p>`
    }
    <div class="flex" style="justify-content:flex-end;">
      <button type="button" class="outline-btn" data-dlg-close>返回修改</button>
      ${st.firstMissing >= 0 ? `<button type="button" class="primary" data-dlg-jump="${st.firstMissing}">定位第 ${st.firstMissing + 1} 题</button>` : `<button type="button" class="primary" data-dlg-submit>确认无误并提交</button>`}
    </div>
  </div>`;
  document.body.appendChild(dlg);
  dlg.addEventListener("click", (e) => {
    if (e.target.closest("[data-dlg-close]")) return dlg.close();
    const jump = e.target.closest("[data-dlg-jump]");
    if (jump) {
      const idx = jump.dataset.dlgJump;
      dlg.close();
      const fs = form.querySelector(`fieldset[data-qid="${idx}"]`);
      if (fs) {
        fs.classList.add("is-missing");
        fs.scrollIntoView({ behavior: "smooth", block: "center" });
        const first = fs.querySelector("input, textarea");
        if (first) first.focus({ preventScroll: true });
      }
      return;
    }
    if (e.target.closest("[data-dlg-submit]")) {
      dlg.close();
      busy(form.querySelector('button[type="submit"]'), () =>
        submit(form, { skipConfirm: true }),
      );
      return;
    }
    if (!("closedBy" in HTMLDialogElement.prototype) && e.target === dlg) {
      const r = dlg.getBoundingClientRect();
      const inside =
        r.top <= e.clientY &&
        e.clientY <= r.top + r.height &&
        r.left <= e.clientX &&
        e.clientX <= r.left + r.width;
      if (!inside) dlg.close();
    }
  });
  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal();
}

function captureAnswerDraft(form) {
  if (!form || !current) return {};
  const values = new FormData(form);
  const out = {};
  current.questions.forEach((q, i) => {
    const key = "q" + i;
    out[key] = q.type === "multiple" ? values.getAll(key) : values.get(key) || "";
  });
  return out;
}

function applyAnswerDraft(form, data) {
  if (!form || !data || !current) return;
  current.questions.forEach((q, i) => {
    const key = "q" + i;
    const val = data[key];
    if (val === undefined || val === null || val === "") return;
    if (q.type === "multiple" && Array.isArray(val)) {
      const set = new Set(val.map(String));
      form
        .querySelectorAll(`input[name="${key}"]`)
        .forEach((el) => (el.checked = set.has(el.value)));
    } else if (q.type === "single") {
      const el = form.querySelector(`input[name="${key}"][value="${CSS.escape(String(val))}"]`);
      if (el) el.checked = true;
    } else {
      const el = form.querySelector(`[name="${key}"]`);
      if (el) el.value = String(val);
    }
  });
}

async function detail(id, back, rev) {
  const p = await api("posts/" + id);
  if (rev !== revision) return;
  if (student() && !p.read_at) {
    await api("posts/" + id + "/read", {}).catch(() => {});
    if (rev !== revision) return;
  }
  current = p;
  loadedResults = [];
  resultFilter = "all";

  const filesHtml = renderMediaAttachments(p.media);
  const closed = p.deadline && p.deadline <= Date.now() / 1000;
  const questions = p.questions
    .map((q, i) => questionHtml(q, i, p.answers))
    .join("");
  const canFill = student() && questions && !closed && !p.sent_at;
  const answerScope = `answer:${id}:${p.revision}`;
  const draft = canFill ? loadDraft(answerScope) : null;

  const fill =
    student() && questions
      ? `<form class="card stack form-card" id="answer" data-draft-scope="${answerScope}">
          <div class="flex" style="justify-content:space-between;">
            <div>
              <h2>${p.sent_at ? "已提交" : closed ? "已截止" : "填写" + label[p.kind]}</h2>
              <small class="muted">实名提交 · 发布者可查看回答${canFill ? " · 填写内容自动暂存" : ""}</small>
            </div>
          </div>
          ${draft ? `<div class="draft-banner" id="draft-banner"><span>已恢复上次未提交草稿（${formatDraftTime(draft.at)}）</span>${btn("discard-draft:" + answerScope, "清空草稿", "link")}</div>` : ""}
          ${canFill ? `<div id="answer-progress" class="answer-progress" aria-live="polite"></div>` : ""}
          <fieldset class="form-outer stack" ${closed || p.sent_at ? "disabled" : ""}>
            ${questions}
            ${
              canFill
                ? `<div class="submit-bar">
                     <small id="answer-summary" class="muted"></small>
                     <div class="flex">
                       ${btn("review-answer", "核对后提交", "outline-btn")}
                       <button type="submit" class="primary">确认提交</button>
                     </div>
                   </div>`
                : ""
            }
          </fieldset>
        </form>`
      : "";

  const readPct = p.total ? Math.round((p.reads / p.total) * 100) : 0;
  const subPct = p.total ? Math.round((p.submitted / p.total) * 100) : 0;

  const results = !student() && canViewSummary()
    ? `<section class="card stack">
        <div class="flex" style="justify-content:space-between;">
          <h2>收件与统计概况</h2>
          <span class="badge">${esc(p.audience)} · 共 ${p.total} 人</span>
        </div>
        <div class="rings-grid">
          ${ringChartSvg(readPct, "阅读完成率", `${p.reads} / ${p.total} 人已读`, "primary")}
          ${
            questions
              ? ringChartSvg(subPct, "提交完成率", `${p.submitted} / ${p.total} 人已交 · 待交 ${Math.max(0, p.total - p.submitted)} 人`, "success")
              : ""
          }
        </div>
        ${
          questions
            ? `<details><summary>展开查看题目</summary>${p.questions.map((q, i) => `<p class="block"><b>${i + 1}. ${esc(q.label)}</b> ${q.required ? '<span class="red">*</span>' : ""}</p><small class="muted">${esc(q.options.join(" / "))}</small>`).join("")}</details>`
            : ""
        }
        <div class="flex">
          ${btn("xlsx:posts/" + p.id + "/results.xlsx", `${icon("download")}导出完整 Excel`, "soft")}
        </div>
        <div id="summary-charts"></div>
        <div id="result-filter-bar"></div>
        <div id="results"></div>
        <div id="more">${btn("more", "查看收件明细", "soft")}</div>
      </section>`
    : "";

  const canEditPost = canPublish() && p.author === me.id;
  const canModifyPost = canEditPost || canModerate();
  const body = `
    <article class="card article-card">
      <div class="flex" style="justify-content:space-between;align-items:flex-start;">
        <div class="flex">
          <span class="badge ${p.kind}">${label[p.kind]}</span>
          ${p.review_status === "rejected" ? `<span class="state rejected">已驳回</span>` : ""}
          <span class="muted">${esc(p.publisher)} · ${date(p.created, true)}${p.updated ? ` · 已编辑 ${date(p.updated)}` : ""}</span>
          ${p.deadline ? `<span class="state ${closed ? "" : "unread"}">${closed ? "已截止 " : "截止 "}${date(p.deadline, true)}</span>` : ""}
        </div>
        ${
          canModifyPost
            ? `<div class="flex">${canEditPost ? btn("go:edit/" + p.id, "编辑内容", "soft") : ""}${btn("recall-post:" + p.id + "?revision=" + p.revision, "撤回", "danger-btn")}</div>`
            : ""
        }
      </div>
      <h1>${esc(p.title)}</h1>
      ${p.subtitle ? `<p class="subtitle">${esc(p.subtitle)}</p>` : ""}
      <div class="body">${esc(p.body)}</div>
      ${filesHtml}
    </article>
    ${fill}
    ${results}`;

  shell(p.kind === "form" || p.kind === "survey" ? "tools" : p.kind, body, {
    title: label[p.kind] + "详情",
    back,
  });

  if (canFill) {
    if (draft) applyAnswerDraft($("#answer"), draft.data);
    updateAnswerProgress();
  }

  let offset = 0;
  loadMore = async () => {
    const rows = await api("posts/" + id + "/results?offset=" + offset);
    if (rev !== revision) return;
    loadedResults = loadedResults.concat(rows);
    if ($("#summary-charts")) {
      $("#summary-charts").innerHTML = renderSummaryCharts(p, loadedResults);
    }
    renderFilteredResults(p);
    offset += rows.length;
    $("#more").innerHTML =
      rows.length > 0 && offset < p.total
        ? btn("more", `加载更多（已载 ${offset}/${p.total}）`, "soft")
        : "";
  };
}

/* ---------------- ⑥ 私人反馈 ---------------- */
async function writeMessage(rev) {
  const teachers = await api("teachers");
  if (rev !== revision) return;
  const draft = loadDraft("write");
  const body = `
  <form id="write" class="card stack" data-draft-scope="write">
    <h2>提交反馈</h2>
    ${draft ? `<div class="draft-banner" id="draft-banner"><span>已恢复上次反馈草稿（${formatDraftTime(draft.at)}）</span>${btn("discard-draft:write", "清空草稿", "link")}</div>` : ""}
    <div class="stack" style="gap:8px;">
      <span class="setting-label">反馈对象（勾选接收老师）</span>
      <div class="choice-grid">
        ${
          teachers.length
            ? teachers
                .map((t, idx) => {
                  const sub = [t.department, Array.isArray(t.titles) && t.titles.length ? t.titles.join(" / ") : "", t.grade + t.room].filter(Boolean).join(" · ");
                  return `<label class="choice-pill"><input type="radio" name="teacher" value="${t.id}" ${idx === 0 && !draft?.data?.teacher ? "checked" : ""} required><span class="choice-pill-meta"><span>${esc(t.name)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</span></label>`;
                })
                .join("")
            : `<p class="muted">暂无可接收反馈的老师</p>`
        }
      </div>
    </div>
    <label>标题<input name="title" required maxlength="120" placeholder="简短概括反馈内容"></label>
    <label>内容<textarea name="body" maxlength="5000" required placeholder="请详细描述你的建议或遇到的问题"></textarea></label>
    <p class="muted">仅你和所选老师可见。每人每小时最多提交一条反馈，输入内容自动暂存为草稿。</p>
    <div><button type="submit" class="primary">提交反馈</button></div>
  </form>`;
  shell("feedback", body, { title: "提交反馈", back: "feedback" });
  if (draft && $("#write")) {
    const f = $("#write");
    if (draft.data.teacher) {
      const targetRadio = f.querySelector(`input[name="teacher"][value="${CSS.escape(String(draft.data.teacher))}"]`);
      if (targetRadio) targetRadio.checked = true;
    }
    if (draft.data.title) f.elements.title.value = draft.data.title;
    if (draft.data.body) f.elements.body.value = draft.data.body;
  }
}

async function message(id, back, rev) {
  const m = await api("messages/" + id);
  if (rev !== revision) return;
  if (student() && m.reply_post) {
    await api("posts/" + m.reply_post + "/read", {}).catch(() => {});
    if (rev !== revision) return;
  }
  const canRecallMsg = Boolean(me && (m.student === me.id || student() || canModerate()));
  const canRecallReply = Boolean(me && m.reply && (m.teacher === me.id || canModerate()));
  const replyDraft = !student() && !m.reply ? loadDraft("reply:" + id) : null;
  const body = `
  <section class="card stack">
    <div class="flex" style="justify-content:space-between;">
      <div class="flex">
        <span class="badge feedback">反馈</span>
        <span class="muted">${student() ? "发送给 " : esc(m.grade + m.room) + " "}${esc(m.name)} · ${date(m.created, true)}</span>
      </div>
      ${canRecallMsg ? btn("recall-msg:" + m.id, "撤回反馈", "danger-btn") : ""}
    </div>
    <h2>${esc(m.title)}</h2>
    <p class="body">${esc(m.body)}</p>
  </section>
  ${
    m.reply
      ? `<section class="card stack">
           <div class="flex" style="justify-content:space-between;">
             <span class="badge feedback">老师回复</span>
             ${canRecallReply ? btn("recall-reply:" + m.id, "撤回回复", "soft") : ""}
           </div>
           <p class="body">${esc(m.reply)}</p>
         </section>`
      : student()
        ? `<div class="card">${empty("等待老师回复", "老师回复后将在通知和反馈中提醒你")}</div>`
        : `<form class="card stack" id="reply" data-id="${m.id}" data-draft-scope="reply:${id}">
             ${replyDraft ? `<div class="draft-banner" id="draft-banner"><span>已恢复上次回复草稿（${formatDraftTime(replyDraft.at)}）</span>${btn("discard-draft:reply:" + id, "清空草稿", "link")}</div>` : ""}
             <label>回复学生<textarea name="body" required maxlength="10000" placeholder="输入回复内容..."></textarea></label>
             <p class="muted">回复只会发送给这位学生，输入自动暂存为草稿。</p>
             <div><button type="submit" class="primary">发送回复</button></div>
           </form>`
  }`;
  shell("feedback", body, { title: "反馈详情", back });
  if (replyDraft && $("#reply") && replyDraft.data.body) {
    $("#reply").elements.body.value = replyDraft.data.body;
  }
}

/* ---------------- ⑦ 发布中心 & 文件上传接口 (/api/media) ---------------- */
const opts = (values) =>
  values.map((s) => `<option>${esc(s)}</option>`).join("");

function addQuestion() {
  $("#questions").insertAdjacentHTML(
    "beforeend",
    `<section class="question stack">
      <div class="flex">
        <select aria-label="题型" class="type" style="width:auto;min-width:110px;">
          ${Object.keys(types).map((k) => `<option value="${k}">${types[k]}</option>`).join("")}
        </select>
        <label class="check-row"><input type="checkbox" class="req" checked><span>必填</span></label>
        <div class="space"></div>
        ${btn("remove", "删除", "link")}
      </div>
      <input placeholder="输入题目内容" class="q" maxlength="300" required>
      <textarea class="options" placeholder="每行一个选项，至少两项" required></textarea>
    </section>`,
  );
}

function renderStagedFiles() {
  const box = $("#staged-files");
  if (!box) return;
  if (!stagedFiles.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = stagedFiles
      .map(
        (s, i) => `<div class="staged-item">
          ${
            s.dataUrl
              ? `<img class="staged-thumb" src="${s.dataUrl}" alt="">`
              : `<span class="file-ext">${fileExtLabel(s.file.name, guessMime(s.file))}</span>`
          }
          <div class="file-info">
            <b>${esc(s.file.name)}</b>
            <small>${formatSize(s.file.size)} · ${esc(guessMime(s.file))}</small>
          </div>
          ${btn("unstage:" + i, `${icon("trash")}移除`, "link")}
        </div>`,
      )
      .join("");
}

function deadlineFieldHtml(valueStr = "") {
  const nextMinute = toBeijingInputValue(Math.floor(Date.now() / 1000) + 60);
  const minStr = valueStr && valueStr < nextMinute ? valueStr : nextMinute;
  return `<div class="stack" style="gap:8px;">
    <label>截止时间（北京时间 UTC+8，选填）<input type="datetime-local" name="deadline" value="${esc(valueStr)}" min="${esc(minStr)}"></label>
    <div class="deadline-presets" role="group" aria-label="快捷截止时间">
      ${[
        ["24h", "+24小时"],
        ["tomorrow20", "明天 20:00"],
        ["3d", "3天后"],
        ["friday18", "本周五 18:00"],
        ["clear", "清空"],
      ]
        .map(([k, t]) => btn("deadline-preset:" + k, t, "chip-btn"))
        .join("")}
    </div>
  </div>`;
}

function renderExistingMedia() {
  const box = $("#existing-media");
  if (!box || !editingPost) return;
  const keep = (editingPost.media || []).filter((m) => !removedMediaIds.has(m.id));
  if (!keep.length) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = keep
    .map((m) => {
      const t = String(m.type || "").toLowerCase();
      const isImg = t.startsWith("image/");
      const thumb = isImg
        ? `<img class="staged-thumb" src="/api/media/${esc(m.id)}" alt="">`
        : `<span class="file-ext">${fileExtLabel("", t)}</span>`;
      return `<div class="staged-item">
        ${thumb}
        <div class="file-info">
          <b>${isImg ? "已上传图片" : t.startsWith("video/") ? "已上传视频" : "已上传附件"}</b>
          <small>${esc(t)}</small>
        </div>
        ${btn("rm-existing-media:" + m.id, `${icon("trash")}移除`, "link")}
      </div>`;
    })
    .join("");
}

function addFilesToStage(fileList) {
  const incoming = Array.from(fileList || []);
  const keptCount = editingPost
    ? (editingPost.media || []).filter((m) => !removedMediaIds.has(m.id)).length
    : 0;
  for (const file of incoming) {
    if (keptCount + stagedFiles.length >= 9) {
      toast("最多保留 9 个附件");
      break;
    }
    const dup = stagedFiles.some(
      (s) =>
        s.file.name === file.name &&
        s.file.size === file.size &&
        s.file.lastModified === file.lastModified,
    );
    if (dup) continue;
    const mime = guessMime(file);
    if (!["image/jpeg", "image/png", "image/webp", "video/mp4", "application/pdf", "text/plain", "text/csv"].includes(mime)) {
      toast(`不支持「${file.name}」的附件格式`);
      continue;
    }
    const limit = mime === "video/mp4" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > limit) {
      toast(
        `「${file.name}」超过 ${mime === "video/mp4" ? "50 MB" : "10 MB"} 限制`,
      );
      continue;
    }
    const entry = { file, dataUrl: "" };
    stagedFiles.push(entry);
    // CSP 仅允许 img-src 'self' data:，使用 FileReader 生成 data URL 预览
    if (mime.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        if (!stagedFiles.includes(entry)) return;
        entry.dataUrl = String(reader.result || "");
        renderStagedFiles();
      };
      reader.readAsDataURL(file);
    }
  }
  renderStagedFiles();
}

function capturePublishDraft(form) {
  if (!form) return null;
  const questions = $$(".question").map((el) => ({
    type: el.querySelector(".type").value,
    label: el.querySelector(".q").value,
    required: el.querySelector(".req").checked,
    options: el.querySelector(".options").value,
  }));
  return {
    title: form.elements.title?.value || "",
    subtitle: form.elements.subtitle?.value || "",
    body: form.elements.body?.value || "",
    deadline: form.elements.deadline?.value || "",
    publishAt: form.elements.publish_at?.value || "",
    mode: $("#mode")?.value || "all",
    grade: $("#grade")?.value || "",
    room: $("#room")?.value || "",
    questions,
  };
}

function applyPublishDraft(form, data) {
  if (!form || !data) return;
  if (data.title && form.elements.title) form.elements.title.value = data.title;
  if (data.subtitle && form.elements.subtitle) {
    form.elements.subtitle.value = data.subtitle;
  }
  if (data.body && form.elements.body) form.elements.body.value = data.body;
  if (data.deadline && form.elements.deadline) {
    form.elements.deadline.value = data.deadline;
  }
  if (data.publishAt && form.elements.publish_at) form.elements.publish_at.value = data.publishAt;
  if (Array.isArray(data.questions) && data.questions.length && $("#questions")) {
    $("#questions").innerHTML = "";
    data.questions.forEach((qd) => {
      addQuestion();
      const el = $$(".question").pop();
      if (!el) return;
      el.querySelector(".type").value = qd.type || "single";
      el.querySelector(".q").value = qd.label || "";
      el.querySelector(".req").checked = qd.required !== false;
      const optEl = el.querySelector(".options");
      optEl.value = qd.options || "";
      optEl.hidden = !["single", "multiple"].includes(el.querySelector(".type").value);
      optEl.required = !optEl.hidden;
    });
  }
}

async function composer(kind, rev, editPost = null) {
  editingPost = editPost;
  removedMediaIds = new Set();
  stagedFiles = [];
  const list = editPost ? [] : await api("groups");
  if (rev !== revision) return;
  if (!editPost) {
    groups = list;
    selected = new Set();
  }
  const actualKind = editPost ? editPost.kind : kind;
  const form = ["form", "survey"].includes(actualKind);
  const lockQuestions = Boolean(editPost && editPost.submitted > 0);
  const scope = editPost ? "" : "create:" + actualKind;
  const draft = scope ? loadDraft(scope) : null;
  const deadlineVal = editPost ? toBeijingInputValue(editPost.deadline) : "";

  const body = `
  <form id="publish" data-kind="${actualKind}" data-edit-id="${editPost ? editPost.id : ""}" data-draft-scope="${scope}" class="stack">
    ${draft ? `<div class="draft-banner" id="draft-banner"><span>已恢复上次编辑草稿（${formatDraftTime(draft.at)}，附件需重新选择）</span>${btn("discard-draft:" + scope, "清空草稿", "link")}</div>` : ""}
    ${lockQuestions ? `<div class="staged-warn">已有 <b>${editPost.submitted}</b> 名学生提交作答，题目已锁定以保护数据；仍可修改标题、副标题、正文、附件及截止时间。</div>` : ""}
    <div class="card stack">
      <h2>${editPost ? "修改内容" : "内容编辑"}</h2>
      <label>标题<input name="title" maxlength="120" required placeholder="请输入标题" value="${editPost ? esc(editPost.title) : ""}"></label>
      <label>副标题<input name="subtitle" maxlength="200" placeholder="选填，简短补充说明" value="${editPost ? esc(editPost.subtitle || "") : ""}"></label>
      <label>正文<textarea name="body" maxlength="100000" rows="6" placeholder="输入内容，支持长文${editPost ? "" : "（自动暂存草稿）"}">${editPost ? esc(editPost.body || "") : ""}</textarea></label>

      <div class="stack" style="gap:8px;">
        <span style="font-size:13px;font-weight:600;color:var(--text-secondary);">文件与媒体附件（最多 9 个）</span>
        ${editPost ? `<div id="existing-media" class="staged-files"></div>` : ""}
        <div class="dropzone" id="dropzone">
          <input name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,.pdf,.txt,.csv">
          <div class="dropzone-icon">${icon("upload")}</div>
          <b>${editPost ? "点击追加或拖拽新文件到此处" : "点击选择或拖拽文件到此处"}</b>
          <small>支持 JPG、PNG、WebP、PDF、TXT、CSV（≤10 MiB）以及 MP4 视频（≤50 MiB）。</small>
        </div>
        <div id="staged-files" class="staged-files"></div>
        <div id="upload-progress" hidden></div>
      </div>
    </div>

    ${
      form
        ? `<section class="card stack">
             <div class="flex" style="justify-content:space-between;">
               <h2>题目设置</h2>
               ${lockQuestions ? `<span class="state">已锁定（${editPost.submitted} 人已提交）</span>` : btn("add", `${icon("plus")}添加题目`, "soft")}
             </div>
             <div id="questions" class="stack"></div>
             ${deadlineFieldHtml(deadlineVal)}
           </section>`
        : ""
    }

    ${
      editPost
        ? `<section class="card stack">
             <div class="flex" style="justify-content:space-between;">
               <span class="muted">接收对象保持不变：<b>${esc(editPost.audience)}</b> · 共 ${editPost.total} 人</span>
               <div class="flex">
                 ${btn("back:detail/" + editPost.id + "/home", "取消", "soft")}
                 <button type="submit" class="primary">保存修改</button>
               </div>
             </div>
           </section>`
        : `<section class="card stack">
             <span class="setting-label">发布对象（点选接收范围）</span>
             <div class="choice-grid" role="radiogroup" aria-label="发布对象">
               <label class="choice-pill"><input type="radio" name="aud_mode" value="all" ${publishScope() === "all" || me.grade ? "checked" : "disabled"}><span>${publishScope() === "all" ? "全体学生" : me.grade ? "管理范围内全体" : "全体学生（无权限）"}</span></label>
               <label class="choice-pill"><input type="radio" name="aud_mode" value="grade" ${publishScope() === "class" ? "disabled" : publishScope() === "grade" && !me.grade ? "checked" : ""}><span>按年级</span></label>
               <label class="choice-pill"><input type="radio" name="aud_mode" value="class" ${publishScope() === "class" && !me.grade ? "checked" : ""}><span>按班级</span></label>
               <label class="choice-pill"><input type="radio" name="aud_mode" value="students" ${!canNotifyIndividual() ? "disabled" : ""}><span>单个 / 指定学生</span></label>
             </div>
             <input type="hidden" id="mode" value="${publishScope() === "all" || me.grade ? "all" : publishScope()}">
             <div id="range" class="stack"></div>
             <label>定时发布时间（北京时间，选填）<input type="datetime-local" name="publish_at"></label>
             <div class="flex" style="justify-content:space-between;">
               <p id="count" class="red"></p>
               <button type="submit" class="primary">确认发布</button>
             </div>
           </section>`
    }
  </form>`;

  shell(form ? "tools" : actualKind, body, {
    title: editPost
      ? "编辑" + label[actualKind]
      : actualKind === "form"
        ? "发布填报/问卷"
        : "发布" + label[actualKind],
    back: editPost ? "detail/" + editPost.id + "/home" : "home",
  });
  if (form) {
    if (editPost && editPost.questions && editPost.questions.length) {
      editPost.questions.forEach((qd) => {
        addQuestion();
        const el = $$(".question").pop();
        if (!el) return;
        el.querySelector(".type").value = qd.type || "single";
        el.querySelector(".q").value = qd.label || "";
        el.querySelector(".req").checked = qd.required !== false;
        const optEl = el.querySelector(".options");
        optEl.value = (qd.options || []).join("\n");
        optEl.hidden = !["single", "multiple"].includes(qd.type);
        optEl.required = !optEl.hidden;
        if (lockQuestions) {
          el.querySelectorAll("input, select, textarea, button").forEach((c) => {
            c.disabled = true;
          });
        }
      });
    } else {
      addQuestion();
    }
  }
  if (editPost) {
    renderExistingMedia();
  } else {
    if (draft && $("#publish")) applyPublishDraft($("#publish"), draft.data);
    if (draft?.data?.mode && $("#mode")) {
      const targetRadio = $(`#publish input[name="aud_mode"][value="${CSS.escape(draft.data.mode)}"]`);
      if (targetRadio && !targetRadio.disabled) {
        targetRadio.checked = true;
        $("#mode").value = draft.data.mode;
      }
    }
  }
  bindDropzone();
  if (!editPost) {
    await changeRange();
    if (draft?.data?.grade && $("#grade")) {
      $("#grade").value = draft.data.grade;
      rooms();
      if (draft?.data?.room && $("#room")) $("#room").value = draft.data.room;
      await previewCount();
    }
  }
}

async function editPostView(id, rev) {
  const p = await api("posts/" + id);
  if (rev !== revision) return;
  if (p.author !== me.id) return go("detail/" + id + "/home");
  return composer(p.kind, rev, p);
}

function bindDropzone() {
  const dz = $("#dropzone");
  if (!dz) return;
  ["dragenter", "dragover"].forEach((ev) => {
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((ev) => {
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
    });
  });
  dz.addEventListener("drop", (e) => {
    if (e.dataTransfer && e.dataTransfer.files) {
      addFilesToStage(e.dataTransfer.files);
    }
  });
}

function audience() {
  const mode = $("#mode").value,
    a = { mode };
  if (mode === "students") a.ids = [...selected];
  if ($("#grade")) a.grade = $("#grade").value;
  if ($("#room")) a.room = $("#room").value;
  return a;
}

async function previewCount() {
  const rev = ++audRev;
  $("#count").textContent = "正在核对范围…";
  try {
    const { total } = await api("audience", audience());
    if (rev === audRev && $("#count")) {
      $("#count").textContent = "预计发送给 " + total + " 名学生";
    }
  } catch (e) {
    if (rev === audRev && $("#count")) $("#count").textContent = e.message;
  }
}

async function findStudents(offset = 0) {
  const rev = ++searchRev;
  const rows = await api(
    "students?q=" + encodeURIComponent($("#search").value) + "&offset=" + offset,
  );
  if (rev !== searchRev || !$("#choices")) return;
  const html = rows
    .map(
      (r) =>
        `<label><input type="checkbox" class="recipient" value="${r.id}" ${selected.has(r.id) ? "checked" : ""}><span>${esc(r.name + " · " + r.grade + r.room + " · " + r.username)}</span></label>`,
    )
    .join("");
  if (!offset) $("#choices").innerHTML = "";
  $("#choices").insertAdjacentHTML(
    "beforeend",
    html || (!offset ? empty("没有匹配的学生") : ""),
  );
  $("#next").innerHTML =
    rows.length === 50 ? btn("next:" + (offset + 50), "更多学生", "link") : "";
}

async function changeRange() {
  const mode = $("#mode").value;
  $("#range").innerHTML = "";
  if (mode === "students") {
    $("#range").innerHTML =
      '<input id="search" placeholder="搜索姓名或账号"><div class="choose" id="choices"></div><div id="next"></div>';
    await findStudents();
  } else if (mode !== "all") {
    $("#range").innerHTML =
      `<select aria-label="年级" id="grade">${opts([...new Set(groups.map((g) => g.grade))])}</select>` +
      (mode === "class" ? '<select aria-label="班级" id="room"></select>' : "");
    rooms();
  }
  await previewCount();
}

function rooms() {
  if ($("#room")) {
    $("#room").innerHTML = opts(
      groups.filter((g) => g.grade === $("#grade").value).map((g) => g.room),
    );
  }
}

async function publish(form, data) {
  const kind = form.dataset.kind;
  const editId = form.dataset.editId ? Number(form.dataset.editId) : null;
  const original = editingPost;
  const isEdit = Boolean(editId && original && original.id === editId);
  if (editId && !isEdit) throw Error("编辑内容已切换，请重新打开");
  const lockQuestions = Boolean(isEdit && editingPost.submitted > 0);
  const isForm = ["form", "survey"].includes(kind);
  const title = String(data.title || "").trim();
  const body = String(data.body || "");
  if (!title) throw Error("请填写标题");

  const files = stagedFiles.map((s) => s.file);
  const keptMediaCount = isEdit
    ? (editingPost.media || []).filter((m) => !removedMediaIds.has(m.id)).length
    : 0;
  if (keptMediaCount + files.length > 9) throw Error("最多保留 9 个附件");

  const questions = lockQuestions
    ? editingPost.questions
    : $$(".question").map((el, idx) => {
        const type = el.querySelector(".type").value;
        const labelText = el.querySelector(".q").value.trim();
        if (!labelText) throw Error(`请填写第 ${idx + 1} 题的题目内容`);
        const isChoice = ["single", "multiple"].includes(type);
        const options = isChoice
          ? el
              .querySelector(".options")
              .value.split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        if (isChoice) {
          if (options.length < 2) throw Error(`第 ${idx + 1} 题至少需要两个选项`);
          if (new Set(options).size !== options.length) {
            throw Error(`第 ${idx + 1} 题存在重复选项`);
          }
          if (options.some((o) => o.length > 150)) {
            throw Error(`第 ${idx + 1} 题选项长度不能超过 150 字`);
          }
        }
        return {
          label: labelText,
          type,
          required: el.querySelector(".req").checked,
          options,
        };
      });

  if (isForm && !questions.length) {
    throw Error("问卷和填报至少需要添加 1 道题目");
  }
  if (!body.trim() && !keptMediaCount && !files.length && !questions.length) {
    throw Error("请填写正文或添加附件");
  }

  // The minute-resolution input must not discard seconds on an unchanged deadline.
  const keepDeadline = isEdit && isForm && data.deadline === toBeijingInputValue(original.deadline);
  const deadline = keepDeadline ? original.deadline : isForm ? parseBeijingDeadline(data.deadline) : null;
  if (
    deadline !== null &&
    (!isEdit || deadline !== editingPost.deadline) &&
    deadline <= Math.floor(Date.now() / 1000)
  ) {
    throw Error("截止时间需晚于当前北京时间");
  }

  const publishAt = isEdit ? null : parseBeijingDeadline(data.publish_at, "发布时间");
  if (publishAt !== null && publishAt <= Math.floor(Date.now() / 1000)) {
    throw Error("发布时间需晚于当前北京时间");
  }
  if (publishAt !== null && deadline !== null && deadline <= publishAt) {
    throw Error("截止时间需晚于定时发布时间");
  }
  let a = null;
  if (!isEdit) {
    a = audience();
    const { total } = await api("audience", a);
    if (!confirm(publishAt
      ? `确认于 ${date(publishAt, true)} 定时发布？预计发送给 ${total} 名学生。`
      : "确认向 " + total + " 名学生发布？")) return;
  }
  const media = [];
  const prog = $("#upload-progress");
  try {
    for (const file of files) {
      const idx = media.length + 1;
      if (prog) {
        prog.hidden = false;
        prog.innerHTML = `<div class="progress-row"><div class="progress-meta"><span>正在上传 ${idx}/${files.length} · ${esc(file.name)}</span><b class="tabular" id="up-pct">0%</b></div><div class="progress-track"><div class="progress-fill" id="up-bar" style="width:0%"></div></div></div>`;
      }
      try {
        const res = await api("media", file, "POST", {
          onProgress: (pct) => {
            if ($("#up-pct")) $("#up-pct").textContent = pct + "%";
            if ($("#up-bar")) $("#up-bar").style.width = pct + "%";
          },
        });
        media.push(res.id);
      } catch (err) {
        if (err.status === 415) {
          throw Error(
            `不支持「${file.name}」的格式，请核对附件类型`,
          );
        }
        throw err;
      }
    }
    if (isEdit) {
      const payload = {
        title,
        subtitle: String(data.subtitle || "").trim(),
        body,
        revision: original.revision,
        add_media: media,
        remove_media: [...removedMediaIds],
      };
      if (!lockQuestions && isForm) payload.questions = questions;
      if (isForm) payload.deadline = deadline;
      await api("posts/" + editId, payload, "PATCH");
      if (prog) prog.hidden = true;
      stagedFiles = [];
      editingPost = null;
      removedMediaIds = new Set();
      toast("已保存修改");
      goBack("detail/" + editId + "/home");
      return;
    }
    const result = await api(publishAt ? "scheduled-posts" : "posts", {
      ...(publishAt ? { publish_at: publishAt } : {}),
      kind,
      title,
      subtitle: String(data.subtitle || "").trim(),
      body,
      questions,
      media,
      audience: a,
      deadline,
    });
    if (prog) prog.hidden = true;
    stagedFiles = [];
    clearDraft("create:" + kind);
    toast(publishAt ? "已安排定时发布" : "已发布给 " + result.total + " 人");
    go(publishAt ? "scheduled" : "home");
  } catch (e) {
    if (prog) prog.hidden = true;
    await Promise.allSettled(
      media.map((id) => api("media/" + id, null, "DELETE")),
    );
    throw e;
  }
}

/* ---------------- ⑧ 账号管理 ---------------- */
const header = "账号,姓名,角色,年级,班级,可管理学生账号";
function download(name, text) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportResultsCsv() {
  if (!current || !loadedResults.length) return toast("请先加载收件明细");
  const cols = [
    "账号",
    "姓名",
    "年级",
    "班级",
    "状态",
    "提交时间",
    ...current.questions.map((q, i) => `${i + 1}.${q.label}`),
  ];
  const lines = [cols.map(csvSafe).join(",")];
  loadedResults.forEach((r) => {
    lines.push(
      [
        r.username,
        r.name,
        r.grade,
        r.room,
        r.sent_at ? "已提交" : r.read_at ? "已读" : "未读",
        r.sent_at ? date(r.sent_at, true) : "",
        ...current.questions.map((q, i) => {
          const a = r.answers ? r.answers[i] : "";
          return Array.isArray(a) ? a.join(" / ") : a || "";
        }),
      ]
        .map(csvSafe)
        .join(","),
    );
  });
  download(`${safeFileName(current.title)}_明细汇总.csv`, lines.join("\r\n"));
  if (loadedResults.length < (current.total || 0)) {
    toast(`已导出已加载的 ${loadedResults.length}/${current.total} 人（如需全部请先加载更多）`);
  } else {
    toast(`已导出汇总 CSV（共 ${loadedResults.length} 人）`);
  }
}

let importPreview = null;

function importText(file) {
  if (importPreview?.file === file) return importPreview.text;
  const text = readImportFile(file);
  importPreview = { file, text };
  text.catch(() => {
    if (importPreview?.text === text) importPreview = null;
  });
  return text;
}

async function readImportFile(file) {
  if (!file?.size) throw Error("请选择非空的 CSV 或 XLSX 文件");
  if (/\.xlsx$/i.test(file.name)) {
    if (file.size > 1048576) throw Error("XLSX 超过 1 MiB，请分批导入");
    const response = await fetch("/api/accounts/xlsx/preview", {
      method: "POST",
      headers: { "X-HLY": "1", "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      body: file,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.detail || "无法读取 Excel 名单");
    return data.csv;
  }
  if (!/\.csv$/i.test(file.name)) throw Error("请选择 CSV 或 XLSX 文件");
  if (file.size > 100000) throw Error("CSV 超过 100 KB，请分批导入");
  return file.text();
}

async function downloadXlsx(path) {
  const response = await fetch("/api/" + path);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.detail || "Excel 导出失败");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || "红柳云.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function parseCsvLine(line) {
  const out = [];
  let cur = "",
    inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function previewCsvImport(text) {
  const box = $("#csv-preview");
  csvPreviewRows = [];
  csvPreviewErrors = 0;
  if (!box) return;
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rawLines = clean.split(/\r?\n/);
  const head = parseCsvLine(rawLines[0] || "").map((s) => s.trim());
  const expected = [...header.split(","), "职务", "头像"];
  const headerOk = head.length >= 6 && head.length <= 8 &&
    head.every((v, i) => v === expected[i]);
  if (!headerOk) {
    csvPreviewErrors = 1;
    box.innerHTML = `<div class="staged-warn">表头不匹配，请下载账号导入模板</div>`;
    return;
  }
  const seen = new Set();
  const rows = [];
  for (let i = 1; i < rawLines.length; i++) {
    if (!rawLines[i].trim()) continue;
    const cols = parseCsvLine(rawLines[i]);
    const errs = [];
    if (cols.length !== head.length) errs.push("列数与表头不符");
    const [username = "", name = "", rawRole = "", grade = "", room = "", grant = ""] =
      cols.map((s) => s.trim());
    const roleText = rawRole === "新疆籍学生" ? "学生" : rawRole;
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,39}$/.test(username)) {
      errs.push("账号需为 3–40 位字母/数字/._-");
    } else if (seen.has(username.toLowerCase())) {
      errs.push("账号重复");
    } else {
      seen.add(username.toLowerCase());
    }
    if (!name || name.length > 40) errs.push("姓名无效");
    if (!["学生", "教师"].includes(roleText)) errs.push("角色需为学生/教师");
    if (!["是", "否", ""].includes(grant)) errs.push("授权列需为是/否");
    if (room && !grade) errs.push("填班级需填年级");
    if (roleText === "学生" && (!grade || !room || grant === "是")) {
      errs.push("学生需填年级班级且不可授权");
    }
    if (me.role !== "admin") {
      if (
        roleText !== "学生" ||
        (me.grade && grade !== me.grade) ||
        (me.room && room !== me.room)
      ) {
        errs.push("仅可导入范围内学生");
      }
    }
    rows.push({
      line: i + 1,
      username,
      name,
      roleText,
      grade,
      room,
      grant: grant || "否",
      errs,
    });
  }
  if (!rows.length) {
    csvPreviewErrors = 1;
    box.innerHTML = `<div class="staged-warn">文件中没有检测到账号数据行</div>`;
    return;
  }
  if (rows.length > 100) {
    csvPreviewErrors++;
  }
  csvPreviewRows = rows;
  csvPreviewErrors += rows.filter((r) => r.errs.length).length;
  const okCnt = rows.length - rows.filter((r) => r.errs.length).length;
  box.innerHTML = `<div class="csv-preview-wrap stack" style="gap:8px;">
    <div class="flex" style="justify-content:space-between;">
      <small><b>预检结果：</b>${rows.length} 行 · <span class="ok-txt">${okCnt} 行合法</span>${csvPreviewErrors ? ` · <span class="red">${rows.length - okCnt} 行有误${rows.length > 100 ? "（超过 100 人上限）" : ""}</span>` : ""}</small>
    </div>
    <div tabindex="0" role="region" aria-label="CSV 导入预览表" class="table-wrapper">
      <table class="csv-table">
        <thead>
          <tr><th>行</th><th>账号</th><th>姓名</th><th>角色</th><th>年级班级</th><th>预检</th></tr>
        </thead>
        <tbody>
          ${rows
            .slice(0, 100)
            .map(
              (r) => `<tr class="${r.errs.length ? "is-err" : ""}">
                <th>${r.line}</th>
                <td>${esc(r.username || "—")}</td>
                <td>${esc(r.name || "—")}</td>
                <td>${esc(r.roleText || "—")}</td>
                <td>${esc(r.grade + r.room || "全校")}</td>
                <td>${r.errs.length ? `<span class="red">${esc(r.errs.join("；"))}</span>` : `<span class="ok-txt">通过</span>`}</td>
              </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  </div>`;
}

function renderAccountTitles(dept, selectedTitles = []) {
  const box = $("#acc-titles-box");
  if (!box) return;
  const info = DEPARTMENTS.find((d) => d.id === dept) || DEPARTMENTS[0];
  if (!info.titles.length) {
    box.innerHTML = `<small class="muted">选择“新疆籍学生联合会”或“民族教育管理办公室”后可多选对应职务。</small>`;
    return;
  }
  // Preserve legacy labels when an administrator edits unrelated fields.
  const set = new Set(selectedTitles.map((t) =>
    dept === "民族教育管理办公室" && ["主任", "副主任"].includes(t) ? dept + t : t,
  ));
  const choices = [...new Set([...info.titles, ...set])];
  box.innerHTML = `<div class="stack" style="gap:6px;">
    <span class="setting-label">职务（可多选${dept === "新疆籍学生联合会" ? " · 结合上方年级与班级展示" : ""}）</span>
    <div class="choice-grid">
      ${choices
        .map(
          (t) => `<label class="choice-pill"><input type="checkbox" class="acc-title-chk" value="${esc(t)}" ${set.has(t) ? "checked" : ""}><span>${esc(t.replace(/^民族教育管理办公室/, ""))}</span></label>`,
        )
        .join("")}
    </div>
  </div>`;
}

function defaultTeacherScope(form) {
  if (form.elements.room.value.trim()) return "class";
  return form.elements.grade.value.trim() ? "grade" : "all";
}

function defaultAccountPermsForRole(roleVal, form) {
  const isTeacher = roleVal === "teacher";
  return {
    publish: isTeacher,
    publish_scope: isTeacher ? defaultTeacherScope(form) : "class",
    notify_individual: isTeacher,
    reply_feedback: isTeacher,
    manage_accounts: false,
    view_summary: isTeacher,
    moderate: false,
  };
}

function applyAccountFormValues(user = null) {
  const form = $("#acc-form");
  if (!form) return;
  editingAccountId = user ? user.id : null;
  if ($("#acc-form-title")) {
    $("#acc-form-title").textContent = user ? `编辑账号：${user.username}` : "新增 / 编辑单个账号";
  }
  if ($("#acc-cancel-edit")) $("#acc-cancel-edit").hidden = !user;
  form.elements.username.value = user ? user.username : "";
  form.elements.username.readOnly = Boolean(user);
  form.elements.name.value = user ? user.name : "";
  form.elements.password.value = "";
  form.elements.password.placeholder = user ? "留空则保持原密码不变" : "留空则自动生成临时密码";
  const rVal = user ? (user.role === "admin" ? "teacher" : user.role) : "student";
  form.elements.role.value = rVal;
  form.elements.grade.value = user ? user.grade || "" : "";
  form.elements.room.value = user ? user.room || "" : "";
  const deptVal = user ? user.department || "" : "";
  form.elements.department.value = deptVal;
  renderAccountTitles(deptVal, user ? user.titles || [] : []);

  delete form.dataset.manualScope;
  const p = (user && user.perms) || defaultAccountPermsForRole(rVal, form);
  if (form.elements.p_publish) form.elements.p_publish.checked = Boolean(p.publish);
  const scopeVal = p.publish_scope || "class";
  const sr = form.querySelector(`input[name="p_scope"][value="${scopeVal}"]`);
  if (sr) sr.checked = true;
  if (form.elements.p_notify_ind) form.elements.p_notify_ind.checked = Boolean(p.notify_individual);
  if (form.elements.p_reply) form.elements.p_reply.checked = Boolean(p.reply_feedback);
  if (form.elements.p_manage) form.elements.p_manage.checked = Boolean(p.manage_accounts);
  if (form.elements.p_summary) form.elements.p_summary.checked = Boolean(p.view_summary);
  if (form.elements.p_moderate) form.elements.p_moderate.checked = Boolean(p.moderate);
}

function renderFilteredAccounts() {
  const box = $("#accounts");
  if (!box) return;
  const filtered = loadedAccountsCache.filter((u) => {
    if (accountStatusFilter === "active" && (!u.active || u.must_change)) {
      return false;
    }
    if (accountStatusFilter === "pending" && (!u.active || !u.must_change)) {
      return false;
    }
    if (accountStatusFilter === "disabled" && u.active) return false;
    if (accountRoleFilter !== "all" && u.role !== accountRoleFilter) {
      return false;
    }
    return true;
  });
  const countEl = $("#acc-filter-hint");
  if (countEl) {
    countEl.textContent =
      accountStatusFilter === "all" && accountRoleFilter === "all"
        ? `本页 ${loadedAccountsCache.length} 人`
        : `本页筛选 ${filtered.length} / ${loadedAccountsCache.length} 人`;
  }
  box.innerHTML =
    filtered
      .map((u) => {
        const deptStr = u.department
          ? `${u.department}${u.titles?.length ? `（${u.titles.join(" / ")}）` : ""}`
          : "";
        return `<div class="item acc-item-row">
          ${u.role === "admin" ? "" : `<input class="acc" value="${u.id}" type="checkbox" ${accountIds.has(u.id) ? "checked" : ""}>`}
          <div class="info">
            <b>${esc(u.name)} · ${esc(u.username)}</b>
            <div class="meta">${role[u.role]}<span>·</span>${esc(u.grade + u.room) || "全校"}${deptStr ? `<span>·</span>${esc(deptStr)}` : ""}${u.perms?.moderate ? "<span>·</span>信息审核" : ""}${u.manager && u.role === "teacher" ? "<span>·</span>账号管理" : ""}</div>
          </div>
          <span class="state ${u.active ? (u.must_change ? "unread" : "done") : ""}">${u.active ? (u.must_change ? "待改密" : "正常") : "已停用"}</span>
          ${u.role === "admin" ? "" : btn("edit-acc:" + u.id, "编辑", "soft acc-edit-btn")}
        </div>`;
      })
      .join("") || empty("暂无匹配账号", "调整筛选条件或清空搜索关键词");
  updateSelected();
}

async function accountView(rev) {
  accountIds = new Set();
  accountStatusFilter = "all";
  accountRoleFilter = "all";
  editingAccountId = null;
  csvPreviewRows = null;
  csvPreviewErrors = 0;
  const isAdm = me.role === "admin";
  const body = `
  <div class="admin-grid">
    <section class="card stack">
      <div class="tabs">
        ${btn("acc-tab:create", "单个创建 / 编辑", accTab === "create" ? "active" : "")}
        ${btn("acc-tab:import", "CSV / Excel 批量导入", accTab === "import" ? "active" : "")}
      </div>

      <form id="acc-form" class="stack" ${accTab === "create" ? "" : "hidden"}>
        <div class="flex" style="justify-content:space-between;">
          <h2 id="acc-form-title">新增 / 编辑单个账号</h2>
          <button type="button" id="acc-cancel-edit" class="link" data-action="cancel-acc-edit" hidden>取消编辑</button>
        </div>
        <div class="acc-form-grid">
          <label>姓名<input name="name" required maxlength="40" placeholder="真实姓名"></label>
          <label>账号<input name="username" required maxlength="40" placeholder="如 4231401"></label>
          <label>密码<input name="password" maxlength="128" placeholder="留空则自动生成临时密码"></label>
          <label>账号性质
            <select name="role" ${isAdm ? "" : "disabled"}>
              <option value="student">学生</option>
              ${isAdm ? '<option value="teacher">教师</option>' : ""}
            </select>
          </label>
          <label>年级<input name="grade" maxlength="40" placeholder="如 高一"></label>
          <label>班级<input name="room" maxlength="40" placeholder="如 1班"></label>
        </div>
        <label>所属部门
          <select name="department">
            ${DEPARTMENTS.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}
          </select>
        </label>
        <div id="acc-titles-box"><small class="muted">选择“新疆籍学生联合会”或“民族教育管理办公室”后可多选对应职务。</small></div>
        <div class="stack" style="gap:8px;padding-top:6px;border-top:1px solid var(--border-color);">
          <span class="setting-label">账号权限配置（7 项细分权限）</span>
          <div class="perm-list">
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_publish"><span>1. 发布资讯 / 通知 / 填报</span></label>
            </div>
            <div class="perm-row">
              <span style="font-weight:600;">2. 发布范围</span>
              <div class="perm-scope-radios">
                <label><input type="radio" name="p_scope" value="all"><span>全部</span></label>
                <label><input type="radio" name="p_scope" value="grade"><span>仅年级</span></label>
                <label><input type="radio" name="p_scope" value="class" checked><span>仅班级</span></label>
              </div>
            </div>
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_notify_ind"><span>3. 是否可向个人发布通知</span></label>
            </div>
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_reply"><span>4. 是否可回复他人反馈</span></label>
            </div>
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_manage" ${isAdm ? "" : "disabled"}><span>5. 是否可管理账号</span></label>
            </div>
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_summary"><span>6. 是否可查看填报总结信息</span></label>
            </div>
            <div class="perm-row">
              <label class="perm-check"><input type="checkbox" name="p_moderate" ${isAdm ? "" : "disabled"}><span>7. 是否可对全部信息进行管理审核</span></label>
            </div>
          </div>
        </div>
        <div class="flex">
          <button type="submit" class="primary">保存账号</button>
        </div>
      </form>

      <div id="acc-import-pane" class="stack" ${accTab === "import" ? "" : "hidden"}>
        <h2>批量导入账号</h2>
        <p class="muted">支持 UTF-8 CSV 和 Excel（.xlsx），每批最多 100 人。${isAdm ? "教师年级留空表示全校权限。" : "仅可导入范围内学生。"}</p>
        <div class="flex">
          ${btn("template", `${icon("download")}下载 CSV 模板`, "soft")}
          ${btn("xlsx:accounts/xlsx/template", `${icon("download")}下载 Excel 模板`, "soft")}
        </div>
        <form id="import" class="stack">
          <label>选择名单文件<input name="file" type="file" accept=".csv,.xlsx,text/csv,text/plain" required></label>
          <div id="csv-preview"></div>
          <button type="submit" class="primary">导入账号</button>
        </form>
      </div>
    </section>

    <section class="card stack">
      <div class="flex" style="justify-content:space-between;">
        <h2>账号名录</h2>
        ${btn("xlsx:accounts/xlsx/export", `${icon("download")}导出管理范围内的 Excel 名录`, "soft")}
        <small id="selected" class="muted">已选 0 人</small>
      </div>
      <input id="find" placeholder="搜索姓名或账号">
      <div class="filter-bar" id="acc-filters">
        <div class="filter-chips" role="tablist" aria-label="按状态筛选">
          ${[
            ["all", "全部"],
            ["active", "正常"],
            ["pending", "待改密"],
            ["disabled", "已停用"],
          ]
            .map(([k, t]) =>
              btn("acc-status:" + k, t, "chip-btn" + (k === "all" ? " active" : "")),
            )
            .join("")}
        </div>
        ${
          me.role === "admin"
            ? `<div class="filter-chips" aria-label="按角色筛选">
                 ${[
                   ["all", "全部角色"],
                   ["student", "学生"],
                   ["teacher", "教师"],
                 ]
                   .map(([k, t]) =>
                     btn("acc-role:" + k, t, "chip-btn is-sub" + (k === "all" ? " active" : "")),
                   )
                   .join("")}
               </div>`
            : ""
        }
      </div>
      <div class="flex">
        <label class="check-row"><input id="all" type="checkbox"><span>本页全选</span></label>
        <small id="acc-filter-hint" class="muted"></small>
        <div class="space"></div>
        ${btn("clear", "清空选择", "link")}
      </div>
      <div class="flex">
        ${btn("batch:enable", "批量启用", "soft")}
        ${btn("batch:disable", "批量停用", "soft")}
        ${btn("batch:duties", "批量设置职位", "soft")}
        ${btn("batch:reset", "重置密码", "danger-btn")}
      </div>
      <div class="accounts-list" id="accounts"></div>
      <div class="flex" id="pages"></div>
    </section>
  </div>`;
  const initialAcc = await api("accounts?q=&offset=0");
  if (rev !== undefined && rev !== revision) return;
  shell("accounts", body, { title: "账号管理", back: "home" });
  accOffset = 0;
  loadedAccountsCache = initialAcc.items;
  loadedAccountsTotal = initialAcc.total;
  renderFilteredAccounts();
  $("#pages").innerHTML =
    `<small class="muted">共 ${initialAcc.total} 人</small><div class="space"></div>` +
    (50 < initialAcc.total ? btn("page:50", "下一页", "link") : "");
}

/* ---------------- ⑨ 信息管理（全站内容审核与删除） ---------------- */
function renderModerationList(data, offset) {
  const list = $("#mod-list");
  if (list) {
    list.innerHTML =
      data.items
        .map((item) => {
          const isPost = item.item_type === "post";
          const stCls =
            item.review_status === "rejected"
              ? "rejected"
              : item.review_status === "approved"
                ? "done"
                : "unread";
          const stText =
            item.review_status === "rejected"
              ? "已驳回"
              : item.review_status === "approved"
                ? "已通过"
                : "待审核";
          const openRoute = isPost
            ? `detail/${item.id}/moderation`
            : `message/${item.id}/moderation`;
          return `<div class="mod-row">
            <div class="mod-info">
              <div class="flex">
                <span class="badge ${esc(item.kind)}">${label[item.kind] || esc(item.kind)}</span>
                <span class="state ${stCls}">${stText}</span>
                <small class="muted">${esc(item.author_name)} (${esc(item.author_username)}) · ${date(item.created)} · ${esc(item.audience || "")}</small>
              </div>
              <b>${esc(item.title)}</b>
              ${item.snippet ? `<p class="mod-snippet">${esc(item.snippet)}</p>` : ""}
            </div>
            <div class="mod-actions">
              ${btn("go:" + openRoute, "查看", "soft")}
              ${
                isPost
                  ? item.review_status === "rejected"
                    ? btn("mod-review:" + item.id + ":approved", "通过", "soft")
                    : btn("mod-review:" + item.id + ":rejected", "驳回", "soft")
                  : ""
              }
              ${btn(isPost ? "mod-del-post:" + item.id + "?revision=" + item.revision : "mod-del-msg:" + item.id, "删除", "danger-btn")}
            </div>
          </div>`;
        })
        .join("") || empty("暂无符合条件的内容", "尝试切换类型或清空搜索词");
  }
  const pager = $("#mod-pages");
  if (pager) {
    pager.innerHTML =
      (offset ? btn("mod-page:" + Math.max(0, offset - 50), "上一页", "soft") : "") +
      `<small class="muted">共 ${data.total} 条内容</small><div class="space"></div>` +
      (offset + 50 < data.total ? btn("mod-page:" + (offset + 50), "下一页", "soft") : "");
  }
}

async function loadModerationItems(offset = 0) {
  const q = ($("#mod-search") && $("#mod-search").value) || "";
  const data = await api(
    `moderation/items?kind=${encodeURIComponent(modKind)}&status=${encodeURIComponent(modStatus)}&q=${encodeURIComponent(q)}&offset=${offset}`,
  );
  modOffset = offset;
  renderModerationList(data, offset);
}

async function moderationView(rev) {
  const data = await api(
    `moderation/items?kind=${encodeURIComponent(modKind)}&status=${encodeURIComponent(modStatus)}&q=&offset=0`,
  );
  if (rev !== undefined && rev !== revision) return;
  const body = `
  <div class="hero-row">
    <div>
      <h1>信息管理</h1>
      <p>全站内容审核与统筹删除（含其他人发布的通知、资讯、填报与反馈）</p>
    </div>
  </div>
  <section class="card stack">
    <input id="mod-search" placeholder="搜索标题、发布人姓名或账号">
    <div class="filter-bar">
      <div class="filter-chips" role="tablist" aria-label="内容分类">
        ${[
          ["all", "全部"],
          ["notice", "通知"],
          ["news", "资讯"],
          ["tools", "填报/问卷"],
          ["feedback", "反馈"],
        ]
          .map(([k, t]) => btn("mod-kind:" + k, t, "chip-btn" + (modKind === k ? " active" : "")))
          .join("")}
      </div>
      <div class="filter-chips" role="tablist" aria-label="审核状态">
        ${[
          ["all", "全部状态"],
          ["approved", "已通过"],
          ["rejected", "已驳回"],
        ]
          .map(([k, t]) => btn("mod-status:" + k, t, "chip-btn is-sub" + (modStatus === k ? " active" : "")))
          .join("")}
      </div>
    </div>
    <div class="card card-flush" id="mod-list"></div>
    <div class="flex" id="mod-pages"></div>
  </section>`;
  shell("moderation", body, { title: "信息管理", back: "home" });
  modOffset = 0;
  renderModerationList(data, 0);
}

function updateSelected() {
  if ($("#selected")) $("#selected").textContent = "已选 " + accountIds.size + " 人";
  if ($("#all")) {
    $("#all").checked =
      $$(".acc").length > 0 && $$(".acc").every((el) => el.checked);
  }
}

async function loadAccounts(offset) {
  const n = ++accRev;
  const { items, total } = await api(
    "accounts?q=" + encodeURIComponent($("#find").value) + "&offset=" + offset,
  );
  if (n !== accRev || !$("#accounts")) return;
  accOffset = offset;
  loadedAccountsCache = items;
  loadedAccountsTotal = total;
  renderFilteredAccounts();
  $("#pages").innerHTML =
    (offset ? btn("page:" + (offset - 50), "上一页", "link") : "") +
    `<small class="muted">共 ${total} 人</small><div class="space"></div>` +
    (offset + 50 < total ? btn("page:" + (offset + 50), "下一页", "link") : "");
}

function showCredentials(rows) {
  credentials = rows;
  const body = `
  <section class="card stack cred-print-sheet">
    <div class="cred-print-head">
      <h2>已生成 ${rows.length} 个临时密码</h2>
      <p class="muted">上海市金山中学 · 红柳云临时凭证清单 · 离开本页后不再显示，请逐人安全分发并删除临时文件。</p>
    </div>
    <div class="flex no-print">
      ${btn("export", `${icon("download")}下载临时密码 CSV`, "primary")}
      ${btn("copy-all-creds", `${icon("copy")}复制全部`, "soft")}
      ${btn("print-creds", `${icon("printer")}打印清单`, "outline-btn")}
      ${btn("go:accounts", "返回账号管理", "soft")}
    </div>
    <div class="accounts-list">
      ${rows
        .map(
          (r, i) =>
            `<div class="cred-row"><div class="cred-info"><b>${esc(r.username)}</b><code>${esc(r.password)}</code></div>${btn("copy-cred:" + i, `${icon("copy")}<span>复制</span>`, "link no-print")}</div>`,
        )
        .join("")}
    </div>
  </section>`;
  shell("accounts", body, { title: "临时密码", back: "accounts" });
  window.scrollTo(0, 0);
}

async function batch(action) {
  const ids = [...accountIds];
  if (!ids.length || ids.length > 100) throw Error("请勾选 1 至 100 个账号");
  if (action === "duties") {
    return openBatchDutiesDialog(ids);
  }
  if (
    !confirm(
      "确认对已选 " +
        ids.length +
        " 个账号执行" +
        { reset: "密码重置", enable: "启用", disable: "停用" }[action] +
        "？包含跨页选择，原登录会话会失效。",
    )
  ) {
    return;
  }
  const result = await api("accounts/batch", { ids, action });
  if (result.credentials.length) showCredentials(result.credentials);
  else {
    accountIds.clear();
    await loadAccounts(accOffset);
    toast("已更新 " + result.total + " 个账号");
  }
}

function openBatchDutiesDialog(ids) {
  const opts = ["班长", "主席", "副主席", "部长", "副部长"];
  let dlg = $("#batch-duties-dlg");
  if (dlg) dlg.remove();
  dlg = document.createElement("dialog");
  dlg.id = "batch-duties-dlg";
  dlg.className = "hly-dialog";
  dlg.innerHTML = `<form method="dialog" class="stack" style="min-width:min(380px,88vw);padding:20px 22px;">
    <div class="flex">
      <b style="font-size:16px;">批量设置学生职务</b>
      <div class="space"></div>
      <button type="button" class="link" data-dlg-close>关闭</button>
    </div>
    <p class="muted">已选 ${ids.length} 个账号（仅学生账号生效）。不勾选任何职务并保存将清空已选学生的职务。</p>
    <div class="choice-chip-grid" style="display:flex;flex-wrap:wrap;gap:8px;">
      ${opts
        .map(
          (t) =>
            `<label class="check-row chip-check"><input type="checkbox" name="duty" value="${t}"><span>${t}</span></label>`,
        )
        .join("")}
    </div>
    <div class="flex" style="margin-top:6px;">
      <div class="space"></div>
      <button type="button" class="soft" data-dlg-close>取消</button>
      <button type="submit" class="primary">确认应用</button>
    </div>
  </form>`;
  document.body.appendChild(dlg);
  dlg.querySelectorAll("[data-dlg-close]").forEach((el) =>
    el.addEventListener("click", () => dlg.close()),
  );
  dlg.addEventListener("close", () => dlg.remove());
  dlg.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const duties = Array.from(dlg.querySelectorAll('input[name="duty"]:checked')).map(
      (i) => i.value,
    );
    try {
      const result = await api("accounts/batch", { ids, action: "duties", duties });
      dlg.close();
      accountIds.clear();
      await loadAccounts(accOffset);
      toast(`已批量更新 ${result.total} 个账号职务`);
    } catch (err) {
      toast(err.message || "批量设置职务失败", true);
    }
  });
  dlg.showModal();
}

/* ---------------- 路由 ---------------- */
async function render() {
  closeLightbox();
  $("#pdf-preview")?.close();
  importPreview = null;
  const rev = ++revision;
  credentials = [];
  const route = location.hash.slice(1) || (me ? "home" : "login");
  const about = route === "settings/about" || route === "about";
  if (about && !history.state?.about) {
    // Keep a settings entry below the child window, including for old bookmarks.
    try {
      if (currentRoute !== "settings") {
        history.replaceState(null, "", "#settings");
        history.pushState({ about: true }, "", "#settings/about");
      } else {
        history.replaceState({ about: true }, "", "#settings/about");
      }
    } catch (e) {}
  }
  const rawRoute = about ? "settings" : route;
  if (currentRoute && currentRoute !== rawRoute) {
    if (!isGoingBack && (!me || currentRoute !== "login")) {
      if (navHistory[navHistory.length - 1] !== currentRoute) {
        navHistory.push(currentRoute);
        if (navHistory.length > 25) navHistory.shift();
      }
    }
    isGoingBack = false;
  }
  currentRoute = rawRoute;
  const [page, k, ...rest] = rawRoute.split("/");
  const back = rest.join("/") || "home";
  if (parent !== window) {
    parent.postMessage(
      { demo, username: me?.username, mode: currentMode },
      location.origin,
    );
  }
  if (about) return aboutView();
  if (page === "settings") return settingsView();
  if (!me) return loginView();
  if (me.must_change || page === "password") return passwordView();
  if (page === "profile") return profile();
  if (page === "weather") return weatherView();
  if (page === "scheduled" && !student()) return scheduledView(rev);
  if (page === "accounts" && canManage()) return accountView(rev);
  if (page === "moderation" && canModerate()) return moderationView(rev);
  if (
    page === "create" &&
    canPublish() &&
    ["notice", "feedback", "news", "form", "survey"].includes(k)
  ) {
    return composer(k, rev);
  }
  if (page === "write" && student()) return writeMessage(rev);
  if (page === "edit" && canPublish() && /^\d+$/.test(k)) {
    return editPostView(k, rev);
  }
  if (page === "detail" && /^\d+$/.test(k)) return detail(k, back, rev);
  if (page === "message" && /^\d+$/.test(k)) return message(k, back, rev);
  if (root.querySelector(".shell") && ["home", "news", "notice", "tools", "feedback", "weather"].includes(page || "home")) {
    syncNavActive(page || "home");
  }
  counts = await api("home");
  if (rev !== revision) return;
  if (
    ["news", "notice", "tools", "feedback"].includes(page) ||
    (page === "posts" && !student()) ||
    (page === "todo" && student())
  ) {
    return listing(page, k, rev);
  }
  if (page && page !== "home") {
    history.replaceState(null, "", "#home");
  }
  return home(rev);
}

/* ---------------- 事件处理 ---------------- */
function closeLightbox() {
  const existing = document.querySelector(".lightbox");
  if (!existing) return;
  existing.remove();
  document.body.classList.remove("has-modal");
  if (lastLightboxTrigger && lastLightboxTrigger.isConnected) {
    try {
      lastLightboxTrigger.focus({ preventScroll: true });
    } catch (e) {}
  }
  lastLightboxTrigger = null;
}

function openLightbox(src, triggerEl = null) {
  closeLightbox();
  lastLightboxTrigger = triggerEl;
  const box = document.createElement("div");
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "图片预览");
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "lightbox-close";
  closeBtn.setAttribute("aria-label", "关闭预览");
  closeBtn.innerHTML = icon("close");
  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeLightbox();
  });
  const img = document.createElement("img");
  img.src = src;
  img.alt = "预览图片";
  img.addEventListener("click", (e) => e.stopPropagation());
  box.appendChild(closeBtn);
  box.appendChild(img);
  box.addEventListener("click", closeLightbox);
  document.body.classList.add("has-modal");
  document.body.appendChild(box);
  closeBtn.focus({ preventScroll: true });
}

function updateTopbarScroll() {
  const tb = document.querySelector(".topbar");
  if (!tb) return;
  tb.classList.toggle("is-scrolled", window.scrollY > 4);
}

async function action(el) {
  const [key, ...rest] = el.dataset.action.split(":");
  const value = rest.join(":");
  if (key === "mode") {
    return toggleMode(el);
  }
  if (key === "set-mode") {
    return applyModePref(value, { notify: true, triggerEl: el, persist: true });
  }
  if (key === "set-theme") {
    return applyTheme(value, { notify: true, persist: true });
  }
  if (key === "toggle-mountains") {
    return applyMountains(!mountainsEnabled, { notify: true, persist: true });
  }
  if (key === "toggle-mood") {
    return applyMood(!moodEnabled, { notify: true, persist: true });
  }
  if (key === "toggle-pwd") {
    const input = el.closest(".pwd-wrap")?.querySelector("input");
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    el.setAttribute("aria-pressed", String(show));
    el.setAttribute("aria-label", show ? "隐藏密码" : "显示密码");
    el.innerHTML = show ? icon("eyeOff") : icon("eye");
    input.focus({ preventScroll: true });
    return;
  }
  if (key === "zoom") return openLightbox(value, el);
  if (key === "preview-pdf") {
    const rev = revision;
    const { openPdfPreview } = await import("/static/pdf-preview.mjs");
    if (rev === revision && !$("#pdf-preview")?.open) return openPdfPreview(value);
    return;
  }
  if (key === "xlsx") return downloadXlsx(value);
  if (key === "cancel-schedule") {
    if (!confirm("移除这条定时发布记录？")) return;
    await api("scheduled-posts/" + value, null, "DELETE");
    await render();
    return;
  }
  if (key === "go") return go(value);
  if (key === "close-about") return go("settings");
  if (key === "back") return goBack(value);
  if (key === "demo" && demo) {
    return login({ username: value, password: "DemoOnly2026" });
  }
  if (key === "logout") {
    try {
      await api("logout", {});
    } catch (err) {
      throw Error("退出登录未完成，请确认网络连接后重试");
    }
    clearUserSessionData();
    resetNavHistory();
    me = null;
    return go("login");
  }
  if (key === "retry-queue") return flushRetryQueue(false);
  if (key === "clear-queue") {
    setRetryQueue([]);
    return toast("已清空待发队列");
  }
  if (key === "discard-draft") {
    clearDraft(value);
    const banner = $("#draft-banner");
    if (banner) banner.remove();
    toast("已清空草稿");
    if (value.startsWith("create:")) {
      const kind = value.split(":")[1];
      return composer(kind, revision);
    }
    if (value === "write") return writeMessage(revision);
    if (value.startsWith("reply:")) {
      const f = $("#reply");
      if (f && f.elements.body) f.elements.body.value = "";
      return;
    }
    if (value.startsWith("answer:")) {
      const f = $("#answer");
      if (f) {
        f.reset();
        updateAnswerProgress();
      }
      return;
    }
    return;
  }
  if (key === "jump-missing") {
    const form = $("#answer");
    if (!form) return;
    const st = getAnswerCompletion(form);
    if (st.firstMissing >= 0) {
      const fs = form.querySelector(`fieldset[data-qid="${st.firstMissing}"]`);
      if (fs) {
        fs.classList.add("is-missing");
        fs.scrollIntoView({ behavior: "smooth", block: "center" });
        const first = fs.querySelector("input, textarea");
        if (first) first.focus({ preventScroll: true });
      }
    }
    return;
  }
  if (key === "review-answer") return openAnswerReviewDialog();
  if (key === "result-filter") {
    resultFilter = value;
    if (current) renderFilteredResults(current);
    return;
  }
  if (key === "copy-unsubmitted") {
    if (!current) return;
    const hasQ = current.questions.length > 0;
    const list = loadedResults.filter((r) => (hasQ ? !r.sent_at : !r.read_at));
    if (!list.length) return toast("当前没有需要提醒的学生");
    const byClass = new Map();
    list.forEach((r) => {
      const cls = r.grade + r.room || "未分班";
      if (!byClass.has(cls)) byClass.set(cls, []);
      byClass.get(cls).push(r.name);
    });
    const text =
      `【${current.title}】${hasQ ? "未提交" : "未读"}名单（已加载 ${loadedResults.length}/${current.total} 人中共 ${list.length} 人）：\n` +
      [...byClass.entries()]
        .map(([cls, names]) => `${cls}：${names.join("、")}`)
        .join("\n");
    return copyText(text, `已复制 ${list.length} 人名单`);
  }
  if (key === "acc-status") {
    accountStatusFilter = value;
    $$('[data-action^="acc-status:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "acc-status:" + value),
    );
    return renderFilteredAccounts();
  }
  if (key === "acc-role") {
    accountRoleFilter = value;
    $$('[data-action^="acc-role:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "acc-role:" + value),
    );
    return renderFilteredAccounts();
  }
  if (key === "copy-cred") {
    const r = credentials[Number(value)];
    if (!r) return;
    const ok = await copyText(r.password, `已复制 ${r.username} 的临时密码`);
    if (ok) {
      el.innerHTML = `${icon("check")}<span>已复制</span>`;
      el.classList.add("is-copied");
    }
    return;
  }
  if (key === "copy-all-creds") {
    const text = credentials
      .map((r) => `${r.username}\t${r.password}`)
      .join("\n");
    return copyText(text, `已复制 ${credentials.length} 条账号与临时密码`);
  }
  if (key === "print-creds") {
    window.print();
    return;
  }
  if (key === "more") return loadMore && loadMore();
  if (key === "export-results") return exportResultsCsv();
  if (key === "add") {
    addQuestion();
    scheduleDraftSave($("#publish"));
    return;
  }
  if (key === "remove") {
    el.closest(".question").remove();
    scheduleDraftSave($("#publish"));
    return;
  }
  if (key === "unstage") {
    stagedFiles.splice(Number(value), 1);
    return renderStagedFiles();
  }
  if (key === "rm-existing-media") {
    removedMediaIds.add(value);
    return renderExistingMedia();
  }
  if (key === "deadline-preset") {
    const input = $('#publish input[name="deadline"]');
    if (input) {
      input.value = presetDeadlineValue(value);
      scheduleDraftSave($("#publish"));
    }
    return;
  }
  if (key === "next") return findStudents(+value);
  if (key === "template") {
    return download(
      "红柳云账号导入模板.csv",
      header +
        "\r\ns001,示例同学,学生,高一,1班,否\r\n" +
        (me.role === "admin" ? "t001,示例老师,教师,高一,1班,否\r\n" : ""),
    );
  }
  if (key === "export") {
    return download(
      "临时密码.csv",
      "账号,临时密码\r\n" +
        credentials
          .map((x) => `${csvSafe(x.username)},${csvSafe(x.password)}`)
          .join("\r\n"),
    );
  }
  if (key === "page") return loadAccounts(+value);
  if (key === "batch") return batch(value);
  if (key === "open-weather") return openWeatherDialog();
  if (key === "refresh-weather") {
    toast("正在刷新最新天气…");
    ensureWeatherLoaded(true);
    return;
  }
  if (key === "recall-post") {
    if (!confirm("确认撤回并删除这条内容？撤回后已发收件箱记录将一并撤销。")) return;
    await api("posts/" + value, null, "DELETE");
    toast("已撤回内容");
    return goBack("home");
  }
  if (key === "recall-msg") {
    if (!confirm("确认撤回这条反馈？")) return;
    await api("messages/" + value, null, "DELETE");
    toast("已撤回反馈");
    return goBack("feedback");
  }
  if (key === "recall-reply") {
    if (!confirm("确认撤回这条反馈回复？")) return;
    await api("messages/" + value + "/reply", null, "DELETE");
    toast("已撤回回复");
    return render();
  }
  if (key === "acc-tab") {
    accTab = value;
    $$('[data-action^="acc-tab:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "acc-tab:" + value),
    );
    if ($("#acc-form")) $("#acc-form").hidden = value !== "create";
    if ($("#acc-import-pane")) $("#acc-import-pane").hidden = value !== "import";
    return;
  }
  if (key === "edit-acc") {
    const u = loadedAccountsCache.find((x) => x.id === Number(value));
    if (!u) return;
    accTab = "create";
    $$('[data-action^="acc-tab:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "acc-tab:create"),
    );
    if ($("#acc-form")) $("#acc-form").hidden = false;
    if ($("#acc-import-pane")) $("#acc-import-pane").hidden = true;
    applyAccountFormValues(u);
    $("#acc-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (key === "cancel-acc-edit") {
    applyAccountFormValues(null);
    return;
  }
  if (key === "mod-kind") {
    modKind = value;
    $$('[data-action^="mod-kind:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "mod-kind:" + value),
    );
    return loadModerationItems(0);
  }
  if (key === "mod-status") {
    modStatus = value;
    $$('[data-action^="mod-status:"]').forEach((b) =>
      b.classList.toggle("active", b.dataset.action === "mod-status:" + value),
    );
    return loadModerationItems(0);
  }
  if (key === "mod-page") return loadModerationItems(Number(value));
  if (key === "mod-review") {
    const [pid, st] = value.split(":");
    await api(`moderation/posts/${pid}/review`, { status: st });
    toast(st === "approved" ? "已审核通过" : "已驳回隐藏");
    return loadModerationItems(modOffset);
  }
  if (key === "mod-del-post") {
    if (!confirm("确认从全站永久删除这条内容？")) return;
    await api("posts/" + value, null, "DELETE");
    toast("已删除内容");
    return loadModerationItems(modOffset);
  }
  if (key === "mod-del-msg") {
    if (!confirm("确认从全站永久删除这条反馈？")) return;
    await api("messages/" + value, null, "DELETE");
    toast("已删除反馈");
    return loadModerationItems(modOffset);
  }
  if (key === "clear") {
    accountIds.clear();
    $$(".acc").forEach((c) => (c.checked = false));
    updateSelected();
  }
}

async function submit(form, opts = {}) {
  const values = new FormData(form),
    data = Object.fromEntries(values);
  if (form.id === "login") return login(data);
  if (form.id === "password") {
    if (String(data.new || "").trim().length < 10) {
      throw Error("新密码至少需要 10 位有效字符");
    }
    if (data.new === data.old) throw Error("请使用不同于原密码的新密码");
    if (data.new !== data.confirm) throw Error("两次密码不一致");
    await api("password", { old: data.old, new: data.new });
    clearUserSessionData();
    me = null;
    toast("密码已修改，请重新登录");
    go("login");
  }
  if (form.id === "publish") return publish(form, data);
  if (form.id === "answer") {
    for (let i = 0; i < current.questions.length; i++) {
      const q = current.questions[i];
      if (!q.required) continue;
      const sel = values.getAll("q" + i);
      const missing =
        q.type === "multiple" || q.type === "single"
          ? sel.length === 0
          : !String(sel[0] || "").trim();
      if (missing) {
        const fs = form.querySelector(`fieldset[data-qid="${i}"]`);
        if (fs) {
          fs.classList.add("is-missing");
          fs.scrollIntoView({ behavior: "smooth", block: "center" });
          const first = fs.querySelector("input, textarea");
          if (first) first.focus({ preventScroll: true });
        }
        throw Error(`请完成第 ${i + 1} 题`);
      }
    }
    const st = getAnswerCompletion(form);
    if (
      !opts.skipConfirm &&
      !confirm(
        `确认提交「${current.title}」？\n已答 ${st.answered}/${st.total} 题${st.skippedOpt ? `（${st.skippedOpt} 道选填未填）` : ""}，实名提交后不可修改。`,
      )
    ) {
      return;
    }
    const answers = current.questions.map((q, i) => {
      const sel = values.getAll("q" + i);
      if (q.type === "multiple") return sel.map((j) => q.options[j]);
      if (q.type === "single") return q.options[sel[0]] || null;
      return sel[0];
    });
    const path = "posts/" + current.id + "/submit";
    const payload = { answers, revision: current.revision };
    try {
      await api(path, payload);
      clearDraft(form.dataset.draftScope);
      toast("提交成功");
      go("tools");
    } catch (err) {
      if (err.isNetwork || err.status >= 502) {
        enqueueRetry({
          path,
          method: "POST",
          body: payload,
          label: `问卷提交：${current.title}`,
        });
        toast("网络异常，答卷已暂存待发队列，联网后自动补交");
        return;
      }
      throw err;
    }
  }
  if (form.id === "write") {
    if (!String(data.title || "").trim() || !String(data.body || "").trim()) {
      throw Error("请填写反馈标题与内容");
    }
    const payload = { ...data, teacher: Number(data.teacher) };
    try {
      await api("messages", payload);
      clearDraft("write");
      toast("反馈已发送");
      go("feedback/mine");
    } catch (err) {
      if (err.isNetwork || err.status >= 502) {
        enqueueRetry({
          path: "messages",
          method: "POST",
          body: payload,
          label: `学生反馈：${data.title}`,
        });
        clearDraft("write");
        toast("网络异常，反馈已加入待发队列，联网后自动重试");
        return;
      }
      throw err;
    }
  }
  if (form.id === "reply") {
    if (!String(data.body || "").trim()) throw Error("请填写回复内容");
    const path = "messages/" + form.dataset.id + "/reply";
    try {
      await api(path, data);
      clearDraft("reply:" + form.dataset.id);
      toast("回复已发送");
      go("feedback");
    } catch (err) {
      if (err.isNetwork || err.status >= 502) {
        enqueueRetry({
          path,
          method: "POST",
          body: data,
          label: "反馈回复",
        });
        clearDraft("reply:" + form.dataset.id);
        toast("网络异常，回复已加入待发队列，联网后自动重试");
        return;
      }
      throw err;
    }
  }
  if (form.id === "acc-form") {
    const username = String(form.elements.username.value || "").trim();
    const name = String(form.elements.name.value || "").trim();
    const password = String(form.elements.password.value || "").trim();
    const roleVal = form.elements.role.value || "student";
    const grade = String(form.elements.grade.value || "").trim();
    const room = String(form.elements.room.value || "").trim();
    const department = form.elements.department.value || "";
    const titles = $$(".acc-title-chk:checked").map((c) => c.value);
    const scopeChecked = form.querySelector('input[name="p_scope"]:checked');
    const permsPayload = {
      publish: Boolean(form.elements.p_publish?.checked),
      publish_scope: scopeChecked ? scopeChecked.value : "class",
      notify_individual: Boolean(form.elements.p_notify_ind?.checked),
      reply_feedback: Boolean(form.elements.p_reply?.checked),
      manage_accounts: Boolean(form.elements.p_manage?.checked),
      view_summary: Boolean(form.elements.p_summary?.checked),
      moderate: Boolean(form.elements.p_moderate?.checked),
    };
    if (editingAccountId) {
      await api("accounts/" + editingAccountId, {
        name,
        password,
        role: roleVal,
        grade,
        room,
        department,
        titles,
        perms: permsPayload,
      }, "PATCH");
      toast("已更新账号信息");
      applyAccountFormValues(null);
      await loadAccounts(accOffset);
      return;
    }
    const res = await api("accounts", {
      username,
      name,
      password,
      role: roleVal,
      grade,
      room,
      department,
      titles,
      perms: permsPayload,
    });
    if (res.credentials && res.credentials.length) {
      showCredentials(res.credentials);
      return;
    }
    toast("已创建账号 " + res.user.username);
    applyAccountFormValues(null);
    await loadAccounts(0);
    return;
  }
  if (form.id === "import") {
    const csv = await importText(form.elements.file.files[0]);
    previewCsvImport(csv);
    if (csvPreviewErrors > 0) {
      throw Error(`CSV 预检发现 ${csvPreviewErrors} 处错误，请按上方表格修正后再导入`);
    }
    if (confirm("确认导入该文件中的账号？请先核对角色、年级、班级和管理权限。")) {
      showCredentials(await api("accounts/import", { csv }));
    }
  }
}

async function busy(button, fn) {
  if (!button || button.disabled) return;
  button.disabled = true;
  try {
    await fn();
  } catch (e) {
    toast(e.message);
  } finally {
    button.disabled = false;
  }
}

root.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  if (el.matches("a[data-action]")) e.preventDefault();
  busy(el, () => action(el));
});

root.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  busy(form.querySelector("button:not([type=button])"), () => submit(form));
});

root.addEventListener("change", async (e) => {
  const el = e.target;
  try {
    if (el.name === "files" && el.closest("#publish")) {
      addFilesToStage(el.files);
      el.value = "";
    }
    if (el.name === "file" && el.closest("#import")) {
      importPreview = null;
      const file = el.files && el.files[0];
      if (!file) {
        if ($("#csv-preview")) $("#csv-preview").innerHTML = "";
        csvPreviewRows = null;
        csvPreviewErrors = 0;
      } else {
        const preview = $("#csv-preview");
        preview.textContent = "正在检查名单…";
        try {
          const text = await importText(file);
          if (el.isConnected && el.files[0] === file) previewCsvImport(text);
        } catch (error) {
          if (el.isConnected && el.files[0] === file) preview.textContent = error.message;
        }
      }
    }
    if (el.closest("#answer")) {
      updateAnswerProgress();
      scheduleDraftSave(el.closest("#answer"));
    }
    if (el.closest("#publish") || el.closest("#write") || el.closest("#reply")) {
      scheduleDraftSave(el.closest("form"));
    }
    if (el.name === "aud_mode" && el.closest("#publish")) {
      if ($("#mode")) $("#mode").value = el.value;
      await changeRange();
    }
    if (el.closest("#acc-form")) {
      if (el.name === "department") {
        renderAccountTitles(el.value, []);
      } else if (el.name === "role" && !editingAccountId) {
        const f = el.closest("#acc-form");
        delete f.dataset.manualScope;
        const dp = defaultAccountPermsForRole(el.value, f);
        if (f.elements.p_publish) f.elements.p_publish.checked = dp.publish;
        const sr = f.querySelector(`input[name="p_scope"][value="${dp.publish_scope}"]`);
        if (sr) sr.checked = true;
        if (f.elements.p_notify_ind) f.elements.p_notify_ind.checked = dp.notify_individual;
        if (f.elements.p_reply) f.elements.p_reply.checked = dp.reply_feedback;
        if (f.elements.p_manage) f.elements.p_manage.checked = dp.manage_accounts;
        if (f.elements.p_summary) f.elements.p_summary.checked = dp.view_summary;
        if (f.elements.p_moderate) f.elements.p_moderate.checked = dp.moderate;
      } else if (el.name === "p_scope") {
        el.form.dataset.manualScope = "1";
      } else if (el.classList.contains("acc-title-chk") && el.value === "无" && el.checked) {
        $$(".acc-title-chk").forEach((c) => {
          if (c !== el) c.checked = false;
        });
      } else if (el.classList.contains("acc-title-chk") && el.value !== "无" && el.checked) {
        $$(".acc-title-chk").forEach((c) => {
          if (c.value === "无") c.checked = false;
        });
      }
    }
    if (el.id === "mode") await changeRange();
    if (el.id === "grade") rooms();
    if (el.id === "grade" || el.id === "room") await previewCount();
    if (el.classList.contains("type")) {
      const options = el.closest(".question").querySelector(".options");
      options.hidden = !["single", "multiple"].includes(el.value);
      options.required = !options.hidden;
    }
    if (el.classList.contains("recipient")) {
      if (el.checked) selected.add(+el.value);
      else selected.delete(+el.value);
      await previewCount();
    }
    if (el.id === "all") {
      const checked = el.checked;
      $$(".acc").forEach((c) => {
        c.checked = checked;
        if (checked) accountIds.add(+c.value);
        else accountIds.delete(+c.value);
      });
      updateSelected();
    }
    if (el.classList.contains("acc")) {
      if (el.checked) accountIds.add(+el.value);
      else accountIds.delete(+el.value);
      updateSelected();
    }
  } catch (e) {
    toast(e.message);
  }
});

function scheduleDraftSave(form) {
  if (!form || !me) return;
  const scope = form.dataset.draftScope;
  if (!scope) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (!form.isConnected) return;
    if (form.id === "publish") saveDraft(scope, capturePublishDraft(form));
    else if (form.id === "answer") saveDraft(scope, captureAnswerDraft(form));
    else if (form.id === "write") {
      saveDraft(scope, {
        teacher: form.elements.teacher?.value || "",
        title: form.elements.title?.value || "",
        body: form.elements.body?.value || "",
      });
    } else if (form.id === "reply") {
      saveDraft(scope, { body: form.elements.body?.value || "" });
    }
  }, 300);
}

let timer;
root.addEventListener("input", (e) => {
  if (["search", "find", "mod-search"].includes(e.target.id)) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (e.target.isConnected) {
        if (e.target.id === "search") findStudents().catch((err) => toast(err.message));
        else if (e.target.id === "find") loadAccounts(0).catch((err) => toast(err.message));
        else loadModerationItems(0).catch((err) => toast(err.message));
      }
    }, 250);
  }
  const account = e.target.closest("#acc-form");
  if (account && !editingAccountId && !account.dataset.manualScope &&
      account.elements.role.value === "teacher" && ["grade", "room"].includes(e.target.name)) {
    account.elements.p_scope.value = defaultTeacherScope(account);
  }
  const form = e.target.closest("form[data-draft-scope]");
  if (form) {
    if (form.id === "answer") updateAnswerProgress();
    scheduleDraftSave(form);
  }
});

window.addEventListener("online", () => {
  updateNetBar();
  toast("校园网已恢复连接");
  flushRetryQueue(true).catch(() => {});
});
window.addEventListener("offline", () => {
  updateNetBar();
  toast("网络已断开，填写内容将自动暂存");
});

window.addEventListener("scroll", updateTopbarScroll, { passive: true });
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLightbox();
});
window.addEventListener("hashchange", () =>
  render().catch((e) => toast(e.message)),
);

window.addEventListener("message", (e) => {
  if (
    demo &&
    e.origin === location.origin &&
    e.source === parent &&
    Object.keys(role).includes(e.data?.login)
  ) {
    login({ username: e.data.login, password: "DemoOnly2026" }).catch((err) =>
      toast(err.message),
    );
  }
});

window.addEventListener("storage", (e) => {
  if (e.key === MODE_KEY || e.key === null) {
    applyModePref(getSavedModePref(), { persist: false, notify: false });
  }
  if (e.key === THEME_KEY || e.key === null) {
    applyTheme(getSavedTheme(), { persist: false, notify: false });
  }
  if (e.key === MOUNTAINS_KEY || e.key === null) {
    applyMountains(getSavedMountains(), { persist: false, notify: false });
  }
  if (e.key === MOOD_KEY || e.key === null) {
    applyMood(getSavedMood(), { persist: false, notify: false });
  }
});

async function start() {
  applyTheme(getSavedTheme(), { persist: false, notify: false });
  applyMountains(getSavedMountains(), { persist: false, notify: false });
  applyMood(getSavedMood(), { persist: false, notify: false });
  applyModePref(getSavedModePref(), { persist: false, notify: false });
  demo = (await api("config")).demo;
  try {
    me = await api("me");
  } catch (e) {
    me = null;
    if (location.hash !== "#login") {
      history.replaceState(null, "", "#login");
    }
  }
  await render();
  if (me && navigator.onLine !== false) {
    flushRetryQueue(true).catch(() => {});
  }
}

start().catch((e) => toast(e.message));
