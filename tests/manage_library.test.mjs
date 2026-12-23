import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// #31 Manage/Library: the heavy Settings sections move into #manageModal with
// their element ids intact, so bindSettings and the renderSettings* helpers
// carry over. The risk is a dropped id silently unbinding a capability, so the
// moved controls are asserted to live inside #manageModal and still be read by
// js/app.js. See specs/31-manage-library.md.

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const app = read("js/app.js");
const sw = read("sw.js");

/** The markup between a dialog's open tag and its first closing tag. */
function dialogBlock(source, id) {
  const start = source.indexOf(`<dialog id="${id}"`);
  assert.ok(start > -1, `index.html must contain #${id}`);
  const end = source.indexOf("</dialog>", start);
  assert.ok(end > start, `#${id} must be a dialog`);
  return source.slice(start, end);
}

const manage = dialogBlock(html, "manageModal");
const settings = dialogBlock(html, "settingsModal");
const practice = dialogBlock(html, "practiceModal");

/** Every control that moved out of Settings into Manage (#31). */
const MOVED_IDS = [
  // Decks
  "tabDecks", "panelDecks", "settingsDeckSelect", "deckSummaryCard", "deckSummaryName",
  "deckSummaryOrigin", "deckSummaryMetrics", "btnNewDeckModal", "btnExportDeck", "btnEditCards",
  "importText", "btnImport",
  // Backup
  "tabBackup", "panelBackup", "backupDeckCount", "backupDeckBreakdown", "backupTotalCards",
  "backupPracticedCount", "btnExportFull", "btnExportProgress", "importFile", "btnResetProgress",
  // GitHub sync + publishing
  "tabSync", "panelSync", "ghToken", "ghRepo", "ghPath", "btnTestSync", "btnSync", "syncStatus",
  "btnPublishDeck", "publishStatus",
  // Cloud sync
  "tabCloud", "panelCloud", "btnCloudEnable", "btnCloudSync", "btnCloudDisable", "cloudStatus",
  "cloudKey", "cloudKeyField", "cloudKeyActions", "btnCloudCopy", "cloudKeyInput", "btnCloudConnect"
];

test("#31 every moved control lives inside #manageModal and is still bound", () => {
  for (const id of MOVED_IDS) {
    assert.ok(manage.includes(`id="${id}"`), `#${id} must live inside #manageModal`);
    assert.ok(!settings.includes(`id="${id}"`), `#${id} must not stay inside #settingsModal`);
    assert.ok(app.includes(`$("${id}")`), `#${id} must still be read by js/app.js (el map)`);
  }
});

test("#31 the moved handlers are still registered in bindSettings", () => {
  const handlers = [
    "el.settingsDeckSelect?.addEventListener",
    "el.btnNewDeckModal?.addEventListener",
    "el.btnExportDeck?.addEventListener",
    "el.btnEditCards?.addEventListener",
    "el.btnImport?.addEventListener",
    "el.btnExportFull?.addEventListener",
    "el.btnExportProgress?.addEventListener",
    "el.importFile?.addEventListener",
    "el.btnResetProgress?.addEventListener",
    "el.btnTestSync?.addEventListener",
    "el.btnSync?.addEventListener",
    "el.btnPublishDeck?.addEventListener",
    "el.btnCloudEnable?.addEventListener",
    "el.btnCloudSync?.addEventListener",
    "el.btnCloudDisable?.addEventListener",
    "el.btnCloudCopy?.addEventListener",
    "el.btnCloudConnect?.addEventListener"
  ];
  for (const token of handlers) {
    assert.ok(app.includes(token), `bindSettings must still register ${token}`);
  }
  // The GitHub fields are wired in a loop.
  assert.match(app, /for \(const f of \[el\.ghToken, el\.ghRepo, el\.ghPath\]\)/, "the GitHub fields must stay wired");
});

test("#31 Settings keeps preferences and links to Manage", () => {
  for (const id of ["themeSelect", "colorModeSelect", "nightThemeSelect", "optDefaultHints", "optAudio", "optSlowSpeech", "panelOptions", "btnOpenManage"]) {
    assert.ok(settings.includes(`id="${id}"`), `Settings must keep #${id}`);
  }
  // The tab bar and the heavy panels are gone from Settings.
  assert.ok(!settings.includes('class="tablist"'), "Settings must not keep the tab bar");
  for (const id of ["panelDecks", "panelBackup", "panelSync", "panelCloud"]) {
    assert.ok(!settings.includes(`id="${id}"`), `Settings must not keep #${id}`);
  }
  // The tabbed five-way switch is gone; Manage has its own four-way one.
  assert.ok(!app.includes("switchSettingsTab"), "the old Settings tab switch must be gone");
  assert.match(app, /switchManageTab\(/, "Manage must switch its own sub-tabs");
  for (const id of ["tabDecks", "tabBackup", "tabSync", "tabCloud"]) {
    assert.match(app, new RegExp(`this\\.switchManageTab\\("${id}"\\)`), `#${id} must switch the Manage tab`);
  }
  // Opening Manage renders the heavy sections.
  assert.match(app, /open\(el\.manage, \(\) => this\.renderManage\(\)\)/, "Manage must open with renderManage");
  assert.match(app, /el\.btnOpenManage\?\.addEventListener/, "the Manage entry must be bound");
});

test("#31 deck authoring moves onto the deck, not the Settings tab", () => {
  // The Manage authoring controls stay reachable (New deck and Edit cards).
  assert.ok(manage.includes('id="btnNewDeckModal"'), "Manage must keep New deck");
  assert.ok(manage.includes('id="btnEditCards"'), "Manage must keep Edit cards");
  assert.ok(html.includes('id="btnNewDeckHome"'), "Home must keep New deck");
  // The deck surface (#28) carries the current deck's edit action.
  assert.ok(practice.includes('id="btnEditCardsDeck"'), "the deck surface must carry an Edit cards action");
  assert.match(
    app,
    /el\.btnEditCardsDeck\?\.addEventListener[\s\S]{0,200}openTabularDeckBuilder\(deck\)/,
    "the deck surface's Edit cards must open the builder for the current deck"
  );
  assert.match(app, /el\.btnEditCardsDeck\.hidden = !deck/, "the deck surface must hide the action with no deck");
  // One editor only: the full-screen authoring view (#50).
  assert.ok(html.includes('id="authorView"'), "the single deck builder must stay");
  assert.equal((html.match(/id="authorView"/g) || []).length, 1, "there must be exactly one authoring surface");
});

test("#31 Manage is reached from Settings and from the deck", () => {
  // Decision 1: the Manage sheet opens from both entry points.
  assert.ok(practice.includes('id="btnManageDeck"'), "the deck surface must carry a Manage entry");
  assert.match(
    app,
    /el\.btnManageDeck\?\.addEventListener[\s\S]{0,240}open\(el\.manage, \(\) => this\.renderManage\(\)\)/,
    "the deck surface's Manage action must open the Manage sheet"
  );
  assert.match(
    app,
    /el\.btnOpenManage\?\.addEventListener[\s\S]{0,240}open\(el\.manage, \(\) => this\.renderManage\(\)\)/,
    "the Settings entry must open the Manage sheet"
  );
});

test("#31 the deck-summary card stays in Manage without % known", () => {
  assert.ok(manage.includes('id="deckSummaryCard"'), "the deck summary must stay in Manage");
  assert.ok(!manage.includes("% known"), "the Manage deck summary must not show % known");
  assert.ok(!/% known/.test(html), "index.html must not carry a % known figure");
  const metrics = app.match(/el\.deckSummaryMetrics\.textContent\s*=\s*([^;]+);/);
  assert.ok(metrics, "renderSettingsDecks must still fill the deck summary");
  assert.ok(!/mastery/.test(metrics[1]), "the deck summary must not compute mastery");
  assert.ok(!/% known/.test(metrics[1]), "the deck summary must not print % known");
  // Mastery still shows on Home and the deck surface, one calculation (#26).
  assert.match(app, /unitMastery\(deck\.cards\)/, "the deck surface must still show mastery");
});

test("#31 Cloud Sync moves whole, with its behaviour untouched", () => {
  assert.ok(manage.includes('id="panelCloud"'), "the cloud panel must move into Manage");
  assert.match(app, /renderCloud\(\)/, "renderCloud must still run (from renderManage)");
  assert.match(app, /async cloudSyncNow\(\)/, "the cloud sync action must stay");
  assert.ok(!app.includes("panelCloud.hidden = false"), "no stray panel toggling");
});

test("#31 the Manage dialog is a labelled tab pattern with Escape to close", () => {
  assert.match(html, /<dialog id="manageModal" class="sheet sheet--settings" aria-labelledby="manageTitle">/, "Manage must be a labelled sheet");
  assert.ok(manage.includes('id="manageTitle"'), "the Manage sheet must be labelled by its title");
  assert.match(manage, /role="tablist"/, "Manage must use the tablist pattern");
  for (const [tab, panel] of [["tabDecks", "panelDecks"], ["tabBackup", "panelBackup"], ["tabSync", "panelSync"], ["tabCloud", "panelCloud"]]) {
    assert.match(manage, new RegExp(`id="${tab}"[^>]*aria-controls="${panel}"`), `#${tab} must control #${panel}`);
    assert.match(manage, new RegExp(`id="${panel}"[^>]*aria-labelledby="${tab}"`), `#${panel} must be labelled by #${tab}`);
  }
  // The sheet closes on the shared data-close and Escape behaviour.
  assert.match(manage, /data-close/, "the Manage sheet must keep a close button");
  assert.match(app, /for \(const dlg of \[el\.practice, el\.settings, el\.manage\]\)/, "Manage must join the shared dialog close handling");
  // Toasts must render above the open Manage sheet, not behind it.
  assert.match(app, /this\.el\.manage\?\.open/, "toasts must host inside the open Manage sheet");
});

test("#31/#50 the release version is v41 across the app, worker and tests", () => {
  assert.match(html, /css\/app\.css\?v=49/);
  assert.match(html, /js\/app\.js\?v=49/);
  assert.match(app, /sw\.js\?v=49/);
  assert.match(sw, /const CACHE_NAME = "reflex-v49"/);
});
