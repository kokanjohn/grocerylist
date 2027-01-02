/* Chores: one column per person (stacked on phones), daily and weekly, checkmarks only.
   A chore counts as done when its "doneFor" matches the current day (daily) or week (weekly),
   so chores uncheck themselves at the reset time without anything having to run overnight. */

import { esc, uid, tidy, dstr, addDays, weekday, WD, WEEKDAYS } from "./util.js";

/* The day or week a check mark belongs to right now */
export function periodKey(settings, freq, now = new Date()) {
  const reset = settings.choreReset ?? 240, d = new Date(now);
  if (d.getHours() * 60 + d.getMinutes() < reset) d.setDate(d.getDate() - 1);
  const day = dstr(d);
  if (freq !== "weekly") return day;
  const back = (weekday(day) - (settings.choreWeek ?? 0) + 7) % 7;
  return "week-" + addDays(day, -back);
}
const isDone = (ctx, c) => !!c.doneFor && c.doneFor === periodKey(ctx.state.settings, c.freq);
const hasDay = (c) => c.day !== "" && c.day != null;
/* "Certain days" chores (freq "days") list their weekdays in c.days, 0 = Sunday */
const daysOf = (c) => (Array.isArray(c.days) ? c.days.map(Number).sort() : []);
const daysLabel = (c) => { const d = daysOf(c); return d.length === 7 ? "Every day" : d.map((i) => WD[i]).join(" "); };
const choreDayWd = (settings) => weekday(periodKey(settings, "daily")); // before the reset time, it's still "yesterday" for chores

function columns(ctx) {
  const people = ctx.state.settings.people || [], names = people.map((p) => p.name);
  const cols = people.map((p) => ({ name: p.name, color: ctx.colorOf(p.name), list: ctx.state.chores.filter((c) => c.who === p.name) }));
  const others = ctx.state.chores.filter((c) => !names.includes(c.who));
  if (others.length) cols.push({ name: "Family", color: ctx.colorOf("Family"), list: others, orphan: true });
  return cols;
}

export function tools() {
  const d = new Date();
  return `<span class="tool-label">Chores · ${WEEKDAYS[d.getDay()]}</span><button class="btn push" data-act="add">+ Add chore</button>`;
}

export function render(ctx) {
  const todayWd = new Date().getDay(), choreWd = choreDayWd(ctx.state.settings), showCounts = ctx.state.settings.choreCounts !== false;
  const onToday = (c) => c.freq === "days" && daysOf(c).includes(choreWd);
  const row = (c) => {
    const done = isDone(ctx, c), dueToday = c.freq === "weekly" && hasDay(c) && +c.day === todayWd;
    return `<div class="item ${done ? "done" : ""}" data-row="${c.id}">
      <button class="check" data-act="toggle" data-id="${c.id}" aria-pressed="${done}" aria-label="${done ? "Uncheck" : "Check off"} ${esc(c.name)}"><span>${done ? "✓" : ""}</span></button>
      <button class="item-name" data-act="edit" data-id="${c.id}" aria-label="Edit ${esc(c.name)}">${esc(c.name)}</button>
      ${c.freq === "days" ? `<span class="due">${esc(daysLabel(c))}</span>` : ""}
      ${c.freq === "weekly" && hasDay(c) ? `<span class="due ${dueToday && !done ? "due-today" : ""}">${dueToday ? "Today" : WD[+c.day]}</span>` : ""}
    </div>`;
  };
  const byTs = (a, b) => (a.ts || 0) - (b.ts || 0);
  const byDay = (a, b) => (((hasDay(a) ? +a.day : 9) - todayWd + 7) % 7) - (((hasDay(b) ? +b.day : 9) - todayWd + 7) % 7) || byTs(a, b);
  const cols = columns(ctx);
  if (!cols.length) return `<p class="muted">Add family members in Settings to give them chores.</p>`;
  return `<div class="chores" style="--cols:${cols.length}">${cols.map((col) => {
    const daily = col.list.filter((c) => c.freq === "daily" || !c.freq || onToday(c)).sort(byTs), weekly = col.list.filter((c) => c.freq === "weekly").sort(byDay);
    const later = col.list.filter((c) => c.freq === "days" && !onToday(c)).sort(byTs);
    const active = daily.length + weekly.length, done = daily.concat(weekly).filter((c) => isDone(ctx, c)).length;
    return `<section class="chore-col">
      <div class="chore-head" style="background:${col.color}"><h2 class="serif">${esc(col.name)}</h2>
        ${showCounts && active ? `<span class="count">${done} of ${active} done</span>` : ""}
        ${col.orphan ? "" : `<button class="round small" data-act="add" data-who="${esc(col.name)}" aria-label="Add a chore for ${esc(col.name)}">+</button>`}</div>
      <div class="chore-body" data-keep-scroll="chores-${esc(col.name)}">
        ${daily.length ? `<h3 class="chore-sub">Today</h3><div class="items">${daily.map(row).join("")}</div>` : ""}
        ${weekly.length ? `<h3 class="chore-sub">This week</h3><div class="items">${weekly.map(row).join("")}</div>` : ""}
        ${later.length ? `<p class="not-today"><span>Not today:</span> ${later.map((c) => `<button data-act="edit" data-id="${c.id}" aria-label="Edit ${esc(c.name)}">${esc(c.name)} <span class="muted">(${esc(daysLabel(c))})</span></button>`).join(", ")}</p>` : ""}
        ${col.list.length ? "" : '<p class="muted small">No chores yet.</p>'}
      </div>
    </section>`;
  }).join("")}</div>`;
}

export const acts = {
  toggle: (ctx, d) => {
    const c = ctx.state.chores.find((x) => x.id === d.id);
    if (c) ctx.store.putChore({ ...c, doneFor: isDone(ctx, c) ? "" : periodKey(ctx.state.settings, c.freq) });
  },
  edit: (ctx, d) => { const c = ctx.state.chores.find((x) => x.id === d.id); if (c) editor(ctx, c); },
  add: (ctx, d) => editor(ctx, null, d.who),
};

function editor(ctx, chore, who) {
  const people = (ctx.state.settings.people || []).map((p) => p.name);
  const f = { who: chore ? chore.who : who || people[0] || "", freq: chore ? chore.freq || "daily" : "daily", day: chore && hasDay(chore) ? +chore.day : "", days: chore ? daysOf(chore) : [], confirm: false };
  ctx.openDialog({
    title: chore ? "Edit chore" : "New chore", dismiss: false, wide: true,
    render: () => `
      <div class="dlg-head"><h2 class="serif">${chore ? "Edit chore" : "New chore"}</h2><button class="btn push" data-act="close">Cancel</button><button class="btn primary" data-act="save">Save</button></div>
      <input id="ch-name" class="field big" placeholder="Chore name" value="${esc(chore ? chore.name : "")}" autocomplete="off" autofocus data-enter="save">
      <h3 class="sub-head">Whose chore</h3>
      <div class="chips who" role="group" aria-label="Whose chore">${people.map((n) => `<button class="chip" data-act="who" data-name="${esc(n)}" aria-pressed="${f.who === n}" style="background:${ctx.colorOf(n)}">${f.who === n ? "✓ " : ""}${esc(n)}</button>`).join("")}</div>
      <h3 class="sub-head">How often</h3>
      <div class="seg" role="group" aria-label="How often"><button data-act="freq" data-v="daily" aria-pressed="${f.freq === "daily"}">Every day</button><button data-act="freq" data-v="days" aria-pressed="${f.freq === "days"}">Certain days</button><button data-act="freq" data-v="weekly" aria-pressed="${f.freq === "weekly"}">Every week</button></div>
      ${f.freq === "days" ? `<h3 class="sub-head">On these days <span class="muted">(tap all that apply)</span></h3><div class="chips" role="group" aria-label="Days">
        ${WD.map((n, i) => `<button class="chip" data-act="toggleDay" data-v="${i}" aria-pressed="${f.days.includes(i)}">${f.days.includes(i) ? "✓ " : ""}${n}</button>`).join("")}</div>` : ""}
      ${f.freq === "weekly" ? `<h3 class="sub-head">Due</h3><div class="chips" role="group" aria-label="Due day">
        <button class="chip" data-act="day" data-v="" aria-pressed="${f.day === ""}">Any day</button>
        ${WD.map((n, i) => `<button class="chip" data-act="day" data-v="${i}" aria-pressed="${f.day === i}">${n}</button>`).join("")}</div>` : ""}
      <div class="dlg-foot">${chore ? `<button class="btn danger" data-act="del">${f.confirm ? "Tap again to delete" : "Delete"}</button>` : "<span></span>"}<span></span></div>`,
    acts: {
      close: () => ctx.closeDialog(),
      who: (d) => { f.who = d.name; ctx.refreshDialog(); },
      freq: (d) => { f.freq = d.v; ctx.refreshDialog(); },
      toggleDay: (d) => { const i = +d.v; f.days = f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i].sort(); ctx.refreshDialog(); },
      day: (d) => { f.day = d.v === "" ? "" : +d.v; ctx.refreshDialog(); },
      save: () => {
        const name = tidy(document.getElementById("ch-name").value);
        if (!name) { document.getElementById("ch-name").focus(); return; }
        if (!f.who) { ctx.toast("Add family members in Settings first"); return; }
        if (f.freq === "days" && !f.days.length) { ctx.toast("Tap at least one day"); return; }
        const fields = { name, who: f.who, freq: f.freq, day: f.freq === "weekly" ? f.day : "", days: f.freq === "days" ? f.days : [] };
        if (chore) ctx.store.putChore({ ...chore, ...fields, doneFor: (chore.freq === "weekly") === (f.freq === "weekly") ? chore.doneFor || "" : "" });
        else ctx.store.putChore({ id: uid(), ...fields, doneFor: "", ts: Date.now() });
        ctx.closeDialog();
      },
      del: () => {
        if (!f.confirm) { f.confirm = true; ctx.refreshDialog(); return; }
        ctx.store.delChore(chore.id); ctx.closeDialog();
        ctx.toast(`Deleted ${chore.name}`, () => ctx.store.putChore(chore));
      },
    },
  });
}
