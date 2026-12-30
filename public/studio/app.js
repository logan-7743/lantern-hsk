/* Creator dashboard front end. Plain JS, no dependencies. Every record is escaped before it reaches the page. */
"use strict";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const has = (n) => n !== null && n !== undefined && n !== "";
const fmt = (n) => (has(n) ? Number(n).toLocaleString() : "–");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// Color follows the platform everywhere on the page.
const COLORS = { xhs: "var(--series-red)", bilibili: "var(--series-blue)", youtube: "var(--series-aqua)" };
const colorOf = (p) => COLORS[p] || "var(--text-secondary)";
const METRICS = ["views", "likes", "comments", "saves", "shares"];
const STATUS = { live: ["good", "✓", "Posted"], scheduled: ["info", "◷", "Scheduled"], "in review": ["warn", "…", "In review"], draft: ["", "✎", "Draft"],
  planned: ["", "○", "Idea"], rejected: ["bad", "✕", "Rejected"], deleted: ["bad", "✕", "Deleted"] };
// The hosted, read-only copy names its data address on <body>; here on the computer it is the built file.
const SRC = document.body.dataset.src;
let D = null, PN = {};

const dot = (p) => `<span class="dot" style="background:${colorOf(p)}"></span>`;
const plat = (p) => (p ? `<span class="plat">${dot(p)}${esc(PN[p] || p)}</span>` : "–");
const delta = (n, none = "") => (has(n) ? `<span class="d ${n > 0 ? "up" : n < 0 ? "down" : "flat"}">${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toLocaleString()}</span>` : none ? `<span class="d flat">${none}</span>` : "");
const dayOf = (iso) => new Date(iso.length === 10 ? iso + "T00:00" : iso);
const shortDay = (iso) => dayOf(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const time = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const when = (iso, hasTime) => { if (!iso) return "–"; const d = dayOf(iso); return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined }) + (hasTime ? ", " + time(iso) : ""); };
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plusDays = (iso, n) => { const d = dayOf(iso); d.setDate(d.getDate() + n); return key(d); };
const relDay = (iso) => { const k = iso.slice(0, 10); return k === D.today ? "Today" : k === plusDays(D.today, 1) ? "Tomorrow" : dayOf(k).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }); };
// Records often read "Working name: 中文标题 (was …)". Show the title people see on the platform.
const clean = (t) => String(t || "").replace(/\s*\((was|Bili:)[^)]*\)+/g, "").replace(/^[^:：]{1,60}:\s+(?=.*[\u4e00-\u9fff])/, "").trim();
const status = (s) => { const [c, i, l] = STATUS[s.status] || ["", "•", s.status]; return `<span class="status ${c}"><i aria-hidden="true">${i}</i>${esc(l)}${s.inferred ? "?" : ""}</span>`; };
const importer = (n) => D.importers.find((i) => i.name === n);
const panelOf = (n) => { const i = importer(n); return i && i.state === "ok" ? i.panel : null; };
// Link taps leave out the owner's own unless asked: `owner` holds those, in the same shape.
let withMe = false; try { withMe = localStorage.getItem("with-me") === "1"; } catch { /* private window */ }
function linksPanel() {
  const L = panelOf("links"); if (!L || !L.owner || !withMe) return L;
  const add = (a, b) => { const o = { ...a }; Object.entries(b || {}).forEach(([k, v]) => { if (typeof v === "number") o[k] = (o[k] || 0) + v; }); return o; };
  const days = {}; [...L.by_day, ...(L.owner.by_day || [])].forEach((d) => (days[d.day] = { ...add(days[d.day] || {}, d), day: d.day }));
  return { ...L, totals: add(L.totals, L.owner.totals), by_day: Object.values(days).sort((a, b) => a.day.localeCompare(b.day)) };
}
const meToggle = () => (panelOf("links")?.owner ? `<label class="me"><input type="checkbox" data-me ${withMe ? "checked" : ""}> Include my own visits</label>` : "");
document.addEventListener("change", (e) => { if (!e.target.matches("[data-me]")) return; withMe = e.target.checked; try { localStorage.setItem("with-me", withMe ? "1" : "0"); } catch { /* fine */ } show(); $("[data-me]")?.focus(); });

/* ------------------------------------------------------------ tooltip */
const tip = $("#tooltip");
function showTip(html, x, y) { tip.innerHTML = html; tip.hidden = false; const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - r.width - 8)) + "px"; tip.style.top = Math.max(8, y - r.height - 12) + "px"; }
const hideTip = () => { tip.hidden = true; };
document.addEventListener("mousemove", (e) => { const t = e.target.closest?.("[data-tip]"); if (t) showTip(t.dataset.tip, e.clientX, e.clientY); });
document.addEventListener("mouseout", (e) => { if (e.target.closest?.("[data-tip]")) hideTip(); });
document.addEventListener("focusin", (e) => { const t = e.target.closest?.("[data-tip]"); if (t) { const r = t.getBoundingClientRect(); showTip(t.dataset.tip, r.left, r.top); } });
document.addEventListener("focusout", hideTip);

/* ------------------------------------------------------------ charts */
function niceTicks(lo, hi, n = 3) {
  const raw = Math.max(1, hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw));
  const out = []; for (let v = Math.floor(lo / step) * step; ; v += step) { out.push(v); if (v >= hi) break; } return out;
}
// One series per chart: each platform keeps its own scale, so a small account's growth is not flattened by a big one.
function lineChart(el, points, color, name) {
  const pts = points.filter((p) => has(p.value));
  if (pts.length < 2) { el.innerHTML = `<p class="muted">Not enough days yet for a chart.</p>`; return; }
  const W = Math.max(260, el.clientWidth || 480), H = 190, m = { l: 48, r: 16, t: 14, b: 28 };
  const vals = pts.map((p) => p.value), ticks = niceTicks(Math.min(...vals), Math.max(...vals)), lo = ticks[0], hi = ticks[ticks.length - 1];
  const t0 = +dayOf(pts[0].day), t1 = +dayOf(pts[pts.length - 1].day);
  const x = (p) => m.l + ((+dayOf(p.day) - t0) / (t1 - t0)) * (W - m.l - m.r), y = (v) => H - m.b - ((v - lo) / (hi - lo)) * (H - m.t - m.b);
  const line = pts.map((p, i) => (i ? "L" : "M") + x(p).toFixed(1) + "," + y(p.value).toFixed(1)).join(""), last = pts[pts.length - 1];
  let lastX = -99; const xl = pts.map((p, i) => { const px = x(p), end = i === pts.length - 1; if (!end && (px - lastX < 76 || x(last) - px < 100)) return ""; lastX = px; return `<text x="${px}" y="${H - 6}" text-anchor="${end ? "end" : i ? "middle" : "start"}">${shortDay(p.day)}</text>`; }).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" tabindex="0" aria-label="${esc(name)}: ${esc(pts.map((p) => `${shortDay(p.day)} ${fmt(p.value)}`).join(", "))}">
    <g class="grid">${ticks.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/>`).join("")}</g>
    <g class="axis">${ticks.map((v) => `<text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString()}</text>`).join("")}${xl}</g>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <line class="xh" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><circle class="pt" cx="${x(last)}" cy="${y(last.value)}" r="5" fill="${color}"/></svg>`;
  const svg = el.querySelector("svg"), xh = el.querySelector(".xh"), c = el.querySelector(".pt"); let at = pts.length - 1;
  const mark = (i, cx, cy) => { at = i; const p = pts[i]; xh.setAttribute("x1", x(p)); xh.setAttribute("x2", x(p)); xh.setAttribute("visibility", "visible"); c.setAttribute("cx", x(p)); c.setAttribute("cy", y(p.value));
    const g = i ? p.value - pts[i - 1].value : null; showTip(`<b>${fmt(p.value)}</b> ${esc(name.toLowerCase())}<br><span class="muted">${shortDay(p.day)}${g === null ? "" : ` · ${g >= 0 ? "+" : "−"}${Math.abs(g).toLocaleString()} since ${shortDay(pts[i - 1].day)}`}</span>`, cx, cy); };
  const off = () => { xh.setAttribute("visibility", "hidden"); c.setAttribute("cx", x(last)); c.setAttribute("cy", y(last.value)); hideTip(); };
  svg.addEventListener("pointermove", (e) => { const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W; let b = 0; pts.forEach((p, i) => { if (Math.abs(x(p) - px) < Math.abs(x(pts[b]) - px)) b = i; }); mark(b, e.clientX, e.clientY); });
  svg.addEventListener("pointerleave", off); svg.addEventListener("blur", off);
  svg.addEventListener("keydown", (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s) return; e.preventDefault(); const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, at + s)); mark(i, r.left + (x(pts[i]) / W) * r.width, r.top + 40); });
}
// rows: { label (html), value, color, tip? }
const bars = (rows, tight) => { const max = Math.max(1, ...rows.map((r) => r.value)); return `<div class="bars${tight ? " tight" : ""}">${rows.map((r) => `<div class="bar"${r.tip ? ` data-tip="${esc(r.tip)}" tabindex="0"` : ""}><div class="bl">${r.label}</div><div class="bt"><span style="width:${(r.value / max) * 100}%;background:${r.color}"></span></div><b>${fmt(r.value)}</b></div>`).join("")}</div>`; };

/* ------------------------------------------------------------ overview */
// The same video on two platforms at the same time is one entry with two dots.
function grouped(items) {
  const m = new Map();
  items.forEach((s) => { const k = `${s.when}|${s.status}|${clean(s.title)}`; if (!m.has(k)) m.set(k, { ...s, platforms: [] }); const g = m.get(k); if (s.platform && !g.platforms.includes(s.platform)) g.platforms.push(s.platform); g.conflict = g.conflict || s.conflict; });
  return [...m.values()].sort((a, b) => a.when.localeCompare(b.when));
}
function renderOverview() {
  const M = D.metrics, B = M.breakdown, F = M.followers, ps = Object.keys(B), links = linksPanel();
  const fp = D.platform_order.filter((p) => F[p] && has(F[p].latest)).sort((a, b) => F[b].latest - F[a].latest);
  const sum = (o, k) => o.reduce((a, x) => a + (k(x) || 0), 0), any = (o, k) => o.some((x) => has(k(x)));
  const fc = any(fp, (p) => F[p].change) ? sum(fp, (p) => F[p].change) : null;
  const since = ps.map((p) => B[p].prev_day).filter(Boolean).sort()[0];
  const next = grouped(D.schedule.filter((s) => s.when && s.precision === "day" && s.when.slice(0, 10) >= D.today && ["scheduled", "in review", "draft"].includes(s.status)));
  const byDay = {}; next.forEach((s) => (byDay[s.when.slice(0, 10)] ||= []).push(s));
  const recent = M.posts.filter((p) => p.published && p.published >= plusDays(D.today, -14) && has(p.views)).sort((a, b) => b.views - a.views);
  const missing = ["youtube", "x", "instagram", "tiktok"].filter((p) => !B[p] && !F[p]).map((p) => PN[p]);
  const taps = links ? Object.entries(links.totals).filter(([n]) => n !== "visit").sort((a, b) => b[1] - a[1]) : [];

  $("#page-overview").innerHTML = `
  <section class="card hero">
    <div><div class="label">Followers</div><div class="huge">${fmt(sum(fp, (p) => F[p].latest))}</div>${has(fc) ? `<div class="big-d">${delta(fc)} <span class="muted">since the day before</span></div>` : ""}</div>
    <ul>${fp.map((p) => `<li>${plat(p)}<b>${fmt(F[p].latest)}</b>${delta(F[p].change) || '<span class="d"></span>'}</li>`).join("")}${missing.length ? `<li class="muted">Not connected yet: ${esc(missing.join(", "))}.${SRC ? "" : ' <a href="#setup">See setup</a>'}</li>` : ""}</ul>
  </section>
  <section class="tiles">${METRICS.map((m) => `<div class="card tile" tabindex="0" data-tip="${esc(ps.map((p) => `${esc(PN[p])}: <b>${fmt(B[p][m])}</b> ${delta(B[p][m + "_change"])}`).join("<br>"))}"><div class="label">${cap(m)}</div><div class="value">${fmt(sum(ps, (p) => B[p][m]))}</div>${delta(any(ps, (p) => B[p][m + "_change"]) ? sum(ps, (p) => B[p][m + "_change"]) : null, "–")}</div>`).join("")}</section>
  ${since ? `<p class="note">All tracked posts on ${esc(ps.map((p) => PN[p]).join(" and "))}. Green is the gain since ${shortDay(since)}.</p>` : ""}
  <section class="cols">
    <div class="card"><h3>Coming up</h3>${Object.keys(byDay).length ? Object.entries(byDay).slice(0, 5).map(([d, list]) => { const slot = {}; list.forEach((s) => s.conflict && (slot[s.when] = (slot[s.when] || 0) + 1)); const c = Object.entries(slot).find(([, n]) => n > 1);
      return `<div class="day"><h4>${esc(relDay(d))}</h4>${list.map((s) => `<div class="up-row"><time>${s.has_time ? time(s.when) : ""}</time><div><b>${esc(clean(s.title))}</b><div class="meta">${status(s)}${s.platforms.map(plat).join("")}</div></div></div>`).join("")}${c ? `<p class="warnline"><i aria-hidden="true">!</i>${c[1]} posts share the ${time(c[0])} slot</p>` : ""}</div>`; }).join("") : '<p class="muted">Nothing scheduled.</p>'}<a class="go" href="#schedule">Full schedule</a></div>
    <div class="card"><h3>Views, last two weeks’ posts</h3><div class="legend">${[...new Set(recent.map((p) => p.platform))].map(plat).join("")}</div>${recent.length ? bars(recent.slice(0, 8).map((p) => ({ label: esc(clean(p.title || p.id)), value: p.views, color: colorOf(p.platform), tip: `<b>${fmt(p.views)}</b> views on ${esc(PN[p.platform])}<br>${esc(clean(p.title || p.id))}<br><span class="muted">${fmt(p.likes)} likes · ${fmt(p.comments)} comments · posted ${shortDay(p.published)}</span>` }))) : '<p class="muted">No posts in the last two weeks.</p>'}<a class="go" href="#posts">All posts</a></div>
  </section>
  <section class="cols" id="growth"></section>
  ${taps.length ? `<section class="card"><h3>Links page <span class="muted">${fmt(links.totals.visit)} visits in ${esc(links.days)} days</span></h3>${sum(taps, (t) => t[1]) ? bars(taps.filter((t) => t[1]).map(([n, v]) => ({ label: esc(linkName(n)), value: v, color: "var(--accent)" })), true) : '<p class="muted">No taps yet.</p>'}${meToggle()}</section>` : ""}`;
  const growth = fp.filter((p) => (F[p].series || []).length > 1);
  $("#growth").innerHTML = growth.map((p) => `<div class="card"><h3>${esc(PN[p])} followers</h3><div class="chart" data-p="${p}"></div></div>`).join("");
  growth.forEach((p) => lineChart($(`#growth [data-p="${p}"]`), F[p].series, colorOf(p), "Followers"));
}
const LINK_NAMES = { lantern: "Lantern", hackernews: "Hacker News", x: "X", github: "GitHub", tiktok: "TikTok", visit: "Page visits" };
const linkName = (n) => LINK_NAMES[n] || (n === "xiaohongshu" ? PN.xhs : PN[n]) || cap(n);

/* ------------------------------------------------------------ schedule */
const hiddenSt = new Set(["planned"]);
function renderSchedule() {
  const counts = {}; D.schedule.forEach((s) => (counts[s.status] = (counts[s.status] || 0) + 1));
  $("#status-filters").innerHTML = Object.keys(STATUS).filter((s) => counts[s]).map((s) => `<button type="button" aria-pressed="${!hiddenSt.has(s)}" data-st="${s}">${esc(STATUS[s][2])} <span>${counts[s]}</span></button>`).join("");
  $("#status-filters").querySelectorAll("button").forEach((b) => (b.onclick = () => { const s = b.dataset.st; hiddenSt.has(s) ? hiddenSt.delete(s) : hiddenSt.add(s); renderSchedule(); $(`#status-filters [data-st="${s}"]`).focus(); }));
  const show = D.schedule.filter((s) => !hiddenSt.has(s.status)), monday = plusDays(D.today, -((dayOf(D.today).getDay() + 6) % 7));
  const items = grouped(show.filter((s) => s.when && s.precision === "day")), weeks = [["Last week", -7], ["This week", 0], ["Next week", 7]];
  $("#calendar").innerHTML = weeks.map(([name, off]) => `<h3 class="week">${name}</h3><div class="cal">${Array.from({ length: 7 }, (_, i) => { const k = plusDays(monday, off + i), list = items.filter((s) => s.when.slice(0, 10) === k);
    return `<div class="cell ${k === D.today ? "today" : k < D.today ? "past" : ""} ${list.length ? "" : "empty"}"><div class="cd"><span>${dayOf(k).toLocaleDateString(undefined, { weekday: "short" })}</span> ${shortDay(k)}</div>${list.map((s) => `<div class="item" tabindex="0" data-tip="${esc(`<b>${esc(clean(s.title))}</b><br>${esc(s.platforms.map((p) => PN[p]).join(" + ") || "No platform")}${s.metrics ? `<br>${fmt(s.metrics.views)} views · ${fmt(s.metrics.likes)} likes` : ""}${s.conflict ? `<br>Same slot as: ${esc(s.conflict.map(clean).join("; "))}` : ""}${s.state ? `<br><span class="muted">${esc(s.state.slice(0, 200))}</span>` : ""}`)}"><div class="meta">${status(s)}${s.has_time ? `<span class="muted">${time(s.when)}</span>` : ""}</div><b>${esc(clean(s.title))}</b><div class="meta">${s.platforms.map(plat).join("")}</div>${s.conflict ? '<p class="warnline"><i aria-hidden="true">!</i>Same slot</p>' : ""}</div>`).join("")}</div>`; }).join("")}</div>`).join("");
  const row = (s, first) => `<tr><td class="nowrap">${first}</td><td>${status(s)}</td><td>${plat(s.platform)}</td><td><b>${esc(clean(s.title))}</b>${s.state || s.cell ? `<div class="muted">${esc((s.state || s.cell).slice(0, 220))}</div>` : ""}</td>${SRC ? "" : `<td class="muted nowrap">${esc(s.file)}:${s.line}</td>`}</tr>`;
  const headRow = (f) => `<tr><th>${f}</th><th>Status</th><th>Platform</th><th>Video</th>${SRC ? "" : "<th>Record</th>"}</tr>`;
  $("#schedule-list").innerHTML = `<table>${headRow("When")}${show.filter((s) => s.when).sort((a, b) => b.when.localeCompare(a.when)).map((s) => row(s, esc(when(s.when, s.has_time)) + (s.precision === "month" ? " (month only)" : ""))).join("")}</table>`;
  if (SRC) return;
  const und = D.schedule.filter((s) => !s.when); $("#undated-count").textContent = und.length;
  $("#undated").innerHTML = `<table>${headRow("")}${und.map((s) => row(s, "")).join("")}</table>`;
  $("#events-count").textContent = D.events.length;
  $("#events").innerHTML = `<table><tr><th>When</th><th>What</th><th>Platform</th><th>Note</th></tr>${D.events.slice().sort((a, b) => b.when.localeCompare(a.when)).map((e) => `<tr><td class="nowrap">${esc(when(e.when, e.has_time))}</td><td>${status({ status: e.action })}</td><td>${e.platforms.map(plat).join(" ")}</td><td>${esc(e.text)}${e.slot ? `<div class="muted">Slot: ${esc(when(e.slot.when, e.slot.has_time))}${e.slot.beijing ? " Beijing" : ""}</div>` : ""}</td></tr>`).join("")}</table>`;
}

/* ------------------------------------------------------------ posts */
let sortKey = "published", sortDir = -1, postPlat = "all"; const openPosts = new Set();
function renderPosts() {
  const all = D.metrics.posts, ps = [...new Set(all.map((p) => p.platform))];
  $("#post-filters").innerHTML = ["all", ...ps].map((p) => `<button type="button" aria-pressed="${postPlat === p}" data-p="${p}">${p === "all" ? "All" : esc(PN[p])} <span>${p === "all" ? all.length : all.filter((x) => x.platform === p).length}</span></button>`).join("");
  $("#post-filters").querySelectorAll("button").forEach((b) => (b.onclick = () => { postPlat = b.dataset.p; renderPosts(); $(`#post-filters [data-p="${postPlat}"]`).focus(); }));
  const cols = [["title", "Post"], ["published", "Posted"], ...METRICS.map((m) => [m, cap(m)]), ["completion_pct", "Finished"]];
  const rows = all.filter((p) => postPlat === "all" || p.platform === postPlat).sort((a, b) => { const x = a[sortKey], y = b[sortKey]; if (x === y) return 0; if (!has(x)) return 1; if (!has(y)) return -1; return (x > y ? 1 : -1) * sortDir; });
  $("#post-table").innerHTML = `<table class="posts"><thead><tr>${cols.map(([k, l], i) => `<th class="${i > 1 ? "num" : ""}" aria-sort="${sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-k="${k}">${l}${sortKey === k ? (sortDir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead><tbody>${rows.map((p) => `<tr><td><button type="button" class="post" aria-expanded="${openPosts.has(p.id)}" data-id="${esc(p.id)}"><b>${esc(clean(p.title || p.id))}</b></button>${plat(p.platform)}</td><td class="nowrap">${p.published ? esc(when(p.published)) : "–"}</td>${METRICS.map((m) => `<td class="num">${fmt(p[m])}${delta(p[m + "_change"] || null)}</td>`).join("")}<td class="num">${has(p.completion_pct) ? p.completion_pct + "%" : "–"}</td></tr>${openPosts.has(p.id) ? `<tr class="more-row"><td colspan="${cols.length}"><div class="hist">${p.history.map((h) => `<div><span class="muted">${esc(when(h.at, true))}</span> ${fmt(h.views)} views, ${fmt(h.likes)} likes, ${fmt(h.comments)} comments</div>`).join("")}</div><p class="muted">${[has(p.avg_watch_s) && `Average watch ${p.avg_watch_s} s`, `Last checked ${p.checked_raw}`, !SRC && `Record ${p.ids_seen.join(", ")}`, ...Object.entries(p.extras).map(([k, v]) => `${k} ${v}`)].filter(Boolean).map(esc).join(" · ")}</p></td></tr>` : ""}`).join("")}</tbody></table>`;
  $("#post-table").querySelectorAll("th button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; sortDir = sortKey === k ? -sortDir : k === "title" ? 1 : -1; sortKey = k; renderPosts(); $(`#post-table th [data-k="${k}"]`).focus(); }));
  $("#post-table").querySelectorAll(".post").forEach((b) => (b.onclick = () => { const id = b.dataset.id; openPosts.has(id) ? openPosts.delete(id) : openPosts.add(id); renderPosts(); [...document.querySelectorAll(".post")].find((x) => x.dataset.id === id)?.focus(); }));
}

/* ------------------------------------------------------------ drafts / cover picker */
async function postChoice(body) {
  const r = await fetch("/api/choice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || "save failed"); return j.record;
}
const media = (rel) => "/media?p=" + encodeURIComponent(rel);
async function renderDrafts() {
  const el = $("#drafts-body");
  let data;
  try { data = await (await fetch("/api/drafts")).json(); } catch (e) { el.innerHTML = `<div class="placeholder">Could not load drafts: ${esc(e.message)}</div>`; return; }
  if (!data.enabled) { el.innerHTML = `<div class="placeholder"><b>Drafts panel is off.</b> Set POSTS_DIR in .env to a folder of draft folders (mp4 + cover_*.jpg + publish_kits.md).</div>`; return; }
  if (data.choices_file) $("#choices-file").textContent = data.choices_file;
  if (!data.folders.length) { el.innerHTML = `<div class="placeholder">No draft videos found in POSTS_DIR.</div>`; return; }
  el.innerHTML = data.folders.map((f) => `<div class="folder"><h3>${esc(f.name)}${f.has_kit ? "" : ' <span class="muted">no publish kit</span>'}</h3>${versions(f.videos).map(groupCard).join("")}</div>`).join("");
  el.querySelectorAll(".vgroup").forEach(wireGroup);
  // Show the first covers (and any chosen one); the rest are one click away.
  el.querySelectorAll(".covers").forEach((box) => {
    const extra = [...box.querySelectorAll(".cover")].filter((c, i) => i >= 6 && !c.classList.contains("chosen"));
    if (!extra.length) return;
    extra.forEach((c) => (c.hidden = true));
    const more = document.createElement("button");
    more.type = "button"; more.className = "more"; more.textContent = `Show ${extra.length} more`;
    more.onclick = () => { extra.forEach((c) => (c.hidden = false)); more.remove(); };
    box.append(more);
  });
}
// The same video cut for several platforms (name_short, name_xhs, name_bili) is one card with one review.
const CUT = { short: "YouTube Short", shorts: "YouTube Short", youtube: "YouTube", yt: "YouTube", xhs: "Xiaohongshu", bili: "Bilibili", bilibili: "Bilibili", tiktok: "TikTok", ig: "Instagram", x: "X" };
const cutOf = (v) => /^(.+)_([a-z]+)$/i.exec(v.base)?.slice(1).map((x) => x.toLowerCase()) || [];
const cutName = (v) => CUT[cutOf(v)[1]] || v.kit.platform || v.file;
function versions(videos) {
  const m = new Map();
  videos.forEach((v) => { const [stem, cut] = cutOf(v), k = cut in CUT ? stem : v.base.toLowerCase(); m.set(k, [...(m.get(k) || []), v]); });
  return [...m.values()];
}
function groupCard(vs) {
  const cs = vs.map((v) => v.choice || {}), many = vs.length > 1, all = !many ? "" : vs.length === 2 ? " both" : ` all ${vs.length}`;
  const approved = cs.every((c) => c.review === "approved"), changes = cs.some((c) => c.review === "needs_changes"), n = cs.find((c) => c.notes) || {};
  return `<div class="vgroup card">
    ${many ? `<div class="cuts"><span class="muted">Same video, ${vs.length} platforms</span>${vs.map((v, i) => `<button type="button" data-cut="${i}" aria-pressed="${!i}">${esc(cutName(v))}</button>`).join("")}</div>` : ""}
    ${vs.map((v, i) => videoCard(v).replace('<div class="video"', `<div class="video"${i ? " hidden" : ""}`)).join("")}
    <div class="review">
      <button type="button" data-review="approved" class="${approved ? "on" : ""}">Approve${all}</button>
      <button type="button" data-review="needs_changes" class="${changes ? "on" : ""}">Needs changes</button>
      <span class="saved review-state" role="status"></span>
      <textarea aria-label="Notes for the editor" placeholder="Notes for the editor…">${esc(n.notes || "")}</textarea>
      <button type="button" class="savenotes">Save notes</button>
      <span class="saved notes-state" role="status">${n.notes ? `✓ Saved${n.notes_at ? " " + esc(when(n.notes_at, true)) : ""}` : ""}</span>
      ${many ? `<p class="muted">Your review and notes count for${all} versions. To comment on only one, name it in the note.</p>` : ""}
    </div></div>`;
}
function videoCard(v) {
  const k = v.kit, c = v.choice || {};
  const poster = c.cover_rel || (v.candidates.find((x) => x.kit_pick) || v.candidates[0] || {}).path;
  return `<div class="video" data-video="${esc(v.video)}">
    <div><video controls preload="none" ${poster ? `poster="${media(poster)}"` : ""} src="${media(v.video)}"></video>
      <div class="hint">${esc(v.file)} · ${v.size_mb} MB · ${esc(when(v.modified, true))}${v.older_versions.length ? `<br>Older: ${v.older_versions.map((o) => `<a href="${media(o)}" target="_blank">${esc(o.split("/").pop())}</a>`).join(", ")}` : ""}</div></div>
    <div class="meta">
      <h4>${esc(k.title || v.base)}</h4>
      <div class="hint">${esc([k.platform, k.story].filter(Boolean).join(" · ") || "No publish kit entry for this file")}</div>
      ${k.caption || k.description ? `<div class="caption">${esc(k.caption || k.description)}</div>` : ""}
      ${k.tags ? `<div class="hint">Tags: ${esc(k.tags)}</div>` : ""}
      ${k.cover ? `<div class="hint">Kit cover note: ${esc(k.cover)}</div>` : ""}
      ${v.videos_md ? `<details><summary>Record in videos.md</summary><div class="hint">${esc(v.videos_md)}</div></details>` : ""}
      <div class="pick">Cover${v.candidates.length > 1 ? " · click to choose" : ""}</div>
      <div class="covers">${v.candidates.map((x) => `<button type="button" class="cover ${c.cover_rel === x.path ? "chosen" : ""}" data-cover="${esc(x.path)}" title="${esc(x.name)}">
        <img loading="lazy" src="${media(x.path)}" alt="${esc(x.name)}"><span class="cname">${c.cover_rel === x.path ? "CHOSEN · " : ""}${esc(x.name)}<br>${esc(x.kind)}${x.kit_pick ? " · kit pick" : ""}${x.shared ? " · folder-wide" : ""}${x.preclean ? " · pre-clean" : ""}</span></button>`).join("") || '<span class="hint">No cover candidates in this folder.</span>'}</div>
      <span class="saved cover-state" role="status"></span>
    </div></div>`;
}
function wireVideo(card) {
  const video = card.dataset.video, saved = card.querySelector(".cover-state");
  const ok = (msg) => { saved.textContent = msg + " " + new Date().toLocaleTimeString(); };
  const fail = (e) => { saved.textContent = "Not saved: " + e.message; saved.style.color = "var(--bad)"; };
  card.querySelectorAll(".cover").forEach((b) => b.onclick = async () => {
    const was = b.classList.contains("chosen");
    try { await postChoice({ video, cover: was ? null : b.dataset.cover });
      card.querySelectorAll(".cover").forEach((o) => { o.classList.remove("chosen"); o.querySelector(".cname").innerHTML = o.querySelector(".cname").innerHTML.replace(/^CHOSEN · /, ""); });
      if (!was) { b.classList.add("chosen"); const n = b.querySelector(".cname"); n.innerHTML = "CHOSEN · " + n.innerHTML; card.querySelector("video").poster = media(b.dataset.cover); }
      ok(was ? "Cover cleared" : "Cover saved"); } catch (e) { fail(e); }
  });
}
function wireGroup(card) {
  const panes = [...card.querySelectorAll(".video")]; panes.forEach(wireVideo);
  // One after another: each save rewrites the same file.
  const each = async (body) => { for (const p of panes) await postChoice({ video: p.dataset.video, ...body }); };
  card.querySelectorAll("[data-cut]").forEach((b) => b.onclick = () => {
    panes.forEach((p, i) => { p.hidden = i !== +b.dataset.cut; if (p.hidden) p.querySelector("video").pause(); });
    card.querySelectorAll("[data-cut]").forEach((o) => o.setAttribute("aria-pressed", o === b));
  });
  const rs = card.querySelector(".review-state");
  card.querySelectorAll("[data-review]").forEach((b) => b.onclick = async () => {
    const on = b.classList.contains("on");
    try { await each({ review: on ? null : b.dataset.review });
      card.querySelectorAll("[data-review]").forEach((o) => o.classList.remove("on")); if (!on) b.classList.add("on");
      rs.textContent = on ? "Review cleared" : "✓ Saved"; rs.style.color = "var(--good)"; } catch (e) { rs.textContent = "Not saved: " + e.message; rs.style.color = "var(--bad)"; }
  });
  const state = card.querySelector(".notes-state"), say = (text, color) => { state.textContent = text; state.style.color = color; };
  const ta = card.querySelector("textarea"); let t;
  // Saves by itself after a pause in typing; the button is there for anyone who wants to be sure.
  const save = async () => {
    clearTimeout(t); const text = ta.value; say("Saving…", "var(--text-secondary)");
    try { await each({ notes: text }); if (ta.value === text) say("✓ Saved " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), "var(--good)"); }
    catch (e) { say("Not saved: " + e.message, "var(--bad)"); }
  };
  ta.oninput = () => { clearTimeout(t); say("Not saved yet…", "var(--text-secondary)"); t = setTimeout(save, 700); };
  card.querySelector(".savenotes").onclick = save;
}

/* ------------------------------------------------------------ site and GitHub */
const off = (title, imp) => `<div class="card"><b>${esc(title)} isn’t connected.</b><p class="muted">${esc(imp ? imp.message : "Importer not found.")}</p></div>`;
function renderSite() {
  const L = linksPanel();
  if (!L) $("#links-body").innerHTML = off("The links page", importer("links"));
  else {
    const rows = Object.entries(L.totals).filter(([n]) => n !== "visit").sort((a, b) => b[1] - a[1]);
    $("#links-body").innerHTML = `<div class="card"><h3>${fmt(L.totals.visit)} visits <span class="muted">in the last ${esc(L.days)} days, and what people tapped</span></h3>${bars(rows.map(([n, v]) => ({ label: esc(linkName(n)), value: v, color: "var(--accent)" })), true)}${meToggle()}</div>${L.by_day.length > 1 ? '<div class="card"><h3>Visits per day</h3><div class="chart" id="chart-visits"></div></div>' : ""}`;
  }
  const g = panelOf("github");
  if (!g) { $("#github-body").innerHTML = off("GitHub", importer("github")); return; }
  const t = g.totals, c = g.changes;
  $("#github-body").innerHTML = `<div class="tiles">${[["Stars", t.stars, c.stars], ["Forks", t.forks, c.forks], ["Followers", t.followers, c.followers], ["Open issues", t.open_issues, c.open_issues], ["Pull requests from others", t.external_prs, c.external_prs]].map(([l, v, d]) => `<div class="card tile"><div class="label">${l}</div><div class="value">${fmt(v)}</div>${delta(d || null)}</div>`).join("")}</div>
    <div class="card tablewrap"><table><tr><th>Repo</th><th class="num">Stars</th><th class="num">Forks</th><th class="num">Issues</th><th>To fix</th><th>Last push</th></tr>${g.repos.map((r) => `<tr><td><a href="${esc(r.url)}" target="_blank" rel="noopener"><b>${esc(r.name)}</b></a><div class="muted">${esc(r.description || "No description")}</div></td><td class="num">${fmt(r.stars)}${delta(r.stars_today || null)}</td><td class="num">${fmt(r.forks)}</td><td class="num">${fmt(r.open_issues)}</td><td>${[!r.topics.length && "Add topics", !r.license && "Add a license", !r.description && "Add a description"].filter(Boolean).map((x) => `<span class="status warn"><i aria-hidden="true">!</i>${x}</span>`).join("<br>") || '<span class="muted">Nothing</span>'}</td><td class="nowrap">${r.pushed_at ? shortDay(r.pushed_at) : "–"}</td></tr>`).join("")}</table></div>
    ${g.recent_items.length ? `<div class="card tablewrap"><h3>Recent issues and pull requests</h3><table>${g.recent_items.map((i) => `<tr><td class="nowrap">${esc(i.created)}</td><td>${esc(i.kind)}</td><td>${esc(i.repo)}</td><td><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><div class="muted">${esc(i.author)} · ${esc(i.state)}</div></td></tr>`).join("")}</table></div>` : ""}`;
}

/* ------------------------------------------------------------ setup */
function renderSetup() {
  const st = { ok: ["good", "✓", "Connected"], error: ["bad", "✕", "Failed"], placeholder: ["", "○", "Not connected"], skipped: ["", "○", "Skipped"] };
  $("#sources").innerHTML = D.importers.slice().sort((a, b) => (b.state === "ok") - (a.state === "ok")).map((i) => { const [c, ic, l] = (i.state === "placeholder" && D.metrics.breakdown[i.platform] && ["info", "✎", "From your records"]) || st[i.state] || ["", "•", i.state]; return `<div class="card"><div class="src"><b>${esc({ links: "Links page", bilibili_public: "Bilibili (public)", vercel: "Site visits (Vercel)" }[i.name] || PN[i.platform] || i.name)}</b><span class="status ${c}"><i aria-hidden="true">${ic}</i>${esc(l)}</span></div><p>${esc(i.message)}</p></div>`; }).join("");
  const repos = {}; (panelOf("github")?.repos || []).forEach((r) => (repos[r.name] = r));
  $("#project-table").innerHTML = D.projects.length ? `<table><tr><th>Project</th><th>Videos so far</th><th>Next video ideas</th></tr>${D.projects.map((p) => `<tr><td><b>${esc(p.name)}</b><div class="muted">${esc(p.what)}</div><div class="muted">${esc(p.repo_cell)}${p.repos.map((r) => (repos[r] ? ` · ${repos[r].stars} stars` : "")).join("")}</div></td><td>${esc(p.videos)}</td><td>${esc(p.next)}</td></tr>`).join("")}</table>` : '<p class="muted">No projects table found in projects.md.</p>';
  $("#diary").innerHTML = D.diary.map((d) => `<h4>${esc(d.heading)}</h4><ul>${d.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`).join("");
  const P = D.parsing, tbl = (head, rows) => `<div class="tablewrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows}</table></div>`;
  $("#parsing-body").innerHTML = `<p class="lede">Nothing in your notes is dropped. Lines the dashboard couldn’t fully read are listed here.</p>
    <details class="card"><summary>Lines to tidy up (${P.unparsed.length})</summary>${tbl(["Where", "Why", "Line"], P.unparsed.map((u) => `<tr><td class="nowrap">${esc(u.file)}:${u.line}</td><td>${esc(u.why)}</td><td><code>${esc(u.raw.slice(0, 260))}</code></td></tr>`).join(""))}</details>
    <details class="card"><summary>Records counted as the same post (${P.merges.length})</summary>${tbl(["Record", "Counted as", "Why"], P.merges.map((m) => `<tr><td>${esc(m.from)}</td><td><b>${esc(m.to)}</b></td><td>${esc(m.why)}</td></tr>`).join(""))}</details>
    <details class="card"><summary>Follower counts found in notes (${P.follower_mentions.length})</summary>${tbl(["Platform", "Followers", "When", "Where"], P.follower_mentions.map((m) => `<tr><td>${plat(m.platform)}</td><td>${fmt(m.value)}</td><td>${esc(when(m.at, true))}</td><td>${esc(m.source)}</td></tr>`).join(""))}</details>
    <details class="card"><summary>Lines read as plain notes (${P.notes.length})</summary>${tbl(["Where", "Line"], P.notes.map((n) => `<tr><td class="nowrap">${esc(n.file)}:${n.line}</td><td>${esc(n.raw)}</td></tr>`).join(""))}</details>`;
}

/* ------------------------------------------------------------ pages and boot */
const PAGES = { overview: renderOverview, schedule: renderSchedule, posts: renderPosts, videos: null, site: renderSite, setup: renderSetup };
if (SRC) { delete PAGES.videos; delete PAGES.setup; }
const current = () => { const h = location.hash.slice(1); return h in PAGES ? h : "overview"; };
// A page is drawn when it is shown, so charts know their real width.
function show() {
  const p = current(); hideTip();
  Object.keys(PAGES).forEach((k) => ($("#page-" + k).hidden = k !== p));
  $("#tabs").querySelectorAll("a").forEach((a) => (a.hash === "#" + p ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  document.querySelectorAll("#page-videos video").forEach((v) => p !== "videos" && v.pause());
  if (!D) return;
  try { PAGES[p]?.(); } catch (e) { console.error(p, e); $("#page-" + p).insertAdjacentHTML("afterbegin", `<p class="warnline">This page could not be drawn: ${esc(e.message)}</p>`); }
  const L = p === "site" && linksPanel(); if (L && $("#chart-visits")) lineChart($("#chart-visits"), L.by_day.map((d) => ({ day: d.day, value: d.visit || 0 })), "var(--accent)", "Visits");
}
async function load() {
  const r = await fetch(SRC || "/data.json", { cache: "no-store" });
  if (!r.ok) { $("#built").textContent = SRC ? "Sign in again to see this" : "No data yet: run ./run.sh"; return; }
  D = await r.json(); if (SRC) D = D.data;
  if (!D) { $("#built").textContent = "Nothing uploaded yet"; return; } PN = D.platform_names;
  $("#built").textContent = `Updated ${key(new Date(D.built_at)) === key(new Date()) ? time(D.built_at) : when(D.built_at, true)}`;
  show();
}
addEventListener("hashchange", () => { show(); scrollTo(0, 0); });
let rz, rw = innerWidth; addEventListener("resize", () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rz); rz = setTimeout(() => ["overview", "site"].includes(current()) && show(), 200); });
if (!SRC) $("#refresh").onclick = async () => {
  const b = $("#refresh"); b.disabled = true; b.textContent = "Refreshing…";
  try { const j = await (await fetch("/api/refresh", { method: "POST" })).json(); if (!j.ok) throw new Error(j.err || j.error); await load(); await renderDrafts(); }
  catch (e) { $("#built").textContent = "Refresh failed: " + String(e.message).trim().split("\n").pop().slice(0, 120); }
  finally { b.disabled = false; b.textContent = "Refresh"; }
};
show(); load(); if (!SRC) renderDrafts();
