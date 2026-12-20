# Typed Card Fields & System-Driven Grading

Status: draft (pre-spike) · Last verified against: 95daf52
Epic: (to be opened) · Spike: (to be opened)
Subsumes / reframes: #23 (deck capabilities), #24 (mode gating), #30 (grading strictness)
Author of the first draft: Tope (reflex#30 comment, 2026-12-20); reworked by OpenCode (deepseek/deepseek-v4.1-flash) after the review below.

## 1. Problem

The card model hardcodes fixed slots (`prompt`, `answer`, `script`, `phonetic`, `gloss`, `subtitle`) and conflates three things that must stay apart:

- **Identity** (which field) and **role** (what structural job) are the same word today: the role list is `script | phonetic | gloss`, and `getVal(role)` maps each role straight back to the same-named field (`js/engine.js:41-82`).
- **Grading rules** are smuggled outside the fields, in `deck.romanization`, `deck.lang` and `Modes`, with the rules living in `normalizer.js`.
- **The engine guesses language** (`isNativeTypingCompatible`, `js/routes.js:39-46`) to decide structure and gating, which does not scale.

Effects: a deck cannot hold two scripts (Simplified + Traditional), two phonetics (Pinyin + Zhuyin) or Latin + IPA; and "romanisation" means both "the middle face" and "grade with Pinyin rules", which breaks on Kana/Zhuyin or French IPA.

## 2. Three decoupled axes

Every field separates three concerns:

1. **Identity** — a deck-local key (`simplified`, `pinyin`, `ipa`, `english`, `example`). Lets a deck hold several fields of the same role.
2. **Role** — a small controlled vocabulary: `writing | phonetic | meaning | audio | context`. Used for layout, reveal order and default pairings. **Never** used to pick grading rules.
3. **System** — a named ruleset that drives rendering and grading: `han`, `pinyin`, `zhuyin`, `kana`, `latin`, `latin-diacritic`, `ipa`, `plain`, `sentence`, `audio`. Drives normalisation, lenient matching, typography/direction and input compatibility.

The engine never inspects `deck.lang` to decide structure or grading.

## 3. Target schema (`format: 2`)

Field metadata lives once at the deck level; cards hold a lean value map. (Named `format`, not `schemaVersion`, because the backup envelope already uses `schema`, `js/state.js:620`.)

```json
{
  "format": 2,
  "name": "Mandarin · HSK 1",
  "speechField": "simplified",
  "fields": [
    { "id": "simplified", "label": "Simplified", "role": "writing",  "system": "han",    "lang": "zh-Hans", "accepts": [], "required": true },
    { "id": "traditional","label": "Traditional","role": "writing",  "system": "han",    "lang": "zh-Hant", "required": false },
    { "id": "pinyin",     "label": "Pinyin",     "role": "phonetic", "system": "pinyin", "lang": "zh-Latn-pinyin", "required": true },
    { "id": "english",    "label": "English",    "role": "meaning",  "system": "plain",  "lang": "en", "required": true },
    { "id": "example",    "label": "Example",    "role": "context",  "system": "han", "required": false }
  ],
  "defaultPair": { "prompt": ["simplified"], "target": "english" },
  "cards": [
    { "id": "hsk1-001", "group": "Words 1–50", "unit": "1–10",
      "values": { "simplified": "我", "pinyin": "wo3", "english": "I", "example": "我是学生" } }
  ]
}
```

### Decisions the review forced (all resolved here)

- **Multiple accepted answers.** The matcher runs on `answers[]` + `aliases[]` (`js/normalizer.js:214-255`). Each field carries **`accepts: []`** — alternate strings accepted only when that field is the graded target. `answer`/`answers`/`aliases` map onto a field's `values` + `accepts`. Synonyms stay a property of the field being typed, not of the card.
- **Cloze / sentences.** Add **`system: "sentence"`** (and `"cloze"` as a rendering rule within it): a writing/context field whose value is annotated with a blank (legacy `{{c1::…}}` or a token marker). A deck offers the cloze routes when it has a cloze-capable field — this replaces #24's `content: "sentences"` gate.
- **The spoken field and the language tag.** Each field carries **`lang`** (BCP-47) and inherits direction from its `system`; the deck names **`speechField`** (defaults to the `writing` role). Grading drops language inference, but fonts, RTL and screen readers still need the tag (`PRODUCT.md:63`).
- **`required`.** A card missing a `required: true` field is a **load error surfaced in the editor**, not silently dropped. A card missing a field the active pair needs is **skipped for that mode** (never a blank prompt).
- **Card-level attributes.** `group`/`unit` stay card attributes (they drive `unitKey`, `js/state.js:27`, and progress grouping), not fields.

## 4. Grading and strictness (#30 reframed)

- **The system defines what strictness means.** `pinyin`: `relaxed` = tone-insensitive, `strict` = exact tone marks/numbers. `latin-diacritic`: `relaxed` = accent-folded. `plain`/`han`: no tolerance axis.
- **The session selects the level** (`relaxed | standard | strict`), passed to the target field's system; the control is hidden when the target system has no tolerance axis.
- This is the home for #30: no global default, no deck-level toggle, no "pinyin tones checking" checkbox.

## 5. Cloud layer (Cloudflare Workers)

Decisions: rework Reflex **in place**; move the host to **Cloudflare Workers** and drop the GitHub-only path. Reuses the house pattern (`wiki/topics/cloudflare-workers`), which Readover and Rally already follow: **the app stays a build-free, offline-first PWA, and the Worker is an optional reach layer, never required to use the app offline.**

| Need | Service | Note |
|---|---|---|
| Host the static PWA | Workers static assets | One Worker, same origin; CSP/HSTS via `_headers`; replaces GitHub Pages |
| Media fields (image/audio) | R2 | The new model wants media fields; today `card.audio` is a **data URI in JSON** (bloated decks/sync/cache). R2 + a signed-upload path is the fix |
| Decks + progress, cross-device | D1 | Optional cloud sync without a per-user GitHub token; the local copy stays the source of truth offline |
| Small config/flags | KV | Optional |
| Abuse protection | Turnstile + rate limits | On public forms / upload |

- **Local-first, server optional.** Decks and progress live locally; cloud sync and media are opt-in. This keeps the "works offline, no login wall" principle (`PRODUCT.md:22`) even after the backend exists; the positioning line is edited to say the cloud is optional.
- **Removes the GitHub-only restriction.** GitHub export can stay as an *option*, but no longer the only sync path.
- **No migration.** The app is unreleased, so v1→v2 projection and cross-client sync compatibility are dropped; the six built-ins and the test decks are re-authored in `format: 2`.
- **D1/R2 jurisdiction EU at creation** (cannot change later).
- **New obligations once accounts/storage ship:** privacy notice, account export and deletion, backups, breach handling. Keep them behind the phase that introduces accounts.

## 6. Backwards compatibility

None required. `format` is stamped `2` on everything written. Any stray `format: 1` (an old export from a dev device) is re-imported by re-authoring, not adapted. This deletes section 5 of the original draft and the sync-across-clients blocker.

## 7. Impact on existing backlog

- **#23 (capabilities):** subsumed — faces, typing support, audio support and strictness applicability are derived from `fields` + `system`.
- **#24 (mode gating):** reframed — drop `isNativeTypingCompatible` and the language regexes; gate by the target field's system (input compatibility, cloze capability).
- **#30 (strictness):** reframed — grading rules live on the system; the data change is "the deck's fields declare their systems".
- **#23/#24 are already merged and live** (v11). They stand as the interim model; the rework replaces them, so mark them **subsumed** on the board rather than building on top.

## 8. Slices (each a card, built and checkable in a week)

1. **Schema + normaliser (local only).** `format: 2` types, `normaliseDeck`/`normaliseCard` for v2, re-author the six built-ins + test decks, `accepts`, cloze, `required`. Matching reaches per-field systems; existing behaviour preserved.
2. **Engine roles from fields.** Replace fixed slots with field IDs; `defaultPair`, implicit reveal, `speechField`, paired-card skipping.
3. **Editor + import/export** in `format: 2` (header→id/role/system mapping for TSV).
4. **Modes from systems.** Replace #24's gating with system-derived routes/input compatibility.
5. **Cloud phase 1 — host on Workers** (static assets, same origin, CSP/HSTS); GitHub Pages retired for production.
6. **Cloud phase 2 — optional cloud sync** (D1, account or device-key; no GitHub token required).
7. **Cloud phase 3 — media fields** (R2 signed upload; cards reference keys, not data URIs).

Slices 1–4 are the model; 5–7 are the platform. 1–4 can land on GitHub Pages first and the move is independent.

## 9. Open questions (for the spike)

1. **Role enum and system registry** — lock the initial lists and the default fallback (`plain`).
2. **Anonymous vs optional accounts** for cloud sync, and where identity is needed (sync only, or sharing too).
3. **`defaultPair` shape** — `prompt` array + scalar `target` (proposed), or both arrays.
4. **Workers host now or after slices 1–4** — the model can land on Pages first; the move is orthogonal.
5. **Cloze representation** — annotated `{{c1::}}` text vs a token list in the field value.
