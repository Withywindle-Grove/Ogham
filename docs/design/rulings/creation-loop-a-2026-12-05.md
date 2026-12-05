---
status: pending
milestone: the character creation loop, sitting A (cl-1 to cl-10): creation reads the rebuilt setting and its supplement as one set of rules
absorbed-into: `docs/09-new/creation-loop-a.md` (the 09 lines); `docs/07-content-packs.md` (cl-5's kit row field); `docs/11-modelling-gaps.md` (G-50, G-61, G-94, G-142, G-257, G-258, G-263 statuses); `docs/08-roadmap.md` (Later / maybe: cl-8). cl-11 to cl-16 in the same 09 file and in page 63's notes; `docs/design/mockups/index.md` (page 63 approved). Not yet absorbed: 05, 06 and the rest of 07, which the spec `docs/specs/creation-loop.md` carries (its Docs line)
supersedes: none whole. cl-4 moves a5-6's pick (`m5c-magic-area-5-2026-11-05.md`) from the Class step to the top of the first spells step; the rest of a5-6 stands
---

# Character creation loop: sitting A, 5 December 2026

Compiled by the designer as a studio worker from the driver's grill-me sitting with Francis (5 Dec 2026). His answers are quoted exactly from the sitting's record; the intent is `docs/intents/creation-loop-2026-12-05.md`. Nothing here is decided by the designer: where Francis did not say, it is under Assumptions or Left open.

**Mockup:** `docs/design/mockups/december/63-creation-loop-sitting-a.html` (page 63: the spell-list pick, a kit's notes on Gear, a capped score's "i"; tablet landscape first, then PC, then the phone), with the critique's findings beside it. **Approved with fixes, 2026-12-05** (cl-16): Francis the tablet drawings, the PC frame with them as the same column; the phone frames Claude's, after the strip's 8 px fix.

**Order of work** (Francis: "starting with a grill me session for what functionality is included and what goes to the parking lot"; then "Yes" to the summary): cl-1 first, then cl-2 to cl-7 in this order.

## cl-1. The lifted kindred limits, the supplement's kindreds, and the Human's follow-up option (first priority)

Francis: "First priority including the human racial adjustment follow up rule"; on the shape, "Yes". On #596 (4 Dec): "follow-up option only if first rule is "on" by default follow up is "on"".

**A — Builder.** No new format (Q9). (1) The setting's races carry `byOption: { "<lift option>=on": { "classMaxLevels": {} } }` (07, races: an empty table means no class limits; bq2-1: a race's `byOption` may change any field). Creation's class offer and the level cap read the race **after** its `byOption` is merged. (2) A supplement's kindred carries the same lift under the cross-pack key of ZS-T3, `"<setting pack id>:<lift option>=on"`, read against the setting's stored choice. (3) The Human's optional abilities become a follow-up option with `requires: { "<lift option>": "on" }` and `default: "on"`; the Human's `optionalAbilities.whenOption` names the follow-up.

**B — Critic.**
1. *A hidden option reads its default* (07, options: "otherwise it's hidden and uses its default"; the reader's test `optionRequires.test.ts`). With the lift off, the follow-up is hidden and reads "on", so the Human's abilities would apply with the lift **off**: the opposite of what Francis asked.
2. The lift may reach a class's own `raceMaxLevels` (pg-2) too: a class that names a kindred's limit keeps it after the lift unless the merge is read in the right order.
3. A supplement kindred's cross-pack key names a pack id: if the campaign stacks a different setting, the key matches nothing and the kindred keeps its limits, silently.
4. The level cap is read at level-up too. Creation-only scope (Q1) must not leave the cap lifted at creation and closed at level-up.

**Synthesis (the proposal for the spec).**
- The lift: as A (1) and (2). The class offer **and** the level cap read the race as merged, wherever they are read (creation's offer; level-up's cap and the "Fixed level" stepper's cap): one reader, so the cap cannot disagree with the offer. This is reading, not a level-up feature, so it stays in this loop.
- A class's `raceMaxLevels` merged in (pg-2) is applied **before** the race's `byOption`, so a lifted race's empty table wins. To confirm against the code at the spec (technical).
- The follow-up: the Human's `optionalAbilities` sits **inside** the Human's `byOption` for the lift, `{ "<lift option>=on": { "optionalAbilities": { "whenOption": "<follow-up>=on", … } } }`, so with the lift off the Human has no optional abilities whatever the hidden follow-up reads. Existing shapes only; the app's work is to merge `byOption` before it reads `optionalAbilities` (`raceOptions.ts`). The follow-up option itself: `requires` on the lift, `default: "on"`, as A (3). Technical: Claude's (no one sees the difference); the pack carries it in its next setting pass.
- A cross-pack key naming a pack the campaign does not have changes nothing, and `pack:check --stack` already resolves the key; no screen warns (Assumption 1).

**Docs to update:** 07 (races: the offer and the cap read the merged race; ZS-T3's "not read yet" becomes read; options: the follow-up example nested in the race's `byOption`); 05 (Characters, creation: the class offer); 11 G-94 (this loop). 09: the cl-1 line in `docs/09-new/creation-loop-a.md`.

## cl-2. A supplement's class, kindred or kindred class in the setting's list (G-257, ZS-S4)

Francis (Q2, with cl-3): "In".

The class, Kindred and kindred-class pick lists read a `group` that names a required pack's pick-many group (ZS-S4): one list of each kind, the supplement's members among the setting's, alphabetical as cs-38 already orders them, each with its "From <pack>" line. The scripted pass that moves a supplement's own groups into the setting's (ZS-S4's interim) runs once the app reads them; it is pack work, not this loop's build.

**Docs to update:** 07 (ZS-S4's "not read yet"); 05 (Order on Kindred and Class: a required pack's group); 11 G-257 (this loop). 09: the cl-2 line in `docs/09-new/creation-loop-a.md`.

## cl-3. A patch into a list of another pack (G-258, ZS-T1)

Francis (Q2): "In".

The stack's patch applier reads ZS-T1's three forms: a member step by `id` or `name` (set only), `append` and `remove`, and a set that creates a missing section holding lists. A member it cannot find is named on the import preview and by `pack:check --stack`, and the patch is not applied (never guessed). No screen of its own: what changes shows on the entries it changes.

**Docs to update:** 07 (ZS-T1's "not read yet"); 11 G-258 (this loop). 09: the cl-3 line in `docs/09-new/creation-loop-a.md`.

## cl-4. The spell list picked at the top of the first spells step (G-142, a5-6)

Francis (Q4): "In". Where (Q11, A: the top of the first spells step, the spells follow it; changeable until the character is made, then fixed): "A".

**A — Builder.** A class whose `spellcasting.listId` is a list: its first spells step opens with the pick, one row a list (the list's name, its `blurb` or the first spells' level), Pick → Picked ✓; the spells below it come from the list picked; nothing below shows until a list is picked. Changing the pick clears the spells picked from the other list, with Undo. After the character is made, the list is fixed.

**B — Critic.**
1. a5-6 put the pick on the **Class** step, and the GM's approval card shows it as a choice the GM confirms. Moving it must not lose the GM's confirmation.
2. A caster whose `fromLevel` is above 1 has `firstSpells: { given: [], note }`, and the step is skipped (cr-13): its list would never be picked.
3. "Made" is ambiguous: sent to the GM, or approved? A sent-back character reopens on the review.
4. Nothing below the pick until a list is picked leaves an empty step; the foot must say what is missing, not grey Next.

**Synthesis.** As A, with: the GM's approval card keeps a5-6's confirmation (unchanged); "made" read as approved by the GM (before that the review's Change reopens the step, a sent-back character included); after approval the list is fixed, and nothing in this loop changes it. Until a list is picked the step shows the pick alone and the foot reads "Pick a spell list first"; Next answers the same in a pop-up (never disabled). Changing the list with spells already picked from the other drops them at once, with the toast "<List> picked. 2 spells from <other list> put back." and Undo. A caster whose step would be skipped: the step shows with the list pick alone (cl-13). The toast names the one spell put back (cl-12).

**Docs to update:** 05 (Steps: first spells); 06 (the first spells step: the list pick at its top); 07 (a5-6's line: "picked at creation" now says where); 11 G-142 (this loop). 09: the cl-4 line in `docs/09-new/creation-loop-a.md`.

## cl-5. A kit's notes on the Gear step; a kit row marked as the pack's own

Francis (Q5): "In" (both parts). What the mark does (Q10, B: data only, the checker and reviewers read it): "B".

- **The notes.** A kit's `notes` show on the Gear step as well as in the rules browser: in the kit's entry (its ⓘ), as a paragraph after About; and, once the kit is taken, under its row (frame 63-B). Both places, ruled (cl-14).
- **The mark** (named here, 07's line written): **`added: true`** on a line of a kit's `items`, or of a roll row's `items`: a line the pack wrote where the book prints none. The same word and shape as a route's `added` (lb-21): a plain `true`, left out on a printed line. No screen reads it; the app takes the line as any other. `pack:check` counts and lists a kit's added lines, and notes an `added` that is not `true`; reviewers read the list.

**Docs to update:** 07 (startingKits: `added`, written now; *What the app does with it*: the notes on Gear, for the spec); `pack-checker.md` (the count and the note, with the checker's build); 06 (the Gear step's kit row, after the mockup's approval). 09: the cl-5 line in `docs/09-new/creation-loop-a.md`.

## cl-6. A plain class in the "class is the race" method gets no kindred-only lists

Francis (Q6): "In".

In the "class is the race" method a plain class (one with no `race`) has no kindred, so a sheet field or trait list limited by `forRaces` (G-105) is **not** offered to it: no kindred matches none. A kindred class (with `race`) is offered the lists its kindred's `forRaces` names, as today. A bug fix with its test; no screen changes beyond the lists that stop showing.

**Docs to update:** 07 (`forRaces`: a character with no kindred matches none); 05 (creation, the method's line). 09: the cl-6 line in `docs/09-new/creation-loop-a.md`.

## cl-7. Scores capped at the setting's range after the kindred's changes

Francis (Q7, with AC by level parked): "In". How (Q12, A: the score stops at the limit, the score's "i" says the race modifier was held): "A".

At creation, a kindred's `abilityModifiers` (and an option's, through `byOption`) never take a score past the setting's own lowest or highest: the same range the Scores step refuses beyond (caf, "the setting's own numbers, never the app's"). The score stops at the limit. Where the score shows after the kindred's changes (the scores strip on Kindred and Class, the Adjust tiles, the review) it reads the capped value, and **the score's "i" pop-up** adds one line: "Capped at 18. Your kindred's +2 would take your 17 past 18, your setting's highest score." (frame 63-C; the word is cl-15's). The rolled score stays the record ("18 (rolled 17)" on the review). On the strip, a capped score's entry says "capped" and is the tap to that pop-up (cl-11).

**Docs to update:** 05 (Ability adjustments: the hold); 06 (Scores strip: the capped entry; the score's pop-up line). 09: the cl-7 line in `docs/09-new/creation-loop-a.md`.

## cl-8. The parking lot

Francis (Q1): "Level up comes after the reset". (Q8): "Parking lot". (Q7): AC by level to the player tab loop, read as the recommendation accepted.

| Item | Goes to |
|---|---|
| Trait picks at later levels (G-263) and a patron's garb tiers at level-up (#596 item 24) | A level-up loop after the 10 Dec reset |
| A kindred at the classless starting level (ZS-F16; G-50) | Its own loop |
| AC by level (`progression[].armourClass`; G-61) | A player tab loop |

**Docs to update:** 08 (Later / maybe); 11 G-50, G-61, G-263. 09: the cl-8 line in `docs/09-new/creation-loop-a.md`.

## cl-9. No walk on the TEST bench before the spec

Francis (Q13): "No". The spec is written from these rulings and the code; cl-1, cl-2, cl-3, cl-6 and cl-7 are confirmed by their tests and at sitting C.

**Docs to update:** none. 09: the cl-9 line in `docs/09-new/creation-loop-a.md`.

## cl-10. One mockup page, three drawings

Francis (Q14): "A" (the driver read it as yes and told him so). Page 63 draws the spell-list pick (cl-4), a kit's notes on Gear (cl-5) and a capped score's "i" (cl-7). Everything else in this loop is approved from pictures of the real screen at sitting C.

**Docs to update:** `design/mockups/index.md` (page 63's rows). 09: the cl-10 line in `docs/09-new/creation-loop-a.md`.

## Assumptions (the designer's, for Francis to correct)
1. A supplement kindred's cross-pack key that names a pack the campaign lacks changes nothing, with no warning on screen (the checker names it).
2. "Changeable until the character is made" means until the GM approves it.
3. A capped score's entry on the scores strip opens the score's pop-up: ruled, cl-11.

## Left open
- The two questions left open here (a caster whose first spells step is skipped; a kit's notes in one place or two) are ruled: cl-13 and cl-14.
- ◈ The wording of the capped line beyond its lead "Capped at 18." is the voice guide's; the drawing's words are a draft.

## Ruled at sitting A on page 63 (5 Dec, through the driver)

The driver put the critique's findings and the two ⚑ to Francis with page 63 in front of him; his words are quoted from the sitting's record.

| Id | Question | Ruling | His words |
|---|---|---|---|
| cl-11 | Critique 4: how a capped score's words are reached from the scores strip, which has no ⓘ | **A capped score's entry on the strip is the tap** that opens the score's pop-up, drawn as a control (a border). The other entries stay a reading line | The driver's fix (2), accepted with "Approve with fixes" |
| cl-12 | Critique 6: the toast after a list change names a count, not the spells | **One spell put back is named**: "Lamp lore picked. Mend the Net put back."; two or more keep the count ("… 2 spells from Marsh rites put back."). With Undo, as before. Page 63's A3 is not redrawn; the spec carries the words | The driver's fix (3), accepted with "Approve with fixes" |
| cl-13 | ⚑ 1: a caster with a choice of lists whose first spells step is skipped today (`fromLevel` above 1) | **The first spells step shows, with the list pick alone**, so the list is picked at creation; its foot and Next as in cl-4 | "Yes" |
| cl-14 | ⚑ 2 (critique 3): a kit's notes in the entry only, or in both places | **Both places**: the taken kit's card (led by "Note:", in ink) and its ⓘ entry (a labelled line after About) | "Yes" |
| cl-15 | Critique 5: the word for a score stopped at the setting's limit ("held", "capped", "at the limit") | **"capped"**: the strip says "capped", the pop-up's line leads "Capped at 18.", the strip entry's label "Might 18, capped: read why" | "Capped" |
| cl-16 | Page 63, with the fixes | **Approved with fixes, 2026-12-05.** Francis: the tablet drawings (A, B, C). The PC frame (63-A4) is the same centred column and goes with them. The phone frames are Claude's, approved after the fix: 8 px between the strip's wrapped lines when an entry is a tap. Drawn fixes: "Step 3 of 11" on the Kindred step (C1 to C5), the word "capped", the 8 px | "Approve with fixes" |

**Docs to update:** `design/mockups/index.md` (page 63 and its pictures approved; C's pictures renamed "capped"); page 63's notes; 05 and 06 through the spec (cl-11, cl-12, cl-13, cl-14, cl-15: the Scores strip's capped entry and its 8 px, the first spells step, the Gear kit row, the voice guide's "capped"). 09: the cl-11 to cl-16 lines in `docs/09-new/creation-loop-a.md`.
