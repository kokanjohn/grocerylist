/* Meals and Groceries. They share the grocery app's data: items tagged with an area ("cold", "meal-tue", …),
   favorites per area (meta/presets), day nicknames (meta/mealnames) and pictures per item name (meta/images). */

import { esc, uid, same, key, tidy, cleanImgUrl, WEEKDAYS } from "./util.js";

const tint = (hex, a = 0.38) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

export const AREAS = [
  { id: "meat", label: "Meat", color: "#f28b82", grid: "1 / 2 / 2 / 6", presets: ["Chicken", "Ground beef", "Bacon", "Pork chops", "Pork loin", "Steak", "Hot dogs", "Hamburgers"] },
  { id: "deli", label: "Deli", color: "#fdc99b", grid: "1 / 1 / 3 / 2", presets: ["Sliced turkey", "Sliced ham", "Pepperoni", "Bread", "Buns", "Bagels", "Donuts", "Sushi", "Queso", "Sub rolls"] },
  { id: "cold", label: "Cold Stuff", color: "#a9d0f5", grid: "1 / 6 / 3 / 7", presets: ["Milk", "Eggs", "Butter", "Shredded cheese", "Cheese sticks", "Sliced cheese", "Yogurt", "Cream cheese", "Orange juice", "Cinnamon rolls"] },
  { id: "frozen", label: "Frozen", color: "#b9e7ee", grid: "2 / 2 / 3 / 3", presets: ["Ice cream", "Frozen pizza", "Frozen vegetables", "Frozen fruit", "Waffles", "Pancakes", "Chicken nuggets", "French fries", "Meatballs"] },
  { id: "aisle3", label: "3", title: "3: Drinks", sub: "Drinks", aisle: true, color: "#aab4f5", grid: "2 / 3 / 3 / 4", presets: ["Coke zero", "Fake soda", "Ginger ale", "Apple juice", "Juice boxes", "Drink packs"] },
  { id: "aisle2", label: "2", title: "2: Medicine & bathroom", sub: "Medicine & bathroom", aisle: true, color: "#fbe38e", grid: "2 / 4 / 3 / 5", presets: ["Body wash", "Hand soap", "Shampoo", "Conditioner", "Toothpaste", "Mouthwash", "Deodorant", "Vitamins", "Toilet paper", "Paper towels", "Tissues", "Pull-ups", "Bed pads", "Dishwasher detergent", "Laundry detergent", "Fabric softener", "Dryer sheets", "Clorox wipes"] },
  { id: "aisle1", label: "1", title: "1: Canned goods & baking", sub: "Canned goods & baking", aisle: true, color: "#96dccb", grid: "2 / 5 / 3 / 6", presets: ["Baked beans", "Corn", "Green beans", "Tuna", "Canned chicken", "Soup", "Pasta", "Sauce", "Rice", "Flour", "Sugar", "Oil", "Tortillas", "Ranch", "Salsa", "Chips", "Crackers", "Olives", "Pickles", "Cereal", "Velveeta"] },
  { id: "beer", label: "Beer / Wine", color: "#c98fb0", grid: "3 / 1 / 4 / 3", presets: ["Beer", "Wine", "Non-alcoholic beer"] },
  { id: "produce", label: "Produce", color: "#c9e68f", grid: "3 / 5 / 4 / 7", presets: ["Bananas", "Apples", "Oranges", "Avocados", "Grapes", "Strawberries", "Blueberries", "Tomatoes", "Onions", "Potatoes", "Carrots", "Lettuce", "Spinach", "Cucumbers", "Broccoli"] },
].map((a) => ({ ...a, tint: tint(a.color), title: a.title || a.label }));
const WALK = ["produce", "cold", "aisle1", "aisle2", "aisle3", "meat", "frozen", "deli", "beer"];

export const MEAL_DAYS = [
  { id: "meal-sun", day: "Sunday", label: "Soup & Salad Sunday", color: "#c8e6a0", presets: ["Chicken noodle soup", "Tomato soup", "Chili", "Broccoli cheddar soup", "Caesar salad", "Cobb salad", "Garden salad"] },
  { id: "meal-mon", day: "Monday", label: "Meatless Monday", color: "#9ddbc8", presets: ["Spaghetti", "Grilled cheese", "Veggie stir fry", "Bean burritos", "Quesadillas", "Mac and cheese", "Veggie pizza"] },
  { id: "meal-tue", day: "Tuesday", label: "Taco Tuesday", color: "#fbe08a", presets: ["Beef tacos", "Chicken tacos", "Fish tacos", "Taco salad", "Burrito bowls", "Nachos", "Quesadillas"] },
  { id: "meal-wed", day: "Wednesday", label: "Chicken Wednesday", color: "#f5a9b8", presets: ["Baked chicken", "Chicken parmesan", "Chicken alfredo", "Chicken stir fry", "Grilled chicken", "Chicken and rice", "Chicken nuggets"] },
  { id: "meal-thu", day: "Thursday", label: "YOYO Thursday", color: "#b4b9f5", presets: ["Leftovers", "Sandwiches", "Frozen pizza", "Frozen dinners", "Breakfast for dinner", "Snack plate", "Cereal"] },
  { id: "meal-fri", day: "Friday", label: "Restaurant Friday", color: "#e3b8f0", presets: ["Chinese", "Mexican", "Italian", "Pizza", "Burgers", "Sushi", "Barbecue"] },
  { id: "meal-sat", day: "Saturday", label: "Special Saturday", color: "#f7b7a3", presets: ["Pizza", "Burgers", "Hot dogs", "Wings", "Nachos", "Steak"] },
].map((d) => ({ ...d, meal: true, tint: tint(d.color, 0.42) }));

/* Suggested details for specific items (same as the grocery app) */
const VARIANTS = {
  "sliced cheese": ["American", "Cheddar", "Swiss", "Provolone", "Pepper jack", "Colby jack"], milk: ["Whole", "2%", "Skim", "Almond", "Oat"],
  eggs: ["Large", "Extra large", "18 count", "Egg whites"], "ground beef": ["1 lb", "2 lb"], yogurt: ["Sticks", "Cups"],
  "shredded cheese": ["Cheddar", "Mozzarella", "Mexican blend", "Colby jack", "Parmesan"], "frozen fruit": ["Mango", "Strawberries", "Blueberries"],
  buns: ["Hot dog", "Hamburger"], sauce: ["Pasta sauce", "Pizza sauce", "Alfredo"], oil: ["Vegetable oil", "Olive oil"], wine: ["Red", "White"],
  pasta: ["Elbow noodles", "Egg noodles", "Spaghetti", "Lasagna noodles", "Penne", "Rotini", "Shells"],
};

const allAreas = AREAS.concat(MEAL_DAYS);
const areaById = (id) => allAreas.find((a) => a.id === id);
export const dayTitle = (ctx, d) => (ctx.state.mealNames[d.id] || d.label).trim();
const areaTitle = (ctx, a) => (a.meal ? dayTitle(ctx, a) : a.title);
const orderKey = (it) => (typeof it.order === "number" ? it.order : it.ts || 0);
const byOrder = (a, b) => (a.checked - b.checked) || (orderKey(a) - orderKey(b));
const inArea = (ctx, id) => ctx.state.items.filter((i) => i.area === id).sort(byOrder);
function defaultsFor(ctx, a) {
  const p = ctx.state.presets[a.id];
  if (Array.isArray(p)) return p;
  const out = [];
  a.presets.concat(ctx.state.custom[a.id] || []).forEach((n) => { if (!out.some((o) => same(o, n))) out.push(n); });
  return out;
}
const imgOf = (ctx, n) => ctx.state.images[key(n)] || "";

function addItem(ctx, areaId, name) {
  name = tidy(name);
  if (!name) return;
  const hit = ctx.state.items.find((i) => i.area === areaId && same(i.name, name));
  if (hit) { if (hit.checked) ctx.store.patchItem(hit.id, { checked: false }); return; }
  ctx.store.putItem({ id: uid(), area: areaId, name, checked: false, ts: Date.now() });
}
function clearChecked(ctx, meals) {
  const list = ctx.state.items.filter((i) => i.checked && (typeof i.area === "string" && i.area.startsWith("meal-")) === meals);
  if (!list.length) return;
  ctx.store.delItems(list.map((i) => i.id));
  ctx.toast(`Cleared ${list.length} checked`, () => list.forEach((x) => ctx.store.putItem(x)));
}

const GRIP = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
function row(ctx, it, { grip = true, remove = false } = {}) {
  const pic = imgOf(ctx, it.name);
  return `<div class="item ${it.checked ? "done" : ""}" data-row="${it.id}">
    ${grip ? `<button class="grip" data-grip aria-label="Drag to reorder ${esc(it.name)}">${GRIP}</button>` : ""}
    <button class="check" data-act="toggle" data-id="${it.id}" aria-pressed="${!!it.checked}" aria-label="${it.checked ? "Uncheck" : "Check off"} ${esc(it.name)}"><span>${it.checked ? "✓" : ""}</span></button>
    <button class="item-name" data-act="edit" data-id="${it.id}" aria-label="Edit ${esc(it.name)}">${esc(it.name)}${it.note ? `<span class="note"> · ${esc(it.note)}</span>` : ""}</button>
    ${pic ? `<button class="thumb" data-act="pic" data-id="${it.id}" aria-label="See picture of ${esc(it.name)}"><img src="${esc(pic)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>` : ""}
    ${remove ? `<button class="x" data-act="remove" data-id="${it.id}" aria-label="Remove ${esc(it.name)}">✕</button>` : ""}
  </div>`;
}

/* Actions every list row uses (on the screen and inside dialogs) */
function rowActs(ctx) {
  return {
    toggle: (d) => { const it = ctx.state.items.find((i) => i.id === d.id); if (it) ctx.store.patchItem(it.id, { checked: !it.checked }); },
    edit: (d) => { const it = ctx.state.items.find((i) => i.id === d.id); if (it) itemEditor(ctx, it); },
    pic: (d) => { const it = ctx.state.items.find((i) => i.id === d.id); if (it) picViewer(ctx, it); },
    remove: (d) => { const it = ctx.state.items.find((i) => i.id === d.id); if (!it) return; ctx.store.delItems([it.id]); ctx.toast(`Removed ${it.name}`, () => ctx.store.putItem(it)); },
  };
}
const sortArea = (ctx, ids) => ctx.store.patchItems(ids.map((id, i) => ({ id, patch: { order: i } })));

/* ---------- Dialog: one store section or meal day ---------- */
function areaPanel(ctx, areaId) {
  const a = areaById(areaId), ui = { editFav: false, renaming: false };
  const typed = () => (document.getElementById("add-text") || {}).value || "";
  const clearTyped = () => { const i = document.getElementById("add-text"); if (i) { i.value = ""; i.focus(); } };
  ctx.openDialog({
    title: areaTitle(ctx, a), live: true, wide: true,
    render: () => {
      const mine = inArea(ctx, a.id), favs = defaultsFor(ctx, a);
      const has = (n) => mine.some((i) => same(i.name, n) && !i.checked);
      return `
      <div class="dlg-head"><span class="dot" style="background:${a.tint}"></span>
        ${ui.renaming ? `<input id="day-name" class="field" value="${esc(dayTitle(ctx, a))}" aria-label="Day name" data-enter="saveName"><button class="btn primary" data-act="saveName">Save name</button><button class="btn" data-act="cancelName">Cancel</button>`
          : `<h2 class="serif">${esc(areaTitle(ctx, a))}${a.meal && !areaTitle(ctx, a).toLowerCase().includes(a.day.toLowerCase()) ? ` <span class="muted">(${a.day})</span>` : ""}</h2>${a.meal ? '<button class="btn small" data-act="rename">Rename</button>' : ""}`}
        <button class="btn primary push" data-act="close">Done</button></div>
      <div class="add-row"><input id="add-text" class="field" placeholder="${a.meal ? "Add a meal" : "Add something"}" autocomplete="off" data-enter="addTyped" autofocus>
        <button class="btn" data-act="addTyped">Add</button><button class="btn" data-act="favTyped" title="Save what you typed as a favorite">☆ Save as favorite</button></div>
      <h3 class="sub-head">${a.meal ? "Planned" : "On the list"} <span class="muted">· drag ≡ to reorder, tap a name to edit</span></h3>
      <div class="items" data-sort="${a.id}" data-keep-scroll="panel">${mine.length ? mine.map((i) => row(ctx, i, { remove: true })).join("") : '<p class="muted small">Nothing here yet. Tap a favorite or type one above.</p>'}</div>
      <div class="sub-head row-between"><h3>${ui.editFav ? "Tap a favorite to remove it" : "Favorites · tap to add"}</h3><button class="btn small" data-act="editFav" aria-pressed="${ui.editFav}">${ui.editFav ? "Done editing" : "Edit favorites"}</button></div>
      <div class="chips">${favs.map((n) => ui.editFav
        ? `<button class="chip removable" data-act="unfav" data-name="${esc(n)}" aria-label="Remove ${esc(n)} from favorites">${esc(n)} ✕</button>`
        : `<button class="chip" data-act="addFav" data-name="${esc(n)}" aria-pressed="${has(n)}" style="${has(n) ? `background:${a.tint}` : ""}">${has(n) ? "✓ " : ""}${esc(n)}</button>`).join("")}</div>`;
    },
    acts: {
      ...rowActs(ctx),
      close: () => ctx.closeDialog(),
      addTyped: () => { addItem(ctx, a.id, typed()); clearTyped(); },
      favTyped: () => {
        const n = tidy(typed()); if (!n) return;
        const favs = defaultsFor(ctx, a);
        if (!favs.some((f) => same(f, n))) ctx.store.setPresets(a.id, [...favs, n]);
        addItem(ctx, a.id, n); clearTyped();
        ctx.toast(`Saved ${n} as a favorite`);
      },
      addFav: (d) => addItem(ctx, a.id, d.name),
      editFav: () => { ui.editFav = !ui.editFav; ctx.refreshDialog(); },
      unfav: (d) => { const prev = defaultsFor(ctx, a).slice(); ctx.store.setPresets(a.id, prev.filter((n) => !same(n, d.name))); ctx.toast(`Removed ${d.name} from favorites`, () => ctx.store.setPresets(a.id, prev)); },
      rename: () => { ui.renaming = true; ctx.refreshDialog(); setTimeout(() => { const i = document.getElementById("day-name"); if (i) i.focus(); }, 30); },
      cancelName: () => { ui.renaming = false; ctx.refreshDialog(); },
      saveName: () => { const v = document.getElementById("day-name").value.trim(); ctx.store.setMealName(a.id, v && v !== a.label ? v : ""); ui.renaming = false; ctx.refreshDialog(); },
    },
    onSort: (_list, ids) => sortArea(ctx, ids),
  });
}

/* ---------- Dialog: edit one item ---------- */
function itemEditor(ctx, it) {
  const parent = ctx.state.dialog, back = () => (parent ? ctx.openDialog(parent) : ctx.closeDialog());
  const meal = it.area.startsWith("meal-");
  const f = { area: it.area, confirm: false };
  const targets = meal ? MEAL_DAYS : AREAS;
  ctx.openDialog({
    title: meal ? "Edit meal" : "Edit item", dismiss: false, wide: true,
    render: () => {
      const nameNow = (document.getElementById("it-name") || {}).value ?? it.name;
      const a = areaById(f.area), favs = defaultsFor(ctx, a), isFav = favs.some((n) => same(n, nameNow));
      const picNow = (document.getElementById("it-pic") || {}).value ?? imgOf(ctx, it.name);
      const shown = cleanImgUrl(picNow);
      const variants = VARIANTS[key(nameNow)] || [];
      return `
      <div class="dlg-head"><h2 class="serif">${meal ? "Edit meal" : "Edit item"}</h2><button class="btn push" data-act="close">Cancel</button><button class="btn primary" data-act="save">Save</button></div>
      <label class="stack">Name<input id="it-name" class="field big" value="${esc(it.name)}" autocomplete="off" data-change="nameChanged" data-enter="save"></label>
      <label class="stack">Note <span class="muted">(optional, like “2%” or “large”)</span><input id="it-note" class="field" value="${esc(it.note || "")}" autocomplete="off" data-enter="save"></label>
      ${variants.length ? `<div class="chips">${variants.map((v) => `<button class="chip" data-act="variant" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div>` : ""}
      <h3 class="sub-head">${meal ? "Day" : "Store section"}</h3>
      <div class="chips">${targets.map((t) => `<button class="chip" data-act="moveTo" data-id="${t.id}" aria-pressed="${t.id === f.area}" style="${t.id === f.area ? `background:${t.tint}` : ""}">${t.id === f.area ? "✓ " : ""}${esc(meal ? t.day : t.title)}</button>`).join("")}</div>
      <button class="btn fav-toggle" data-act="fav" aria-pressed="${isFav}">${isFav ? "★ In favorites (tap to remove)" : "☆ Add to favorites"}</button>
      <h3 class="sub-head">Picture</h3>
      <div class="pic-row">
        <div class="pic-preview">${shown ? `<img src="${esc(shown)}" alt="Picture can’t load" referrerpolicy="no-referrer">` : '<span class="muted small">No picture</span>'}</div>
        <div class="stack grow"><input id="it-pic" class="field" placeholder="Paste a picture or Kroger product link" value="${esc(picNow)}" autocomplete="off" inputmode="url" data-change="picChanged">
          <span class="muted small">Copy a picture’s link (or a Kroger product page) on your phone and paste it here. It shows for this item everywhere.</span>
          ${picNow ? '<button class="btn small" data-act="clearPic">Remove picture</button>' : ""}</div>
      </div>
      <div class="dlg-foot"><button class="btn danger" data-act="del">${f.confirm ? "Tap again to delete" : "Delete"}</button><span></span></div>`;
    },
    acts: {
      close: () => back(),
      nameChanged: () => ctx.refreshDialog(),
      picChanged: () => ctx.refreshDialog(),
      variant: (d) => { const n = document.getElementById("it-note"); n.value = n.value === d.v ? "" : d.v; },
      moveTo: (d) => { f.area = d.id; ctx.refreshDialog(); },
      clearPic: () => { document.getElementById("it-pic").value = ""; ctx.refreshDialog(); },
      fav: () => {
        const n = tidy(document.getElementById("it-name").value); if (!n) return;
        const a = areaById(f.area), favs = defaultsFor(ctx, a);
        ctx.store.setPresets(a.id, favs.some((x) => same(x, n)) ? favs.filter((x) => !same(x, n)) : [...favs, n]);
        setTimeout(() => ctx.refreshDialog(), 60);
      },
      del: () => {
        if (!f.confirm) { f.confirm = true; ctx.refreshDialog(); return; }
        ctx.store.delItems([it.id]); back(); ctx.toast(`Deleted ${it.name}`, () => ctx.store.putItem(it));
      },
      save: () => {
        const name = tidy(document.getElementById("it-name").value);
        if (!name) { document.getElementById("it-name").focus(); return; }
        const note = document.getElementById("it-note").value.trim();
        const pic = cleanImgUrl(document.getElementById("it-pic").value);
        if (pic === null) { ctx.toast("That picture link doesn’t look right"); return; }
        const patch = { name, note, area: f.area };
        if (f.area !== it.area) { delete patch.order; patch.ts = Date.now(); }
        ctx.store.patchItem(it.id, patch);
        if (pic !== imgOf(ctx, name)) ctx.store.setImage(key(name), pic);
        back();
      },
    },
  });
}

function picViewer(ctx, it) {
  const parent = ctx.state.dialog, back = () => (parent ? ctx.openDialog(parent) : ctx.closeDialog());
  ctx.openDialog({
    title: "Picture of " + it.name,
    render: () => `<div class="pic-big"><img src="${esc(imgOf(ctx, it.name))}" alt="Picture of ${esc(it.name)}" referrerpolicy="no-referrer"></div>
      <div class="dlg-foot"><h2 class="serif">${esc(it.name)}</h2><button class="btn primary" data-act="close">Close</button></div>`,
    acts: { close: () => back() },
  });
}

/* ---------- Groceries screen ---------- */
export const groceries = {
  tools(ctx) {
    const list = ctx.state.items.filter((i) => !String(i.area).startsWith("meal-"));
    const left = list.filter((i) => !i.checked).length, done = list.length - left;
    return `<span class="tool-label">Groceries · ${left ? left + " to get" : "all done"}</span>
      <button class="btn push" data-act="clear" ${done ? "" : "disabled"}>Clear checked${done ? ` (${done})` : ""}</button>`;
  },
  render(ctx) {
    const tiles = AREAS.map((a) => {
      const n = inArea(ctx, a.id).filter((i) => !i.checked).length;
      return `<button class="tile ${a.aisle ? "aisle" : ""}" style="grid-area:${a.grid};background:${a.tint}" data-act="area" data-id="${a.id}" aria-label="${esc(a.title)}${n ? `, ${n} to get` : ""}">
        <span class="tile-label serif">${esc(a.label)}</span>${a.sub ? `<span class="tile-sub">${esc(a.sub)}</span>` : ""}${n ? `<span class="badge">${n}</span>` : ""}</button>`;
    }).join("");
    const groups = WALK.map(areaById).filter((a) => inArea(ctx, a.id).length).map((a) => {
      const mine = inArea(ctx, a.id), left = mine.filter((i) => !i.checked).length;
      return `<section class="group"><button class="group-head" style="background:${a.tint}" data-act="area" data-id="${a.id}"><span>${esc(a.title)}</span><span class="count">${left ? left + " left" : "Done"}</span><span aria-hidden="true">+</span></button>
        <div class="items" data-sort="${a.id}">${mine.map((i) => row(ctx, i)).join("")}</div></section>`;
    }).join("");
    return `<div class="groc">
      <section class="store-map" aria-label="Store map">${tiles}</section>
      <section class="master" aria-label="Everything on the list" data-keep-scroll="master"><h2 class="serif">Everything on the list</h2>
        ${groups || '<p class="muted">Nothing on the list. Tap a section of the store to add something.</p>'}</section>
    </div>`;
  },
  acts: {
    area: (ctx, d) => areaPanel(ctx, d.id),
    clear: (ctx) => clearChecked(ctx, false),
    toggle: (ctx, d) => rowActs(ctx).toggle(d), edit: (ctx, d) => rowActs(ctx).edit(d), pic: (ctx, d) => rowActs(ctx).pic(d),
  },
  onSort: (ctx, _list, ids) => sortArea(ctx, ids),
};

/* ---------- Meals screen ---------- */
export const meals = {
  tools(ctx) {
    const done = ctx.state.items.filter((i) => i.checked && String(i.area).startsWith("meal-")).length;
    return `<span class="tool-label">This week’s meals</span><button class="btn push" data-act="clear" ${done ? "" : "disabled"}>Clear checked${done ? ` (${done})` : ""}</button>`;
  },
  render(ctx) {
    const todayId = "meal-" + ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()];
    return `<div class="week">${MEAL_DAYS.map((d) => {
      const mine = inArea(ctx, d.id), isToday = d.id === todayId;
      return `<section class="meal-day ${isToday ? "is-today" : ""}">
        <button class="meal-head" style="background:${d.tint}" data-act="area" data-id="${d.id}" aria-label="Add a meal to ${esc(dayTitle(ctx, d))}">
          <span class="meal-wd">${d.day}${isToday ? " · Today" : ""}</span><span class="meal-name serif">${esc(dayTitle(ctx, d))}</span></button>
        <div class="items" data-sort="${d.id}">${mine.map((i) => row(ctx, i, { grip: ctx.isLarge() ? false : true })).join("")}</div>
        <button class="add-meal" data-act="area" data-id="${d.id}">+ Add meal</button>
      </section>`;
    }).join("")}</div>`;
  },
  acts: {
    area: (ctx, d) => areaPanel(ctx, d.id),
    clear: (ctx) => clearChecked(ctx, true),
    toggle: (ctx, d) => rowActs(ctx).toggle(d), edit: (ctx, d) => rowActs(ctx).edit(d), pic: (ctx, d) => rowActs(ctx).pic(d),
  },
  onSort: (ctx, _list, ids) => sortArea(ctx, ids),
};
export { WEEKDAYS };
