import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Routes, RouteController, ROUTE_LABELS, ROUTE_BLURBS, ROUTE_TAG_LABELS, routesForDeck, availableRoutes, deckCapabilities, DeckScript, DeckContent } from "../js/routes.js";
import { Store } from "../js/state.js";
import { isNativeInput } from "../js/normalizer.js";
import { generateCloze } from "../js/cloze.js";

function createMockCards(count = 8) {
  return Array.from({ length: count }, (_, i) => ({
    id: `card-${i}`,
    prompt: `Prompt ${i}`,
    answer: `answer${i}`,
    answers: [`answer${i}`],
    script: `漢字${i}`,
    subtitle: `Hint ${i}`,
    group: "General",
    unit: "Unit 1"
  }));
}

// Mock Audio
class MockAudio {
  constructor() {
    this.stopped = false;
    this.history = [];
    this.played = [];
  }
  stopAll() {
    this.stopped = true;
    this.history.push("stop");
  }
  playCurrent(card) {
    this.stopped = false;
    this.history.push(`play-${card?.id}`);
    if (card?.id) this.played.push(card.id);
    return Promise.resolve({ status: "finished" });
  }
  preloadQueue() {}
  retainStumbled() {}
  clearStumbled() {}
}

// Mock Input Element
function createMockInput() {
  return {
    focused: false,
    blurred: false,
    value: "",
    focus() {
      this.focused = true;
      this.blurred = false;
    },
    blur() {
      this.focused = false;
      this.blurred = true;
    }
  };
}

/* =========================================================================
   A. Lifecycle & Route Switching Tests
   ========================================================================= */

test("A1. Clean Unmount & Teardown: navigating away from Route 1/2 blurs active inputs for Route 4", () => {
  const ghostInput = createMockInput();
  const mockAudio = new MockAudio();
  const cards = createMockCards(5);

  const controller = new RouteController({
    defaultRoute: Routes.REFLEX,
    audio: mockAudio,
    elements: { ghostInput },
    queue: cards
  });

  controller.mountCard(cards[0]);
  assert.equal(ghostInput.focused, true, "Ghost input must be auto-focused in Route 1");

  // Switch to Route 4 (Kid / Sensory Flash)
  controller.switchRoute(Routes.SENSORY_FLASH);

  assert.equal(ghostInput.blurred, true, "Active input elements must be blurred when entering Route 4");
  assert.equal(controller.activeRoute, Routes.SENSORY_FLASH);
});

test("A2. Timer Cancellation on Transition: skipping card in Route 4 cancels pacing timer and audio", async () => {
  const mockAudio = new MockAudio();
  const cards = createMockCards(5);

  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    audio: mockAudio,
    queue: cards
  });

  controller.mountCard(cards[0]);
  const timerCard0 = controller._pacingTimer;
  assert.ok(timerCard0 !== null, "Pacing timer must be active for card 0");
  assert.deepEqual(mockAudio.history, [], "The card lands silently; the word is spoken at reveal");

  // Reveal speaks the word once, then the stage would hop on by itself
  controller.handlePacingTimeout();
  assert.deepEqual(mockAudio.history, ["play-card-0"], "Reveal speaks the card once");

  // Rapidly advance / skip to next card before the reinforcement window ends
  controller.advanceCard(true, "tap");

  // Assert stopAll was executed on card-0 transition
  assert.ok(mockAudio.history.includes("stop"), "Active audio buffers must be terminated on transition");
  assert.equal(mockAudio.history.at(-1), "stop", "Stop must precede next card playback");
  assert.notEqual(controller._pacingTimer, timerCard0, "Previous card pacing timer must be cancelled and replaced");
  controller.cancelTimers();
});


test("A3. Focus Restoration: switching from Route 4 back to Route 1 immediately re-focuses ghost input", () => {
  const ghostInput = createMockInput();
  const cards = createMockCards(5);

  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    elements: { ghostInput },
    queue: cards
  });

  controller.mountCard(cards[0]);
  assert.equal(ghostInput.focused, false, "Input must not be focused in Route 4");

  // Switch back to Route 1
  controller.switchRoute(Routes.REFLEX);

  assert.equal(controller.activeRoute, Routes.REFLEX);
  assert.equal(ghostInput.focused, true, "Ghost input must be immediately re-focused without screen click");
});

/* =========================================================================
   B. Input Modality & IME Handling Tests
   ========================================================================= */

test("B1. IME Composition Shielding: compositionstart prevents auto-advance until compositionend", () => {
  const cards = [{ id: "c1", prompt: "猫", answer: "cat", answers: ["cat"] }];
  let advanceCount = 0;

  const controller = new RouteController({
    defaultRoute: Routes.REFLEX,
    queue: cards
  });

  controller.addEventListener("advance", () => advanceCount++);
  controller.mountCard(cards[0]);

  // Dispatch compositionstart (user typing in IME)
  controller.handleCompositionStart({ type: "compositionstart" });
  assert.equal(controller.isComposing, true);

  // User input matching target during active composition
  controller.handleInput("cat");
  assert.equal(advanceCount, 0, "Must NOT auto-advance while composition is in flight");

  // Composition update
  controller.handleCompositionUpdate({ type: "compositionupdate", data: "cat" });
  controller.handleInput("cat");
  assert.equal(advanceCount, 0, "Must NOT auto-advance during compositionupdate");

  // Composition end
  controller.handleCompositionEnd({ type: "compositionend", data: "cat" });
  assert.equal(controller.isComposing, false);

  // Once composition ends, input evaluation advances
  controller.handleInput("cat");
  assert.equal(advanceCount, 1, "Must advance after compositionend is finalized");
});

test("B2. Explicit Submission in Route 5: matching script does NOT advance until explicit Enter keydown", () => {
  const cards = [{ id: "c1", prompt: "dog", script: "犬", answer: "犬", answers: ["犬"] }];
  let advanceCount = 0;

  const controller = new RouteController({
    defaultRoute: Routes.STRICT_PRODUCTION,
    queue: cards
  });

  controller.addEventListener("advance", () => advanceCount++);
  controller.mountCard(cards[0]);

  // Type exact matching script string without Enter
  controller.handleInput("犬");
  assert.equal(advanceCount, 0, "Route 5 must NOT advance on raw input event");

  // Press arbitrary non-Enter key
  controller.handleKeyDown({ key: "a", value: "犬" });
  assert.equal(advanceCount, 0, "Route 5 must NOT advance on non-Enter key");

  // Press Enter key to submit
  controller.handleKeyDown({ key: "Enter", value: "犬" });
  assert.equal(advanceCount, 1, "Route 5 must advance on explicit Enter keydown");
});

test("B3. Instant Advance in Route 1 & 2: typing final character advances synchronously without Enter", () => {
  const cards = [
    { id: "c1", prompt: "sun", answer: "soleil", answers: ["soleil"] },
    { id: "c2", prompt: "The {{c1::quick}} brown fox", answer: "quick", answers: ["quick"] }
  ];

  // Route 1 test
  let advanceCountR1 = 0;
  const ctrl1 = new RouteController({ defaultRoute: Routes.REFLEX, queue: [cards[0]] });
  ctrl1.addEventListener("advance", () => advanceCountR1++);
  ctrl1.mountCard(cards[0]);

  ctrl1.handleInput("solei");
  assert.equal(advanceCountR1, 0);
  ctrl1.handleInput("soleil"); // Final char typed
  assert.equal(advanceCountR1, 1, "Route 1 must advance synchronously without Enter");

  // Route 2 test
  let advanceCountR2 = 0;
  const ctrl2 = new RouteController({ defaultRoute: Routes.CONTEXT_CLOZE, queue: [cards[1]] });
  ctrl2.addEventListener("advance", () => advanceCountR2++);
  ctrl2.mountCard(cards[1]);

  ctrl2.handleInput("quic");
  assert.equal(advanceCountR2, 0);
  ctrl2.handleInput("quick"); // Final char typed
  assert.equal(advanceCountR2, 1, "Route 2 must advance synchronously without Enter");
});

/* =========================================================================
   C. Staging & Inline Cloze Integrity Tests
   ========================================================================= */

test("C1. Dynamic Hole Alignment: inline input occupies exact array position of target token in sentence stream", () => {
  const sentence = "She decided to study Spanish before traveling";
  // Target "study" is index 3 in ["She", "decided", "to", "study", "Spanish", "before", "traveling"]
  const cloze = generateCloze(sentence, { target: "study" });

  assert.equal(cloze.target, "study");
  assert.equal(cloze.targetIndex, 3);
  assert.equal(cloze.tokens[3].text, "study");
  assert.equal(cloze.tokens[3].isTarget, true);
  assert.equal(cloze.tokens[0].isTarget, false);
  assert.equal(cloze.tokens[1].isTarget, false);
  assert.equal(cloze.tokens[2].isTarget, false);
  assert.equal(cloze.tokens[4].isTarget, false);
});

test("C2. Whitespace Integrity in Surrounding Context: Chinese preserves native collapsed spacing, Latin preserves spaces", () => {
  // Latin / French sentence: segmented view mode
  const latinSentence = "Le soleil brille toujours";
  const clozeLatin = generateCloze(latinSentence, { target: "soleil" });
  assert.equal(clozeLatin.viewMode, "segmented", "Latin sentence must use segmented spacing");

  // Chinese sentence: native view mode (unbroken characters, collapsed spacing)
  const cjkSentence = "今天天气很好";
  const clozeCjk = generateCloze(cjkSentence, { target: "天气" });
  assert.equal(clozeCjk.viewMode, "native", "Chinese sentence must preserve native collapsed script spacing");
});

/* =========================================================================
   D. Queue Management & Failure Routing Tests
   ========================================================================= */

test("D1. Reflex Stumble Re-insertion: incorrect input or timeout in Route 1 splices failed card 3 to 4 positions ahead", () => {
  const cards = createMockCards(8);
  const controller = new RouteController({
    defaultRoute: Routes.REFLEX,
    queue: cards
  });

  // Mount card-0 at index 0
  controller.mountCard(cards[0]);

  // Simulate stumble / hesitation timeout on card-0
  controller.giveUp("hesitation-timeout");

  const queue = controller.getQueue();
  // Queue had 8 cards [card-0, card-1, card-2, card-3, card-4, card-5, card-6, card-7]
  // card-0 was spliced 3 positions ahead of currentIndex (0 + 3 = index 3)
  assert.equal(queue[3].id, "card-0", "Failed card must be spliced exactly 3 slots ahead in review queue");
  assert.equal(queue[3]._stumbled, true);
});

test("D2. Sensory Stage Pacing Expiration: timer hitting zero transitions prompt to reveal without unhandled rejection", async () => {
  const cards = createMockCards(3);
  const mockAudio = new MockAudio();

  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    audio: mockAudio,
    queue: cards
  });

  let revealedMode = null;
  controller.addEventListener("card-revealed", (e) => {
    revealedMode = e.detail.mode;
  });

  controller.mountCard(cards[0]);
  assert.equal(controller.phase, "answering");

  // Trigger pacing timeout directly
  controller.handlePacingTimeout();

  assert.equal(controller.phase, "revealed");
  assert.equal(revealedMode, "pacing-timeout");
  assert.equal(mockAudio.played.includes("card-0"), true, "Audio should replay softly on reveal");
});

/* =========================================================================
   E. Pedagogical Mode Humanization & Deck Compatibility Tests
   ========================================================================= */

test("E1. Humanized Route Identifiers: user-facing labels eliminate developer jargon", () => {
  assert.equal(ROUTE_LABELS[Routes.REFLEX], "Drill");
  assert.equal(ROUTE_LABELS[Routes.CONTEXT_CLOZE], "Drill");
  assert.equal(ROUTE_LABELS[Routes.VARIABLE_CLOZE], "Drill");
  assert.equal(ROUTE_LABELS[Routes.SENSORY_FLASH], "Review");
  assert.equal(ROUTE_LABELS[Routes.STRICT_PRODUCTION], "Drill");
});

test("E2. Input capability is a property of the system, not the language (#43)", () => {
  for (const system of ["han", "kana", "zhuyin", "arabic-vocalised", "hebrew-vocalised"]) {
    assert.equal(isNativeInput(system), true, `${system} needs a composition/layout`);
  }
  for (const system of ["plain", "latin-diacritic", "pinyin", "ipa", "sentence", "audio"]) {
    assert.equal(isNativeInput(system), false, `${system} is typed on a Latin keyboard`);
  }
});

test("E3. Mode gating: only the modes a deck's systems allow are offered (#43)", () => {
  const values = (deck) => availableRoutes(deck).map((r) => r.value);
  const deckOf = (fields) => ({ name: "d", fields, defaultPair: { prompt: [fields[0].id], target: fields[fields.length - 1].id } });

  // Latin writing, meaning target: Speed Sprint and Audio Flashcards only.
  const french = deckOf([
    { id: "french", role: "writing", system: "latin-diacritic" },
    { id: "english", role: "meaning", system: "plain" }
  ]);
  assert.deepEqual(values(french), [Routes.REFLEX, Routes.SENSORY_FLASH]);
  assert.ok(!values(french).includes(Routes.STRICT_PRODUCTION), "a Latin deck must exclude Native Typing");
  assert.ok(!values(french).includes(Routes.CONTEXT_CLOZE), "a terms deck must exclude the cloze modes");

  // Native writing: adds Native Typing.
  const chinese = deckOf([
    { id: "hanzi", role: "writing", system: "han" },
    { id: "pinyin", role: "phonetic", system: "pinyin" },
    { id: "english", role: "meaning", system: "plain" }
  ]);
  assert.deepEqual(values(chinese), [Routes.REFLEX, Routes.SENSORY_FLASH, Routes.STRICT_PRODUCTION]);

  // A sentence field: adds the two cloze modes, no Native Typing.
  const sentences = deckOf([
    { id: "sentence", role: "writing", system: "sentence" },
    { id: "blank", role: "writing", system: "plain" }
  ]);
  assert.deepEqual(values(sentences), [Routes.REFLEX, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE, Routes.SENSORY_FLASH]);

  // Every route is described, available or not.
  assert.equal(routesForDeck(french).length, 5, "all five routes are described, with an available flag");
});

test("E5. An unavailable family carries a reason, not just absence (#43)", () => {
  const french = {
    name: "French",
    fields: [
      { id: "french", role: "writing", system: "latin-diacritic" },
      { id: "english", role: "meaning", system: "plain" }
    ],
    defaultPair: { prompt: ["french"], target: "english" }
  };
  const byValue = Object.fromEntries(routesForDeck(french).map((r) => [r.value, r]));

  const clozeLight = byValue[Routes.CONTEXT_CLOZE];
  const clozeGym = byValue[Routes.VARIABLE_CLOZE];
  assert.equal(clozeLight.available, false);
  assert.equal(clozeGym.available, false);
  assert.equal(typeof clozeLight.reason, "string");
  assert.ok(clozeLight.reason.length > 10, "the cloze reason is a real sentence");
  assert.equal(clozeLight.reason, clozeGym.reason, "the two cloze routes share one family reason");

  assert.equal(byValue[Routes.STRICT_PRODUCTION].available, false);
  assert.equal(typeof byValue[Routes.STRICT_PRODUCTION].reason, "string", "Native Typing carries a reason when unavailable");

  // Available routes carry no reason.
  assert.equal(byValue[Routes.REFLEX].available, true);
  assert.equal(byValue[Routes.REFLEX].reason, undefined);
  assert.equal(byValue[Routes.SENSORY_FLASH].reason, undefined);
});

test("E6. No language inference decides a route or input (#43)", () => {
  const src = readFileSync(new URL("../js/routes.js", import.meta.url), "utf8");
  assert.ok(!src.includes("isNativeTypingCompatible"), "routes.js must not name the legacy inference");
  assert.ok(!/deck\??\.lang\b/.test(src), "routes.js must not read deck.lang");
  assert.ok(!/deck\??\.romanization\b/.test(src), "routes.js must not read deck.romanization");
});

test("E7. A deck with no writing field gates on the prompt/target fields (#43)", () => {
  const nativeTarget = {
    fields: [
      { id: "en", role: "meaning", system: "plain" },
      { id: "target", role: "meaning", system: "han" }
    ],
    defaultPair: { prompt: ["en"], target: "target" }
  };
  assert.equal(deckCapabilities(nativeTarget).script, DeckScript.NATIVE, "a native target with no writing field still needs Native Typing");
  assert.ok(availableRoutes(nativeTarget).some((r) => r.value === Routes.STRICT_PRODUCTION));

  const latinTarget = {
    fields: [
      { id: "en", role: "meaning", system: "plain" },
      { id: "fr", role: "meaning", system: "latin-diacritic" }
    ],
    defaultPair: { prompt: ["en"], target: "fr" }
  };
  assert.equal(deckCapabilities(latinTarget).script, DeckScript.ROMANISED);
});

test("E4. Incompatible Route Switching Resilience: fallback to Speed Sprint on a non-native deck", async () => {
  const cards = createMockCards(3);
  const controller = new RouteController({
    defaultRoute: Routes.STRICT_PRODUCTION,
    queue: cards
  });

  assert.equal(controller.activeRoute, Routes.STRICT_PRODUCTION);

  // Simulate switching to a French deck while in Native Typing (mirrors app.js).
  const latinDeck = { lang: "fr", name: "French" };
  if (deckCapabilities(latinDeck).script !== DeckScript.NATIVE && controller.activeRoute === Routes.STRICT_PRODUCTION) {
    await controller.switchRoute(Routes.REFLEX);
  }

  assert.equal(controller.activeRoute, Routes.REFLEX, "Active route must fall back to Speed Sprint");
});

test("D3. Audio-first Auto-Advance: the stage hops to the next card on its own", async () => {
  const mockAudio = new MockAudio();
  const cards = createMockCards(3);
  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    audio: mockAudio,
    queue: cards
  });

  const advanced = [];
  let revealed = 0;
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));
  controller.addEventListener("card-revealed", () => revealed++);

  controller.mountCard(cards[0]);
  assert.deepEqual(advanced, [], "Nothing advances before the pacing countdown elapses");

  const startedAt = Date.now();
  controller.handlePacingTimeout();
  assert.equal(revealed, 1, "The answer reveals and the word is spoken");
  assert.deepEqual(mockAudio.history, ["play-card-0"]);

  await new Promise((r) => setTimeout(r, 900));
  assert.deepEqual(advanced, ["card-0"], "No tap needed: the finished utterance carries the loop on");
  assert.ok(Date.now() - startedAt >= 700, "The next card waits for the reinforcement beat");
  assert.equal(controller.phase, "answering", "The next card is already staged and waiting");
  controller.cancelTimers();
});

test("D4. Tap overrides the loop: reveal now, advance now, and no double advance", async () => {
  const mockAudio = new MockAudio();
  const cards = createMockCards(3);
  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    audio: mockAudio,
    queue: cards
  });

  const advanced = [];
  controller.addEventListener("advance", (e) => advanced.push(e.detail.card.id));

  controller.mountCard(cards[0]);
  controller.handleTapSurface(); // reveal
  assert.equal(controller.phase, "revealed");
  controller._lastTapTime = 0;
  controller.handleTapSurface(); // advance now
  assert.deepEqual(advanced, ["card-0"], "A tap during the reinforcement window advances immediately");
  assert.equal(controller.phase, "answering", "The next card is staged");

  await new Promise((r) => setTimeout(r, 800));
  assert.deepEqual(advanced, ["card-0"], "The cancelled auto-advance must not fire a second time");
  controller.cancelTimers();
});

/* =========================================================================
   F. Exposure Route Scoring (regression #25)
   ========================================================================= */

test("F1. Audio Flashcards banks no scored result (regression #25)", () => {
  const cards = createMockCards(3);
  const mockAudio = new MockAudio();
  const store = new Store();

  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    store,
    audio: mockAudio,
    queue: cards
  });

  controller.mountCard(cards[0]);
  controller.handlePacingTimeout();  // reveal via the pacing countdown
  controller.advanceCard(true, "tap");
  controller.advanceCard(true, "auto");

  assert.equal(store.session.attempts, 0, "An audio session must not add scored attempts");
  assert.equal(store.session.correct, 0, "Accuracy must be untouched");
  assert.equal(store.session.streak, 0, "Best streak must be untouched");
  assert.equal(Object.keys(store.state.progress).length, 0, "Mastery progress must be untouched");
  assert.equal(store.stumbleQueue.length, 0, "The audio route must not schedule stumbles");
  controller.cancelTimers();
});

test("F2. Scored routes still bank the correct answer (control for #25)", () => {
  const cards = createMockCards(3);
  const store = new Store();

  const controller = new RouteController({
    defaultRoute: Routes.REFLEX,
    store,
    queue: cards
  });

  controller.mountCard(cards[0]);
  controller.handleInput("answer0"); // final character matches target

  assert.equal(store.session.correct, 1, "Speed Sprint must still bank the correct answer");
  assert.equal(store.session.attempts, 1);
  assert.equal(store.session.streak, 1);
  controller.cancelTimers();
});

test("F3. Audio Flashcards records no scored miss either (regression #25)", () => {
  const cards = createMockCards(3);
  const mockAudio = new MockAudio();
  const store = new Store();

  const controller = new RouteController({
    defaultRoute: Routes.SENSORY_FLASH,
    store,
    audio: mockAudio,
    queue: cards
  });

  controller.mountCard(cards[0]);
  controller.giveUp("stumble");

  assert.equal(store.session.attempts, 0, "An audio miss must not be scored");
  assert.equal(store.session.streak, 0, "A miss must not reset a scored streak in the audio route");
  assert.equal(Object.keys(store.state.progress).length, 0, "A miss must not write mastery progress");
  controller.cancelTimers();
});

/* =========================================================================
   G. Deck capability from fields and systems (#43)
   ========================================================================= */

test("G1. Built-in decks offer the modes their systems allow (#43)", () => {
  const manifest = JSON.parse(readFileSync(new URL("../data/manifest.json", import.meta.url)));
  const expected = {
    "zh-hsk1": [Routes.REFLEX, Routes.SENSORY_FLASH, Routes.STRICT_PRODUCTION],
    "zh-radicals": [Routes.REFLEX, Routes.SENSORY_FLASH, Routes.STRICT_PRODUCTION],
    "fr-top500": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "fr-verbs": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "yo-core": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "fr-first-words": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "fr-grammar": [Routes.REFLEX, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE, Routes.SENSORY_FLASH],
    "fr-phrases": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "fr-sounds": [Routes.REFLEX, Routes.SENSORY_FLASH],
    "bilingual-cloze": [Routes.REFLEX, Routes.CONTEXT_CLOZE, Routes.VARIABLE_CLOZE, Routes.SENSORY_FLASH]
  };
  for (const entry of manifest.decks) {
    const deck = JSON.parse(readFileSync(new URL(`../${entry.file}`, import.meta.url)));
    assert.deepEqual(availableRoutes(deck).map((r) => r.value), expected[entry.id], entry.id);
  }
});

test("G2. deckCapabilities reads fields; a declared capabilities object is ignored (#43)", () => {
  const terms = {
    fields: [
      { id: "a", role: "writing", system: "plain" },
      { id: "b", role: "meaning", system: "plain" }
    ],
    defaultPair: { prompt: ["a"], target: "b" }
  };
  assert.equal(deckCapabilities(terms).content, DeckContent.TERMS);
  assert.equal(deckCapabilities(terms).script, DeckScript.ROMANISED);

  const sentences = {
    fields: [
      { id: "sentence", role: "writing", system: "sentence" },
      { id: "blank", role: "writing", system: "plain" }
    ],
    defaultPair: { prompt: ["sentence"], target: "blank" }
  };
  assert.equal(deckCapabilities(sentences).content, DeckContent.SENTENCES);

  // A stray declared capability is ignored.
  const declared = { ...terms, capabilities: { content: DeckContent.SENTENCES, script: DeckScript.NATIVE } };
  assert.equal(deckCapabilities(declared).content, DeckContent.TERMS);
  assert.equal(deckCapabilities(declared).script, DeckScript.ROMANISED);

  // Defaults when nothing is declared.
  const bare = deckCapabilities({});
  assert.equal(bare.audio, true);
  assert.equal(bare.strictness, "standard");
  assert.equal(bare.script, DeckScript.ROMANISED);
  assert.equal(bare.content, DeckContent.TERMS);
});

test("G3. Capability follows the deck's fields, live (#43)", () => {
  const store = new Store();
  const han = store.getDeck(store.createDeck({
    name: "Han",
    fields: [
      { id: "hanzi", role: "writing", system: "han" },
      { id: "pinyin", role: "phonetic", system: "pinyin" }
    ],
    defaultPair: { prompt: ["hanzi"], target: "pinyin" },
    speechField: "hanzi",
    cards: [{ id: "c1", group: "G", unit: "U", values: { hanzi: "我", pinyin: "wo3" } }]
  }));
  assert.equal(deckCapabilities(han).script, DeckScript.NATIVE);

  const fr = store.getDeck(store.createDeck({
    name: "Fr",
    fields: [
      { id: "fr", role: "writing", system: "latin-diacritic" },
      { id: "en", role: "meaning", system: "plain" }
    ],
    defaultPair: { prompt: ["fr"], target: "en" },
    speechField: "fr",
    cards: [{ id: "c1", group: "G", unit: "U", values: { fr: "un", en: "one" } }]
  }));
  assert.equal(deckCapabilities(fr).script, DeckScript.ROMANISED);
});

test("#28 ROUTE_BLURBS covers every route with a description and a scored/exposure tag", () => {
  for (const value of Object.values(Routes)) {
    const blurb = ROUTE_BLURBS[value];
    assert.ok(blurb, `missing blurb for ${value}`);
    assert.ok(typeof blurb.text === "string" && blurb.text.length > 0, `empty description for ${value}`);
    assert.ok(["scored", "exposure"].includes(blurb.tag), `bad tag for ${value}`);
    assert.ok(ROUTE_TAG_LABELS[blurb.tag], `missing tag label for ${blurb.tag}`);
  }
  assert.equal(ROUTE_BLURBS[Routes.SENSORY_FLASH].tag, "exposure", "Audio Flashcards is exposure, not scored");
  assert.equal(ROUTE_BLURBS[Routes.REFLEX].tag, "scored");
});
