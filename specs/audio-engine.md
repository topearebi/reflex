# Audio and voice engine

Epic: #71 · Status: draft · Last verified against: not built

A follow-on to the `#70` Android voice-match fix (v42, `d84449b`). The app already
speaks, and `#65`–`#68` gave it a voice resolver, detection, a slow rate and a
speak button; but it still trusts each device's own voice list, so speech quality
and availability differ by OS and device, and a language with no installed voice
(e.g. Yoruba `yo` on Tope's Pixel) is served by a mismatched fallback instead of a
clear message.

## Problem and user

A learner on Android Chrome, iOS Safari, desktop Chrome or Firefox gets a
different voice — or silence — for the same deck, because voice tags, install
state, gesture rules and browser quirks differ per platform. A language with no
installed voice cannot be fixed from the web app, and the app neither says so nor
says how. The built-in decks are fixed content, so their sound should not depend
on the device at all.

## Outcome

Speech is correct and audible on every supported OS, device and deck: one resolver
normalises tags and applies the known platform quirks; a missing language is
reported with install guidance; Settings shows per-language voice status, a
preview and a quality-vs-offline choice; the built-in decks sound the same
everywhere through pre-rendered clips; and an optional neural voice is evaluated
before any spend.

## Out of scope

- The drill engine stays client-side; the Worker stays non-real-time (`/api/*`).
- No per-card user voice picker (an automatic best match, #64's decision).
- Recorded clips still take precedence when present (`#46`, unchanged).
- The `#70` tag-normalisation fix is kept; this epic generalises and centralises it.

## Relationship to #64 (Speech) and #70 — no overlap

`specs/tts.md` (#64) is the Tier-1 baseline; this epic continues it and does not rebuild it.

- **#65 + #70 own the resolver**: `normalizeVoiceTag` (`js/audio.js:42`), the
  match order (exact → base → prefix → the locale with the voice unset) and the
  never-a-mismatched-voice rule already exist. **#72** centralises that resolver
  into one registry and adds the outstanding OS quirks; #65/#70's tests stay the
  baseline and #72 adds no second voice path.
- **#66** detection feeds a locale in; unchanged. **#67** keeps its own
  "Slow speech" toggle; **#74**'s surface must not re-implement it. **#68**'s
  speak button is unchanged.
- **#55** (iOS unlock + background-tab throttling) now belongs to this epic;
  #64 listed it as out of scope. #72 documents the iOS gesture requirement, #55
  implements it.
- **Tier 3 is "never the wrong voice", not "silence"**: the shipped #70 rule
  leaves `voice` unset so `lang` drives; #73 adds the clear UI when a language
  cannot be spoken.
- **Tier 0 (#76) and Tier 2 (#75) are new**: #64 deliberately left cloud/network
  TTS and pre-rendered clips out.
- **#46 vs #76 precedence**: a card's #46 content clip plays first, then a
  Tier-0 speech clip, then on-device speech.

Recommendation: after Tope closes #65–#68, close #64 as delivered; #71 is its
follow-on. Record: `records/2026-12-22-reflex-64-71-deconfliction.md` in the hub.

## User journeys and surfaces (assessment 2026-12-22)

The earlier review looked at code; this is the user's path through the UI (screens
in the hub record `records/2026-12-22-reflex-audio-ux-assessment.md`).

Where speech appears today:
- **Settings → Session Preferences**: "Speak cards aloud when the answer is
  revealed" (on by default) and "Slow speech" (off). No voice, language, status,
  preview or test.
- **The drill card**: a bare speaker icon, shown only when speech is on and
  `speechSynthesis` exists; hidden in Audio Flashcards.
- **Audio Flashcards**: a chrome-free hands-free loop — tap anywhere to
  reveal/advance, a 2s-hold lock, a pacing line, a "N seen · M cards" HUD; speech
  on reveal.
- **Practice Setup**: the three modes with Audio Flashcards labelled "Exposure —
  not scored / Hands-free", and a "Kid mode · locked" button.

Journeys: (1) hear on reveal by default; (2) speak a card on demand; (3) slow the
speech; (4) hands-free for a child; (5) troubleshoot silence or a wrong voice —
**no path today**.

Journey gaps (detail and severity in the hub record):
- **Kid mode does not name or force a mode.** "Kid mode · locked" launches the
  *selected* mode; with the default Recall a child gets a locked **typing** drill,
  not the hands-free loop (`js/app.js:1243`). The hands-free journey is really
  deck → Audio Flashcards → Kid mode, and neither the Home tile ("Pick a deck,
  then lock") nor the button says so. **Unowned — no #71 card.**
- **No in-context feedback when speech is silent.** Between the toggle and a
  sound there is no cue; #73/#74 add the Settings half, but the on-card half has
  no owner.
- **The speak button is a bare, low-salience icon** with no label and no
  speaking/pressed state (#68 as shipped).
- **Two speech paths can overlap** (auto-speak on reveal plus the button restarts
  the utterance) with no visible speaking indicator.
- **No preview/test before drilling** — the biggest diagnosis gap; #74 adds it.
- **iOS first-gesture silence** has no cue (#55/#72 own the mechanism).

These are carded (2026-12-22): **#77** kid mode (epic #33), **#78** on-card
notice, **#79** speaking state and affordance, **#80** screen-reader spike;
#74 and #55 carry the folded criteria. Record:
`records/2026-12-22-reflex-audio-ux-assessment.md` in the hub.

## Rules that must hold

- The spoken text is always the deck's own side (`card.speech`); never a
  romanisation or translation.
- A declared language always wins over detection.
- Never set a voice whose language disagrees with the spoken locale (the #70
  rule: leave `utterance.voice` unset and let `lang` drive the engine); if the
  language still cannot be spoken, say so and offer install guidance rather than
  forcing a wrong voice.
- The cascade resolves top-down: Tier 0 clip, then Tier 1 on-device speech, then
  the optional Tier 2 neural voice, then no forced voice plus a clear UI.
- On-device is the default; a network/neural tier is opt-in and never the only
  path to a sound.
- No new dependencies; clips and voices never put deck text on the network
  without a decision by Tope.

## Design and schema changes

- **Registry** (`js/audio.js`): one module owns `normalizeVoiceTag`
  (`js/audio.js:42`), `toSpokenLocale` (`:30`) and the per-OS quirks (Android
  underscore + `#script`, iOS gesture unlock, Chrome's ~15s cut-off and utterance
  GC, Firefox ignoring `utterance.voice`); the drill, Audio Flashcards and the
  speak button all resolve through it (`_resolveSpeech`, `:494`).
- **Availability**: a per-language `installed | missing` status derived from the
  resolved voices, re-resolved on `voiceschanged`, with platform install guidance.
- **Settings**: a Speech surface (a Manage/Settings sub-tab, per #31 patterns)
  listing language status and voice, a preview, and a `prefs` quality-vs-offline
  choice; `ui-themes` tokens only.
- **Clips (Tier 0)**: built-in deck speech pre-rendered to clips stored through
  the media pipeline (`js/media-store.js`, `/api/media/<id>`, `#46`); a card
  holds a media id, and `playCurrent` already takes a media resolver before the
  legacy `card.audio` URL.
- **Neural (Tier 2, if the spike recommends)**: a Worker proxy route beside
  `/api/sync` and `/api/media`, with a cache; subscription and keys need Tope's
  approval and are never committed.

## Open decisions

| Point | Example input | Chosen behaviour | Decided by |
|---|---|---|---|
| Epic home | new epic vs extending #64 (Speech) | created as epic #71; Tope may fold it into #64 | open (Tope, review) |
| Built-in clip storage | clips in the repo vs R2/IndexedDB only | TBD — the asset-size limit favours R2/IndexedDB | open (Tope, review) |
| Neural tier | Azure/Edge neural voices vs on-device only | TBD — the #75 spike answers it with a cost estimate | open (Tope) |
| Cloud spend / privacy | deck text leaving the device | TBD — needs Tope's approval before any spend | open (Tope) |

## Slices

Build one at a time, in separate turns (Tope, 2026-12-22).

- **#72** Voice registry: normalisation and per-OS quirks in one module. First.
- **#73** Missing-voice availability and install guidance. After #72.
- **#74** Settings Speech surface (status, preview, quality-vs-offline). After #73.
- **#75** Spike: neural voice backends (Edge/Azure) — quality, cost, latency,
  caching; a recommendation. Independent; it decides #74's quality option.
- **#76** Pre-render the built-in decks as Tier 0 clips. Independent; needs the
  clip-storage decision.
- **#55** Engine reliability (background-tab throttling, iOS audio unlock) folds
  in; it shares the iOS-gesture quirk with #72 and carries the first-gesture cue.
- **#77** Kid mode: make the child's launch the hands-free one (under epic #33).
- **#78** An on-card notice when the deck's language cannot speak (after #73).
- **#79** A speaking state and a clearer speak affordance, one overlap rule.
- **#80** Spike: verify speech with a screen reader.

Order: #72 → #73 → #74; #75 in parallel; #76 when its storage decision is made;
#55 shared with #72.

Related: `specs/tts.md` (#64), `specs/46-r2-media-fields.md`, `specs/70-speech-android-silent.md`.
