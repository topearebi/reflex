# 0011 Answer alternates live in the field value

2026-12-24 · Decided by Tope · Card: #122

Replaces: none (supersedes the per-card `accepts` mechanism in `specs/typed-card-fields.md` §3, locked by spike #39) · Replaced by: none

## Context

Spike #39 locked a per-card `accepts: []` list for multiple accepted answers
(spec §3). The normaliser probe and the answer-model register
(`work/reflex-answer-model.md`) settled a different mechanism: alternatives
written in the field value with `|` (`"he | she | it"`), with no `accepts` map,
no keying and no arrays. Tope (2026-12-24): "the alternates should only be for
typing. not for reviewing or corrections"; "speak all with or. again for
learning reinforcement"; "let's use or".

## Decision

- A field value may contain `|` to list alternatives: `"he | she | it"`. Split
  on `|`, trim; nothing is special about the first element.
- Display shows all alternatives everywhere (front, reveal, correction, Review).
- Grading accepts any element (any-of) — the only place alternates differ from
  plain content.
- Audio speaks all alternatives, joined by the language's "or" (a small
  per-language map).
- No `accepts` map, no keying, no arrays; the `|` string is the whole mechanism,
  identical in JSON, TSV and the deck builder.
- Backwards compatibility is not required; slash notation (`He / She / It`) is
  replaced. `|` is reserved (a literal pipe would need an escape, not built).

## Consequences

- `specs/typed-card-fields.md` §3's `card.accepts` is superseded; the schema
  keeps `values` only. #40 (schema + normaliser) and #38 (descriptor fields)
  carry the change; the alternates epic (#119) is its home.
- The token-keyed ledger and "one definite answer per card" (#105) stay intact:
  alternatives are one answer with several forms.
- A literal `|` in content is not expressible without an escape (accepted).
