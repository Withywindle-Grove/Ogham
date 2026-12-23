# The key of the pack creator's trial

The right packs of the invented test book, written by hand from the book's source (`../book/source/`), not by the skill. **A run never sees this folder**: it holds the answers. Spec: `docs/specs/pack-creator-test-book.md`.

| File | Holds |
|---|---|
| `mire-rules.json` | The right pack of the rules pages (1 to 5) |
| `mire-rules.triage.json` | The scorecard's triage: each printed unit that the pack leaves out, and each string of the pack's own, with its reason |
| `sunken-mill.json` | The right pack of the adventure (pages 6 to 16), which needs `mire-rules` |
| `sunken-mill.triage.json` | Its triage |
| `printed-units.json` | The scorecard's first step, stored: every printed unit of the book, with the book's stamp |
| `reasons.json` | Each note of `pack:check` and each finding of the text check that stays, with its reason. A `*` in a note stands for any words |

A pack here is named `<id>.json`, because `*.pack.json` is never committed.

**After a change of the book:** print it (`npm run pack:trial -- book`), then store its units again (`node scripts/pack-trial-key.mjs`, which needs PyMuPDF) and, after a change of its maps, the levels' squares (`node scripts/pack-trial-key.mjs levels`). `scripts/pack-trial-key.test.mjs` finds units from an older print, and checks each pack on them.
