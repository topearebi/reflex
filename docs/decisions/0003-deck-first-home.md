# 0003 Deck-first Home: languages, grouping and Start versus Resume

2026-12-21 · Decided by Tope · Card: #27 (build); #16, #26, #24, #21

Replaces: none · Replaced by: none

## Context

Home is deck-first only in name: the library is one flat `.home-deck-grid`
(`js/app.js:556-588`) with no grouping, no current-deck mark and a hero that
always says `Resume`. A deck's language is not a JSON field, but
`normalizeDeckMeta` derives `meta.lang` from the deck's speech field
(`js/state.js:409-410`), so decks already carry a usable language. The deck names
also carry the language and topic ("Mandarin · HSK 1 vocabulary").

## Decision

- **A deck's language is the derived `deck.lang`.** `normalizeDeckMeta` fills it
  from the deck's speech field (`js/state.js:409-410`); no deck JSON changes. Custom
  decks keep the `lang` the editor sets.
- **Group by language**, ordered as `LANGS` (`js/app.js:21-27`), with decks that
  declare no language in a final **"Other / mixed"** bucket. The topic stays in the
  deck name; no two-level grouping.
- **Each card shows** the deck name, mastery (`unitMastery`, #26) and a **compact
  mode hint** from `availableRoutes(deck)` (`js/routes.js:106-123`) — the first two
  short labels plus `+N`; the full list stays on the #28 surface.
- **The current deck is marked** with `aria-current="true"` and a "Current" badge,
  refreshed on `deck-changed`.
- **Start versus Resume** comes from progress: a deck is *drilled* when
  `state.progress` holds any `"<deckId>::…"` key. The hero CTA is `Start {mode}` for
  a never-drilled deck and `Resume {mode}` otherwise; switching decks updates it
  without a reload. Exposure-only (#26) does not count as drilled.
- **Structure only.** No new palette or typography; #16 applies the bolder identity
  on this structure after its own approved mock.

## Consequences

- A learner who arrives with a language in mind sees decks grouped under it, with
  how far each is and what modes it runs, before choosing.
- The grouped language is the same value `applyLanguage` uses (prompt/TTS), so the
  heading and the drill agree.
- Home renders one group per language with a nested grid; a deck with no cards or
  no language must still render (the only failure state is `#homeError`).
- #16's mock is drawn on this structure; #27's outcomes (grouping, mark,
  Start/Resume, keyboard resume) are constraints on it.
