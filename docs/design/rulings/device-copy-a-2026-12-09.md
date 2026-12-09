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

- 2026-12-09 — [core] dc-2: this loop shows at once the taps used most in play, about 30 (hit points, items, coin, Next turn, Next day, light, camp, rests and the like; the spec lists them); every other command keeps today's wait and follows in a later loop. Each prediction lives in its command, once (hard rule 3, pa-4) — Francis, card, "The table's taps first"; each of the 229 commands needs its own prediction written by hand
- 2026-12-09 — [expedition] dc-3: Next day and Next turn (the mode's main advance, any step) show the new time at once, with the toast and Undo; the lines the database works out (light, camp, rations, rests) keep their values until it answers, and after 1 s each gets the waiting tag (pst-2); no answer or a refusal puts the time back with the fade and the error toast (pst-1, pst-8, pst-9). On the GM's screen this needs the clock and those lines in a store slice of their own; the rest of the GM's Scene stays for its own loop. Supersedes pa-4's and story 36's "Next turn and Undo wait for the database" for the advance; Undo of the advance shows at once the same way. Frames 80-C1 to C4, P3 — Francis, card, "New time at once"; the GM's most frequent tap took 1.4 to 1.9 s
- 2026-12-09 — [words] dc-4: the "Catching up…" pill's sentence, tapped, reads "Showing what this device saw last time. Fresh values are on the way." everywhere the pill shows; no date or age. Supersedes pst-6's words (the store was in memory only then). Frames 80-A2t, P1t — Francis, card, "…saw last time"; with the device copy the values can be from an earlier session
- 2026-12-09 — [ui] dc-5: start-up opens straight into the campaign and tab the person was on last, from the device copy (dc-1), with no stop on Your campaigns; the way to the list stays where it is built (the campaign's name at the top left on a tablet, ≡ on a phone). As the reload into a new version already does (`keptPlace`, `src/app/SignedIn.tsx`), for every start. A campaign gone since empties as pst-5 draws it (frame 71-E2); signed out, or another person signed in, opens Your campaigns. Frame 80-B1 — Francis, card, "Straight in"; a tap and about 1 s less at every start

## Speed targets (the performance retro's rule, checked before sitting B)

Page 80, "Speed check", holds each target with its path and numbers. In short: an open after the first under 0.3 s (reachable on the PC; a tablet not yet measured); start-up to the last campaign under 1 s only after the speed batch's item 8; each of the table's taps under 0.1 s; the GM's Next day under 0.1 s with a GM clock slice; the first open on a device and others' changes are not targets of this loop. Each screen ticket carries its own timed step in the kit and its line in `scripts/perf-count.mjs`.

## Critique findings

On page 80, "Findings": 1 and 3 go to the spec (a tap on the copy carries the value's version; predict the lines the device can work out); 2 and 5 stay notes; 4 is dc-4.

## Left open

- Nothing. Page 80 approved 2026-12-09: the tablet by Francis ("Approve as drawn"), the phone by Claude (audited on the page, no blocking issue). Next: Francis types `/to-spec`.
