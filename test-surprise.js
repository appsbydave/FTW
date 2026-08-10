/* Exercises the real Surprise me generator many times and checks the weeks
   it produces are actually good, not just syntactically valid. */
const fs = require("fs");
const { JSDOM } = require("jsdom");

let pass = 0, fail = 0;
const ok = (n, c, x) => c ? (pass++, console.log("  PASS  " + n))
                          : (fail++, console.log("  FAIL  " + n + (x ? "  -> " + x : "")));

const html = fs.readFileSync("/home/claude/ftw/dist/index.html", "utf8");
const feed = fs.readFileSync("/home/claude/ftw/dist/prices.json", "utf8");

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://example.github.io/feed-the-week/",
  pretendToBeVisual: true,
  beforeParse(w) {
    w.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(feed)) });
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
    w.scrollTo = () => {};
  }
});
const w = dom.window, doc = w.document;
const click = el => el && el.dispatchEvent(new w.Event("click", { bubbles: true }));
const btn = (act, extra) => [...doc.querySelectorAll(`[data-action="${act}"]`)]
  .find(b => !extra || b.dataset.mood === extra);

const DATA = w.__DATA__;
const R = {}; DATA.recipes.forEach(r => { R[r.id] = r; });
const state = () => JSON.parse(w.localStorage.getItem("ftw-v2"));

function planOf() {
  return state().plan;
}
function slotsOf(plan) {
  const out = [];
  plan.forEach(d => {
    ["breakfast", "lunch", "dinner"].forEach(s => out.push(d[s]));
    (d.snack || []).forEach(s => out.push(s));
  });
  return out;
}
const carb = id => {
  const items = R[id].ingredients.map(i => i.item);
  const rules = [["pasta", ["pasta", "spaghetti", "macaroni"]], ["rice", ["long-grain rice"]],
    ["noodles", ["egg noodles"]], ["couscous", ["couscous"]],
    ["potato", ["potatoes", "oven chips"]],
    ["bread", ["tortilla wraps", "white sliced loaf", "bread rolls", "part-bake baguette", "plain flour"]]];
  for (const [n, list] of rules) if (list.some(x => items.includes(x))) return n;
  return "other";
};

setTimeout(() => {
  console.log("\n1. The button exists");
  ok("Surprise me button on the week tab", !!btn("surprise"));
  click(btn("surprise"));
  ok("mood sheet opens", !doc.querySelector("#sheet").classList.contains("hidden"));
  ok("four moods offered", doc.querySelectorAll('[data-action="surprise-go"]').length === 4);
  ok("sheet explains allergens are respected", /allergen/i.test(doc.querySelector("#sheet-body").textContent));

  console.log("\n2. Generating 40 balanced weeks");
  const before = JSON.stringify(planOf());
  const results = [];
  for (let i = 0; i < 40; i++) {
    click(btn("surprise"));
    click(btn("surprise-go", "balanced"));
    const p = planOf();
    results.push({ plan: p, slots: slotsOf(p) });
  }
  ok("the week actually changed", JSON.stringify(planOf()) !== before);
  ok("every slot filled, every time",
     results.every(r => r.slots.length === 35 && r.slots.every(id => !!R[id])),
     results.find(r => r.slots.some(id => !R[id])) ? "empty slot" : "");
  ok("no meal repeats within a week",
     results.every(r => new Set(r.slots).size === r.slots.length));
  ok("every dinner is a dinner recipe",
     results.every(r => r.plan.every(d => R[d.dinner].category === "dinner")));
  ok("every breakfast is a breakfast recipe",
     results.every(r => r.plan.every(d => R[d.breakfast].category === "breakfast")));

  console.log("\n3. Variety");
  const distinct = new Set(results.map(r => r.slots.join(","))).size;
  ok("40 taps give 40 different weeks", distinct === 40, distinct + " distinct");
  const adjacentClash = results.filter(r => {
    for (let i = 1; i < 7; i++) {
      const a = carb(r.plan[i - 1].dinner), b = carb(r.plan[i].dinner);
      if (a !== "other" && a === b) return true;
    }
    return false;
  }).length;
  ok("same dinner base rarely two nights running", adjacentClash <= 6,
     adjacentClash + "/40 weeks");
  const maxSameCarb = Math.max(...results.map(r => {
    const c = {};
    r.plan.forEach(d => { const k = carb(d.dinner); if (k !== "other") c[k] = (c[k] || 0) + 1; });
    return Math.max(0, ...Object.values(c));
  }));
  ok("no more than 4 dinners on the same base in a week", maxSameCarb <= 4, "max " + maxSameCarb);

  console.log("\n4. Weeknights stay short");
  const mins = id => (R[id].prep_min || 0) + (R[id].cook_min || 0);
  const longWeeknights = results.reduce((a, r) =>
    a + r.plan.slice(0, 4).filter(d => mins(d.dinner) > 50).length, 0);
  ok("long dinners kept off Mon-Thu", longWeeknights <= 12,
     longWeeknights + " long weeknight dinners across 160");

  console.log("\n5. Budget");
  const target = state().targetP;
  const totals = results.map(r => {
    w.localStorage.setItem("__t", "1");
    return null;
  });
  // read the total the app itself renders
  const shown = () => {
    const m = doc.body.textContent.match(/£(\d+\.\d\d)/);
    return m ? Math.round(parseFloat(m[1]) * 100) : null;
  };
  let under = 0, seen = [];
  for (let i = 0; i < 25; i++) {
    click(btn("surprise"));
    click(btn("surprise-go", "balanced"));
    const t = shown();
    seen.push(t);
    if (t !== null && t <= target) under++;
  }
  console.log("        target £" + (target / 100).toFixed(2) +
              ", range £" + (Math.min(...seen) / 100).toFixed(2) +
              " to £" + (Math.max(...seen) / 100).toFixed(2));
  ok("lands on budget every time", under === 25, under + "/25");

  console.log("\n6. Moods");
  const moodTotals = {};
  ["balanced", "cheap", "quick", "veg"].forEach(m => {
    const ts = [], plans = [];
    for (let i = 0; i < 12; i++) {
      click(btn("surprise"));
      click(btn("surprise-go", m));
      ts.push(shown()); plans.push(planOf());
    }
    moodTotals[m] = { avg: ts.reduce((a, b) => a + b, 0) / ts.length, plans };
    console.log("        " + m.padEnd(9) + "avg £" + (moodTotals[m].avg / 100).toFixed(2));
  });
  ok("cheap mode really is cheaper than balanced",
     moodTotals.cheap.avg < moodTotals.balanced.avg,
     "cheap " + moodTotals.cheap.avg + " vs balanced " + moodTotals.balanced.avg);
  ok("meat-free mode is fully vegetarian",
     moodTotals.veg.plans.every(p => slotsOf(p).every(id =>
       (R[id].tags || []).includes("vegetarian"))));
  const quickAvg = moodTotals.quick.plans.reduce((a, p) =>
    a + p.reduce((x, d) => x + mins(d.dinner), 0) / 7, 0) / 12;
  const balAvg = moodTotals.balanced.plans.reduce((a, p) =>
    a + p.reduce((x, d) => x + mins(d.dinner), 0) / 7, 0) / 12;
  console.log("        quick avg dinner " + quickAvg.toFixed(0) +
              " min vs balanced " + balAvg.toFixed(0) + " min");
  ok("quick mode really is quicker", quickAvg < balAvg);

  console.log("\n7. Allergens are respected");
  const st = state();
  st.allergens = ["gluten"];   // leaves only 5 breakfasts, so also tests scarcity
  w.localStorage.setItem("ftw-v2", JSON.stringify(st));
  const dom2 = new JSDOM(html, {
    runScripts: "dangerously", url: "https://example.github.io/feed-the-week/",
    pretendToBeVisual: true,
    beforeParse(w2) {
      Object.defineProperty(w2, "localStorage", { value: w.localStorage, configurable: true });
      w2.fetch = () => Promise.reject(new Error("offline"));
      w2.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
      w2.scrollTo = () => {};
    }
  });
  setTimeout(() => {
    const w2 = dom2.window, doc2 = w2.document;
    const click2 = el => el && el.dispatchEvent(new w2.Event("click", { bubbles: true }));
    const btn2 = (a, m) => [...doc2.querySelectorAll(`[data-action="${a}"]`)]
      .find(b => !m || b.dataset.mood === m);
    let clean = true;
    for (let i = 0; i < 10; i++) {
      click2(btn2("surprise"));
      click2(btn2("surprise-go", "balanced"));
      const p = JSON.parse(w2.localStorage.getItem("ftw-v2")).plan;
      const s2 = slotsOf(p);
      if (s2.length !== 35 || s2.some(id => !R[id])) clean = false;
      s2.forEach(id => { if ((R[id].allergens || []).includes("gluten")) clean = false; });
    }
    ok("never suggests a meal containing a flagged allergen", clean);
    ok("still fills all 35 slots when options are scarce",
       (() => { const p = JSON.parse(w2.localStorage.getItem("ftw-v2")).plan;
                return slotsOf(p).length === 35 && slotsOf(p).every(id => !!R[id]); })());

    console.log("\n8. Undo");
    const undoBtn = [...doc2.querySelectorAll('[data-action="undo-trim"]')][0];
    ok("undo button appears after generating", !!undoBtn);
    const beforeUndo = JSON.stringify(JSON.parse(w2.localStorage.getItem("ftw-v2")).plan);
    click2(undoBtn);
    const afterUndo = JSON.stringify(JSON.parse(w2.localStorage.getItem("ftw-v2")).plan);
    ok("undo restores the previous week", beforeUndo !== afterUndo);

    console.log("\n9. Speed");
    const t0 = Date.now();
    for (let i = 0; i < 10; i++) {
      click2(btn2("surprise"));
      click2(btn2("surprise-go", "balanced"));
    }
    const per = (Date.now() - t0) / 10;
    console.log("        " + per.toFixed(0) + " ms per week");
    ok("fast enough to feel instant", per < 400, per.toFixed(0) + " ms");

    console.log("\n" + (fail ? "FAILED " + fail : "ALL PASSED") + "  (" + pass + " checks)\n");
    process.exit(fail ? 1 : 0);
  }, 1200);
}, 2600);
