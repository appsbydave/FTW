/* Boots the real app in a DOM and exercises the main journeys. */
const fs = require("fs");
const { JSDOM } = require("jsdom");

let pass = 0, fail = 0;
const ok = (n, c, x) => c ? (pass++, console.log("  PASS  " + n))
                          : (fail++, console.log("  FAIL  " + n + (x ? "  -> " + x : "")));

const html = fs.readFileSync("/home/claude/ftw/dist/index.html", "utf8");
const feed = fs.readFileSync("/home/claude/ftw/dist/prices.json", "utf8");

const errors = [];
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://example.github.io/feed-the-week/",
  pretendToBeVisual: true,
  beforeParse(w) {
    w.fetch = (u) => Promise.resolve({
      ok: true, status: 200, json: () => Promise.resolve(JSON.parse(feed))
    });
    w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
    w.scrollTo = () => {};
    w.onerror = (m) => errors.push(String(m));
  }
});
const w = dom.window, doc = w.document;
w.addEventListener("error", e => errors.push(String(e.message)));

const $ = s => doc.querySelector(s);
const text = () => doc.body.textContent;
const click = el => el && el.dispatchEvent(new w.Event("click", { bubbles: true }));
const tab = name => click([...doc.querySelectorAll('[data-action="tab"]')]
  .find(b => b.textContent.trim().toLowerCase().startsWith(name)));

setTimeout(() => {
  console.log("\n1. Boot");
  ok("no uncaught errors on boot", errors.length === 0, errors.slice(0, 3).join(" | "));
  ok("brand rendered", /Feed the Week/.test($("#brand").textContent));
  ok("three tabs rendered", doc.querySelectorAll('[data-action="tab"]').length === 3);
  ok("week plan rendered", doc.body.innerHTML.length > 3000);

  console.log("\n2. Week tab");
  const wk = text();
  ok("shows a weekly total in pounds", /£\d+\.\d\d/.test(wk));
  ok("shows day names", /Monday|Mon/.test(wk));
  const meals = doc.querySelectorAll(".meal");
  ok("meal slots present", meals.length > 15, meals.length);

  console.log("\n3. Recipe sheet");
  click(meals[0]);
  const sheetOpen = !$("#sheet").classList.contains("hidden");
  ok("tapping a meal opens the recipe", sheetOpen);
  ok("recipe shows a method", /1\.|Heat|Simmer|Mix|Boil|Tip|Add|Cook|Serve|Toast/i.test($("#sheet-body").textContent));
  click([...doc.querySelectorAll("[data-action]")].find(b => b.dataset.action === "close-sheet"));

  console.log("\n4. Shopping tab");
  tab("shopping");
  const sh = text();
  ok("shopping list renders", /AISLE|Aisle|SHOPPING LIST/.test(sh));
  ok("list shows prices", /£\d+\.\d\d/.test(sh));

  console.log("\n5. Settings and store switching");
  tab("settings");
  const st = text();
  ok("settings renders", /Budget|Prices|This device/.test(st));
  ok("shows the five stores", ["Tesco", "Sainsbury's", "Asda", "Morrisons", "Waitrose"]
     .every(s => doc.body.innerHTML.includes(s)));
  ok("no Aldi or Lidl offered", !/>Aldi<|>Lidl</.test(doc.body.innerHTML));
  ok("prices card present", /Price list/.test(st));
  ok("back-up offered", /Back-up/.test(st));
  ok("home screen guide offered", /Home screen app/.test(st));
  ok("saving reported as on", /Nothing is uploaded anywhere/.test(st));

  // switch store and confirm the total moves
  tab("shopping");
  const totalOf = () => {
    const m = doc.body.textContent.match(/£(\d+\.\d\d)/g) || [];
    return m.join(",");
  };
  const before = totalOf();
  const sel = doc.querySelector('select[data-action="set-store"]');
  ok("store selector present", !!sel);
  if (sel) {
    sel.value = "Waitrose";
    sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  }
  tab("shopping");
  ok("switching store changes the prices", totalOf() !== before);
  ok("store switch did not throw", errors.length === 0, errors.slice(0, 2).join(" | "));

  console.log("\n6. Saving");
  const saved = w.localStorage.getItem("ftw-v2");
  ok("plan written to localStorage", !!saved && saved.length > 500);
  let parsed = null;
  try { parsed = JSON.parse(saved); } catch (e) {}
  ok("saved state is valid JSON", !!parsed);
  ok("saved state carries the schema", parsed && parsed.schema === 2);
  ok("saved state remembers the store", parsed && parsed.store === "Waitrose", parsed && parsed.store);
  ok("saved state has a timestamp", parsed && typeof parsed.savedAt === "number");
  ok("price feed cached for offline use", parsed && parsed.feed && !!parsed.feed.prices);
  ok("feed version recorded", parsed && parsed.feed.version === 1);

  console.log("\n7. Install guide");
  tab("settings");
  click([...doc.querySelectorAll("[data-action]")].find(b => b.dataset.action === "open-install"));
  const guide = $("#sheet-body").textContent;
  ok("install guide opens", !$("#sheet").classList.contains("hidden"));
  ok("guide gives real steps", /home screen|Home Screen/i.test(guide));
  ok("guide states no account or payment", /no account|nothing to pay/i.test(guide));

  console.log("\n8. Reload keeps the plan");
  const dom2 = new JSDOM(html, {
    runScripts: "dangerously",
    url: "https://example.github.io/feed-the-week/",
    pretendToBeVisual: true,
    beforeParse(w2) {
      // carry the saved plan across, as a real device would
      Object.defineProperty(w2, "localStorage", { value: w.localStorage, configurable: true });
      w2.fetch = () => Promise.reject(new Error("offline"));   // simulate no signal
      w2.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
      w2.scrollTo = () => {};
    }
  });
  setTimeout(() => {
    const w2 = dom2.window;
    const s2 = JSON.parse(w2.localStorage.getItem("ftw-v2"));
    ok("store survived the reload", s2.store === "Waitrose", s2.store);
    ok("plan survived the reload", Array.isArray(s2.plan) && s2.plan.length === 7);
    ok("app still renders with no connection", w2.document.body.textContent.includes("£"));

    console.log("\n" + (fail ? "FAILED " + fail : "ALL PASSED") + "  (" + pass + " checks)\n");
    process.exit(fail ? 1 : 0);
  }, 900);
}, 2600);
