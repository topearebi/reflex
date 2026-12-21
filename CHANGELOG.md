# Changelog

The release number is the one shared by the app, the service worker and the tests (`sw.js` `CACHE_NAME = "reflex-vN"`). Not backfilled before v10; recorded from here on.

## v32 — 2026-12-21
- Console Index on Settings and Manage (#60, epic #58). Settings and the Manage library sheet now wear the #16 identity: **chapter-style section headings** (tracked uppercase + hairline, with a `--category-*` tab on Manage → Decks that tints to the current deck's language), the **`#deckSummaryCard` is a console readout** (a display deck name with a monospace meter row for cards and units), and the Manage **tab bar is a ToC-style segmented rail** (the active tab is `--accent`). Numeric values (backup metrics, deck readout) are monospace. Colour, type and geometry are `ui-themes` tokens only; every element id, panel and behaviour is unchanged, and the four sub-tabs still fit a 320px phone. Version v31 → v32.

## v31 — 2026-12-21
- Console Index on the practice surface (#59, epic #58). The deck-detail / mode-chooser (`#practiceModal`, #28) now wears the #16 identity. Its header is a **console block**: a tracked-uppercase eyebrow, the deck title as a display heading in the deck's own script, and a monospace **meter readout** (mastery, cards, exposure). The mode cards became **channel rows** carrying a `--category-*` tick for the deck's language and monospace tag labels, and the unit list became **wide numbered rows** under numbered chapter heads. Colour, type and geometry are `ui-themes` tokens only; every element id and behaviour is unchanged (the single strictness control, the role matrix, the unit toggles and Start/Kid launches). Version v29 → v31 (Home takes v30).

## v29 — 2026-12-21
- Modes are refined and runs are infinite (#54; #36 answered). The practice surface offers **three modes with options** instead of five overlapping ones: **Recall** (no variant — the **Card sides** control picks Front/Back, and Recall types the field chosen as Back, using IME + Enter when that field needs composing), **Cloze** (blank: **the deck's word** or **the least practised**), and **Audio Flashcards**. Native Typing is now Recall driven by Card sides; Grammar Gym is Cloze's least-practised blank. Each mode runs **Zen** (endless and fully silent — the default) or **Sprint** (gated, with a user-chosen size: 10 / 20 / 50 / all); only a gated sprint ends with the summary sheet ("Sprint complete"), and the every-15-correct "Sprint Cleared!" celebration is gone. The engine also keeps a **day-scoped count of cards seen** and deals a card less the more it repeats that day, so repeated short sprints spread over the pool. Version v28 → v29.

## v28 — 2026-12-21
- The deck builder's Language select shows a deck's own language (#52). Editing a built-in deck rendered the `#tabularDeckLang` select blank: `normalizeDeckMeta` derives `deck.lang` from the speech field's lang ("zh-Hans" for the built-in Mandarin deck), but the select listed the base `LANGS` codes (`zh`, `en`, …), so no option matched. The select is now rebuilt on open as `LANGS` plus the deck's own tag when it is missing, labelled through `languageName` (e.g. "Chinese (zh-Hans)"), so the control never lies and saving without touching Language keeps the exact tag instead of writing an empty one.
- Saving an edited built-in deck forks it **once** (#53). A built-in deck is sealed (its content is `data/*.json`), so Save copies it; it used to copy it on every save, filling the deck wall with same-titled duplicates (`my-…`, `my-…-2`). The first Save now creates one editable copy linked to the built-in (`forkOf`) and tagged `"<name> (copy)"`; later saves update that copy instead of adding more, and the link survives backup/export and cloud-sync merge. Version v27 → v28.

## v27 — 2026-12-21
- The Manage sub-tabs fit a narrow phone (#51). The four `#manageModal` sub-tabs (Decks, Backup, GitHub Sync, Cloud Sync) used to overflow: the bar scrolled horizontally and a tab sat off-screen (at 320px the bar was 280px against 367px of tabs, so `Cloud Sync` was mostly outside it). Below 430px the labels now wrap onto a second line with a smaller gap and padding, and every tab button carries a 44px touch height, so all four are visible at 320px and up. Version v26 → v27.

## v26 — 2026-12-21
- Deck authoring is a full-screen view (#50). The builder ("New deck" and "Edit cards") is no longer a `<dialog>` sheet: `#authorView` is a full-screen surface inside the app frame, with a bar (back + title), a scrolling body and a footer carrying Cancel/Save, and `body[data-view="author"]` drops the topbar and the width cap. The card grid takes the free height and can never collapse (`flex: 1 1 auto; min-height: 240px; max-height: none`) — inside the sheet it was a shrinkable flex item with no `min-height` and collapsed to 2px on most screens. The deck setup (fields and default pair) collapses behind a disclosure that reports the field count, so the cards own a phone screen, and every control in the view keeps a >=44px touch target. Any dialog the view was opened from closes first (a dialog sits in the top layer); Back, Cancel and Escape leave and return focus to the opener. No capability lost: every builder control keeps its id, and fields, TSV paste, media cells and save are unchanged. The old `#newDeckModal` id is gone. Version v25 → v26.

## v25 — 2026-12-21
- Manage/Library (#31, epic #35). Settings keeps only the everyday preferences (Appearance and Session preferences) and gains a "Manage library" button; the five-way tab bar is gone. A new `#manageModal` sheet holds the four heavy sections (Decks, Backup, GitHub Sync, Cloud Sync) as sub-tabs, with every element id intact so `bindSettings` and the `renderSettings*` helpers carry over; the deck-summary card stays in Manage and drops `% known` (mastery stays on Home and the deck surface, one calculation). Manage is reached from Settings and from the deck surface ("Manage this deck"). Deck authoring is reached from the deck too: the #28 practice surface gains an "Edit cards" action that opens the deck builder for the current deck; "New deck" stays on Home and in Manage, and `#newDeckModal` remains the only editor. No capability lost: cloud, backup, sync and publish behaviour are unchanged. Version v24 → v25.

## v24 — 2026-12-21
- Deck-first Home (#27, epic #32; folds #21). The library is grouped by language (Mandarin, French, Yoruba, then Other / mixed), in `LANGS` order; each `.home-deck-card` shows mastery (from #26) and a compact hint of the modes the deck can run (from #24), and the current deck carries a visible "Current" badge and `aria-current="true"`. The hero CTA is `Start {mode}` for a never-drilled deck and `Resume {mode}` once it has scored progress (`Store.hasProgress`), updating on a deck switch without a reload. A deck's language is the existing `deck.lang` that `normalizeDeckMeta` derives from its speech field, so no data change. Structure only; #16 layers the identity later. Keyboard resume unchanged. Version v23 → v24.

## v23 — 2026-12-21
- Kid mode is a lock layer (#29, epic #33). The lock is now a state on the `RouteController` (`locked`, `enterLock`/`exitLock`), independent of the mode: it suppresses chrome (topbar/stats `inert`, `locked-stage`) and exits only on the 2s safety hold, which now returns to the deck-detail surface for the same deck instead of forcing Speed Sprint. Entry is from the deck-detail surface via a "Kid mode · locked" launch, so the deck is chosen first; the Home "Kid mode" tile opens that surface. Scoring follows the mode (audio stays unscored, #25); the audio-first stage is unchanged. Version v22 → v23.

## v22 — 2026-12-21
- Exposure track (#26, epic #34). A card seen in an unscored mode (Audio Flashcards today; locked launches later, #29) is recorded per deck in a `seen` map (`"<deckId>::<cardId>"` → `{ n, t }`), parallel to `progress`, written by `Store.recordSeen` and read by `Store.seen`/`Store.exposureOf`. Exposure never feeds mastery, accuracy or streak; the audio route still banks no scored result (#25). `resetProgress()` clears it too, and the backup/cloud-sync payload carries it (the merge keeps the higher count). Data only; the Home deck card and the practice surface show it when #27/#28 land. Matching and existing behaviour are unchanged.

## v21 — 2026-12-21
- Deck-detail practice surface (#28, epic #33). Practice Setup becomes a deck-detail / mode chooser: it leads with the current deck (name, language, card count, mastery), replaces the mode select with selectable mode cards that carry a one-line description and a scored/exposure tag, and shows an absent mode family as a dimmed card with #24's reason. The in-surface deck switcher is removed; a Home deck card opens the surface (the hero keeps quick resume); and the topbar deck button becomes a modes/setup affordance (sliders icon, active mode as the secondary line) instead of a deck-switcher dropdown. One strictness control remains, unchanged; matching is untouched.

## v20 — 2026-12-21
- Remove the dead global strictness control (#30, re-scoped). Settings → Options "Default strictness" (`#optDefaultStrictness`) was inert: it wrote `prefs.defaultStrictness`, which nothing read. Answer-checking strictness is a per-system level chosen by the session (the Practice Setup "Answer checking" select), so the global control and its pref are gone. No matching change; the deck-builder pinyin control was already removed by the v14 editor rework.

## v19 — 2026-12-21
- Image media fields (a follow-up to slice 7, #47). A rendering-only `image` system joins the registry; an `image`-system field (`role: context`) holds an opaque media id in the same local IndexedDB store, mirrors to R2, and shows above the prompt in the drill from a local blob URL (or the Worker when synced). The editor gets an image cell with a thumbnail; the Worker allowlist gains `image/*` but blocks scriptable `image/svg+xml`. No new CSP loosening (blob: was already allowed for img-src). (#47)

## v18 — 2026-12-21
- Card model v2 slice 7: audio media fields. A deck's `audio`-system field holds an opaque media id; clips live in a local IndexedDB blob store (`js/media-store.js`, the source of truth) and mirror to the `MEDIA` → `reflex-media` R2 bucket through `POST`/`GET /api/media/<id>` (auth = the device sync key, keyed by `SHA-256(key)`). The audio controller plays a clip through its Web Audio tier (`setMediaResolver`), legacy `card.audio` URLs still play, and the deck editor gets an attach/play/clear media cell. Audio only; CSP gains `blob:` for local clips. (#46)

## v17 — 2026-12-21
- Card model v2 slice 6: optional D1 cloud sync. The Worker gains a `GET`/`PUT /api/sync` endpoint (`src/worker.js`, D1 `sync` table, `DB` binding) reached only for `/api/*`, so static assets stay free. A device opts in with a high-entropy sync key; the server stores only its SHA-256 hash plus an opaque `exportData()` payload, and `js/cloud-sync.js` syncs by pull → merge → push with a compare-and-swap (409 → re-pull and retry). Sync is off by default and skipped offline; the local copy stays the source of truth, and the GitHub sync is unchanged. New Cloud Sync tab in Settings. (#45)

## v16 — 2026-12-20
- Cloudflare Workers static host: `reflex.topearebi.workers.dev` serves the app as a build-free static Worker (`wrangler.jsonc`, `.assetsignore`) with a strict CSP and HSTS via `_headers`. The inline service-worker script and the inline styles are gone (a strict CSP needs neither); a `404.html` serves misses. Deploys via Workers Builds on `main`. GitHub Pages stays at `reflex.topearebi.com` during the soak. (#44)

## v15 — 2026-12-20
- Card model v2 slice 4: the modes a deck offers come from its fields and their systems. Each system carries an input capability (`direct` vs `native`), `deckCapabilities` derives content/script from `fields`, and `isNativeTypingCompatible` and its language regexes are gone. The six built-ins offer the same modes as before. (#43)

## v14 — 2026-12-20
- Card model v2 slice 3: the deck builder and the TSV import work in `format: 2`. The editor's columns are the deck's own fields (add/remove, role, system, lang; pick the prompt/target/spoken field), a TSV header row maps columns to `id[:role[:system]]` with `*`/`^` markers and an optional `accepts` column, and deck export, backup and GitHub publish all emit clean `format: 2`. Custom decks are stored in `format: 2`. (#42)

## v13 — 2026-12-20
- Card model v2 slice 2: the drill engine deals and grades cards by the deck's declared field ids. `defaultPair` sets the prompt/target pair, `speechField` drives TTS, and a card missing a value the active pair needs is skipped (never a blank prompt). The transitional `projectRawCard` projection is removed; a deck that declares no fields is normalised to `format: 2` at load. The role matrix lists the deck's own field labels. (#41)

## v11 — 2026-12-20
- Only the practice modes a deck can run are offered: Speed Sprint and Audio Flashcards always, the cloze modes only for sentence decks, Native Typing only for native-script decks. Each missing family returns a reason. (#24)

## v10 — 2026-12-20
- Audio Flashcards (Sensory Flash) no longer counts as correct answers: the route banks no scored result (mastery, accuracy and best streak stay put) and the audio HUD reports cards seen. (#25)
