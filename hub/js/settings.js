/* Settings: shared family settings (saved for everyone) and this device's own look and sound. */

import { esc, PALETTE, PALETTE_NAMES, timeLabel, tidy } from "./util.js";
import { MEAL_DAYS, dayColorName } from "./lists.js";
import { usesCards } from "./chores.js";

const TABS = [["general", "Family"], ["device", "This device"], ["calendar", "Calendar"], ["chores", "Chores"], ["meals", "Meals"]];
const ui = { tab: "general" };

export function tools(ctx) { return `<span class="tool-label">Settings (v${ctx.version})</span>`; }

const heading = (t) => `<h3 class="set-head">${esc(t)}</h3>`;
const rowWrap = (label, help, control, extra = "") => `<div class="set-row"><div class="set-text"><div class="set-label">${label}${extra}</div>${help ? `<div class="set-help">${esc(help)}</div>` : ""}</div><div class="set-control">${control}</div></div>`;
const seg = (act, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${String(cur) === String(v)}">${esc(l)}</button>`).join("")}</div>`;
const toggle = (act, on, label) => `<button class="switch" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="${act}"><span></span></button>`;
const stepper = (act, value, label) => `<div class="stepper"><button class="round" data-act="${act}" data-v="-30" aria-label="Earlier: ${esc(label)}">−</button><span>${esc(value)}</span><button class="round" data-act="${act}" data-v="30" aria-label="Later: ${esc(label)}">+</button></div>`;

export function render(ctx) {
  const s = ctx.state.settings, p = ctx.prefs;
  let body = "";
  if (ui.tab === "general") {
    body += heading("Family");
    body += rowWrap("Family name", "Shown at the top of every screen.", `<button class="btn value" data-act="editName">${esc(s.familyName || "")}</button>`);
    (s.people || []).forEach((person, i) => {
      body += rowWrap(esc(person.name), i === 0 ? "Each person’s color is used for their events." : "",
        `<div class="swatches" role="group" aria-label="Color for ${esc(person.name)}">${PALETTE_NAMES.map((c) => `<button class="swatch" data-act="color" data-i="${i}" data-c="${c}" aria-pressed="${person.color === c}" aria-label="${c}" style="background:${PALETTE[c]}">${person.color === c ? "✓" : ""}</button>`).join("")}</div>`,
        ` <button class="btn small" data-act="renamePerson" data-i="${i}">Rename</button> <button class="btn small" data-act="removePerson" data-i="${i}">Remove</button>`);
    });
    body += rowWrap("Add a family member", "", `<button class="btn" data-act="addPerson">+ Add person</button>`);
    body += heading("Clock and weather");
    body += rowWrap("Your town", "Used for the weather in the top corner.", `<button class="btn value" data-act="place">${s.place ? esc(s.place.name) : "Add your town"}</button>`);
    body += rowWrap("Temperature", "", seg("unit", s.unit, [["F", "°F"], ["C", "°C"]]));
    body += rowWrap("Clock style", "", seg("clock", s.clock, [["12", "2:30 PM"], ["24", "14:30"]]));
    body += heading("Account");
    body += rowWrap("Signed in as", ctx.store.userEmail(), `<button class="btn" data-act="signout">Sign out</button>`);
  } else if (ui.tab === "device") {
    body += heading("Only on this device");
    body += rowWrap("Look", "“Dark after sunset” switches by itself each evening.", seg("theme", p.theme, [["light", "Light"], ["dark", "Dark"], ["sunset", "Dark after sunset"]]));
    body += rowWrap("Tap sounds", "A soft click when you tap a button.", toggle("sound", p.sound, "Tap sounds"));
  } else if (ui.tab === "calendar") {
    body += heading("Views");
    body += rowWrap("Opens to", "", seg("defView", s.defView, [["days", "5 days"], ["month", "Month"]]));
    body += rowWrap("Weeks start on", "For the month view.", seg("weekStart", s.weekStart || 0, [[0, "Sunday"], [1, "Monday"]]));
    body += heading("5-day view on the frame");
    body += rowWrap("Day starts at", "Earlier events still show; the day stretches to fit.", stepper("dayFrom", timeLabel(s.dayFrom ?? 420), "day start"));
    body += rowWrap("Day ends at", "", stepper("dayTo", timeLabel((s.dayTo ?? 1260) % 1440), "day end"));
    body += rowWrap("Show a line at the current time", "", toggle("nowLine", s.nowLine !== false, "Show a line at the current time"));
    body += heading("New events");
    body += rowWrap("New events are for", "You can still change it for each event.", seg("defWho", s.defWho || "Family", ctx.people().map((x) => [x.name, x.name])));
  } else if (ui.tab === "chores") {
    body += heading("Resetting");
    body += rowWrap("Daily chores uncheck at", "Early morning works best, before anyone is up.", stepper("choreReset", timeLabel(s.choreReset ?? 240), "daily reset time"));
    body += rowWrap("Weekly chores uncheck on", "At the same time of day.", seg("choreWeek", s.choreWeek ?? 0, [[0, "Sunday"], [1, "Monday"], [6, "Saturday"]]));
    body += heading("Picture cards");
    (s.people || []).forEach((p, i) => { body += rowWrap(esc(p.name), i === 0 ? "Big pictures above each chore, for people who can’t read yet." : "", toggle("cards", usesCards(p), "Picture cards for " + p.name).replace('data-act="cards"', `data-act="cards" data-i="${i}"`)); });
  } else if (ui.tab === "meals") {
    body += heading("Day colors");
    MEAL_DAYS.forEach((d, i) => {
      const cur = dayColorName(ctx, d);
      body += rowWrap(d.day, i === 0 ? "The color of each day on the Meals screen." : "",
        `<div class="swatches" role="group" aria-label="Color for ${d.day}">${PALETTE_NAMES.map((c) => `<button class="swatch" data-act="dayColor" data-id="${d.id}" data-c="${c}" aria-pressed="${cur === c}" aria-label="${c}" style="background:${PALETTE[c]}">${cur === c ? "✓" : ""}</button>`).join("")}</div>`);
    });
  }
  return `<div class="settings">
    <nav class="set-tabs" aria-label="Settings sections">${TABS.map(([id, l]) => `<button data-act="tab" data-id="${id}" aria-current="${ui.tab === id ? "page" : "false"}">${l}</button>`).join("")}
      <p class="muted small set-note">Family settings are shared with every phone and the frame.</p></nav>
    <div class="set-body" data-keep-scroll="settings">${body}</div></div>`;
}

/* A small dialog that asks for one line of text */
function ask(ctx, title, value, apply) {
  ctx.openDialog({
    title, dismiss: false,
    render: () => `<div class="dlg-head"><h2 class="serif">${esc(title)}</h2><button class="btn push" data-act="close">Cancel</button><button class="btn primary" data-act="ok">Save</button></div>
      <input id="ask-text" class="field big" value="${esc(value || "")}" autocomplete="off" autofocus data-enter="ok">`,
    acts: { close: () => ctx.closeDialog(), ok: () => { const v = document.getElementById("ask-text").value.trim(); if (v) apply(v); ctx.closeDialog(); } },
  });
}

function placeSearch(ctx) {
  const ui2 = { results: null, msg: "" };
  ctx.openDialog({
    title: "Your town", dismiss: false,
    render: () => `<div class="dlg-head"><h2 class="serif">Your town</h2><button class="btn push" data-act="close">Cancel</button></div>
      <div class="add-row"><input id="place-q" class="field big" placeholder="Town name, like Columbus" autocomplete="off" autofocus data-enter="find"><button class="btn primary" data-act="find">Search</button></div>
      <p class="muted small" role="status">${esc(ui2.msg)}</p>
      <div class="results">${(ui2.results || []).map((r, i) => `<button class="btn result" data-act="pickPlace" data-i="${i}">${esc(r.name)}${r.admin1 ? ", " + esc(r.admin1) : ""}${r.country_code && r.country_code !== "US" ? " (" + esc(r.country_code) + ")" : ""}</button>`).join("")}</div>`,
    acts: {
      close: () => ctx.closeDialog(),
      find: async () => {
        const q = document.getElementById("place-q").value.trim();
        if (!q) return;
        ui2.msg = "Searching…"; ctx.refreshDialog();
        try {
          const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`)).json();
          ui2.results = j.results || [];
          ui2.msg = ui2.results.length ? "Tap your town:" : "No towns found. Try just the town name.";
        } catch (e) { ui2.msg = "Couldn’t search right now. Check your connection."; }
        ctx.refreshDialog();
      },
      pickPlace: (d) => {
        const r = ui2.results[+d.i];
        ctx.store.saveSettings({ place: { name: r.name + (r.admin1 ? ", " + r.admin1 : ""), lat: r.latitude, lon: r.longitude } });
        ctx.closeDialog();
      },
    },
  });
}

export const acts = {
  tab: (ctx, d) => { ui.tab = d.id; ctx.render(); },
  editName: (ctx) => ask(ctx, "Family name", ctx.state.settings.familyName, (v) => ctx.store.saveSettings({ familyName: v })),
  color: (ctx, d) => { const people = ctx.state.settings.people.map((p, i) => (i === +d.i ? { ...p, color: d.c } : p)); ctx.store.saveSettings({ people }); },
  renamePerson: (ctx, d) => {
    const old = ctx.state.settings.people[+d.i];
    ask(ctx, "Rename " + old.name, old.name, (v) => {
      v = tidy(v);
      ctx.store.saveSettings({ people: ctx.state.settings.people.map((p, i) => (i === +d.i ? { ...p, name: v } : p)) });
      ctx.state.events.filter((e) => e.who === old.name).forEach((e) => ctx.store.putEvent({ ...e, who: v })); // keep their events theirs
    });
  },
  removePerson: (ctx, d) => {
    const prev = ctx.state.settings.people.slice(), gone = prev[+d.i];
    ctx.store.saveSettings({ people: prev.filter((_, i) => i !== +d.i) });
    ctx.toast(`Removed ${gone.name}. Their events now show as Family colors.`, () => ctx.store.saveSettings({ people: prev }));
  },
  addPerson: (ctx) => ask(ctx, "New person’s name", "", (v) => {
    const used = ctx.state.settings.people.map((p) => p.color);
    ctx.store.saveSettings({ people: [...ctx.state.settings.people, { name: tidy(v), color: PALETTE_NAMES.find((c) => !used.includes(c) && c !== "gray") || "gray" }] });
  }),
  place: (ctx) => placeSearch(ctx),
  unit: (ctx, d) => ctx.store.saveSettings({ unit: d.v }),
  clock: (ctx, d) => ctx.store.saveSettings({ clock: d.v }),
  theme: (ctx, d) => ctx.setPref("theme", d.v),
  sound: (ctx) => ctx.setPref("sound", !ctx.prefs.sound),
  defView: (ctx, d) => ctx.store.saveSettings({ defView: d.v }),
  weekStart: (ctx, d) => ctx.store.saveSettings({ weekStart: +d.v }),
  dayFrom: (ctx, d) => { const s = ctx.state.settings; ctx.store.saveSettings({ dayFrom: Math.min(Math.max(0, (s.dayFrom ?? 420) + +d.v), (s.dayTo ?? 1260) - 120) }); },
  dayTo: (ctx, d) => { const s = ctx.state.settings; ctx.store.saveSettings({ dayTo: Math.max(Math.min(1440, (s.dayTo ?? 1260) + +d.v), (s.dayFrom ?? 420) + 120) }); },
  nowLine: (ctx) => ctx.store.saveSettings({ nowLine: ctx.state.settings.nowLine === false }),
  defWho: (ctx, d) => ctx.store.saveSettings({ defWho: d.v }),
  choreReset: (ctx, d) => ctx.store.saveSettings({ choreReset: ((ctx.state.settings.choreReset ?? 240) + +d.v + 1440) % 1440 }),
  choreWeek: (ctx, d) => ctx.store.saveSettings({ choreWeek: +d.v }),
  cards: (ctx, d) => ctx.store.saveSettings({ people: ctx.state.settings.people.map((p, i) => (i === +d.i ? { ...p, cards: !usesCards(p) } : p)) }),
  dayColor: (ctx, d) => ctx.store.saveSettings({ mealColors: { ...(ctx.state.settings.mealColors || {}), [d.id]: d.c } }),
  signout: (ctx) => ctx.store.signOut(),
};
