/* Data layer. Two backends with the same methods:
   - Firebase: Google sign-in, Firestore with offline support.
   - Demo (?demo in the address): sample data saved in this browser only, no sign-in.
   The grocery and meal lists live where the original grocery app keeps them, so both apps stay in sync. */

import { today, addDays, uid } from "./util.js";

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBiwYT_sUpblM_xFkSNrkCxdWpDQ_UOw6o",
  authDomain: "groceries-232c1.firebaseapp.com",
  projectId: "groceries-232c1",
  storageBucket: "groceries-232c1.firebasestorage.app",
  messagingSenderId: "949900393616",
  appId: "1:949900393616:web:956db8be351c63343c2c15",
};
const LIST_ID = "e03271e707a1b0015ce7da90"; // the grocery app's list
const SDK = "https://www.gstatic.com/firebasejs/10.14.1/";

export const DEFAULT_SETTINGS = {
  familyName: "Moore Family",
  people: [
    { name: "Melissa", color: "pink" },
    { name: "John", color: "blue" },
    { name: "Ollie", color: "green" },
    { name: "Nate", color: "red" },
  ],
  place: null, unit: "F", clock: "12",
  dayFrom: 7 * 60, dayTo: 21 * 60, weekStart: 0, defView: "days", defWho: "Family", nowLine: true,
  choreReset: 4 * 60, choreWeek: 0,
};

/* cb: { auth(user | null | "denied"), settings(obj), events(list), chores(list), items(list), presets(obj), custom(obj), mealNames(obj), images(obj), status(text) } */
export async function openStore(cb, { demo = false } = {}) {
  return demo ? demoStore(cb) : firebaseStore(cb);
}

async function firebaseStore(cb) {
  const { initializeApp } = await import(SDK + "firebase-app.js");
  const au = await import(SDK + "firebase-auth.js");
  const fs = await import(SDK + "firebase-firestore.js");
  const app = initializeApp(FIREBASE_CONFIG);
  const auth = au.getAuth(app);
  let db;
  try {
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch (e) {
    db = fs.getFirestore(app);
  }
  const hubRef = fs.doc(db, "hub", "home");
  const eventsCol = fs.collection(db, "hub", "home", "events");
  const choresCol = fs.collection(db, "hub", "home", "chores");
  const itemsCol = fs.collection(db, "lists", LIST_ID, "items");
  const meta = (n) => fs.doc(db, "lists", LIST_ID, "meta", n);
  const warn = (e) => { console.warn("Sync problem:", e); cb.status("error"); };
  let subs = [];
  const stop = () => { subs.forEach((u) => u()); subs = []; };

  function listen() {
    const report = (snap) => {
      if (snap.metadata.hasPendingWrites) cb.status(navigator.onLine ? "saving" : "offline");
      else if (snap.metadata.fromCache) cb.status(navigator.onLine ? "connecting" : "offline");
      else cb.status("synced");
    };
    subs.push(fs.onSnapshot(hubRef, (s) => cb.settings({ ...DEFAULT_SETTINGS, ...(s.data() || {}) }), warn));
    subs.push(fs.onSnapshot(eventsCol, { includeMetadataChanges: true }, (s) => { cb.events(s.docs.map((d) => ({ id: d.id, ...d.data() }))); report(s); }, warn));
    subs.push(fs.onSnapshot(choresCol, (s) => cb.chores(s.docs.map((d) => ({ id: d.id, ...d.data() }))), warn));
    subs.push(fs.onSnapshot(itemsCol, { includeMetadataChanges: true }, (s) => { cb.items(s.docs.map((d) => ({ id: d.id, ...d.data() }))); report(s); }, warn));
    subs.push(fs.onSnapshot(meta("presets"), (s) => cb.presets(s.data() || {}), warn));
    subs.push(fs.onSnapshot(meta("custom"), (s) => cb.custom(s.data() || {}), warn));
    subs.push(fs.onSnapshot(meta("mealnames"), (s) => cb.mealNames(s.data() || {}), warn));
    subs.push(fs.onSnapshot(meta("images"), (s) => cb.images(s.data() || {}), warn));
  }

  au.onAuthStateChanged(auth, async (user) => {
    stop();
    if (!user) return cb.auth(null);
    try {
      const snap = await fs.getDoc(hubRef); // only family members may read this
      if (!snap.exists()) await fs.setDoc(hubRef, DEFAULT_SETTINGS);
      cb.auth(user);
      listen();
    } catch (e) {
      console.warn(e);
      cb.auth(e && e.code === "permission-denied" ? "denied" : "error");
    }
  });
  au.getRedirectResult(auth).catch((e) => console.warn("Sign-in redirect problem:", e));

  const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore rejects undefined values
  return {
    demo: false,
    async signIn() {
      const provider = new au.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      try {
        await au.signInWithPopup(auth, provider);
      } catch (e) {
        if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) return au.signInWithRedirect(auth, provider);
        if (e && e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") throw e;
      }
    },
    signOut: () => au.signOut(auth),
    userEmail: () => (auth.currentUser && auth.currentUser.email) || "",
    saveSettings: (patch) => fs.setDoc(hubRef, clean(patch), { merge: true }).catch(warn),
    putEvent: (ev) => { const { id, ...rest } = ev; fs.setDoc(fs.doc(eventsCol, id), clean(rest)).catch(warn); },
    delEvent: (id) => fs.deleteDoc(fs.doc(eventsCol, id)).catch(warn),
    putChore: (c) => { const { id, ...rest } = c; fs.setDoc(fs.doc(choresCol, id), clean(rest)).catch(warn); },
    delChore: (id) => fs.deleteDoc(fs.doc(choresCol, id)).catch(warn),
    putItem: (x) => { const { id, ...rest } = x; fs.setDoc(fs.doc(itemsCol, id), clean(rest)).catch(warn); },
    patchItem: (id, p) => fs.updateDoc(fs.doc(itemsCol, id), clean(p)).catch(warn),
    patchItems: (list) => { const b = fs.writeBatch(db); list.forEach((u) => b.update(fs.doc(itemsCol, u.id), clean(u.patch))); b.commit().catch(warn); },
    delItems: (ids) => { const b = fs.writeBatch(db); ids.forEach((id) => b.delete(fs.doc(itemsCol, id))); b.commit().catch(warn); },
    setPresets: (area, arr) => fs.setDoc(meta("presets"), { [area]: arr }, { merge: true }).catch(warn),
    setMealName: (day, name) => fs.setDoc(meta("mealnames"), { [day]: name || fs.deleteField() }, { merge: true }).catch(warn),
    setImage: (k, url) => fs.setDoc(meta("images"), { [k]: url || fs.deleteField() }, { merge: true }).catch(warn),
  };
}

/* ---------- Demo: sample data kept in this browser ---------- */
function demoStore(cb) {
  const K = "family-hub-demo-v1";
  const t = today(), d = (n) => addDays(t, n);
  const ev = (title, who, date, time, end, repeat = "none", until = "") => ({ id: uid(), title, who, date, time, end, repeat, until, skip: [] });
  const ch = (who, name, freq, day = "") => ({ id: uid(), who, name, freq, day, doneFor: "", ts: Date.now() + Math.random() });
  const it = (area, name, checked = false, note = "") => ({ id: uid(), area, name, checked, note, ts: Date.now() + Math.random() });
  const sample = () => ({
    settings: { ...DEFAULT_SETTINGS },
    events: [
      ev("Pick up dessert", "Melissa", t, "15:00", "15:30"), ev("Family movie night", "Family", t, "19:00", "21:00"),
      ev("Brunch at Grandma’s", "Family", d(1), "11:00", "13:30"), ev("Swim lesson", "Nate", d(2), "09:00", "09:45", "weekly"),
      ev("Oil change", "John", d(2), "09:30", "10:30"), ev("Soccer", "Ollie", d(3), "10:00", "11:30", "weekly"),
      { ...ev("Dentist", "John", d(4), "08:30", "09:30"), where: "123 Main St, Columbus, OH" }, ev("Book club", "Melissa", d(4), "19:00", "20:30", "monthly"), ev("Grandpa’s birthday", "Family", d(5), "", ""), { ...ev("Haircut", "Nate", d(3), "", ""), tbd: true },
    ],
    chores: [ch("Melissa", "Pack lunches", "daily"), ch("Melissa", "Plan meals", "weekly", 6), ch("John", "Run dishwasher", "daily"), ch("John", "Trash & recycling out", "weekly", 3),
      { ...ch("Ollie", "Make bed", "daily"), part: "morning" }, ch("Ollie", "Feed the cat", "daily"), ch("Ollie", "Clean room", "weekly", 6), { ...ch("Nate", "Make bed", "daily"), part: "morning" }, { ...ch("Nate", "Brush teeth", "daily"), part: "morning" }, { ...ch("Nate", "Get dressed", "daily"), part: "morning" }, { ...ch("Nate", "Pajamas on", "daily"), part: "evening" }, ch("Nate", "Pick up toys", "weekly", 5), { ...ch("Nate", "Take a shower", "days"), days: [0, 2, 4, 6] }, { ...ch("Nate", "Practice reading", "days"), days: [1, 3, 5] }],
    items: [it("aisle2", "Laundry detergent"), it("aisle2", "Fabric softener"), it("cold", "Milk", false, "2%"), it("cold", "Eggs", true), it("produce", "Bananas"), it("meat", "Chicken"),
      it("meal-tue", "Tacos"), it("meal-tue", "Mexican rice"), it("meal-wed", "Stromboli"), it("meal-sun", "Tomato soup", true)],
    presets: {}, custom: {}, mealNames: { "meal-wed": "Whatever Wednesday" }, images: {},
  });
  let s;
  try { s = JSON.parse(localStorage.getItem(K)) || sample(); } catch (e) { s = sample(); }
  const emit = () => {
    try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) { /* private mode */ }
    cb.settings({ ...DEFAULT_SETTINGS, ...s.settings }); cb.events(s.events.map((x) => ({ ...x }))); cb.chores((s.chores || []).map((x) => ({ ...x }))); cb.items(s.items.map((x) => ({ ...x })));
    cb.presets({ ...s.presets }); cb.custom({ ...s.custom }); cb.mealNames({ ...s.mealNames }); cb.images({ ...s.images }); cb.status("demo");
  };
  setTimeout(() => { cb.auth({ email: "demo", displayName: "Demo" }); emit(); }, 0);
  const upsert = (list, x) => { const i = list.findIndex((y) => y.id === x.id); if (i >= 0) list[i] = { ...x }; else list.push({ ...x }); };
  return {
    demo: true,
    signIn() {}, signOut() { localStorage.removeItem(K); location.reload(); }, userEmail: () => "demo mode",
    saveSettings(p) { s.settings = { ...s.settings, ...p }; emit(); },
    putChore(x) { s.chores = s.chores || []; upsert(s.chores, x); emit(); }, delChore(id) { s.chores = (s.chores || []).filter((x) => x.id !== id); emit(); },
    putEvent(x) { upsert(s.events, x); emit(); }, delEvent(id) { s.events = s.events.filter((x) => x.id !== id); emit(); },
    putItem(x) { upsert(s.items, x); emit(); },
    patchItem(id, p) { const x = s.items.find((y) => y.id === id); if (x) Object.assign(x, p); emit(); },
    patchItems(list) { list.forEach((u) => { const x = s.items.find((y) => y.id === u.id); if (x) Object.assign(x, u.patch); }); emit(); },
    delItems(ids) { const set = new Set(ids); s.items = s.items.filter((x) => !set.has(x.id)); emit(); },
    setPresets(a, arr) { s.presets[a] = arr.slice(); emit(); },
    setMealName(day, name) { if (name) s.mealNames[day] = name; else delete s.mealNames[day]; emit(); },
    setImage(k, url) { if (url) s.images[k] = url; else delete s.images[k]; emit(); },
  };
}
