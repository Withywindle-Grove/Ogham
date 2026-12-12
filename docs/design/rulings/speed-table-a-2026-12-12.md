---
status: pending
milestone: December first play (the speed loop "fast at the table": sitting A)
absorbed-into: none yet
supersedes: nothing. The device copy rulings (dc-1 to dc-5, `device-copy-a-2026-12-09.md`) stand
---

# The speed loop "fast at the table", sitting A (2026-12-12)

Intent: [`docs/intents/speed-table-2026-12-12.md`](../../intents/speed-table-2026-12-12.md). Plan and findings: grimoire-notes `scratch/speed-next/plan-2026-12-12.md` (branch `claude/project-thread-x9ic8a`). Mockup: page 90, [`december/90-speed-table-sitting-a.html`](../mockups/december/90-speed-table-sitting-a.html), drawn on the real screen. Francis answered on cards, one at a time, and in words.

## Rulings

| Id | Ruling | Francis |
|---|---|---|
| spd-0 | **The direction: the device holds the campaign, built in stages that each merge alone.** Screens draw from the device's copy; each tap shows at once; a change reaches the others with its content; the GM's Scene opens from one read. The bigger database (spend) is held until the other changes are made; the game of Sunday 20 December is the live measure, with as much on `main` as can be done by then | "I like the plan but we hold the db spend item till the other changes are made. We can measure during the game next Sunday the 20th"; "We'll get as much done as we can by then." |
| spd-1 | **Hard rule 5 for pushed changes.** A private channel per person, authorised by database policies, counts as "the database enforces it". Each device listens on its own channel; database policies decide which changed rows go to it, as they decide reads today. A security review checks it before it merges | Card: "Yes, database policies decide" |
| spd-2 | **Speed budgets that fail a build.** A tap shows in 0.1 s or less; another person's change in 0.5 s or less; an open after the first in 0.3 s or less. The test run adds a fixed delay to each request, so a chain of waits shows as time | Card: "Tap 0.1 s, others 0.5 s, open 0.3 s" |
| spd-3 | **Which taps show at once first.** The encounter card's taps and the reveals (Show players, an item told, a place shown) first. The other taps of the GM's Scene follow in the next stage; the rest of the app after that | Card: "Encounters and reveals first" |
| spd-4 | **A reveal arrives in place, with a soft glow.** It shows where it belongs, with the Selected fill and ring fading over 450 ms, once, when it first reaches the device. No toast. Reduced motion: the fill and ring for 1 s, then gone at once. The GM's own screen does not glow (page 90) | Card: "In place, brief glow" |
| spd-5 | **Order: the GM's Scene from one read first, then the trial of a pushed change.** The trial (one reveal pushed with its words to seven devices, timed) starts once the GM's Scene from one read is merged | Card: "GM's Scene first, trial next" |
| spd-6 | **ST2 fixes the real cost of a found item.** A change to known items no longer makes every device download every pack again; the rules read sends the newly known item entries the person may read, and players' item lists show a found item at once. One database function changed, on the PC. (The first cause, players forgetting their rules on an item told, was wrong: #1199's stop report.) | Card: "Yes: fix the re-download (PC)", 05:05 UTC |

## Technical (Claude's, logged for the spec)

- Stage 0a, the GM's doubled reads after the device copy merge: built in its own thread (no visible change).
- Stage 1: the GM's Scene from one read is data and logic only; nothing a person sees changes.
- #886 (open from the device copy) is built from its own spec (`docs/specs/device-copy.md`), page 80.

## Approvals

- Page 90: approved by Francis on 2026-12-12 at 04:51 UTC ("Approved"), tablet and PC. The phone frame (90-P) is Claude's to approve (Francis, 2026-12-03), after the audit at 375 on the page.
