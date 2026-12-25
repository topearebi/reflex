# #100: Card faces — front / answer / hint (with a live preview)

Status: **draft — recommendations accepted 2026-12-23; awaiting Tope's go to build** · Epic #100 (Roadmap) · Last verified against: repo `main` `25e3edd` (v56)
**Superseded in part 2026-12-25:** the **hint model is dropped** and the front becomes a **cue set** (decision `0012`); a **cloze front shows the sentence + its translation** (decision `0013`). The hint sections below are marked superseded and will be reconciled when #100 is picked up — see "Cue set and cloze".
Relates to: #81, #82, #83, #85 (absorbed) · #94 (a media front) · #101 (strictness) · #104 (capability honesty / the chooser) · #105 (content) · Extends #33.
Decisions: `docs/decisions/0010-modes-drill-and-review.md`, `0006-built-in-decks-are-read-only-starters.md`; hub `wiki/decisions.md` (2026-12-22: faces; hint/leak). The faces record `0011` is written with the build (see Decisions accepted).
Review: independently reviewed 2026-12-23 by `claude-sonnet-5.6` (a different model family) — **CHANGES NEEDED**, all findings applied; the recommendations were accepted (one corrected — see Decisions accepted).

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
- **The answer is a canonical writing field.** The spec reads this as a
  **gradable, single-field, typeable** answer: the field's system is a **typed**
  system (not `audio`, `image` or `sentence`) and its role is **not `context`**; the
  deck's declared `defaultPair.target` is always answer-capable whatever its role.
  A `meaning` field **is** answer-capable (the built-ins set one as the target: the
  `english` field of `fr-top500`/`yo-core`), so "produce the meaning" is possible;
  a `sentence` field, a media field and a `context` note are not. The card's "not a
  free-text gloss" is enforced as **content** by #105 ("one definite answer per
  card"), not by field type; a long gloss on a `meaning` field is a residual risk
  (below). The answer is never a picture or a sound.
- **`front === answer` is HARD-BLOCKED** (not merely warned): the control disables
  the option and reverts, so a leaking face cannot be configured. A **cross-field**
  leak (a different front field whose value equals the answer's) is a **preview
  warning**; the leak is evaluated on the **masked** sentence front.
- **One hint model: `None | <field>`.** The hint is never the answer and never
  **contains** it (#82). Which field is the default (context, else meaning, else
  `None`) is #83's; a default that is the answer is skipped. (#82's separate
  "subtitle falls back to the meaning field" criterion is **not** carried here — it
  was dropped when #82 closed.)
- **The reveal shows the whole card** — **every non-empty field of the card**,
  rendered by its system — not only the answer. (Tope, 2026-12-22.)
- **Reverse swaps the front and the answer** (and only that): enabled only when the
  front is answer-capable, with a colliding hint cleared (absorbs #85). It never
  re-routes the drill.
- **Faces can change mid-session, with clean state rules** (active card, Sprint
  count, ledger attribution); a new card is dealt without scoring the old one.
- **A sentence card maps onto the faces**: a masked front and the blank extracted as
  the answer (the author-validated target, #56/#109). Cloze is not a mode (`0010`).
- **A deck's `defaultPair` maps automatically** to front/answer so existing decks
  and data do not break (premortem R12).
- **Ownership:** **this epic** owns the faces; **#101** owns the strictness *choice*
  (this epic rebuilds the options from the chosen answer field, absorbing #81);
  **#104** owns capability honesty and the chooser (which options a deck offers, the
  one-line reasons, the presets and the filtering); **#105** owns the content;
  **#94** owns a media front (an image/audio cue with a text answer) — until #94 is
  built, a media field is **not offered** as a face.

## The model

| Face | What it is | Chosen from | Default |
|---|---|---|---|
| **front** (cue) | the field shown before the answer; **one field** (multi-field fronts are parked) | any field of the deck, rendered by its system (#94 owns an image/audio front) | `defaultPair.prompt` (its **first** field) |
| **answer** | the field the learner **types and is graded on** | a **canonical writing field** only (see below) | `defaultPair.target`, else the first answer-capable field, else direct recall |
| **hint** *(superseded 2026-12-25 — decision `0012`)* | a clue shown with the cue | the **front is a cue set** | there is no hint |

- **The per-card render.** A card is projected from its `values` onto the active
  pair: the front field is the **prompt**, the answer field is the **answer** (with
  the card's `accepts` as alternates), the hint field is the **hint**. Grading uses
  the **answer field's system** (`card._system`), never the deck's declared target.
- **A card with no value for a face is skipped, never shown blank.** Three cases in
  the current code break this and are **fixed by this epic** (see How it happens
  now): a face change keeps the old prompt/answer when the new field is empty; the
  stumble queue bypasses the "has the pair" check; and `cardView` shows the answer as
  the prompt when the default prompt is empty.
- **The reveal** shows **every non-empty field of the card** (the cue, the answer and
  every other field), by its system. Review's reveal follows the same rule.
- **Leak rules.** (1) `front === answer` (the same field id) is **hard-blocked**.
  (2) A **cross-field** leak — the front field's value on a sample card equals the
  answer's value — raises a **preview warning**; the check runs over the **whole
  selected pool**, not one sample. (3) The **hint** is suppressed whenever it would
  reveal the answer: its field is the answer field, its value equals the answer's, or
  it **contains** the answer. Equality and containment are compared with the answer
  system's matching key (its `accepts` included); containment uses word boundaries
  for Latin text, so a one-letter answer like "I" does not suppress nearly every
  hint. For a **sentence** card the leak is evaluated on the **masked** front.
- **Reverse** swaps front and answer only; the input mechanic (auto-advance vs
  IME/Enter) and the **Drill route** must not change (#85). It is **disabled** when
  the front is not answer-capable (an image/audio front cannot become the answer),
  with a reason; a hint that now collides with or contains the new answer is cleared
  to `None`. Reverse is **session-only** (it does not persist; see Decisions accepted).
- **Defaults, per deck.** With no stored preference, front = `defaultPair.prompt`
  (first field), answer = `defaultPair.target`, hint = context→meaning→`None`. A
  stored face preference uses a **new** per-deck key — `prefs.decks[id].faces` —
  never `prefs.decks[id].mode` (the strictness key, #99 §3), and never writes into a
  built-in deck (`0006`). **This epic owns the key and its load/save**; #104 owns the
  presets and the filtering. The stored faces are **re-applied on load and on a deck
  change**, because the engine clears its roles then (`js/engine.js:46-50`).
- **Kids / audio / image.** An `image` front is shown by its system (local blob URL
  or same-origin path, #87/#94); an `audio` front plays on mount (#103) and its
  **id or path is never shown or spoken**; neither can be the answer, and neither is
  offered as a face until #94 renders it. The kids deck's hint (`hint` = the English
  word = the `say` target) is caught by the **value-equality** rule (#82).
- **Sentence / cloze.** On a sentence deck the front is the **sentence** field,
  rendered masked (the blank); the answer is **locked to "the blank"** and is the
  author-validated target (#56/#109) — "Least practised" may pick a different
  validated blank inside the sentence. A word-only card in the same deck, or a
  sentence card with no validated target, renders as direct recall. A deck whose
  declared target is a sentence falls back per the answer default (direct recall),
  never a whole-sentence answer.

## The canonical writing field — the problem, and the stress test

**The problem.** The card says the answer must be a "canonical writing field (not a
free-text gloss or an example sentence)". Three readings, and none alone survives the
built-ins:

- **By role.** The roles are `writing`, `phonetic`, `meaning`, `audio`, `context`
  (`js/normalizer.js:25-31`). But the built-ins set a **`meaning`** field as the
  target (`fr-top500`, `yo-core`) and a **`phonetic`** field as the target (`zh-hsk1`,
  `zh-radicals`), so "role = `writing`" is neither necessary nor sufficient. The
  card's own story — "the field I type — so that I can practise producing any
  face" — needs the **meaning** to be typeable too.
- **By system.** `plain` is shared by a one-word translation ("I"), a long dictionary
  gloss and a `context` note, so the system cannot separate "one definite form" from
  "free text". The only structurally free-text system is `sentence`.
- **By content.** Whether a gloss is short or long is a property of the card, not the
  field, and the app cannot measure it.

**What the app can actually grade.** `answerKey` / `isMatch` (`js/normalizer.js:208-237`)
compare with the field system's key: `sentence`, `audio` and `image` are
`tolerant: null` (exact only, and not a single typed answer), while the nine **typed**
systems (`plain`, `latin-diacritic`, `arabic-vocalised`, `hebrew-vocalised`, `pinyin`,
`han`, `kana`, `zhuyin`, `ipa`) fold to one key. So the testable property is **"the
field has a typed system"**, plus excluding the fields that are structurally
*annotations* (a `context` hint) rather than the card's content.

**The rule (refined and accepted).** A field is **answer-capable** when:

1. its system is a **typed** system (not `audio`, `image` or `sentence`);
2. its role is **not `context`** (a hint/subtitle is not an answer); and
3. it is a **single field** (the answer is never multi-field).

The deck's declared `defaultPair.target` is always answer-capable, whatever its role
(the author's explicit signal). A `meaning` field is answer-capable; the card's "not
a free-text gloss" is enforced by #105's content rule, not by field type.

This **supersedes the independent review's narrower rule** (writing + phonetic + the
declared target), which the stress test below shows **breaks** the Chinese and
`fr-verbs` decks: it would not offer `english` as an answer on `zh-hsk1`, so
"produce the meaning" would be impossible.

### Stress test

| Language / deck | Field that stresses it | Review's rule | Refined rule | Scenario that must work |
|---|---|---|---|---|
| Chinese `zh-hsk1` | `english`·meaning·`plain` (target is `pinyin`) | **excluded — breaks** | **offered** | 我 → type *I*, and *I* → type 我 |
| Chinese `zh-hsk1` | `pinyin`·phonetic·`pinyin` | offered | offered | 我 → type *wo3* (the default); tone strictness |
| Chinese `zh-hsk1` | `hanzi`·writing·`han` (`input: native`) | offered | offered | *I* → type 我 through the IME (strict production, #85/#101) |
| Yoruba `yo-core` | `english`·meaning·`plain` (the target) | offered (target) | offered | ilé → type *house* |
| Yoruba `yo-core` | `note`·context·`plain` | excluded | **excluded** | must never be an answer — it is a hint |
| Yoruba `yo-core` | `yoruba`·writing·`latin-diacritic` | offered | offered | *house* → type *ilé* (tones optional/required) |
| French `fr-top500` | `english`·meaning·`plain` (the target) | offered (target) | offered | je → type *I* |
| French `fr-verbs` | `meaning`·meaning·`plain` (target is `form`) | **excluded — breaks** | **offered** | *aller* → type the form *je vais*; and the reverse |
| French `fr-verbs` | `cue`, `form`·writing | offered | offered | any direction among the three fields |
| Japanese (illustrative) | `kanji`·writing·`han`; `kana`·writing·`kana`; `romaji`·phonetic·`plain`; `english`·meaning·`plain` | romaji/kanji/kana offered; english excluded unless target | all offered | 水 → *mizu*; 水 → *みず* (IME); *water* → 水 |
| Japanese (illustrative) | two readings (on/kun) | n/a | n/a | one definite answer via the card's `accepts`, or one card per reading (#105) |
| Bilingual cloze | `sentence`·writing·`sentence` | excluded | **excluded** (system `sentence`) | the sentence is the masked front; the blank is the answer (A3) |
| Bilingual cloze | `blank`·writing·`plain` | offered | offered | fill the blank |
| Bilingual cloze | `hint`·context·`plain` | excluded | **excluded** | never an answer |

**Concrete checks these force on the design.** (1) The `han`/`kana`/`arabic-vocalised`
etc. systems are `input: native`, so a meaning→script answer takes the IME/strict
route (`#drillRoute`, `js/app.js:958-971`) while *produce the meaning* takes plain
auto-advance — the same deck shows both, and the route follows the **answer** field.
(2) Tone/diacritic answers (`ilé`, `wo3`) grade through the field's system, which is
why strictness (#101) is rebuilt from the answer field. (3) A one-letter answer like
the French *I* needs the **word-bounded** containment check, so a hint *it* is not
suppressed while *I am* is.

**Residual risk (accepted).** A `meaning` field holding a long gloss is still offered
as an answer; the app cannot tell it from a one-word translation. The guards are
#105's content rule and the preview (the author and learner see the long answer). If
it proves a problem, a later card can add an explicit `answerable` marker to a field.

## Multi-field fronts (parked)

The card **parks** them: the front is one field for #100. This records the scenarios
and the seam a later card would use, so #100 does not paint itself into a corner.

**The data model already allows it.** `defaultPair.prompt` is an **array**
(`js/state.js:418-421`), and both `cardView` (`:342-344`) and the engine
(`js/engine.js:67-69`, `:91`) **join** the prompt fields into one string. So a
multi-field front is a data path that exists but is not exposed as a face, and it is
rendered as **text only** — an `image`/`audio` field in the prompt would be joined as
its id. #100 keeps that path intact (a single-field front is its first element) rather
than breaking it.

**Scenarios (what a multi-field front is for):**

- **Character + reading (Chinese / Japanese):** show 漢字 + pinyin/furigana together
  and ask for the meaning, or the reverse. It must not leak when the answer is the
  reading.
- **Word + audio (any language):** see the word and hear it, then type the
  translation; or hear it and type it (dictation) with the spelling shown.
- **Picture + word (kids):** an image plus the word for an early reader, answer = the
  meaning or the sound.
- **Sentence + audio (cloze):** hear the sentence and read it, then fill the blank.
- **Word + context sentence:** a word plus a short example for a sense-in-context
  drill.

**How they would be used (the seam):**

- The front becomes an ordered **list** of field ids, each rendered **by its system**
  (text by text, `image` above, `audio` on mount, #94/#103) — not joined as text.
- The **leak rules apply to the whole cue set**: if any cue field equals or contains
  the answer, the combination is **blocked** (the answer part) or **warns**
  (cross-field).
- **Reverse** with a multi-field front is ambiguous (which part becomes the answer?),
  so the design **disables Reverse** unless the front is a single field.
- The **hint** and the **answer** stay single-field; a **sentence + audio** front is
  still masked (A3), and its audio plays on mount (#103).

**Out of scope for #100.** A later card (not this epic) exposes the list in the face
control; #100 only guarantees the data path survives and that the answer and hint stay
single-field. Until then, a custom deck with several prompt fields uses the first for
the face control and keeps the rest only in the joined default prompt.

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
  - `js/app.js:987-991` — `#onRolesChanged()` re-syncs the Drill route
    (`#syncDrillRoute`, `:980-985`) and the mode cards. **The in-drill Reverse and
    the `Tab` key call it too** (`js/app.js:1700-1705`, `:1717-1722`), so they can
    re-route the drill — the #85 bug is still live. `renderPractice` also re-syncs
    (`:1793`).
  - `js/app.js:1391-1394` — the hint is rendered from `card.subtitle`; there is no
    chosen hint field.
- **The card's fields are resolved in `cardView` (`js/state.js:332-381`):** the
  prompt is the joined `defaultPair.prompt` (`:342-344`), the answer is the target
  field's value (`:345`), `answers = [answer, ...accepts]` (`:369`), and the hint is
  `subtitle = (context || meaning)` (`:371`). `prompt = prompt || answer` (`:367`) —
  the answer is shown as the cue when the prompt is empty.
- **The field list** the control offers is `roleOptionsFor(deck)`
  (`js/state.js:383-392`) — the deck's own `fields`, or the legacy
  `script`/`phonetic`/`gloss` trio for a deck that declares none.
- **The system registry** (`js/normalizer.js:47-61`) holds `image` (`:60`), `audio`
  (`:58`) and `sentence` (`:57`); the **Roles** are
  `writing`/`phonetic`/`meaning`/`audio`/`context` (`js/normalizer.js:25-31`).
  `modesForSystem` (`:83-99`) and `effectiveMode` (`:240-243`) are the **strictness**
  rules, built from `defaultPair.target` (`js/app.js:1785-1789`, `:1796-1806`).
- **Grading follows the typed field**: `js/engine.js:101-102` sets
  `card._system = targetField?.system`, and `#matches` (`:371-377`) uses it.
- **`setRoles` / `flipRoles` (`js/engine.js:109-129`) re-project the current card
  through `#applyRoles` only** — not `#prepareCard` (`:147-167`) — so a sentence
  card's `card.cloze` blank is **lost** on a face change; and `isCloze` is read from
  `defaultPair`/the prompt markup (`js/state.js:351`, `:379`), not the chosen front.
  `#applyRoles` (`js/engine.js:89-99`) **keeps the old prompt/answer when the new
  field is empty** (it only overwrites when a value exists). The prompt join is at
  `js/state.js:344` and `js/engine.js:91`, not in `#activePair`.
- **The stumble queue bypasses the "has the pair" check**: `js/engine.js:183-191`
  returns `#prepareCard(stumbledCard)` without `#cardHasPair` (`:132-142`).
- **The reveal shows one field.** `index.html:117-120` — `#cardReveal` /
  `#cardAnswer` render the answer alone; the cue (`#cardPrompt`) and hint
  (`#cardHint`) stay visible beside it. What the card asks for is the **other
  fields**, which are not shown at all today. `engine "miss"` opens the reveal
  (`js/app.js:1453`); a new card hides it (`js/app.js:1312`).
- **The hint is one fallback.** `js/app.js:1391-1394` sets
  `el.hint.textContent = card.subtitle` and hides it on the hints preference
  (`prefs.defaultShowHints`, `:1392`); toggles at `js/app.js:1681-1688`,
  `:1691-1696` (`#btnHintToggle`, `index.html:34`) and the `H` key (`:1724-1732`).
  The toggles **unhide unconditionally** (`:1694`, `:1730`) — a suppressed or `None`
  hint must clear its text, not only its visibility.
- **The in-drill reverse** exists separately: `#btnRoleFlip` (`index.html:37`),
  handler `js/app.js:1698-1708`, and the `Tab` shortcut `js/app.js:1715-1723`, both
  calling `engine.flipRoles()` and then `#onRolesChanged()`. The `Tab` handler checks
  only `el.stage.hidden` (`:1712`), so on the stage it **flips faces even while a
  dialog is open**.
- **There is no live preview anywhere.** The card region is `index.html:111-126`;
  `setCardImage` (`js/app.js:2253-2275`) writes only to the live `#cardImage` and
  guards on `this.engine?.card?.id`, so it cannot render into a preview element; the
  hint comes from `cardView.subtitle`, not a chosen field. The practice sheet
  (`index.html:265-359`) has no sample card.
- **The Speak button plays the speech field** (`js/app.js:363-366`,
  `js/state.js:356-364`), which is the deck's `speechField` (else the writing
  field) — so with Front = English and Answer = French it speaks the answer before
  the attempt.
- **The six built-ins** (`data/manifest.json`) and their `defaultPair`:

  | Deck | Fields (id · role · system) | `defaultPair` prompt → target |
  |---|---|---|
  | `zh-hsk1` | `hanzi`·writing·`han`; `pinyin`·phonetic·`pinyin`; `english`·meaning·`plain` | `hanzi` → `pinyin` |
  | `zh-radicals` | `hanzi`·writing·`han`; `pinyin`·phonetic·`pinyin`; `english`·meaning·`plain` | `hanzi` → `pinyin` |
  | `fr-top500` | `french`·writing·`latin-diacritic`; `english`·meaning·`plain` | `french` → `english` |
  | `fr-verbs` | `cue`·writing·`latin-diacritic`; `form`·writing·`latin-diacritic`; `meaning`·meaning·`plain` | `cue` → `form` |
  | `yo-core` | `yoruba`·writing·`latin-diacritic`; `english`·meaning·`plain`; `note`·context·`plain` | `yoruba` → `english` |
  | `bilingual-cloze` | `sentence`·writing·`sentence`; `blank`·writing·`plain`; `hint`·context·`plain` | `sentence` → `blank` |

  The answer is a `phonetic` field on `zh-hsk1`/`zh-radicals` and a `meaning` field
  on `fr-top500`/`yo-core` — the latter only because it is the declared target.

## Design

### 1. Faces and the answer field — the deck's own fields

- Replace the front/back **Card sides** matrix (`index.html:316-343`) with the three
  faces: **Front**, **Answer**, **Hint**.
- **Front** lists every field (a media field only once #94 renders it). **Answer**
  lists only **canonical writing fields**: a field with a **typed** system whose role
  is **not `context`**, plus the deck's declared `defaultPair.target`; an `audio`/
  `image`/`sentence`/`context` field is omitted with a one-line reason. **Hint** is one
  list: `None` + every non-media field (and not an unmasked sentence field),
  defaulting context→meaning→`None` (#83), skipping a default that is the answer.
- Selecting a face re-projects the active card through a shared path that also runs
  the sentence-blank preparation (`#prepareCard`, `js/engine.js:147-167`), not
  `#applyRoles` alone, so a sentence blank survives a face change.
- **Front === Answer** is blocked: the option is disabled and the control reverts
  with a one-line reason.
- The chosen faces persist under the **new** key `prefs.decks[id].faces = { front,
  answer, hint }` (this epic owns load/save; a load tolerates a missing/unknown field
  id and falls back to the `defaultPair` mapping); #104 owns the presets and the
  filtering, and never mutates a built-in deck (`0006`). Stored faces are re-applied
  on load and on a deck change (`js/engine.js:46-50`).
- **A `defaultPair` that maps to an invalid answer** (a custom deck whose target is a
  `sentence`/media/context field) falls back to the first answer-capable field, else
  direct recall.
- **Review.** The face model applies to Review as it does to Drill (the front and
  the whole-card reveal); the **answer field** is what the reveal speaks, and
  `front === answer` is still blocked. Reverse applies in both (`#btnRoleFlip` is
  shown on both), and each is **#102's** to render.

### 2. The live preview — the `#28` practice surface

- Add a **preview** to the practice sheet (`index.html:265-359`): a sample card
  rendered with the chosen front/answer/hint, updating as the faces change.
- Reuse the drill's rendering through a **shared pure render function that takes a
  target element** (the live card and the preview call the same code), so preview and
  drill cannot drift. `setCardImage` (`js/app.js:2253-2275`) is refactored to that
  shape.
- The preview is **read-only**: it writes no progress, exposure or ledger entry and
  deals no card. It uses a real card — the first eligible card of the selected pool —
  and it shows the **cue** (not the answer).
- A preview **warning** (cross-field leak, or the hint suppressed) is shown with
  `role="status"`, never as raw colour alone, and read by a screen reader. The leak
  check runs over the **whole selected pool** and reports a count of leaking cards;
  `front === answer` is blocked before the preview (not warned). An **empty pool**
  shows a one-line message, not a blank.
- 44px targets, keyboard operable, 320px no overflow, 12px floor. The
  time-to-first-card is measured once on a real device (R1).

### 3. The leak evaluation

- **Hard block** `front === answer` (same field id) — the control refuses it.
- **Warn** on a **cross-field** leak over the pool — a front field's value equals the
  answer's value on any candidate card (R2).
- **Suppress the hint** (#82) when the hint's field is the answer, its value equals
  the answer's, or it **contains** the answer. Equality/containment use the answer
  system's matching key with the card's `accepts`; containment is word-bounded for
  Latin text. The sentence's `{{c1::x::hint}}` aria-label (`js/cloze.js:505`) is not
  a second hint when hint = `None`.
- For a **sentence** card, evaluate the leak on the **masked** front.
- These rules are pure functions over (`fields`, card(s), chosen faces): one place,
  tested as a matrix (below).

### 4. Capability help and the one-line reasons — boundary with #104

- **#100** guarantees the **Answer** face only offers canonical writing fields, that
  `front === answer` cannot be configured, and that a media/sentence face is not
  offered until it can be rendered.
- **#104** owns the **chooser's honesty**: which faces a deck offers end-to-end, the
  one-line reason for what is missing (#24's `routesForDeck` reasons are the model),
  the **one-tap presets** ("Read → Produce", "Hear → Write"), the runtime/offline
  audio check, and the "cannot test speaking" boundary. #100 provides the face values
  and the leak rule #104 renders.

### 5. Mid-session changes, Reverse, and the unguarded risks

- **A face change mid-session deals a new card and does not score the old one.** Free
  answers: after a Reverse (or after a miss) the answer was just shown, so
  re-projecting the same card would bank a correct answer for text the learner just
  read (per-card mastery is direction-blind). The engine also stays in `correcting`
  while the app hides the reveal (`js/app.js:1312`), stranding the learner. Both are
  fixed by one rule: on a front/answer change, **re-deal a new card without recording
  a result**.
- **Sprint count restarts** when the **front or answer** changes (not the hint);
  Reverse counts as a change. No `sprint-complete` fires early.
- **Ledger attribution.** The token recorded equals the **new answer value**
  (`js/state.js:917`, keyed by token); the progress key is unchanged (keyed by card,
  `js/state.js:839-920`). The stumble queue, the Review history and `seenToday` stay
  consistent across the change.
- **Reverse** swaps front and answer only, is disabled on a non-answer-capable front
  (with a reason), clears a colliding/containing hint, and is **session-only**. It
  must **not** call the route re-sync (`#onRolesChanged`/`#syncDrillRoute`,
  `js/app.js:987-991`) — the surface's pair, not the in-drill swap, picks the Drill
  route (#85).
- **Audio leak.** The Speak button (`js/app.js:363-366`) plays the speech field; when
  the spoken value is the answer, it is **suppressed before the reveal**.
- **Keyboard trap.** The `Tab` shortcut (`js/app.js:1711-1716`) must be **off while a
  dialog is open or a form control has focus**, so it cannot flip faces instead of
  moving focus (R15).

### 6. Boundaries

- **#101 (Drill):** owns the strictness **choice** and the retrieval/miss/reveal
  mechanics. **#100** owns the answer field, rebuilds the Answer-checking options
  from that field's system and clamps the stored mode to it (absorbs #81), and owns
  what the reveal **contains** (the whole card); #101 owns when it reveals.
- **#104:** owns the chooser, the reasons, the presets and the filtering (above).
- **#105 (content):** owns the decks and sentences that exercise the faces; the
  rules #100 enforces (one definite answer, no leaking hint) are the content's too.
- **#94 (media front):** owns rendering an `image`/`audio` front and the "never
  spoken / never shown as text" rule; #100 lists a media field as a face only once
  #94 renders it. **Story A1 depends on #94** for the media-front AC.

## Stories → cards (proposed — not board cards; Tope assigns the IDs)

Revised after the independent review: the old story A is split into **A1/A2/A3**,
**B** ships with or before A1, **E** precedes **D**, and **C** depends on **B** for
the shared leak function. The old suggested IDs are dropped (they collided with the
answer-model epics #119–#121); Tope assigns.

| Story | Slug | One-line scope | Covers |
|---|---|---|---|
| **A1. Faces: front / answer / hint from the deck's fields** | `faces-model` | the three faces, the per-deck key, the `defaultPair` mapping, the hard block, and the strictness options from the answer field | front choice; answer choice; canonical writing field; untypeable answer excluded; `front === answer` block; fields-from-deck; `defaultPair` mapping; #81 |
| **A2. The reveal shows the whole card** | `face-reveal` | the reveal renders every non-empty field, by its system | reveal whole card |
| **A3. A sentence card maps onto the faces** | `sentence-faces` | masked front, the blank as the answer, direct-recall fallback | sentence mapping |
| **B. The front is a cue set (no hint)** | `cue-set` | the front is one or more fields; the back shows every field; retire the hint toggles and the `context || meaning` fallback | front = a set of fields; no hint; cue-set leak rule |
| **A4. A cloze front shows the sentence and its translation** | `cloze-front` | the masked sentence + its full native translation on the front; both kept on the back | cloze translation; sentence cue set |
| **C. Live preview on the practice surface** | `live-preview` | a read-only sample card (shared render) with the pool-wide leak warning | preview warning; live preview |
| **D. Reverse swaps front and answer only** | `faces-reverse` | the session-only swap: only a swap, disabled on an untypeable front, colliding hint cleared | Reverse |
| **E. Mid-session face change resets cleanly** | `faces-mid-session` | a face change mid-run: new card unscored, Sprint count, ledger attribution | change faces mid-session; clean reset |

**A1. `faces-model`** (suggested **#119**)
- [ ] Given a deck, when the face control opens, then Front lists the deck's fields and Answer lists only canonical writing fields — a field with a **typed** system whose role is **not `context`**, plus the declared `defaultPair.target`; an `audio`/`image`/`sentence`/`context` field is not an Answer (so `zh-hsk1` offers `hanzi`/`pinyin`/`english`, and `yo-core` does not offer `note`).
- [ ] Given no stored face preference, then front = `defaultPair.prompt` (first field) and answer = `defaultPair.target`, verified for all six built-ins; a target that is not answer-capable falls back per the model.
- [ ] Given `front === answer`, then the option is **disabled** and the control reverts with a one-line reason (not merely warned).
- [ ] Given a chosen front and answer, when a card deals, then the cue is the front field and a typed match grades with the **answer field's** system — for each built-in and one custom/legacy deck.
- [ ] Given the chosen answer field's system differs from the deck's declared target, then the Answer-checking options are rebuilt from it and the stored mode is clamped to it (#81); the choice behaviour stays #101's.
- [ ] Given the full `front × answer × hint` matrix, then every combination is classified valid / blocked-with-reason / warns, with the expected value per built-in.
- [ ] Given a stored face preference, then it is re-applied on load and on a deck change (replacing the cleared roles), tolerates a removed field id, and never writes into a built-in deck (`0006`).
- [ ] No new dependencies; release version bumped.

**A2. `face-reveal`** (suggested **#120**)
- [ ] Given a miss or Reveal, then the reveal shows **every non-empty field** of the card, by its system, not only the answer.
- [ ] Given hint = `None`, then the reveal still shows the non-answer fields (e.g. HSK `english`).
- [ ] Given a media field, then the reveal renders it by its system and its id/path is never shown as text.
- [ ] Given Review, then its reveal follows the same whole-card rule.
- [ ] No new dependencies; release version bumped.

**A3. `sentence-faces`** (suggested **#121**)
- [ ] Given a deck whose front is a sentence field, then the Answer is **locked to "the blank"** and the front is masked.
- [ ] Given the blank, then the answer is the author-validated target (#56/#109); "Least practised" may pick a different validated blank inside the sentence.
- [ ] Given a card with no validated target, or a word card in a sentence deck, then direct recall applies, not a broken blank.
- [ ] Given the sentence front, then the leak is evaluated on the **masked** front (R2).
- [ ] Given a deck whose declared target is a sentence, then it falls back per A1 (direct recall), never a whole-sentence answer.
- [ ] No new dependencies; release version bumped.

**B. `cue-set`** (no hint — decision `0012`)
- [ ] Given a deck, then the **front is a set of fields** — one or more of the deck's fields shown before the attempt; there is **no separate Hint control**.
- [ ] Given the reveal, then it shows **every non-empty field** of the card (the cue set included).
- [ ] Given a cue field that equals the answer (the same field id, or a value equal by the answer system's key, `accepts` included), then it is **blocked**.
- [ ] Given a cross-field cue leak, then the preview **warns** (evaluated on the masked sentence front for cloze).
- [ ] The hint toggles (`prefs.defaultShowHints`, `#sessionShowHints`, `#btnHintToggle`) and the `context || meaning` fallback are removed; the `context` role stays a field role.
- [ ] No new dependencies; release version bumped.

**A4. `cloze-front`** (decision `0013`)
- [ ] Given a cloze/sentence card, then the front shows the **masked sentence** plus its **full native-language translation**.
- [ ] Given the reveal, then it shows the **full sentence without the cloze** and **keeps the translation**.
- [ ] The translation is a paired field (role `meaning`/`context`), is not the graded answer, and is not suppressed by any leak rule (it is the cloze's context).
- [ ] Given a word card, or a sentence card with no validated blank, then it renders as direct recall (no cloze cue).
- [ ] No new dependencies; release version bumped.

**C. `live-preview`** (suggested **#123**)
- [ ] Given the face control, when front/answer/hint change, then a sample card preview updates live, reuses the shared render function, and no real card is dealt or recorded.
- [ ] Given the whole selected pool, then the leak check reports a count of cards whose front leaks the answer; a single cross-field leak raises a warning (`role="status"`).
- [ ] Given `front === answer`, then the preview is blocked and names the reason (mirrors A1); given an empty pool, a one-line message shows.
- [ ] Given an image or audio front, then the preview renders it by its system (once #94 exists) and never shows its id as text.
- [ ] Given a phone 320px wide, then the preview and controls fit without overflow and every target is ≥44px; the time-to-first-card is measured on a real device (R1).
- [ ] Given a keyboard or a screen reader, then the selectors and the preview are operable and the warning is announced; a **manual screen-reader pass** over the selectors is recorded (R15).
- [ ] No new dependencies; release version bumped.

**D. `faces-reverse`** (suggested **#124**)
- [ ] Given a running drill or Review, when the learner taps Reverse (or Tab), then the prompt and answer swap and the typing mechanic (auto-advance vs IME/Enter) is unchanged.
- [ ] Given the swap, then the **Drill route is not re-computed** (`#onRolesChanged`/`#syncDrillRoute` is not called with the reversed pair) — `#85`.
- [ ] Given a front that is not answer-capable (an image/audio field), then Reverse is disabled with a reason.
- [ ] Given the swap makes the hint equal to or containing the new answer, then the hint is cleared to `None`.
- [ ] Given the swap, then it is session-only (not persisted) and the surface's pair still picks the route; the session edges (a deck change, leaving the stage) reset it.
- [ ] A test fails before the change and passes after.
- [ ] No new dependencies; release version bumped.

**E. `faces-mid-session`** (suggested **#125**)
- [ ] Given a running session, when front or answer changes, then a **new card is dealt and the old one is not scored** (no free correct answer after a Reverse or a miss), and the reveal is not left hidden in the `correcting` phase.
- [ ] Given a face change mid-sprint, then the Sprint dealt-count restarts (only on a front/answer change, not the hint) so the run is one configuration, and no `sprint-complete` fires early.
- [ ] Given a face change, then the token recorded equals the **new answer value** and the progress key is unchanged.
- [ ] Given a face change, then the stumble queue, the Review history and `seenToday` stay consistent.
- [ ] Given a card the new pair cannot render (an empty field), then it is skipped, never shown blank — the three current cases are covered.
- [ ] Given a reload after a face change, then no half-configured pair is stored and the session is sound (no dangling `correcting` phase, no orphaned reveal).
- [ ] No new dependencies; release version bumped.

Dependencies: **B** with/before **A1**; **E** before **D**; **C** depends on **B**
(shared leak function); **A2**/**A3** after **A1**; **A1**'s media-front AC depends on
**#94**; all relate to **#101**/**#104**.

## Tests            (one per criterion)

- **A1.** Unit: the Answer option set per deck (typed system, role ≠ `context`,
  plus the declared target; media, `sentence` and `context` excluded); the
  `defaultPair` mapping for all six built-ins plus one custom/legacy deck and the
  cross-language stress-test decks (Chinese, Yoruba, French, a Japanese example);
  `front === answer` is disabled/reverted; grading uses the answer field's system; the
  strictness options rebuild and clamp from the answer field. The full matrix (below)
  as a table test.
- **A2.** Unit: the reveal field set is every non-empty field; media renders by
  system. Browser: the reveal shows the extra fields on a miss and in Review.
- **A3.** Unit: a sentence front masks and locks the answer to the blank; a word card
  and a no-target sentence card fall back to recall; the leak is checked on the
  masked front.
- **B.** Unit: the hint option set and default; suppression on field-equality,
  value-equality and containment (`accepts` included, word-bounded); `None` clears
  the text; the `{{c1::x::hint}}` aria-label is not a second hint. Browser: choosing a
  hint field and `None`.
- **C.** Unit: the preview writes nothing; the whole-pool leak count. Browser: the
  preview updates on each change; the warning shows; the empty pool; a media front; a
  320px no-overflow and 44px check.
- **D.** Unit: a swap re-projects without changing the Drill route. Browser: the input
  mechanic is unchanged; Reverse is disabled on a media front; a colliding hint
  clears; Reverse is not persisted.
- **E.** Unit: a face change re-deals unscored; the Sprint count restarts; the token
  equals the new answer; the stumble queue/history/`seenToday` stay consistent; an
  unrenderable card is skipped. Browser: a face change mid-run leaves no stale prompt
  and no hidden reveal in `correcting`.

## Test matrices (from #99 §"Test matrices"; the full matrix belongs to THIS epic)

1. **The full `front × answer × hint` matrix** — owned here (the row #99 assigned to
   #100). For each of the six built-ins, every (front, answer, hint) combination is
   classed **valid / blocked-with-reason / warns**, with the expected prompt, answer
   and hint-suppressed result, plus the `defaultPair` mapping and one custom/legacy
   deck. Run by **A1** and **B**.
2. **State & audio** — #99's row is `mode × shape × speech on/off`. Extended here
   with the faces: `mode × front-type (text/image/audio) × answer × speech on/off ×
   outcome`, especially `(Review, front = audio, speech = on)`, `(Drill, front =
   audio, speech = off)`, `(Drill, text front: match / lenient / miss)` and the
   sentence `{{c1::}}` case. The audio rows are **#103's**.
3. **Kid lock × mode × pacing** — #99's row, owned by **#106**; unchanged.
4. **Ledger & progress guard** — #112's guard (no stored mode; mastery, exposure, the
   ledger, `seenToday`, `hasProgress` intact), extended here with the **mid-session
   face switch**: the stumble queue, the Review history, `seenToday`, a change during
   a miss, and a change on a sentence card; the token equals the new answer and the
   strictness key (`prefs.decks[id].mode`) is untouched.

## Constraints            (only those not in AGENTS.md)

- No new dependencies. Reuse existing classes, tokens and the `cardView` /
  `setRoles` / `roleOptionsFor` machinery; no raw colours; 12px floor.
- The preview is **read-only** — it must not deal a card or write progress,
  exposure or a ledger entry.
- No built-in deck is mutated by a face preference (decision `0006`); the face key
  is `prefs.decks[id].faces`, never the strictness key `prefs.decks[id].mode`.
- Keyboard and screen-reader operable (premortem R15); the leak warning is text, not
  colour alone; the `Tab` shortcut must not trap focus while a dialog is open.

## Decisions accepted (Tope, 2026-12-23)

The independent review's recommendations were accepted, with one corrected by the
stress test above.

| Question | Accepted | Note |
|---|---|---|
| **Canonical writing field** | a field with a **typed** system, role **not `context`**, single field; the declared `defaultPair.target` always; `meaning` **is** answer-capable; `sentence`/`audio`/`image`/`context` are not. | **Corrected by the stress test** — supersedes the review's narrower "writing + phonetic + target" rule, which breaks `zh-hsk1` and `fr-verbs`. See the section above. |
| **Mid-session Sprint count** | **Restart**, only when the **front or answer** changes (not the hint); Reverse counts. | — |
| **The preview's sample** | a **real first eligible card**; the leak check runs over the **whole pool** and shows a count; an empty pool shows a message; the preview shows the **cue**. | — |
| **Reverse's persistence** | **Session-only**; resets on a deck change or leaving the stage. | Today the swap writes into the selects (`js/app.js:1701`); the reset is defined. |
| **Multi-field fronts** | **Collapse to the first field** for now; the extra cue parts are parked with the later card. | See the multi-field section; no built-in has more than one prompt field. |
| **Is a `sentence` field ever the answer?** | **Never**; fall back to direct recall. | Fits #109/#56 and "one definite answer per card" (#105). |
| **The hint on/off preference** | Keep `prefs.defaultShowHints` and the per-session `#sessionShowHints` (#84); a suppressed/`None` hint **clears its text**. | — |
| **A faces decision record** | **Write** `docs/decisions/0011-card-faces.md` with the build. | `0010` says the faces record is "written with" #100. |

**Still open (not a recommendation):** whether **mastery should be direction-aware** —
mastery is per card today, so recognition counts as production; confirm it is intended,
or scope a per-direction key later.

## Cue set and cloze (Tope, 2026-12-25)

Two decisions supersede the hint model in this spec (records written with the build):

- **There is no hint** (`0012`): the **front is a cue set** — one or more of the deck's
  fields shown before the attempt — and the **back shows every field**. The `context`
  role stays a field role; the hint toggles (`prefs.defaultShowHints`, `#sessionShowHints`,
  `#btnHintToggle`) and the `context || meaning` fallback are retired; **multi-field fronts
  come into scope**. The leak rule applies to the cue set: a cue field equal to the answer
  is blocked; a cross-field leak warns (on the masked sentence front for cloze).
- **A cloze front shows the sentence and its translation** (`0013`): the masked target
  sentence **plus its full native-language translation** before the attempt; the back shows
  the full sentence and **keeps the translation**. The translation is a paired field, not the
  graded answer, and is exempt from the leak suppression.

**Superseded by these for the build:** every "hint" part of this spec — the `hint-model`
story, the hint row of the face model, the `None | <field>` decisions, and the hint /
containment lines in §3 "The leak evaluation". They are kept above for history and will be
reconciled when #100 is picked up. #82/#83 were already absorbed; **#84** (the hint toggle)
is now obsolete.

## Decisions needed from Tope

- The go to **build** (the story split A1–E; the IDs are assigned by Tope).
- Whether **mastery should be direction-aware** (currently per card).

## Independent review (2026-12-23)

One independent review, `claude-sonnet-5.6` (a different family from the author),
returned **CHANGES NEEDED**. Applied: the reveal redefined as *every non-empty field*
(A2); the hint **containment** rule added; #82's dropped subtitle-fallback criterion
removed; the live #85 re-route, the `setRoles`/cloze loss, the three "not skipped"
cases and the `setCardImage` preview limitation recorded; #81 given an owner and an
AC; persistence split (#100 the key, #104 the presets); media faces gated on #94; the
sentence mapping locked to the blank; the story split revised (A1/A2/A3, ordering,
dependencies); the unverifiable ACs reworded; the matrices realigned with #99; and the
four unguarded risks (free answers, stuck-after-miss, audio dictation, the `Tab` trap)
designed out. The review's new questions were folded in: the current card on a face
change → story E (deal unscored); the audio-before-the-answer leak → design §5
(suppress the Speak value); direction-aware mastery → still open for Tope.

The review's **one recommendation that did not survive** was its "canonical writing
field" scope (writing + phonetic + the declared target): the cross-language stress
test above shows it would make "produce the meaning" impossible on `zh-hsk1` and
`fr-verbs`. The accepted rule is the refined one in the section above. All other
recommendations were accepted (see "Decisions accepted").

## Build

(empty — draft; no app code is written from this spec until Tope approves it)
