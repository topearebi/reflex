# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** A parent running short daily recall sessions with a child, plus self-directed language learners who prefer to manually curate and share their own study decks.
- **Usage situations:** Short, high-tempo daily drill sessions on desktop or mobile (installed as a PWA), quick keyboard-driven deck authoring/curation, and supervised/kid-friendly flashcard sessions via the kid mode, Audio Flashcards.

## Product Purpose

Reflex is a rapid active-recall and reflex flashcard web app for any language, inspired by DJT Kana. One prompt has one definite answer; typing the match advances the card instantly without pressing Enter. Success means fast, frictionless daily sessions, effortless manual deck curation and sharing, and reliable recall across devices and scripts.

## Positioning

- **Instant zero-Enter reflex speed** across any language, bringing DJT Kana-style auto-advance to general vocabulary and cloze sentences.
- **Script-aware answer checking** that forgives typing friction without accepting wrong words: Pinyin tone numbers or tone marks, optional French/Yorùbá diacritics or strict mode, Arabic/Hebrew RTL and optional vowel marks, strict Japanese dakuten, and Anki-compatible cloze gaps.
- **Zero-account, offline-first ownership:** runs as an installable PWA with deep system integration (offline service worker, Screen Wake Lock in kid mode), local storage, and optional user-owned GitHub repo sync or JSON backup—no backend or login wall.
- **Fast manual curation & sharing:** keyboard-driven in-app spreadsheet deck editor, automatic unit chunking, and direct publishing to the site's static deck manifest so learning resources can be shared openly.
- **Specialized kid modes** alongside adult speed-drilling, built for ease of use from any browser or device.

## Operating Context

- Accessed in any modern browser or installed as a standalone PWA across desktop and mobile devices, online or offline.
- Deployed as static files to GitHub Pages at `reflex.topearebi.com` with no build step; local development runs via `npm run dev` (`node server.js`).
- Content is authored via built-in JSON decks in `data/`, pasted TSV spreadsheets, Anki cloze exports (`{{c1::word::hint}}`), or the in-app deck editor, and optionally synced/published using a user-supplied fine-grained GitHub token.

## Capabilities and Constraints

- **Architecture:** Plain HTML, CSS, and ES JavaScript modules with no build step; must remain directly deployable to GitHub Pages.
- **Offline & persistence:** Stale-while-revalidate service worker (`sw.js`); card `id`s must remain stable because progress is keyed by deck ID and card ID; sync and backup merges must be non-destructive (most recent practice wins, user cards never overwritten).
- **Multi-script support:** Must support Mandarin (`zh-CN` / Pinyin), French (`fr`), Yorùbá (`yo`), bilingual cloze, and arbitrary user-added languages including RTL (`ar`, `he`, `fa`, `ur`) and CJK.
- **Interaction modes:** Reflex sprint (instant auto-advance, reveal-and-retype on miss, weighted repetition with ~1-week decay), contextual and variable cloze sentences, reverse mode (`⇄`), and Audio Flashcards (the Sensory Flash route: one self-running loop — card, 2s pacing, reveal and spoken word, next card — with chrome suppressed, virtual keyboard disabled, Screen Wake Lock, and a 2.0s hold to unlock).
- **Naming:** User-facing product name is **Reflex** everywhere; retire "SpeedRecall" in UI and docs while preserving legacy storage keys (`speedrecall_v3`, `speedrecall_token_ledger`, `speedrecall-data.json`) for backward compatibility.

## Brand Commitments

- **Name:** Reflex (`reflex.topearebi.com`).
- **Existing assets:** PWA icons in `assets/icons/` (`icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) and web manifest (`manifest.webmanifest`).
- **Voice:** Direct, concise, utility-first—focused on speed and clarity rather than gamified bloat.

## Evidence on Hand

- Built-in decks in `data/` (`zh-hsk1.json`, `zh-radicals.json`, `fr-top500.json`, `fr-verbs.json`, `bilingual-cloze.json`, `yo-core.json`) indexed by `data/manifest.json`.
- Architecture and interaction reference in `DESIGN_NOTES.md` and usage documentation in `README.md`.
- Automated test suite in `tests/*.test.mjs` (`npm test`).
- No external testimonials, press, or marketing benchmarks on hand—do not fabricate any.

## Product Principles

1. **Speed above all:** Every millisecond between seeing a prompt, typing the answer, and seeing the next card matters.
2. **One prompt, one definite answer:** Forgive typing mechanics (accents, tone notation, case) without blurring correctness.
3. **Own and share your decks:** Manual curation, Anki/spreadsheet import, and static-site publishing should be effortless and account-free.
4. **Works anywhere, even offline:** Instant PWA launch on any device, resilient to poor or absent connectivity.
5. **Safe and approachable for kids too:** Dedicated kid modes should remove chrome and accidental exits while keeping sessions simple.

## Accessibility & Inclusion

- Language-aware `lang` attributes for fonts, screen-reader pronunciation, and automatic RTL direction (`ar`, `he`, `fa`, `ur`).
- Keyboard-first workflows for both drilling and deck authoring, alongside touch-friendly mobile PWA controls.
- Forgiving diacritic/tone input modes so learners on mobile or non-native keyboards are not blocked.
