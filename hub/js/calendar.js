/* Calendar: 5-day view (time grid on the frame, a day-by-day list on phones) and a month view. */

import { esc, uid, today, addDays, daysBetween, weekday, shortDate, mins, hhmm, timeLabel, rangeLabel, WD, WEEKDAYS, MONTHS, dparse, dstr } from "./util.js";

const view = { mode: null, start: null, month: null, picked: null };
const REPEATS = [["none", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["biweekly", "Every 2 weeks"], ["monthly", "Every month"], ["yearly", "Every year"]];

function init(ctx) {
  if (view.mode === null) view.mode = ctx.state.settings.defView === "month" ? "month" : "days";
  const t = today();
  if (!view.start) view.start = t;
  if (!view.month) view.month = t.slice(0, 7);
  if (!view.picked) view.picked = t;
}

function occurs(e, day) {
  if (!e.date || day < e.date || (e.until && day > e.until) || (e.skip || []).includes(day)) return false;
  const n = daysBetween(e.date, day);
  switch (e.repeat) {
    case "daily": return true;
    case "weekly": return n % 7 === 0;
    case "biweekly": return n % 14 === 0;
    case "monthly": return day.slice(8) === e.date.slice(8);
    case "yearly": return day.slice(5) === e.date.slice(5);
    default: return n === 0;
  }
}
const eventsOn = (ctx, day) => ctx.state.events.filter((e) => occurs(e, day)).sort((a, b) => (a.time || "").localeCompare(b.time || "") || (!a.time && !b.time ? !!a.tbd - !!b.tbd : 0) || a.title.localeCompare(b.title));
const dayName = (day) => WD[weekday(day)] + ", " + shortDate(day);
const endOf = (e) => Math.max(mins(e.end || e.time), mins(e.time) + 30);

/* ---------- Header tools ---------- */
export function tools(ctx) {
  init(ctx);
  const t = today();
  const month = view.mode === "month";
  const away = month ? view.month !== t.slice(0, 7) : view.start !== t;
  const label = month ? MONTHS[+view.month.slice(5) - 1] + " " + view.month.slice(0, 4) : shortDate(view.start) + " – " + shortDate(addDays(view.start, 4));
  return `
    <div class="nav-range">
      <button class="round" data-act="move" data-dir="-1" aria-label="Earlier">‹</button>
      <span class="range">${esc(label)}</span>
      <button class="round" data-act="move" data-dir="1" aria-label="Later">›</button>
      ${away ? '<button class="btn today-btn" data-act="goToday">Today</button>' : ""}
    </div>
    <button class="btn add-btn" data-act="add">+ Add event</button>
    <div class="seg" role="group" aria-label="Calendar view">
      <button data-act="mode" data-mode="days" aria-pressed="${!month}">5 days</button>
      <button data-act="mode" data-mode="month" aria-pressed="${month}">Month</button>
    </div>`;
}

/* ---------- Screen ---------- */
export function render(ctx) {
  init(ctx);
  if (view.mode === "month") return monthView(ctx);
  return ctx.isLarge() ? timeGrid(ctx) : agenda(ctx);
}

function timeGrid(ctx) {
  const s = ctx.state.settings, t = today(), days = [0, 1, 2, 3, 4].map((i) => addDays(view.start, i));
  let lo = s.dayFrom ?? 420, hi = s.dayTo ?? 1260;
  days.forEach((d) => eventsOn(ctx, d).forEach((e) => { if (e.time) { lo = Math.min(lo, Math.floor(mins(e.time) / 60) * 60); hi = Math.max(hi, Math.ceil(endOf(e) / 60) * 60); } }));
  hi = Math.min(hi, 1440);
  const pct = (m) => ((m - lo) / (hi - lo) * 100).toFixed(3) + "%";
  const hours = []; for (let m = lo; m < hi; m += 60) hours.push(m);
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const heads = days.map((d) => `<button class="day-head ${d === t ? "is-today" : ""}" data-act="add" data-day="${d}" aria-label="Add event on ${dayName(d)}">${dayName(d)}${d === t ? " · Today" : ""}</button>`).join("");
  const allDay = days.map((d) => `<div class="allday">${eventsOn(ctx, d).filter((e) => !e.time).map((e) => `<button class="ev-chip ${e.tbd ? "tbd" : ""}" style="background:${ctx.colorOf(e.who)}" data-act="open" data-id="${e.id}" data-day="${d}">${e.tbd ? '<span class="tbd-tag">Time TBD</span> ' : ""}${esc(e.title)}</button>`).join("")}</div>`).join("");
  const cols = days.map((d) => {
    const list = eventsOn(ctx, d).filter((e) => e.time).map((e) => ({ e, a: mins(e.time), b: endOf(e) }));
    let cluster = [], lanes = [], end = -1;
    const finish = () => { cluster.forEach((x) => { x.cols = lanes.length; }); cluster = []; lanes = []; };
    list.forEach((x) => {
      if (x.a >= end) { finish(); end = -1; }
      let lane = lanes.findIndex((b) => b <= x.a);
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = x.b; x.lane = lane; cluster.push(x); end = Math.max(end, x.b);
    });
    finish();
    const evs = list.map((x) => {
      const compact = (x.b - x.a) / (hi - lo) < 0.075;
      return `<button class="ev-block ${compact ? "compact" : ""}" data-act="open" data-id="${x.e.id}" data-day="${d}"
        style="top:${pct(x.a)};height:calc(${pct(x.b)} - ${pct(x.a)});left:calc(${(x.lane / x.cols * 100).toFixed(3)}% + 2px);width:calc(${(100 / x.cols).toFixed(3)}% - 4px);background:${ctx.colorOf(x.e.who)}">
        <strong>${esc(x.e.title)}</strong><span>${rangeLabel(x.a, x.b)} · ${esc(x.e.who)}</span></button>`;
    }).join("");
    const nowLine = s.nowLine !== false && d === t && nowM > lo && nowM < hi ? `<div class="now-line" style="top:${pct(nowM)}" aria-hidden="true"></div>` : "";
    return `<div class="day-col ${d === t ? "is-today" : ""}" data-act="addAt" data-day="${d}" data-lo="${lo}" data-hi="${hi}">
      ${hours.map((m) => `<div class="hour-line" style="top:${pct(m)}"></div>`).join("")}${nowLine}${evs}</div>`;
  }).join("");
  return `<div class="grid5" data-swipe>
    <div></div>${heads}
    <div class="allday-label">All day<br>or TBD</div>${allDay}
    <div class="gutter">${hours.map((m) => `<span style="top:${pct(m)}">${timeLabel(m)}</span>`).join("")}</div>${cols}
  </div>`;
}

/* Opens the address in the phone's own maps app: Apple Maps on iPhone and iPad, Google Maps elsewhere */
export function mapsUrl(addr) {
  const q = encodeURIComponent(addr.trim());
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return apple ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
}
const PIN = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
function agendaRow(ctx, e, d) {
  const where = (e.where || "").trim();
  return `<div class="agenda-ev ${e.tbd && !e.time ? "tbd" : ""}" style="--c:${ctx.colorOf(e.who)}">
    <button class="agenda-main" data-act="open" data-id="${e.id}" data-day="${d}">
      <span class="when">${e.time ? rangeLabel(mins(e.time), endOf(e)) : e.tbd ? "Time TBD" : "All day"}</span>
      <span class="what"><strong>${esc(e.title)}</strong><span>${esc(e.who)}${where ? " · " + esc(where) : ""}</span></span></button>
    ${where && !ctx.isLarge() ? `<a class="map-btn" href="${esc(mapsUrl(where))}" target="_blank" rel="noopener" aria-label="Open ${esc(where)} in Maps">${PIN}</a>` : ""}
  </div>`;
}

function agenda(ctx) {
  const t = today();
  return `<div class="agenda" data-swipe>${[0, 1, 2, 3, 4].map((i) => {
    const d = addDays(view.start, i), list = eventsOn(ctx, d);
    return `<section class="agenda-day ${d === t ? "is-today" : ""}">
      <div class="agenda-head"><h2 class="serif">${dayName(d)}${d === t ? " · Today" : ""}</h2>
        <button class="round small" data-act="add" data-day="${d}" aria-label="Add event on ${dayName(d)}">+</button></div>
      ${list.length ? list.map((e) => agendaRow(ctx, e, d)).join("") : '<p class="muted small">Nothing planned</p>'}
    </section>`;
  }).join("")}</div>`;
}

function monthView(ctx) {
  const t = today(), ws = ctx.state.settings.weekStart || 0;
  const first = view.month + "-01", lead = (weekday(first) - ws + 7) % 7;
  const y = +view.month.slice(0, 4), m = +view.month.slice(5);
  const len = new Date(y, m, 0).getDate(), total = Math.ceil((lead + len) / 7) * 7, room = total > 35 ? 2 : 3;
  const phone = !ctx.isLarge();
  const names = [0, 1, 2, 3, 4, 5, 6].map((i) => WD[(i + ws) % 7]);
  let cells = "";
  for (let i = 0; i < total; i++) {
    const d = addDays(first, i - lead), all = eventsOn(ctx, d), inMonth = d.slice(0, 7) === view.month;
    const cls = `m-cell ${d === t ? "is-today" : ""} ${inMonth ? "" : "other"} ${phone && d === view.picked ? "picked" : ""}`;
    if (phone) {
      cells += `<button class="${cls}" data-act="pick" data-day="${d}" aria-label="${dayName(d)}, ${all.length} events"><span class="n">${+d.slice(8)}</span><span class="dots">${all.slice(0, 4).map((e) => `<i style="background:${ctx.colorOf(e.who)}"></i>`).join("")}</span></button>`;
    } else {
      cells += `<div class="${cls}"><button class="n" data-act="add" data-day="${d}" aria-label="Add event on ${dayName(d)}">${+d.slice(8)}</button>
        ${all.slice(0, room).map((e) => `<button class="m-ev" style="background:${ctx.colorOf(e.who)}" data-act="open" data-id="${e.id}" data-day="${d}">${e.time ? timeLabel(mins(e.time), false) + " " : e.tbd ? "TBD " : ""}${esc(e.title)}</button>`).join("")}
        ${all.length > room ? `<button class="more" data-act="jump" data-day="${d}">+${all.length - room} more</button>` : ""}</div>`;
    }
  }
  const grid = `<div class="month" data-swipe style="grid-template-rows:auto repeat(${total / 7},minmax(0,1fr))">${names.map((n) => `<div class="wd">${n}</div>`).join("")}${cells}</div>`;
  if (!phone) return grid;
  const d = view.picked, list = eventsOn(ctx, d);
  return grid + `<section class="agenda-day picked-day"><div class="agenda-head"><h2 class="serif">${dayName(d)}</h2><button class="round small" data-act="add" data-day="${d}" aria-label="Add event on ${dayName(d)}">+</button></div>
    ${list.length ? list.map((e) => agendaRow(ctx, e, d)).join("") : '<p class="muted small">Nothing planned</p>'}</section>`;
}

/* ---------- Actions ---------- */
function move(ctx, dir) {
  if (view.mode === "days") view.start = addDays(view.start, dir * 5);
  else { const d = dparse(view.month + "-01"); d.setMonth(d.getMonth() + dir); view.month = dstr(d).slice(0, 7); }
  ctx.render();
}
export const onSwipe = (ctx, dir) => move(ctx, dir);
export const acts = {
  move: (ctx, d) => move(ctx, +d.dir),
  goToday: (ctx) => { const t = today(); view.start = t; view.month = t.slice(0, 7); view.picked = t; ctx.render(); },
  mode: (ctx, d) => { view.mode = d.mode; ctx.render(); },
  pick: (ctx, d) => { view.picked = d.day; ctx.render(); },
  jump: (ctx, d) => { view.mode = "days"; view.start = d.day; ctx.render(); },
  add: (ctx, d) => editor(ctx, null, d.day || (view.mode === "month" ? (view.month === today().slice(0, 7) ? today() : view.month + "-01") : view.start)),
  addAt: (ctx, d, el, e) => {
    const r = el.getBoundingClientRect(), lo = +d.lo, hi = +d.hi;
    const m = lo + Math.round(((e.clientY - r.top) / r.height) * (hi - lo) / 30) * 30;
    editor(ctx, null, d.day, hhmm(Math.min(Math.max(m, lo), hi - 30)));
  },
  open: (ctx, d) => { const e = ctx.state.events.find((x) => x.id === d.id); if (e) editor(ctx, e, d.day); },
};

/* ---------- Add / edit dialog ---------- */
function editor(ctx, ev, day, at) {
  const f = ev
    ? { id: ev.id, day, who: ev.who, series: ev.repeat && ev.repeat !== "none", scope: "one", confirm: false }
    : { id: null, day, who: ctx.state.settings.defWho || "Family", series: false, scope: "all", confirm: false };
  const start = ev ? ev.time || "" : at || "", end = ev ? ev.end || "" : at ? hhmm(mins(at) + 60) : "";
  f.when = ev ? (ev.time ? "time" : ev.tbd ? "tbd" : "allday") : "time";
  const read = () => ({
    title: document.getElementById("ev-title").value.trim(), date: document.getElementById("ev-date").value,
    time: f.when === "time" ? document.getElementById("ev-start").value : "", end: f.when === "time" ? document.getElementById("ev-end").value : "",
    where: (document.getElementById("ev-where") || {}).value?.trim() || "",
    repeat: document.getElementById("ev-repeat").value, until: (document.getElementById("ev-until") || {}).value || "",
  });
  ctx.openDialog({
    title: ev ? "Edit event" : "New event", dismiss: false, wide: true,
    render: () => {
      const rep = document.getElementById("ev-repeat"), repeat = rep ? rep.value : (ev ? ev.repeat || "none" : "none");
      return `
      <div class="dlg-head"><h2 class="serif">${ev ? "Edit event" : "New event"}</h2><button class="btn" data-act="close">Cancel</button></div>
      <input id="ev-title" class="field big" placeholder="Event name" value="${esc(ev ? ev.title : "")}" autocomplete="off" autofocus data-enter="save">
      <div class="chips who" role="group" aria-label="Who is it for">${ctx.people().map((p) => `<button class="chip" data-act="who" data-name="${esc(p.name)}" aria-pressed="${f.who === p.name}" style="background:${ctx.colorOf(p.name)}">${f.who === p.name ? "✓ " : ""}${esc(p.name)}</button>`).join("")}</div>
      <div class="where-row"><div class="where-wrap"><label for="ev-where">Where <span class="muted">(optional address)</span></label>
        <input id="ev-where" class="field" placeholder="Start typing an address or place" value="${esc(ev ? ev.where || "" : "")}" autocomplete="off" autocapitalize="words" data-places data-enter="save"><div class="sugg" role="list"></div></div>
        ${ev && ev.where && !ctx.isLarge() ? `<a class="btn map-link" href="${esc(mapsUrl(ev.where))}" target="_blank" rel="noopener">${PIN} Open in Maps</a>` : ""}</div>
      <div class="fields">
        <label>Date<input id="ev-date" type="date" class="field" value="${esc(ev ? day : day)}"></label>
        <div class="when-pick"><span class="when-label">Time</span><div class="seg" role="group" aria-label="Time">
          <button data-act="when" data-v="time" aria-pressed="${f.when === "time"}">At a time</button><button data-act="when" data-v="allday" aria-pressed="${f.when === "allday"}">All day</button><button data-act="when" data-v="tbd" aria-pressed="${f.when === "tbd"}">Time TBD</button></div></div>
        ${f.when === "time" ? `<label>Starts <span class="muted">(blank = TBD)</span><input id="ev-start" type="time" class="field" value="${esc(start)}" data-change="startChanged"></label>
        <label>Ends<input id="ev-end" type="time" class="field" value="${esc(end)}"></label>` : ""}
        <label>Repeats<select id="ev-repeat" class="field" data-change="repeatChanged">${REPEATS.map(([v, l]) => `<option value="${v}" ${(ev ? ev.repeat || "none" : "none") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        ${repeat !== "none" ? `<label>Until <span class="muted">(optional)</span><input id="ev-until" type="date" class="field" value="${esc(ev ? ev.until || "" : "")}"></label>` : ""}
      </div>
      ${f.series ? `<div class="scope" role="group" aria-label="Apply changes to"><span>Change or delete:</span>
        <button class="chip" data-act="scope" data-v="one" aria-pressed="${f.scope === "one"}">Just this one</button>
        <button class="chip" data-act="scope" data-v="all" aria-pressed="${f.scope === "all"}">Every time</button></div>` : ""}
      <div class="dlg-foot">
        ${ev ? `<button class="btn danger" data-act="del">${f.confirm ? "Tap again to delete" : "Delete"}</button>` : "<span></span>"}
        <button class="btn primary" data-act="save">Save</button>
      </div>`;
    },
    acts: {
      close: () => ctx.closeDialog(),
      who: (d) => { f.who = d.name; ctx.refreshDialog(); },
      when: (d) => { f.when = d.v; ctx.refreshDialog(); },
      scope: (d) => { f.scope = d.v; ctx.refreshDialog(); },
      repeatChanged: () => ctx.refreshDialog(),
      startChanged: () => {
        const s = document.getElementById("ev-start").value, e = document.getElementById("ev-end");
        if (s && (!e.value || e.value <= s)) e.value = hhmm(mins(s) + 60);
        if (!s) e.value = "";
      },
      save: () => {
        const v = read();
        if (!v.title) { document.getElementById("ev-title").focus(); return; }
        if (!v.date) return;
        const end = v.time ? (v.end && v.end > v.time ? v.end : hhmm(Math.min(mins(v.time) + 60, 1439))) : "";
        const fields = { title: v.title, who: f.who, where: v.where, time: v.time, tbd: !v.time && f.when !== "allday", end, repeat: v.repeat, until: v.repeat === "none" ? "" : v.until };
        const store = ctx.store;
        if (!f.id) store.putEvent({ id: uid(), ...fields, date: v.date, skip: [] });
        else if (f.series && f.scope === "one") {
          store.putEvent({ ...ev, skip: [...(ev.skip || []), f.day] });
          store.putEvent({ id: uid(), ...fields, repeat: "none", until: "", date: v.date, skip: [] });
        } else store.putEvent({ ...ev, ...fields, date: addDays(ev.date, daysBetween(f.day, v.date)) });
        ctx.closeDialog();
      },
      del: () => {
        if (!f.confirm) { f.confirm = true; ctx.refreshDialog(); return; }
        if (f.series && f.scope === "one") ctx.store.putEvent({ ...ev, skip: [...(ev.skip || []), f.day] });
        else ctx.store.delEvent(ev.id);
        ctx.closeDialog();
        ctx.toast(`Deleted ${ev.title}`, () => ctx.store.putEvent(ev));
      },
    },
  });
}
export { occurs };
