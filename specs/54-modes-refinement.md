# #54: Refine the modes so each one is clear and distinct

Status: **draft options, awaiting Tope's choice** (2026-12-21). Not built. The
card is Backlog; this doc is the design choice, not the build.

The card: refine the modes so each is clear and distinct; runs are infinite by
default; a mode may be gated; there is a zen/infinite mode; the 15-clear
"Sprint Cleared!" celebration no longer marks a finite set (#36).

## Where we are (main `c192049`, v28)

The `#28` practice surface offers the routes a deck can run (#24), each a card
with a name, one line and a scored/exposure tag (`js/routes.js`):

| Route | Name | One line | Tag | Available when |
|---|---|---|---|---|
| `reflex` | Speed Sprint | "Type the answer; the card advances the moment it matches." | scored | always |
| `contextual-cloze` | Sentence Cloze | "One blank in a sentence; type the missing word." | scored | the deck has a `sentence` field |
| `variable-cloze` | Grammar Gym | "The blank moves around the sentence each pass." | scored | sentence decks |
| `sensory-flash` | Audio Flashcards | "Hands-free: the word is spoken and the loop runs itself." | exposure | the deck has audio |
| `strict-production` | Native Typing | "Type the deck's own script with your IME." | scored | the deck needs native input |

Every route deals the chosen units and **loops the pool with no end**; a wrong
answer splices the card back 3 ahead (a stumble). The engine reports
`queue-complete` only if the queue has no loop, which the app does not use — the
run is effectively endless today.

Two things muddy "clear and distinct":

1. **The 15-clear sheet.** Every 15th correct opens `#milestoneModal` — "Sprint
   Cleared! 🎉", Cards Cleared / Pace / Max Streak, "Start Next Set" — which
   frames the endless run as a finite *set* that has been cleared. #36 asked
   whether to keep, gate or remove it; Tope answered **runs are infinite**.
2. **Speed Sprint is a mechanic, not a shape.** "Sprint" implies a short burst
   with an end, but the mode runs endlessly like the others, and no mode is
   named for the calm, endless practice Tope wants.

## The design questions

- **Q1 — Where does the run shape live?** Is *gated (a finite set)* vs *endless*
  a choice on top of any mechanic, or a property baked into each mode's name?
- **Q2 — Does "Speed Sprint" survive?** If "Sprint" becomes the gated shape, the
  mode name collides with it (the hero CTA reads "Start Speed Sprint").
- **Q3 — What is a gated run?** Its size (cards? time? one pass?) and what ends
  it (the summary sheet).
- **Q4 — What marks progress in an endless run?** Nothing, a quiet toast, or a
  non-blocking milestone.
- **Q5 — Where does "Zen" sit?** Its own mode card, or the endless shape every
  mode can take?

## Option A — Two axes: Mode (mechanic) × Run (Zen / Sprint)  *(recommended)*

- **Mode = what you do** (the cards; names sharpened):
  - **Recall** — "Type the answer from memory; it advances the moment it matches." *(was Speed Sprint)*
  - **Sentence Cloze** — "Fill one blank in a sentence."
  - **Grammar Gym** — "The blank moves around the sentence each pass."
  - **Native Typing** — "Type the deck's own script with your IME."
  - **Audio Flashcards** — "Hands-free and spoken; not scored."
- **Run = how long**, one control on the surface:
  - **Zen** *(endless, default)* — the pool loops; nothing interrupts. A quiet,
    dismissible toast (no dialog) may mark every 50 correct.
  - **Sprint** *(15 cards)* — a gated set that ends with the existing summary
    sheet, now the *Sprint* summary. Audio Flashcards is Zen only.
- **Scoring:** unchanged; Audio stays exposure; a sprint and a zen run score the
  same way.
- **#36:** resolved — the sheet is the Sprint summary; Zen never interrupts.
- **Cost:** one new control; the engine must stop a gated sprint and the sheet
  becomes sprint-only; the hero CTA reads `Start Recall · Zen` (or similar).
- **Why:** it encodes "runs are infinite by default; a sprint is gated" once,
  keeps all five mechanics usable in both shapes, and the summary sheet gets an
  honest home. The one wrinkle is the rename **Speed Sprint → Recall** to free
  the word "Sprint" for the run; if you want to keep the name, the run is called
  **Set** instead.

## Option B — Sprint is gated; Zen is its own mode

- **Speed Sprint** becomes **gated by definition**: a fixed set (say 20 cards)
  that ends with the summary sheet.
- **Zen** is a new mode card: endless recall (the same typing mechanic), no
  interruption, for flow.
- Sentence Cloze, Grammar Gym and Native Typing stay as they are (endless);
  Audio Flashcards stays exposure.
- **#36:** the sheet is Speed Sprint's end; Zen never interrupts.
- **Cost:** engine gating for Sprint; Recall is split into two cards that differ
  only in length.
- **Why:** closest to Tope's words ("sprint is gated, but there is a
  zen/infinite mode"); no global run control.
- **Against:** two cards share one mechanic; the endlessness of the cloze/native
  modes is left implicit rather than named.

## Option C — Every mode names its shape

- Cards carry both mechanic and shape in the name: **Recall Sprint** (gated 15),
  **Recall Zen** (endless), **Sentence Cloze**, **Grammar Gym**, **Native
  Typing**, **Audio Flashcards**.
- **Cost:** 6 cards; the axis is spelled out in every name; the chooser gets
  long on a phone.
- **Why:** each card is unambiguous from its name alone.
- **Against:** most verbose; the cloze/native/native cards still do not say
  gated or endless.

## Recommendation

**Option A**, with the mode renamed **Recall** and the runs named **Sprint
(15)** / **Zen**. It states the rule once (infinite by default, sprint is
gated), keeps every mechanic available in both shapes, gives the "Sprint
Cleared!" sheet an honest, gated home, and makes the calm practice a first-class
choice rather than a hidden property. If you would rather keep the "Speed
Sprint" name, Option B is the smaller conceptual step; tell me and I will build
that instead.

## Open questions for Tope

1. Option A (two axes), B (gated Sprint + Zen mode) or C (named shapes)?
2. If A: rename **Speed Sprint → Recall**, or name the run **Set** and keep the
   mode name?
3. A sprint's size: **15** cards (today's milestone), 20, or a passed deck?
4. In Zen, mark progress at all (a quiet toast) or keep it completely silent?
5. Anything else a mode should say (e.g. that cloze needs sentence decks)?

## Next

Once you choose: record the decision (`docs/decisions/`), tighten this spec into
the build (the card is #54, epic #33), move it to Ready, and build it with tests
— a source test for the mode list/blurbs and a browser spec for the chooser and
a gated sprint's end.
