# #100: Card faces — front / answer / hint (with a live preview)

Status: **draft — awaiting Tope's approval** · Epic #100 (Roadmap) · Last verified against: repo `main` `25e3edd` (v56)
Relates to: #81, #82, #83, #85 (absorbed) · #94 (a media front) · #101 (strictness) · #104 (capability honesty / the chooser) · #105 (content) · Extends #33.
Decisions: `docs/decisions/0010-modes-drill-and-review.md`, `0006-built-in-decks-are-read-only-starters.md`; hub `wiki/decisions.md` (2026-12-22: faces; hint/leak). A faces record is to be written with this epic (see Open questions).

The **face model** of the redesign: a card's cue, the field the learner types and the
hint that may help, all chosen from the deck's **own** fields, with a live preview.
It is the sibling of `specs/99-modes-and-runs.md` (the modes and the run axis) and
names the boundaries with #101 (Drill's internals and strictness), #104 (the
chooser's honesty and the presets), #105 (the content) and #94 (a media front),
which are their own epics and are referenced here, not repeated.

## The card            (from #100; cached, never edited here — change the card, then recopy)

Extends: #33 · Absorbs: #81, #82, #83, #85 (the strictness choice belongs to #101) · Relates to: #94, #104, #105

**Goal:** Choose the **front** (cue), the **answer** (the field you type) and the **hint** from the deck's own fields, with a **live preview**. The reveal shows the whole card. Faces can change mid-session, with clean state rules. Multi-field fronts are parked (front = one field).

**User stories**
- As a learner, I want to choose the front (cue) from the deck's fields, so that I can be prompted by a word, a picture, a sound or a meaning.
- As a learner, I want to choose the answer — the field I type — so that I can practise producing any face.
- As a learner, I want the answer to be a **canonical writing field** (not a free-text gloss or an example sentence), so that my answer has one definite form.
- As a learner, I want the answer never to be a picture or a sound, so that I'm never asked to type something untypeable.
- As a learner, I want to choose a hint field or **None**, so that I can get a clue, or none at all.
- As a learner, I want **one hint model** — `None | <field>` — so that there aren't two overlapping controls.
- As a learner, I want the hint never to be the answer or contain it, so that the drill stays honest.
- As a learner, I want the app to **block a front that equals the answer** (not merely warn), so that a leak can't be configured.
- As a learner, I want a preview **warning** when a front field leaks the answer, so that I catch cross-field leaks.
- As a learner, I want a live preview of a sample card as I choose the faces and hint, so that I can see what will show before I start.
- As a learner, I want to change the faces mid-session, so that I can switch direction without leaving the drill.
- As a learner, I want a mid-session face change to **reset cleanly** (active card, Sprint count, ledger attribution), so that nothing is corrupted.
- As a learner, I want **Reverse** to swap front and answer — enabled only when the front is answer-capable, with a colliding hint cleared — so that I can flip direction safely.
- As a learner, I want the reveal to show the whole card, so that I see everything after the attempt.
- As a deck author, I want the faces to come from my deck's own fields, so that any language's faces (script, romanisation, meaning, image, audio, example) work.
- As a deck author, I want a **sentence card** to map onto the faces (a masked front, the blank extracted as the answer), so that cloze fits the model.
- As an existing learner, I want my deck's `defaultPair` mapped to front/answer automatically, so that nothing breaks.

**Premortem (guard against)**
- **R1 — config sprawl.** Two modes + three faces + options is a bigger space than "pick one of three". → Per-deck defaults, one-tap presets (story in #104), progressive disclosure; measure time-to-first-card.
- **R2 — the front leaks the answer.** → **Hard-block `front === answer`**; a preview warning for cross-field leaks; evaluate the leak on the **masked** sentence front.
- **R12 — old decks and data break.** → The `defaultPair` compatibility story above, tested across all built-ins.
- **R15 — accessibility.** The preview and face selectors must be keyboard/screen-reader usable. → Proper semantics; a screen-reader pass.

**Absorbs:** #81 (answer-checking labels follow the chosen Back), #82 (hint never the answer), #83 (choose the hint field / None), #85 (Reverse must only swap front and back).

## Decisions already made

- **The faces are chosen from the deck's own fields** (Tope, 2026-12-22): the
  **front** (cue), the **answer** (the typed, graded field) and the **hint** (never
  the answer); a deck's fields can be script, romanisation, meaning, image, audio or
  example.
- **The answer is a canonical writing field** — a field with one definite typed form
  (not a free-text gloss or an example sentence); the answer is **never a picture or
  a sound**.
- **`front === answer` is HARD-BLOCKED** (not merely warned): a leaking face cannot
  be configured. A **cross-field** leak (a different front field whose value equals
  the answer's) is a **preview warning**; the leak is evaluated on the **masked**
  sentence front.
- **One hint model: `None | <field>`.** The hint is never the answer and never
  contains it (#82); the hint is the deck's context field, else its meaning field,
  else `None`.
- **The reveal shows the whole card** — every field, not only the answer — after the
  attempt.
- **Reverse swaps the front and the answer** (and only that): enabled only when the
  front is answer-capable, with a colliding hint cleared (absorbs #85).
- **Faces can change mid-session, with clean state rules** (active card, Sprint
  count, ledger attribution).
- **A sentence card maps onto the faces**: a masked front and the blank extracted as
  the answer (the author-validated target, #56/#109). Cloze is not a mode
  (`0010`).
- **A deck's `defaultPair` maps automatically** to front/answer so existing decks
  and data do not break (premortem R12).
- **Ownership:** **this epic** owns the faces; **#101** owns the strictness control
  (the answer field's system comparison is kept, not variant fields); **#104** owns
  capability honesty and the chooser (which options a deck offers, the one-line
  reasons, the presets and the persistence-as-preference); **#105** owns the
  content; **#94** owns a media front (an image/audio cue with a text answer).

## The model

| Face | What it is | Chosen from | Default |
|---|---|---|---|
| **front** (cue) | the field shown before the answer; **one field** (multi-field fronts are parked) | any field of the deck, rendered by its system (#94 owns an image/audio front) | `defaultPair.prompt` (its first field) |
| **answer** | the field the learner **types and is graded on** | a **canonical writing field** only | `defaultPair.target` |
| **hint** | a clue shown with the cue | `None` or one field | the deck's `context` field, else its `meaning` field, else `None` |

- **Canonical writing field** = a field the learner can type with one definite form.
  Its system is one of the **typed** systems (`plain`, `latin-diacritic`,
  `arabic-vocalised`, `hebrew-vocalised`, `pinyin`, `han`, `kana`, `zhuyin`, `ipa`).
  Excluded: the `audio` and `image` systems (untypeable), and the `sentence` field
  itself (a free-text sentence — a sentence card's answer is its extracted blank).
- **The per-card render.** A card is projected from its `values` onto the active
  pair: the front field is the **prompt**, the answer field is the **answer** (with
  the card's `accepts` as alternates), the hint field is the **hint**. Grading uses
  the **answer field's system** (`card._system`), never the deck's declared target.
  A card that has no value for a field the active pair needs is **skipped**, never
  shown blank.
- **The reveal** shows the whole card: the cue, the answer and the hint together.
- **Leak rules.** (1) `front === answer` (the same field id) is **hard-blocked**.
  (2) A **cross-field** leak — the front field's value on the sample card equals the
  answer's value — raises a **preview warning**. (3) The **hint** is suppressed
  whenever it would reveal the answer: its field is the answer field, its value
  equals the answer's, or the context→meaning fallback would show the answer (#82).
  For a **sentence** card the leak is evaluated on the **masked** front (the blank
  is the answer).
- **Reverse** swaps front and answer only; the input mechanic (auto-advance vs
  IME/Enter) must not change (#85). It is **disabled** when the front is not
  answer-capable (an image/audio front cannot become the answer), with a reason; a
  hint that collides with the new answer is cleared to `None`.
- **Defaults, per deck.** With no stored preference, front = `defaultPair.prompt`,
  answer = `defaultPair.target`, hint = context→meaning→`None`. A stored face
  preference uses a **new** per-deck key — `prefs.decks[id].faces` — never
  `prefs.decks[id].mode` (the strictness key, #99 §3), and never writes into a
  built-in deck (`0006`). The chooser and the preset machinery are #104's.
- **Kids / audio / image.** An `image` front is shown by its system (local blob URL
  or same-origin path, #87/#94); an `audio` front plays on mount (#103) and its
  **id or path is never shown or spoken**; neither can be the answer. The kids
  deck's hint (`hint` = the English word = the `say` target) is caught by the
  **value-equality** rule (#82).
- **Sentence / cloze.** On a sentence deck the front is the **sentence** field,
  rendered masked (the blank); the answer is the **blank** extracted from the
  author-validated target (#56/#109); the hint is the sentence's hint field. A
  word-only card in the same deck renders as direct recall.

## How it happens now (main `25e3edd`, v56)

- **The Card sides control (#54) is the only face control today** — a Front/Back
  pair, not a hint/model:
  - `index.html:316-343` — the **Card sides** matrix: `#roleFrontSelect`
    (`:321`, "Front (Show)"), `#btnRoleSwapModal` (`:327`), `#roleBackSelect`
    (`:332`, "Back (Type)"), and the hints toggle `#sessionShowHints` (`:340`).
    `#modeSelect` (`:308`) is the **Answer checking** select = strictness, not a face.
  - `js/app.js:1796-1806` — `renderPractice()` rebuilds both selects from
    `roleOptionsFor(deck)` and picks the defaults `activePromptRole` /
    `activeTargetRole`, else `deck.defaultPair.prompt[0]` / `deck.defaultPair.target`.
  - `js/app.js:1662-1678` — the `change` handlers and the swap button call
    `engine.setRoles(front, back)` then `#onRolesChanged()`.
  - `js/app.js:987-991` — `#onRolesChanged()` re-syncs the Drill route and the mode
    cards only; it **does not** reset the session, the Sprint count or the ledger.
  - `js/engine.js:109-116` — `setRoles(promptRole, targetRole)` re-projects the
    current card; `js/engine.js:121-129` — `flipRoles()` swaps the active pair;
    `js/engine.js:63-72` — `#activePair()` falls back to `defaultPair.prompt`
    (which may be an **array**, joined) and `defaultPair.target`.
- **The card's fields are resolved in `cardView` (`js/state.js:332-381`):** the
  prompt is the joined `defaultPair.prompt` (`:342-344`), the answer is the target
  field's value (`:345`), `answers = [answer, ...accepts]` (`:369`), and the hint is
  `subtitle = (context || meaning)` (`:371`) — there is **no user-chosen hint
  field**, only that fallback.
- **The field list** the control offers is `roleOptionsFor(deck)`
  (`js/state.js:383-392`) — the deck's own `fields`, or the legacy
  `script`/`phonetic`/`gloss` trio for a deck that declares none.
- **The system registry** (`js/normalizer.js:47-61`) holds `image` (`:60`, a
  rendering-only media system, #47), `audio` (`:58`) and `sentence` (`:57`); the
  **Roles** are `writing`/`phonetic`/`meaning`/`audio`/`context`
  (`js/normalizer.js:25-31`). `modesForSystem` (`:83-99`) and `effectiveMode`
  (`:240-243`) are the **strictness** rules — #101's, not faces.
- **Grading follows the typed field**, not the deck: `js/engine.js:101-102` sets
  `card._system = targetField?.system`, and `#matches` (`:371-377`) uses it — so a
  face change re-grades on the new answer field already.
- **The reveal shows one field.** `index.html:117-120` — `#cardReveal` /
  `#cardAnswer` render the answer alone; the cue (`#cardPrompt`) and hint
  (`#cardHint`) are not re-shown together as "the whole card".
- **The hint is one fallback, rendered plainly.** `js/app.js:1391-1394` sets
  `el.hint.textContent = card.subtitle` and hides it on the hints preference
  (`prefs.defaultShowHints`, `:1392`); toggles at `js/app.js:1681-1688` (session),
  `:1691-1696` (`#btnHintToggle`, `index.html:34`) and the `H` key (`:1724-1732`).
  There is no `None`, no chosen hint field, and no leaking-value guard.
- **The in-drill reverse** exists separately: `#btnRoleFlip` (`index.html:37`),
  handler `js/app.js:1698-1708`, and the `Tab` shortcut `js/app.js:1715-1723`, both
  calling `engine.flipRoles()`.
- **There is no live preview anywhere.** The card region is `index.html:111-126`
  (badge, image, prompt, hint, reveal); `setCardImage` (`js/app.js:1395`) shows an
  image on a dealt card only; the practice sheet (`index.html:265-359`) has no
  sample card. `#drillRoute` (`js/app.js:958-971`) picks Reflex vs strict production
  from the typed field's system (#54/#85); the mode cards are
  `renderModeCards` (`js/app.js:1865-...`), the Review player is
  `renderReviewControls` (`js/app.js:677-724`).
- **The six built-ins** (`data/manifest.json`) and their `defaultPair`, checked for
  the compatibility story:

  | Deck | Fields (id · role · system) | `defaultPair` prompt → target |
  |---|---|---|
  | `zh-hsk1` | `hanzi`·writing·`han`; `pinyin`·phonetic·`pinyin`; `english`·meaning·`plain` | `hanzi` → `pinyin` |
  | `zh-radicals` | `hanzi`·writing·`han`; `pinyin`·phonetic·`pinyin`; `english`·meaning·`plain` | `hanzi` → `pinyin` |
  | `fr-top500` | `french`·writing·`latin-diacritic`; `english`·meaning·`plain` | `french` → `english` |
  | `fr-verbs` | `cue`·writing·`latin-diacritic`; `form`·writing·`latin-diacritic`; `meaning`·meaning·`plain` | `cue` → `form` |
  | `yo-core` | `yoruba`·writing·`latin-diacritic`; `english`·meaning·`plain`; `note`·context·`plain` | `yoruba` → `english` |
  | `bilingual-cloze` | `sentence`·writing·`sentence`; `blank`·writing·`plain`; `hint`·context·`plain` | `sentence` → `blank` |

  Note the answer is a `phonetic` field on `zh-hsk1`/`zh-radicals` and a `meaning`
  field on `fr-top500`/`yo-core` — both typeable, so both are answer-capable under
  the model above (Open questions confirms the wording).

## Design

### 1. Per-face choice — the deck's own fields

- Replace the front/back **Card sides** matrix (`index.html:316-343`) with the three
  faces the model names: **Front**, **Answer**, **Hint**, each listing the deck's own
  fields (`roleOptionsFor`, `js/state.js:383-392`) plus `None` for the hint only.
- **Front** lists every field (including a media field, #94).
- **Answer** lists only **canonical writing fields** (the typed systems above);
  an `audio`/`image`/`sentence` field is omitted with a one-line reason.
- **Hint** is one list: `None` + every field, defaulting to context→meaning→`None`.
- Selecting a face re-projects the active card (`engine.setRoles`,
  `js/engine.js:109-116`); **Front === Answer** is blocked at the control.
- The chosen faces persist under the **new** key `prefs.decks[id].faces = { front,
  answer, hint }` (never `mode`); a load tolerates a missing/unknown field id and
  falls back to the `defaultPair` mapping. #104 owns the chooser's filtering, the
  reasons, the presets and the persistence-as-preference (`0006`).
- **Reverse** (the swap button and the `Tab` key) swaps front and answer **only**;
  `#drillRoute`/`#syncDrillRoute` (`js/app.js:958-991`) must not re-route on an
  in-drill reverse (#85). It is disabled when the front is not answer-capable, and a
  hint that now collides with the answer is cleared to `None`.

### 2. The live preview — the `#28` practice surface

- Add a **preview** to the practice sheet (`index.html:265-359`): a sample card
  rendered with the chosen front/answer/hint, updating live as the faces change.
- The preview is **read-only**: it writes no progress, exposure or ledger entry and
  deals no card. It uses the same card/section classes and the same rendering path
  as a real card (image via `setCardImage`, hint via `subtitle`), so the preview and
  the drill cannot drift.
- The sample is a card from the deck's selected pool that carries a value for every
  chosen field; if none does, the preview says so (a one-line reason). Which card is
  the sample is an Open question.
- A preview **warning** (cross-field leak, or the hint suppressed) is shown with
  `role="status"`, never as raw colour alone, and readable by a screen reader.
  `front === answer` is blocked before the preview (not warned).
- 44px targets, keyboard operable, 320px no overflow, 12px floor.

### 3. The leak evaluation

- **Hard block** `front === answer` (same field id) — the preview and the deal
  refuse it.
- **Warn** on a **cross-field** leak — the front field's value on the sample equals
  the answer's value (the R2 case).
- **Suppress the hint** by the #82 rule when the hint's field is the answer, its
  value equals the answer's, or the context→meaning fallback would show the answer.
- For a **sentence** card, evaluate on the **masked** front: the blank (the answer)
  is removed from the sentence before the leak check.
- These rules are pure functions over (`fields`, sample card, chosen faces): one
  place, tested as a matrix (below).

### 4. Capability help and the one-line reasons — boundary with #104

- **#100** guarantees the **Answer** face only offers canonical writing fields and
  that `front === answer` cannot be configured.
- **#104** owns the **chooser's honesty**: which faces a deck offers end-to-end, the
  one-line reason for what is missing (#24's `routesForDeck` reasons are the model),
  the **one-tap presets** ("Read → Produce", "Hear → Write"), the runtime/offline
  audio check, and the "cannot test speaking" boundary. #100 provides the face
  values and the leak rule #104 renders.

### 5. Boundaries

- **#101 (Drill):** owns the strictness control rebuilt from the chosen **answer**
  field's system (absorbs #81) and the retrieval/miss/reveal mechanics. #100 owns
  the answer field and what the reveal **contains** (the whole card); #101 owns when
  it reveals.
- **#104:** owns the chooser, the reasons, the presets and the persistence
  (as above).
- **#105 (content):** owns the decks and sentences that exercise the faces; the
  rules #100 enforces (one definite answer, no leaking hint) are the content's too.
- **#94 (media front):** owns rendering an `image`/`audio` front and the "never
  spoken / never shown as text" rule; #100 lists a media field as a face.

## Stories → cards (proposed — not board cards; Tope assigns the IDs)

| Story | Slug | One-line scope | Covers |
|---|---|---|---|
| **A. Faces: front / answer / hint from the deck's fields** | `faces-model` | the three faces, the per-deck key, the `defaultPair` mapping, the hard block, and the whole-card reveal | front choice; answer choice; canonical writing field; untypeable answer excluded; `front === answer` block; reveal whole card; fields-from-deck; sentence mapping; `defaultPair` mapping |
| **B. Hint: one model (`None | <field>`) that never leaks** | `hint-model` | the single hint list, the default, and the #82 suppression rule | choose hint/None; one hint model; hint never the answer or contains it |
| **C. Live preview on the practice surface** | `live-preview` | a read-only sample card that updates as the faces change, with the cross-field leak warning | preview warning; live preview |
| **D. Reverse swaps front and answer only** | `faces-reverse` | the swap control: only a swap, disabled when the front is untypeable, colliding hint cleared | Reverse |
| **E. Mid-session face change resets cleanly** | `faces-mid-session` | a face change mid-run: active card, Sprint count, ledger attribution | change faces mid-session; clean reset |

**A. `faces-model`** (suggested native ID **#119**, Tope assigns)
- [ ] Given a deck, when the face control opens, then Front and Answer each list the deck's own fields by label, and an `audio` or `image` field is not offered as an Answer.
- [ ] Given no stored face preference, then front = `defaultPair.prompt` and answer = `defaultPair.target`, verified for all six built-ins.
- [ ] Given `front === answer` (same field id), then the combination is blocked and no card is dealt with it.
- [ ] Given a chosen front and answer, when a card deals, then the prompt shows the front field's value and a typed match is graded with the **answer field's** system.
- [ ] Given a miss or Reveal, then the reveal shows the whole card — cue, answer and hint — not only the answer.
- [ ] Given a sentence deck, then a sentence card renders masked with the extracted author-validated blank as the answer, and a word card in the same deck renders direct recall.
- [ ] Given a stored face preference, then it applies next session, tolerates a removed field id, and never writes into a built-in deck (`0006`).
- [ ] No new dependencies; release version bumped.

**B. `hint-model`** (suggested **#120**)
- [ ] Given a deck, then the Hint control is one list — `None` plus every field — defaulting to the `context` field, else the `meaning` field, else `None`.
- [ ] Given a chosen hint field, then a card shows that field's value as the hint (respecting the hints on/off preference).
- [ ] Given `None`, then no hint shows whatever the hints toggle.
- [ ] Given the hint field is the answer field, or its value equals the answer's value, or the fallback would show the answer, then the hint is suppressed (`#82`).
- [ ] Given a face change or swap mid-session, then the suppression rule re-applies without a reload.
- [ ] Given a deck with no context or meaning field, then the default hint is `None`.
- [ ] No new dependencies; release version bumped.

**C. `live-preview`** (suggested **#121**)
- [ ] Given the face control, when front/answer/hint change, then a sample card preview updates live and no real card is dealt.
- [ ] Given a front whose sample value equals the answer's value, then the preview shows a warning (it does not silently allow the pair).
- [ ] Given `front === answer`, then the preview is blocked and names the reason (mirrors A).
- [ ] Given an image or audio front, then the preview renders it by its system (or states why it cannot), with no media id shown as text.
- [ ] Given a phone 320px wide, then the preview and the controls fit without overflow and every target is ≥44px.
- [ ] Given a keyboard or a screen reader, then the selectors and the preview are operable and the warning is announced (`role="status"`).
- [ ] Given the preview is open, then no progress, exposure or ledger entry is written.
- [ ] No new dependencies; release version bumped.

**D. `faces-reverse`** (suggested **#122**)
- [ ] Given a running drill, when the learner taps Reverse (or presses Tab), then the prompt and answer swap and the typing mechanic (auto-advance vs IME/Enter) is unchanged (`#85`).
- [ ] Given a front that is not answer-capable (an image/audio field), then Reverse is disabled with a reason.
- [ ] Given the swap makes the hint equal the new answer, then the hint is cleared to `None`.
- [ ] Given the Card sides control on the surface, then that (not the in-drill reverse) decides the Drill route.
- [ ] A test fails before the change and passes after.
- [ ] No new dependencies; release version bumped.

**E. `faces-mid-session`** (suggested **#123**)
- [ ] Given a running session, when front/answer/hint change, then the active card is re-projected under the new pair (no stale prompt), or re-dealt when the pair cannot render it.
- [ ] Given a face change mid-sprint, then the Sprint dealt-count restarts so the run is one configuration, and no `sprint-complete` fires early.
- [ ] Given a face change, then mastery and ledger entries land under the field actually typed, never the previous answer.
- [ ] Given the new pair cannot render a card, then the card is skipped, never shown blank.
- [ ] Given a reload, then no half-configured pair is stored and the session is sound.
- [ ] No new dependencies; release version bumped.

Dependencies: **B** relates to **A** (a hint needs the answer face); **C** relates to
**A** (a preview needs the faces); **D** and **E** relate to **A**. None blocks #101
or #104 building on the model.

## Tests            (one per criterion)

- **A.** Unit: an `audio`/`image` field is not an answer option; the `defaultPair`
  mapping for all six built-ins; `front === answer` is blocked; grading uses the
  answer field's system; a card lacking a face value is skipped. Browser: the reveal
  shows cue + answer + hint; the sentence deck masks and extra-words render recall.
- **B.** Unit: the hint option set (`None` + fields) and its default; the hint is
  suppressed on field-equality, value-equality and the meaning fallback; `None`
  hides regardless of the toggle. Browser: choosing a hint field and `None`.
- **C.** Unit: the preview is read-only (no store write). Browser: the preview
  updates on each face change; the cross-field warning shows; a media front previews;
  320px no overflow; the warning is announced.
- **D.** Unit: a swap re-projects and does not change the Drill route. Browser:
  Reverse leaves the input mechanic unchanged; Reverse is disabled on a media front;
  a colliding hint clears.
- **E.** Unit: a face change mid-run re-projects the active card; the Sprint count
  restarts; the ledger token follows the typed field; an unrenderable card is
  skipped. Browser: a face change mid-run never shows a stale prompt.

## Test matrices (from #99 §"Test matrices"; the full matrix belongs to THIS epic)

1. **The full `front × answer × hint` matrix** — for each of the six built-ins,
   every (front, answer, hint) combination classed **valid / blocked-with-reason /
   warn**, plus the `defaultPair` mapping. This is the row #99 assigned to #100.
2. **`mode × front-type × speech-on/off × outcome`** — text / image / audio front ×
   Drill / Review × speech on/off, especially `(Review, front = audio, speech = on)`,
   `(Drill, front = audio, speech = off)`, `(Drill, text front: match / lenient /
   miss)` and the sentence `{{c1::}}` case. The audio rows are #103's.
3. **Kid lock × face** — the lock's allowed inputs per face; owned by #106.
4. **Mid-session face switch guard** — a face switch mid-run leaves mastery,
   exposure, the token ledger and `hasProgress` consistent; the strictness key
   (`prefs.decks[id].mode`) is untouched.

## Constraints            (only those not in AGENTS.md)

- No new dependencies. Reuse existing classes, tokens and the `cardView` /
  `setRoles` / `roleOptionsFor` machinery; no raw colours; 12px floor.
- The preview is **read-only** — it must not deal a card or write progress,
  exposure or a ledger entry.
- No built-in deck is mutated by a face preference (decision `0006`); the face key
  is `prefs.decks[id].faces`, never the strictness key `prefs.decks[id].mode`.
- Keyboard and screen-reader operable (premortem R15); the leak warning is text, not
  colour alone.

## Open questions

- **Mid-session Sprint count.** Proposed: a face change **restarts** the Sprint
  dealt-count (a run is one configuration) and re-projects/re-deals the active card.
  Tope to confirm, or say the count should carry across.
- **The preview's sample.** A real card from the selected pool (deterministic, its
  first) vs a synthetic sample. Proposed: the first pool card that carries every
  chosen face value.
- **Reverse's persistence.** Does an in-drill Reverse persist the new front/answer,
  or is it session-only (the Card sides control persisting)? #85 treated it as a
  live swap; `#onRolesChanged` (`js/app.js:987-991`) does not persist it today.
- **Multi-field fronts.** The card parks them ("front = one field"), but
  `defaultPair.prompt` is an **array** and `#activePair` (`js/engine.js:63-72`)
  joins it when no role is picked. Does the front collapse to the first field, or is
  a single default prompt shown until the learner picks one?
- **"Canonical writing field" wording.** The built-ins set a `phonetic` (`zh-hsk1`,
  `zh-radicals`) or a `meaning` (`fr-top500`, `yo-core`) field as the target. The
  model above treats any **typed** system as answer-capable; confirm the wording
  covers these, or narrow it to the `writing` role.
- **Is a `sentence` field ever the answer?** Assumed no — a sentence card's answer is
  its extracted blank. Confirm for a deck that types a whole sentence.
- **The hint on/off preference.** The global `prefs.defaultShowHints` and the
  per-session `#sessionShowHints` toggle (#84) are kept unchanged; confirm `None` is
  the only new hint dimension.
- **A faces decision record.** Should this epic write `docs/decisions/00NN-card-faces.md`
  (as `0010` did for the modes)?

## Decisions needed from Tope

- Approve the story split (A–E above) and the suggested IDs.
- The mid-session **Sprint count** rule (restart vs carry).
- The **preview sample** choice.
- Whether **Reverse** persists.
- Whether **meaning/gloss** fields are answer-capable (the "canonical writing
  field" scope).
- Whether to write a faces decision record.

## Build

(empty — draft; no app code is written from this spec until Tope approves it)
