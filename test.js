/* Feed the Week v2 smoke tests. Vanilla Node, no build step. */
const fs = require("fs");
const vm = require("vm");
const path = "/home/claude/ftw/dist/";
const html = fs.readFileSync(path + "index.html", "utf8");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  -> " + extra : "")); }
}

// ---- 1. every script block must parse -------------------------------------
console.log("\n1. Syntax");
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
ok("found 3 script blocks", blocks.length === 3, "got " + blocks.length);
blocks.forEach((b, i) => {
  try { new vm.Script(b); ok("block " + (i + 1) + " parses", true); }
  catch (e) { ok("block " + (i + 1) + " parses", false, e.message); }
});
["sw.js"].forEach(f => {
  try { new vm.Script(fs.readFileSync(path + f, "utf8")); ok(f + " parses", true); }
  catch (e) { ok(f + " parses", false, e.message); }
});

// ---- 2. data + feed --------------------------------------------------------
console.log("\n2. Data and price feed");
const ctx = { window: {}, self: {} };
vm.createContext(ctx);
vm.runInContext(blocks[0], ctx);            // window.__DATA__
vm.runInContext(blocks[1], ctx);            // CostEngine
const DATA = ctx.window.__DATA__;
const CE = ctx.self.CostEngine || ctx.window.CostEngine;
const feed = JSON.parse(fs.readFileSync(path + "prices.json", "utf8"));
const manifest = JSON.parse(fs.readFileSync(path + "manifest.webmanifest", "utf8"));

ok("recipes present", DATA.recipes.length === 201, DATA.recipes.length);
ok("cost engine exported", !!CE && typeof CE.computeBasket === "function");
ok("feed schema 1", feed.schema === 1);
ok("feed prices cover every ingredient",
   DATA.ingredients_master.every(m => feed.base_prices[m.item] != null));
ok("five stores priced", Object.keys(feed.stores).length === 5, Object.keys(feed.stores).join(","));
ok("no Aldi or Lidl anywhere in the feed",
   !/Aldi|Lidl/i.test(JSON.stringify(feed)));
ok("manifest is standalone", manifest.display === "standalone");
ok("manifest icons exist",
   manifest.icons.every(i => fs.existsSync(path + i.src)));

// every store has a full aisle order covering all 12 zones
const zoneIds = DATA.zones.map(z => z.id);
ok("aisle order complete for every store",
   Object.values(feed.aisle_order).every(a =>
     a.length === zoneIds.length && zoneIds.every(z => a.includes(z))));

// ---- 3. recipe integrity ---------------------------------------------------
console.log("\n3. Recipes");
const master = new Set(DATA.ingredients_master.map(m => m.item));
const orphan = [];
DATA.recipes.forEach(r => r.ingredients.forEach(i => {
  if (!master.has(i.item)) orphan.push(r.id + ":" + i.item);
}));
ok("no orphan ingredients", orphan.length === 0, orphan.slice(0, 5).join(", "));
const dinners = DATA.recipes.filter(r => r.category === "dinner");
ok("51 dinners", dinners.length === 51, dinners.length);
ok("every dinner has 5+ method steps",
   dinners.every(r => r.method.length >= 5),
   dinners.filter(r => r.method.length < 5).map(r => r.name).join(", "));
ok("no dinner method step is a stub",
   dinners.every(r => r.method.every(s => s.length > 25)));
ok("no em-dashes in recipe methods",
   !DATA.recipes.some(r => r.method.some(s => s.includes("\u2014"))));
ok("every recipe has an id, name and serves",
   DATA.recipes.every(r => r.id && r.name && r.serves > 0));
ok("recipe ids are unique",
   new Set(DATA.recipes.map(r => r.id)).size === DATA.recipes.length);

// ---- 4. store price model --------------------------------------------------
console.log("\n4. Store pricing");
const MASTER = {};
DATA.ingredients_master.forEach(m => { MASTER[m.item] = m; });

function resolved(store) {
  const sm = feed.stores[store], out = {};
  DATA.ingredients_master.forEach(m => {
    const base = feed.base_prices[m.item];
    const mult = (sm.zones && sm.zones[m.zone] != null) ? sm.zones[m.zone] : sm.base;
    out[m.item] = Math.max(1, Math.round(base * mult));
  });
  return out;
}
const plan = DATA.sample_plans[0].days;
const totals = {};
Object.keys(feed.stores).forEach(s => {
  totals[s] = CE.computeBasket(DATA, plan, {
    priceOverrides: {}, prices: resolved(s), pantryDivisor: 6
  }).total_p;
});
Object.entries(totals).forEach(([s, t]) =>
  console.log("        " + s.padEnd(13) + "£" + (t / 100).toFixed(2)));

ok("Tesco matches the built-in baseline",
   Math.abs(totals["Tesco"] - CE.computeBasket(DATA, plan,
     { priceOverrides: {}, pantryDivisor: 6 }).total_p) <= 5);
ok("Asda is cheaper than Tesco", totals["Asda"] < totals["Tesco"]);
ok("Waitrose is dearer than Tesco", totals["Waitrose"] > totals["Tesco"]);
ok("every store total is a plausible weekly shop",
   Object.values(totals).every(t => t > 5000 && t < 20000));
ok("store spread is under 30%",
   (Math.max(...Object.values(totals)) / Math.min(...Object.values(totals))) < 1.30);

// user override beats the modelled price
const item = DATA.ingredients_master.find(m => !m.pantry).item;
const withOv = CE.computeBasket(DATA, plan, {
  priceOverrides: { [item]: 1 }, prices: resolved("Tesco"), pantryDivisor: 6 });
const noOv = CE.computeBasket(DATA, plan, {
  priceOverrides: {}, prices: resolved("Tesco"), pantryDivisor: 6 });
ok("a user price correction overrides the model", withOv.total_p < noOv.total_p);

// engine falls back safely if the feed is missing entirely
const noFeed = CE.computeBasket(DATA, plan, { priceOverrides: {}, pantryDivisor: 6 });
ok("engine works with no price map at all", noFeed.total_p > 0);

// ---- 5. app wiring ---------------------------------------------------------
console.log("\n5. App wiring");
const app = blocks[2];
[["per-store overrides", "storeOverrides"],
 ["price feed check", "checkPriceFeed"],
 ["install guide", "openInstall"],
 ["backup", "backupNow"],
 ["restore", "restoreFrom"],
 ["storage health check", "storageOK"],
 ["quota fallback", "storageReason"],
 ["schema migration", "function migrate"],
 ["pagehide save", "pagehide"],
 ["service worker registration", "serviceWorker"],
 ["persistent storage request", "navigator.storage.persist"],
 ["aisle order per store", "ensureZoneOrder"]
].forEach(([label, needle]) => ok(label + " present", app.includes(needle)));

ok("legacy save key is still read", app.includes("ffp-v1"));
ok("new save key in use", app.includes('KEY = "ftw-v2"'));
ok("default store is Tesco", app.includes('defaultStore: "Tesco"'));
ok("manifest linked from head", html.includes('rel="manifest"'));
ok("no em-dashes in app copy", !app.includes("\u2014"));

console.log("\n" + (fail ? "FAILED " + fail : "ALL PASSED") + "  (" + pass + " checks)\n");
process.exit(fail ? 1 : 0);
