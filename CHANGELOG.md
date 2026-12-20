# Changelog

The release number is the one shared by the app, the service worker and the tests (`sw.js` `CACHE_NAME = "reflex-vN"`). Not backfilled before v10; recorded from here on.

## v11 — 2026-12-20
- Only the practice modes a deck can run are offered: Speed Sprint and Audio Flashcards always, the cloze modes only for sentence decks, Native Typing only for native-script decks. Each missing family returns a reason. (#24)

## v10 — 2026-12-20
- Audio Flashcards (Sensory Flash) no longer counts as correct answers: the route banks no scored result (mastery, accuracy and best streak stay put) and the audio HUD reports cards seen. (#25)
