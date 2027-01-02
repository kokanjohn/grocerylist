/* Address suggestions for any input with data-places and a following .sugg box:
   1) places the family already used on events (free, private, no network)
   2) Photon (photon.komoot.io), a free OpenStreetMap address search. Its makers allow occasional use of
      their public server and throttle heavy use, so we wait for a pause in typing, ask at most once a second,
      and remember answers. Data © OpenStreetMap contributors (ODbL). */

import { esc } from "./util.js";

let getCtx = () => null;
export function initPlaces(ctxGetter) { getCtx = ctxGetter; }

const PHOTON = "https://photon.komoot.io/api/";
const cache = new Map();
let timer = null, lastAsk = 0, inflight = null;

/* Addresses used before, most used first, then most recent */
function saved(ctx) {
  const by = new Map();
  ctx.state.events.forEach((e) => {
    const w = (e.where || "").trim();
    if (!w) return;
    const k = w.toLowerCase(), hit = by.get(k) || { text: w, n: 0, last: "" };
    hit.n++; if ((e.date || "") > hit.last) { hit.last = e.date || ""; hit.text = w; }
    by.set(k, hit);
  });
  return [...by.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).map((x) => x.text);
}

function describe(f) {
  const p = f.properties || {};
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const town = p.city || p.town || p.village || p.district || p.county || "";
  const isAddress = p.osm_key === "building" || p.osm_key === "place" && p.osm_value === "house" || (!!p.housenumber && (!p.name || p.name === street));
  const main = isAddress ? street || p.name : p.name || street;
  const sub = [isAddress ? "" : street, town, [p.state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const full = [main, sub].filter(Boolean).join(", ");
  return { main: main || sub, sub: main ? sub : "", full };
}

async function lookup(q) {
  const ctx = getCtx(), place = ctx && ctx.state.settings.place;
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const wait = Math.max(0, 1000 - (Date.now() - lastAsk));
  if (wait) await new Promise((r) => setTimeout(r, wait));
  if (inflight) inflight.abort();
  inflight = new AbortController();
  lastAsk = Date.now();
  const u = new URL(PHOTON);
  u.searchParams.set("q", q); u.searchParams.set("limit", "5"); u.searchParams.set("lang", "en");
  if (place && place.lat != null) { u.searchParams.set("lat", place.lat); u.searchParams.set("lon", place.lon); u.searchParams.set("zoom", "10"); }
  const res = await fetch(u, { signal: inflight.signal });
  if (!res.ok) throw new Error("Photon " + res.status);
  const j = await res.json();
  const seen = new Set(), out = [];
  (j.features || []).map(describe).forEach((d) => { const k = d.full.toLowerCase(); if (d.full && !seen.has(k)) { seen.add(k); out.push(d); } });
  cache.set(key, out);
  return out;
}

function boxFor(input) { const b = input.parentElement && input.parentElement.querySelector(".sugg"); return b; }
function show(input, found, note) {
  const box = boxFor(input), ctx = getCtx();
  if (!box || !ctx) return;
  const q = input.value.trim().toLowerCase();
  const mine = saved(ctx).filter((t) => t.toLowerCase() !== q && (!q || t.toLowerCase().includes(q))).slice(0, 4);
  const fresh = (found || []).filter((d) => !mine.some((t) => t.toLowerCase() === d.full.toLowerCase()) && d.full.toLowerCase() !== q);
  const large = ctx.isLarge();
  let html = "";
  if (mine.length) html += `<div class="s-head">Used before</div>` + mine.map((t) => `<button type="button" data-fill="${esc(t)}"><span class="s-main">${esc(t)}</span></button>`).join("");
  if (fresh.length) html += `<div class="s-head">Addresses</div>` + fresh.map((d) => `<button type="button" data-fill="${esc(d.full)}"><span class="s-main">${esc(d.main)}</span>${d.sub ? `<span class="s-sub">${esc(d.sub)}</span>` : ""}</button>`).join("");
  if (note) html += `<div class="s-credit">${esc(note)}</div>`;
  else if (fresh.length) html += large ? `<div class="s-credit">Address search by Photon · © OpenStreetMap contributors</div>`
    : `<div class="s-credit">Address search by <a href="https://photon.komoot.io" target="_blank" rel="noopener">Photon</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</div>`;
  box.innerHTML = html;
}
function hide(input) { const box = boxFor(input); if (box) box.innerHTML = ""; }

document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches("input[data-places]")) show(e.target); });
document.addEventListener("focusout", (e) => { if (e.target.matches && e.target.matches("input[data-places]")) setTimeout(() => { if (document.activeElement !== e.target) hide(e.target); }, 200); });
document.addEventListener("input", (e) => {
  const input = e.target;
  if (!input.matches || !input.matches("input[data-places]")) return;
  show(input);
  clearTimeout(timer);
  const q = input.value.trim();
  if (q.length < 3) return;
  timer = setTimeout(async () => {
    try {
      const found = await lookup(q);
      if (input.value.trim() === q && document.activeElement === input) show(input, found);
    } catch (err) {
      if (err.name !== "AbortError" && input.value.trim() === q) show(input, [], navigator.onLine ? "Address search isn’t answering right now" : "Address search needs the internet");
    }
  }, 450);
});
/* Keep the box open while a suggestion is tapped, then fill it in */
document.addEventListener("pointerdown", (e) => { if (e.target.closest && e.target.closest(".sugg button")) e.preventDefault(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".sugg button[data-fill]");
  if (!b) return;
  const input = b.closest(".where-wrap").querySelector("input[data-places]");
  input.value = b.dataset.fill;
  hide(input);
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
