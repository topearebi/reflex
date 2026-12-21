# 0001 Mastery and exposure are separate progress tracks

2026-12-21 · Decided by Tope · Cards: #26 (build), #25, #28

Replaces: none · Replaced by: none

## Context

Reflex shows "how well do I know this deck?" as one mastery figure
(`Store.unitMastery`, `js/state.js:746-749`), already displayed on the home deck
card, the deck-detail practice surface (#28) and the Settings deck summary. Audio
Flashcards is an *exposure* mode: since #25 it banks no scored result, so its
sessions leave mastery untouched. Nothing, however, records that a card was seen
in an exposure mode, so the audio loop's only trace is the in-memory
`sessionCardsSeen` (`js/app.js:116`). The deck-first brief calls for progress in
two tracks: mastery (scored modes) and exposure (audio).

## Decision

- **Mastery and exposure stay separate.** Mastery is one calculation, shown the
  same everywhere; exposure never folds into it, and a second mastery figure is
  not introduced (#26).
- **Exposure is a per-card count of viewings**, persisted in its own `seen` map
  (`"<deckId>::<cardId>"` → `{ n, t }`), with distinct-seen derived for display.
  It is a parallel map to `progress`, with its own merge rule (higher `n`, later
  `t`), so mastery can never absorb it. Data only; display is #27/#28 (#26).
- **"Reset progress" clears the exposure track too** (#26).
- **The Settings deck-summary mastery figure** (`#deckSummaryCard`,
  `#deckSummaryMetrics`) is #31's to remove or unify when it restructures
  Settings; #26 does not touch it (#26/#31).

## Consequences

- Exposure can grow without affecting accuracy, streak or mastery, so an audio
  session is safe to leave running for a child.
- A deck can later show "seen X of N" beside "N% known" without a second mastery
  calculation (#27 home, #28 practice surface).
- The `seen` map rides the existing backup and cloud/GitHub sync payloads
  (`exportData`/`mergeData`); the schema stays 3.
- The word "exposure" in the store's `TokenExposureLedger` keeps its own meaning
  (token-level reviews/errors); the deck track is `seen` to avoid collision.
