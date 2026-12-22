import { test } from "node:test";
import assert from "node:assert/strict";
import { AudioController, toSpokenLocale, normalizeVoiceTag, SLOW_SPEECH_RATE } from "../js/audio.js";
import { isSameOriginMediaPath } from "../js/media-store.js";
import { detectLanguage } from "../js/cloze.js";

// Helper to create mock cards
function createMockCards(count = 10) {
  return Array.from({ length: count }, (_, i) => ({
    id: `card-${i}`,
    prompt: `Word ${i}`,
    answer: `answer ${i}`,
    audio: `https://example.com/audio-${i}.mp3`
  }));
}

// Mock Web Audio Context
class MockAudioContext {
  constructor(initialState = "suspended") {
    this.state = initialState;
    this.destination = {};
  }

  async resume() {
    this.state = "running";
    return undefined;
  }

  createBufferSource() {
    const source = {
      buffer: null,
      connect() {},
      disconnect() {},
      start() {},
      stop() {
        if (typeof this.onended === "function") {
          this.onended();
        }
      },
      onended: null
    };
    return source;
  }
}

test("audio.js: lookahead queue accuracy loads exactly cards N+1, N+2, and N+3", async () => {
  const cards = createMockCards(10);
  const mockFetchAudio = async (card) => ({ id: card.id, duration: 1.0 });

  const controller = new AudioController({
    audioContext: new MockAudioContext("running"),
    fetchAudio: mockFetchAudio,
    autoUnlock: false
  });

  // Mount card index 2 (card-2)
  await controller.preloadQueue(cards, 2);

  // Lookahead queue should contain exactly card-3, card-4, card-5
  const lookahead = controller.getLookaheadQueue();
  assert.deepEqual(lookahead, ["card-3", "card-4", "card-5"]);

  assert.ok(controller.isBuffered("card-3"));
  assert.ok(controller.isBuffered("card-4"));
  assert.ok(controller.isBuffered("card-5"));
  assert.ok(!controller.isBuffered("card-6"));
  assert.ok(!controller.isBuffered("card-1"));

  // Now advance to card index 3 (card-3)
  await controller.preloadQueue(cards, 3);
  assert.deepEqual(controller.getLookaheadQueue(), ["card-4", "card-5", "card-6"]);
  assert.ok(controller.isBuffered("card-4"));
  assert.ok(controller.isBuffered("card-5"));
  assert.ok(controller.isBuffered("card-6"));
  // card-2 should be evicted from bufferMap to prevent memory leaks
  assert.ok(!controller.isBuffered("card-2"), "card-2 should be evicted to prevent memory leak");
});

test("audio.js: early cutoff termination cleanly aborts audio playback without unhandled rejection", async () => {
  const cards = createMockCards(5);
  const mockCtx = new MockAudioContext("running");
  const controller = new AudioController({
    audioContext: mockCtx,
    fetchAudio: async (c) => ({ id: c.id, duration: 2.0 }),
    autoUnlock: false
  });

  await controller.preloadQueue(cards, 0);

  // Trigger playCurrent() on card-0
  let playPromiseFinished = false;
  let playResult = null;

  const playPromise = controller.playCurrent(cards[0]).then((res) => {
    playPromiseFinished = true;
    playResult = res;
    return res;
  });

  // Immediately advance within 50ms (simulated at 20ms)
  await new Promise((r) => setTimeout(r, 20));
  controller.stopAll();

  // Await play promise to verify clean resolution and no unhandled rejections
  const res = await playPromise;
  assert.ok(playPromiseFinished, "Playback promise should resolve when aborted early");
  assert.equal(res.status, "aborted", "Status should be aborted");
});

test("audio.js: autoplay policy recovery transitions suspended context to running on interaction", async () => {
  const mockCtx = new MockAudioContext("suspended");

  // Mock EventTarget for simulated interaction
  const listeners = new Map();
  const mockEventTarget = {
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    removeEventListener(evt, fn) {
      if (listeners.has(evt)) {
        listeners.set(
          evt,
          listeners.get(evt).filter((f) => f !== fn)
        );
      }
    },
    async dispatchSimulatedEvent(evt) {
      const fns = listeners.get(evt) || [];
      for (const fn of fns) {
        await fn();
      }
    }
  };

  const controller = new AudioController({
    audioContext: mockCtx,
    eventTarget: mockEventTarget,
    autoUnlock: true
  });

  assert.equal(mockCtx.state, "suspended", "Should begin in suspended state");

  // Dispatch a simulated touch/click event
  await mockEventTarget.dispatchSimulatedEvent("click");

  assert.equal(mockCtx.state, "running", "Context state should transition to running");
});

test("audio.js: audio buffer retention keeps stumble-recycled cards in memory until cleared", async () => {
  const cards = createMockCards(10);
  const mockFetchAudio = async (card) => ({ id: card.id, duration: 1.0 });

  const controller = new AudioController({
    audioContext: new MockAudioContext("running"),
    fetchAudio: mockFetchAudio,
    autoUnlock: false
  });

  // Stage card index 0 -> preloads lookahead [card-1, card-2, card-3]
  await controller.preloadQueue(cards, 0);
  assert.ok(controller.isBuffered("card-1"));
  assert.ok(controller.isBuffered("card-2"));
  assert.ok(controller.isBuffered("card-3"));

  // Simulate card-1 stumbling: mark it retained in stumble queue
  controller.retainStumbled(cards[1]);
  assert.equal(controller.isStumbledRetained("card-1"), true);

  // Advance far beyond the 3-card lookahead window to index 5 (lookahead: card-6, card-7, card-8)
  await controller.preloadQueue(cards, 5);

  // Verify normal cards (card-0, card-2, card-3, card-4) are evicted
  assert.ok(!controller.isBuffered("card-0"), "card-0 should be evicted");
  assert.ok(!controller.isBuffered("card-2"), "card-2 should be evicted");
  assert.ok(!controller.isBuffered("card-3"), "card-3 should be evicted");

  // Verify stumbled card-1 REMAINS buffered despite being far outside the lookahead window
  assert.ok(controller.isBuffered("card-1"), "Stumbled card-1 must remain buffered until cleared");

  // Stumbled card in options.stumbleQueue is automatically retained and pre-decoded
  const externalStumbleCard = { id: "stumble-card-99", audio: "https://example.com/stumble.mp3" };
  await controller.preloadQueue(cards, 5, { stumbleQueue: [externalStumbleCard] });
  assert.ok(controller.isBuffered("stumble-card-99"), "Card in stumbleQueue must be preloaded and retained");

  // Now clear stumble retention on card-1 and external stumble card (e.g. answered correctly)
  controller.clearStumbled("card-1");
  controller.clearStumbled("stumble-card-99");
  assert.equal(controller.isStumbledRetained("card-1"), false);
  assert.equal(controller.isStumbledRetained("stumble-card-99"), false);

  // Trigger preloadQueue again: cleared cards must now be cleanly evicted
  await controller.preloadQueue(cards, 5);
  assert.ok(!controller.isBuffered("card-1"), "card-1 should be evicted after being cleared");
  assert.ok(!controller.isBuffered("stumble-card-99"), "stumble-card-99 should be evicted after being cleared");
});


test("audio.js: speech speaks the drilled word, never the translated answer", async () => {
  const spoken = [];
  class MockSpeechSynthesis {
    speak(u) {
      spoken.push({ text: u.text, lang: u.lang });
      setTimeout(() => u.onend?.(), 5);
    }
    cancel() {}
  }
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = "";
    }
  }

  const controller = new AudioController({
    speechSynthesis: new MockSpeechSynthesis(),
    SpeechSynthesisUtterance: MockUtterance,
    autoUnlock: false
  });
  controller.setSpeechLang("zh-CN");

  // A card whose answer is romanisation: "wo3" must never be handed to TTS.
  const withSpeech = { id: "zh-1", prompt: "我", answer: "wo3", answers: ["wo3"], speech: "我" };
  assert.equal((await controller.playCurrent(withSpeech)).mode, "speech");
  assert.equal(spoken[0].text, "我");
  assert.equal(spoken[0].lang, "zh-CN");

  const plain = { id: "zh-2", prompt: "你", answer: "ni3", answers: ["ni3"] };
  assert.equal((await controller.playCurrent(plain)).mode, "speech");
  assert.equal(spoken[1].text, "你", "the prompt is spoken when no explicit speech text is set");
  assert.equal(spoken[1].lang, "zh-CN", "the controller's speech language applies when the card carries none");
});

test("#65 script tags map to spoken locales and every other tag passes through", () => {
  assert.equal(toSpokenLocale("zh-Hans"), "zh-CN");
  assert.equal(toSpokenLocale("zh-Hant"), "zh-TW");
  assert.equal(toSpokenLocale("zh-hant"), "zh-TW", "the map is case-insensitive");
  assert.equal(toSpokenLocale("fr-FR"), "fr-FR", "an unmapped tag is unchanged");
  assert.equal(toSpokenLocale("zh-Hans-CN"), "zh-Hans-CN", "only the exact script tags are remapped");
  assert.equal(toSpokenLocale(""), "");
  assert.equal(toSpokenLocale(undefined), "");
});

// A speech synthesizer mock exposing a voice list and a fireable `voiceschanged`.
class MockVoiceSynthesis {
  constructor(voices = []) {
    this.voices = voices;
    this._listeners = new Map();
    this.spoken = [];
  }
  getVoices() {
    return this.voices;
  }
  addEventListener(evt, fn) {
    if (!this._listeners.has(evt)) this._listeners.set(evt, []);
    this._listeners.get(evt).push(fn);
  }
  removeEventListener(evt, fn) {
    if (this._listeners.has(evt)) {
      this._listeners.set(evt, this._listeners.get(evt).filter((f) => f !== fn));
    }
  }
  fire(evt) {
    for (const fn of this._listeners.get(evt) || []) fn();
  }
  speak(u) {
    this.spoken.push({ text: u.text, lang: u.lang, voice: u.voice, rate: u.rate });
    setTimeout(() => u.onend?.(), 5);
  }
  cancel() {}
}

class MockVoiceUtterance {
  constructor(text) {
    this.text = text;
    this.lang = "";
    this.voice = null;
    this.rate = 1;
  }
}

test("#65 speech maps zh-Hans to a zh-CN voice and caches, re-resolving on voiceschanged", async () => {
  const zhVoice = { name: "Chinese (Mainland)", lang: "zh-CN" };
  const enVoice = { name: "English (US)", lang: "en-US", default: true };
  const synth = new MockVoiceSynthesis([enVoice]);

  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  const card = { id: "m1", prompt: "我", answer: "wo3", speech: "我", lang: "zh-Hans" };

  // The zh-CN voice is not loaded yet: the choice falls back, then is cached.
  const first = await controller.playCurrent(card);
  assert.equal(first.mode, "speech");
  assert.equal(synth.spoken[0].lang, "zh-CN", "no match yet keeps the spoken locale");
  assert.equal(synth.spoken[0].voice, null, "no match yet sets no voice, never a wrong one");

  // The browser reports voices; `voiceschanged` must clear the cache.
  synth.voices = [enVoice, zhVoice];
  synth.fire("voiceschanged");

  const second = await controller.playCurrent(card);
  assert.equal(second.mode, "speech");
  assert.equal(synth.spoken[1].lang, "zh-CN", "zh-Hans maps to the spoken locale zh-CN");
  assert.equal(synth.spoken[1].voice, zhVoice, "the matching zh-CN voice is chosen and set on the utterance");
  assert.equal(synth.spoken[1].text, "我", "the deck's own speech text is unchanged");
});

test("#65 no voices keeps the locale, and the base language beats a regional prefix", async () => {
  // No voices at all: the card still speaks with the full locale, no voice set.
  const empty = new MockVoiceSynthesis([]);
  const silentVoices = new AudioController({
    speechSynthesis: empty,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });
  const first = await silentVoices.playCurrent({ id: "e1", prompt: "我", speech: "我", lang: "zh-Hans" });
  assert.equal(first.mode, "speech");
  assert.equal(empty.spoken[0].lang, "zh-CN", "with no voices the spoken locale is kept");
  assert.equal(empty.spoken[0].voice, null, "no voice is set, so the browser default speaks");

  // Precedence: a voice exactly at the base language beats a regional prefix.
  const enVoice = { name: "English (US)", lang: "en-US", default: true };
  const baseVoice = { name: "Chinese", lang: "zh" };
  const regionalVoice = { name: "Chinese (HK)", lang: "zh-HK" };
  const synth = new MockVoiceSynthesis([enVoice, regionalVoice, baseVoice]);
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });
  await controller.playCurrent({ id: "p1", prompt: "我", speech: "我", lang: "zh-Hans" });
  assert.equal(synth.spoken[0].voice, baseVoice, "base language chosen before a prefix match");
  assert.equal(synth.spoken[0].lang, "zh-CN");
});

test("#65/#70 no matching voice leaves the voice unset instead of forcing an unrelated default", async () => {
  const enVoice = { name: "English (US)", lang: "en-US", default: true };
  const synth = new MockVoiceSynthesis([enVoice]);

  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  const card = { id: "n1", prompt: "我", speech: "我", lang: "zh-Hans" };
  const res = await controller.playCurrent(card);

  assert.equal(res.mode, "speech", "the card is still spoken, not silenced");
  assert.equal(res.status, "finished");
  assert.equal(synth.spoken[0].lang, "zh-CN", "the spoken locale is kept when no voice matches");
  assert.equal(
    synth.spoken[0].voice,
    null,
    "no voice is set, so an unrelated default is never forced (the Android-silence bug)"
  );
});

test("#70 normalizeVoiceTag folds Android Google TTS tags onto desktop BCP-47", () => {
  assert.equal(normalizeVoiceTag("zh_CN_#Hans"), "zh-cn");
  assert.equal(normalizeVoiceTag("zh_TW_#Hant"), "zh-tw");
  assert.equal(normalizeVoiceTag("en_AU"), "en-au");
  assert.equal(normalizeVoiceTag("pt_PT"), "pt-pt");
  assert.equal(normalizeVoiceTag("zh-CN"), "zh-cn");
  assert.equal(normalizeVoiceTag("EN-us"), "en-us", "case is folded");
  assert.equal(normalizeVoiceTag(""), "");
});

test("#70 Android Google TTS tags (underscore + script) resolve to the matching voice", async () => {
  // The real list Tope's Pixel reports: underscore tags with a #script suffix
  // and an unrelated default (Assamese).
  const voices = [
    { name: "Assamese India", lang: "as_IN", default: true },
    { name: "English Australia", lang: "en_AU" },
    { name: "French Canada", lang: "fr_CA" },
    { name: "Chinese China", lang: "zh_CN_#Hans" }
  ];
  const synth = new MockVoiceSynthesis(voices);
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  // zh-Hans -> spoken locale zh-CN now matches the underscore + #script tag.
  await controller.playCurrent({ id: "zh-1", prompt: "我", speech: "我", lang: "zh-Hans" });
  assert.equal(synth.spoken[0].voice, voices[3], "zh_CN_#Hans is matched, not the Assamese default");
  assert.equal(synth.spoken[0].lang, "zh-CN");

  // en -> the region-prefixed en_AU voice.
  await controller.playCurrent({ id: "en-1", prompt: "hello", speech: "hello", lang: "en" });
  assert.equal(synth.spoken[1].voice, voices[1], "en_AU is matched for en");
  assert.equal(synth.spoken[1].lang, "en");

  // fr -> fr_CA.
  await controller.playCurrent({ id: "fr-1", prompt: "et", speech: "et", lang: "fr" });
  assert.equal(synth.spoken[2].voice, voices[2], "fr_CA is matched for fr");
  assert.equal(synth.spoken[2].lang, "fr");

  // A language with no installed voice: the unrelated default must not be forced.
  await controller.playCurrent({ id: "yo-1", prompt: "Ẹ", speech: "Ẹ", lang: "yo" });
  assert.equal(synth.spoken[3].voice, null, "with no yo voice, no unrelated voice is forced");
  assert.equal(synth.spoken[3].lang, "yo");
});

test("#70 _resolveSpeech is safe with an empty or missing locale (never throws, no voice)", async () => {
  const synth = new MockVoiceSynthesis([{ name: "English", lang: "en-US", default: true }]);
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  // Nothing matches an empty or absent locale: no voice is chosen, and the
  // guarded prefix match does not throw. (Unreachable from the app, where a
  // locale is always resolved, but the guard is documented here.)
  assert.deepEqual(controller._resolveSpeech(""), { voice: null, lang: "" });
  assert.deepEqual(controller._resolveSpeech(null), { voice: null, lang: null });
  assert.deepEqual(controller._resolveSpeech(undefined), { voice: null, lang: undefined });
});

test("#66 detectLanguage maps a string's script to a spoken-language tag", () => {
  assert.equal(detectLanguage("我"), "zh", "Han → zh");
  assert.equal(detectLanguage("こんにちは"), "ja", "kana → ja");
  assert.equal(detectLanguage("안녕하세요"), "ko", "hangul → ko");
  assert.equal(detectLanguage("привет"), "ru", "Cyrillic → ru");
  assert.equal(detectLanguage("γειά"), "el", "Greek → el");
  assert.equal(detectLanguage("مرحبا"), "ar", "Arabic → ar");
  assert.equal(detectLanguage("שלום"), "he", "Hebrew → he");
  assert.equal(detectLanguage("नमस्ते"), "hi", "Devanagari → hi");
  assert.equal(detectLanguage("สวัสดี"), "th", "Thai → th");
  assert.equal(detectLanguage("hello"), "en", "Latin falls back to the default");
  assert.equal(detectLanguage(""), "en", "empty falls back to the default");
  assert.equal(detectLanguage("hello", "fr"), "fr", "an explicit fallback is honoured");
  assert.equal(detectLanguage("漢字 and かな"), "ja", "kana wins over Han");
});

test("#66 speech detects the language only when nothing declares one", async () => {
  const synth = new MockVoiceSynthesis([]); // no voices: the resolved lang is kept
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  // No card or deck language: Cyrillic picks ru and the spoken text is unchanged.
  await controller.playCurrent({ id: "ru-1", prompt: "привет", speech: "привет" });
  assert.equal(synth.spoken[0].lang, "ru", "a Cyrillic string with no language → ru");
  assert.equal(synth.spoken[0].text, "привет", "detection never changes the spoken text");

  // A CJK string with no language → zh.
  await controller.playCurrent({ id: "zh-1", prompt: "我", speech: "我" });
  assert.equal(synth.spoken[1].lang, "zh", "a CJK string with no language → zh");

  // Latin text with no language falls back to the default.
  await controller.playCurrent({ id: "en-1", prompt: "hello", speech: "hello" });
  assert.equal(synth.spoken[2].lang, "en", "Latin with no language falls back to the default");

  // A card's declared language always wins, even when the text is CJK.
  await controller.playCurrent({ id: "fr-1", prompt: "我", speech: "我", lang: "fr" });
  assert.equal(synth.spoken[3].lang, "fr", "a declared card language is never overridden");

  // The card's answerLang is also part of the declared chain, before detection.
  await controller.playCurrent({ id: "ans-1", prompt: "привет", speech: "привет", answerLang: "uk" });
  assert.equal(synth.spoken[4].lang, "uk", "the card's answerLang beats detection");

  // The deck's language (speechLang) also wins over detection.
  controller.setSpeechLang("de");
  await controller.playCurrent({ id: "de-1", prompt: "привет", speech: "привет" });
  assert.equal(synth.spoken[5].lang, "de", "the deck language beats detection");
});

test("#67 slow speech slows every utterance, and off restores the normal rate", async () => {
  const synth = new MockVoiceSynthesis([]);
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  assert.equal(controller.getSpeechRate(), 1, "the default rate is normal");
  assert.equal(SLOW_SPEECH_RATE, 0.7, "the slow rate is 0.7");

  // Slow on: both the drill (mount) and the "Speak cards aloud" reveal path slow.
  controller.setSpeechRate(SLOW_SPEECH_RATE);
  await controller.playCurrent({ id: "s-mount", prompt: "привет", speech: "привет" }, "mount");
  await controller.playCurrent({ id: "s-reveal", prompt: "我", speech: "我" }, "reveal");
  assert.equal(synth.spoken[0].rate, SLOW_SPEECH_RATE, "the drill path is slowed");
  assert.equal(synth.spoken[1].rate, SLOW_SPEECH_RATE, "the reveal path is slowed");

  // Off: the normal rate returns.
  controller.setSpeechRate(1);
  await controller.playCurrent({ id: "n-1", prompt: "привет", speech: "привет" });
  assert.equal(synth.spoken[2].rate, 1, "off uses the normal rate");

  // A bad or zero rate never freezes speech.
  controller.setSpeechRate(0);
  assert.equal(controller.getSpeechRate(), 1, "a zero rate falls back to normal");
  controller.setSpeechRate("nonsense");
  assert.equal(controller.getSpeechRate(), 1, "an invalid rate falls back to normal");

  // The rate can be injected at construction, and is validated the same way.
  const slowByOption = new AudioController({
    speechSynthesis: new MockVoiceSynthesis([]),
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false,
    speechRate: SLOW_SPEECH_RATE
  });
  assert.equal(slowByOption.getSpeechRate(), SLOW_SPEECH_RATE, "an injected slow rate is kept");
  const badByOption = new AudioController({
    speechSynthesis: new MockVoiceSynthesis([]),
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false,
    speechRate: "nonsense"
  });
  assert.equal(badByOption.getSpeechRate(), 1, "an invalid injected rate falls back to normal");
});

test("#70 speech is reached even when the AudioContext resume never resolves", async () => {
  class HangingContext {
    constructor() {
      this.state = "suspended";
      this.destination = {};
    }
    resume() {
      return new Promise(() => {}); // never settles, like a parked autoplay context
    }
    createBufferSource() {
      throw new Error("no buffer in this test");
    }
  }

  const synth = new MockVoiceSynthesis([]);
  const controller = new AudioController({
    audioContext: new HangingContext(),
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  const card = { id: "hang-1", prompt: "我", speech: "我", lang: "zh-Hans" };
  // Guard with a race so a pre-fix hang fails the assert instead of the suite.
  const res = await Promise.race([
    controller.playCurrent(card),
    new Promise((r) => setTimeout(() => r({ mode: "TIMEOUT" }), 1000))
  ]);

  assert.equal(res.mode, "speech", "a never-settling AudioContext must not block speech");
  assert.equal(synth.spoken.length, 1, "the card is spoken without the context");
  assert.equal(synth.spoken[0].text, "我");
  assert.equal(synth.spoken[0].lang, "zh-CN");
});

test("#70 an idle synthesizer is not cancelled, and a needed cancel precedes the utterance", async () => {
  const events = [];
  class CountingSynth {
    constructor() {
      this.speaking = false;
      this.pending = false;
      this.spoken = [];
    }
    getVoices() {
      return [];
    }
    addEventListener() {}
    speak(u) {
      events.push(`speak:${u.text}`);
      this.spoken.push({ text: u.text, lang: u.lang });
      setTimeout(() => u.onend?.(), 5);
    }
    cancel() {
      events.push("cancel");
      this.speaking = false;
      this.pending = false;
    }
  }

  const synth = new CountingSynth();
  const controller = new AudioController({
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  // Nothing is playing: playing a card must not cancel first (the Android drop).
  const idle = await controller.playCurrent({ id: "idle-1", prompt: "hi", speech: "hi", lang: "en" });
  assert.equal(idle.mode, "speech");
  assert.deepEqual(events, ["speak:hi"], "an idle synthesizer is not cancelled before speaking");

  // A live utterance: stopAll cancels, and the new utterance is queued after it.
  synth.speaking = true;
  events.length = 0;
  const busy = await controller.playCurrent({ id: "busy-1", prompt: "yo", speech: "yo", lang: "en" });
  assert.equal(busy.mode, "speech");
  assert.deepEqual(events, ["cancel", "speak:yo"], "a busy synthesizer is cancelled, then the utterance speaks");
});

test("#70 resumeContext is bounded, and a buffered card falls back to speech", async () => {
  class HangingContext {
    constructor() {
      this.state = "suspended";
      this.destination = {};
    }
    resume() {
      return new Promise(() => {});
    }
    createBufferSource() {
      throw new Error("the context never started");
    }
  }

  const synth = new MockVoiceSynthesis([]);
  const controller = new AudioController({
    audioContext: new HangingContext(),
    fetchAudio: async (card) => ({ id: card.id }),
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockVoiceUtterance,
    autoUnlock: false
  });

  // resumeContext returns instead of hanging on the pending resume().
  const started = Date.now();
  const state = await controller.resumeContext();
  assert.equal(state, "suspended", "the unstarted context is reported suspended");
  assert.ok(Date.now() - started < 2000, "resumeContext is bounded");

  // A card with a buffer whose context cannot start still falls back to speech.
  const card = { id: "buf-1", prompt: "hi", answer: "hi", audio: "https://example.com/a.mp3", lang: "en" };
  const res = await controller.playCurrent(card);
  assert.equal(res.mode, "speech", "a dead Web Audio context falls back to speech");
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, "hi");
});


/* (#87) A deck can carry its own clip files: an audio-field value that is a
 * same-origin relative path is fetched and played, without touching the
 * media-id path or fetching anything external. */

/** A running AudioContext that decodes and ends a source promptly. */
class DecodingAudioContext {
  constructor() { this.state = "running"; this.destination = {}; }
  async resume() { this.state = "running"; }
  decodeAudioData() { return Promise.resolve({ duration: 0.5 }); }
  createBufferSource() {
    const source = { buffer: null, connect() {}, disconnect() {}, stop() {}, onended: null };
    source.start = () => { if (typeof source.onended === "function") queueMicrotask(() => source.onended()); };
    return source;
  }
}

test("#87 isSameOriginClipPath accepts relative paths and refuses everything else", () => {
  assert.equal(isSameOriginMediaPath("sounds/sh.m4a"), true);
  assert.equal(isSameOriginMediaPath("./sounds/a.m4a"), true);
  assert.equal(isSameOriginMediaPath(" sounds/sh.m4a "), true, "a whitespace-padded path is still a path");
  assert.equal(isSameOriginMediaPath("m_" + "a".repeat(32)), false, "a media id is not a path");
  assert.equal(isSameOriginMediaPath("https://evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("http://evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("//evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("data:audio/wav;base64,AAAA"), false);
  assert.equal(isSameOriginMediaPath("blob:https://evil.example/x"), false);
  // WHATWG URL treats `\` like `/` for special schemes, and fetch() strips tabs
  // and C0 controls — none of these may slip through to a cross-origin fetch.
  assert.equal(isSameOriginMediaPath("\\\\evil.example/x.mp3"), false, "backslash authority");
  assert.equal(isSameOriginMediaPath("/\\evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("\\/evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("ht\ttps://evil.example/x.mp3"), false, "embedded tab");
  assert.equal(isSameOriginMediaPath("/\t/evil.example/x.mp3"), false);
  assert.equal(isSameOriginMediaPath("\u0001https://evil.example/x.mp3"), false, "leading C0 control");
  // Non-strings are refused rather than coerced into paths.
  assert.equal(isSameOriginMediaPath(123), false);
  assert.equal(isSameOriginMediaPath(true), false);
  assert.equal(isSameOriginMediaPath({}), false);
  assert.equal(isSameOriginMediaPath(""), false);
  assert.equal(isSameOriginMediaPath(null), false);
});

test("#87 a deck clip path is fetched and decoded; a media id is resolved, never fetched", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) }; };
  try {
    const controller = new AudioController({
      audioContext: new DecodingAudioContext(),
      mediaResolver: async (card) => (String(card.media).startsWith("m_") ? new ArrayBuffer(16) : null),
      autoUnlock: false
    });

    const clip = await controller.fetchAudio({ id: "c1", media: "sounds/sh.m4a" });
    assert.ok(clip, "the clip path is decoded");
    assert.deepEqual(calls, ["sounds/sh.m4a"], "the clip path is fetched exactly once");

    calls.length = 0;
    const resolved = await controller.fetchAudio({ id: "c2", media: "m_" + "a".repeat(32) });
    assert.ok(resolved, "the media id resolves through the mediaResolver");
    assert.deepEqual(calls, [], "a media id is never fetched as a URL");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("#87 an absolute, protocol-relative or data URL is never fetched", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const controller = new AudioController({
      audioContext: new DecodingAudioContext(),
      mediaResolver: async () => null,
      autoUnlock: false
    });
    for (const value of ["https://evil.example/x.mp3", "http://evil.example/x.mp3", "//evil.example/x.mp3", "data:audio/wav;base64,AAAA"]) {
      const buf = await controller.fetchAudio({ id: "x", media: value });
      assert.equal(buf, null, `${value} is refused`);
    }
    assert.deepEqual(calls, [], "nothing external is fetched");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("#87 a clip card plays through the Web Audio tier and does not speak", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) });
  try {
    const synth = new MockVoiceSynthesis([{ name: "English", lang: "en-US", default: true }]);
    const controller = new AudioController({
      audioContext: new DecodingAudioContext(),
      speechSynthesis: synth,
      SpeechSynthesisUtterance: MockVoiceUtterance,
      mediaResolver: async () => null,
      autoplay: "reveal",
      autoUnlock: false
    });
    const res = await controller.playCurrent(
      { id: "s1", prompt: "sh", answer: "ship", speech: "ship", media: "sounds/sh.m4a", lang: "en" },
      "reveal"
    );
    assert.equal(res.mode, "webaudio", "the clip plays through the Web Audio tier");
    assert.equal(synth.spoken.length, 0, "speech is not used when the clip plays");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("#87 a missing or failed clip falls back to speech, never a stray fetch", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }; };
  try {
    const make = (mediaResolver) => {
      const synth = new MockVoiceSynthesis([]);
      const controller = new AudioController({
        audioContext: new DecodingAudioContext(),
        speechSynthesis: synth,
        SpeechSynthesisUtterance: MockVoiceUtterance,
        mediaResolver,
        autoplay: "reveal",
        autoUnlock: false
      });
      return { controller, synth };
    };

    // Unresolved media id: the resolver returns null, so nothing is fetched as a URL.
    let { controller, synth } = make(async () => null);
    let res = await controller.playCurrent({ id: "a", prompt: "sh", speech: "ship", media: "m_" + "a".repeat(32), lang: "en" }, "reveal");
    assert.equal(res.mode, "speech", "an unresolved media id speaks");
    assert.deepEqual(calls, [], "a media id is never fetched as a URL");

    // A valid relative path whose fetch fails (404) speaks; no crash.
    calls.length = 0;
    ({ controller, synth } = make(async () => null));
    res = await controller.playCurrent({ id: "b", prompt: "sh", speech: "ship", media: "sounds/missing.wav", lang: "en" }, "reveal");
    assert.equal(res.mode, "speech", "a failed clip fetch speaks");
    assert.deepEqual(calls, ["sounds/missing.wav"], "the clip path is attempted once");
    assert.equal(synth.spoken.length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("#87 a card with no audio value speaks and never fetches", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const synth = new MockVoiceSynthesis([]);
    const controller = new AudioController({
      audioContext: new DecodingAudioContext(),
      speechSynthesis: synth,
      SpeechSynthesisUtterance: MockVoiceUtterance,
      mediaResolver: async () => null,
      autoplay: "reveal",
      autoUnlock: false
    });
    const res = await controller.playCurrent({ id: "plain", prompt: "sh", answer: "ship", speech: "ship", lang: "en" }, "reveal");
    assert.equal(res.mode, "speech");
    assert.equal(synth.spoken.length, 1);
    assert.deepEqual(calls, [], "nothing is fetched without an audio value");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("#87 an external clip URL in a card speaks and is never fetched", async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  try {
    const synth = new MockVoiceSynthesis([]);
    const controller = new AudioController({
      audioContext: new DecodingAudioContext(),
      speechSynthesis: synth,
      SpeechSynthesisUtterance: MockVoiceUtterance,
      mediaResolver: async () => null,
      autoplay: "reveal",
      autoUnlock: false
    });
    for (const value of ["https://evil.example/x.mp3", "http://evil.example/x.mp3", "//evil.example/x.mp3", "\\\\evil.example/x.mp3"]) {
      const res = await controller.playCurrent({ id: "e", prompt: "sh", speech: "ship", media: value, lang: "en" }, "reveal");
      assert.equal(res.mode, "speech", `${value} falls back to speech`);
    }
    assert.deepEqual(calls, [], "no external URL is fetched");
  } finally {
    globalThis.fetch = realFetch;
  }
});
