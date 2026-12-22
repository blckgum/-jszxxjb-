"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const root = $("#app");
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
};
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const brand = `<div class="brand"><img src="/static/logo.svg" alt="">红柳云</div>`;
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
let me,
  demo,
  counts = {},
  toastTimer,
  revision = 0;
const student = () => me.role === "student";
const btn = (action, title, cls = "") =>
  `<button type="button" class="${cls}" data-action="${action}">${title}</button>`;
const empty = (t) => `<div class="empty">${t}</div>`;
function toast(s) {
  $("#toast").textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 3200);
}
async function api(path, data, method) {
  const file = data instanceof File;
  const headers = { "X-HLY": "1" };
  if (data) headers["Content-Type"] = file ? data.type : "application/json";
  const res = await fetch("/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers,
    body: file ? data : JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({ detail: "服务器暂时无法响应" }));
  if (!res.ok) {
    if (res.status === 401 && path !== "login") {
      me = null;
      go("login");
    }
    throw Error(json.detail || "操作失败");
  }
  return json;
}
function go(page) {
  if (location.hash === "#" + page) render();
  else location.hash = page;
}
function head(title, back = "home") {
  return `<header class="top">${btn("go:" + back, icon("back"))}<b>${esc(title)}</b><div class="space"></div></header>`;
}
function frame(tab, body) {
  const badges = student()
    ? {
        notice: counts.notices,
        feedback: counts.feedback,
        tools: counts.pending,
      }
    : { feedback: counts.pending };
  const title = tab === "home" ? brand : `<b>${label[tab]}</b>`;
  const nav = ["home", "news", "notice", "tools", "feedback"]
    .map((k) =>
      btn(
        "go:" + k,
        icon(k) + label[k] + (badges[k] ? '<i class="dot"></i>' : ""),
        tab === k ? "active" : "",
      ),
    )
    .join("");
  root.innerHTML = `<header class="top">${title}<div class="space"></div>${demo ? '<span class="tag">演示</span>' : ""}
 ${btn("go:profile", `<span class="avatar">${esc(me.name[0])}</span>${role[me.role]}端${icon("down")}`, "flex profile")}</header>
 <main>${body}</main><nav>${nav}</nav>`;
}
function section(title, target, rows) {
  return `<section class="card"><div class="section"><h2>${title}</h2>${btn("go:" + target, "查看全部" + icon("arrow"))}</div>${rows || empty("暂无内容")}</section>`;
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
  } else
    text = ["form", "survey"].includes(p.kind)
      ? `${p.submitted}/${p.total} 已交`
      : `${p.reads}/${p.total} 已读`;
  return btn(
    "go:detail/" + p.id + "/" + back,
    `<span class="badge ${p.kind}">${label[p.kind]}</span>
 <div class="info"><b>${esc(p.title)}</b><div class="meta">${esc(student() ? p.publisher : p.audience)}<span>·</span>${date(p.created)}</div></div>
 <span class="state ${status}">${text}</span>`,
    "item",
  );
}
function messageRow(m, back) {
  return btn(
    "go:message/" + m.id + "/" + back,
    `<span class="avatar">${esc(m.name[0])}</span>
 <div class="info"><b>${esc(m.title)}</b><div class="meta">${esc(m.name)} · ${date(m.created)}</div></div>
 <span class="state ${m.reply_post ? "" : "unread"}">${m.reply_post ? "已回复" : "待回复"}</span>`,
    "item",
  );
}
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
  const today = `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日　星期${"日一二三四五六"[d.getUTCDay()]}`;
  const sub = student()
    ? "上海市金山中学"
    : `还有 <strong>${counts.pending}</strong> 条反馈待回复`;
  return `<div class="hero"><small>${icon("calendar")}${today}</small><h1>${greet}，${esc(me.name)}</h1><p>${sub}</p></div>`;
}
async function home(rev) {
  const [posts, other] = await Promise.all([
    api(student() ? "posts?state=todo&limit=4" : "posts?limit=4"),
    api(
      student() ? "posts?kind=news&limit=3" : "messages?pending=true&limit=3",
    ),
  ]);
  if (rev !== revision) return;
  let actions;
  if (student()) {
    actions = `<section class="card stats">${[
      ["notice", "未读通知", counts.notices],
      ["feedback", "未读反馈", counts.feedback],
      ["tools", "待填项目", counts.pending],
    ]
      .map(([key, title, n]) =>
        btn("go:" + key + "/new", `<strong>${n}</strong>${title}`, key),
      )
      .join("")}</section>`;
  } else {
    const list = [
      ["notice", "发布通知"],
      ["news", "发布资讯"],
      ["form", "发布填报"],
      ["survey", "创建问卷"],
      ["feedback", "发布反馈"],
      me.manager || me.role === "admin"
        ? ["accounts", "账号管理"]
        : ["key", "修改密码"],
    ];
    actions = `<section class="card grid">${list
      .map(([k, title]) =>
        btn(
          "go:" +
            (k === "accounts" ? k : k === "key" ? "password" : "create/" + k),
          `<span class="glyph">${icon(k === "notice" ? "megaphone" : k)}</span>${title}`,
          "action " + (k === "key" ? "accounts" : k),
        ),
      )
      .join("")}</section>`;
  }
  frame(
    "home",
    hero() +
      actions +
      section(
        student() ? "我的待办" : "最近发布",
        student() ? "todo" : "posts",
        posts.map((p) => postRow(p, "home")).join(""),
      ) +
      (student()
        ? section(
            "最新资讯",
            "news",
            other.map((p) => postRow(p, "home")).join(""),
          )
        : section(
            "学生反馈",
            "feedback",
            other.map((m) => messageRow(m, "home")).join(""),
          )) +
      '<center class="block"></center>',
  );
}
function loginView() {
  root.innerHTML = `<main class="login">${brand}<div class="hero"><h2>上海市金山中学</h2><p>新疆学生智慧管理系统</p></div><section class="card stack"><h2>账号登录</h2>
 
 <form id="login" class="stack"><label>账号<input name="username" autocomplete="username" required placeholder="请输入账号"></label>
 <label>密码<input type="password" name="password" required autocomplete="current-password" placeholder="请输入密码"></label>
 <button class="primary">登录</button></form>
 ${
   demo
     ? `<small>快捷体验 · 请勿录入真实学生信息</small><div class="flex">${Object.keys(
         role,
       )
         .map((k) => btn("demo:" + k, role[k] + "端", "soft"))
         .join("")}</div>`
     : ""
 }</section></main>`;
}
async function login(data) {
  me = await api("login", data);
  go(me.must_change ? "password" : "home");
}
function profile() {
  root.innerHTML =
    head("个人中心") +
    `<main><section class="card stack">
 <div class="flex"><span class="avatar">${esc(me.name[0])}</span><div><h2>${esc(me.name)}</h2><small>${role[me.role]} · ${esc(me.username)}</small></div></div>
 <p>${esc(me.grade + me.room) || "全校范围"}</p>${btn("go:password", "修改密码", "soft")}${btn("logout", "退出登录", "primary")}
 </section>${
   demo
     ? `<section class="card stack"><h2>切换演示身份</h2>${Object.keys(role)
         .map((k) => btn("demo:" + k, role[k] + "端", "soft"))
         .join(
           "",
         )}<small>演示密码 DemoOnly2026 · 仅供虚构数据试用</small></section>`
     : ""
 }</main>`;
}
function password() {
  root.innerHTML =
    (me.must_change ? "" : head("修改密码", "profile")) +
    `<main><form class="stack card" id="password">
 <h2>${me.must_change ? "首次登录，请修改临时密码" : "设置新密码"}</h2>
 <label>原密码<input name="old" type="password" required autocomplete="current-password"></label>
 <label>新密码<input name="new" type="password" required minlength="10" maxlength="128" placeholder="至少 10 位" autocomplete="new-password"></label>
 <label>确认新密码<input name="confirm" type="password" required autocomplete="new-password"></label>
 <button class="primary">修改并重新登录</button>${btn("logout", "退出登录", "soft")}</form></main>`;
}
let loadMore;
async function listing(page, filter, rev) {
  const msgs = page === "feedback" && (student() ? filter === "mine" : !filter);
  const full = ["posts", "todo"].includes(page);
  const path = page + (filter ? "/" + filter : "");
  let controls = "";
  if (!student() && !full) {
    controls =
      page === "tools"
        ? `<div class="flex">${btn("go:create/form", "发布填报", "primary")}${btn("go:create/survey", "创建问卷", "soft")}</div>`
        : btn("go:create/" + page, "发布" + label[page], "primary");
  }
  if (student() && page === "feedback")
    controls = btn("go:write", "提交反馈", "primary");
  let tabs = [];
  if (page === "feedback")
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
  if (student() && ["tools", "notice"].includes(page))
    tabs = [
      ["", "全部"],
      ["new", page === "tools" ? "待填写" : "未读"],
    ];
  const content =
    controls +
    `<section class="card">${tabs.length ? `<div class="tabs">${tabs.map(([k, t]) => btn("go:" + page + (k ? "/" + k : ""), t, (filter || "") === k ? "active" : "")).join("")}</div>` : ""}<div id="rows"></div><div id="more"></div></section>`;
  if (full) root.innerHTML = head(label[page]) + `<main>${content}</main>`;
  else frame(page, content);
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
      rows
        .map((r) => (msgs ? messageRow(r, path) : postRow(r, path)))
        .join("") || (!before ? empty("暂无内容") : ""),
    );
    $("#more").innerHTML =
      rows.length === 20 ? btn("more", "加载更多", "soft block") : "";
    if (rows.length) before = rows[rows.length - 1].id;
  };
  await loadMore();
}
function question(q, i, answers) {
  const name = "q" + i,
    value = answers?.[i],
    req = q.required ? "required" : "";
  let body;
  if (answers)
    body = `<div class="aside">${esc(Array.isArray(value) ? value.join("、") : value) || "未填写"}</div>`;
  else if (q.type === "short")
    body = `<input name="${name}" maxlength="300" ${req}>`;
  else if (q.type === "long")
    body = `<textarea name="${name}" maxlength="5000" ${req}></textarea>`;
  else
    body = q.options
      .map(
        (s, j) =>
          `<label><input name="${name}" type="${q.type === "single" ? "radio" : "checkbox"}" value="${j}">${esc(s)}</label>`,
      )
      .join("");
  return `<fieldset><legend>${i + 1}. ${esc(q.label)} ${q.required ? '<span class="red">*</span>' : ""} <small>${types[q.type]}</small></legend>${body}</fieldset>`;
}
let current;
async function detail(id, back, rev) {
  const p = await api("posts/" + id);
  if (student() && !p.read_at) await api("posts/" + id + "/read", {});
  if (rev !== revision) return;
  current = p;
  const files = p.media
    .map((f) =>
      f.type === "video/mp4"
        ? `<video controls playsinline preload="metadata" src="/api/media/${f.id}"></video>`
        : `<img loading="lazy" alt="发布图片" src="/api/media/${f.id}">`,
    )
    .join("");
  const closed = p.deadline && p.deadline <= Date.now() / 1000;
  const questions = p.questions
    .map((q, i) => question(q, i, p.answers))
    .join("");
  const fill =
    student() && questions
      ? `<form class="card stack" id="answer">
 <h2>${p.sent_at ? "已提交" : closed ? "已截止" : "填写" + label[p.kind]}</h2><small>实名提交 · 发布者可查看回答</small>
 <fieldset class="stack" ${closed || p.sent_at ? "disabled" : ""}>${questions}
 ${!closed && !p.sent_at ? '<button class="primary">确认提交</button>' : ""}</fieldset></form>`
      : "";
  const results = !student()
    ? `<section class="card stack"><h2>${p.reads}/${p.total} 人已读 ${questions ? " · " + p.submitted + " 人已提交" : ""}</h2><p>${esc(p.audience)}</p>
 ${questions ? `<details><summary>查看题目</summary>${p.questions.map((q, i) => `<p class="block">${i + 1}. ${esc(q.label)} ${q.required ? "*" : ""}</p><small>${esc(q.options.join(" / "))}</small>`).join("")}</details>` : ""}
 <div id="results"></div><div id="more">${btn("more", "查看收件明细", "soft")}</div></section>`
    : "";
  root.innerHTML =
    head(label[p.kind] + "详情", back) +
    `<main><article class="card stack">
 <h1>${esc(p.title)}</h1>${p.subtitle ? `<p class="subtitle">${esc(p.subtitle)}</p>` : ""}
 <div class="meta">${esc(p.publisher)} · ${date(p.created, true)}</div>
 ${p.deadline ? `<p class="red">截止时间　${date(p.deadline, true)}</p>` : ""}
 <div class="body">${esc(p.body)}</div>${files}</article>${fill}${results}</main>`;
  let offset = 0;
  loadMore = async () => {
    const rows = await api("posts/" + id + "/results?offset=" + offset);
    if (rev !== revision) return;
    $("#results").insertAdjacentHTML(
      "beforeend",
      rows
        .map(
          (
            r,
          ) => `<div class="block">${esc(r.grade + r.room + " " + r.name + " " + r.username)}
   <small>${r.sent_at ? "已交 " + date(r.sent_at) : r.read_at ? "已读" : "未读"}</small>
   ${r.answers ? `<details><summary class="link">查看回答</summary>${p.questions.map((q, i) => question(q, i, r.answers)).join("")}</details>` : ""}</div>`,
        )
        .join(""),
    );
    offset += rows.length;
    $("#more").innerHTML =
      offset < p.total ? btn("more", "加载更多", "soft") : "";
  };
}
async function writeMessage(rev) {
  const teachers = await api("teachers");
  if (rev !== revision) return;
  root.innerHTML =
    head("提交反馈", "feedback") +
    `<main><form id="write" class="card stack">
 <label>发送给<select name="teacher" required><option value="">选择接收人</option>${teachers.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>
 <label>标题<input name="title" required maxlength="120"></label><label>内容<textarea name="body" maxlength="5000" required></textarea></label>
 <p class="muted">仅你和所选老师可见。每人一小时最多提交一条反馈。</p><button class="primary">提交反馈</button></form></main>`;
}
async function message(id, back, rev) {
  const m = await api("messages/" + id);
  if (student() && m.reply_post)
    await api("posts/" + m.reply_post + "/read", {});
  if (rev !== revision) return;
  root.innerHTML =
    head("反馈详情", back) +
    `<main><section class="card stack"><h2>${esc(m.title)}</h2>
 <small>${student() ? "发送给 " : esc(m.grade + m.room)}${esc(m.name)} · ${date(m.created, true)}</small><p class="body">${esc(m.body)}</p></section>
 ${
   m.reply
     ? `<section class="card stack"><h2>回复内容</h2><p class="body">${esc(m.reply)}</p></section>`
     : student()
       ? empty("等待老师回复")
       : `<form class="card stack" id="reply" data-id="${m.id}"><label>回复学生<textarea name="body" required maxlength="10000"></textarea></label>
 <p class="muted">回复只会发送给这位学生。</p><button class="primary">发送回复</button></form>`
 }</main>`;
}
const types = { single: "单选", multiple: "多选", short: "短答", long: "长答" };
let groups = [],
  selected = new Set(),
  audRev = 0,
  searchRev = 0;
const opts = (values) =>
  values.map((s) => `<option>${esc(s)}</option>`).join("");
function addQuestion() {
  $("#questions").insertAdjacentHTML(
    "beforeend",
    `<section class="question stack">
 <div class="flex"><select aria-label="题型" class="type">${Object.keys(types)
   .map((k) => `<option value="${k}">${types[k]}</option>`)
   .join("")}</select>
 <label style="flex-shrink:0"><input type="checkbox" class="req" checked>必填</label>${btn("remove", "删除", "link")}</div>
 <input placeholder="题目" class="q" maxlength="300" required>
 <textarea class="options" placeholder="每行一个选项，至少两项" required></textarea></section>`,
  );
}
async function composer(kind, rev) {
  const list = await api("groups");
  if (rev !== revision) return;
  groups = list;
  selected = new Set();
  const form = ["form", "survey"].includes(kind);
  root.innerHTML =
    head("发布" + label[kind]) +
    `<main><form id="publish" data-kind="${kind}">
 <div class="card stack">
 <label>标题<input name="title" maxlength="120" required placeholder="请输入标题"></label>
 <label>副标题<input name="subtitle" maxlength="200" placeholder="选填"></label>
 <label>正文<textarea name="body" maxlength="100000" rows="6" placeholder="输入内容，支持长文"></textarea></label>
 <label>图片和视频<input name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4"></label>
 <small>最多 9 个附件，单张图片 10 MB 以内，MP4 视频 50 MB 以内。</small></div>
 ${
   form
     ? `<section class="card stack"><h2>题目设置</h2><div id="questions" class="stack"></div>${btn("add", "＋ 添加题目", "soft")}
 <label>截止时间（北京时间，选填）<input type="datetime-local" name="deadline"></label></section>`
     : ""
 }
 <section class="card stack"><label>发布对象<select id="mode"><option value="all">${me.grade ? "管理范围内全体" : "全体学生"}</option>
 <option value="grade">按年级</option><option value="class">按班级</option><option value="students">指定学生</option></select></label>
 <div id="range" class="stack"></div><p id="count" class="red"></p><button class="primary">确认发布</button></section></form></main>`;
  if (form) addQuestion();
  await changeRange();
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
    if (rev === audRev && $("#count"))
      $("#count").textContent = "预计发送给 " + total + " 名学生";
  } catch (e) {
    if (rev === audRev && $("#count")) $("#count").textContent = e.message;
  }
}
async function findStudents(offset = 0) {
  const rev = ++searchRev;
  const rows = await api(
    "students?q=" +
      encodeURIComponent($("#search").value) +
      "&offset=" +
      offset,
  );
  if (rev !== searchRev || !$("#choices")) return;
  const html = rows
    .map(
      (r) =>
        `<label><input type="checkbox" class="recipient" value="${r.id}" ${selected.has(r.id) ? "checked" : ""}>${esc(r.name + " · " + r.grade + r.room + " · " + r.username)}</label>`,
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
  if ($("#room"))
    $("#room").innerHTML = opts(
      groups.filter((g) => g.grade === $("#grade").value).map((g) => g.room),
    );
}
async function publish(form, data) {
  const files = Array.from(form.elements.files.files);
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
      toast("正在上传附件 " + (media.length + 1) + "/" + files.length);
      media.push((await api("media", file)).id);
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
    toast("已发布给 " + result.total + " 人");
    go("home");
  } catch (e) {
    await Promise.allSettled(
      media.map((id) => api("media/" + id, null, "DELETE")),
    );
    throw e;
  }
}
let accountIds = new Set(),
  credentials = [],
  accOffset = 0,
  accRev = 0;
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
async function accountView() {
  accountIds = new Set();
  root.innerHTML =
    head("账号管理") +
    `<main><div class="card stack"><h2>批量导入</h2>
 <p class="muted">UTF-8 CSV，每批最多 100 人。${me.role === "admin" ? "教师年级留空表示全校权限。" : "仅可导入范围内学生。"}</p>
 ${btn("template", "下载 CSV 模板", "link")}
 <form id="import" class="stack"><input name="file" type="file" accept=".csv" required><button class="primary">导入账号</button></form></div>
 <div class="card stack"><input id="find" placeholder="搜索姓名或账号">
 <div class="flex"><label><input id="all" type="checkbox">本页全选</label><div class="space"></div><small id="selected"></small>${btn("clear", "清空选择", "link")}</div>
 <div class="flex">${btn("batch:enable", "批量启用", "soft")}${btn("batch:disable", "批量停用", "soft")}${btn("batch:reset", "重置密码", "soft")}</div>
 <div class="accounts-list" id="accounts"></div><div class="flex" id="pages"></div></div></main>`;
  await loadAccounts(0);
}
function updateSelected() {
  $("#selected").textContent = "已选 " + accountIds.size + " 人";
  $("#all").checked =
    $$(".acc").length > 0 && $$(".acc").every((el) => el.checked);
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
 <div class="info"><b>${esc(u.name)}　${esc(u.username)}</b><small>${role[u.role]}　${esc(u.grade + u.room)}${u.manager && u.role === "teacher" ? " · 可管理学生" : ""}</small></div>
 <small>${u.active ? (u.must_change ? "待改密" : "正常") : "已停用"}</small></label>`,
      )
      .join("") || empty("暂无账号");
  $("#pages").innerHTML =
    (offset ? btn("page:" + (offset - 50), "上一页", "link") : "") +
    `<small>共 ${total} 人</small><div class="space"></div>` +
    (offset + 50 < total ? btn("page:" + (offset + 50), "下一页", "link") : "");
  updateSelected();
}
function showCredentials(rows) {
  credentials = rows;
  root.innerHTML =
    head("临时密码", "accounts") +
    `<main><section class="card stack"><h2>已生成 ${rows.length} 个临时密码</h2>
 <p class="muted">离开后不再显示。请逐人安全分发，切勿发到群聊。首次登录必须改密，用完删除下载文件。</p>
 ${btn("export", "下载临时密码 CSV", "primary")}${btn("go:accounts", "返回账号管理", "soft")}
 ${rows.map((r) => `<div class="item"><b>${esc(r.username)}</b><div class="space"></div><code>${esc(r.password)}</code></div>`).join("")}</section></main>`;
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
  )
    return;
  const result = await api("accounts/batch", { ids, action });
  if (result.credentials.length) showCredentials(result.credentials);
  else {
    accountIds.clear();
    await loadAccounts(accOffset);
    toast("已更新 " + result.total + " 个账号");
  }
}
async function render() {
  const rev = ++revision;
  credentials = [];
  window.scrollTo(0, 0);
  const [page, k, ...rest] = location.hash.slice(1).split("/");
  const back = rest.join("/") || "home";
  if (parent !== window)
    parent.postMessage({ demo, username: me?.username }, location.origin);
  if (!me) return loginView();
  if (me.must_change || page === "password") return password();
  if (page === "profile") return profile();
  if (page === "accounts" && !student()) return accountView();
  if (
    page === "create" &&
    !student() &&
    ["notice", "feedback", "news", "form", "survey"].includes(k)
  )
    return composer(k, rev);
  if (page === "write" && student()) return writeMessage(rev);
  if (page === "detail" && /^\d+$/.test(k)) return detail(k, back, rev);
  if (page === "message" && /^\d+$/.test(k)) return message(k, back, rev);
  counts = await api("home");
  if (rev !== revision) return;
  if (["news", "notice", "tools", "feedback", "posts", "todo"].includes(page))
    return listing(page, k, rev);
  return home(rev);
}
async function action(el) {
  const [key, value] = el.dataset.action.split(":");
  if (key === "go") return go(value);
  if (key === "demo" && demo)
    return login({ username: value, password: "DemoOnly2026" });
  if (key === "logout") {
    await api("logout", {});
    me = null;
    return go("login");
  }
  if (key === "more") return loadMore();
  if (key === "add") addQuestion();
  if (key === "remove") el.closest(".question").remove();
  if (key === "next") return findStudents(+value);
  if (key === "template")
    download(
      "红柳云账号导入模板.csv",
      header +
        "\r\ns001,示例同学,学生,高一,1班,否\r\n" +
        (me.role === "admin" ? "t001,示例老师,教师,高一,1班,否\r\n" : ""),
    );
  if (key === "export")
    download(
      "临时密码.csv",
      "账号,临时密码\r\n" +
        credentials.map((x) => x.username + "," + x.password).join("\r\n"),
    );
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
      const selected = values.getAll("q" + i);
      if (q.type === "multiple") return selected.map((j) => q.options[j]);
      if (q.type === "single") return q.options[selected[0]] || null;
      return selected[0];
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
    if (confirm("确认导入该文件中的账号？请先核对角色、年级、班级和管理权限。"))
      showCredentials(await api("accounts/import", { csv }));
  }
}
async function busy(button, fn) {
  if (button.disabled) return;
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
      if (e.target.isConnected)
        (e.target.id === "search" ? findStudents() : loadAccounts(0)).catch(
          (e) => toast(e.message),
        );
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
  )
    login({ username: e.data.login, password: "DemoOnly2026" }).catch((e) =>
      toast(e.message),
    );
});
async function start() {
  demo = (await api("config")).demo;
  try {
    me = await api("me");
  } catch (e) {
    if (location.hash !== "#login") go("login");
  }
  await render();
}
start().catch((e) => toast(e.message));
