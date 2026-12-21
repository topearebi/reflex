# #62: Session celebration and toast: monospace console readouts

Status: built · Last verified against: branch `opencode/16-identity-surfaces`

## The card

**Where:** `index.html` (`#milestoneModal`, `#toast`), `css/app.css`, `js/app.js` (`showMilestoneModal`, `toast`)

Extend the #16 Console Index identity to the celebration and the toast, in-world:
- The **milestone readout**: the three values (`#milestoneCards`, `#milestonePace`, `#milestoneStreak`) become big **monospace numerals** in a console readout, with the accent as the single signal; labels and copy unchanged.
- The **toast stays quiet**: identity-consistent monospace/radius, accent kept for errors, no new motion or loudness.

Acceptance criteria, out of scope, notes and verification: see card #62. Parent epic **#58**; depends on **#16**.

## How it happens now

- `#milestoneModal` (`index.html:534-562`): a sheet with `.milestone-stats` (three `.milestone-stat` tiles) each `.milestone-stat__value` + `.milestone-stat__label`. Filled by `showMilestoneModal` (`js/app.js:749-758`); opened after a gated sprint (#54).
- CSS `.sheet--milestone`/`.milestone-*` (`css/app.css:1668-1714`).
- `#toast` (`index.html:571`): `.toast` bar, `.toast.error` variant (`css/app.css:589-617`); `toast()` (`js/app.js` `toast`).

## Steps

1. `css/app.css`: restyle `.milestone-stats` as the console instrument cluster (1px hairlines) and `.milestone-stat__value` as large `--font-mono` numerals in `--accent`; `.milestone-stat__label` stays a tracked micro-label.
2. `css/app.css`: align the toast to the identity (`--font-mono`, tabular numerals) while keeping its quiet, muted bar and the `--status-err` error variant.
3. Bump the release version to the next number and add a CHANGELOG entry.
4. No JS behaviour change (values and copy are unchanged).

## Tests

| Criterion | Test |
|---|---|
| Big monospace numerals in a console readout | `tests/console_identity.test.mjs` (extended) asserts `.milestone-stat__value` is monospace/accent and `.milestone-stats` is a cluster |
| Ids/copy/bahaviour unchanged | id assertions (`#milestoneModal`, `#milestoneCards`, `#milestonePace`, `#milestoneStreak`, `#btnNextSet`, `#toast`) |
| Toast stays quiet | asserts `.toast` mono/radius and `.toast.error` uses `--status-err` |
| Tokens only / reduced motion | `tests/theme.test.mjs`, `tests/visual.test.mjs` |
| Version bump | `tests/integration.test.mjs` |

## Constraints

Build-free (no deps); `ui-themes` tokens only; 12px floor; ≥44px targets; AA; keep every element id and behaviour; no new motion.

## Open questions

None.
