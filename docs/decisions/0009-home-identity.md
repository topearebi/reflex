# 0009 Home identity: Console Index

2026-12-21 · Decided by Tope · Card: #16

Replaces: none · Replaced by: none

## Context

Home was the one Reflex surface without its own identity; #16's problem statement
is exact — "Home reads like a generic dashboard, not Reflex." #27 (`e307286`,
v24) already ships the structure Home needs: the deck wall grouped by language,
each card showing mastery and the modes it runs, the current deck marked, Start
vs Resume from progress, and Enter-to-start. #16 layers a visual identity on that
structure and must not touch the drill (`#stage`).

The identity has to survive the four `ui-themes` themes (Monograph default,
Earthy Forest, Flowery, Magic) in day or night, so it is expressed through
layout, type scale, motion and token roles — not a fixed palette. Two rounds of
Impeccable mockups were drawn (`specs/16-bolder-home.md`).

## Decision

- **The bolder Home identity is "Console Index."** Impulse's **current-deck
  console** — the eyebrow, display deck title, a demonstration of the zero-Enter
  advance (a mock card `我 → wo3` that advances on its own), the Start/Resume CTA,
  the `↵ to start` hint and a monospace **meter row** — is the first **wide**
  block on Home; Index's **table-of-contents** navigation (a language rail on
  desktop, a chip row on phone) and **wide, numbered chapter blocks** of decks
  carry the library beneath it.
- Drawn on #27's structure: grouping by language, the current-deck mark
  (`aria-current` + "Current"), Start vs Resume, and Enter-to-start all stay.
- **`#stage` is unchanged.**
- **Colour comes from `ui-themes` only.** Reflex takes all colour, type, geometry
  and motion from the shared theme the learner has chosen (Monograph default,
  also Earthy Forest, Flowery, Magic; day or night). Home uses token roles, never
  a palette of its own: `--accent` is the single signal (the CTAs, the current
  deck, the demo caret), `--category-1…6` mark language groups, `--status-ok`
  the demo "advance" cue, and surfaces/ink/borders come from `--bg-*`/`--text-*`/
  `--border-*`. No raw colours, no app-local palette (enforced by
  `tests/theme.test.mjs`). Motion is CSS-only and confined to the console (static
  under `prefers-reduced-motion`). Tope, 2026-12-21: the app gets its themes from
  `ui-themes`, so any distinctive palette is a `ui-themes` theme, not app code.
- Mockups: `/tmp/opencode/shots/16-r2-console-{phone,desktop}.png` and the theme
  proofs `16-r2-theme-*` (temporary; regenerate from `specs/16-bolder-home.md` if
  that directory is cleared). Spec: `specs/16-bolder-home.md` (§ Round 2).

Round 2 offered three hybrids; Tope chose **D · Console Index** (E, "Lead
Console", and F, "Docked Console", were the alternatives).

## Open before build

Resolved at build (Tope's stated defaults, 2026-12-21; built as v30 on
`opencode/16-bolder-home`):

- The hero demo is a **loop**, collapsing to a **static** `我 → wo3` frame under
  `prefers-reduced-motion` (the loop pauses on hover/focus as a **courtesy, not a
  WCAG 2.2.2 control**; its `3.8s`/`1s` timings are the demo's own duration, kept
  literal — not a UI transition).
- **Language colour-coding** via `--category-*` is kept (a stable token per
  language, from the `LANGS` order).
- The **meter row** is kept (mastery % / cards / streak, monospace, `aria-hidden`).
- Console **micro-copy** stays "Current deck"; the CTA keeps #27's Start/Resume
  label logic ("Resume Recall" until a deck has progress).

## Consequences

- Home gets a first viewport that *shows the product working* (the advance), not
  a generic dashboard, and an index-style library that scales to many decks.
- The change is Home-only; the engine, routes and `#stage` are not touched.
- The identity is theme-agnostic: it reads correctly in all four `ui-themes`
  themes; a distinctive Reflex palette, if wanted, is a **`ui-themes` theme
  proposal** (its own repository, board, `THEME-SHEET.md` → `themes/<id>/` →
  `validate.js` → `registry.json`), not app code.
- A visible change: per `AGENTS.md` it **waits for Tope** before any merge. Built
  as **v30** on `opencode/16-bolder-home` (2026-12-21), left unmerged for Tope's
  test.
