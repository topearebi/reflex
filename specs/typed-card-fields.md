# Typed Card Fields & System-Driven Grading

Status: locked by spike #39 (2026-12-20) · Last verified against: 07aa14f
Epic: #38 · Spike: #39 (answered)
Subsumes / reframes: #23 (deck capabilities), #24 (mode gating), #30 (grading strictness)
Author of the first draft: Tope (reflex#30 comment, 2026-12-20); reworked and locked by OpenCode (deepseek/deepseek-v4.1-flash).

## 1. Problem

The card model hardcodes fixed slots (`prompt`, `answer`, `script`, `phonetic`, `gloss`, `subtitle`) and conflates three things that must stay apart:

- **Identity** (which field) and **role** (what structural job) are the same word today: the role list is `script | phonetic | gloss`, and `getVal(role)` maps each role straight back to the same-named field (`js/engine.js:41-82`).
- **Grading rules** are smuggled outside the fields, in `deck.romanization`, `deck.lang` and `Modes`, with the rules living in `normalizer.js`.
- **The engine guesses language** (`isNativeTypingCompatible`, `js/routes.js:39-46`) to decide structure and gating, which does not scale.

Effects: a deck cannot hold two scripts (Simplified + Traditional), two phonetics (Pinyin + Zhuyin) or Latin + IPA; and "romanisation" means both "the middle face" and "grade with Pinyin rules", which breaks on Kana/Zhuyin or French IPA.

## 2. Three decoupled axes

1. **Identity** — a deck-local key (`simplified`, `pinyin`, `ipa`, `english`, `example`). Lets a deck hold several fields of the same role.
2. **Role** — a small controlled vocabulary. **Locked list (spike #39):**

   | Role | Structural job |
   |---|---|
   | `writing` | the target language as written (script) |
   | `phonetic` | a reading aid (romanisation, IPA, Zhuyin) |
   | `meaning` | translation / gloss |
   | `audio` | a spoken clip |
   | `context` | supporting text: example sentence, hint/subtitle, note |

   Used for layout, reveal order and default pairings. **Never** used to pick grading rules.
3. **System** — a named ruleset on the field that drives **rendering and grading**. **Locked registry (spike #39):**

   | System | Typical use | Tolerance axis |
   |---|---|---|
   | `plain` | English/gloss, any literal text | none |
   | `latin-diacritic` | French, Yorùbá, Spanish (Latin + diacritics) | marks optional |
   | `pinyin` | Mandarin romanisation | tones optional |
   | `han` | CJK ideographs | none |
   | `kana` | Japanese kana | none (dakuten significant) |
   | `zhuyin` | Bopomofo | none |
   | `ipa` | phonetic transcription | none |
   | `arabic-vocalised` | Arabic with harakat | vowel marks optional |
   | `hebrew-vocalised` | Hebrew with niqqud | vowel marks optional |
   | `sentence` | a sentence/cloze prompt field | rendering only; grading uses the paired field's system |
   | `audio` | spoken clip | none |
   | `image` | a picture (media field, added #47) | none (rendering only) |

   **Default when omitted:** `plain`.

   `image` joined the registry with the media-fields follow-up (#47, 2026-12-21, approved by Tope); it is rendering-only and is never a `defaultPair.target`. The rest of the registry above is as locked by spike #39.

The engine never inspects `deck.lang` to decide structure or grading. (`lang` stays on the field for fonts, RTL and screen readers — see §3 and `PRODUCT.md:63`.)

## 3. Target schema (`format: 2`)

Field metadata lives once at the deck level; cards hold a lean value map. (Named `format`, not `schemaVersion`, because the backup envelope already uses `schema`, `js/state.js:620`.)

```json
{
  "format": 2,
  "name": "Mandarin · HSK 1",
  "speechField": "simplified",
  "fields": [
    { "id": "simplified", "label": "Simplified", "role": "writing",  "system": "han",    "lang": "zh-Hans", "required": true },
    { "id": "traditional","label": "Traditional","role": "writing",  "system": "han",    "lang": "zh-Hant", "required": false },
    { "id": "pinyin",     "label": "Pinyin",     "role": "phonetic", "system": "pinyin", "lang": "zh-Latn-pinyin", "required": true },
    { "id": "english",    "label": "English",    "role": "meaning",  "system": "plain",  "lang": "en", "required": true },
    { "id": "example",    "label": "Example",    "role": "context",  "system": "sentence", "required": false }
  ],
  "defaultPair": { "prompt": ["simplified"], "target": "english" },
  "cards": [
    { "id": "hsk1-001", "group": "Words 1–50", "unit": "1–10", "accepts": [],
      "values": { "simplified": "我", "pinyin": "wo3", "english": "I", "example": "我是学生" } }
  ]
}
```

### Decisions the review forced (all resolved)

- **Multiple accepted answers.** `accepts` is **per card** (`card.accepts: []`), not per field: synonyms differ card by card, so a field-level list would be wrong. `accepts` are honoured only when the card's target field is graded. `answer`/`answers`/`aliases` map onto the target field's `values` + the card's `accepts`.
- **Cloze / sentences.** Cloze lives on the field that carries the sentence, as **`system: "sentence"`**, whose value is annotated text in the Anki-compatible `{{c1::word::hint}}` form (the format the app already parses). The blank's token is graded by the **paired field's system** (e.g. a Hanzi sentence answered in pinyin uses `pinyin`). A deck offers the cloze routes when it has a `sentence` field — this replaces #24's `content: "sentences"` gate.
- **The spoken field and the language tag.** Each field carries **`lang`** (BCP-47) and inherits direction from its `system`; the deck names **`speechField`** (defaults to the `writing` role). Grading drops language inference; fonts, RTL and screen readers still need the tag.
- **`required`.** A card missing a `required: true` field is a **load error surfaced in the editor**, never silently dropped. A card missing a field the active pair needs is **skipped for that mode** (never a blank prompt).
- **Card-level attributes.** `group`/`unit` stay card attributes (they drive `unitKey`, `js/state.js:27`, and progress grouping), not fields.
- **`defaultPair` shape** (open Q3): kept as `prompt` **array** + scalar `target`, so combined prompts (`["simplified","audio"]`) need no later engine change.

## 4. Grading and strictness

Grading asks the **target field's system** for a comparison key. Three named keys replace the current mix of `latinKey`/`parsePinyin`/`strictKey` (`js/normalizer.js:77-153`):

- **`strictKey(s)`** — NFC, lowercase, whitespace collapsed. Exact as written.
- **`foldKey(s, marks)`** — NFC/lowercase, ligatures folded (`œ→oe`, `æ→ae`, `ß→ss`), NFD, **remove the system's optional marks**, NFC, then drop punctuation/symbols/whitespace. Today's `latinKey`.
- **`tonalKey(s, tonesRequired)`** — `parsePinyin`: letters + tone sequence (numbers or marks; neutral tone 5 optional; `ü/ǖ…` and `u:` → `v`).

**Levels.** Every textual system offers **`standard`** and **`strict`** (`strictKey`); `pinyin` additionally offers **`relaxed`**. A system with one level only (`audio`) hides the control.

**Tolerant key per system** (what `standard` folds). Each row preserves behaviour asserted today in `tests/normalizer.test.mjs`:

| System | `standard` tolerant key | optional marks | extra level |
|---|---|---|---|
| `plain` | `foldKey` | none | – |
| `latin-diacritic` | `foldKey` | Latin diacritics | – |
| `arabic-vocalised` | `foldKey` | harakat | – |
| `hebrew-vocalised` | `foldKey` | niqqud | – |
| `pinyin` | `tonalKey` (tones required) | – | **`relaxed`** = `tonalKey` (tones off) |
| `han` · `kana` · `zhuyin` · `ipa` | `foldKey` | none | – |
| `sentence` | grading follows the paired field's system | | |
| `audio` | non-typed; no key | | |

Notes:
- `han`/`kana`/`zhuyin`/`ipa` fold no marks, so `standard` and `strict` differ only on punctuation/spacing — matching today, where kana dakuten stay significant (`tests/normalizer.test.mjs:58-61`) and Arabic harakat fold (`:63-65`).
- `plain` and `latin-diacritic` differ only in the mark set; both stay forgiving of punctuation/spacing (today's `latinKey`).
- **Removed on purpose:** the current cross-system fallbacks in `evaluateSingle` (`js/normalizer.js:187-197`) — the `latinKey` fallback that makes diacritics optional on *every* deck, and the digit-triggered pinyin fallback that fires on any deck. They are subsumed by declaring the field's system, so a target is graded by exactly one system. Every current behaviour (pinyin tones/marks, FR/YO diacritics, RTL vowel marks, strict dakuten, cloze) is preserved by the row above.
- **The session selects the level**, passed to the target system; the control is hidden when the system offers one level. This is #30's home: no global default, no per-deck toggle, no "pinyin tones checking" checkbox.
- Matching stays synchronous (`PRODUCT.md:55`).

## 5. Cloud layer (Cloudflare Workers)

Decisions: rework Reflex **in place**; host moves to **Cloudflare Workers**; drop the GitHub-only path. Reuses the house pattern (`wiki/topics/cloudflare-workers`): **the app stays a build-free, offline-first PWA, and the Worker is an optional reach layer, never required to use the app offline.**

| Need | Service | Note |
|---|---|---|
| Host the static PWA | Workers static assets | One Worker, same origin; CSP/HSTS via `_headers`; replaces GitHub Pages |
| Media fields (image/audio) | R2 | Kills the current data-URI-in-JSON bloat; signed uploads |
| Decks + progress, cross-device | D1 | Optional cloud sync without a per-user GitHub token; local copy stays the source of truth offline |
| Small config/flags | KV | Optional |
| Abuse protection | Turnstile + rate limits | On public forms / upload |

- **Local-first, server optional.** Decks and progress live locally; cloud sync and media are opt-in, keeping the offline/no-login-wall principle (`PRODUCT.md:22`) with the positioning line edited to say the cloud is optional.
- **Removes the GitHub-only restriction.** GitHub export can stay as an option, but not the only path.
- **D1/R2 jurisdiction EU at creation** (cannot be changed later).
- **New obligations once accounts/storage ship:** privacy notice, account export and deletion, backups, breach handling — behind the accounts phase.
- **Sequencing (spike #39 decision):** the model slices 1–4 land **on GitHub Pages first** (the host move is orthogonal, and the model is the product-critical part). The platform phase runs after: **phase 1 static Workers host → phase 2 D1 cloud sync → phase 3 R2 media**. Media fields (roles `audio`/`context` with clips) depend on phase 3, so they are not in slices 1–4.

## 6. Backwards compatibility

None required. `format` is stamped `2` on everything written. Any stray `format: 1` dev export is re-imported by re-authoring, not adapted. This deletes section 5 of the original draft and the sync-across-clients blocker.

## 7. Impact on existing backlog

- **#23 (capabilities):** subsumed — faces, typing support, audio support and strictness applicability derive from `fields` + `system`.
- **#24 (mode gating):** reframed — drop `isNativeTypingCompatible` and the language regexes; gate by the target field's system (input compatibility, cloze capability of a `sentence` field).
- **#30 (strictness):** reframed — grading rules live on the system (§4).
- **#23/#24 are merged and live** (v10/v11) as the interim model; the rework replaces them, so they are marked **subsumed** rather than built on.

## 8. Slices (each a card, built and checkable in a week)

1. **Schema + normaliser (local only).** `format: 2` types; `normaliseDeck`/`normaliseCard` for v2; re-author the six built-ins + test decks; `accepts`, `sentence`-cloze, `required`; per-system keys from §4. Existing behaviour preserved.
2. **Engine roles from fields.** Replace fixed slots with field IDs; `defaultPair`, implicit reveal, `speechField`, paired-card skipping.
3. **Editor + import/export** in `format: 2` (header→id/role/system mapping for TSV).
4. **Modes from systems.** Replace #24's gating with system-derived routes/input compatibility.
5. **Cloud phase 1 — host on Workers** (static assets, same origin, CSP/HSTS).
6. **Cloud phase 2 — optional cloud sync** (D1; no GitHub token required).
7. **Cloud phase 3 — media fields** (R2 signed upload; cards reference keys, not data URIs).

Slices 1–4 are the model (GitHub Pages); 5–7 are the platform.

## 9. Open questions

Resolved by spike #39: role enum and system registry locked (§2); the per-system grading matrix locked (§4); the Workers-host sequencing decided (§5); `defaultPair` shape kept (§3); cloze kept as annotated `{{c1::}}` text (§3).

Still open (do not block slices 1–4): **sync identity** — anonymous device-key vs optional accounts — decided at platform phase 2.
