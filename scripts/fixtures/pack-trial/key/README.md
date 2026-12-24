# The key of the pack creator's trial

The right packs of the invented test book, written by hand from the book's source (`../book/source/`), not by the skill. **A run never sees this folder**: it holds the answers. Spec: `docs/specs/pack-creator-test-book.md`.

| File | Holds |
|---|---|
| `mire-rules.json` | The right pack of the rules pages (1 to 5) |
| `mire-rules.triage.json` | The scorecard's triage: each printed unit that the pack leaves out, and each string of the pack's own, with its reason |
| `sunken-mill.json` | The right pack of the adventure (pages 6 to 16), which needs `mire-rules` |
| `sunken-mill.triage.json` | Its triage |
| `answer-sheet.json` | How the score judges: each field that is not simply equal, who owns each kind, what players can read, the secrets, the 32 traps and the 5 questions. Its form stands at the head of `scripts/pack-trial-score-sheet.mjs`, `-plants.mjs` and `-questions.mjs` |
| `faults.json` | The 12 planted faults that measure a reviewer. Its form stands at the head of `scripts/pack-trial-faults.mjs` |
| `pictures/` | The pictures that the adventure names, cut from the PDF, and the stamp of their book. Only a reviewer's folder needs them |
| `printed-units.json` | The scorecard's first step, stored: every printed unit of the book, with the book's stamp |
| `reasons.json` | Each note of `pack:check` and each finding of the text check that stays, with its reason. A `*` in a note stands for any words |

A pack here is named `<id>.json`, because `*.pack.json` is never committed.

**After a change of the book:** print it (`npm run pack:trial -- book`), then store its units again (`node scripts/pack-trial-key.mjs`, which needs PyMuPDF) and, after a change of its maps, the levels' squares (`node scripts/pack-trial-key.mjs levels`). Cut the pictures again too (`node scripts/pack-trial-key.mjs pictures`, which needs PyMuPDF and Pillow). `scripts/pack-trial-key.test.mjs` finds units from an older print, and checks each pack on them.

**After a change of a right pack:** `scripts/pack-trial-sheet.test.mjs` finds a line of the answer sheet that names something the packs no longer have. `scripts/pack-trial-faults.test.mjs` finds a planted fault whose right value is gone, or that a script now finds. Bring the line or the fault in line with the packs, then score the runs again: the built packs stay as they are.
