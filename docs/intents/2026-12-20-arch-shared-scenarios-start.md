# Intent: the shared scenarios, started with hidden data

Author: architecture pass 6, from Francis's rulings · Date: 2026-12-20 · Status: done (pull request 1534); accepted (ap6-1, ap6-2, ap6-9; Francis: "Go with your choices", "Yes to each")
Source: the architecture review of 20 Dec 2026 (grimoire-notes `scratch/architecture-review-2026-12-20/architecture-review.html`, candidates 2 and 4). Ogham `main` at 5050f8e5. Ruling already in force: arch3-1 (`docs/intents/2026-12-06-arch-shared-scenarios.md`), held by ap5-15 until this pass.

## Francis's words

- Q1: "Go with your choices": build the shared scenarios, hidden-data rules first.
- Q4: the test-scene builder goes inside this loop.
- Q7: "Yes to each": the real-database run goes in the existing database job.

## Problem

The stand-in database (`src/testing/fakeDb.ts`, 8,763 lines on 20 Dec; called by about 440 test files) writes every database rule a second time. Since ap5-15 (11 Dec), 12 faults came from the two acting differently (`docs/health/fakedb-drift.md`); 4 were hidden-data rules (hard rule 5), where a screen test passed on data the real database hides. Only 4 case tables run on both sides today (`permissionCases`, `placeTypeCases`, `renamedChoiceCases`, `optionDefaultCases`). Test scenes write raw table rows (about 1,450 pushes in 354 test files), so one column change edits hundreds of files.

## Outcome

- A scenario is written once: given rows, a command or a read as one user, the rows and log lines expected. One runner runs it on the stand-in (in `npm test`) and on the real database (in the database job).
- Given rows go through one typed builder with defaults (campaign, character, item, place, status). The builder writes to the stand-in or to the real database.
- The first scenarios are the hidden-data rules of the drift lines: a secret condition's status line, a hidden line's earlier lines (`private.gm_only_event`), a patch naming a secret condition, a file's visibility, an unidentified item's face.
- Where a scenario fails on the stand-in, the stand-in is fixed in the same ticket, in a part split out beside its module (arch3-1's split, only where touched).

## Touches

- `src/testing/fakeDb.ts` and its new parts; a new scenario folder and runner.
- `supabase/tests/` (`world.ts`) for the real-database adapter.
- `.github/workflows/check.yml` only if the database job needs a path added.
- `src/testing/layoutHarness.tsx` only where a scene moves onto the builder.

## Constraints

- No player or GM can see the change; no stored data changes; no migration.
- No new dependency (hard rule 9).
- The real-database run stays inside the existing database job (ap6-9).
- No sweep: older tests move onto the builder and the scenarios when touched.

## Out of scope

- Replacing the stand-in with a local database in app tests.
- Moving every test to the builder at once.

## Open questions

- none.

## Links (filled in later)

Ruling: `docs/design/rulings/arch-pass-6-2026-12-20.md` (ap6-1, ap6-2, ap6-9) · Spec: `docs/specs/shared-scenarios.md` · Pull request: — · Status report: —
