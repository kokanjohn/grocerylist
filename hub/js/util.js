/* Small shared helpers: escaping, dates, names, colors, tap sound. */

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
export const key = (n) => String(n || "").trim().toLowerCase();

/* "tortellini" -> "Tortellini" (same rule as the grocery app) */
export function tidy(name) {
  name = String(name || "").trim().replace(/\s+/g, " ");
  if (!name) return "";
  if (name.length > 4 && name === name.toUpperCase()) name = name.toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/* ---------- Dates (all as "YYYY-MM-DD" strings in local time) ---------- */
export const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");
export const dstr = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const dparse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => dstr(new Date());
export const addDays = (s, n) => { const d = dparse(s); d.setDate(d.getDate() + n); return dstr(d); };
export const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
const ymd = (s) => { const [y, m, d] = s.split("-").map(Number); return [y, m - 1, d]; };
export const weekday = (s) => dparse(s).getDay();
export const shortDate = (s) => MONTHS[+s.slice(5, 7) - 1].slice(0, 3) + " " + +s.slice(8);
export const mins = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : 0);
export const hhmm = (m) => pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60);

let clock24 = false;
export const setClock24 = (v) => { clock24 = !!v; };
export function timeLabel(m, withAmPm = true) {
  const h = Math.floor(m / 60) % 24, mm = m % 60;
  if (clock24) return pad(h) + ":" + pad(mm);
  return (h % 12 || 12) + (mm ? ":" + pad(mm) : "") + (withAmPm ? (h < 12 ? " AM" : " PM") : "");
}
export function rangeLabel(a, b) {
  if (clock24) return timeLabel(a) + "–" + timeLabel(b);
  return timeLabel(a, (a < 720) !== (b < 720)) + "–" + timeLabel(b);
}
export function nowLabel() {
  const d = new Date(), h = d.getHours(), m = d.getMinutes();
  return clock24 ? pad(h) + ":" + pad(m) : (h % 12 || 12) + ":" + pad(m) + (h < 12 ? " AM" : " PM");
}

/* ---------- Colors for family members ---------- */
export const PALETTE = {
  pink: "rgba(244,143,177,0.34)", blue: "rgba(120,170,240,0.32)", green: "rgba(129,199,132,0.34)", red: "rgba(244,120,105,0.36)",
  purple: "rgba(180,150,230,0.34)", orange: "rgba(250,175,100,0.38)", teal: "rgba(110,200,200,0.34)", yellow: "rgba(250,215,110,0.42)", gray: "rgba(160,168,182,0.28)",
};
export const PALETTE_NAMES = Object.keys(PALETTE);

/* ---------- Soft tap sound (Web Audio, no files) ---------- */
let ctx = null;
export function tapSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ctx = ctx || new AC();
    if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(740, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.1);
  } catch (e) { /* sound is optional */ }
}

/* Accepts a picture address, or a Kroger product-page link (turned into that product's front photo).
   Returns "" for empty, null when it isn't a usable web address. Same rule as the grocery app. */
export function cleanImgUrl(raw) {
  let v = String(raw || "").trim();
  if (!v) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
  let u;
  try { u = new URL(v); } catch (e) { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!u.hostname.includes(".")) return null;
  const k = /(^|\.)kroger\.com$/i.test(u.hostname) && u.pathname.match(/^\/p\/.*\/(\d{8,14})\/?$/);
  if (k) return "https://www.kroger.com/product/images/large/front/" + k[1];
  return u.href;
}
