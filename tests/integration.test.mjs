import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Store } from "../js/state.js";
import { RecallEngine } from "../js/engine.js";
import { GitHubSync } from "../js/github-sync.js";

test("state immutability and sync isolation during a 50-card drill sprint", async () => {
  // Load bilingual cloze deck
  const bilingualData = JSON.parse(
    readFileSync(new URL("../data/bilingual-cloze.json", import.meta.url), "utf-8")
  );

  const store = new Store();

  // Create a custom deck based on bilingualData
  const customCards = bilingualData.cards.map((c) => ({
    id: c.id,
    group: c.group || "General",
    unit: c.unit || "Unit 1",
    prompt: c.values.sentence,
    subtitle: c.values.hint || "",
    answers: [c.values.blank],
    aliases: c.aliases || []
  }));

  const deckId = store.createDeck(
    { name: "Bilingual Sprint", lang: "en", answerLang: "en" },
    customCards
  );

  // Deep-freeze every card in the deck and the cards array to ensure strict immutability
  const deck = store.getDeck(deckId);
  Object.freeze(deck.cards);
  for (const card of deck.cards) {
    Object.freeze(card);
    if (card.answers) Object.freeze(card.answers);
  }

  // Create RecallEngine
  const engine = new RecallEngine(store);
  engine.next();

  // Create GitHubSync instance
  const sync = new GitHubSync(store);
  sync.saveConfig({ token: "test_token", repo: "test/repo", filePath: "speedrecall-data.json" });

  // Snapshot exported data before drill
  const exportBefore = store.exportData();

  // Execute a 50-card sprint with dynamic cloze generation, input matching, and stumbling
  for (let i = 0; i < 50; i++) {
    assert.ok(engine.card, `Engine must yield an active card at step ${i}`);
    const activeCard = engine.card;

    // Verify activeCard has target and answers
    assert.ok(activeCard.answers && activeCard.answers.length > 0);
    const targetAnswer = activeCard.answers[0];

    // Every 5th card, simulate a stumble (miss)
    if (i % 5 === 0) {
      engine.giveUp("wrong answer");
      assert.equal(engine.phase, "correcting");
      // Now correct it
      engine.input(targetAnswer);
      assert.equal(engine.phase, "advancing");
    } else {
      // Type correct answer
      engine.input(targetAnswer);
      assert.equal(engine.phase, "advancing");
    }

    // Step to next card
    engine.next();
  }

  // Verify that the original source deck cards in store were not mutated
  for (const origCard of deck.cards) {
    assert.equal(Object.isFrozen(origCard), true, "Original card definition must remain frozen");
    assert.equal(origCard.cloze, undefined, "Original card must not have cloze metadata attached");
    assert.equal(origCard._dueAfter, undefined, "Original card must not have stumble scheduling metadata");
    assert.equal(origCard._stumbleId, undefined, "Original card must not have stumble id");
  }

  // Verify that GitHub sync payload is isolated and does not contain transient session metrics
  const exportAfter = store.exportData();
  assert.equal(exportAfter.stumbleQueue, undefined, "Sync payload must not contain stumbleQueue");
  assert.equal(exportAfter.tokenLedger, undefined, "Sync payload must not contain tokenLedger");
  assert.equal(exportAfter.session, undefined, "Sync payload must not contain session statistics");
  assert.equal(exportAfter.audio, undefined, "Sync payload must not contain audio buffers");

  // Verify progress was recorded properly in exportAfter
  assert.ok(Object.keys(exportAfter.progress).length > 0, "Progress should be recorded");

  // Verify TokenExposureLedger recorded exposures
  const quickStats = store.tokenLedger.getTokenStats("quick");
  const studyStats = store.tokenLedger.getTokenStats("study");
  assert.ok(
    quickStats.reviews > 0 || studyStats.reviews > 0,
    "Token ledger should have recorded token exposures during sprint"
  );
});

test("service worker cache busting, lifecycle claim, and asset versioning", () => {
  const swContent = readFileSync(new URL("../sw.js", import.meta.url), "utf-8");
  const htmlContent = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

  // 1. Verify cache name in sw.js is updated to reflex-v55
  assert.match(
    swContent,
    /const\s+CACHE_NAME\s*=\s*["']reflex-v55["']/,
    "sw.js must define CACHE_NAME as reflex-v55"
  );

  // 2. Verify new modules are included in pre-cache list
  assert.ok(swContent.includes('"./js/routes.js"'), "CORE cache must include routes.js");
  assert.ok(swContent.includes('"./js/audio.js"'), "CORE cache must include audio.js");
  assert.ok(swContent.includes('"./js/cloze.js"'), "CORE cache must include cloze.js");
  assert.ok(swContent.includes('"./css/app.css"'), "CORE cache must include app.css");

  // 3. Verify self.skipWaiting() in install phase
  assert.ok(
    swContent.includes("self.skipWaiting()"),
    "sw.js install event must invoke self.skipWaiting()"
  );

  // 4. Verify stale cache purging in activate phase
  assert.ok(
    swContent.includes("caches.keys()") && swContent.includes("caches.delete"),
    "sw.js activate event must purge stale caches"
  );
  assert.ok(
    swContent.includes("key !== CACHE_NAME"),
    "sw.js activate event must delete all caches not matching CACHE_NAME"
  );

  // 5. Verify self.clients.claim() in activate phase
  assert.ok(
    swContent.includes("self.clients.claim()"),
    "sw.js activate event must invoke self.clients.claim()"
  );

  // 6. Verify index.html cache-busted entry points
  assert.match(
    htmlContent,
    /<link[^>]+href=["']css\/app\.css\?v=55["']/,
    "index.html must reference css/app.css?v=55"
  );
  assert.match(
    htmlContent,
    /<script[^>]+src=["']js\/app\.js\?v=55["']/,
    "index.html must reference js/app.js?v=55"
  );
  assert.ok(
    !/navigator\.serviceWorker\.register/.test(htmlContent),
    "index.html must not register the service worker inline (moved to js/app.js for the CSP)"
  );

  // 7. Verify js/app.js handles controllerchange lifecycle updates
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  assert.ok(
    appContent.includes("bindServiceWorker"),
    "js/app.js must declare and initialize bindServiceWorker()"
  );
  assert.match(
    appContent,
    /navigator\.serviceWorker\.register\(["']\.\/sw\.js\?v=55["']\)/,
    "js/app.js must register sw.js with ?v=55 query parameter"
  );
  assert.match(
    appContent,
    /navigator\.serviceWorker\.addEventListener\(\s*["']controllerchange["']/,
    "js/app.js must listen for controllerchange event"
  );
  assert.ok(
    appContent.includes("hadController"),
    "js/app.js controllerchange handler must distinguish an update from a first install"
  );
});

test("#90 the fetch strategy cannot serve a stale versioned asset", () => {
  const swContent = readFileSync(new URL("../sw.js", import.meta.url), "utf-8");
  // ignoreSearch let an older cached asset answer a ?v=-bumped request.
  assert.ok(
    !swContent.includes("ignoreSearch"),
    "sw.js must not match cache entries with ignoreSearch (it defeats ?v= bumps)"
  );
  // Assets are matched on the exact URL, so a different ?v= never matches.
  assert.match(swContent, /cache\.match\(request\)/, "sw.js must match cached assets on the exact URL");
  // The document carries no version query, so it must be network-first.
  assert.match(swContent, /request\.mode === ["']navigate["']/, "sw.js must handle navigations separately");
  assert.ok(swContent.includes("networkFirst"), "sw.js must define a network-first path for the document");
  // Unversioned ES modules and styles are code too: they must be network-first,
  // or a deploy runs mixed-version code (or breaks module linking) on reload #1.
  assert.match(swContent, /request\.destination === ["']script["']/, "sw.js must treat scripts as network-first");
  assert.match(swContent, /request\.destination === ["']style["']/, "sw.js must treat styles as network-first");
  // An older worker's pages must be reloaded, or a pre-fix client stays stale.
  // The reload is gated to pre-fix caches so it cannot race the app-side reload.
  assert.match(swContent, /FIXED_SW_VERSION/, "sw.js must gate the legacy migration reload to pre-fix caches");
  assert.match(swContent, /client\.navigate\(/, "sw.js must reload a pre-fix client's page once when the fixed worker activates");
  // Offline stays: the shell and its versioned entry points are precached.
  assert.ok(
    /css\/app\.css\?v=\$\{VERSION\}/.test(swContent) && /js\/app\.js\?v=\$\{VERSION\}/.test(swContent),
    "sw.js must precache the versioned entry points so the offline shell resolves"
  );
  // Redirects and error handling: a navigation redirect is handed back, and only
  // a server error (not a 4xx) falls back to the cache.
  assert.match(swContent, /opaqueredirect/, "sw.js must hand a navigation redirect back untouched");
  assert.match(swContent, /status >= 500/, "sw.js must fall back to the cache only on a server error");

  // controllerchange must apply the new app with a guarded, once-only reload.
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  assert.match(appContent, /location\.reload\(\)/, "js/app.js controllerchange handler must reload once");
  assert.match(appContent, /let refreshing = false/, "js/app.js reload must be guarded against a loop");
});

test("Audio Flashcards HUD reports cards seen, not a score or streak (#25)", () => {
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  const hud = appContent.match(/sensoryHudText\.textContent\s*=\s*([^;]+);/);
  assert.ok(hud, "app.js must set the sensory HUD text");
  assert.ok(/seen/.test(hud[1]), "The audio HUD must report cards seen");
  assert.ok(!/streak/.test(hud[1]), "The audio HUD must not show a streak");
  assert.ok(/this\.sessionCardsSeen\s*\+\+/.test(appContent), "app.js must count cards seen on the audio route");
});

test("#26 exposure: the audio route persists exposure and still scores nothing", () => {
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  const routesContent = readFileSync(new URL("../js/routes.js", import.meta.url), "utf-8");

  // Persisted on a card's first reveal (#114 moved this off the mount), right
  // beside the in-memory audio counter.
  const at = appContent.indexOf("sessionCardsSeen++");
  assert.ok(at > -1, "app.js must count audio cards seen");
  assert.ok(
    appContent.slice(at, at + 220).includes("this.store.recordSeen(card)"),
    "app.js must persist exposure on the first reveal"
  );
  // The exposure route still banks no scored result (#25 unchanged).
  assert.match(
    routesContent,
    /activeRoute === Routes\.SENSORY_FLASH\) return;/,
    "#recordScored must still skip the exposure route"
  );
});

test("#26 exposure: one mastery calculation, no second figure", () => {
  const stateContent = readFileSync(new URL("../js/state.js", import.meta.url), "utf-8");
  assert.equal((stateContent.match(/^\s*mastery\(card\)/gm) || []).length, 1, "exactly one mastery() definition");
  assert.equal((stateContent.match(/^\s*unitMastery\(cards\)/gm) || []).length, 1, "exactly one unitMastery() definition");
});

test("#29 kid lock: a layer over a route, entered from the deck-detail surface", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  const routes = readFileSync(new URL("../js/routes.js", import.meta.url), "utf-8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");

  // The lock is a state on the controller, not a route.
  assert.match(routes, /this\.locked = false/, "the controller must hold a lock flag");
  assert.match(routes, /enterLock\(\)/, "the controller must expose enterLock");
  assert.match(app, /Boolean\(this\.routeController\?\.locked\)/, "chrome suppression must key on the lock");

  // Deck chosen first: the Home tile opens the surface, it does not jump into audio.
  assert.match(app, /el\.btnKidMode\.addEventListener\("click", \(\) => this\.openPractice\(\)\)/);
  assert.ok(
    !/el\.btnKidMode[\s\S]{0,140}SENSORY_FLASH/.test(app),
    "the kid tile must not jump straight into a mode"
  );

  // The locked launch lives on the surface and enters the lock.
  assert.match(html, /id="btnKidStart"/, "the surface must carry a locked launch");
  assert.match(app, /el\.btnKidStart\?\.addEventListener[\s\S]{0,160}enterLock\(\)/, "the launch enters the lock");

  // Scoring still follows the mode, unchanged (#25).
  assert.match(routes, /activeRoute === Routes\.SENSORY_FLASH\) return;/, "the exposure route still scores nothing");
});

test("Practice chooser lists only available routes (#24, #28)", () => {
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  assert.match(
    appContent,
    /routesForDeck\(deck\)/,
    "the mode chooser must be gated through routesForDeck"
  );
  assert.match(appContent, /info\?\.available/, "only available options are offered");
  assert.match(appContent, /input\.disabled = !o\.info\?\.available/, "an unavailable option is disabled");
  assert.ok(!appContent.includes("isNativeTypingCompatible"), "app.js must use the capability descriptor, not the legacy inference");
});

test("Deck-detail surface: no deck switcher, mode cards, home entry (#28)", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  // The in-surface deck switcher and the old route select are gone.
  assert.ok(!html.includes("deckSelect"), "index.html must not contain the deck switcher");
  assert.ok(!html.includes("routeSelect"), "index.html must not contain the old route select");
  assert.match(html, /id="routeList"/, "index.html must contain the mode-card list #routeList");
  assert.ok(!appContent.includes("deckSelect") && !appContent.includes("routeSelect"), "js/app.js must not reference the removed controls");
  // Mode cards render a description and a scored/exposure tag per mode (#108).
  assert.match(appContent, /MODES\.map/, "the surface must render the two modes (#108)");
  assert.match(appContent, /text\.textContent = anyAvailable/, "a mode card must show its blurb or its reason");
  assert.match(appContent, /ROUTE_TAG_LABELS\[mode\.tag\]/, "the surface must render the scoring tag");
  // The cards are native radios (keyboard arrow navigation) wired to switchRoute.
  assert.match(appContent, /input\.type = "radio"/, "mode options must be radio inputs");
  assert.match(appContent, /el\.routeList\?\.addEventListener\("change"/, "the radiogroup must switch route on change");
  // Strictness stays the single control, listing modesForDeck.
  assert.match(appContent, /modesForDeck\(deck\)/, "the strictness control must list modesForDeck");
  // A deck change falls back when the active route is unavailable.
  assert.match(appContent, /if \(!avail\.get\(active\)\?\.available\)/, "an unavailable active route must fall back");
  // A home deck card opens the surface, not a drill; the hero keeps quick resume.
  assert.match(appContent, /store\.setDeck\(id\);\s*this\.openPractice\(\);/s, "a home deck card must open the practice surface");
  assert.match(appContent, /el\.quickResumeHero\.addEventListener\("click"/, "the hero quick resume must stay");
  assert.match(appContent, /el\.btnQuickResume\.addEventListener\("click"/, "the quick-resume button must stay wired");
  // Topbar affordance: modes/setup, not a dropdown chevron.
  assert.ok(!html.includes('class="chev"'), "the topbar button must not keep the dropdown chevron");
  assert.match(html, /deck-button__icon/, "the topbar button must use the modes/setup icon");
});


test("Settings has no dead global strictness control (#30)", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf-8");
  const appContent = readFileSync(new URL("../js/app.js", import.meta.url), "utf-8");
  assert.ok(!html.includes("optDefaultStrictness"), "index.html must not contain the dead #optDefaultStrictness control");
  assert.ok(!/Default strictness/.test(html), "index.html must not offer a global 'Default strictness' control");
  assert.ok(!appContent.includes("optDefaultStrictness"), "js/app.js must not reference optDefaultStrictness");
  assert.ok(!appContent.includes("defaultStrictness"), "js/app.js must not read or write prefs.defaultStrictness");
  // The deck-builder pinyin control (#tabularDeckPinyin) was removed by the v14 editor rework.
  assert.ok(!html.includes("tabularDeckPinyin"), "index.html must not contain the removed #tabularDeckPinyin control");
  assert.ok(!appContent.includes("tabularDeckPinyin"), "js/app.js must not reference #tabularDeckPinyin");
});
