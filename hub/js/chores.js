/* Chores: a tinted column per person (stacked on phones). Simple rows for most people,
   big picture cards (emoji) for anyone with "Picture cards" on in Settings (Nate by default).
   Sections: Morning, Afternoon, Evening, Any time, This week. Big day switcher at the top:
   other days can be viewed, but only today's chores can be checked off.
   A chore counts as done when its "doneFor" matches the current day (daily) or week (weekly),
   so chores uncheck themselves at the reset time without anything having to run overnight. */

import { esc, uid, tidy, dstr, addDays, weekday, shortDate, WD, WEEKDAYS } from "./util.js";

/* The day or week a check mark belongs to right now */
export function periodKey(settings, freq, now = new Date()) {
  const reset = settings.choreReset ?? 240, d = new Date(now);
  if (d.getHours() * 60 + d.getMinutes() < reset) d.setDate(d.getDate() - 1);
  const day = dstr(d);
  if (freq !== "weekly") return day;
  return weekKey(settings, day);
}
const weekKey = (settings, day) => "week-" + addDays(day, -((weekday(day) - (settings.choreWeek ?? 0) + 7) % 7));
const isDone = (ctx, c) => !!c.doneFor && c.doneFor === periodKey(ctx.state.settings, c.freq);
const hasDay = (c) => c.day !== "" && c.day != null;
/* "Certain days" chores (freq "days") list their weekdays in c.days, 0 = Sunday */
const daysOf = (c) => (Array.isArray(c.days) ? c.days.map(Number).sort() : []);
const daysLabel = (c) => { const d = daysOf(c); return d.length === 7 ? "Every day" : d.map((i) => WD[i]).join(" "); };
export const PARTS = [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"], ["", "Any time"]];

/* ---------- Picture cards ---------- */
export const usesCards = (p) => (p && p.cards != null ? !!p.cards : !!p && p.name === "Nate");
const SUGGEST = [
  [/teeth|tooth|floss/, "🪥"], [/shower/, "🚿"], [/bath/, "🛁"], [/wash.*hand|hand/, "🧼"], [/hair|comb/, "💇"], [/potty|toilet|bathroom/, "🚽"],
  [/dress|clothes|shirt/, "👕"], [/pajama|pj/, "🌙"], [/shoe/, "👟"], [/make.*bed|\bbed\b/, "🛏️"], [/bedtime|sleep|nap/, "😴"],
  [/breakfast|cereal/, "🥣"], [/lunchbox|pack.*lunch|lunch/, "🥪"], [/dinner|table|eat/, "🍽️"], [/dish/, "🍽️"],
  [/homework|worksheet|write/, "✏️"], [/read|book/, "📚"], [/piano/, "🎹"], [/guitar/, "🎸"], [/practice|music|violin/, "🎵"],
  [/toy|lego/, "🧸"], [/vacuum|sweep/, "🧹"], [/room|tidy|pick up|clean/, "🧽"], [/trash|garbage/, "🗑️"], [/recycl/, "♻️"],
  [/laundry|fold|hamper/, "🧺"], [/\bcat\b|kitty/, "🐱"], [/\bdog\b|puppy|walk/, "🐶"], [/fish/, "🐟"], [/feed|pet/, "🐾"],
  [/plant|water/, "🪴"], [/backpack|school/, "🎒"], [/medicine|vitamin/, "💊"], [/exercise|run|sport|soccer/, "⚽"], [/outside|yard|garden|rake/, "🌳"],
  [/car\b|car wash/, "🚗"], [/mail/, "📬"], [/kind|hug|help/, "💛"],
];
export const suggestIcon = (name) => { const n = String(name || "").toLowerCase(); const hit = SUGGEST.find(([re]) => re.test(n)); return hit ? hit[1] : "⭐"; };
const ICONS = [...new Set(SUGGEST.map((s) => s[1]).concat(["⭐", "🙂", "🎨", "🧩", "🚲", "🍎", "🥛", "💤"]))];
const iconOf = (c) => c.icon || suggestIcon(c.name);

/* ---------- Which day is showing ---------- */
const view = { day: null };
const choreToday = (ctx) => periodKey(ctx.state.settings, "daily");
const shownDay = (ctx) => view.day || choreToday(ctx);
function dueOn(c, day) {
  const wd = weekday(day);
  if (c.freq === "weekly") return !hasDay(c) || +c.day === wd;
  if (c.freq === "days") return daysOf(c).includes(wd);
  return true;
}
/* Check marks only mean something for today (and, for weekly chores, this week) */
function doneOn(ctx, c, day) {
  const s = ctx.state.settings;
  if (c.freq === "weekly") return weekKey(s, day) === periodKey(s, "weekly") && isDone(ctx, c);
  return day === choreToday(ctx) && isDone(ctx, c);
}

function columns(ctx) {
  const people = ctx.state.settings.people || [], names = people.map((p) => p.name);
  const cols = people.map((p) => ({ name: p.name, color: ctx.colorOf(p.name), cards: usesCards(p), list: ctx.state.chores.filter((c) => c.who === p.name) }));
  const others = ctx.state.chores.filter((c) => !names.includes(c.who));
  if (others.length) cols.push({ name: "Family", color: ctx.colorOf("Family"), cards: false, list: others });
  return cols;
}

export function tools(ctx) {
  const day = shownDay(ctx), today = choreToday(ctx), isToday = day === today;
  const label = isToday ? "Today" : day === addDays(today, 1) ? "Tomorrow" : day === addDays(today, -1) ? "Yesterday" : WEEKDAYS[weekday(day)];
  return `<div class="day-nav">
      <button class="round big" data-act="day" data-dir="-1" aria-label="Previous day">‹</button>
      <div class="day-label"><strong>${label}</strong><span>${isToday || label !== WEEKDAYS[weekday(day)] ? WEEKDAYS[weekday(day)] + ", " : ""}${shortDate(day)}</span></div>
      <button class="round big" data-act="day" data-dir="1" aria-label="Next day">›</button>
      ${isToday ? "" : '<button class="btn today-btn" data-act="today">Today</button>'}
    </div>
    <button class="btn push" data-act="add">+ Add chore</button>`;
}

export function render(ctx) {
  const day = shownDay(ctx), isToday = day === choreToday(ctx);
  const cols = columns(ctx);
  if (!cols.length) return `<p class="muted">Add family members in Settings to give them chores.</p>`;
  const byTs = (a, b) => (a.ts || 0) - (b.ts || 0);
  const item = (c, cards) => {
    const done = doneOn(ctx, c, day), canCheck = isToday || (c.freq === "weekly" && weekKey(ctx.state.settings, day) === periodKey(ctx.state.settings, "weekly"));
    const tag = c.freq === "weekly" ? (hasDay(c) ? WD[+c.day] : "Any day") : c.freq === "days" ? daysLabel(c) : "";
    const check = `<button class="c-check" data-act="toggle" data-id="${c.id}" data-can="${canCheck ? 1 : ""}" aria-pressed="${done}" aria-label="${done ? "Uncheck" : "Check off"} ${esc(c.name)}" ${canCheck ? "" : 'aria-disabled="true"'}><span>${done ? "✓" : ""}</span></button>`;
    if (cards) return `<div class="c-card ${done ? "done" : ""}">
        <button class="c-emoji" data-act="edit" data-id="${c.id}" aria-label="Edit ${esc(c.name)}"><span class="emoji" aria-hidden="true">${iconOf(c)}</span></button>
        <div class="c-card-foot"><button class="c-name" data-act="edit" data-id="${c.id}">${esc(c.name)}${tag ? `<span class="c-tag">${esc(tag)}</span>` : ""}</button>${check}</div></div>`;
    return `<div class="c-row ${done ? "done" : ""}"><button class="c-name" data-act="edit" data-id="${c.id}">${esc(c.name)}${tag ? `<span class="c-tag">${esc(tag)}</span>` : ""}</button>${check}</div>`;
  };
  return `<div class="chores" data-swipe style="--cols:${cols.length}">${cols.map((col) => {
    const due = col.list.filter((c) => dueOn(c, day));
    const groups = PARTS.map(([id, label]) => [label, due.filter((c) => c.freq !== "weekly" && (c.part || "") === id).sort(byTs)])
      .concat([["This week", due.filter((c) => c.freq === "weekly").sort(byTs)]]).filter((g) => g[1].length);
    return `<section class="chore-col ${col.cards ? "cards" : ""}" style="--tint:${col.color}">
      <h2 class="serif chore-who">${esc(col.name)}</h2>
      <div class="chore-body" data-keep-scroll="chores-${esc(col.name)}">
        ${groups.map(([label, list]) => `<h3 class="chore-sub">${label}</h3><div class="c-list">${list.map((c) => item(c, col.cards)).join("")}</div>`).join("")}
        ${due.length ? "" : `<p class="muted small c-empty">${col.list.length ? "Nothing on this day." : "No chores yet."}</p>`}
      </div>
    </section>`;
  }).join("")}</div>`;
}

function moveDay(ctx, dir) { view.day = addDays(shownDay(ctx), dir); if (view.day === choreToday(ctx)) view.day = null; ctx.render(); }
export const onSwipe = (ctx, dir) => moveDay(ctx, dir);
export const acts = {
  day: (ctx, d) => moveDay(ctx, +d.dir),
  today: (ctx) => { view.day = null; ctx.render(); },
  toggle: (ctx, d) => {
    const c = ctx.state.chores.find((x) => x.id === d.id);
    if (!c) return;
    if (!d.can) { ctx.toast("Only today’s chores can be checked off"); return; }
    ctx.store.putChore({ ...c, doneFor: isDone(ctx, c) ? "" : periodKey(ctx.state.settings, c.freq) });
  },
  edit: (ctx, d) => { const c = ctx.state.chores.find((x) => x.id === d.id); if (c) editor(ctx, c); },
  add: (ctx, d) => editor(ctx, null, d.who),
};

function editor(ctx, chore, who) {
  const people = ctx.state.settings.people || [];
  const f = {
    who: chore ? chore.who : who || (people[0] && people[0].name) || "", freq: chore ? chore.freq || "daily" : "daily",
    day: chore && hasDay(chore) ? +chore.day : "", days: chore ? daysOf(chore) : [], part: chore ? chore.part || "" : "",
    icon: chore ? chore.icon || "" : "", picking: false, confirm: false,
  };
  const nameNow = () => { const i = document.getElementById("ch-name"); return i ? i.value : chore ? chore.name : ""; };
  ctx.openDialog({
    title: chore ? "Edit chore" : "New chore", dismiss: false, wide: true,
    render: () => {
      const person = people.find((p) => p.name === f.who), cards = usesCards(person), shown = f.icon || suggestIcon(nameNow());
      return `
      <div class="dlg-head"><h2 class="serif">${chore ? "Edit chore" : "New chore"}</h2><button class="btn push" data-act="close">Cancel</button><button class="btn primary" data-act="save">Save</button></div>
      <input id="ch-name" class="field big" placeholder="Chore name" value="${esc(chore ? chore.name : "")}" autocomplete="off" autofocus data-enter="save" data-change="nameChanged">
      <h3 class="sub-head">Whose chore</h3>
      <div class="chips who" role="group" aria-label="Whose chore">${people.map((p) => `<button class="chip" data-act="who" data-name="${esc(p.name)}" aria-pressed="${f.who === p.name}" style="background:${ctx.colorOf(p.name)}">${f.who === p.name ? "✓ " : ""}${esc(p.name)}</button>`).join("")}</div>
      ${cards ? `<h3 class="sub-head">Picture</h3>
        <div class="pic-pick"><button class="emoji-now" data-act="pickIcon" aria-label="Change picture"><span class="emoji" aria-hidden="true">${shown}</span></button>
          <span class="muted small">${f.icon ? "Tap to change." : "Picked from the name. Tap to change."}</span></div>
        ${f.picking ? `<div class="emoji-grid" role="group" aria-label="Pictures">${ICONS.map((e) => `<button class="emoji-opt" data-act="icon" data-v="${e}" aria-pressed="${shown === e}"><span class="emoji" aria-hidden="true">${e}</span></button>`).join("")}</div>` : ""}` : ""}
      <h3 class="sub-head">How often</h3>
      <div class="seg" role="group" aria-label="How often"><button data-act="freq" data-v="daily" aria-pressed="${f.freq === "daily"}">Every day</button><button data-act="freq" data-v="days" aria-pressed="${f.freq === "days"}">Certain days</button><button data-act="freq" data-v="weekly" aria-pressed="${f.freq === "weekly"}">Every week</button></div>
      ${f.freq === "days" ? `<h3 class="sub-head">On these days <span class="muted">(tap all that apply)</span></h3><div class="chips" role="group" aria-label="Days">
        ${WD.map((n, i) => `<button class="chip" data-act="toggleDay" data-v="${i}" aria-pressed="${f.days.includes(i)}">${f.days.includes(i) ? "✓ " : ""}${n}</button>`).join("")}</div>` : ""}
      ${f.freq === "weekly" ? `<h3 class="sub-head">Due</h3><div class="chips" role="group" aria-label="Due day">
        <button class="chip" data-act="day" data-v="" aria-pressed="${f.day === ""}">Any day</button>
        ${WD.map((n, i) => `<button class="chip" data-act="day" data-v="${i}" aria-pressed="${f.day === i}">${n}</button>`).join("")}</div>`
      : `<h3 class="sub-head">Time of day</h3><div class="seg" role="group" aria-label="Time of day">${PARTS.map(([id, l]) => `<button data-act="part" data-v="${id}" aria-pressed="${f.part === id}">${l}</button>`).join("")}</div>`}
      <div class="dlg-foot">${chore ? `<button class="btn danger" data-act="del">${f.confirm ? "Tap again to delete" : "Delete"}</button>` : "<span></span>"}<span></span></div>`;
    },
    acts: {
      close: () => ctx.closeDialog(),
      nameChanged: () => { if (!f.icon) ctx.refreshDialog(); },
      who: (d) => { f.who = d.name; ctx.refreshDialog(); },
      pickIcon: () => { f.picking = !f.picking; ctx.refreshDialog(); },
      icon: (d) => { f.icon = d.v === suggestIcon(nameNow()) ? "" : d.v; f.picking = false; ctx.refreshDialog(); },
      freq: (d) => { f.freq = d.v; ctx.refreshDialog(); },
      part: (d) => { f.part = d.v; ctx.refreshDialog(); },
      toggleDay: (d) => { const i = +d.v; f.days = f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i].sort(); ctx.refreshDialog(); },
      day: (d) => { f.day = d.v === "" ? "" : +d.v; ctx.refreshDialog(); },
      save: () => {
        const name = tidy(document.getElementById("ch-name").value);
        if (!name) { document.getElementById("ch-name").focus(); return; }
        if (!f.who) { ctx.toast("Add family members in Settings first"); return; }
        if (f.freq === "days" && !f.days.length) { ctx.toast("Tap at least one day"); return; }
        const fields = { name, who: f.who, freq: f.freq, day: f.freq === "weekly" ? f.day : "", days: f.freq === "days" ? f.days : [], part: f.freq === "weekly" ? "" : f.part, icon: f.icon };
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
