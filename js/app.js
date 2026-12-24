/**
 * js/app.js — binds the UI to the store and drill engine.
 */

import { Store, unitKey, cardView, roleOptionsFor, deckForExport } from "./state.js";
import { RecallEngine } from "./engine.js";
import { modesForDeck, isNativeInput } from "./normalizer.js";
import { parseTSV, parseDeckTSV, readJSONFile, downloadJSON } from "./importer.js";
import { GitHubSync } from "./github-sync.js";
import { CloudSync } from "./cloud-sync.js";
import { MediaStore, isMediaId, isSameOriginMediaPath } from "./media-store.js";
import { AudioController, AutoplaySettings, SLOW_SPEECH_RATE } from "./audio.js";
import { renderCloze, renderClozeGap } from "./cloze.js";
import { reviewPacingMs } from "./review-pacing.js";
import { Routes, RouteController, ROUTE_LABELS, ROUTE_BLURBS, ROUTE_TAG_LABELS, MODES, modeForRoute, routesForDeck, availableRoutes, deckCapabilities, DeckContent } from "./routes.js";
import { ThemeEngine } from "../vendor/ui-themes/js/theme-engine.js";
import { mountAppearance } from "../vendor/ui-themes/js/appearance.js";



const RTL = new Set(["ar", "he", "fa", "ur", "yi", "ps"]);
const LANGS = [
  ["", "Other / mixed"], ["ar", "Arabic"], ["zh", "Chinese"], ["nl", "Dutch"], ["en", "English"],
  ["fr", "French"], ["de", "German"], ["el", "Greek"], ["he", "Hebrew"], ["hi", "Hindi"],
  ["it", "Italian"], ["ja", "Japanese"], ["ko", "Korean"], ["pl", "Polish"], ["pt", "Portuguese"],
  ["ru", "Russian"], ["es", "Spanish"], ["sw", "Swahili"], ["tr", "Turkish"], ["uk", "Ukrainian"],
  ["vi", "Vietnamese"], ["yo", "Yoruba"]
];
const MIXED_GROUP = "Other / mixed";

/** Native names for the Home chapter watermarks and the contents rail (#16). */
const LANG_NATIVE = {
  ar: "العربية", zh: "中文", nl: "Nederlands", en: "English", fr: "Français",
  de: "Deutsch", el: "Ελληνικά", he: "עברית", hi: "हिन्दी", it: "Italiano",
  ja: "日本語", ko: "한국어", pl: "Polski", pt: "Português", ru: "Русский",
  es: "Español", sw: "Kiswahili", tr: "Türkçe", uk: "Українська",
  vi: "Tiếng Việt", yo: "Yorùbá"
};

/** The base language code for a tag (`zh-Hans` -> `zh`). */
function baseLang(lang) {
  return String(lang || "").split("-")[0].toLowerCase();
}

/** A stable `--category-*` token per language (#16), from the `LANGS` order. */
function categoryForLang(lang) {
  const base = baseLang(lang);
  const idx = LANGS.findIndex(([code]) => code && code === base);
  return `--category-${(idx < 0 ? 5 : idx % 6) + 1}`;
}

/** The native name for a language tag, or "" when none is known (#16). */
function nativeLanguageName(lang) {
  return LANG_NATIVE[baseLang(lang)] || "";
}

/** The Home group label for a deck's language code (#27); empty -> Other / mixed. */
function deckGroupName(lang) {
  return lang ? languageName(lang) : MIXED_GROUP;
}

/** A compact hint of the modes a deck can run (#24/#27), e.g. "Drill · Review".
 *  One entry per distinct mode, so the collapsed modes never repeat (#108). */
function deckModeHint(deck) {
  const labels = [];
  for (const r of availableRoutes(deck)) {
    const label = modeForRoute(r.value).label;
    if (!labels.includes(label)) labels.push(label);
  }
  return labels.join(" · ");
}
const PREVIEW_TOKENS = 10;
const $ = (id) => document.getElementById(id);

/** Maps a deck language code (`zh-CN`, `yo`, `fr`) to a readable name. */
function languageName(lang) {
  const base = String(lang || "").split("-")[0].toLowerCase();
  if (!base) return "Mixed";
  const found = LANGS.find(([code]) => code === base);
  return found ? found[1] : lang;
}

class App {
  constructor() {
    this.store = new Store();
    this.engine = new RecallEngine(this.store);
    this.sync = new GitHubSync(this.store);
    this.cloud = new CloudSync(this.store);
    this.media = new MediaStore();
    this.audio = new AudioController();
    this.audio.setMediaResolver((card) => this.resolveMedia(card));
    this.theme = new ThemeEngine({ basePath: "./vendor/ui-themes", appGlyphSvg: null });
    this.missCount = 0;

    this.el = {
      deckName: $("deckName"), deckMeta: $("deckMeta"),
      btnPractice: $("btnPractice"), btnSettings: $("btnSettings"),
      btnHintToggle: $("btnHintToggle"), btnRoleFlip: $("btnRoleFlip"),
      stage: $("stage"), card: $("card"), cardBadge: $("cardBadge"), cardImage: $("cardImage"),
      btnSpeak: $("btnSpeak"),
      prompt: $("cardPrompt"), hint: $("cardHint"), reveal: $("cardReveal"), answer: $("cardAnswer"),
      input: $("answerInput"), btnReveal: $("btnReveal"), helpLine: $("helpLine"),
      statStreak: $("statStreak"), statAccuracy: $("statAccuracy"), statPool: $("statPool"),
      practice: $("practiceModal") || $("practiceSheet"),
      settings: $("settingsModal") || $("settingsSheet"),
      manage: $("manageModal"),
      authorView: $("authorView"), authorCategoryTab: $("authorCategoryTab"),
      authorFields: $("authorFields"), authorFieldsCount: $("authorFieldsCount"),
      btnAuthorBack: $("btnAuthorBack"),
      newDeckTitle: $("newDeckTitle"),
      modeSelect: $("modeSelect"), routeList: $("routeList"), routeAbsent: $("routeAbsent"), unitList: $("unitList"),
      runZen: $("runZen"), runSprint: $("runSprint"), sprintSize: $("sprintSize"), sprintSizeField: $("sprintSizeField"),
      deckDetailName: $("deckDetailName"), deckDetailMeta: $("deckDetailMeta"), deckMeters: $("deckMeters"),
      roleFrontSelect: $("roleFrontSelect"), roleBackSelect: $("roleBackSelect"), btnRoleSwapModal: $("btnRoleSwapModal"),
      sessionShowHints: $("sessionShowHints"),
      sensoryTapSurface: $("sensoryTapSurface"), safetyLockGlyph: $("safetyLockGlyph"), pacingBar: $("pacingBar"),
      sensoryHud: $("sensoryHud"), sensoryHudText: $("sensoryHudText"),
      // Review manual player and the Auto/Manual pace control (#114), plus the
      // auto Pause/Play controls (#115).
      reviewControls: $("reviewControls"), btnReviewReveal: $("btnReviewReveal"), btnReviewNext: $("btnReviewNext"),
      btnReviewPrev: $("btnReviewPrev"), btnReviewSkip: $("btnReviewSkip"),
      btnReviewPause: $("btnReviewPause"), btnReviewPlay: $("btnReviewPlay"),
      paceControl: $("paceControl"), paceAuto: $("paceAuto"), paceManual: $("paceManual"),
      btnAll: $("btnAllUnits"), btnNone: $("btnNoUnits"), btnStart: $("btnStart"), btnKidStart: $("btnKidStart"), btnDeleteDeck: $("btnDeleteDeck"), btnEditCardsDeck: $("btnEditCardsDeck"), btnManageDeck: $("btnManageDeck"),

      // Manage / Library (#31): the heavy sections moved out of Settings.
      tabDecks: $("tabDecks"), tabBackup: $("tabBackup"), tabSync: $("tabSync"), tabCloud: $("tabCloud"),
      panelDecks: $("panelDecks"), panelBackup: $("panelBackup"), panelSync: $("panelSync"), panelCloud: $("panelCloud"), panelOptions: $("panelOptions"),
      btnOpenManage: $("btnOpenManage"),
      settingsDeckSelect: $("settingsDeckSelect"), deckSummaryCard: $("deckSummaryCard"),
      deckSummaryName: $("deckSummaryName"), deckSummaryOrigin: $("deckSummaryOrigin"), deckSummaryMetrics: $("deckSummaryMetrics"),
      deckSummaryMeters: $("deckSummaryMeters"), manageCategoryTab: $("manageCategoryTab"),
      btnNewDeckModal: $("btnNewDeckModal"), btnExportDeck: $("btnExportDeck"), btnEditCards: $("btnEditCards"),
      importText: $("importText"), btnImport: $("btnImport"),
      backupDeckCount: $("backupDeckCount"), backupDeckBreakdown: $("backupDeckBreakdown"),
      backupTotalCards: $("backupTotalCards"), backupPracticedCount: $("backupPracticedCount"),
      btnExportFull: $("btnExportFull") || $("btnExport"), btnExportProgress: $("btnExportProgress"),
      btnExport: $("btnExportFull") || $("btnExport"), importFile: $("importFile"), btnResetProgress: $("btnResetProgress"),
      ghToken: $("ghToken"), ghRepo: $("ghRepo"), ghPath: $("ghPath"), btnTestSync: $("btnTestSync"),
      btnSync: $("btnSync"), syncStatus: $("syncStatus"), btnPublishDeck: $("btnPublishDeck"), publishStatus: $("publishStatus"),
      btnCloudEnable: $("btnCloudEnable"), btnCloudSync: $("btnCloudSync"), btnCloudDisable: $("btnCloudDisable"),
      cloudStatus: $("cloudStatus"), cloudKey: $("cloudKey"), cloudKeyField: $("cloudKeyField"),
      cloudKeyActions: $("cloudKeyActions"), btnCloudCopy: $("btnCloudCopy"),
      cloudKeyInput: $("cloudKeyInput"), btnCloudConnect: $("btnCloudConnect"),
      optDefaultHints: $("optDefaultHints"),
      optAudio: $("optAudio"),
      optSlowSpeech: $("optSlowSpeech"),
      // Review pacing (#116): preset first, then custom durations.
      reviewPacingPreset: $("reviewPacingPreset"), reviewPacingCustom: $("reviewPacingCustom"),
      reviewPacingFront: $("reviewPacingFront"), reviewPacingAfterSpeech: $("reviewPacingAfterSpeech"),
      reviewPacingSilent: $("reviewPacingSilent"),
      themeSelect: $("themeSelect"), colorModeSelect: $("colorModeSelect"), nightThemeSelect: $("nightThemeSelect"),

      // Tabular Deck Builder
      tabularDeckName: $("tabularDeckName"), tabularDeckLang: $("tabularDeckLang"), btnDeckFieldAdd: $("btnDeckFieldAdd"),
      deckFieldsList: $("deckFieldsList"), deckDefaultPrompt: $("deckDefaultPrompt"), deckDefaultTarget: $("deckDefaultTarget"),
      deckDefaultSpeech: $("deckDefaultSpeech"), deckGridHead: $("deckGridHead"),
      btnGridAddCard: $("btnGridAddCard"), btnGridSplitUnits: $("btnGridSplitUnits"), btnGridPasteTSV: $("btnGridPasteTSV"),
      gridPasteArea: $("gridPasteArea"), gridPasteText: $("gridPasteText"), btnGridApplyPaste: $("btnGridApplyPaste"),
      btnGridCancelPaste: $("btnGridCancelPaste"), deckGridTbody: $("deckGridTbody"),
      btnGridCancel: $("btnGridCancel"), btnGridSave: $("btnGridSave"),

      btnHome: $("btnHome"), homeHub: $("homeHub"), quickResumeHero: $("quickResumeHero"),
      heroTitle: $("heroTitle"), heroMeta: $("heroMeta"), btnQuickResume: $("btnQuickResume"),
      homeDeckGrid: $("homeDeckGrid"), btnOpenPractice: $("btnOpenPractice"),
      homeDecksTitle: $("homeDecksTitle"),
      homeContents: $("homeContents"), homeContentsList: $("homeContentsList"),
      meterMastery: $("meterMastery"), meterCards: $("meterCards"), meterStreak: $("meterStreak"),
      homeError: $("homeError"), btnRetryDecks: $("btnRetryDecks"),
      heroKbdHint: $("heroKbdHint"), btnKidMode: $("btnKidMode"), btnNewDeckHome: $("btnNewDeckHome"),
      imeCommitIndicator: $("imeCommitIndicator"),
      milestoneModal: $("milestoneModal"), milestoneCards: $("milestoneCards"),
      milestonePace: $("milestonePace"), milestoneStreak: $("milestoneStreak"), btnNextSet: $("btnNextSet"),
      toast: $("toast")
    };

    this.sessionStartTime = Date.now();
    this.sessionCardsCleared = 0;
    this.sessionCardsSeen = 0;
    this.activeClozeInput = null;
    this.sessionShowHints = true;
    // The Drill blank strategy, in memory only (#109/#112).
    this.blankStrategy = "word";
    this._editingDeckId = null;
    this._cardImageUrl = null;

    this.routeController = new RouteController({
      store: this.store,
      audio: this.audio,
      defaultRoute: Routes.REFLEX,
      elements: { ghostInput: this.el.input, nativeInput: this.el.input }
    });

    this.init();
  }


  async init() {
    this.bindStage();
    this.bindHomeHub();
    this.bindSheets();
    this.bindSettings();
    this.bindAudio();
    this.bindReviewPacing();
    this.bindTabularDeckBuilder();
    this.bindEngine();
    this.bindServiceWorker();
    void this.initAppearance();
    await this.loadDecks();
  }

  /** Sound is a stored preference; one switch covers Drill and Review. */
  bindAudio() {
    this.el.optAudio?.addEventListener("change", () => {
      this.setAudioEnabled(Boolean(this.el.optAudio.checked));
    });
    this.el.optSlowSpeech?.addEventListener("change", () => {
      this.setSlowSpeech(Boolean(this.el.optSlowSpeech.checked));
    });
  }

  setAudioEnabled(enabled) {
    this.store.state.prefs.audioEnabled = enabled;
    this.store.save();
    this.applyAudioPref();
    if (!enabled) this.audio.stopAll();
  }

  /** Slow speech is a stored preference (#67); one switch slows every utterance. */
  setSlowSpeech(enabled) {
    this.store.state.prefs.slowSpeech = enabled;
    this.store.save();
    this.applyAudioPref();
  }

  applyAudioPref() {
    const enabled = this.store.state.prefs.audioEnabled !== false;
    const slow = this.store.state.prefs.slowSpeech === true;
    this.audio.setAutoplaySetting(enabled ? AutoplaySettings.MOUNT : AutoplaySettings.MUTE);
    this.audio.setSpeechLang(this.store.currentDeck?.lang || "");
    this.audio.setSpeechRate(slow ? SLOW_SPEECH_RATE : 1);
    if (this.el.optAudio) this.el.optAudio.checked = enabled;
    if (this.el.optSlowSpeech) this.el.optSlowSpeech.checked = slow;
    this.updateSpeakButton();
  }

  /* ---------------- Review pacing settings (#116) ---------------- */

  /**
   * Binds the Review pacing controls in Settings → Session Preferences: the
   * preset select and, for Custom, the three second inputs. Each change is
   * persisted through the store (which normalises and clamps).
   */
  bindReviewPacing() {
    const el = this.el;
    el.reviewPacingPreset?.addEventListener("change", () => {
      const custom = this.store.reviewPref.custom;
      this.store.setReviewPref({ preset: el.reviewPacingPreset.value, custom });
    });
    const readCustom = () => ({
      front: Number(el.reviewPacingFront?.value),
      afterSpeech: Number(el.reviewPacingAfterSpeech?.value),
      silent: Number(el.reviewPacingSilent?.value)
    });
    for (const input of [el.reviewPacingFront, el.reviewPacingAfterSpeech, el.reviewPacingSilent]) {
      input?.addEventListener("change", () => this.store.setReviewPref({ preset: "custom", custom: readCustom() }));
    }
    this.store.addEventListener("review-pacing-changed", () => {
      this.applyReviewPacing();
      this.renderReviewPacing();
    });
  }

  /** Pushes the stored Review durations onto the route controller and the bar. */
  applyReviewPacing() {
    const ms = reviewPacingMs(this.store.reviewPref);
    this.routeController.setPacing(ms);
    if (this.el.pacingBar) {
      this.el.pacingBar.style.setProperty("--pacing-duration", `${ms.front}ms`);
    }
  }

  /** Reflects the stored preference into the Settings controls (#116). */
  renderReviewPacing() {
    const el = this.el;
    const { preset, custom } = this.store.reviewPref;
    if (el.reviewPacingPreset) el.reviewPacingPreset.value = preset;
    if (el.reviewPacingCustom) el.reviewPacingCustom.hidden = preset !== "custom";
    if (el.reviewPacingFront) el.reviewPacingFront.value = String(custom.front);
    if (el.reviewPacingAfterSpeech) el.reviewPacingAfterSpeech.value = String(custom.afterSpeech);
    if (el.reviewPacingSilent) el.reviewPacingSilent.value = String(custom.silent);
  }

  /** Mount the shared appearance controls once the engine has its manifest. */
  async initAppearance() {
    try {
      await this.theme.init();
      mountAppearance(this.theme, {
        themeSelect: this.el.themeSelect,
        modeControl: this.el.colorModeSelect,
        nightSelect: this.el.nightThemeSelect,
        labels: { mode: "Day or night" }
      });
    } catch {
      /* The generated pre-paint script still applies the default theme. */
    }
  }

  /** Loads decks and reflects success or failure in the Home Hub. */
  async loadDecks() {
    await this.store.init();
    this.renderDeck();
    this.applyAudioPref();
    this.applyReviewPacing();
    if (this.store.deckIds().length === 0) {
      this.showHomeError();
      return;
    }
    this.hideHomeError();
    this.renderHomeHub();
    this.showHomeHub();
    // No card is mounted until the learner starts: mounting here would speak the
    // first card's answer over the deck menu and burn that card unseen.
  }

  /* ---------------- stage ---------------- */

  bindStage() {
    const { input, stage } = this.el;

    // IME composition listeners for Route 5 / strict production
    input.addEventListener("compositionstart", (e) => this.routeController.handleCompositionStart(e));
    input.addEventListener("compositionupdate", (e) => this.routeController.handleCompositionUpdate(e));
    input.addEventListener("compositionend", (e) => this.routeController.handleCompositionEnd(e));

    input.addEventListener("input", () => {
      this.routeController.handleInput(input.value);
      // #54: the Reverse direction commits on Enter, so never auto-advance mid-IME.
      if (this.routeController.activeRoute !== Routes.STRICT_PRODUCTION) {
        this.engine.input(input.value);
      }
    });

    input.addEventListener("keydown", (e) => {
      this.routeController.handleKeyDown(e);
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        if (this.routeController.activeRoute === Routes.STRICT_PRODUCTION) {
          this.engine.submit(input.value);
        } else {
          this.engine.giveUp(input.value);
        }
      }
    });

    this.el.btnReveal.addEventListener("click", () => {
      this.engine.giveUp(input.value);
      input.focus();
    });

    // (#68) Speak the card on demand: playCurrent stops any in-flight speech
    // first, so pressing it again restarts; focus returns to the input.
    this.el.btnSpeak?.addEventListener("click", () => {
      const card = this.engine?.card;
      if (card) void this.audio.playCurrent(card);
      input.focus();
    });

    // Sensory tap surface (Route 4)
    if (this.el.sensoryTapSurface) {
      this.el.sensoryTapSurface.addEventListener("click", () => {
        this.routeController.handleTapSurface();
      });
    }

    // Review manual player (#114). Its own control layer above the tap surface;
    // the buttons stop propagation so a control click never reaches the surface
    // or the #stage "Hold 2 seconds to unlock" listener.
    const playerAction = (fn) => (e) => {
      e.stopPropagation();
      fn();
    };
    this.el.btnReviewReveal?.addEventListener("click", playerAction(() => this.reviewReveal()));
    this.el.btnReviewNext?.addEventListener("click", playerAction(() => this.reviewNext()));
    this.el.btnReviewPrev?.addEventListener("click", playerAction(() => this.reviewPrev()));
    this.el.btnReviewSkip?.addEventListener("click", playerAction(() => this.reviewSkip()));
    // Auto Pause/Play (#115): the controller owns the flow; the events below
    // re-render the controls and the pacing bar.
    this.el.btnReviewPause?.addEventListener("click", playerAction(() => this.routeController.pause()));
    this.el.btnReviewPlay?.addEventListener("click", playerAction(() => this.routeController.play()));

    // Auto/Manual pace control (#114): beside the run control, not a mode option.
    const setPace = (pace) => {
      // Re-clicking the already-active chip is a no-op; resume is Play's job (#115).
      if (this.routeController.pace === pace) return;
      this.routeController.setPace(pace);
      this.syncReviewChrome();
    };
    this.el.paceAuto?.addEventListener("click", () => setPace("auto"));
    this.el.paceManual?.addEventListener("click", () => setPace("manual"));

    // Pause/Play re-apply the Review chrome (#115).
    this.routeController.addEventListener("flow-changed", () => this.syncReviewChrome());

    // Safety lock hold-to-unlock (Route 4) — pointer and keyboard parity
    if (this.el.safetyLockGlyph) {
      const glyph = this.el.safetyLockGlyph;
      const beginHold = () => {
        glyph.classList.add("is-holding");
        this.routeController.startSafetyHold();
      };
      const endHold = () => {
        glyph.classList.remove("is-holding");
        this.routeController.cancelSafetyHold();
      };
      const isHoldKey = (e) => e.key === " " || e.key === "Enter" || e.key === "Spacebar";
      glyph.addEventListener("pointerdown", beginHold);
      glyph.addEventListener("pointerup", endHold);
      glyph.addEventListener("pointerleave", endHold);
      glyph.addEventListener("pointercancel", endHold);
      glyph.addEventListener("keydown", (e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        if (!e.repeat) beginHold();
      });
      glyph.addEventListener("keyup", (e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        endHold();
        if (this.routeController.activeRoute === Routes.SENSORY_FLASH) {
          this.toast("Hold 2 seconds to unlock");
        }
      });
      glyph.addEventListener("blur", endHold);
      glyph.addEventListener("click", () => {
        this.toast("Hold 2 seconds to unlock");
      });
    }

    // Route-changed handler for DOM chrome toggling. Home stays neutral, so the
    // route chrome is only applied while the drill stage is showing.
    this.routeController.addEventListener("route-changed", ({ detail: { route } }) => {
      if (route === Routes.SENSORY_FLASH) this.sessionCardsSeen = 0;
      // Review owns a session history; Drill never grows one (#114). Leaving the
      // route drops the history and the first-reveal track.
      this.engine.setHistory(route === Routes.SENSORY_FLASH);
      if (route !== Routes.SENSORY_FLASH) this.engine.clearHistory();
      if (document.body.dataset.view === "stage") this.applyRouteChrome(route);
      this.renderDeckButton();
      this.renderPaceControl();
      this.renderReviewControls();
      // Keep the Home hero's mode label live if the route changes off the stage
      // (#108), the same way a deck switch refreshes it.
      if (document.body.dataset.view === "home") this.renderHomeHub();
    });

    // The kid lock is a layer, not a route (#29): re-apply chrome when it changes.
    this.routeController.addEventListener("lock-changed", () => {
      if (document.body.dataset.view === "stage") {
        this.applyRouteChrome(this.routeController.activeRoute);
      }
    });

    // The audio stage advances itself. Review walks its session history first
    // (#114): an auto-advance from a revisited card must not truncate the forward
    // history, so it uses stepForward() (which only deals at the history end).
    // Only Review deals here; a Drill route advances through its own engine path,
    // so an extra next() would double-deal its cards.
    this.routeController.addEventListener("advance", () => {
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) this.engine.stepForward();
    });

    this.routeController.addEventListener("card-mounted", ({ detail: { route } }) => {
      if (route === Routes.SENSORY_FLASH) {
        if (this.el.pacingBar) {
          const fill = this.el.pacingBar.querySelector(".pacing-countdown-bar__fill");
          if (fill) {
            fill.style.animation = "none";
            fill.style.transform = "";
            void fill.offsetWidth; // force DOM reflow
            fill.style.animation = "";
          }
        }
        this.syncReviewHint();
      }
      this.renderReviewControls();
    });

    this.routeController.addEventListener("safety-unlocked", () => {
      if (this.el.safetyLockGlyph) {
        this.el.safetyLockGlyph.classList.remove("is-holding");
      }
      // Leave the locked session: stop the drill and return to the deck-detail
      // surface for the same deck (#29), instead of forcing a mode.
      this.routeController.cancelTimers();
      this.routeController.exitLock();
      this.showHomeHub();
      this.openPractice();
      this.toast("Stage unlocked.");
    });

    this.routeController.addEventListener("safety-cancelled", () => {
      if (this.el.safetyLockGlyph) {
        this.el.safetyLockGlyph.classList.remove("is-holding");
      }
    });

    this.routeController.addEventListener("card-revealed", ({ detail: { card } }) => {
      this.el.answer.textContent = card.answer || card.script || "";
      this.el.reveal.hidden = false;
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) {
        const fill = this.el.pacingBar?.querySelector(".pacing-countdown-bar__fill");
        if (fill) {
          fill.style.animation = "none";
          fill.style.transform = "scaleX(0)";
        }
        // The hint follows the pace and face; in manual a revealed tap does
        // nothing, so it points at the controls rather than the surface (#114).
        this.syncReviewHint();
        // Exposure is written once per card per session, on its first reveal
        // (#114); a skip or a revisit writes nothing. Drill never reaches here.
        if (this.engine?.markRevealed(card)) {
          this.sessionCardsSeen++;
          this.store.recordSeen(card);
        }
        this.updateStats();
      }
      this.renderReviewControls();
    });

    // Cue returns the card to its front (#118): a pure face change, so no engine
    // `card` event fires and the prompt, image and history cursor stay put. Hide
    // the reveal block, flip the hint back and re-render the primary control.
    this.routeController.addEventListener("card-hidden", () => {
      this.el.reveal.hidden = true;
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) this.syncReviewHint();
      this.renderReviewControls();
    });

    // Tapping the card area brings the keyboard back on phones unless in Sensory mode
    stage.addEventListener("click", (e) => {
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) {
        if (!e.target.closest("#sensoryTapSurface") && !e.target.closest("#safetyLockGlyph") && !e.target.closest("#reviewControls")) {
          this.toast("Hold 2 seconds to unlock");
        }
        return;
      }
      if (!e.target.closest("button, input, a")) {
        if (this.activeClozeInput && document.body.contains(this.activeClozeInput)) {
          this.activeClozeInput.focus();
        } else {
          input.focus();
        }
      }
    });
  }

  /** Applies all body/DOM chrome for a route; pass null for the neutral Home state. */
  applyRouteChrome(route) {
    const isSensory = route === Routes.SENSORY_FLASH;
    // The audio stage and the kid lock both suppress chrome, but only the lock is
    // a layer over an arbitrary route (#29).
    const lockedStage = isSensory || Boolean(this.routeController?.locked);
    if (route) document.body.dataset.route = route;
    else delete document.body.dataset.route;
    if (this.el.sensoryTapSurface) this.el.sensoryTapSurface.hidden = !isSensory;
    if (this.el.safetyLockGlyph) this.el.safetyLockGlyph.hidden = !lockedStage;
    // The pacing bar follows the auto flow (#115); renderReviewControls sets it.
    if (this.el.sensoryHud) this.el.sensoryHud.hidden = !isSensory;
    document.body.classList.toggle("route-sensory-flash", isSensory);
    document.body.classList.toggle("locked-stage", lockedStage);

    // DOM Isolation & Accessibility: inert background chrome
    const topbar = document.querySelector(".topbar");
    if (topbar) {
      topbar.inert = lockedStage;
      if (lockedStage) topbar.setAttribute("aria-hidden", "true");
      else topbar.removeAttribute("aria-hidden");
    }
    const stats = document.querySelector(".stats");
    if (stats) {
      stats.inert = lockedStage;
      if (lockedStage) stats.setAttribute("aria-hidden", "true");
      else stats.removeAttribute("aria-hidden");
    }
    if (this.el.imeCommitIndicator) {
      this.el.imeCommitIndicator.hidden = route !== Routes.STRICT_PRODUCTION;
    }
    document.body.classList.toggle("route-reflex", route === Routes.REFLEX);
    document.body.classList.toggle("route-strict-production", route === Routes.STRICT_PRODUCTION);
    document.body.classList.toggle("route-contextual-cloze", route === Routes.CONTEXT_CLOZE);
    document.body.classList.toggle("route-variable-cloze", route === Routes.VARIABLE_CLOZE);
    const isCloze = route === Routes.CONTEXT_CLOZE || route === Routes.VARIABLE_CLOZE ||
      (Boolean(route) && Boolean(this.engine.card?.cloze));
    document.body.classList.toggle("has-cloze", isCloze);

    if (this.el.input) {
      if (isSensory) {
        this.el.input.disabled = true;
        this.el.input.blur();
      } else {
        this.el.input.disabled = false;
      }
    }

    this.renderPaceControl();
    this.renderReviewControls();
    this.updateSpeakButton();
  }

  /**
   * (#68) Shows the card speaker button only when speech is enabled, the browser
   * supports speechSynthesis, and the route is not Review (which speaks
   * on its own and hides chrome). The button lives outside the #card live region.
   */
  updateSpeakButton() {
    if (!this.el.btnSpeak) return;
    const route = this.routeController?.activeRoute;
    const enabled = this.store.state.prefs.audioEnabled !== false;
    const supported = typeof window !== "undefined" && Boolean(window.speechSynthesis);
    this.el.btnSpeak.hidden = !(enabled && supported && route && route !== Routes.SENSORY_FLASH);
  }

  /* ---------------- Review manual player (#114) ---------------- */

  /**
   * The Auto/Manual pace control beside the run control (#114). It is not a
   * `MODES` option, so it can never break the single-route radio: it only
   * appears while Review is the selected mode.
   */
  renderPaceControl() {
    const el = this.el;
    if (!el.paceControl) return;
    const isReview = this.routeController.activeRoute === Routes.SENSORY_FLASH;
    el.paceControl.hidden = !isReview;
    if (!isReview) return;
    const manual = this.routeController.pace === "manual";
    el.paceAuto?.setAttribute("aria-pressed", String(!manual));
    el.paceManual?.setAttribute("aria-pressed", String(manual));
  }

  /**
   * Re-applies every piece of Review chrome the pace/flow changes (#114/#115):
   * the player controls, the pacing bar and the tap hint. Called on a Pause/Play
   * or pace change, on the surface and on the stage alike.
   */
  syncReviewChrome() {
    if (document.body.dataset.view === "stage") {
      this.applyRouteChrome(this.routeController.activeRoute);
    } else {
      this.renderPaceControl();
      this.renderReviewControls();
    }
    this.syncReviewHint();
  }

  /**
   * The pacing bar tracks the front hold and is shown only while auto is playing
   * (#115): manual is timer-free and a paused card has no countdown.
   */
  updatePacingBar() {
    if (!this.el.pacingBar) return;
    const rc = this.routeController;
    const show = document.body.dataset.view === "stage" &&
      rc.activeRoute === Routes.SENSORY_FLASH && rc.isPlaying();
    this.el.pacingBar.hidden = !show;
  }

  /**
   * Shows the player's buttons per the Review state (#114/#115). The controls
   * layer is present whenever Review is on stage, but each button appears only in
   * the states of §2 of the spec: while auto plays, only Pause (and Skip on the
   * front); when manual or auto-paused, Reveal / Next / Previous / Skip (+ Play).
   * Under the kid lock (#29) the whole layer hides, as before. Native <button>s
   * with visible text are the interim accessibility floor before #117.
   */
  renderReviewControls() {
    const el = this.el;
    if (!el.reviewControls) return;
    // The control that has focus may hide or disable on this render; capture it
    // first so focus can be retained by one general rule (#117, R15).
    const previousFocus = document.activeElement;
    const hadControlFocus = Boolean(previousFocus && el.reviewControls.contains(previousFocus));
    const rc = this.routeController;
    const isReview = document.body.dataset.view === "stage" && rc.activeRoute === Routes.SENSORY_FLASH;
    // The lock suppresses chrome (#29); auto is forced while locked, so hide the
    // player there rather than exposing Pause to a child.
    el.reviewControls.hidden = !isReview || rc.locked;
    document.body.classList.toggle("review-controls-on", isReview && !rc.locked);
    this.updatePacingBar();
    if (!isReview) return;

    const auto = rc.pace === "auto";
    const playing = auto && rc.isPlaying();
    const revealed = rc.phase === "revealed";

    // Pause runs the auto loop; Play resumes a paused one.
    if (el.btnReviewPause) el.btnReviewPause.hidden = !playing;
    if (el.btnReviewPlay) el.btnReviewPlay.hidden = !(auto && !playing);
    // The primary control. Auto hides it off the front or while playing (#115);
    // manual keeps it visible on both faces and toggles its label, "Reveal" on
    // the front and "Cue" on the revealed back (#118).
    if (el.btnReviewReveal) {
      el.btnReviewReveal.hidden = auto && (revealed || playing);
      el.btnReviewReveal.textContent = !auto && revealed ? "Cue" : "Reveal";
    }
    // Skip stays on the front — it advances without revealing — and is hidden on
    // a revealed card (auto and manual alike).
    if (el.btnReviewSkip) el.btnReviewSkip.hidden = revealed;
    // Next walks the history forward; on the front it is shown only with a
    // forward entry, and while auto plays it is blocked (pause first, R13).
    if (el.btnReviewNext) el.btnReviewNext.hidden = playing || (!revealed && !this.engine?.hasForward?.());
    // Previous is blocked while auto plays (R13) and stops at the first entry.
    // It uses `aria-disabled` (never the `disabled` attribute) so a screen reader
    // can still reach it and learn it is unavailable; the handler ignores
    // activation (#117).
    if (el.btnReviewPrev) {
      el.btnReviewPrev.hidden = playing;
      el.btnReviewPrev.setAttribute("aria-disabled", String(!this.engine?.canStepBack?.()));
    }

    // Keep focus on the player across the state change this render caused (#117).
    if (hadControlFocus && !el.reviewControls.hidden) this.#retainReviewFocus(previousFocus);
  }

  /**
   * Whether a player control can be reached and used right now (#117).
   */
  #reviewControlUsable(btn) {
    if (!btn || btn.hidden || this.el.reviewControls?.hidden) return false;
    if (btn.disabled) return false;
    return btn.getAttribute("aria-disabled") !== "true";
  }

  /** The player controls in the focus order the card names (#117). */
  #reviewControlOrder() {
    // Read the order from the DOM, so markup and focus order cannot drift.
    return this.el.reviewControls ? [...this.el.reviewControls.querySelectorAll("button")] : [];
  }

  /**
   * Focus retention across a player state change (#117, R15). If the control
   * that had focus is now hidden or inert, move focus by one general rule: the
   * Pause / Play toggle keeps focus on the visible member of the pair; otherwise
   * focus the first usable control in DOM order (Reveal, Next, Previous, Skip,
   * Pause/Play). A control still visible and usable is left untouched.
   */
  #retainReviewFocus(previousFocus) {
    if (this.#reviewControlUsable(previousFocus)) return;
    const el = this.el;
    if (previousFocus === el.btnReviewPause || previousFocus === el.btnReviewPlay) {
      const pair = [el.btnReviewPause, el.btnReviewPlay].find((b) => this.#reviewControlUsable(b));
      if (pair) {
        pair.focus({ preventScroll: true });
        return;
      }
    }
    const next = this.#reviewControlOrder().find((b) => this.#reviewControlUsable(b));
    if (next) next.focus({ preventScroll: true });
  }

  /** The tap-surface hint for the current pace, flow and face (#114/#115). */
  syncReviewHint() {
    const hintText = this.el.sensoryTapSurface?.querySelector(".sensory-tap-surface__text");
    if (!hintText) return;
    const rc = this.routeController;
    const revealed = rc.phase === "revealed";
    if (rc.pace === "manual") {
      // The manual card is a toggle (#118): the back points at Cue, the front at
      // Reveal.
      hintText.textContent = revealed ? "Tap to cue" : "Tap to reveal";
    } else if (rc.isPlaying()) {
      hintText.textContent = revealed ? "Tap anywhere to advance" : "Tap anywhere to reveal / advance";
    } else {
      hintText.textContent = "Paused — use Play to resume";
    }
  }

  reviewReveal() {
    const rc = this.routeController;
    if (rc.activeRoute !== Routes.SENSORY_FLASH || !rc.activeCard) return;
    // The primary control toggles the face in manual (#118): Reveal shows the
    // back, Cue returns to the front. In auto it is only shown on a paused front,
    // so cue is guarded to manual — a stray call never stalls auto-play.
    if (rc.phase === "revealed") {
      if (rc.pace === "manual") rc.hideCard("manual");
      return;
    }
    rc.revealCard("manual");
  }

  reviewNext() {
    if (this.routeController.activeRoute !== Routes.SENSORY_FLASH) return;
    this.engine.stepForward();
  }

  reviewPrev() {
    if (this.routeController.activeRoute !== Routes.SENSORY_FLASH) return;
    // `aria-disabled` at the first entry: the button stays reachable (Tab) but
    // activating it does nothing (#117).
    if (!this.engine?.canStepBack?.()) return;
    this.engine.stepBack();
  }

  /** Skip deals a fresh card without revealing; any forward history is cut (#114). */
  reviewSkip() {
    if (this.routeController.activeRoute !== Routes.SENSORY_FLASH) return;
    this.engine.next();
  }

  /* ---------------- home hub & quick resume ---------------- */

  bindHomeHub() {
    const { el } = this;
    if (el.btnHome) {
      el.btnHome.addEventListener("click", () => {
        if (!el.homeHub || el.homeHub.hidden) this.showHomeHub();
        else this.hideHomeHub();
      });
    }

    if (el.btnQuickResume) {
      el.btnQuickResume.addEventListener("click", (e) => {
        e.stopPropagation();
        this.startQuickResume();
      });
    }

    if (el.quickResumeHero) {
      el.quickResumeHero.addEventListener("click", () => {
        this.startQuickResume();
      });
    }

    if (el.btnOpenPractice) {
      el.btnOpenPractice.addEventListener("click", () => this.openPractice());
    }

    if (el.btnRetryDecks) {
      el.btnRetryDecks.addEventListener("click", async () => {
        el.btnRetryDecks.disabled = true;
        try {
          await this.loadDecks();
        } finally {
          el.btnRetryDecks.disabled = false;
        }
      });
    }

    if (el.btnKidMode) {
      // Deck chosen first (#29): the Home tile opens the deck-detail surface,
      // where the locked launch lives, instead of jumping into a mode.
      el.btnKidMode.addEventListener("click", () => this.openPractice());
    }

    if (el.btnNewDeckHome) {
      el.btnNewDeckHome.addEventListener("click", () => this.openTabularDeckBuilder(null));
    }

    // Enter launches the drill straight from Home (keyboard-first speed).
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      if (!el.homeHub || el.homeHub.hidden) return;
      if (document.querySelector("dialog[open]")) return;
      const active = document.activeElement;
      if (active && (active.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(active.tagName))) return;
      e.preventDefault();
      this.startQuickResume();
    });

    if (el.btnNextSet) {
      el.btnNextSet.addEventListener("click", () => {
        if (el.milestoneModal && typeof el.milestoneModal.close === "function") {
          el.milestoneModal.close();
        }
        this.sessionStartTime = Date.now();
        this.beginRun();
        this.engine.next();
        if (el.input && !el.input.disabled) el.input.focus({ preventScroll: true });
      });
    }
  }

  showHomeHub() {
    // Nothing may keep speaking over the deck menu.
    this.audio.stopAll();
    // Leaving the stage (including the safety hold, which does not switchRoute)
    // drops the Review history, timers and first-reveal track (#114).
    this.routeController.cancelTimers();
    this.engine.clearHistory();
    this.sessionCardsSeen = 0;
    this.renderHomeHub();
    if (this.el.homeHub) {
      this.el.homeHub.hidden = false;
      this.el.homeHub.dataset.state = "ready";
    }
    if (this.el.stage) this.el.stage.hidden = true;
    document.body.dataset.view = "home";
    this.applyRouteChrome(null);
  }

  hideHomeHub() {
    if (this.el.homeHub) this.el.homeHub.hidden = true;
    if (this.el.stage) this.el.stage.hidden = false;
    document.body.dataset.view = "stage";
    this.applyRouteChrome(this.routeController.activeRoute);
  }

  /** Inline failure state: keep the user on Home with a visible Retry. */
  showHomeError() {
    const { homeHub, homeError, stage } = this.el;
    if (homeHub) {
      homeHub.hidden = false;
      homeHub.dataset.state = "error";
      homeHub.setAttribute("aria-busy", "false");
    }
    if (homeError) homeError.hidden = false;
    if (stage) stage.hidden = true;
    document.body.dataset.view = "home";
    this.applyRouteChrome(null);
  }

  hideHomeError() {
    if (this.el.homeError) this.el.homeError.hidden = true;
  }

  startQuickResume() {
    this.beginRun();
    this.hideHomeHub();
    this.engine.next();
    if (this.activeClozeInput && document.body.contains(this.activeClozeInput)) {
      this.activeClozeInput.focus({ preventScroll: true });
    } else if (this.el.input && !this.el.input.disabled) {
      this.el.input.focus({ preventScroll: true });
    }
  }

  /** Configures the engine for the run (#54): Zen deals endlessly; a sprint is a
   *  gated set the user sizes (0 = the whole pool). Review sprints are gated too
   *  (#111) — they deal N and stop uncelebrated. */
  beginRun() {
    const route = this.routeController.activeRoute;
    const isReview = route === Routes.SENSORY_FLASH;
    const sprint = this.store.runMode === "sprint";
    const size = this.store.sprintSize;
    const pool = this.store.pool().length;
    const limit = sprint ? (size > 0 ? Math.min(size, pool || size) : pool) : 0;
    this.engine.beginRun(limit);
    // A run starts a fresh Review history (#114): `beginRun` cleared the list and
    // first-reveal track, so the app re-arms the route flag and the HUD counter.
    this.engine.setHistory(isReview);
    this.sessionCardsCleared = 0;
    this.sessionCardsSeen = 0;
    this.sessionStartTime = Date.now();
  }

  /** The route Drill should use (#54): strict production (IME + Enter) when the
   *  field you type needs composing, otherwise the plain reflex route. The Card
   *  sides control picks that field; the blank render is decided per card by the
   *  card's shape (#109), not by the route. */
  #drillRoute() {
    const deck = this.store.currentDeck;
    const targetId = this.engine.activeTargetRole || deck?.defaultPair?.target;
    const field = (deck?.fields || []).find((f) => f.id === targetId);
    if (!(field && isNativeInput(field.system))) return Routes.REFLEX;
    // The field needs composing, but only take the IME route when the deck can
    // actually run it (the writing/pair fields gate it, #24).
    const strictOk = routesForDeck(deck).some((r) => r.value === Routes.STRICT_PRODUCTION && r.available);
    return strictOk ? Routes.STRICT_PRODUCTION : Routes.REFLEX;
  }

  /** The route the blank option names, for the chips' checked state (#109). */
  #blankRoute() {
    return this.blankStrategy === "least" ? Routes.VARIABLE_CLOZE : Routes.CONTEXT_CLOZE;
  }

  /** Keeps a Drill route in step with the field being typed (#108) and the blank
   *  strategy (#109). */
  #syncDrillRoute() {
    if (modeForRoute(this.routeController.activeRoute).id !== "drill") return;
    this.engine.setBlankStrategy?.(this.blankStrategy);
    const route = this.#drillRoute();
    if (route !== this.routeController.activeRoute) this.routeController.switchRoute(route);
  }

  /** After the Card sides change, refresh the Drill route and the mode cards. */
  #onRolesChanged() {
    this.#syncDrillRoute();
    this.renderModeCards(this.store.currentDeck);
  }

  /** Reflects the stored run (Zen / Sprint + size) on the practice surface (#54). */
  renderRunControl() {
    if (!this.el.runZen || !this.el.runSprint) return;
    const sprint = this.store.runMode === "sprint";
    this.el.runZen.setAttribute("aria-pressed", String(!sprint));
    this.el.runSprint.setAttribute("aria-pressed", String(sprint));
    if (this.el.sprintSizeField) this.el.sprintSizeField.hidden = !sprint;
    if (this.el.sprintSize) this.el.sprintSize.value = String(this.store.sprintSize);
  }

  renderHomeHub() {
    const { el, store } = this;
    const deck = store.currentDeck;
    const route = this.routeController?.activeRoute || Routes.REFLEX;
    const routeLabel = modeForRoute(route).label;

    if (el.heroTitle) {
      el.heroTitle.textContent = deck?.name || "Drill";
    }
    const pool = store.pool();
    const streak = store.session.streak;
    if (el.heroMeta) {
      el.heroMeta.textContent = `${routeLabel} · ${pool.length} card${pool.length === 1 ? "" : "s"} to go · ${streak} streak`;
    }
    if (el.btnQuickResume) {
      // Start for a deck with no scored progress, Resume once it has some (#27).
      const verb = deck && store.hasProgress(deck.id) ? "Resume" : "Start";
      el.btnQuickResume.textContent = `${verb} ${routeLabel}`;
      el.btnQuickResume.hidden = false;
    }
    if (el.heroKbdHint) el.heroKbdHint.hidden = false;

    // Instrument meter row (#16) — aria-hidden duplicates of values announced
    // elsewhere. Mastery and Cards both describe the current deck's whole card
    // set, the same set the chapter entries use (review #16).
    if (el.meterMastery) el.meterMastery.textContent = String(Math.round(store.unitMastery(deck?.cards || []) * 100));
    if (el.meterCards) el.meterCards.textContent = String(deck?.cards?.length || 0);
    if (el.meterStreak) el.meterStreak.textContent = String(streak);

    if (el.homeHub) el.homeHub.setAttribute("aria-busy", "false");

    // The library: numbered language chapters, with a table-of-contents nav (#16).
    const ids = store.deckIds();
    if (el.homeDecksTitle) {
      el.homeDecksTitle.textContent = `${ids.length} deck${ids.length === 1 ? "" : "s"}`;
    }
    const groups = this.buildDeckGroups(ids);
    if (el.homeDeckGrid) {
      el.homeDeckGrid.replaceChildren(...groups.map((g, i) => this.renderDeckChapter(g, i)));
    }
    if (el.homeContentsList) {
      el.homeContentsList.replaceChildren(...groups.map((g, i) => this.renderContentsItem(g, i, store.currentDeckId)));
    }
    if (el.homeContents) el.homeContents.hidden = groups.length === 0;
  }

  /**
   * The Home library as ordered language groups (#16). Groups follow the `LANGS`
   * order, with decks that declare no language (or one not listed) last.
   */
  buildDeckGroups(ids) {
    const { store } = this;
    const groups = new Map();
    for (const id of ids) {
      const d = store.getDeck(id);
      const lang = deckGroupName(d.lang);
      if (!groups.has(lang)) groups.set(lang, []);
      groups.get(lang).push({ id, deck: d });
    }

    const ordered = LANGS.slice(1).map(([, name]) => name);
    const out = [];
    for (const lang of ordered) {
      if (groups.has(lang)) out.push({ lang, members: groups.get(lang) });
    }
    // The mixed bucket and any language not in the fixed order go last.
    for (const [lang, members] of groups) {
      if (lang === MIXED_GROUP || !ordered.includes(lang)) out.push({ lang, members });
    }
    return out;
  }

  /** A numbered language chapter: head, watermark and index entries (#16). */
  renderDeckChapter(group, index) {
    const { store } = this;
    const currentId = store.currentDeckId;
    const code = group.members[0]?.deck?.lang || "";
    const native = nativeLanguageName(code);
    const totalCards = group.members.reduce((sum, m) => sum + (m.deck.cards?.length || 0), 0);

    const section = document.createElement("section");
    section.className = "home-deck-chapter";
    section.id = `home-chapter-${index + 1}`;
    section.tabIndex = -1; // focus target for a contents link (review #16)
    section.setAttribute("aria-label", group.lang);
    section.style.setProperty("--c", `var(${categoryForLang(code)})`);

    const ghost = document.createElement("span");
    ghost.className = "home-deck-chapter__ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.textContent = native || group.lang;
    if (code) ghost.setAttribute("lang", code);

    const head = document.createElement("div");
    head.className = "home-deck-chapter__head";
    const tab = document.createElement("span");
    tab.className = "home-deck-chapter__tab";
    tab.setAttribute("aria-hidden", "true");
    const num = document.createElement("span");
    num.className = "home-deck-chapter__num";
    num.setAttribute("aria-hidden", "true");
    num.textContent = String(index + 1).padStart(2, "0");
    const name = document.createElement("h3");
    name.className = "home-deck-chapter__name";
    name.textContent = group.lang;
    head.append(tab, num, name);
    if (native && native !== group.lang) {
      const nat = document.createElement("span");
      nat.className = "home-deck-chapter__native";
      nat.textContent = native;
      if (code) nat.setAttribute("lang", code);
      head.append(nat);
    }
    const count = document.createElement("span");
    count.className = "home-deck-chapter__count";
    const cardWord = totalCards === 1 ? "card" : "cards";
    const deckWord = group.members.length === 1 ? "deck" : "decks";
    count.textContent = `${group.members.length} ${deckWord} · ${totalCards} ${cardWord}`;
    head.append(count);
    section.append(ghost, head);

    const entries = document.createElement("div");
    entries.className = "home-deck-entries";
    for (const { id, deck } of group.members) {
      entries.append(this.renderDeckEntry(id, deck, currentId));
    }
    section.append(entries);
    return section;
  }

  /** One deck as an index entry: name, mode hint, dotted leader, mastery (#16). */
  renderDeckEntry(id, deck, currentId) {
    const { store } = this;
    const isCurrent = id === currentId;
    const entry = document.createElement("button");
    entry.type = "button";
    entry.className = "home-deck-entry";
    if (isCurrent) {
      entry.classList.add("is-current");
      entry.setAttribute("aria-current", "true");
    }
    // The visible name, modes and mastery are real text; the label adds the
    // "Open/Current" verb without hiding them from a screen reader (review #16).
    entry.setAttribute(
      "aria-label",
      `${isCurrent ? "Current deck, " : "Open "}${deck.name} — ${deckModeHint(deck)} · ${Math.round(store.unitMastery(deck.cards) * 100)}% known`
    );

    const mark = document.createElement("span");
    mark.className = "home-deck-entry__mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = isCurrent ? "▸" : "";

    const label = document.createElement("span");
    label.className = "home-deck-entry__label";

    const nameRow = document.createElement("span");
    nameRow.className = "home-deck-entry__name-row";
    const name = document.createElement("span");
    name.className = "home-deck-entry__name";
    name.textContent = deck.name;
    if (isCurrent) {
      const cur = document.createElement("span");
      cur.className = "home-deck-entry__cur";
      cur.textContent = "Current";
      name.append(" ", cur);
    }

    const dots = document.createElement("span");
    dots.className = "home-deck-entry__dots";
    dots.setAttribute("aria-hidden", "true");

    const mastery = Math.round(store.unitMastery(deck.cards) * 100);
    const masteryEl = document.createElement("span");
    masteryEl.className = "home-deck-entry__mastery";
    masteryEl.textContent = String(mastery);
    const pct = document.createElement("small");
    pct.textContent = "%";
    masteryEl.append(pct);
    nameRow.append(name, dots, masteryEl);

    const modes = document.createElement("span");
    modes.className = "home-deck-entry__modes";
    modes.textContent = deckModeHint(deck);
    label.append(nameRow, modes);

    entry.append(mark, label);
    entry.addEventListener("click", () => {
      // A deck entry opens the deck-detail / mode-chooser surface (#28); the
      // console keeps the quick-resume path.
      store.setDeck(id);
      this.openPractice();
    });
    return entry;
  }

  /** One table-of-contents row/chip for a language chapter (#16). */
  renderContentsItem(group, index, currentId) {
    const code = group.members[0]?.deck?.lang || "";
    // Match on membership, so a mixed (no-language) group and a deck with an
    // unlisted tag both mark the right row (review #16, defect 6).
    const isOn = group.members.some((m) => m.id === currentId);
    const li = document.createElement("li");
    li.className = "home-contents__item";
    if (isOn) li.classList.add("is-on");
    const link = document.createElement("a");
    link.className = "home-contents__link";
    if (isOn) link.setAttribute("aria-current", "true");
    link.href = `#home-chapter-${index + 1}`;
    // Scroll to and focus the chapter instead of pushing a history entry / hash
    // change. Activation is handled explicitly so the global Enter-to-start
    // handler never sees it (review #16). The href keeps the link reachable.
    const go = () => {
      const chapter = document.getElementById(`home-chapter-${index + 1}`);
      if (!chapter) return;
      if (chapter.scrollIntoView) chapter.scrollIntoView({ block: "start" });
      if (chapter.focus) chapter.focus({ preventScroll: true });
    };
    link.addEventListener("click", (e) => {
      e.preventDefault();
      go();
    });
    link.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      go();
    });

    const tick = document.createElement("span");
    tick.className = "home-contents__tick";
    tick.setAttribute("aria-hidden", "true");
    tick.style.setProperty("--c", `var(${categoryForLang(code)})`);

    const label = document.createElement("span");
    label.className = "home-contents__name";
    const native = nativeLanguageName(code);
    label.textContent = native || group.lang;
    // Only tag the label with the deck's language when the label is its native
    // name; a fallback group name is English (review #16).
    if (code && native) label.setAttribute("lang", code);

    const count = document.createElement("span");
    count.className = "home-contents__count";
    count.textContent = String(group.members.length);

    const name = native || group.lang;
    link.setAttribute("aria-label", `${name} — ${group.members.length} deck${group.members.length === 1 ? "" : "s"}`);
    link.append(tick, label, count);
    li.append(link);
    return li;
  }

  showMilestoneModal() {
    const elapsedSec = Math.max(1, (Date.now() - this.sessionStartTime) / 1000);
    const pace = (elapsedSec / Math.max(1, this.sessionCardsCleared)).toFixed(1);
    if (this.el.milestoneCards) this.el.milestoneCards.textContent = String(this.sessionCardsCleared);
    if (this.el.milestonePace) this.el.milestonePace.textContent = `${pace}s`;
    if (this.el.milestoneStreak) this.el.milestoneStreak.textContent = String(this.store.session.streak);
    if (this.el.milestoneModal && typeof this.el.milestoneModal.showModal === "function") {
      this.el.milestoneModal.showModal();
    }
  }

  bindServiceWorker() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    // Register service worker with cache-busting query parameter
    navigator.serviceWorker.register("./sw.js?v=57").catch(() => {});

    // A controller already present means this is an update, not the first install
    // (the new worker's clients.claim() fires controllerchange on first load too).
    let hadController = Boolean(navigator.serviceWorker.controller);
    const reloadKey = "reflex_sw_reload";

    // Listen for controllerchange when a new service worker claims the client
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController) {
        // First install: this page is now controlled; refresh live data only.
        hadController = true;
        if (this.store) {
          this.store.init().then(() => {
            this.renderDeck();
            this.renderHomeHub();
          }).catch(() => {});
        }
        return;
      }
      // An update: reload once so the new app runs instead of the stale shell
      // the outgoing worker cached. Guards: one reload per page load, plus a
      // short session-storage window so edge skew cannot reload repeatedly.
      if (refreshing) return;
      try {
        if (Date.now() - Number(sessionStorage.getItem(reloadKey) || 0) < 10000) return;
        sessionStorage.setItem(reloadKey, String(Date.now()));
      } catch { /* no sessionStorage: the once-per-page guard still holds */ }
      refreshing = true;
      window.location.reload();
    });
  }

  bindEngine() {
    const { el, engine, store } = this;

    engine.addEventListener("card", ({ detail: { card } }) => {
      this.audio.stopAll();
      el.card.className = "card";
      el.cardBadge.textContent = "";
      el.reveal.hidden = true;
      el.input.value = "";
      el.input.classList.remove("is-correcting");
      if (!card) {
        el.input.disabled = el.btnReveal.disabled = true;
        this.setCardImage(null);
        this.showCardMessage("No units selected", "Open the deck menu to choose what to drill.");
        this.updateStats();
        return;
      }
      const isReview = this.routeController.activeRoute === Routes.SENSORY_FLASH;
      // Review is "no typing, no grading" (#114): the input stays disabled and
      // never takes focus.
      el.input.disabled = el.btnReveal.disabled = isReview;
      el.btnReveal.textContent = "Reveal";
      el.input.placeholder = "Type the answer";

      // Lookahead queue buffering. Only the audio-first route speaks on mount: in a
      // typing drill the answer is still unknown, so speech there plays on reveal.
      const pool = store.pool();
      const currentIdx = pool.findIndex((c) => c.id === card.id);
      if (currentIdx !== -1) {
        this.audio.preloadQueue(pool, currentIdx, { stumbleQueue: this.store.stumbleQueue });
      }
      if (isReview) {
        // Hand the card to the route so its pacing, tap surface and auto-advance
        // loop drive the audio-first stage. Exposure is written on the first
        // reveal, not here (#114); Drill never counts as exposure.
        this.routeController.mountCard(card);
      }

      // Dynamic cloze rendering vs standard prompt. Review never renders the live
      // cloze input (#114): a sentence front shows the blank as a gap, so typing
      // is impossible and no input can take focus.
      if (isReview) {
        document.body.classList.remove("has-cloze");
        this.activeClozeInput = null;
        if (card.cloze) {
          el.prompt.replaceChildren(renderClozeGap(card.cloze));
          el.prompt.dataset.size = "cloze";
        } else {
          el.prompt.textContent = card.prompt;
          el.prompt.dataset.size = sizeFor(card.prompt);
        }
      } else if (card.cloze) {
        document.body.classList.add("has-cloze");
        const { container, input: inlineInput } = renderCloze(card.cloze, {
          onInput: (_e, val) => {
            el.input.value = val;
            this.routeController.handleInput(val);
            engine.input(val);
          }
        });
        this.activeClozeInput = inlineInput;
        el.prompt.replaceChildren(container);
        el.prompt.dataset.size = "cloze";
        if (inlineInput) {
          inlineInput.addEventListener("compositionstart", (e) => this.routeController.handleCompositionStart(e));
          inlineInput.addEventListener("compositionupdate", (e) => this.routeController.handleCompositionUpdate(e));
          inlineInput.addEventListener("compositionend", (e) => this.routeController.handleCompositionEnd(e));
          inlineInput.addEventListener("keydown", (e) => {
            this.routeController.handleKeyDown(e);
            if (e.key === "Enter" && !e.isComposing && this.routeController.activeRoute !== Routes.STRICT_PRODUCTION) {
              e.preventDefault();
              engine.giveUp(inlineInput.value);
            }
          });
          if (!el.practice.open && !el.settings.open) inlineInput.focus({ preventScroll: true });
        }
      } else {
        const isClozeRoute = this.routeController.activeRoute === Routes.CONTEXT_CLOZE || this.routeController.activeRoute === Routes.VARIABLE_CLOZE;
        if (!isClozeRoute) {
          document.body.classList.remove("has-cloze");
        }
        this.activeClozeInput = null;
        el.prompt.textContent = card.prompt;
        el.prompt.dataset.size = sizeFor(card.prompt);
      }

      el.hint.textContent = card.subtitle || "";
      const defaultHintsOn = this.store.state.prefs.defaultShowHints !== false;
      const sessionHintsOn = this.sessionShowHints && defaultHintsOn;
      el.hint.hidden = !sessionHintsOn || !card.subtitle;
      this.setCardImage(card);
      this.updateStats();
      if (!isReview && !card.cloze && !el.practice.open && !el.settings.open) el.input.focus({ preventScroll: true });
      this.renderReviewControls();
    });

    engine.addEventListener("visual-reinforcement", ({ detail: { canonical, duration = 220 } }) => {
      if (canonical && el.card) {
        el.card.classList.add("is-accent-flash");
        setTimeout(() => el.card.classList.remove("is-accent-flash"), duration);
      }
    });

    this.routeController.addEventListener("visual-reinforcement", ({ detail: { canonical, duration = 220 } }) => {
      if (canonical && el.card) {
        el.card.classList.add("is-accent-flash");
        setTimeout(() => el.card.classList.remove("is-accent-flash"), duration);
      }
    });

    engine.addEventListener("correct", ({ detail }) => {
      this.audio.stopAll();
      const currentCard = engine.card || detail?.card;
      if (currentCard) {
        this.audio.clearStumbled(currentCard);
      }
      if (this.activeClozeInput && document.body.contains(this.activeClozeInput)) {
        this.activeClozeInput.classList.remove("is-correcting");
      }
      el.card.classList.add("is-correct", "is-accent-flash");
      el.cardBadge.textContent = "✓";
      setTimeout(() => el.card.classList.remove("is-accent-flash"), 220);

      this.sessionCardsCleared++;
    });

    // A gated sprint ends itself (#54): a Drill sprint shows the summary instead
    // of the old every-15-correct modal. Zen never interrupts. A Review sprint is
    // exposure, not a scored result, so it is not celebrated (#111): it stops at
    // its size and returns to the practice surface.
    engine.addEventListener("sprint-complete", () => {
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) {
        this.showHomeHub();
        this.openPractice();
        return;
      }
      this.showMilestoneModal();
    });

    engine.addEventListener("miss", ({ detail }) => {
      this.audio.stopAll();
      const failedCard = engine.card || detail?.card;
      if (failedCard) {
        this.audio.retainStumbled(failedCard);
      }
      el.card.classList.add("is-miss");
      el.cardBadge.textContent = "✕";
      el.answer.textContent = detail?.answer || "";
      el.reveal.hidden = false;
      el.input.value = "";
      el.input.placeholder = "Type it to continue";
      el.input.classList.add("is-correcting");
      el.btnReveal.disabled = true;
      if (this.activeClozeInput && document.body.contains(this.activeClozeInput)) {
        this.activeClozeInput.value = "";
        this.activeClozeInput.classList.add("is-correcting");
        this.activeClozeInput.placeholder = "";
        this.activeClozeInput.focus({ preventScroll: true });
      }
      this.missCount++;
      if (this.missCount <= 3) el.helpLine.textContent = "Type the answer shown to move on.";
      // The answer is on screen now, so speaking it is reinforcement, not a spoiler.
      if (failedCard) this.audio.playCurrent(failedCard, "reveal");
    });


    engine.addEventListener("corrected", () => {
      if (engine.card) {
        this.audio.clearStumbled(engine.card);
      }
      el.card.classList.remove("is-miss");
      el.card.classList.add("is-correct");
      el.cardBadge.textContent = "✓";
      if (this.activeClozeInput && document.body.contains(this.activeClozeInput)) {
        this.activeClozeInput.classList.remove("is-correcting");
      }
      if (this.missCount <= 3) el.helpLine.textContent = "Enter or Reveal shows the answer.";
    });

    engine.addEventListener("nudge", () => {
      const activeInput = (this.activeClozeInput && document.body.contains(this.activeClozeInput))
        ? this.activeClozeInput
        : el.input;
      activeInput.classList.remove("nudge");
      void activeInput.offsetWidth;
      activeInput.classList.add("nudge");
    });

    engine.addEventListener("pool", () => this.updateStats());
    store.addEventListener("stats-changed", () => this.updateStats());
    store.addEventListener("deck-changed", () => {
      // The engine clears its own history and first-reveal track before dealing
      // the new deck's first card, so the exposure counter resets with them (#114).
      this.sessionCardsSeen = 0;
      this.renderDeck();
      // Home shows the deck walls and the Start/Resume hero, so a deck switch
      // must refresh them live (#27).
      if (document.body.dataset.view === "home") this.renderHomeHub();
    });
    store.addEventListener("deck-updated", () => this.renderDeck());
    store.addEventListener("units-changed", () => this.renderDeckButton());
    store.addEventListener("save-failed", () => this.toast("Storage is full or blocked — progress may not be saved.", true));
  }

  showCardMessage(title, hint) {
    this.el.prompt.textContent = title;
    this.el.prompt.dataset.size = "message";
    this.el.hint.textContent = hint;
  }

  updateStats() {
    const { correct, attempts, streak } = this.store.session;
    this.el.statStreak.textContent = streak;
    this.el.statAccuracy.textContent = attempts ? `${Math.round((correct / attempts) * 100)}%` : "–";
    this.el.statPool.textContent = this.store.pool().length;
    if (this.el.sensoryHudText) {
      // Exposure route: report cards seen, never a score or streak (#25).
      const seen = this.sessionCardsSeen;
      this.el.sensoryHudText.textContent = `${seen} seen · ${this.store.pool().length} cards`;
    }
  }

  /** Applies the deck's language/direction to prompt and input. */
  applyLanguage(deck) {
    const lang = deck?.lang || "";
    const dir = deck?.dir || (RTL.has(lang.split("-")[0]) ? "rtl" : "auto");
    setAttr(this.el.prompt, "lang", lang);
    this.el.prompt.dir = dir;
    const answerLang = deck?.romanization === "pinyin" ? "zh-Latn-pinyin" : deck?.answerLang || "";
    setAttr(this.el.input, "lang", answerLang);
    setAttr(this.el.answer, "lang", answerLang);
    this.el.input.dir = "auto";
  }

  renderDeck() {
    const deck = this.store.currentDeck;
    this.applyLanguage(deck);
    this.audio.setSpeechLang(deck?.lang || "");
    this.renderDeckButton();
    if (this.el.practice.open) this.renderPractice();
  }

  renderDeckButton() {
    const deck = this.store.currentDeck;
    const route = this.routeController?.activeRoute || Routes.REFLEX;
    const modeLabel = ROUTE_LABELS[route] || "Practice";
    this.el.deckName.textContent = deck?.name || "No deck";
    // The button opens the modes/setup surface (#28), so it shows the deck and
    // the active mode, not a deck-switcher cue.
    this.el.deckMeta.textContent = deck ? modeLabel : "";
    if (this.el.btnPractice) {
      this.el.btnPractice.setAttribute(
        "aria-label",
        deck ? `${deck.name} — ${modeLabel}. Modes and setup.` : "Modes and setup"
      );
    }
    this.updateStats();
  }

  /* ---------------- sheets ---------------- */

  /* ---------------- sheets & modals ---------------- */

  bindSheets() {
    const { el, engine } = this;
    const open = (dlg, render) => {
      if (!dlg) return;
      if (typeof render === "function") render();
      if (typeof dlg.showModal === "function") dlg.showModal();
    };

    el.btnPractice?.addEventListener("click", () => this.openPractice());
    el.btnSettings?.addEventListener("click", () => open(el.settings, () => this.renderSettings()));

    // Manage / Library (#31): opened from Settings and from the deck surface,
    // and holding the heavy sections.
    el.btnOpenManage?.addEventListener("click", () => {
      if (el.settings?.open) el.settings.close();
      open(el.manage, () => this.renderManage());
    });

    el.btnManageDeck?.addEventListener("click", () => {
      if (el.practice?.open) el.practice.close();
      open(el.manage, () => this.renderManage());
    });

    // "Edit cards" on the deck surface (#31) edits the current deck (#28).
    el.btnEditCardsDeck?.addEventListener("click", () => {
      const deck = this.store.currentDeck;
      if (!deck) return;
      this.openTabularDeckBuilder(deck);
    });

    // "Start · N cards" launches the drill with the chosen setup.
    el.btnStart?.addEventListener("click", () => this.startQuickResume());

    // Kid mode: launch the selected mode locked (#29). The lock, not the mode,
    // honours the 2s-hold exit; scoring still follows the mode.
    el.btnKidStart?.addEventListener("click", () => {
      this.routeController.enterLock();
      // A locked manual Review could dead-end, so the kid launch forces auto
      // until #106 gives the lock its own rules (#114).
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) {
        this.routeController.setPace("auto");
        this.renderPaceControl();
      }
      this.startQuickResume();
    });

    for (const dlg of [el.practice, el.settings, el.manage]) {
      if (!dlg) continue;
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg || e.target.closest("[data-close]")) dlg.close();
      });
      dlg.addEventListener("close", () => {
        // Only grab the drill input when the stage is showing; on Home it would
        // open a mobile keyboard and steal focus from the opener (#28).
        if (document.body.dataset.view === "stage") el.input?.focus({ preventScroll: true });
      });
    }

    el.modeSelect?.addEventListener("change", () => this.store.setMode(el.modeSelect.value));

    el.routeList?.addEventListener("change", (e) => {
      if (e.target?.name === "route" && e.target.value) {
        // The Drill blank chips pick the target strategy (#109); the strategy is
        // in memory only (the route is not persisted, #112). Selecting a chip
        // while another mode is active returns to Drill (the session route stays
        // the field-driven Drill route, so a word card in a mixed deck still
        // types from memory with its answer row visible).
        if (e.target.value === Routes.CONTEXT_CLOZE || e.target.value === Routes.VARIABLE_CLOZE) {
          this.blankStrategy = e.target.value === Routes.VARIABLE_CLOZE ? "least" : "word";
          this.engine.setBlankStrategy?.(this.blankStrategy);
          if (modeForRoute(this.routeController.activeRoute).id !== "drill") {
            this.routeController.switchRoute(this.#drillRoute());
          }
          this.renderModeCards(this.store.currentDeck);
          return;
        }
        this.routeController.switchRoute(e.target.value);
      }
    });

    el.runZen?.addEventListener("click", () => {
      this.store.setRun("zen", this.store.sprintSize);
      this.renderRunControl();
    });
    el.runSprint?.addEventListener("click", () => {
      this.store.setRun("sprint", this.store.sprintSize);
      this.renderRunControl();
    });
    el.sprintSize?.addEventListener("change", () => {
      this.store.setRun("sprint", Number(el.sprintSize.value));
      this.renderRunControl();
    });

    // Module 2: Bidirectional Role Matrix
    if (el.roleFrontSelect && el.roleBackSelect) {
      el.roleFrontSelect.addEventListener("change", () => {
        this.engine.setRoles(el.roleFrontSelect.value, el.roleBackSelect.value);
        this.#onRolesChanged();
      });
      el.roleBackSelect.addEventListener("change", () => {
        this.engine.setRoles(el.roleFrontSelect.value, el.roleBackSelect.value);
        this.#onRolesChanged();
      });
      el.btnRoleSwapModal?.addEventListener("click", () => {
        const temp = el.roleFrontSelect.value;
        el.roleFrontSelect.value = el.roleBackSelect.value;
        el.roleBackSelect.value = temp;
        this.engine.setRoles(el.roleFrontSelect.value, el.roleBackSelect.value);
        this.#onRolesChanged();
      });
    }

    // Module 2: Session Hint Control
    if (el.sessionShowHints) {
      el.sessionShowHints.addEventListener("change", () => {
        this.sessionShowHints = el.sessionShowHints.checked;
        if (el.hint && this.engine.card) {
          el.hint.hidden = !this.sessionShowHints || !this.engine.card.subtitle;
        }
      });
    }

    // Module 3: Active Drill Staging & In-Drill Header Toggles
    if (el.btnHintToggle) {
      el.btnHintToggle.addEventListener("click", () => {
        if (!this.engine.card) return;
        el.hint.hidden = !el.hint.hidden;
      });
    }

    if (el.btnRoleFlip) {
      el.btnRoleFlip.addEventListener("click", () => {
        this.engine.flipRoles();
        if (el.roleFrontSelect && el.roleBackSelect) {
          el.roleFrontSelect.value = this.engine.activePromptRole;
          el.roleBackSelect.value = this.engine.activeTargetRole;
        }
        this.#onRolesChanged();
        this.toast("Swapped front and back.");
      });
    }

    // Desktop Keyboard Shortcuts
    window.addEventListener("keydown", (e) => {
      if (el.stage.hidden) return;
      // The audio stage is hands-off: no role flips or hint toggles from a stray key.
      if (this.routeController.activeRoute === Routes.SENSORY_FLASH) return;
      if (e.key === "Tab") {
        e.preventDefault();
        this.engine.flipRoles();
        if (el.roleFrontSelect && el.roleBackSelect) {
          el.roleFrontSelect.value = this.engine.activePromptRole;
          el.roleBackSelect.value = this.engine.activeTargetRole;
        }
        this.#onRolesChanged();
        this.toast("Swapped front and back.");
      } else if (
        (e.key === "h" || e.key === "H") &&
        (e.altKey || (document.activeElement !== el.input && document.activeElement !== this.activeClozeInput))
      ) {
        if (this.engine.card) {
          e.preventDefault();
          el.hint.hidden = !el.hint.hidden;
        }
      }
    });

    el.btnAll?.addEventListener("click", () => {
      this.store.setUnits(this.store.allUnitKeys());
      this.renderUnits();
    });

    el.btnNone?.addEventListener("click", () => {
      this.store.setUnits([]);
      this.renderUnits();
    });

    el.btnDeleteDeck?.addEventListener("click", () => {
      const btn = el.btnDeleteDeck;
      if (!confirmTap(btn, "Tap again to delete")) return;
      const name = this.store.currentDeck?.name;
      this.store.deleteDeck(this.store.currentDeckId);
      this.renderPractice();
      this.toast(`Deleted “${name}”.`);
    });
  }

  /** Open the deck-detail / mode-chooser surface (#28). */
  openPractice() {
    const dlg = this.el.practice;
    if (!dlg) return;
    this.renderPractice();
    if (typeof dlg.showModal === "function") dlg.showModal();
  }

  renderPractice() {
    const { el, store } = this;
    const deck = store.currentDeck;

    // The surface is about the current deck (#28): name, language, size, mastery.
    // The header is a console block (#58): eyebrow, the title in the deck's own
    // script, and a monospace meter readout.
    if (el.deckDetailName) {
      el.deckDetailName.textContent = deck?.name || "No deck";
      setAttr(el.deckDetailName, "lang", deck?.lang || "");
    }
    if (el.deckDetailMeta) {
      const cards = deck?.cards?.length || 0;
      const mastery = deck ? Math.round(store.unitMastery(deck.cards) * 100) : 0;
      el.deckDetailMeta.textContent = deck
        ? `${languageName(deck.lang)} · ${cards} card${cards === 1 ? "" : "s"} · ${mastery}% known`
        : "";
    }
    const consoleHead = el.deckDetailName?.closest(".deck-detail-head");
    if (consoleHead) consoleHead.style.setProperty("--c", `var(${categoryForLang(deck?.lang)})`);
    this.#renderDeckMeters(deck);

    if (el.modeSelect) {
      el.modeSelect.replaceChildren(
        ...modesForDeck(deck).map((m) => new Option(m.label, m.value, false, m.value === store.mode))
      );
    }

    this.renderRunControl();
    this.renderPaceControl();
    this.#syncDrillRoute();
    this.renderModeCards(deck);

    if (el.roleFrontSelect && el.roleBackSelect) {
      // The role matrix lists the deck's own fields (#41); a fieldless deck
      // falls back to the legacy script/phonetic/gloss trio.
      const roles = roleOptionsFor(deck);
      el.roleFrontSelect.replaceChildren(...roles.map((r) => new Option(r.label, r.id)));
      el.roleBackSelect.replaceChildren(...roles.map((r) => new Option(r.label, r.id)));
      const promptDefault = this.engine.activePromptRole || deck?.defaultPair?.prompt?.[0] || roles[0]?.id || "";
      const targetDefault = this.engine.activeTargetRole || deck?.defaultPair?.target || roles[1]?.id || roles[0]?.id || "";
      el.roleFrontSelect.value = promptDefault;
      el.roleBackSelect.value = targetDefault;
    }

    if (el.sessionShowHints) {
      el.sessionShowHints.checked = this.sessionShowHints;
    }

    if (el.btnDeleteDeck) {
      el.btnDeleteDeck.hidden = !deck || deck.builtIn;
    }
    // Deck authoring lives on the deck surface now (#31): edit the current deck.
    if (el.btnEditCardsDeck) {
      el.btnEditCardsDeck.hidden = !deck;
    }
    this.renderUnits();
  }

  /** One cell of the monospace meter readout (#58). */
  #meter(label, value, small = "") {
    const cell = document.createElement("div");
    cell.className = "ci-meter";
    const k = document.createElement("span");
    k.className = "ci-meter__k";
    k.textContent = label;
    const v = document.createElement("span");
    v.className = "ci-meter__v";
    v.textContent = value;
    if (small) {
      const s = document.createElement("small");
      s.textContent = small;
      v.append(s);
    }
    cell.append(k, v);
    return cell;
  }

  /**
   * The console's instrument cluster on the practice surface (#58): mastery,
   * cards and exposure. Decorative duplicates of values announced elsewhere, so
   * the container is aria-hidden.
   */
  #renderDeckMeters(deck) {
    const el = this.el.deckMeters;
    if (!el) return;
    const cards = deck?.cards || [];
    const mastery = deck ? Math.round(this.store.unitMastery(cards) * 100) : 0;
    const exposure = deck ? this.store.exposureOf(cards) : { seen: 0, total: 0 };
    el.replaceChildren(
      this.#meter("Mastery", String(mastery), "%"),
      this.#meter("Cards", String(cards.length)),
      this.#meter("Exposure", String(exposure.seen), `/${exposure.total}`)
    );
  }

  /**
   * The two modes (#108) as cards: Drill and Review. A mode with variants shows
   * its options as radios inside the card; an unavailable option is disabled
   * with its reason. A mode whose routes are all unavailable renders dimmed with
   * the reason. Selecting a route fires `change` (bound once), so focus stays.
   */
  renderModeCards(deck) {
    const el = this.el;
    if (!el.routeList) return;
    const routes = routesForDeck(deck);
    const avail = new Map(routes.map((r) => [r.value, r]));
    const active = this.routeController.activeRoute;
    // The Drill blank chips are a sentence-deck variant only (#109): a word deck
    // has no sentence to blank, so it shows the bare mode card.
    const sentenceDeck = deckCapabilities(deck).content === DeckContent.SENTENCES;

    // A deck change can hide the active route; fall back to Drill (#24).
    if (!avail.get(active)?.available) {
      this.routeController.switchRoute(Routes.REFLEX);
    }
    const current = this.routeController.activeRoute;

    const cards = MODES.map((mode) => {
      // The Drill blank chips are a sentence-deck variant only (#109); every
      // other mode reflects a single route (the field-driven one for Drill on a
      // word deck, the audio route for Review).
      const modeOptions = mode.id === "drill" && !sentenceDeck ? [] : mode.options;
      const raw = modeOptions.length
        ? modeOptions
        : [{ id: mode.id, label: "", route: mode.id === "drill" ? this.#drillRoute() : mode.routes[0] }];
      const options = raw.map((o) => ({ ...o, info: avail.get(o.route) }));
      const anyAvailable = mode.routes.some((r) => avail.get(r)?.available);

      // A mode with no variant control (Drill on a word deck, Review) carries a
      // bare, visually hidden radio, so the card itself must be its label and the
      // whole card the click target (#63). A mode with option chips keeps a
      // <div>: a <label> must not contain the <label class="mode-opt"> chips.
      const card = document.createElement(anyAvailable && !modeOptions.length ? "label" : "div");
      card.className = `mode-card${anyAvailable ? "" : " mode-card--disabled"}`;
      card.dataset.mode = mode.id;
      // A channel row carries the deck's language colour (#58).
      card.style.setProperty("--c", `var(${categoryForLang(deck?.lang)})`);

      const body = document.createElement("span");
      body.className = "mode-card__body";
      const head = document.createElement("span");
      head.className = "mode-card__head";
      const label = document.createElement("span");
      label.className = "mode-card__label";
      label.textContent = mode.label;
      head.append(label);
      const tag = document.createElement("span");
      tag.className = `mode-card__tag mode-card__tag--${mode.tag}`;
      tag.textContent = ROUTE_TAG_LABELS[mode.tag] || mode.tag;
      head.append(tag);
      const text = document.createElement("span");
      text.className = "mode-card__text";
      text.textContent = anyAvailable
        ? mode.blurb
        : (options.find((o) => !o.info?.available)?.info?.reason || mode.blurb);
      body.append(head, text);

      if (anyAvailable && modeOptions.length) {
        const opts = document.createElement("span");
        opts.className = "mode-card__opts";
        opts.setAttribute("role", "radiogroup");
        opts.setAttribute("aria-label", `${mode.label} ${mode.optionLabel}`);
        for (const o of options) {
          const lab = document.createElement("label");
          lab.className = "mode-opt";
          const input = document.createElement("input");
          input.type = "radio";
          input.name = "route";
          input.className = "mode-card__radio";
          input.value = o.route;
          // A Drill blank chip checks only when Drill is the active mode (#109),
          // so selecting Review does not leave a Drill chip and Review both
          // checked under the same radio group.
          const drillActive = modeForRoute(current).id === "drill";
          input.checked = (mode.id === "drill" ? drillActive && o.route === this.#blankRoute() : o.route === current) && o.info?.available;
          input.disabled = !o.info?.available;
          if (!o.info?.available && o.info?.reason) lab.title = o.info.reason;
          const span = document.createElement("span");
          span.textContent = o.label;
          lab.append(input, span);
          opts.append(lab);
        }
        body.append(opts);
      } else if (anyAvailable) {
        // A mode with no variant control (Drill on a word deck, Review): the card
        // itself carries the radio (Drill's value follows the field you type).
        const first = options.find((o) => o.info?.available) || options[0];
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "route";
        input.className = "mode-card__radio";
        input.value = first.route;
        input.checked = mode.routes.includes(current);
        input.disabled = !first.info?.available;
        card.append(input);
      }
      card.append(body);
      return card;
    });
    el.routeList.replaceChildren(...cards);
    if (el.routeAbsent) el.routeAbsent.replaceChildren();
  }

  renderUnits() {
    const { el, store } = this;
    if (!el.unitList) return;
    const selected = store.selectedUnits;
    const deck = store.currentDeck;
    const frag = document.createDocumentFragment();

    let groupIndex = 0;
    for (const [group, units] of Object.entries(store.hierarchy())) {
      const keys = Object.values(units).map((cards) => unitKey(cards[0]));
      const allOn = keys.every((k) => selected.has(k));
      const groupCards = Object.values(units).reduce((n, cards) => n + cards.length, 0);

      const section = document.createElement("section");
      section.className = "unit-group";
      // A numbered chapter head (#58), matching Home's wide numbered blocks.
      const head = document.createElement("div");
      head.className = "unit-group__head ci-chapter";
      const num = document.createElement("span");
      num.className = "ci-chapter__num";
      num.textContent = String(++groupIndex).padStart(2, "0");
      num.setAttribute("aria-hidden", "true");
      const title = document.createElement("h4");
      title.className = "ci-chapter__name";
      title.textContent = group;
      const groupCount = document.createElement("span");
      groupCount.className = "ci-chapter__count";
      groupCount.textContent = `${groupCards} card${groupCards === 1 ? "" : "s"}`;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "chip";
      toggle.textContent = allOn ? "None" : "All";
      toggle.setAttribute("aria-label", `${allOn ? "Deselect" : "Select"} all in ${group}`);
      toggle.addEventListener("click", () => {
        store.toggleUnits(keys, !allOn);
        this.renderUnits();
      });
      head.append(num, title, groupCount, toggle);

      const grid = document.createElement("div");
      grid.className = "unit-grid";
      let unitIndex = 0;
      for (const [unit, cards] of Object.entries(units)) {
        const key = unitKey(cards[0]);
        const on = selected.has(key);
        const mastery = store.unitMastery(cards);
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "unit";
        tile.setAttribute("aria-pressed", String(on));
        tile.style.setProperty("--mastery", mastery.toFixed(2));

        const unitNum = document.createElement("span");
        unitNum.className = "unit__num";
        unitNum.textContent = String(++unitIndex).padStart(2, "0");
        unitNum.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "unit__name";
        name.textContent = unit;
        const count = document.createElement("span");
        count.className = "unit__count";
        count.textContent = `${cards.length} · ${Math.round(mastery * 100)}% known`;
        const preview = document.createElement("span");
        preview.className = "unit__preview";
        setAttr(preview, "lang", deck?.lang || "");
        const shown = cards.slice(0, PREVIEW_TOKENS).map((c) => cardView(deck, c).prompt);
        preview.textContent = shown.join(" ") + (cards.length > PREVIEW_TOKENS ? " …" : "");
        const bar = document.createElement("span");
        bar.className = "unit__bar";
        bar.setAttribute("aria-hidden", "true");

        tile.append(unitNum, name, count, preview, bar);
        tile.addEventListener("click", () => {
          const now = tile.getAttribute("aria-pressed") !== "true";
          tile.setAttribute("aria-pressed", String(now));
          store.toggleUnits([key], now);
          const groupOn = keys.every((k) => store.selectedUnits.has(k));
          toggle.textContent = groupOn ? "None" : "All";
          this.updateStartButton();
        });
        grid.append(tile);
      }
      section.append(head, grid);
      frag.append(section);
    }
    el.unitList.replaceChildren(frag);
    this.updateStartButton();
  }

  updateStartButton() {
    if (!this.el.btnStart) return;
    const n = this.store.pool().length;
    this.el.btnStart.textContent = n ? `Start · ${n} card${n === 1 ? "" : "s"}` : "Choose at least one unit";
    this.el.btnStart.disabled = n === 0;
  }

  /* ---------------- Module 1: Manage / Library and Settings (#31) ---------------- */

  switchManageTab(tabId) {
    const tabs = [
      { btn: this.el.tabDecks, panel: this.el.panelDecks, id: "tabDecks" },
      { btn: this.el.tabBackup, panel: this.el.panelBackup, id: "tabBackup" },
      { btn: this.el.tabSync, panel: this.el.panelSync, id: "tabSync" },
      { btn: this.el.tabCloud, panel: this.el.panelCloud, id: "tabCloud" }
    ];

    for (const t of tabs) {
      if (!t.btn || !t.panel) continue;
      const isActive = t.id === tabId;
      t.btn.setAttribute("aria-selected", String(isActive));
      t.btn.classList.toggle("is-active", isActive);
      t.panel.hidden = !isActive;
    }

    if (tabId === "tabDecks") this.renderSettingsDecks();
    if (tabId === "tabBackup") this.renderSettingsBackup();
  }

  /** Settings is preferences only (#31). */
  renderSettings() {
    const { el, store } = this;
    if (el.optDefaultHints) {
      el.optDefaultHints.checked = store.state.prefs.defaultShowHints !== false;
    }
    if (el.optAudio) {
      el.optAudio.checked = store.state.prefs.audioEnabled !== false;
    }
    if (el.optSlowSpeech) {
      el.optSlowSpeech.checked = store.state.prefs.slowSpeech === true;
    }
    this.renderReviewPacing();
  }

  /** The heavy sections that moved into Manage (#31). */
  renderManage() {
    this.renderSettingsDecks();
    this.renderSettingsBackup();
    this.renderCloud();

    const { el, sync, store } = this;
    if (el.ghToken) el.ghToken.value = sync.config.token || "";
    if (el.ghRepo) el.ghRepo.value = sync.config.repo || "";
    if (el.ghPath) el.ghPath.value = sync.config.filePath || "reflex-data.json";
    const last = store.state.sync.lastSynced;
    if (el.syncStatus) {
      el.syncStatus.textContent = last ? `Last synced ${timeAgo(last)}` : "";
      el.syncStatus.className = "status";
    }
  }

  renderSettingsDecks() {
    const { el, store } = this;
    if (!el.settingsDeckSelect) return;

    el.settingsDeckSelect.replaceChildren(
      ...store.deckIds().map((id) => new Option(store.getDeck(id).name, id, false, id === store.currentDeckId))
    );

    const deck = store.currentDeck;
    if (el.deckSummaryName) el.deckSummaryName.textContent = deck?.name || "No deck selected";
    if (el.deckSummaryOrigin) {
      el.deckSummaryOrigin.textContent = deck?.builtIn ? "Built-in deck" : "Custom deck";
      el.deckSummaryOrigin.className = deck?.builtIn ? "badge" : "badge badge--custom";
    }
    if (el.deckSummaryMetrics) {
      const cards = deck?.cards || [];
      const units = new Set(cards.map(unitKey)).size;
      // Mastery stays on Home and the deck surface (#31); no "% known" here.
      el.deckSummaryMetrics.textContent = `${cards.length} cards · ${units} unit${units === 1 ? "" : "s"}`;
      // The console readout (#60): a monospace meter row under the deck name.
      if (el.deckSummaryMeters) {
        el.deckSummaryMeters.replaceChildren(
          this.#meter("Cards", String(cards.length)),
          this.#meter("Units", String(units))
        );
      }
    }
    // The Manage → Decks chapter head carries the deck's language colour (#60).
    if (el.manageCategoryTab) el.manageCategoryTab.style.setProperty("--c", `var(${categoryForLang(deck?.lang)})`);
  }

  renderSettingsBackup() {
    const { el, store } = this;
    const totalDecks = store.deckIds().length;
    const builtInCount = store.builtInOrder.length;
    const customCount = Object.keys(store.state.customDecks).length;
    let totalCards = 0;
    for (const id of store.deckIds()) {
      totalCards += (store.getDeck(id)?.cards || []).length;
    }
    const practicedCount = Object.keys(store.state.progress).length;

    if (el.backupDeckCount) el.backupDeckCount.textContent = String(totalDecks);
    if (el.backupDeckBreakdown) el.backupDeckBreakdown.textContent = `${builtInCount} built-in · ${customCount} custom`;
    if (el.backupTotalCards) el.backupTotalCards.textContent = String(totalCards);
    if (el.backupPracticedCount) el.backupPracticedCount.textContent = String(practicedCount);
  }

  /** Reflects the optional cloud-sync state in the Cloud Sync panel. */
  renderCloud() {
    const { el, cloud } = this;
    const on = cloud.configured;
    if (el.cloudKeyField) el.cloudKeyField.hidden = !on;
    if (el.cloudKeyActions) el.cloudKeyActions.hidden = !on;
    if (el.cloudKey) el.cloudKey.value = on ? cloud.displayKey : "";
    if (el.btnCloudEnable) el.btnCloudEnable.hidden = on;
    if (el.btnCloudSync) el.btnCloudSync.hidden = !on;
    if (el.btnCloudDisable) el.btnCloudDisable.hidden = !on;
    if (el.cloudStatus) {
      const last = cloud.config.lastSynced;
      el.cloudStatus.className = "status";
      el.cloudStatus.textContent = last ? `Last synced ${timeAgo(last)}` : "";
    }
  }

  /** Runs one cloud sync from the Settings panel, with status feedback. */
  async cloudSyncNow() {
    const { el, cloud } = this;
    if (!cloud.configured) return;
    if (el.btnCloudSync) el.btnCloudSync.disabled = true;
    if (el.cloudStatus) {
      el.cloudStatus.className = "status";
      el.cloudStatus.textContent = "Syncing…";
    }
    try {
      await cloud.sync();
      if (el.cloudStatus) {
        el.cloudStatus.className = "status ok";
        el.cloudStatus.textContent = "Synced just now";
      }
      this.renderPractice();
    } catch (err) {
      if (el.cloudStatus) {
        el.cloudStatus.className = "status error";
        el.cloudStatus.textContent = err.message;
      }
    } finally {
      if (el.btnCloudSync) el.btnCloudSync.disabled = false;
    }
  }

  /** Media id -> bytes: the local IndexedDB copy first, then R2 when online. */
  async resolveMedia(card) {
    const id = card?.media;
    if (!isMediaId(id)) return null;
    let blob = await this.media.get(id);
    if (!blob && this.cloud.configured && navigator.onLine !== false) {
      try {
        const res = await fetch(`/api/media/${id}`, {
          headers: { Authorization: `Bearer ${this.cloud.config.key}` }
        });
        if (res.ok) {
          blob = await res.blob();
          await this.media.put(id, blob);
        }
      } catch {
        /* offline or server error — play what we already have */
      }
    }
    return blob ? blob.arrayBuffer() : null;
  }

  /**
   * A display URL for a media id: a blob URL from the local store, else the
   * Worker (when cloud is on and online), else null. The caller owns the URL.
   */
  async resolveMediaUrl(id) {
    if (!isMediaId(id)) return null;
    let blob = await this.media.get(id);
    if (!blob && this.cloud.configured && navigator.onLine !== false) {
      try {
        const res = await fetch(`/api/media/${id}`, {
          headers: { Authorization: `Bearer ${this.cloud.config.key}` }
        });
        if (res.ok) {
          blob = await res.blob();
          await this.media.put(id, blob);
        }
      } catch {
        /* offline or server error — show nothing rather than a broken image */
      }
    }
    return blob ? URL.createObjectURL(blob) : null;
  }

  /** Shows a card's image field above the prompt; revokes the previous object URL. */
  async setCardImage(card) {
    const img = this.el.cardImage;
    if (this._cardImageUrl) {
      URL.revokeObjectURL(this._cardImageUrl);
      this._cardImageUrl = null;
    }
    if (img) {
      img.removeAttribute("src");
      img.hidden = true;
    }
    const id = card?.image;
    if (!img || !id) return;
    const cardId = card.id;
    img.onload = null;
    img.onerror = null;

    // (#87) A deck may carry its own image file as a same-origin path: show it
    // once it loads and keep it hidden on error, so an offline or 404 path is
    // blank rather than a broken-image icon.
    if (!isMediaId(id)) {
      if (!isSameOriginMediaPath(id) || this.engine?.card?.id !== cardId) return;
      img.onload = () => { if (this.engine?.card?.id === cardId) img.hidden = false; };
      img.onerror = () => { img.hidden = true; };
      img.src = id.trim();
      if (img.complete && img.naturalWidth > 0) img.hidden = false;
      return;
    }

    const url = await this.resolveMediaUrl(id);
    // The card may have advanced while the resolve was in flight.
    if (!url || this.engine?.card?.id !== cardId) {
      if (url) URL.revokeObjectURL(url);
      return;
    }
    this._cardImageUrl = url;
    img.src = url;
    img.hidden = false;
  }

  /** Stores a clip locally (the source of truth) and mirrors it to R2 when on. */
  async attachMedia(blob, type) {
    const id = await this.media.put(null, blob, { type });
    if (this.cloud.configured && navigator.onLine !== false) {
      try {
        // Read the bytes up front: a File captured from a file input can be
        // invalidated after the input is reset, which would send an empty body.
        const bytes = await blob.arrayBuffer();
        await fetch(`/api/media/${id}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.cloud.config.key}`,
            "Content-Type": type || blob.type || "application/octet-stream"
          },
          body: bytes
        });
      } catch {
        /* keep the local copy; it uploads on a later sync */
      }
    }
    return id;
  }

  bindSettings() {
    const { el } = this;

    // Tabs (Manage / Library, #31)
    el.tabDecks?.addEventListener("click", () => this.switchManageTab("tabDecks"));
    el.tabBackup?.addEventListener("click", () => this.switchManageTab("tabBackup"));
    el.tabSync?.addEventListener("click", () => this.switchManageTab("tabSync"));
    el.tabCloud?.addEventListener("click", () => this.switchManageTab("tabCloud"));

    // Panel A: Decks
    el.settingsDeckSelect?.addEventListener("change", () => {
      this.store.setDeck(el.settingsDeckSelect.value);
      this.renderSettingsDecks();
      this.renderPractice();
    });

    el.btnNewDeckModal?.addEventListener("click", () => this.openTabularDeckBuilder(null));

    el.btnExportDeck?.addEventListener("click", () => {
      const deck = this.store.currentDeck;
      if (!deck) return;
      const slug = (deck.name || "deck").toLowerCase().replace(/\s+/g, "-");
      downloadJSON(deckForExport(deck), `${slug}.json`);
    });

    el.btnEditCards?.addEventListener("click", () => {
      const deck = this.store.currentDeck;
      if (!deck) return;
      this.openTabularDeckBuilder(deck);
    });

    el.btnImport?.addEventListener("click", () => {
      const { cards, errors } = parseTSV(el.importText.value, this.store.currentDeck);
      if (!cards.length) {
        this.toast(errors[0] || "Paste some cards first.", true);
        return;
      }
      this.store.addCards(this.store.currentDeckId, cards);
      el.importText.value = "";
      const skipped = errors.length ? ` Skipped ${errors.length} line${errors.length === 1 ? "" : "s"} (${errors[0]})` : "";
      this.toast(`Added ${cards.length} card${cards.length === 1 ? "" : "s"}.${skipped}`, Boolean(errors.length));
      this.renderSettingsDecks();
      this.renderPractice();
    });

    // Panel B: Local Backup
    const date = () => new Date().toISOString().slice(0, 10);
    el.btnExportFull?.addEventListener("click", () => {
      downloadJSON(this.store.exportData(), `reflex-backup-${date()}.json`);
    });

    el.btnExportProgress?.addEventListener("click", () => {
      const data = {
        progress: this.store.state.progress,
        session: this.store.session,
        lastSynced: this.store.state.sync.lastSynced
      };
      downloadJSON(data, `reflex-progress-${date()}.json`);
    });

    el.importFile?.addEventListener("change", async () => {
      const file = el.importFile.files[0];
      el.importFile.value = "";
      if (!file) return;
      try {
        const { unrepresented = [] } = this.store.mergeData(await readJSONFile(file), { explicit: true }) || {};
        // A value the merged schema cannot represent must not vanish silently (#89).
        this.toast(
          unrepresented.length
            ? `Backup restored. Field${unrepresented.length === 1 ? "" : "s"} not represented: ${unrepresented.join(", ")}`
            : "Backup restored and merged."
        );
        this.renderManage();
        this.renderPractice();
      } catch (err) {
        this.toast(err.message, true);
      }
    });

    el.btnResetProgress?.addEventListener("click", () => {
      if (!confirmTap(el.btnResetProgress, "Tap again to erase all progress")) return;
      this.store.resetProgress();
      this.renderSettingsBackup();
      this.toast("Progress reset.");
    });

    // Panel C: GitHub Sync
    const saveSync = () =>
      this.sync.saveConfig({
        token: el.ghToken?.value.trim() || "",
        repo: el.ghRepo?.value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$|\/$/g, "") || "",
        filePath: el.ghPath?.value.trim() || "reflex-data.json"
      });

    for (const f of [el.ghToken, el.ghRepo, el.ghPath]) f?.addEventListener("change", saveSync);

    el.btnTestSync?.addEventListener("click", async () => {
      saveSync();
      el.btnTestSync.disabled = true;
      el.syncStatus.className = "status";
      el.syncStatus.textContent = "Testing…";
      try {
        const info = await this.sync.testConnection();
        el.syncStatus.className = "status ok";
        el.syncStatus.textContent = `Connected: ${info.repo} (${info.branch})`;
      } catch (err) {
        el.syncStatus.className = "status error";
        el.syncStatus.textContent = err.message;
      } finally {
        el.btnTestSync.disabled = false;
      }
    });

    el.btnSync?.addEventListener("click", async () => {
      saveSync();
      el.btnSync.disabled = true;
      el.syncStatus.className = "status";
      el.syncStatus.textContent = "Syncing…";
      try {
        await this.sync.sync();
        el.syncStatus.className = "status ok";
        el.syncStatus.textContent = "Synced just now";
        this.engine.next();
      } catch (err) {
        el.syncStatus.className = "status error";
        el.syncStatus.textContent = err.message;
      } finally {
        el.btnSync.disabled = false;
      }
    });

    el.btnPublishDeck?.addEventListener("click", async () => {
      saveSync();
      el.btnPublishDeck.disabled = true;
      el.publishStatus.className = "status";
      el.publishStatus.textContent = "Publishing…";
      try {
        await this.sync.publishDeck(this.store.currentDeckId);
        el.publishStatus.className = "status ok";
        el.publishStatus.textContent = "Deck published to GitHub!";
      } catch (err) {
        el.publishStatus.className = "status error";
        el.publishStatus.textContent = err.message;
      } finally {
        el.btnPublishDeck.disabled = false;
      }
    });

    // Panel D: Cloud Sync (optional, local-first)
    const setCloudStatus = (text, cls = "status") => {
      if (el.cloudStatus) {
        el.cloudStatus.className = cls;
        el.cloudStatus.textContent = text;
      }
    };
    const cloudBusy = (busy) => {
      for (const b of [el.btnCloudEnable, el.btnCloudSync, el.btnCloudConnect]) if (b) b.disabled = busy;
    };

    el.btnCloudEnable?.addEventListener("click", async () => {
      this.cloud.generate();
      this.renderCloud();
      await this.cloudSyncNow();
    });

    el.btnCloudSync?.addEventListener("click", () => this.cloudSyncNow());

    el.btnCloudCopy?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(this.cloud.displayKey);
        setCloudStatus("Key copied.", "status ok");
      } catch {
        el.cloudKey?.select();
        setCloudStatus("Copy failed - select and copy the key.", "status error");
      }
    });

    el.btnCloudConnect?.addEventListener("click", async () => {
      if (!this.cloud.setKey(el.cloudKeyInput?.value || "")) {
        setCloudStatus("That doesn't look like a valid sync key.", "status error");
        return;
      }
      if (el.cloudKeyInput) el.cloudKeyInput.value = "";
      this.renderCloud();
      cloudBusy(true);
      setCloudStatus("Checking…");
      try {
        const info = await this.cloud.testConnection();
        setCloudStatus(info.empty ? "Connected. Nothing stored yet." : "Connected.", "status ok");
      } catch (err) {
        setCloudStatus(err.message, "status error");
      } finally {
        cloudBusy(false);
      }
    });

    el.btnCloudDisable?.addEventListener("click", () => {
      if (!confirmTap(el.btnCloudDisable, "Tap again to disable")) return;
      this.cloud.disable();
      this.renderCloud();
      setCloudStatus("Cloud sync is off on this device. Its remote copy is untouched.");
    });

    // Panel E: Options
    el.optDefaultHints?.addEventListener("change", () => {
      this.store.state.prefs.defaultShowHints = el.optDefaultHints.checked;
      this.store.save();
    });
  }

  /* ---------------- Module 4: Tabular Deck Creator & Editor ---------------- */

  /** A fresh format-2 field set for a new deck. */
  #defaultEditorFields() {
    return [
      { id: "term", label: "Term", role: "writing", system: "plain", lang: "", required: true },
      { id: "meaning", label: "Meaning", role: "meaning", system: "plain", lang: "", required: true },
      { id: "hint", label: "Hint", role: "context", system: "plain", lang: "", required: false }
    ];
  }

  /**
   * Rebuilds #tabularDeckLang as LANGS plus the deck's own tag when it is not
   * one of them (#52): a built-in deck derives `lang` "zh-Hans" from its speech
   * field, so setting the value against the base-code list alone left the
   * select blank. Keeping the exact tag means a save never silently rewrites it.
   */
  #renderDeckLangOptions(currentLang = "") {
    const el = this.el.tabularDeckLang;
    if (!el) return;
    const options = LANGS.map(([v, l]) => new Option(l, v));
    const lang = String(currentLang || "").trim();
    if (lang && !LANGS.some(([code]) => code === lang)) {
      const name = languageName(lang);
      const label = name === lang ? lang : `${name} (${lang})`;
      const base = lang.split("-")[0].toLowerCase();
      const at = LANGS.findIndex(([code]) => code === base);
      options.splice(at >= 0 ? at + 1 : options.length, 0, new Option(label, lang));
    }
    el.replaceChildren(...options);
  }

  openTabularDeckBuilder(deckToEdit = null) {
    const { el } = this;
    if (!el.authorView) return;

    // The authoring view is full screen (#50), so any dialog it was opened from
    // closes first: a dialog lives in the top layer and would cover it.
    for (const dlg of [el.practice, el.manage, el.settings]) {
      if (dlg?.open) dlg.close();
    }

    if (deckToEdit) {
      this._editingDeckId = deckToEdit.id;
      if (el.newDeckTitle) el.newDeckTitle.textContent = `Edit Deck · ${deckToEdit.name}`;
      if (el.tabularDeckName) el.tabularDeckName.value = deckToEdit.name;
      this.#renderDeckLangOptions(deckToEdit.lang);
      if (el.tabularDeckLang) el.tabularDeckLang.value = deckToEdit.lang || "";
      this._deckFields = (deckToEdit.fields || []).map((f) => ({ ...f }));
      this._deckPair = deckToEdit.defaultPair
        ? { prompt: [...(deckToEdit.defaultPair.prompt || [])], target: deckToEdit.defaultPair.target }
        : null;
      this._deckSpeech = deckToEdit.speechField || "";
      this._deckRows = (deckToEdit.cards || []).map((c) => ({
        id: c.id,
        values: { ...(c.values || {}) },
        accepts: [...(c.accepts || [])],
        unit: c.unit || "1"
      }));
    } else {
      this._editingDeckId = null;
      if (el.newDeckTitle) el.newDeckTitle.textContent = "Tabular Deck Builder";
      if (el.tabularDeckName) el.tabularDeckName.value = "";
      this.#renderDeckLangOptions("");
      if (el.tabularDeckLang) el.tabularDeckLang.value = "";
      this._deckFields = this.#defaultEditorFields();
      this._deckPair = { prompt: ["term"], target: "meaning" };
      this._deckSpeech = "term";
      this._deckRows = [{ id: "", values: {}, accepts: [], unit: "1" }];
    }

    this.renderDeckFields();
    this.renderGridRows();
    if (el.gridPasteArea) el.gridPasteArea.hidden = true;
    // The view carries the deck's language colour (#61).
    this.#setAuthorCategory(el.tabularDeckLang?.value || "");
    this.showAuthorView();
  }

  /** Tints the authoring view (bar edge + section tab) to the deck's language (#61). */
  #setAuthorCategory(lang) {
    const c = `var(${categoryForLang(lang)})`;
    this.el.authorView?.style.setProperty("--c", c);
    this.el.authorCategoryTab?.style.setProperty("--c", c);
  }

  /** Shows the full-screen authoring view (#50) and remembers where to return. */
  showAuthorView() {
    const { el } = this;
    if (!el.authorView) return;
    this._authorReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this._authorReturnView = document.body.dataset.view === "stage" ? "stage" : "home";
    // One full-screen surface at a time: the authoring view takes the frame.
    if (el.homeHub) el.homeHub.hidden = true;
    if (el.stage) el.stage.hidden = true;
    el.authorView.hidden = false;
    document.body.dataset.view = "author";
    this.renderAuthorFieldsCount();
    el.tabularDeckName?.focus({ preventScroll: true });
  }

  /** Leaves the authoring view and puts focus back on whatever opened it. */
  closeAuthorView() {
    const { el } = this;
    if (!el.authorView || el.authorView.hidden) return;
    el.authorView.hidden = true;
    const prev = this._authorReturnView || "home";
    document.body.dataset.view = prev;
    if (prev === "stage") {
      if (el.stage) el.stage.hidden = false;
    } else {
      if (el.homeHub) el.homeHub.hidden = false;
      this.renderHomeHub();
    }
    const back = this._authorReturnFocus;
    this._authorReturnFocus = null;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
  }

  /** The Deck fields summary carries the field count, so a closed block still reports. */
  renderAuthorFieldsCount() {
    if (this.el.authorFieldsCount) {
      const n = this._deckFields?.length || 0;
      this.el.authorFieldsCount.textContent = `${n} field${n === 1 ? "" : "s"}`;
    }
  }

  /** Renders the Fields strip: one row per field, plus the default pair selects. */
  renderDeckFields() {
    const { el } = this;
    if (!el.deckFieldsList) return;
    const ROLE_OPTS = [["writing", "Writing"], ["phonetic", "Phonetic"], ["meaning", "Meaning"], ["audio", "Audio"], ["context", "Context"]];
    const SYSTEM_OPTS = [
      ["plain", "Plain"], ["latin-diacritic", "Latin + diacritics"], ["pinyin", "Pinyin"], ["han", "Han"],
      ["kana", "Kana"], ["zhuyin", "Zhuyin"], ["ipa", "IPA"], ["arabic-vocalised", "Arabic"],
      ["hebrew-vocalised", "Hebrew"], ["sentence", "Sentence"], ["audio", "Audio"], ["image", "Image"]
    ];
    const frag = document.createDocumentFragment();
    this._deckFields.forEach((field, i) => {
      const row = document.createElement("div");
      row.className = "deck-field-row";

      const idInput = document.createElement("input");
      idInput.type = "text";
      idInput.className = "grid-input deck-field__id";
      idInput.value = field.id || "";
      idInput.placeholder = "field id";
      idInput.addEventListener("input", () => {
        const oldId = field.id;
        const newId = idInput.value.trim();
        if (newId && newId !== oldId) {
          for (const r of this._deckRows) {
            if (r.values && Object.prototype.hasOwnProperty.call(r.values, oldId)) {
              r.values[newId] = r.values[oldId];
              delete r.values[oldId];
            }
          }
        }
        if (!field.label || field.label === oldId) field.label = newId;
        field.id = newId;
        this.renderGridHead();
        this.renderDefaultSelects();
      });

      const roleSelect = document.createElement("select");
      roleSelect.className = "deck-field__role";
      roleSelect.replaceChildren(...ROLE_OPTS.map(([v, l]) => new Option(l, v, false, v === field.role)));
      roleSelect.addEventListener("change", () => { field.role = roleSelect.value; });

      const systemSelect = document.createElement("select");
      systemSelect.className = "deck-field__system";
      systemSelect.replaceChildren(...SYSTEM_OPTS.map(([v, l]) => new Option(l, v, false, v === field.system)));
      systemSelect.addEventListener("change", () => {
        field.system = systemSelect.value;
        this.renderGridRows(); // an audio system turns the cell into a media control (#46)
      });

      const langInput = document.createElement("input");
      langInput.type = "text";
      langInput.className = "grid-input deck-field__lang";
      langInput.value = field.lang || "";
      langInput.placeholder = "lang";
      langInput.addEventListener("input", () => { field.lang = langInput.value.trim(); });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-delete-row";
      del.textContent = "✕";
      del.setAttribute("aria-label", "Remove field");
      del.addEventListener("click", () => {
        if (this._deckFields.length <= 1) return;
        this._deckFields.splice(i, 1);
        this.renderDeckFields();
        this.renderGridRows();
      });

      row.append(idInput, roleSelect, systemSelect, langInput, del);
      frag.append(row);
    });
    el.deckFieldsList.replaceChildren(frag);
    this.renderDefaultSelects();
    this.renderAuthorFieldsCount();
  }

  /** Fills the prompt/target/spoken selects from the current fields. */
  renderDefaultSelects() {
    const { el } = this;
    if (!el.deckDefaultPrompt) return;
    const fields = this._deckFields.filter((f) => f.id);
    const pair = this._deckPair || {};
    const promptVal = (pair.prompt && pair.prompt[0]) || fields[0]?.id || "";
    const targetVal = pair.target || fields[1]?.id || fields[0]?.id || "";
    const speechVal = this._deckSpeech || fields[0]?.id || "";
    const setSel = (sel, want) => {
      sel.replaceChildren(...fields.map((f) => new Option(f.label || f.id, f.id)));
      sel.value = fields.some((f) => f.id === want) ? want : (fields[0]?.id || "");
    };
    setSel(el.deckDefaultPrompt, promptVal);
    setSel(el.deckDefaultTarget, targetVal);
    setSel(el.deckDefaultSpeech, speechVal);
  }

  /** Renders the grid header: one column per field, plus Unit. */
  renderGridHead() {
    const { el } = this;
    if (!el.deckGridHead) return;
    const cells = this._deckFields.map((f) => {
      const th = document.createElement("th");
      th.textContent = (f.label || f.id || "Field").toUpperCase();
      return th;
    });
    const unitTh = document.createElement("th");
    unitTh.textContent = "UNIT";
    unitTh.style.width = "10%";
    const blankTh = document.createElement("th");
    blankTh.style.width = "5%";
    el.deckGridHead.replaceChildren(...cells, unitTh, blankTh);
  }

  renderGridRows() {
    const { el } = this;
    if (!el.deckGridTbody) return;
    this.renderGridHead();
    el.deckGridTbody.replaceChildren();
    for (const row of this._deckRows) this.addGridRow(row);
  }

  /** A grid cell for a media field (audio clip or image): attach, play and clear. */
  #buildMediaCell(td, row, field) {
    const isImage = field.system === "image";
    const wrap = document.createElement("div");
    wrap.className = "grid-media";

    const label = document.createElement("span");
    label.className = "grid-media__label";
    const thumb = document.createElement("img");
    thumb.className = "grid-media__thumb";
    thumb.alt = "";
    thumb.hidden = true;
    const valueId = () => (row.values && field.id && row.values[field.id]) || "";

    const file = document.createElement("input");
    file.type = "file";
    file.accept = isImage ? "image/*" : "audio/*";
    file.className = "sr-only";

    const attachBtn = document.createElement("button");
    attachBtn.type = "button";
    attachBtn.className = "secondary-button btn-mini";
    attachBtn.textContent = "Attach";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "secondary-button btn-mini";
    playBtn.textContent = "▶";
    playBtn.setAttribute("aria-label", "Play clip");

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "btn-delete-row";
    clearBtn.textContent = "✕";
    clearBtn.setAttribute("aria-label", "Remove clip");

    let thumbUrl = null;
    const refresh = () => {
      const id = valueId();
      const noun = isImage ? "image" : "clip";
      label.textContent = id ? `${noun} ✓` : `no ${noun}`;
      label.title = id;
      playBtn.hidden = !id || isImage; // ▶ is for playable clips only
      clearBtn.hidden = !id;
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
      thumbUrl = null;
      thumb.hidden = true;
      thumb.onload = null;
      thumb.onerror = null;
      thumb.removeAttribute("src");
      if (isImage && isMediaId(id)) {
        this.resolveMediaUrl(id)
          .then((url) => {
            if (!url || valueId() !== id) {
              if (url) URL.revokeObjectURL(url);
              return;
            }
            thumbUrl = url;
            thumb.src = url;
            thumb.hidden = false;
          })
          .catch(() => {});
      } else if (isImage && isSameOriginMediaPath(id)) {
        // (#87) A deck-bundled image path previews directly, no blob round-trip.
        thumb.onload = () => { if (valueId() === id) thumb.hidden = false; };
        thumb.onerror = () => { thumb.hidden = true; };
        thumb.src = id.trim();
      }
    };

    attachBtn.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const chosen = file.files[0];
      if (!chosen) return;
      attachBtn.disabled = true;
      try {
        const id = await this.attachMedia(chosen, chosen.type);
        if (field.id) row.values[field.id] = id;
        refresh();
        this.toast(isImage ? "Image attached." : "Clip attached.");
      } catch (err) {
        this.toast(err.message, true);
      } finally {
        file.value = "";
        attachBtn.disabled = false;
      }
    });

    playBtn.addEventListener("click", async () => {
      const id = valueId();
      if (!id) return;
      try {
        const bytes = await this.resolveMedia({ media: id });
        if (!bytes) {
          this.toast("Clip is not on this device yet.", true);
          return;
        }
        // The controller owns the AudioContext, so a preview shares its lifecycle.
        if (!(await this.audio.playBytes(bytes))) this.toast("Could not play the clip.", true);
      } catch {
        this.toast("Could not play the clip.", true);
      }
    });

    clearBtn.addEventListener("click", async () => {
      const id = valueId();
      if (field.id) delete row.values[field.id];
      if (id) {
        try {
          await this.media.delete(id);
        } catch {
          /* ignore */
        }
      }
      refresh();
    });

    wrap.append(attachBtn, playBtn, clearBtn, thumb, label, file);
    refresh();
    td.appendChild(wrap);
  }

  addGridRow(row = { values: {}, accepts: [], unit: "1" }) {
    const { el } = this;
    if (!el.deckGridTbody) return;

    const tr = document.createElement("tr");
    const inputs = new Map();
    const fieldTds = [];

    for (const field of this._deckFields) {
      const td = document.createElement("td");
      // A media field (audio or image system) holds a clip id, not text (#46, #47).
      if (field.system === "audio" || field.system === "image") {
        this.#buildMediaCell(td, row, field);
        fieldTds.push(td);
        continue;
      }
      const input = document.createElement("input");
      input.type = "text";
      input.className = "grid-input";
      input.dataset.field = field.id || "";
      input.value = (row.values && field.id && row.values[field.id]) || "";
      input.placeholder = field.label || field.id || "";
      input.addEventListener("input", () => {
        if (field.id) row.values[field.id] = input.value;
        // Auto-fill the target from a cloze prompt, as the old builder did.
        const pair = this._deckPair || {};
        if (field.id && pair.target && (pair.prompt || []).includes(field.id)) {
          const m = input.value.match(/\{\{([^}]+)\}\}/);
          const targetInput = inputs.get(pair.target);
          if (m && targetInput && !targetInput.value.trim()) {
            targetInput.value = m[1].trim();
            row.values[pair.target] = targetInput.value;
          }
        }
      });
      inputs.set(field.id, input);
      td.appendChild(input);
      fieldTds.push(td);
    }

    const tdUnit = document.createElement("td");
    const inputUnit = document.createElement("input");
    inputUnit.type = "text";
    inputUnit.className = "grid-input grid-input--unit";
    inputUnit.value = row.unit || "1";
    inputUnit.placeholder = "Unit";
    inputUnit.addEventListener("input", () => { row.unit = inputUnit.value; });
    tdUnit.appendChild(inputUnit);

    const tdAction = document.createElement("td");
    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "btn-delete-row";
    btnDel.textContent = "✕";
    btnDel.setAttribute("aria-label", "Delete row");
    btnDel.addEventListener("click", () => {
      const idx = this._deckRows.indexOf(row);
      if (idx !== -1) this._deckRows.splice(idx, 1);
      tr.remove();
    });
    tdAction.appendChild(btnDel);

    tr.append(...fieldTds, tdUnit, tdAction);
    el.deckGridTbody.appendChild(tr);
  }

  bindTabularDeckBuilder() {
    const { el } = this;
    if (el.tabularDeckLang) this.#renderDeckLangOptions("");

    // The language drives the view's category colour (#61).
    el.tabularDeckLang?.addEventListener("change", () => this.#setAuthorCategory(el.tabularDeckLang.value));

    // Leaving the authoring view: the back control, Cancel and Escape (#50).
    el.btnAuthorBack?.addEventListener("click", () => this.closeAuthorView());
    el.btnGridCancel?.addEventListener("click", () => this.closeAuthorView());
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !el.authorView || el.authorView.hidden) return;
      e.preventDefault();
      this.closeAuthorView();
    });

    el.btnDeckFieldAdd?.addEventListener("click", () => {
      const ids = new Set(this._deckFields.map((f) => f.id));
      let n = this._deckFields.length + 1;
      let id = `field${n}`;
      while (ids.has(id)) id = `field${++n}`;
      this._deckFields.push({ id, label: id, role: "context", system: "plain", lang: "", required: false });
      this.renderDeckFields();
      this.renderGridRows();
    });

    for (const sel of [el.deckDefaultPrompt, el.deckDefaultTarget, el.deckDefaultSpeech]) {
      sel?.addEventListener("change", () => {
        this._deckPair = { prompt: [el.deckDefaultPrompt.value].filter(Boolean), target: el.deckDefaultTarget.value };
        this._deckSpeech = el.deckDefaultSpeech.value;
      });
    }

    el.btnGridAddCard?.addEventListener("click", () => {
      const last = this._deckRows[this._deckRows.length - 1];
      const row = { id: "", values: {}, accepts: [], unit: last?.unit || "1" };
      this._deckRows.push(row);
      this.addGridRow(row);
    });

    el.btnGridSplitUnits?.addEventListener("click", () => {
      this._deckRows.forEach((row, idx) => { row.unit = `Unit ${Math.floor(idx / 10) + 1}`; });
      this.renderGridRows();
      this.toast(`Split ${this._deckRows.length} rows into batches of 10.`);
    });

    el.btnGridPasteTSV?.addEventListener("click", () => {
      if (el.gridPasteArea) el.gridPasteArea.hidden = !el.gridPasteArea.hidden;
      if (el.gridPasteText && !el.gridPasteArea.hidden) el.gridPasteText.focus();
    });

    el.btnGridCancelPaste?.addEventListener("click", () => {
      if (el.gridPasteArea) el.gridPasteArea.hidden = true;
    });

    el.btnGridApplyPaste?.addEventListener("click", () => {
      const text = el.gridPasteText?.value.trim() || "";
      if (!text) return;
      const parsed = parseDeckTSV(text);
      if (parsed.hasHeader && parsed.fields.length) {
        this._deckFields = parsed.fields.map((f) => ({ ...f }));
        this._deckPair = { prompt: [...(parsed.defaultPair.prompt || [])], target: parsed.defaultPair.target };
        this._deckSpeech = parsed.speechField;
      }
      this._deckRows = parsed.cards.length
        ? parsed.cards.map((c) => ({ id: c.id, values: { ...c.values }, accepts: [...(c.accepts || [])], unit: c.unit || "1" }))
        : [{ id: "", values: {}, accepts: [], unit: "1" }];
      this.renderDeckFields();
      this.renderGridRows();
      if (el.gridPasteText) el.gridPasteText.value = "";
      if (el.gridPasteArea) el.gridPasteArea.hidden = true;
      if (parsed.errors.length) this.toast(parsed.errors[0], true);
    });

    el.btnGridSave?.addEventListener("click", () => {
      const deck = this.#deckFromEditor();
      if (!deck) return;
      const savedId = this.#saveEditorDeck(deck);
      this._editingDeckId = savedId;
      const savedName = this.store.getDeck(savedId)?.name || deck.name;
      this.closeAuthorView();
      this.toast(`Saved “${savedName}” with ${deck.cards.length} cards.`);
      this.renderDeck();
      this.renderHomeHub();
    });
  }

  /**
   * Writes the editor's deck and returns its id. A custom deck is replaced in
   * place. A built-in deck is sealed (its content comes from `data/*.json`), so
   * it is forked once: the copy is linked by `forkOf` and tagged "<name>
   * (copy)", and a later save of the same built-in updates that copy instead of
   * piling up duplicates (#53).
   */
  #saveEditorDeck(deck) {
    const store = this.store;
    const editingId = this._editingDeckId;
    if (editingId && store.state.customDecks[editingId]) {
      store.replaceDeck(editingId, deck);
      return editingId;
    }
    if (editingId && store.builtIn[editingId]) {
      const builtInName = store.builtIn[editingId].name;
      const meta = { ...deck };
      if (deck.name === builtInName) meta.name = `${builtInName} (copy)`;
      const existing = Object.keys(store.state.customDecks).find(
        (id) => store.state.customDecks[id].forkOf === editingId
      );
      if (existing) {
        store.replaceDeck(existing, meta);
        store.setDeck(existing);
        return existing;
      }
      meta.forkOf = editingId;
      return store.createDeck(meta); // createDeck makes the copy current
    }
    return store.createDeck(deck);
  }

  /** Assembles a format-2 deck from the editor's fields, defaults and rows. */
  #deckFromEditor() {
    const { el } = this;
    const name = el.tabularDeckName?.value.trim() || "";
    if (!name) {
      this.toast("Give the deck a name.", true);
      el.tabularDeckName?.focus();
      return null;
    }
    const fields = this._deckFields
      .map((f) => ({
        id: (f.id || "").trim(),
        label: (f.label || f.id || "").trim(),
        role: f.role || "context",
        system: f.system || "plain",
        lang: (f.lang || "").trim(),
        required: Boolean(f.required)
      }))
      .filter((f) => f.id);
    if (!fields.length) {
      this.toast("Add at least one field.", true);
      return null;
    }
    const ids = new Set(fields.map((f) => f.id));
    const pair = this._deckPair || {};
    const prompt = (pair.prompt || []).filter((id) => ids.has(id));
    const target = ids.has(pair.target) ? pair.target : fields[fields.length - 1].id;
    const speechField = ids.has(this._deckSpeech) ? this._deckSpeech : fields[0].id;
    const cards = this._deckRows
      .map((row, i) => {
        const values = {};
        for (const f of fields) {
          const v = String(row.values?.[f.id] ?? "").trim();
          if (v) values[f.id] = v;
        }
        return { id: row.id || `card-${i + 1}`, group: "General", unit: String(row.unit || "1").trim(), values, accepts: (row.accepts || []).filter(Boolean) };
      })
      .filter((c) => Object.keys(c.values).length > 0);
    if (!cards.length) {
      this.toast("Add at least one card with a value.", true);
      return null;
    }
    const lang = el.tabularDeckLang?.value || "";
    return { format: 2, name, lang, fields, defaultPair: { prompt: prompt.length ? prompt : [fields[0].id], target }, speechField, cards };
  }

  toast(message, isError = false) {
    const t = this.el.toast;
    t.textContent = message;
    t.className = `toast show${isError ? " error" : ""}`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => (t.className = "toast"), isError ? 6000 : 3000);
    // Show above an open modal
    const host = this.el.practice.open
      ? this.el.practice
      : this.el.manage?.open
        ? this.el.manage
        : this.el.settings.open
          ? this.el.settings
          : document.body;
    if (t.parentElement !== host) host.append(t);
  }
}

/* ---------------- helpers ---------------- */

function setAttr(el, name, value) {
  if (value) el.setAttribute(name, value);
  else el.removeAttribute(name);
}

/** Size bucket so single characters are huge and phrases still fit. */
function sizeFor(text) {
  const len = [...text].length;
  if (len <= 2) return "xl";
  if (len <= 5) return "lg";
  if (len <= 12) return "md";
  if (len <= 24) return "sm";
  return "xs";
}

/** Two-tap confirmation for destructive buttons. Returns true on the 2nd tap. */
function confirmTap(btn, prompt) {
  if (btn.dataset.armed) {
    clearTimeout(Number(btn.dataset.armed));
    delete btn.dataset.armed;
    btn.textContent = btn.dataset.label;
    return true;
  }
  btn.dataset.label = btn.textContent;
  btn.textContent = prompt;
  btn.dataset.armed = String(
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = btn.dataset.label;
    }, 4000)
  );
  return false;
}

function timeAgo(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

new App();
