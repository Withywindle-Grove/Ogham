---
status: built, merged 2026-12-11 (PR #925). Written 2026-12-09 from the `/to-spec` step (Francis typed it in the sitting's thread, 16:02 UTC). No interview: everything below was ruled at sitting A. The test seams agreed by Francis on 2026-12-09 ("Yes, the three seams"; Further Notes, "Seams"). Tickets #854 to #858 made 2026-12-09 (Francis, "File them"). Sitting B, 2026-12-09: the check's card also loses Message… (Francis, "Yes, same as the other card"; user story 34, ES3). Sitting B approved, 2026-12-09 16:33 UTC ("Approve and merge").
loop: encounter steps (loop 6 of Francis's order, 8 Dec; one spec)
parent: #853
rulings: docs/design/rulings/encounter-steps-a-2026-12-09.md (es-1 to es-5); 09 lines in docs/09-new/claude-project-thread-wmp66n.md. Earlier rulings read with them: enc-13, enc-14, enc-17, enc-23, SB-1, SB-3, SB-6 (encounter loop A); elb-5 (encounter loop B); fx2-18 to fx2-22 (Spread pages); cef-1 to cef-11 (the book format)
intents: the table feedback of 8 Dec, F-007 and F-009 to F-012 (notes repository, scratch/feedback/feedback-log.md)
mockups: december/78-encounter-steps-sitting-a.html, approved 2026-12-09 (Francis the tablet, "Approve as drawn", after his four comments; Claude the phone)
order: ET1 #854 (ES1), ET2 #855 (ES4) and ET5 #858 (ES3) at once; ET3 #856 (ES2, head and rules) after #854 and #855; ET4 #857 (ES2, Distance) after #854 and #856. Builds start after encounter loop B and fixes loop 2 are on `main`
migrations: none
---

# Spec: encounter steps (the counter and its rules, the distance when someone is surprised, the card)

The GM runs an encounter one sheet a step. Each sheet says where the GM is ("Encounter, stage 2 of 4"); the word "Encounter" opens the setting's whole encounter procedure in pages. The Distance sheet opens at the right average, a shorter one when anyone is surprised. The card that follows lists the results one a line, and its buttons are fewer. Every example is invented ("Fen Almanac", "Mother Sedge", "The Sunken Mill").

## Problem Statement

At the table (feedback of 8 Dec), the encounter's sheets read "An encounter, 2 of 4" and showed no rules: the GM had to open the book to know how surprise, distance or the reaction work. The Distance field opened empty and stepped by 1, where the book counts in tens and gives a shorter distance when a side is surprised. After the run, the card packed four results into one comma-separated line that was hard to scan, and offered Message…, which nobody used, while Again sat apart from Done.

Part of this is pack data, not the app: the sheets already show a step's rule words and the field already opens at a roll's average (below, "What is already built"); no pack fills those fields yet. This spec builds what the app lacks.

## Solution

**The counter and its link** (es-3, es-4; 78-1, 78-2, 78-P1). Each sheet's head reads "Encounter, stage N of M" at its left, alone. The word "Encounter" is a link that opens the setting's encounter rules (below). ‹ Back leaves the head: from the second sheet on, it is a plain button at the foot's left, with Next, where the sheet has one, at the foot's right.

**The encounter rules** (es-3, es-5; 78-3, 78-P3). The link opens, over the sheet, a pop-up titled "Encounters": the setting's encounter procedure in the book format, in pages, with its source line ("From your setting's rules: Fen Almanac, pp. 40 to 41.") and Got it at the foot's right. Got it, ✕ or Escape return to the same sheet, its answer untouched. With no encounter rules in the setting, "Encounter" is plain words.

**The page chevrons** (es-5). Wherever pages show (this pop-up, a class's or a kindred's pages on the Player tab, creation's panel), the chevrons are round 44 px buttons in place of the tall box.

**The distance when someone is surprised** (es-1; 78-2, 78-P2). A setting may give each way of exploring a second distance roll for when a side is surprised. When this run's surprise answer has anyone surprised, the Distance field opens at that roll's average and steps by its multiplier, and the quiet line reads "The average of the roll when someone is surprised. Set it to what was rolled." Otherwise, as built.

**The step's words** (cef-1 to cef-11; 78-1, 78-2). A step's rule words read in the book format, and their source line in its words: "From your setting's rules: Fen Almanac, p. 41."

**The card** (es-2; 78-4, 78-5, 78-P4). After a run, the results show one a line: the step's plain name at the left (Surprise, Distance, Initiative, Reaction), the result at the right, the distance with its unit in full ("30 yards"). Message… is gone from the encounter cards. Again joins the buttons' row, beside Done.

## User Stories

**The counter**
1. As a GM, I want each encounter sheet to say "Encounter, stage 2 of 4", so that I know where I am in the encounter.
2. As a GM, I want M to count the steps the setting gives (or the app's four), so that the count matches what I will see.
3. As a GM, I want the counter at the head's left, alone, so that it reads first.
4. As a GM, I want ‹ Back at the foot's left from the second sheet on, so that the head stays clean and Back sits beside my other choices.
5. As a GM, I want Back to do what it does today (go back a step, undoing that step's answer), so that nothing I know changes but its place.
6. As a GM, I want the first sheet to have no Back, so that there is nothing that leads nowhere.

**The encounter rules**
7. As a GM, I want the word "Encounter" in the counter to open the setting's encounter rules, so that the whole procedure is a tap away.
8. As a GM, I want those rules in the book's format and in pages, so that they read like the book and fit the screen.
9. As a GM, I want the pages to hold the setting's encounter procedure and its encounter section, top pack first, so that I see what my books say.
10. As a GM, I want the source line under the pages, so that I can find the page in my book.
11. As a GM, I want Got it, ✕ and Escape to bring me back to the same sheet with my answer untouched, so that reading costs me nothing.
12. As a GM whose setting has no encounter rules, I want "Encounter" to be plain words, so that no link leads to an empty page.
13. As a GM on a phone, I want the rules as a sheet with the chevrons beside the page count, so that I can turn pages with my thumb.
14. As a screen-reader user, I want the link named "Encounter: read the encounter rules" and my focus back on it when the rules close, so that I don't lose my place.

**The page chevrons**
15. As a reader of any paged entry (a class, a kindred, the encounter rules), I want round chevron buttons, so that the pages look like the rest of the app.
16. As a reader, I want the chevrons to stay 44 px and keep their places empty past either end, so that nothing jumps.

**The distance**
17. As a GM, I want the Distance field to open at the average of the roll for how we are exploring, stepping by its multiplier, so that I rarely type (built; the packs give the roll).
18. As a GM, I want it to open at the shorter roll's average when anyone was surprised in this run, so that the number fits what happened.
19. As a GM, I want the quiet line to say which roll the number came from, so that I can trust it.
20. As a GM, I want the normal roll when nobody was surprised or the surprise step was skipped or comes later, so that the shorter roll is used only when it applies.
21. As a GM, I want going back and changing who is surprised to change the opening number, unless I already typed one, so that the field follows my answers.
22. As a GM whose setting gives no surprised roll, I want the field as built, so that nothing breaks.
23. As a pack writer, I want `pack:check` to note a surprised roll it can't read, and one without the normal roll beside it, so that I fix it before play.

**The step's words**
24. As a GM, I want each step's rule words in the book's format, so that they read like the book.
25. As a GM, I want the step's source line to read "From your setting's rules: <book>, p. N.", so that it matches every other entry.

**The card**
26. As a GM, I want the results one a line with the step's name beside each, so that I can read them at a glance.
27. As a GM, I want the distance with its unit in full, so that "30 yards" is not misread.
28. As a GM, I want a step I skipped left out of the list, so that the list holds only answers.
29. As a GM, I want a long result to wrap under its own column, so that the names stay lined up.
30. As a GM, I want the stat line on the Detail row when my pack gives one (built), so that the creature's numbers are at hand.
31. As a GM, I want no Message… on the encounter cards, so that the card holds only what I use.
32. As a GM, I want Again beside Done on one row, so that the card's choices sit together.
33. As a GM, I want Done to keep the accent once an answer stands (built), so that the next step is clear.
34. As a GM with a check's encounter card, I want Reveal… kept and the row to read Reveal…, Again, Done, so that the two encounter cards match.
35. As a GM, I want the page's own Message to stay, so that I can still tell the players something.
36. As a player, I want nothing on my screen to change, so that the GM's encounter stays the GM's.

## Implementation Decisions

**What is already built (no work)**
- A step's `text` and `source` show on its sheet (`EncounterRun`, `src/app/EncounterRun.tsx`), read from the merged `encounterSequence` (`encounterSequence`, `src/modules/expedition/encounterSequence.ts`).
- A mode's `distanceRoll` gives the Distance field's opening number and step (`distanceOf`, `readDistanceRoll`, `src/modules/expedition/encounterSequence.ts`); encounter loop B picks the mode by the party's Area while playing point to point (EB3, on the encounter loop B branch).
- The Detail row's stat line (`BookDetailRow`, `src/app/BookDetail.tsx`).
- The Spread pages pop-up (`SpreadPages`, `src/ui/SpreadPages.tsx`; pages by `pagesOf`, `src/modules/library/spreadPages.ts`).
- The GM reference's "Encounters" entries read `procedures.encounter`, then `encounter` (`COMBAT_SECTIONS`, `src/modules/library/gmReference.ts`).

**ES1. The readers (no screen)**
- The mode reader keeps `distanceRollSurprised` as written, beside `distanceRoll`.
- The distance numbers take the run's surprise answer: given "anyone surprised" (party, the other side, both) and a readable `distanceRollSurprised`, its average and multiplier, and a flag saying which roll it is; otherwise as built. The surprise answer reaches it from the run (the answer logged earlier in this run), never from storage outside the run.
- One reader gives the encounter rules for the campaign's rules sets: the blocks of `procedures.encounter` then `encounter`, top pack first, as the book format's blocks (sub-headings for a section's keys, paragraphs, lists), and their source line; nothing when no rules set has either. The GM reference's reading of the same sections is the model; one function serves both where the shapes allow.
- `pack:check`: a note for a `distanceRollSurprised` it can't read, and for one on a mode with no `distanceRoll` (beside the encounter loop's notes).
- 07: the field, in "An encounter's distance, by mode".

**ES2. The run's sheets** (mockup 78-1, 78-2, 78-5 A and B, 78-P1, 78-P2)
- The counter's words "Encounter, stage N of M"; "Encounter" a Link in text (44 px tall target, `aria-haspopup="dialog"`, named "Encounter: read the encounter rules") when the reader gives rules, else plain words. The pop-up's head takes a node for its counter, or the run draws its own; the builder picks the smaller change to `Dialog`.
- ‹ Back moves to the foot's left on the run's sheets only (es-4): a plain button, same handler as today's Back. The first sheet has none. Other pop-ups keep Close's step-back variant.
- The step's words take the book format (cef-1 to cef-11) and the source line cef-6's words.
- The Distance sheet: the numbers from ES1 with the run's surprise answer; the quiet line by which roll; after Back changes the surprise answer, the field re-opens at the new average unless touched.
- The rules pop-up: opened over the sheet (a pop-up from inside a sheet: its own `SheetScope`, as the root CLAUDE.md asks), the Spread pages with the reader's blocks, titled "Encounters", Got it at the foot; closing returns focus to the link.

**ES3. The card** (mockup 78-4, 78-5 C and D, 78-P4)
- The results as a list: the run's standing answers in the steps' order (the built rule of `resultsLine`, `src/modules/expedition/encounterResults.ts`), each with its step's plain name; the unit in full. The one-line form stays for the closing toast and the log (they are not changed).
- Message… leaves both encounter cards (`MetEncounterCard`, `src/app/EncounterMetCard.tsx`; the check's card in `src/app/EncounterWaiting.tsx`); their `onMessage` props and the Scene's wiring of them go.
- Again leaves the results line and joins the buttons' row (the met card: Again, Done; the check's card: Reveal…, Again, Done), no mark (enc-17), same handler.

**ES4. Round chevrons** (es-5; mockup 78-3, 78-P3)
- `SpreadPages`' chevrons: round 44 px (`--radius-pill`, the control's outline), at the sides on a tablet and the PC, in the foot on a phone. Every caller takes it: the Player tab's class and kindred pop-up (`SpreadEntry`, `src/app/SpreadEntry.tsx`), creation's panel (`GuidedCreation`, `src/app/GuidedCreation.tsx`), the encounter rules (ES2).
- 06's Spread pages and Components rows updated in the same pull request.

**Docs** (each ticket for its part): 05 (the run, the card), 06 (the run's head and foot; the card; Spread pages), 07 (`distanceRollSurprised`), `docs/pack-checker.md`.

## Testing Decisions

- A good test reads what a person sees or what a reader returns, never how it is built inside. Each test's purpose is written first as a plain sentence.
- **Seam 1, the readers** (pure; Vitest): the distance numbers with each surprise answer, no answer, an unreadable or missing surprised roll; the encounter rules reader with `procedures.encounter` only, `encounter` only, both, neither, two packs; the pack check's two notes. Prior art: `src/modules/expedition/encounterSequence.test.ts`, `scripts/pack-encounter-sequence.test.mjs`, `src/app/gmReference.test.tsx`.
- **Seam 3, the drawn screens** (Testing Library): the counter's words and link (and plain words with no rules); the rules pop-up opening and returning to the same sheet; Back at the foot, absent on the first sheet; the Distance field after "Party surprised", after Neither, after Back changes the answer; the card's list, a skipped step left out, no Message…, Again beside Done on both cards. Prior art: `src/app/encounterRun.test.tsx`, `src/app/encounterCard.test.tsx`, `src/app/meetAtPlace.test.tsx`.
- **Seam 4, the layout suite** (real browser): the run's sheets and the rules pop-up at 1180 and 375 px, light and dark; the card with a 45-letter name; the round chevrons on the class pages. Prior art: `tests/layout/encounterRun.spec.ts`, `tests/layout/encounterCard.spec.ts`, `tests/layout/fx2-spread-pages.spec.ts`. A changed picture is checked by eye before it is accepted.
- No database seam: no command, event or stored row changes.
- No real book's words, names or numbers in any test (hard rule 2).

## Out of Scope

- The packs' step words, distance rolls and stat blocks (Pack Creator: `encounterSequence`, `distanceRoll`, `distanceRollSurprised`, a person's `statBlockId`).
- Livelier answer buttons (F-007 part 4): the button-look sitting (F-008).
- Move on without its second step (F-013): the scene loop; see the rulings file for where encounter B's crossing line and lock question must go then.
- The Reaction step's own layout, players' screens, the log's and the toast's words.
- Any migration or command.

## Further Notes

**Seams** (agreed by Francis on 2026-12-09: "Yes, the three seams"): three, the same as encounter loops A and B less the database one: seam 1 the readers, seam 3 the drawn screens, seam 4 the real-browser layout suite. No new seam.

**Order.** ES1 first. ES2 and ES3 share no file with each other; ES4 shares `SpreadPages` with ES2's pop-up, so ES4 goes before ES2 or with it. Builds start after encounter loop B merges (it changes `distanceOf`'s mode, EB3) and after fixes loop 2 is on `main`.

**Fragile.** The counter as a link inside `Dialog`'s head is the one change to a shared part; the builder keeps other pop-ups' heads unchanged and says so in its status.

**Tickets** (sub-issues of #853, native blocked-by, made 2026-12-09):

| Ticket | Builds | Blocked by | Frames |
|---|---|---|---|
| ET1 #854 | ES1, the readers | none | none: data and logic only |
| ET2 #855 | ES4, round chevrons | none | 78-3, 78-P3 (the chevrons) |
| ET3 #856 | ES2, the head, Back, words, rules link | #854, #855 | 78-1, 78-3, 78-5 A, 78-P1, 78-P3 |
| ET4 #857 | ES2, the Distance sheet | #854, #856 | 78-2, 78-5 B, 78-P2 |
| ET5 #858 | ES3, the card | none | 78-4, 78-5 C and D, 78-P4 |
