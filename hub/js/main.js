/* App shell: sign-in, menu, header (clock + weather), screens, dialogs, drag to reorder, swipe, toasts, theme, tap sound. */

import { openStore, DEFAULT_SETTINGS } from "./store.js";
import { esc, tapSound, nowLabel, setClock24, PALETTE } from "./util.js";
import * as calendar from "./calendar.js";
import * as lists from "./lists.js";
import * as chores from "./chores.js";
import * as settingsScreen from "./settings.js";
import { initPlaces } from "./places.js";

/* Shown in Settings as "Settings (vN)". Add 1 with every update. */
export const VERSION = 12;

const SCREENS = {
  calendar: { title: "Calendar", mod: calendar, icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>' },
  chores: { title: "Chores", mod: chores, icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>' },
  meals: { title: "Meals", mod: lists.meals, icon: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 4-3 7h3v11"/>' },
  groceries: { title: "Groceries", mod: lists.groceries, icon: '<path d="M3 4h2l2.5 11h10L20 8H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>' },
  settings: { title: "Settings", mod: settingsScreen, icon: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>' },
};
const svg = (paths, size = 28) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const WEATHER_ICON = '<path d="M8 4v1M4.2 6.2l.7.7M3 10h1M11.8 6.2l-.7.7"/><path d="M5.5 11.5a3 3 0 1 1 5.6-1.9"/><path d="M8 19h9a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 8 13a3 3 0 0 0 0 6z"/>';

/* ---------- This device's own preferences (not shared) ---------- */
const PREFS_KEY = "family-hub-device-v1";
const prefs = (() => { try { return { theme: "light", sound: true, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") }; } catch (e) { return { theme: "light", sound: true }; } })();
export function setPref(k, v) { prefs[k] = v; try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } applyTheme(); render(); }

/* ---------- State ---------- */
const state = {
  user: undefined, settings: { ...DEFAULT_SETTINGS }, events: [], chores: [], items: [], presets: {}, custom: {}, mealNames: {}, images: {},
  status: "", weather: null, dialog: null, ready: false,
};
const demo = new URLSearchParams(location.search).has("demo");
const large = window.matchMedia("(min-width: 900px) and (min-height: 600px) and (orientation: landscape)");

let store;
const app = document.getElementById("app");
let routeName = () => { const r = location.hash.replace("#", ""); return SCREENS[r] ? r : "calendar"; };

/* Everything a screen needs */
export const ctx = {
  state, prefs,
  get store() { return store; },
  isLarge: () => large.matches,
  people: () => [...(state.settings.people || []), { name: "Family", color: "gray" }],
  colorOf(who) { const p = ctx.people().find((x) => x.name === who); return PALETTE[(p && p.color) || "gray"] || PALETTE.gray; },
  render: () => render(),
  openDialog(d) { state.dialog = d; renderDialog(true); },
  closeDialog() { state.dialog = null; renderDialog(true); },
  refreshDialog: () => renderDialog(false),
  toast, setPref, svg, version: VERSION,
};

/* ---------- Boot ---------- */
initPlaces(() => ctx);
boot();
async function boot() {
  applyTheme();
  app.innerHTML = `<div class="center-screen"><p class="muted">Loading…</p></div>`;
  try {
    store = await openStore({
      auth(u) { state.user = u; render(); },
      settings(s) { state.settings = s; setClock24(s.clock === "24"); loadWeather(); render(); },
      events(v) { state.events = v; update(); },
      chores(v) { state.chores = v; update(); },
      items(v) { state.items = v; update(); },
      presets(v) { state.presets = v; update(); },
      custom(v) { state.custom = v; update(); },
      mealNames(v) { state.mealNames = v; update(); },
      images(v) { state.images = v; update(); },
      status(s) { state.status = s; const el = document.getElementById("sync"); if (el) el.textContent = statusText(); },
    }, { demo });
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="center-screen"><h1 class="serif">Can’t connect</h1><p class="muted">Check your internet connection and reload the page.</p></div>`;
  }
  setInterval(() => { tickClock(); if ((routeName() === "calendar" || routeName() === "chores") && !state.dialog) update(); }, 15000);
  setInterval(loadWeather, 30 * 60 * 1000);
  window.addEventListener("hashchange", () => { state.dialog = null; render(); renderDialog(true); });
  large.addEventListener("change", () => render());
}
let pending = false;
function update() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; if (state.user && typeof state.user === "object") { renderScreen(); if (state.dialog && state.dialog.live) renderDialog(false); } }); }
const statusText = () => ({ saving: "Saving…", offline: "Offline – changes will sync later", connecting: "Connecting…", error: "Sync problem", demo: "Demo mode – changes stay on this device" }[state.status] || "");

/* ---------- Rendering ---------- */
function render() {
  if (state.user === undefined) return;
  if (state.user === null) return renderSignIn();
  if (state.user === "denied" || state.user === "error") return renderDenied();
  const r = routeName();
  app.innerHTML = `
    <nav class="menu" aria-label="Screens">
      ${Object.entries(SCREENS).map(([id, s]) => `<a href="#${id}" class="menu-item" ${id === r ? 'aria-current="page"' : ""}>${svg(s.icon, large.matches ? 40 : 26)}<span>${s.title}</span></a>`).join("")}
    </nav>
    <div class="page">
      <header class="top">
        <h1 class="serif family">${esc(state.settings.familyName || "Our Family")}</h1>
        <div id="screen-tools" class="tools"></div>
        <div class="clock-box"><span id="clock" class="clock">${nowLabel()}</span><span id="weather" class="weather">${weatherHtml()}</span></div>
      </header>
      <p id="sync" class="sync" role="status">${statusText()}</p>
      <main id="screen" class="screen screen-${r}"></main>
    </div>
    <div id="dialog-root"></div>
    <div id="toast" class="toast" role="status" hidden></div>`;
  renderScreen();
  renderDialog(true);
}
function renderScreen() {
  const el = document.getElementById("screen"), tools = document.getElementById("screen-tools");
  if (!el || dragging) return;
  const mod = SCREENS[routeName()].mod;
  keepInputs(el, () => { el.innerHTML = mod.render(ctx); });
  if (tools) tools.innerHTML = mod.tools ? mod.tools(ctx) : "";
  if (mod.after) mod.after(ctx, el);
}
function renderDialog(fresh) {
  const root = document.getElementById("dialog-root");
  if (!root) return;
  const d = state.dialog;
  if (!d) { root.innerHTML = ""; return; }
  const html = `<div class="scrim"><div class="dialog ${d.wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(d.title || "")}">${d.render(ctx)}</div></div>`;
  if (fresh) {
    if (drawing) { redraw = () => renderDialog(true); return; }
    drawing++;
    try { root.innerHTML = html; } finally { drawing--; }
    const f = root.querySelector("[autofocus]");
    if (f && !large.matches) setTimeout(() => f.focus(), 50);
  } else {
    keepInputs(root, () => { root.innerHTML = html; });
  }
}
/* Re-drawing replaces the page's HTML; keep what is typed in inputs with an id, and the cursor position. */
let drawing = 0, redraw = null;
function keepInputs(root, draw) {
  /* Removing a focused box fires its "change" event, which may ask for another redraw mid-way: run that one afterwards */
  if (drawing) { redraw = () => keepInputs(root, draw); return; }
  drawing++;
  try { keepInputsNow(root, draw); } finally { drawing--; }
  if (redraw) { const r = redraw; redraw = null; r(); }
}
function keepInputsNow(root, draw) {
  const vals = {};
  root.querySelectorAll("input[id], textarea[id], select[id]").forEach((i) => { vals[i.id] = i.type === "checkbox" ? i.checked : i.value; });
  const a = document.activeElement, focusId = a && root.contains(a) && a.id, sel = focusId && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
  const scrolls = [...root.querySelectorAll("[data-keep-scroll]")].map((e) => [e.dataset.keepScroll, e.scrollTop, e.scrollLeft]);
  draw();
  Object.entries(vals).forEach(([id, v]) => { const i = root.querySelector("#" + CSS.escape(id)); if (i) { if (i.type === "checkbox") i.checked = v; else i.value = v; } });
  scrolls.forEach(([k, t, l]) => { const e = root.querySelector(`[data-keep-scroll="${k}"]`); if (e) { e.scrollTop = t; e.scrollLeft = l; } });
  if (focusId) { const i = root.querySelector("#" + CSS.escape(focusId)); if (i) { i.focus(); if (sel) try { i.setSelectionRange(...sel); } catch (e) { /* not text */ } } }
}

function renderSignIn() {
  app.innerHTML = `<div class="center-screen">
    <h1 class="serif big">Family Hub</h1>
    <p class="muted">Sign in with the Google account on your family’s list.</p>
    <button class="btn primary big-btn" data-act="signin">Sign in with Google</button>
    <p id="signin-msg" class="muted small" role="status"></p>
  </div>`;
}
function renderDenied() {
  const email = store ? store.userEmail() : "";
  app.innerHTML = `<div class="center-screen">
    <h1 class="serif big">${state.user === "denied" ? "Not on the family list" : "Something went wrong"}</h1>
    <p class="muted">${state.user === "denied" ? `${esc(email)} isn’t allowed in yet. Add it to the members list in Firebase, or sign in with another account.` : "The app couldn’t load your family’s data. Check your connection and try again."}</p>
    <button class="btn big-btn" data-act="signout">Sign out</button>
  </div>`;
}

/* ---------- Header: clock and weather ---------- */
function tickClock() { const c = document.getElementById("clock"); if (c) c.textContent = nowLabel(); applyTheme(); }
function weatherHtml() {
  const w = state.weather;
  if (!w) return state.settings.place ? "" : `<a href="#settings" class="muted-link">Set up weather</a>`;
  return `${svg(WEATHER_ICON, 22)}${Math.round(w.temp)}° ${esc(w.text)}`;
}
const WMO = (c) => c === 0 ? "Clear" : c <= 1 ? "Mostly clear" : c === 2 ? "Partly cloudy" : c === 3 ? "Cloudy" : c <= 48 ? "Fog" : c <= 57 ? "Drizzle" : c <= 67 ? "Rain" : c <= 77 ? "Snow" : c <= 82 ? "Showers" : c <= 86 ? "Snow showers" : "Storms";
let weatherFor = "";
async function loadWeather(force) {
  const p = state.settings.place;
  if (!p || p.lat == null) { state.weather = null; return; }
  const sig = p.lat + "," + p.lon + "," + state.settings.unit;
  if (!force && sig === weatherFor && state.weather && Date.now() - state.weather.at < 25 * 60 * 1000) return;
  weatherFor = sig;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,weather_code&daily=sunrise,sunset&temperature_unit=${state.settings.unit === "C" ? "celsius" : "fahrenheit"}&timezone=auto&forecast_days=1`;
    const j = await (await fetch(u)).json();
    state.weather = { temp: j.current.temperature_2m, text: WMO(j.current.weather_code), sunrise: j.daily.sunrise[0], sunset: j.daily.sunset[0], at: Date.now() };
  } catch (e) { console.warn("Weather unavailable", e); }
  const el = document.getElementById("weather"); if (el) el.innerHTML = weatherHtml();
  applyTheme();
}

/* ---------- Theme (this device) ---------- */
function applyTheme() {
  let dark = prefs.theme === "dark";
  if (prefs.theme === "sunset") {
    const now = new Date(), w = state.weather;
    const rise = w ? new Date(w.sunrise) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7);
    const set = w ? new Date(w.sunset) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19);
    const t = now.getHours() * 60 + now.getMinutes(), r = rise.getHours() * 60 + rise.getMinutes(), s = set.getHours() * 60 + set.getMinutes();
    dark = t < r || t >= s;
  }
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? "#121417" : "#ffffff";
}

/* ---------- Toast with undo ---------- */
let toastTimer, toastUndo;
function toast(msg, undo) {
  const el = document.getElementById("toast"); if (!el) return;
  toastUndo = undo || null;
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="btn small" data-act="undo">Undo</button>' : ""}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; toastUndo = null; }, 5000);
}

/* ---------- Events: one listener for the whole app ---------- */
function findAct(el) {
  const t = el.closest("[data-act]");
  if (!t) return null;
  const inDialog = t.closest("#dialog-root");
  const mod = SCREENS[routeName()].mod;
  const name = t.dataset.act;
  if (inDialog && state.dialog && state.dialog.acts && state.dialog.acts[name]) return (e) => state.dialog.acts[name](t.dataset, t, e);
  if (mod.acts && mod.acts[name]) return (e) => mod.acts[name](ctx, t.dataset, t, e);
  if (GLOBAL[name]) return (e) => GLOBAL[name](t.dataset, t, e);
  return null;
}
const GLOBAL = {
  async signin() { const m = document.getElementById("signin-msg"); try { await store.signIn(); } catch (e) { if (m) m.textContent = "Sign-in didn’t work: " + (e.code || e.message || e); } },
  signout() { store.signOut(); },
  undo() { if (toastUndo) toastUndo(); toastUndo = null; document.getElementById("toast").hidden = true; },
  close() { ctx.closeDialog(); },
};
let swallowClick = false;
document.addEventListener("click", (e) => {
  if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); return; }
  if (e.target.classList && e.target.classList.contains("scrim")) { if (state.dialog && state.dialog.dismiss !== false) ctx.closeDialog(); return; }
  const fn = findAct(e.target);
  if (fn) { if (!e.target.closest("label, select, input")) e.preventDefault(); fn(e); }
});
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-change]");
  if (!t) return;
  const name = t.dataset.change, mod = SCREENS[routeName()].mod;
  if (t.closest("#dialog-root") && state.dialog && state.dialog.acts && state.dialog.acts[name]) state.dialog.acts[name](t.dataset, t);
  else if (mod.acts && mod.acts[name]) mod.acts[name](ctx, t.dataset, t);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.dialog) { ctx.closeDialog(); return; }
  if (e.key === "Enter" && e.target.matches && e.target.matches("input[data-enter]")) {
    e.preventDefault();
    const btn = document.querySelector(`[data-act="${e.target.dataset.enter}"]`);
    if (btn) btn.click();
  }
});

/* Tap sound */
document.addEventListener("pointerdown", (e) => {
  if (prefs.sound && e.target.closest && e.target.closest("button, a, input, select, label")) tapSound();
}, true);

/* ---------- Drag to reorder: hold a [data-grip] inside a [data-row] inside a [data-sort] list ---------- */
let dragging = null;
document.addEventListener("pointerdown", (e) => {
  const grip = e.target.closest && e.target.closest("[data-grip]");
  if (!grip) return;
  const row = grip.closest("[data-row]"), list = grip.closest("[data-sort]");
  if (!row || !list) return;
  e.preventDefault();
  dragging = { row, list, startY: e.clientY, moved: false, id: e.pointerId };
  row.classList.add("dragging");
  try { grip.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
});
document.addEventListener("pointermove", (e) => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const { row, list } = dragging;
  if (Math.abs(e.clientY - dragging.startY) > 4) dragging.moved = true;
  const rows = [...list.querySelectorAll(":scope > [data-row]")].filter((r) => r !== row);
  const after = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
  if (after) list.insertBefore(row, after); else list.appendChild(row);
});
function endDrag(e) {
  if (!dragging || (e && e.pointerId !== dragging.id)) return;
  const { row, list, moved } = dragging;
  row.classList.remove("dragging");
  dragging = null;
  if (moved) {
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 50);
    const ids = [...list.querySelectorAll(":scope > [data-row]")].map((r) => r.dataset.row);
    const mod = SCREENS[routeName()].mod;
    const inDialog = list.closest("#dialog-root");
    if (inDialog && state.dialog && state.dialog.onSort) state.dialog.onSort(list.dataset.sort, ids);
    else if (mod.onSort) mod.onSort(ctx, list.dataset.sort, ids);
  }
  renderScreen();
  if (state.dialog && state.dialog.live) renderDialog(false);
}
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);

/* ---------- Swipe left/right on [data-swipe] ---------- */
let swipe = null;
document.addEventListener("pointerdown", (e) => {
  const area = e.target.closest && e.target.closest("[data-swipe]");
  if (!area || dragging || (e.target.closest && e.target.closest("[data-grip]"))) return;
  swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
document.addEventListener("pointerup", (e) => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 50);
    const mod = SCREENS[routeName()].mod;
    if (mod.onSwipe) mod.onSwipe(ctx, dx < 0 ? 1 : -1);
  }
});

/* ---------- Offline app install ---------- */
if ("serviceWorker" in navigator && !demo) {
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // A new version just took over: reload once so every file is the new one (not while typing in a dialog)
    if (!hadWorker || reloaded) return;
    const go = () => { reloaded = true; location.reload(); };
    if (state.dialog) { const t = setInterval(() => { if (!state.dialog) { clearInterval(t); go(); } }, 2000); } else go();
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch((e) => console.warn("No offline support", e));
}
