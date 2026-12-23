# 0010 Modes are Drill and Review (card shape, not mode)

2026-12-23 · Decided by Tope · Card: #99 (modes + runs); #101 (Drill); reopens #54

Replaces: 0008 · Replaced by: none

## Context

`0008` defined three modes (Recall, Cloze, Audio Flashcards) on two axes
(mode × run). Tope (2026-12-22): "Since recall and cloze are basically the same
thing except for whether a card is a sentence or a word, do we need to collapse
them into one mode"; and "the 15 clear celebration is dropping off. all we need
is a sprint mode completion celebration."

Recall and Cloze are one mechanic; the card's shape (word or sentence), not the
mode, was making them look different. The run axis (Zen/Sprint) is still wanted.
The replacement is carried by epics **#99** (modes and runs) and **#101**
(Drill); the faces, audio and kid-lock decisions are separate records (see
Consequences).

## Decision

- **Two modes**, named by what the learner does:
  - **Drill** — produce the answer: the cue is shown, the answer hidden, typed;
    a match advances, a miss reveals the whole card and plays the audio; no
    Previous.
  - **Review** — absorb it: front then back, auto or manual pacing, Reveal /
    Next / Previous; no typing, no grading.
- **The card's shape decides how the mechanic renders, not the mode.** A word
  card and a sentence card both run in Drill; a sentence card renders as a
  fill-in-the-blank. Cloze is not a mode.
- **The run axis is kept**, beside the mode: **Zen** (endless, silent) and
  **Sprint** (gated, a learner-chosen size). Only a sprint ends with the
  summary; the every-N-clear celebration is dropped.
- **An auto Review sprint is not celebrated** — Review is unscored exposure
  (recorded 2026-12-23; #99/#102).
- **Names:** Speed Sprint → **Drill**; Cloze → Drill's sentence render; Audio
  Flashcards → **Review**.
- **Daily freshness is kept**: the engine deals a card less the more it has come
  up that day (from `0008`).
- **Scoring is unchanged**: exposure modes (now Review) bank no scored result
  (#25).

## Consequences

- **#54 is reopened** under #99/#101; its three-mode vocabulary
  (`specs/54-modes-refinement.md`) is superseded by the #99/#100/#101 specs.
- **#36 stays resolved**: runs are infinite by default, the summary belongs to a
  gated sprint, and only sprint completion is celebrated.
- Progress, exposure and the token ledger carry across the collapse; a migration
  is specified in #99.
- **Separate records, written with their epics:** the card faces
  (front / answer / hint, #100), audio-by-slot (#103) and the kid-lock wrapper
  (#106, amending `0002`).
- Software and version: bumped with the build, not this record.
