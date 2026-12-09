---
status: pending
milestone: speed loop "device copy + every tap at once" (the 10x of 9 Dec 2026), sitting A, 2026-12-09: open from the device, a slow refresh, something hidden since, the last campaign at start-up, taps shown at once (the GM's Next day included)
absorbed-into: `docs/09-new/claude-project-thread-z454sg.md` (the 09 lines); `docs/design/mockups/index.md` (page 80, `december/80-device-copy-sitting-a.html`, once approved). Not yet in 05, 06 or a spec: `/to-spec` writes the spec from this file
supersedes: pa-3's "memory only" for the campaign store, and the 2026-12-06 line "The campaign's data on the device stays in M9" (asked again because opens are still slow, as that line foresaw); pst-6's words (the pill's sentence) if dc-4 rules so; pa-4's and story 36's "Next turn and Undo wait for the database" if dc-3 rules so
---

# The device copy and every tap at once, sitting A, 9 December 2026

A design sitting in a project thread, Francis with Claude (Opus, as the loop's step 1). One question at a time, each on a decision card. The intent: `docs/intents/speed-device-copy-2026-12-09.md` (PR 872). The measurements: grimoire-notes `scratch/performance-2026-12-09/notes.md`. Every example here and on page 80 is invented.

## What was found before asking

- **Page 71 already draws most states.** A refused tap, a tap that waits, last content while fresh data arrives, no answer and access taken away are ruled (pst-1 to pst-14). Page 80 re-uses them and adds no new part.
- **"Every tap" is 229 commands** (`docs/generated/commands.md`). Three have a prediction today (`src/app/storePredictions.ts`). Each prediction is written by hand, because the database works out each command's result.
- **The GM's Scene is not on the store** (80 to 94 requests a tap). Next day at once on the GM's screen needs the clock and the lines it touches in a store slice of their own; the rest of the GM's Scene stays for its own loop.
- **Start-up under 1 s needs the speed batch's item 8** (the signed-in person read from the device). Today `auth/v1/user` costs 0.54 to 0.59 s before anything.
- **Opening the last campaign is half built:** a reload into a new version already returns to the place the person was (`keptPlace`, `src/app/SignedIn.tsx`, `placeOnReload.ts`).
- **No tablet is measured yet.** Every number is from the PC (WebKit). Each screen ticket carries its own timed step (the performance retro's rule).

## Rulings

- 2026-12-09 — [perm] dc-1: the campaign store gets a copy on the device's disk, and it shows at once on every open, before the server's check; anything hidden since (a reveal taken back, a removed member) goes silently when the first refresh answers, with no mark (pst-5, pst-8). A named exception to hard rule 5: "the device copy shows what this person was last sent, until the first refresh". The copy holds only what the database sent this person; sign-out or another person signing in deletes it, as the setting rules' copy is deleted. Frames 80-A1, A3a, A3b — Francis, card, "Show at once"; checking first would cost 0.5 to 1 s on every open, the 10x

## Questions still open (asked one at a time)

- ⚑ dc-2: which taps this loop shows at once (the table's taps first, or all 229).
- ⚑ dc-3: the GM's Next day (and Next turn) shows the new day at once, its consequences following with the waiting tag (frames 80-C1 to C4).
- ⚑ dc-4: the "Catching up…" pill's sentence while refreshing from the copy (frame 80-A2t).
- ⚑ dc-5: start-up goes straight into the last campaign (frame 80-B1).
