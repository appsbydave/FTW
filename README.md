# Feed the Week

A week of family meals, planned, costed and turned into a shopping list in aisle order.

No account. No adverts. No payments. Nothing anyone plans ever leaves their phone.

This is a website that behaves like an app. You host these files, people open the address, and they add it to their home screen. There is no app store, no review process and nothing to install on your side.

---

## 1. What is in this folder

| File | What it does |
|---|---|
| `index.html` | The entire app. One self-contained file, no dependencies. |
| `prices.json` | The price list. **This is the only file you will edit regularly.** |
| `manifest.webmanifest` | Tells phones the name, icon and colours to use when installing. |
| `sw.js` | Service worker. Makes the app open instantly and work with no signal. |
| `icon-192.png`, `icon-512.png` | Home screen icons. |
| `icon-maskable-512.png` | Android adaptive icon, so it is not letterboxed in a white circle. |
| `README.md` | This file. Do not delete it, but nobody using the app will see it. |
| `test.js`, `test-dom.js`, `test-surprise.js`, `test-pack.js` | Tests. Not needed for hosting, but harmless to upload. |

---

## 2. Putting it online (about ten minutes, once)

1. Create a new repository on GitHub. Public is fine, and it must be public for free Pages hosting.
2. Upload every file in this folder to the root of that repository. Not in a subfolder.
3. Go to **Settings**, then **Pages** in the left menu.
4. Under **Build and deployment**, set the source to **Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
5. Wait two or three minutes. GitHub will show you an address like `https://yourname.github.io/feed-the-week/`.
6. Open that address on your phone and check it loads.

That address is the app. Anyone you send it to can use it.

### Why it must be hosted, not opened as a file

Browsers tie saved data to the exact address a page came from. Open `index.html` straight from a folder on your device and the address is a file path, so saving is switched off and meal plans vanish. The app now detects this and says so plainly rather than silently losing someone's work, but the fix is always the same: host it, then open the web address.

Hosting is also what makes installing to the home screen possible at all.

---

## 3. How people install it

The app offers a guide the first time someone opens it, and it is always available under **Settings**, then **Home screen app**. It detects the device and shows the right steps.

- **iPhone and iPad:** Share button, then Add to Home Screen. This only works in Safari. If someone is in Chrome on an iPhone, the app tells them to switch.
- **Android:** Chrome offers an Install button, and the app shows a real install prompt where the browser allows one.
- **Computer:** an install icon appears at the right-hand end of the address bar.

Once installed it opens full screen with no address bar, works with no signal, and keeps the plan between visits.

Worth telling people once: removing the app from the home screen also removes the saved plan. There is a back-up option in Settings for exactly this reason.

---

## 4. Keeping prices current

This is the ongoing job, and it is one file.

### 4.1 How it works

The app ships with prices built in, so it works the moment it opens and keeps working offline forever. Whenever it has a connection it quietly looks for a newer `prices.json` sitting next to it. If it finds one, it adopts it and tells the user how many prices changed. If it cannot reach it, nothing breaks and the prices already on the device carry on being used.

Anything a user has corrected themselves is never overwritten.

### 4.2 Updating prices

1. Open `prices.json`.
2. Change the figures you want under `base_prices`. Everything is in **pence**, so `129` means £1.29.
3. **Increase the `version` number by one.** The app ignores the file otherwise, so this step is not optional.
4. Update `updated` to today's date.
5. Commit and push.

Every installed copy picks it up within about half a day, or immediately if someone taps **Check now** in Settings.

### 4.3 How the five stores are priced

`base_prices` holds Tesco own-brand prices. The other four are worked out from that baseline using the multipliers in the `stores` block, applied per aisle because the gap between chains is not the same across every category. Waitrose meat is further above Tesco than Waitrose tinned tomatoes, and the model reflects that.

You can tune any of it in `prices.json` without touching the app.

```json
"Waitrose": { "base": 1.18, "zones": { "z01": 1.24, "z04": 1.32 } }
```

That reads: Waitrose is around 18% above the Tesco baseline generally, 24% on fruit and veg, and 32% on meat and fish.

`aisle_order` sets the order the shopping list is grouped in for each store, so the list matches the walk round that shop.

### 4.4 Being straight about what these prices are

They are good estimates, not live prices, and the app says so in plain words on the Prices screen.

No UK supermarket publishes prices that an app like this can read. Tesco retired its developer interface years ago and the others never had one. Reading their websites directly is against their terms and is not technically possible from a page like this anyway, because there is no server involved and browsers block it.

So the honest design is the one that is built: carefully maintained approximate prices, refreshed by you over the internet, with every price tappable so people can correct it to what they actually paid. Those corrections are saved per store and survive every price update.

---

## 5. Surprise me

The button at the top of the Week tab fills all seven days in one tap. Four moods: balanced, keep it cheap, quick teatimes, and meat-free.

It is not a random shuffle. Three things make the weeks it produces usable:

1. **It costs every choice against the shop so far.** If half a pack of mince is already being bought, a second meal using mince is nearly free, and the generator notices and leans into it. This is why it lands well under budget without picking miserable food.
2. **It tracks what has already been on the table.** Meals are classified by what they are built on and their main protein, so you do not get pasta four nights running or mince three nights straight.
3. **It keeps school nights short.** Anything long gets pushed towards Friday to Sunday.

It runs three passes with rising cost pressure and keeps the first week that lands on budget. Allergen filters are always respected. If a filter leaves fewer than seven options for a course, it will repeat a meal rather than refuse, which matters because a gluten filter currently leaves only five breakfasts. Undo restores the previous week.

### One thing worth knowing

The allergen filters are only as good as the recipe library behind them. Right now the library thins out badly for gluten and dairy, and a combined gluten and dairy filter leaves no breakfasts at all. The generator degrades gracefully rather than breaking, but if you want to serve those families properly, more breakfasts and lunches in those categories is the single most valuable content job outstanding.

---

## 6. Print the week

The second button on the Week tab saves the whole plan as a single HTML file: the week as a table, the shopping list in aisle order with tick boxes, and the full ingredients and method for every meal on the plan.

It is one self-contained file. No images to fetch, no stylesheets, no links out. It opens in any browser on any device, works with no internet, and can be emailed or kept on a memory stick. Opening it shows a Print button, which hides itself when printing.

The print layout is set up for A4: each section starts on a fresh page, recipes are told not to split across a page break, and the pine header band drops to a simple outline so it does not drink ink. On a narrow screen the two-column recipe layout collapses to one.

It always reflects the current plan, so generate a week first, then print.

---

## 7. How saving works

The plan is stored on the device, in the browser, under the key `ftw-v2`. Nothing is uploaded anywhere and there is no account.

The app takes several steps to make sure a plan does not disappear:

1. It saves after every single change, not on a timer.
2. It saves again when the app is backgrounded or closed.
3. It asks the browser for persistent storage, which makes the phone far less likely to clear it when space runs short.
4. It checks on startup whether saving actually works, and shows a clear message if it does not, rather than pretending.
5. If storage fills up it drops the cached price list first, since that can always be fetched again, and keeps the plan.
6. It reads plans saved by the previous version and migrates them, so nobody loses work when you update the app.
7. Settings offers a back-up to a file, and a restore.

---

## 8. Updating the app itself

Upload the new `index.html` and bump the cache name at the top of `sw.js`:

```js
var CACHE = "ftw-v2.0.1";
```

If you skip that, people already using the app may keep seeing the old version for a while. Existing plans are unaffected either way, because the save format is versioned and migrated.

---

## 9. Testing

Two test files, both plain Node, no build step:

```
node test.js            # 45 checks: syntax, recipes, price feed, store pricing model
node test-dom.js        # 34 checks: boots the real app and walks through it
node test-surprise.js   # 22 checks: generates 100+ weeks and grades them
node test-pack.js       # 43 checks: builds a print pack and checks it is complete
```

`test-dom.js` needs jsdom once (`npm i -D jsdom`). It boots the actual app, opens a recipe, switches store, checks the prices move, confirms the plan is written to storage, then reloads with the connection cut and confirms everything is still there.

**Still to do on a real device**, because a headless test cannot cover it: install on an actual iPhone and an actual Android phone, plan a week, close the app fully, reopen it and confirm the plan is exactly as you left it. Then turn on flight mode and confirm it still opens.

---

## 10. If something goes wrong

**Plans are not saving.** Almost always the app is being opened as a file rather than from its web address, or someone is in a private browsing window. The app says which.

**Prices are not updating.** Check that the `version` number in `prices.json` actually went up. That is the usual cause.

**The old version keeps appearing.** The cache name in `sw.js` was not changed. Bump it and push again.

**iPhone will not offer Add to Home Screen.** They are not in Safari. Nothing else on iOS can do it.

---

Made in Scotland. Free, and staying that way.
