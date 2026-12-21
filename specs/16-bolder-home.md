# #16: Bolder homepage redesign — options and mockups

Status: **built on `opencode/16-bolder-home` (v30, pushed, unmerged) — awaiting Tope's test. Not merged; card in Progress.** Option **D · Console Index** was chosen by Tope 2026-12-21 (the mock gate is met); the build spec is the option-D section below plus the Build note. Last checked against `main` `e63ccfd` (v29).

Chosen: **D · Console Index** (round 2, below) — Impulse's current-deck console
(the zero-Enter auto-advance display + meter row + Start/Resume) as the first
**wide** block, with Index's **table-of-contents** navigation and **wide chapter
blocks**; `#stage` untouched. The build defaults were Tope's proposed ones (see
Resolved defaults below).

## Build — D · Console Index (2026-12-21, v30)

Built on branch `opencode/16-bolder-home`, worktree `/tmp/opencode/wt-16`, off
`main` `e63ccfd` (v29). Files: `index.html` (`#homeHub` restructured into
`#homeContents` + `.home-hub__content`), `js/app.js` (`renderHomeHub`,
`buildDeckGroups`, `renderDeckChapter`, `renderDeckEntry`, `renderContentsItem`;
helpers `categoryForLang` / `nativeLanguageName`), `css/app.css` (the Home block
replaced by the Console Index styles), version v29 → v30.

- The **console** (`#quickResumeHero.console`): eyebrow "Current deck", the
  display deck title (`#heroTitle`), the CSS-only `我 → wo3` demo + ADVANCE cue +
  caption, the unchanged Start/Resume CTA and `↵ to start` hint, and the
  `aria-hidden` meter row (`#meterMastery` / `#meterCards` / `#meterStreak`).
- The **Index**: `#homeContents` (sticky rail ≥1024px, chip row on phone) over
  numbered `.home-deck-chapter` blocks, each listing `.home-deck-entry` rows
  (name, `deckModeHint`, dotted leader, mono mastery) with the current deck
  `aria-current="true"` + "Current". Entries still open the #28 surface.
- **Resolved defaults** (Tope's defaults, used): loop demo, static under
  `prefers-reduced-motion`; keep `--category-*` per language; keep the meter row;
  console micro-copy "Current deck" / "Resume Recall" (the CTA keeps #27's
  `Start`/`Resume` + mode-label logic).
- **Tests:** `tests/home_identity.test.mjs` (8, source/structure), extended
  `tests/browser/smoke.spec.mjs` (console, meters with seeded mastery, contents
  list/focus by Enter and click, chapters, counts, phone order, deck-switch
  meters, reduced motion), version pins bumped in `tests/integration.test.mjs`
  and the pin tests. `npm test` 269 pass, `npm run test:browser` 38 pass
  single-worker (two unrelated timing flakes pass on retry: the #29 lock hold and
  the #51 tabs), lint clean.
- **Review (2026-12-21, claude-sonnet-5-5): CHANGES NEEDED → fixed.** Round 1
  fixes: the console leads on phone (console, quick actions, contents, library —
  now also the DOM order, so tab/reader order matches); both grid items are
  pinned to row 1 so a hidden contents nav cannot shift the desktop layout and
  the empty state keeps its width; an entry's `aria-label` carries its modes and
  mastery; `tests/visual.test.mjs` parses each control's real `min-height`;
  radii use `--radius-sm`; the redundant first-run intro is removed. Round 2
  fixes: a contents link scrolls to and **focuses** its chapter
  (`tabindex="-1"`); `aria-current` sits on the link; the meters use one set
  (Cards = the deck's card count, matching Mastery's denominator). **Declined,
  with reasons:** the demo's literal `3.8s`/`1s` loop timings (the demo's own
  semantic duration, not a UI transition; Tope chose a looping demo — static
  under reduced motion; the hover/focus pause is a courtesy, not a WCAG 2.2.2
  claim); trimming the options spec (it is the design record).
- **Re-review (2026-12-21, claude-sonnet-5-5): APPROVE.** Low findings fixed: the
  decision record no longer claims WCAG 2.2.2 for the hover pause; the desktop
  rail is height-capped and scrolls; the contents label keeps its `lang` only for
  a real native name; the spec's stale "not a build spec" note and open questions
  are gone. Added a mouse-click contents test and a deck-switch meters assertion.
  Untested leftovers reported to Tope: empty/single-deck at both widths, a
  non-zero streak meter, a mixed-language current deck, many-language rail
  scrolling, and contrast (tokens not verifiable from the diff).
- Screenshots: `/tmp/opencode/shots/16-build-{phone,desktop}.png` and
  `16-build-theme-{monograph,earthy-forest,flowery,magic}.png`.

**Colour is `ui-themes`, not app code (Tope, 2026-12-21).** Reflex takes its
themes from the shared `ui-themes` library, so the D build adds **no palette**:
it maps the identity onto token roles only — `--accent` as the single signal,
`--category-1…6` per language, `--status-ok` for the demo cue, and
`--bg-*`/`--text-*`/`--border-*` for surfaces and ink. The round-2 mockups
already did this and were rendered in Monograph (the default) and proved across
all four themes (`16-r2-theme-*`), so the build works under whatever theme the
learner picks. A distinctive Reflex palette, if wanted, is a **`ui-themes` theme
proposal** (a separate repository/board: fill `THEME-SHEET.md`, add
`themes/<id>/tokens.css` + `theme.json` + `BRIEF.md`, run `validate.js`, add the
id to `registry.json`) — not part of this card.

## Context

Home is the only Reflex surface without its own identity. The card's problem
statement is exact: *"Home reads like a generic dashboard, not Reflex."* #27
(v24) has already shipped the **structure** Home needs — the deck wall grouped by
language, the current-deck mark, Start/Resume from progress, and keyboard resume
(`docs/decisions/0003-deck-first-home.md`). #16 layers a **visual identity** on
that structure; it does not re-plan the structure and must not touch the drill
(`#stage`, the engine, the routes).

The constraints that shape every option:

- **Build-free static PWA.** Vanilla ES modules, no framework, no build step, no
  new dependencies.
- **Reuse the hub `ui-themes` tokens — no raw colours.** Reflex ships four
  themes (Monograph default, Earthy Forest, Flowery, Magic) that a learner can
  switch at any time, in day or night. So the homepage identity has to be
  expressed through *layout, type scale, motion and token roles* (accent,
  `--category-1…6`, status ink), not a fixed palette. The identity must survive
  all four themes; the mockups prove it (see the theme proofs below).
- **Keep #27's outcomes:** grouping by language, each card showing mastery and
  the modes it runs, the current deck marked, Start vs Resume from progress, and
  Enter-to-start on Home.
- **12px text floor, mobile-first, WCAG AA contrast, ≥44–48px targets.**

The **identity idea** all three take from the product: Reflex's whole promise is
the *instant, zero-Enter advance* ("type the answer — it advances on its own"),
across *many scripts*. That is the material a generic dashboard cannot use. Each
option makes a different, defensible bet on where the boldness comes from:
**motion**, **typography**, or **density**.

Rendering note: the mockups are throwaway static HTML (kept outside the repo at
`/tmp/opencode/mocks16/`, never committed) rendered in headless Chromium at
390×844 and 1280×720, in the Monograph theme unless stated. They use the vendored
`ui-themes` tokens directly.

---

## Option A — **Impulse**  *(recommended)*

**The homepage as a reflex instrument — the first viewport performs the product.**

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-impulse-phone.png`, `16-impulse-desktop.png` (full-page: `…-phone-full.png`, `…-desktop-full.png`) |
| Library full text | `#homeHub`; hero `#quickResumeHero` → a "console"; quick tiles; `.home-hub__browse-header`; `.home-deck-groups` |

**Identity idea.** Home is a *speed instrument*: a labelled console of readouts
around one big signal. The hero stops being a card and becomes a **panel that
demonstrates the mechanic** — a mock card (`我 → wo3`) that auto-advances on a
loop, with a live **ADVANCE** flash and the caption *"Type the answer — it
advances on its own. No Enter."* The CTA is the physical start control beneath
it.

- **Typography:** instrument labelling — tracked uppercase micro-labels, and
  monospace (`--font-mono`) for every numeral (mastery %, counts, streak). The
  deck title is the one display-weight element, in the deck's own script
  (`lang` attributes) so Mandarin reads as Mandarin.
- **Colour:** restrained. Neutral ground; the theme **`--accent` is the single
  signal** (the CTAs, the current deck, the demo caret). **Each language group is
  colour-coded with a `--category-1…6` token**, drawn from the role the token
  system already exists for.
- **Layout:** single vertical console on phone (hero → instrument meters →
  quick actions → language channel strip → wall); two columns ≥1024px, library
  right, exactly as #27 laid out.
- **Motion (the signature):** the hero's auto-advance loop, echoing the product's
  own 150ms lateral nudge; mastery bars fill; the current deck's panel carries a
  4px accent edge. Collapses to a static final frame under `prefers-reduced-motion`.

**Rationale.** It answers "reads like a generic dashboard" most directly: a
visitor leaving after one viewport remembers *a card that typed itself and
advanced* — the product, not a mood. It fits principle #1 (Speed above all) and
the brief's "built on speed and keyboard use", and it is the smallest lift on
#27's structure (the wall is untouched; only the hero and the strip are new).

**Exactly what changes on Home (`#stage` untouched):**
1. `#quickResumeHero` → a **console panel**: eyebrow "Current deck", display
   deck title, the auto-advance demo strip, the caption, the Start/Resume CTA
   (unchanged label logic), and the `↵ to start` hint.
2. A new **instrument meter row** under the hero: mastery %, card count, streak
   (monospace, `aria-hidden` duplicates of values already announced elsewhere).
3. A new **language channel strip** above the wall: All + one chip per group
   (native name + `--category-*` tick); the selected chip uses `--accent`.
4. The wall keeps #27 exactly: `.home-deck-group` sections, `.home-deck-card`
   with mastery, compact mode hint, `aria-current` + Current badge. Each group
   and card gains a `--category-*` accent edge and a monospace mastery figure.
5. Quick tiles (Kid mode, + New deck) and the browse header stay.

**Risk / cost.** The hero loop is real motion and JS-free CSS only; the meter row
is decorative and must stay `aria-hidden`. Both are confined to the hero so the
wall stays scannable.

---

## Option B — **Index**  *(the distinctive brand bet)*

**The homepage as a language index — the scripts are the hero material.**

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-index-phone.png`, `16-index-desktop.png` (full: `…-full.png`) |

**Identity idea.** Reflex is a library of scripts, so Home is set like a
**reference book's index**. The first viewport is a masthead — *"Six decks, many
scripts."* — over a **specimen band** that renders the same idea across scripts
(`我 wǒ "I" · fenêtre · olùkọ́ · Elève`). The deck wall becomes **numbered
chapters**: each language is a chapter with a large heading, its native name,
its deck count, and a faint oversized script watermark; the decks are **index
entries** — name, mode line, dotted leader, mastery figure.

- **Typography:** the boldness is type scale and specimen. A heavy sans display
  for the masthead and chapter names, the deck's own script at specimen size,
  monospace numerals for the index figures.
- **Colour:** ink and hairline rules; **`--category-*` as the chapter's edge
  tab**; `--accent` reserved for the current marker and the Resume action.
- **Layout:** contents rail (desktop only) + chapter column; single column,
  contents hidden, on phone.
- **Motion:** quiet and book-like — chapter rules sweep in, the watermark sits
  still. Deliberately the calmest of the three.

**Rationale.** It is the move a dashboard cannot make: it uses the *scripts
themselves* — the reason someone installs Reflex — as the identity, and it
flatters the curator/scholar and multi-script promise. Strongest "own the brand"
answer, weakest "feel the speed" answer.

**Exactly what changes on Home (`#stage` untouched):**
1. A new **masthead + specimen band** replaces the hero card's prominence (the
   specimen band is illustrative; the real deck content is the wall).
2. The **Resume entry** becomes an index row: `▸` the current deck title, its
   meta line, and the Resume button (Start/Resume label logic unchanged), with
   the `↵ to start` hint beneath.
3. The wall becomes **chapters**: `.home-deck-group` restyled with a number,
   native name, deck count, watermark, and `.home-deck-card` restyled as an
   index entry with dotted leader and mastery figure; `aria-current` + Current
   mark preserved.
4. A **contents rail** (desktop) mirrors the language groups.

---

## Option C — **Bench**  *(the practical, dense bet)*

**The homepage as a maker's tool rack — decks are tools you grab.**

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-bench-phone.png`, `16-bench-desktop.png` (full: `…-full.png`) |

**Identity idea.** Home is a **workbench**: a sticky language rail, a single bold
**grab tile** at the top (the current deck's representative glyph 我 in a
category-tinted block, name, meta, Resume), and the wall as a **dense board of
tiles** — each tile anchored by a big script glyph, the deck name, a big
monospace mastery numeral and the mode list.

- **Typography:** display glyphs in the deck's script as the tile anchor;
  monospace figures; compact labels.
- **Colour:** committed. `--accent` on the grab tile and the current tile;
  `--category-*` **washes** behind each tile's glyph.
- **Layout:** app-shell — topbar tools (Kid, New, Settings), grab tile, sticky
  rail, tile board (2-up phone, up to 4-up desktop).
- **Motion:** snappy — tiles lift on hover/press, rail indicator slides, the
  glyph micro-flips.

**Rationale.** Reflex is about owning and curating decks fast; the home should be
a workshop you reach into, not a page you read. The most "app" of the three and
the densest at a glance.

**Exactly what changes on Home (`#stage` untouched):**
1. The topbar gains **Kid / New / Settings tool buttons** (Home only).
2. A new **grab tile** replaces the hero: current deck glyph (category-tinted),
   name, meta, Start/Resume CTA (label logic unchanged), `↵ to start`.
3. A new **sticky language rail** (native names + counts + `--category-*` ticks).
4. The wall becomes a **tile board** grouped by language; each `.home-deck-card`
   becomes a tile with glyph, mastery numeral, modes and a category wash;
   `aria-current` + Current mark preserved.
5. Quick tiles are absorbed into the topbar tools.

---

## Recommendation

**Option A — Impulse.** It fixes the stated problem ("a generic dashboard") in
the first viewport by making the product's one un-copyable behaviour — the
instant, zero-Enter advance — visible, and it does it with the least risk to
#27's structure: the wall is unchanged, the motion is CSS-only and confined to
the hero, and the whole identity rides on theme tokens so it holds in all four
themes.

- **Choose B** if the priority is a distinctive *brand* and a quieter, scholarly
  feel over a demonstration of speed. B is the strongest "own the scripts" story.
- **Choose C** if the priority is density and a fast, app-like browse, and the
  six-deck content looks fine as tiles (note: with only two decks per language,
  the desktop tile board leaves visible empty columns — a content-scarcity, not
  a design, artifact).
- **Mix** is possible (e.g. A's hero + B's chapter wall), but the options are
  written as coherent wholes on purpose; a mix should be its own decision.

## Theme proofs (Option A)

The same Impulse home under each shipped theme, showing the identity is
token-driven and survives the theme switch (mobile):

- `/tmp/opencode/shots/16-theme-monograph.png` (default, day)
- `/tmp/opencode/shots/16-theme-earthy-forest.png` (day)
- `/tmp/opencode/shots/16-theme-flowery.png` (day)
- `/tmp/opencode/shots/16-theme-magic.png` (night)

## Open questions for Tope

1. **Which option?** (A recommended; B or C acceptable; or ask for a mix.)
2. **A's hero demo:** keep the looping auto-advance demo, or show a *single*
   static `我 → wo3` frame with the caption? (Motion budget and "no gamification"
   judgement.)
3. **Language colour-coding** (A/C use `--category-*` per language): keep, or
   keep languages neutral and let `--accent` alone carry colour?
4. **Meter row** (A): three readouts, or fold the numbers into the hero meta
   line only?
5. **Option B's specimen band:** is illustrative content (not real deck data)
   acceptable on Home, or must every glyph shown come from an installed deck?
6. **Naming/tone:** does the plain "Resume" / "Current deck" copy stay, or should
   the chosen identity ship its own micro-copy (A leans "instrument": e.g.
   "Ready", "Signal")?

---

# Round 2 — Impulse × Index hybrids (2026-12-21)

Tope's feedback: he likes **Index's layout** — the table of contents for
navigation and the **wide blocks** — and **Impulse's current-deck display** (the
console that performs the zero-Enter advance). His picks, in order: **Impulse
1st, Index 2nd**. Round 2 blends those two: every variant is the **Impulse
identity on Index's layout**, differing only in how the console and the
ToC/wide-block index sit together. Round 1 stays below for reference.

Shared in all three: the **console** (eyebrow, display deck title, the
auto-advance `我 → wo3` demo + caption, Start/Resume CTA, `↵ to start`, the
instrument meter row), the **ToC navigation** (language list / chip row), the
**wide chapter blocks** (numbered language chapters, index entries with leader
dots and mastery), `--accent` as the single signal, `--category-*` per language,
mono numerals, and the 12px floor / AA / #27 outcomes. `#stage` untouched.

## D · **Console Index** — balanced *(recommended)*

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-r2-console-phone.png`, `16-r2-console-desktop.png` (full: `…-full.png`) |

The console is the **first wide block in the content column**, the ToC rail
sits beside it (desktop) and the wide chapter blocks follow. On desktop the
console's meters run down its right side (an instrument cluster); on phone the
console leads, then the library. Closest to "both at the same level": the
console and the index are peers in one column, navigated by the rail.
*(Full text: `specs/16-bolder-home.md`.)*

## E · **Lead Console** — most Impulse

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-r2-lead-phone.png`, `16-r2-lead-desktop.png` (full) |

The console **owns the first viewport** as a full-width banner (bigger title,
meters as a horizontal strip to the right); the ToC rail and the wide blocks
follow beneath. This is literally "Impulse first, Index second" at desktop; on
phone it reads like D with a larger title.

## F · **Docked Console** — most Index

| | |
|---|---|
| Mockups | `/tmp/opencode/shots/16-r2-dock-phone.png`, `16-r2-dock-desktop.png` (full) |

The console is **docked into the ToC rail** (a compact console above the
language nav), so the **wide index blocks lead**. Phone: a compact console,
then a language chip row, then the index. The most Index-led of the three.

## Round-2 recommendation

**D · Console Index.** *(Chosen by Tope, 2026-12-21.)* It holds both things he
liked at the same level — the console and the wide-block index are peers — and it
is the cleanest to build on #27 (the console sits in the content column; the
rail, chips and chapter blocks are additive).

## Round-2 theme proofs (D)

The same home under each theme, showing it stays token-driven:
`/tmp/opencode/shots/16-r2-theme-monograph.png` ·
`16-r2-theme-earthy-forest.png` · `16-r2-theme-flowery.png` ·
`16-r2-theme-magic.png`.

## Round-2 open questions

1. Which of **D / E / F**? (D recommended.)
2. Same round-1 questions still apply: loop vs still demo, language
   colour-coding, the meter row, and identity micro-copy.

---

## Constraints (from the repo, unchanged)

- No new dependencies; no build step.
- No raw colours, font families, radii or easings — `ui-themes` tokens only
  (`tests/theme.test.mjs`).
- Keep the 12px text floor (`#17`), ≥44–48px targets (`tests/visual.test.mjs`).
- Preserve #27's outcomes and Enter-to-start on Home.
- `#stage` and the drill are untouched.
- Visible change: it **waits for Tope** before any merge (`AGENTS.md`).
