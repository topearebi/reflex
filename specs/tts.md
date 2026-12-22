# Speech: high-quality text-to-speech

Epic: #64 · Status: draft · Follow-on: #71 continues this work (`specs/audio-engine.md`); this brief stays the Tier-1 baseline.

Reflex speaks the deck's own side for Audio Flashcards and the "Speak cards
aloud" option. Today it sets only `utterance.lang` and never chooses a voice, so
the browser guesses: with no matching voice a card is silent or read with the
wrong accent, and the Mandarin decks' `zh-Hans` tag rarely matches an installed
voice (the pre-#40 tag was `zh-CN`). A custom deck that declares no language
falls back to English. There is no pace control and no way to hear a card on
demand in the typing modes.

## Problem and user

A learner drilling Mandarin hears nothing (no `zh-Hans` voice) or hears English;
a learner with a custom deck hears the wrong language; nobody can slow the speech
or repeat a card without starting the audio mode.

## Outcome

Speech is clear and in the right language on every supported deck: the app picks
a matching voice, maps script tags to a spoken locale, detects the language when
a deck declares none, offers a slow-speech option, and lets the learner speak a
card on demand from the card itself.

## Out of scope

- Reliability (iOS audio unlock, background-tab throttling) — #55.
- Recorded audio clips (media fields, #46) — unchanged; a clip still takes
  precedence when present.
- Cloud/network TTS and any Worker involvement (the engine stays client-side).

## Rules that must hold

- The spoken text is always the deck's own side (`card.speech`); a romanisation
  or translation is never spoken.
- A declared language always wins over detection.
- Never set a voice whose language disagrees; with no language-compatible voice
  leave `utterance.voice` unset so `lang` drives the engine (the #70 rule; the
  earlier "force the default voice" fallback is what silenced Android). #71's
  availability story adds the "tell the user" half.
- No new dependencies; speech stays on-device (`window.speechSynthesis`).
- The speak button never steals typing focus and is hidden in Audio Flashcards.

## Design and schema changes

- **Voice resolver** (`js/audio.js`): map a tag to a spoken locale, enumerate
  `getVoices()` (handle `voiceschanged`), choose exact → base → prefix → default,
  cache per language, set `utterance.voice`.
- **Language detector**: a small script-range check used only when no language is
  declared (reuse `isCJK`, `js/cloze.js:48`).
- **Settings**: a `prefs.slowSpeech` toggle; the rate is applied to the utterance.
- **Stage**: a speaker button on `#card` (`index.html:104-137`).

## Open decisions

| Point | Example input | Chosen behaviour | Decided by |
|---|---|---|---|
| Voice choice | several zh voices | automatic best match; no user picker | Tope (accepted recommendation, 2026-12-21) |
| Detection scope | deck declares `fr`, card is CJK | declared wins; detect only when none | Tope (accepted recommendation, 2026-12-21) |
| Slow speech | on / off | one Settings toggle (no per-mode pace) | Tope (accepted recommendation, 2026-12-21) |
| Speak button | typing / cloze modes | shown; hidden in Audio Flashcards | Tope (accepted recommendation, 2026-12-21) |

## Slices

- **#65** Choose a matching voice and map the language tag.
- **#66** Detect the language when a card declares none.
- **#67** A slow-speech option.
- **#68** A speak button on the card.

Build order: #65 first (the resolver), then #66, #67, #68. #55 (iOS unlock)
should land before or with #65 so the speech actually sounds on a gesture.
