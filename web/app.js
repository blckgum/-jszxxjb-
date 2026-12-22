"use strict";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const root = $("#app");

/* ---------------- 主题模式 (仅勃艮第红 · 浅色 / 深色双模式) ---------------- */
const MODE_KEY = "hly_mode";
let currentMode = "light";

function getInitialMode() {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch (e) {}
  return window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyMode(mode, notify = false) {
  currentMode = mode === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-mode", currentMode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", currentMode === "dark" ? "#121012" : "#F6F4F4");
  }
  try {
    localStorage.setItem(MODE_KEY, currentMode);
  } catch (e) {}
  updateModeButtons();
  if (notify) {
    toast(currentMode === "dark" ? "已切换至深色模式" : "已切换至浅色模式");
  }
}

function modeIcon() {
  return currentMode === "dark" ? icon("sun") : icon("moon");
}

function modeLabel() {
  return currentMode === "dark" ? "浅色模式" : "深色模式";
}

function updateModeButtons() {
  $$('[data-action="mode"]').forEach((el) => {
    const isPill = el.classList.contains("mode-pill");
    el.setAttribute("aria-label", modeLabel());
    el.setAttribute("title", modeLabel());
    el.innerHTML = isPill ? `${modeIcon()}<span>${modeLabel()}</span>` : modeIcon();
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
  messages: "学生反馈",
  todo: "我的待办",
  profile: "个人中心",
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
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
  sun: "M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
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
  if (file.type) return file.type;
  const ext = String(file.name || "").split(".").pop().toLowerCase();
  const map = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    mp4: "video/mp4",
    pdf: "application/pdf",
    txt: "text/plain",
    csv: "text/csv",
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
  accountIds = new Set(),
  credentials = [],
  accOffset = 0,
  accRev = 0;

const student = () => me && me.role === "student";
const btn = (action, title, cls = "") =>
  `<button type="button" class="${cls}" data-action="${action}">${title}</button>`;
const empty = (t) => `<div class="empty">${t}</div>`;

function toast(s) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if ($("#toast")) $("#toast").textContent = "";
  }, 3400);
}

async function api(path, data, method) {
  const isFile = data instanceof File;
  const headers = { "X-HLY": "1" };
  if (data !== undefined && data !== null) {
    headers["Content-Type"] = isFile ? guessMime(data) : "application/json";
  }
  const res = await fetch("/api/" + path, {
    method: method || (data !== undefined && data !== null ? "POST" : "GET"),
    headers,
    body: isFile
      ? data
      : data !== undefined && data !== null
        ? JSON.stringify(data)
        : undefined,
  });
  const json = await res.json().catch(() => ({ detail: "服务器暂时无法响应" }));
  if (!res.ok) {
    if (res.status === 401 && path !== "login") {
      me = null;
      go("login");
    }
    const err = Error(json.detail || "操作失败");
    err.status = res.status;
    throw err;
  }
  return json;
}

function go(page) {
  if (location.hash === "#" + page) render();
  else location.hash = page;
}

/* ---------------- 页面骨架 (桌面/平板左侧栏 + 手机底栏) ---------------- */
function shell(tab, body, opts = {}) {
  const back = opts.back || null;
  const titleText = opts.title || (tab ? label[tab] : "红柳云");
  const badges = student()
    ? {
        notice: counts.notices,
        feedback: counts.feedback,
        tools: counts.pending,
      }
    : { feedback: counts.pending };

  const navKeys = ["home", "news", "notice", "tools", "feedback"];
  const sideNav = navKeys
    .map((k) =>
      btn(
        "go:" + k,
        `${icon(k)}<span>${label[k]}</span>${badges[k] ? `<span class="nav-badge">${badges[k] > 99 ? "99+" : badges[k]}</span>` : ""}`,
        "nav-btn" + (tab === k ? " active" : ""),
      ),
    )
    .join("");

  const extraSideNav =
    !student() && (me.manager || me.role === "admin")
      ? btn(
          "go:accounts",
          `${icon("accounts")}<span>账号管理</span>`,
          "nav-btn" + (tab === "accounts" ? " active" : ""),
        )
      : "";

  const bottomNav = navKeys
    .map((k) =>
      btn(
        "go:" + k,
        `${icon(k)}<span>${label[k]}</span>${badges[k] ? '<i class="dot"></i>' : ""}`,
        "bnav-btn" + (tab === k ? " active" : ""),
      ),
    )
    .join("");

  const fabAction = student() ? "go:write" : "go:create/notice";
  const fabLabel = student() ? "提交反馈" : "发布通知";

  root.innerHTML = `
  <div class="shell">
    <aside class="sidebar" aria-label="主导航">
      <div class="brand sidebar-brand">
        <img src="/static/logo.svg" alt="" />
        <div class="brand-meta">
          <span>红柳云</span>
          <small>金山中学新疆部</small>
        </div>
      </div>

      ${btn(fabAction, `${icon("plus")}<span>${fabLabel}</span>`, "sidebar-fab")}

      <nav class="side-nav">
        ${sideNav}
        ${extraSideNav}
      </nav>

      ${btn(
        "go:profile",
        `<span class="avatar">${esc(me.name[0])}</span>
         <span class="sidebar-profile-meta">
           <b>${esc(me.name)}</b>
           <small>${role[me.role]} · ${esc(me.grade + me.room) || "全校范围"}</small>
         </span>`,
        "sidebar-profile",
      )}
    </aside>

    <div class="workspace">
      <header class="topbar${tab === "home" && !back ? " is-home" : ""}">
        <div class="brand mobile-brand">
          <img src="/static/logo.svg" alt="" />
          ${tab === "home" && !back ? "<span>红柳云</span>" : ""}
        </div>
        ${
          back
            ? btn("go:" + back, `${icon("back")}<span>返回</span>`, "back-btn")
            : ""
        }
        <div class="topbar-title"><b>${esc(titleText)}</b></div>
        <div class="space"></div>
        ${demo ? '<span class="demo-tag">演示</span>' : ""}
        <span class="topbar-date">${todayStr()}</span>
        ${btn("mode", modeIcon(), "mode-btn")}
        ${btn(
          "go:profile",
          `<span class="avatar">${esc(me.name[0])}</span><span>${role[me.role]}端</span>${icon("down")}`,
          "profile-pill profile",
        )}
      </header>

      <main class="sheet">
        <div class="sheet-inner">${body}</div>
      </main>
    </div>

    <nav class="bottom-nav" aria-label="底部导航">${bottomNav}</nav>
  </div>`;
  updateModeButtons();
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
    `<span class="avatar">${esc(m.name[0])}</span>
     <div class="info">
       <b>${esc(m.title)}</b>
       <div class="meta">${esc(m.name)}<span>·</span>${date(m.created)}</div>
     </div>
     <span class="state ${m.reply_post ? "done" : "unread"}">${m.reply_post ? "已回复" : "待回复"}</span>`,
    "item",
  );
}

/* ---------------- ① 登录页 ---------------- */
function loginView() {
  root.innerHTML = `
  <div class="login-shell">
    <div class="login-card">
      <div class="login-brand-side">
        <img class="login-logo" src="/static/logo.svg" alt="红柳云" />
        <p class="login-eyebrow">上海市金山中学</p>
        <h1>红柳云</h1>
        <p class="login-subtitle">新疆学生智慧管理系统</p>
        <p class="login-desc">通知公告、校园资讯、问题反馈、问卷填报与文件分发一体化平台，适配华为擎云 C5e 平板与手机浏览器。</p>
        <div class="login-mode-row">
          ${btn("mode", `${modeIcon()}<span>${modeLabel()}</span>`, "mode-pill")}
        </div>
      </div>

      <form id="login" class="login-form-side">
        <div>
          <h2>账号登录</h2>
          <p class="muted" style="margin-top:4px;">请使用学校分配的账号与密码登录</p>
        </div>
        <label>账号<input name="username" autocomplete="username" required placeholder="请输入账号"></label>
        <label>密码<input type="password" name="password" required autocomplete="current-password" placeholder="请输入密码"></label>
        <button class="primary" style="width:100%;height:44px;">登录</button>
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
    <footer class="login-foot">红柳云 · 上海市金山中学新疆部</footer>
  </div>`;
  updateModeButtons();
}

async function login(data) {
  me = await api("login", data);
  go(me.must_change ? "password" : "home");
}

/* ---------------- ② 首页 (学生端 / 教师管理员端) ---------------- */
function hero() {
  const d = new Date(Date.now() + 28800000),
    h = d.getUTCHours();
  const greet =
    h < 6
      ? "夜深了"
      : h < 12
        ? "上午好"
        : h < 14
          ? "中午好"
          : h < 18
            ? "下午好"
            : "晚上好";
  const sub = student()
    ? `上海市金山中学 · ${esc(me.grade + me.room) || "新疆部"}`
    : `当前有 ${counts.pending} 条学生反馈待回复 · 已发布 ${counts.published} 篇内容`;
  const cta = student()
    ? btn("go:write", `${icon("plus")}提交反馈`, "primary")
    : btn("go:create/notice", `${icon("plus")}发布通知`, "primary");
  return `
  <div class="hero-row">
    <div>
      <small>${icon("calendar")}${todayStr()}</small>
      <h1>${greet}，${esc(me.name)}</h1>
      <p>${sub}</p>
    </div>
    ${cta}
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
    const canManage = me.manager || me.role === "admin";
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
        canManage ? "go:accounts" : "go:password",
        `<div class="metric-top"><span>${canManage ? "账号与权限" : "安全设置"}</span><span class="badge">${role[me.role]}</span></div>
         <strong style="font-size:20px;line-height:36px;">${canManage ? "账号管理" : "修改密码"}</strong>
         <div class="metric-foot"><span>${canManage ? "导入名单 · 批量启停" : "更新登录密码"}</span><span>进入 →</span></div>`,
        "metric-card",
      )}
    </section>`;

    const quickItems = [
      ["notice", "发布通知", "推送公告与附件", "create/notice", "megaphone"],
      ["news", "发布资讯", "图文动态与文件", "create/news", "news"],
      ["form", "发布填报", "收集表与文件", "create/form", "form"],
      ["survey", "创建问卷", "选择与文本统计", "create/survey", "survey"],
      ["feedback", "发布反馈", "定向通知或答复", "create/feedback", "feedback"],
      canManage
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
      <span class="avatar" style="width:52px;height:52px;font-size:20px;">${esc(me.name[0])}</span>
      <div>
        <h2 style="font-size:20px;">${esc(me.name)}</h2>
        <p class="muted">${role[me.role]} · ${esc(me.username)} · ${esc(me.grade + me.room) || "全校范围"}</p>
      </div>
    </div>
    <div class="flex" style="padding-top:8px;border-top:1px solid var(--border-color);">
      ${btn("mode", `${modeIcon()}<span>${modeLabel()}</span>`, "mode-pill")}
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
  <form class="card stack" id="password" style="max-width:520px;">
    <h2>${me.must_change ? "首次登录，请修改临时密码" : "设置新密码"}</h2>
    <label>原密码<input name="old" type="password" required autocomplete="current-password"></label>
    <label>新密码<input name="new" type="password" required minlength="10" maxlength="128" placeholder="至少 10 位" autocomplete="new-password"></label>
    <label>确认新密码<input name="confirm" type="password" required autocomplete="new-password"></label>
    <div class="flex">
      <button class="primary">修改并重新登录</button>
      ${btn("logout", "退出登录", "soft")}
    </div>
  </form>`;
  if (me.must_change) {
    root.innerHTML = `<div class="login-shell"><div style="width:100%;max-width:520px;">${body}</div></div>`;
  } else {
    shell("profile", body, { title: "修改密码", back: "profile" });
  }
}

/* ---------------- ④ 列表页 ---------------- */
async function listing(page, filter, rev) {
  const msgs = page === "feedback" && (student() ? filter === "mine" : !filter);
  const full = ["posts", "todo"].includes(page);
  const path = page + (filter ? "/" + filter : "");

  let controls = "";
  if (!student() && !full) {
    controls =
      page === "tools"
        ? `<div class="flex">${btn("go:create/form", `${icon("plus")}发布填报`, "primary")}${btn("go:create/survey", `${icon("plus")}创建问卷`, "soft")}</div>`
        : btn("go:create/" + page, `${icon("plus")}发布${label[page]}`, "primary");
  }
  if (student() && page === "feedback") {
    controls = btn("go:write", `${icon("plus")}提交反馈`, "primary");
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

  const body =
    headRow +
    `<section class="card card-flush">
      ${tabs.length ? `<div class="tabs">${tabs.map(([k, t]) => btn("go:" + page + (k ? "/" + k : ""), t, (filter || "") === k ? "active" : "")).join("")}</div>` : ""}
      <div id="rows"></div>
      <div id="more" style="padding:12px 16px;"></div>
    </section>`;

  shell(full ? "home" : page, body, {
    title: label[page],
    back: full ? "home" : null,
  });

  const query = msgs
    ? "messages?"
    : full
      ? "posts?" + (page === "todo" ? "state=todo" : "")
      : "posts?kind=" +
        page +
        (filter === "new"
          ? "&state=" + (page === "tools" ? "pending" : "unread")
          : "");
  let before = null;
  loadMore = async () => {
    const rows = await api(query + (before ? "&before=" + before : ""));
    if (rev !== revision) return;
    $("#rows").insertAdjacentHTML(
      "beforeend",
      rows.map((r) => (msgs ? messageRow(r, path) : postRow(r, path))).join("") ||
        (!before ? empty("暂无内容") : ""),
    );
    $("#more").innerHTML =
      rows.length === 20 ? btn("more", "加载更多", "soft") : "";
    if (rows.length) before = rows[rows.length - 1].id;
  };
  await loadMore();
}

/* ---------------- ⑤ 详情页 (含附件下载、问卷统计与 CSV 导出) ---------------- */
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
          `<label class="opt-card"><input name="${name}" type="${q.type === "single" ? "radio" : "checkbox"}" value="${j}"><span>${esc(s)}</span></label>`,
      )
      .join("");
  }
  return `<fieldset><legend>${i + 1}. ${esc(q.label)} ${q.required ? '<span class="red">*</span>' : ""}<small>${types[q.type]}</small></legend>${inner}</fieldset>`;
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

  const mediaGrid =
    images.length || videos.length
      ? `<div class="media-grid">
          ${images
            .map(
              (f) =>
                `<img loading="lazy" alt="发布图片" data-action="zoom:/api/media/${esc(f.id)}" src="/api/media/${esc(f.id)}">`,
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
            (f, idx) =>
              `<a class="file-card" href="/api/media/${esc(f.id)}" target="_blank" rel="noopener" download>
                <span class="file-ext">${fileExtLabel("", f.type)}</span>
                <span class="file-info">
                  <b>附件文件 ${idx + 1}</b>
                  <small>${esc(f.type || "下载文件")}</small>
                </span>
                ${icon("download")}
              </a>`,
          )
          .join("")}
      </div>`
    : "";

  return mediaGrid + docCards;
}

function renderSummaryCharts(post, rows) {
  if (!post.questions.length || !rows.length) return "";
  const answeredRows = rows.filter((r) => Array.isArray(r.answers));
  if (!answeredRows.length) return "";
  return `<div class="card stack" style="background:var(--bg-surface-subtle);">
    <div class="flex" style="justify-content:space-between;">
      <h3>已加载回答统计（${answeredRows.length} 份）</h3>
      ${btn("export-results", `${icon("download")}导出汇总 CSV`, "soft")}
    </div>
    ${post.questions
      .map((q, qi) => {
        if (q.type !== "single" && q.type !== "multiple") {
          const texts = answeredRows
            .map((r) => ({ n: r.name, v: r.answers[qi] }))
            .filter((x) => x.v);
          return `<div class="stack" style="gap:6px;">
            <b>${qi + 1}. ${esc(q.label)}</b>
            <small class="muted">共 ${texts.length} 条文本回答</small>
          </div>`;
        }
        const bars = q.options
          .map((opt) => {
            const cnt = answeredRows.filter((r) => {
              const a = r.answers[qi];
              return Array.isArray(a) ? a.includes(opt) : a === opt;
            }).length;
            const pct = Math.round((cnt / answeredRows.length) * 100);
            return `<div class="progress-row">
              <div class="progress-meta"><span>${esc(opt)}</span><span><b>${cnt}</b> 人 (${pct}%)</span></div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`;
          })
          .join("");
        return `<div class="stack" style="gap:8px;"><b>${qi + 1}. ${esc(q.label)}</b>${bars}</div>`;
      })
      .join("")}
  </div>`;
}

async function detail(id, back, rev) {
  const p = await api("posts/" + id);
  if (student() && !p.read_at) await api("posts/" + id + "/read", {});
  if (rev !== revision) return;
  current = p;
  loadedResults = [];

  const filesHtml = renderMediaAttachments(p.media);
  const closed = p.deadline && p.deadline <= Date.now() / 1000;
  const questions = p.questions
    .map((q, i) => questionHtml(q, i, p.answers))
    .join("");

  const fill =
    student() && questions
      ? `<form class="card stack form-card" id="answer">
          <h2>${p.sent_at ? "已提交" : closed ? "已截止" : "填写" + label[p.kind]}</h2>
          <small class="muted">实名提交 · 发布者可查看回答</small>
          <fieldset class="form-outer stack" ${closed || p.sent_at ? "disabled" : ""}>
            ${questions}
            ${!closed && !p.sent_at ? '<div><button class="primary">确认提交</button></div>' : ""}
          </fieldset>
        </form>`
      : "";

  const readPct = p.total ? Math.round((p.reads / p.total) * 100) : 0;
  const subPct = p.total ? Math.round((p.submitted / p.total) * 100) : 0;

  const results = !student()
    ? `<section class="card stack">
        <div class="flex" style="justify-content:space-between;">
          <h2>${p.reads}/${p.total} 人已读${questions ? ` · ${p.submitted} 人已提交` : ""}</h2>
          <span class="badge">${esc(p.audience)}</span>
        </div>
        <div class="progress-row">
          <div class="progress-meta"><span>阅读进度</span><span>${readPct}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${readPct}%"></div></div>
        </div>
        ${
          questions
            ? `<div class="progress-row">
                 <div class="progress-meta"><span>提交进度</span><span>${subPct}%</span></div>
                 <div class="progress-track"><div class="progress-fill" style="width:${subPct}%"></div></div>
               </div>`
            : ""
        }
        ${
          questions
            ? `<details><summary>展开查看题目</summary>${p.questions.map((q, i) => `<p class="block"><b>${i + 1}. ${esc(q.label)}</b> ${q.required ? '<span class="red">*</span>' : ""}</p><small class="muted">${esc(q.options.join(" / "))}</small>`).join("")}</details>`
            : ""
        }
        <div id="summary-charts"></div>
        <div id="results"></div>
        <div id="more">${btn("more", "查看收件明细", "soft")}</div>
      </section>`
    : "";

  const body = `
    <article class="card article-card">
      <div class="flex">
        <span class="badge ${p.kind}">${label[p.kind]}</span>
        <span class="muted">${esc(p.publisher)} · ${date(p.created, true)}</span>
        ${p.deadline ? `<span class="state unread">截止 ${date(p.deadline, true)}</span>` : ""}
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

  let offset = 0;
  loadMore = async () => {
    const rows = await api("posts/" + id + "/results?offset=" + offset);
    if (rev !== revision) return;
    loadedResults = loadedResults.concat(rows);
    if ($("#summary-charts")) {
      $("#summary-charts").innerHTML = renderSummaryCharts(p, loadedResults);
    }
    $("#results").insertAdjacentHTML(
      "beforeend",
      rows
        .map(
          (r) => `<div class="result-row">
            <div class="result-row-head">
              <b>${esc(r.grade + r.room + " " + r.name + " " + r.username)}</b>
              <span class="state ${r.sent_at ? "done" : r.read_at ? "" : "unread"}">${r.sent_at ? "已交 " + date(r.sent_at) : r.read_at ? "已读" : "未读"}</span>
            </div>
            ${r.answers ? `<details><summary>查看回答</summary><div class="stack" style="margin-top:8px;">${p.questions.map((q, i) => questionHtml(q, i, r.answers)).join("")}</div></details>` : ""}
          </div>`,
        )
        .join(""),
    );
    offset += rows.length;
    $("#more").innerHTML =
      offset < p.total ? btn("more", "加载更多", "soft") : "";
  };
}

/* ---------------- ⑥ 私人反馈 ---------------- */
async function writeMessage(rev) {
  const teachers = await api("teachers");
  if (rev !== revision) return;
  const body = `
  <form id="write" class="card stack" style="max-width:680px;">
    <h2>提交反馈</h2>
    <label>发送给
      <select name="teacher" required>
        <option value="">选择接收人</option>
        ${teachers.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}
      </select>
    </label>
    <label>标题<input name="title" required maxlength="120" placeholder="简短概括反馈内容"></label>
    <label>内容<textarea name="body" maxlength="5000" required placeholder="请详细描述你的建议或遇到的问题"></textarea></label>
    <p class="muted">仅你和所选老师可见。每人每小时最多提交一条反馈。</p>
    <div><button class="primary">提交反馈</button></div>
  </form>`;
  shell("feedback", body, { title: "提交反馈", back: "feedback" });
}

async function message(id, back, rev) {
  const m = await api("messages/" + id);
  if (student() && m.reply_post) {
    await api("posts/" + m.reply_post + "/read", {});
  }
  if (rev !== revision) return;
  const body = `
  <section class="card stack">
    <div class="flex">
      <span class="badge feedback">反馈</span>
      <span class="muted">${student() ? "发送给 " : esc(m.grade + m.room) + " "}${esc(m.name)} · ${date(m.created, true)}</span>
    </div>
    <h2>${esc(m.title)}</h2>
    <p class="body">${esc(m.body)}</p>
  </section>
  ${
    m.reply
      ? `<section class="card stack" style="border-left:4px solid var(--primary);">
           <h3>回复内容</h3>
           <p class="body">${esc(m.reply)}</p>
         </section>`
      : student()
        ? `<div class="card">${empty("等待老师回复")}</div>`
        : `<form class="card stack" id="reply" data-id="${m.id}">
             <label>回复学生<textarea name="body" required maxlength="10000" placeholder="输入回复内容..."></textarea></label>
             <p class="muted">回复只会发送给这位学生。</p>
             <div><button class="primary">发送回复</button></div>
           </form>`
  }`;
  shell("feedback", body, { title: "反馈详情", back });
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
  const hasDoc = stagedFiles.some(
    (s) => !["image/jpeg", "image/png", "image/webp", "video/mp4"].includes(guessMime(s.file)),
  );
  box.innerHTML =
    (hasDoc
      ? `<div class="staged-warn">提示：前端已接好文档类附件选择与展示接口；当前后端 <code>media.py</code> 仅放行 JPG / PNG / WebP / MP4，若发布被拒 (415) 需后端放宽白名单。</div>`
      : "") +
    stagedFiles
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

function addFilesToStage(fileList) {
  const incoming = Array.from(fileList || []);
  for (const file of incoming) {
    if (stagedFiles.length >= 9) {
      toast("最多添加 9 个附件");
      break;
    }
    const mime = guessMime(file);
    const entry = { file, dataUrl: "" };
    stagedFiles.push(entry);
    // CSP 仅允许 img-src 'self' data:，使用 FileReader 生成 data URL 预览
    if (mime.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        entry.dataUrl = String(reader.result || "");
        renderStagedFiles();
      };
      reader.readAsDataURL(file);
    }
  }
  renderStagedFiles();
}

async function composer(kind, rev) {
  const list = await api("groups");
  if (rev !== revision) return;
  groups = list;
  selected = new Set();
  stagedFiles = [];
  const form = ["form", "survey"].includes(kind);

  const body = `
  <form id="publish" data-kind="${kind}" class="stack">
    <div class="card stack">
      <h2>内容编辑</h2>
      <label>标题<input name="title" maxlength="120" required placeholder="请输入标题"></label>
      <label>副标题<input name="subtitle" maxlength="200" placeholder="选填，简短补充说明"></label>
      <label>正文<textarea name="body" maxlength="100000" rows="6" placeholder="输入内容，支持长文"></textarea></label>

      <div class="stack" style="gap:8px;">
        <span style="font-size:13px;font-weight:600;color:var(--text-secondary);">文件与媒体附件（最多 9 个）</span>
        <div class="dropzone" id="dropzone">
          <input name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip">
          <div class="dropzone-icon">${icon("upload")}</div>
          <b>点击选择或拖拽文件到此处</b>
          <small>支持图片（JPG/PNG/WebP ≤10MB）、MP4 视频（≤50MB）及常见文档接口（PDF/Word/Excel/PPT/CSV/TXT/ZIP）。上传走 <code>POST /api/media</code>。</small>
        </div>
        <div id="staged-files" class="staged-files"></div>
      </div>
    </div>

    ${
      form
        ? `<section class="card stack form-card">
             <div class="flex" style="justify-content:space-between;">
               <h2>题目设置</h2>
               ${btn("add", `${icon("plus")}添加题目`, "soft")}
             </div>
             <div id="questions" class="stack"></div>
             <label>截止时间（北京时间，选填）<input type="datetime-local" name="deadline"></label>
           </section>`
        : ""
    }

    <section class="card stack">
      <label>发布对象
        <select id="mode">
          <option value="all">${me.grade ? "管理范围内全体" : "全体学生"}</option>
          <option value="grade">按年级</option>
          <option value="class">按班级</option>
          <option value="students">指定学生</option>
        </select>
      </label>
      <div id="range" class="stack"></div>
      <div class="flex" style="justify-content:space-between;">
        <p id="count" class="red"></p>
        <button class="primary">确认发布</button>
      </div>
    </section>
  </form>`;

  shell(form ? "tools" : kind, body, { title: "发布" + label[kind], back: "home" });
  if (form) addQuestion();
  bindDropzone();
  await changeRange();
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
  const files = stagedFiles.length
    ? stagedFiles.map((s) => s.file)
    : Array.from(form.elements.files.files);
  if (files.length > 9) throw Error("最多选择 9 个附件");
  const questions = $$(".question").map((el) => {
    const type = el.querySelector(".type").value;
    return {
      label: el.querySelector(".q").value,
      type,
      required: el.querySelector(".req").checked,
      options: ["single", "multiple"].includes(type)
        ? el.querySelector(".options").value.trim().split(/\r?\n/)
        : [],
    };
  });
  const a = audience(),
    { total } = await api("audience", a);
  if (!confirm("确认向 " + total + " 名学生发布？")) return;
  const media = [];
  try {
    for (const file of files) {
      toast("正在上传附件 " + (media.length + 1) + "/" + files.length + "：" + file.name);
      try {
        media.push((await api("media", file)).id);
      } catch (err) {
        if (err.status === 415) {
          throw Error(
            `后端暂不支持「${file.name}」格式 (415)；当前 media.py 仅允许 JPG/PNG/WebP/MP4，请后端补充文档白名单`,
          );
        }
        throw err;
      }
    }
    const result = await api("posts", {
      kind: form.dataset.kind,
      title: data.title,
      subtitle: data.subtitle,
      body: data.body,
      questions,
      media,
      audience: a,
      deadline: data.deadline
        ? Date.parse(data.deadline + ":00+08:00") / 1000
        : null,
    });
    stagedFiles = [];
    toast("已发布给 " + result.total + " 人");
    go("home");
  } catch (e) {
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
  const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const cols = [
    "账号",
    "姓名",
    "年级",
    "班级",
    "状态",
    "提交时间",
    ...current.questions.map((q, i) => `${i + 1}.${q.label}`),
  ];
  const lines = [cols.map(cell).join(",")];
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
        .map(cell)
        .join(","),
    );
  });
  download(`${current.title}_明细汇总.csv`, lines.join("\r\n"));
  toast("已导出汇总 CSV");
}

async function accountView() {
  accountIds = new Set();
  const body = `
  <div class="admin-grid">
    <section class="card stack">
      <h2>批量导入账号</h2>
      <p class="muted">UTF-8 CSV，每批最多 100 人。${me.role === "admin" ? "教师年级留空表示全校权限。" : "仅可导入范围内学生。"}</p>
      ${btn("template", `${icon("download")}下载 CSV 模板`, "soft")}
      <form id="import" class="stack">
        <label>选择 CSV 文件<input name="file" type="file" accept=".csv" required></label>
        <button class="primary">导入账号</button>
      </form>
    </section>

    <section class="card stack">
      <div class="flex" style="justify-content:space-between;">
        <h2>账号名录</h2>
        <small id="selected" class="muted">已选 0 人</small>
      </div>
      <input id="find" placeholder="搜索姓名或账号">
      <div class="flex">
        <label class="check-row"><input id="all" type="checkbox"><span>本页全选</span></label>
        <div class="space"></div>
        ${btn("clear", "清空选择", "link")}
      </div>
      <div class="flex">
        ${btn("batch:enable", "批量启用", "soft")}
        ${btn("batch:disable", "批量停用", "soft")}
        ${btn("batch:reset", "重置密码", "danger-btn")}
      </div>
      <div class="accounts-list" id="accounts"></div>
      <div class="flex" id="pages"></div>
    </section>
  </div>`;
  shell("accounts", body, { title: "账号管理", back: "home" });
  await loadAccounts(0);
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
  $("#accounts").innerHTML =
    items
      .map(
        (u) => `<label class="item">
          ${u.role === "admin" ? "" : `<input class="acc" value="${u.id}" type="checkbox" ${accountIds.has(u.id) ? "checked" : ""}>`}
          <div class="info">
            <b>${esc(u.name)} · ${esc(u.username)}</b>
            <div class="meta">${role[u.role]}<span>·</span>${esc(u.grade + u.room) || "全校"}${u.manager && u.role === "teacher" ? "<span>·</span>可管理学生" : ""}</div>
          </div>
          <span class="state ${u.active ? (u.must_change ? "unread" : "done") : ""}">${u.active ? (u.must_change ? "待改密" : "正常") : "已停用"}</span>
        </label>`,
      )
      .join("") || empty("暂无账号");
  $("#pages").innerHTML =
    (offset ? btn("page:" + (offset - 50), "上一页", "link") : "") +
    `<small class="muted">共 ${total} 人</small><div class="space"></div>` +
    (offset + 50 < total ? btn("page:" + (offset + 50), "下一页", "link") : "");
  updateSelected();
}

function showCredentials(rows) {
  credentials = rows;
  const body = `
  <section class="card stack">
    <h2>已生成 ${rows.length} 个临时密码</h2>
    <p class="muted">离开后不再显示。请逐人安全分发，切勿发到群聊。首次登录必须改密，用完删除下载文件。</p>
    <div class="flex">
      ${btn("export", `${icon("download")}下载临时密码 CSV`, "primary")}
      ${btn("go:accounts", "返回账号管理", "soft")}
    </div>
    <div class="accounts-list">
      ${rows.map((r) => `<div class="cred-row"><b>${esc(r.username)}</b><code>${esc(r.password)}</code></div>`).join("")}
    </div>
  </section>`;
  shell("accounts", body, { title: "临时密码", back: "accounts" });
  window.scrollTo(0, 0);
}

async function batch(action) {
  const ids = [...accountIds];
  if (!ids.length || ids.length > 100) throw Error("请勾选 1 至 100 个账号");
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

/* ---------------- 路由 ---------------- */
async function render() {
  const rev = ++revision;
  credentials = [];
  window.scrollTo(0, 0);
  const [page, k, ...rest] = location.hash.slice(1).split("/");
  const back = rest.join("/") || "home";
  if (parent !== window) {
    parent.postMessage({ demo, username: me?.username }, location.origin);
  }
  if (!me) return loginView();
  if (me.must_change || page === "password") return passwordView();
  if (page === "profile") return profile();
  if (page === "accounts" && !student()) return accountView();
  if (
    page === "create" &&
    !student() &&
    ["notice", "feedback", "news", "form", "survey"].includes(k)
  ) {
    return composer(k, rev);
  }
  if (page === "write" && student()) return writeMessage(rev);
  if (page === "detail" && /^\d+$/.test(k)) return detail(k, back, rev);
  if (page === "message" && /^\d+$/.test(k)) return message(k, back, rev);
  counts = await api("home");
  if (rev !== revision) return;
  if (["news", "notice", "tools", "feedback", "posts", "todo"].includes(page)) {
    return listing(page, k, rev);
  }
  return home(rev);
}

/* ---------------- 事件处理 ---------------- */
function openLightbox(src) {
  const box = document.createElement("div");
  box.className = "lightbox";
  const img = document.createElement("img");
  img.src = src;
  img.alt = "预览图片";
  box.appendChild(img);
  box.addEventListener("click", () => box.remove());
  document.body.appendChild(box);
}

async function action(el) {
  const [key, ...rest] = el.dataset.action.split(":");
  const value = rest.join(":");
  if (key === "mode") {
    return applyMode(currentMode === "dark" ? "light" : "dark", true);
  }
  if (key === "zoom") return openLightbox(value);
  if (key === "go") return go(value);
  if (key === "demo" && demo) {
    return login({ username: value, password: "DemoOnly2026" });
  }
  if (key === "logout") {
    await api("logout", {});
    me = null;
    return go("login");
  }
  if (key === "more") return loadMore && loadMore();
  if (key === "export-results") return exportResultsCsv();
  if (key === "add") return addQuestion();
  if (key === "remove") return el.closest(".question").remove();
  if (key === "unstage") {
    stagedFiles.splice(Number(value), 1);
    return renderStagedFiles();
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
        credentials.map((x) => x.username + "," + x.password).join("\r\n"),
    );
  }
  if (key === "page") return loadAccounts(+value);
  if (key === "batch") return batch(value);
  if (key === "clear") {
    accountIds.clear();
    $$(".acc").forEach((c) => (c.checked = false));
    updateSelected();
  }
}

async function submit(form) {
  const values = new FormData(form),
    data = Object.fromEntries(values);
  if (form.id === "login") return login(data);
  if (form.id === "password") {
    if (data.new !== data.confirm) throw Error("两次密码不一致");
    await api("password", { old: data.old, new: data.new });
    me = null;
    toast("密码已修改，请重新登录");
    go("login");
  }
  if (form.id === "publish") return publish(form, data);
  if (form.id === "answer") {
    const answers = current.questions.map((q, i) => {
      const sel = values.getAll("q" + i);
      if (q.type === "multiple") return sel.map((j) => q.options[j]);
      if (q.type === "single") return q.options[sel[0]] || null;
      return sel[0];
    });
    await api("posts/" + current.id + "/submit", { answers });
    toast("提交成功");
    go("tools");
  }
  if (form.id === "write") {
    await api("messages", { ...data, teacher: Number(data.teacher) });
    toast("反馈已发送");
    go("feedback/mine");
  }
  if (form.id === "reply") {
    await api("messages/" + form.dataset.id + "/reply", data);
    toast("回复已发送");
    go("feedback");
  }
  if (form.id === "import") {
    if (data.file.size > 100000) throw Error("文件过大，请分批导入");
    const csv = await data.file.text();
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
  if (el) busy(el, () => action(el));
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

let timer;
root.addEventListener("input", (e) => {
  if (["search", "find"].includes(e.target.id)) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (e.target.isConnected) {
        (e.target.id === "search" ? findStudents() : loadAccounts(0)).catch(
          (err) => toast(err.message),
        );
      }
    }, 250);
  }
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

async function start() {
  applyMode(getInitialMode(), false);
  demo = (await api("config")).demo;
  try {
    me = await api("me");
  } catch (e) {
    if (location.hash !== "#login") go("login");
  }
  await render();
}

start().catch((e) => toast(e.message));
