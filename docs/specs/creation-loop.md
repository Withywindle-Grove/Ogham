---
status: built, merged 2026-12-06 (PR #615). Written by the designer from Francis's `/to-spec` of 2026-12-05 (the creation loop, step 2; no interview, everything ruled at sitting A); sitting B held 2026-12-05. The test seams, as Francis agreed them on 2026-12-05 ("Yes"): seam 1 the campaign's rules as the app reads them (the setting reader), for cl-1, cl-2 and cl-3; seam 2 the creation steps rendered in tests, for cl-4, cl-5, cl-6 and cl-7; seam 3 the real-browser layout suite against page 63's frames, at 1180 × 820 and 375, light and dark, Playwright at most `--workers=2`
loop: the character creation loop (one spec)
rulings: docs/design/rulings/creation-loop-a-2026-12-05.md (cl-1 to cl-16; cl-8 the parking lot, cl-9 and cl-10 process); sitting B, 2026-12-05 (cl-17 the gate of a joining member, cl-18 the approval card's line; in this spec, no ruling file of their own); 09 lines in docs/09-new/creation-loop-a.md. Earlier rulings read with them: a5-6 (`m5c-magic-area-5-2026-11-05.md`, the list pick, moved by cl-4), cs-38 (the order on Kindred and Class), caf (the Scores step's refusal), pg-2 (a class's `raceMaxLevels`), bq2-1 and of-12 (`byOption`), of-14, pf-19 and F3 (patches), ZS-S4, ZS-T1 and ZS-T3 (07, Format additions from the zine rebuild), lb-21 (a route's `added`)
intents: docs/intents/creation-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/63-creation-loop-sitting-a.html, frames 63-A1 to 63-A6 (the spell-list pick), 63-B1 to 63-B4 (a kit's notes on Gear), 63-C1 to 63-C5 (a capped score); approved with fixes 2026-12-05 (cl-16): Francis the tablet frames and the PC frame 63-A4, Claude the phone frames after the strip's 8 px fix. Everything else in this loop is approved from pictures of the real screen at sitting C (cl-10)
order: cl-1 first, then cl-2 to cl-7 in that order (cl-8 parked). Builds on `main` as it stands; no other spec must merge first
estimate: 9 / 12 / 18 builder turns, low / likely / high, before review rounds (7 tickets expected)
---

# Spec: the character creation loop

A player makes a character from the setting and its supplements as one set of rules. Today the app misses seven of them. This spec makes the app read them: the setting's switch that lifts the kindreds' class and level limits (and the Human's follow-up option), a supplement's classes and kindreds in the setting's own lists, a supplement's changes to the setting's lists, the spell list picked at the top of the first spells step, a kit's notes on the Gear step, no kindred-only lists for a plain class, and scores that stop at the setting's limits and say "capped". Creation only: nothing at level-up. Every example is invented ("Fen Rules" the setting, "The Reed Zine" a supplement that requires it).

## Problem Statement

**The lifted limits stop at the setting.** A setting may have a switch that lifts the kindreds' class and level limits. Creation's class offer and the level cap may not read a race as the switch changes it everywhere, and a supplement's kindred cannot follow the setting's switch at all: the key it would use (`"fen-rules:lift-kindred-limits=on"`) is misread today, so the kindred keeps its limits.

**The Human's optional abilities ignore the lift.** They belong only to games with the lift on. A follow-up option that is hidden reads its default, so a plain follow-up would apply them with the lift off.

**A supplement's classes and kindreds sit apart.** A supplement's Lantern Warden is in a list of its own, not in the setting's list of classes; the player and the GM meet two lists of one kind.

**A supplement's changes to the setting's lists stay words.** "Lantern Wardens may also use the reed spear" can't be written as a change today: the patch applier refuses any change that touches a list.

**A class with a choice of spell lists gets no class spells.** Its first spells step has nothing to offer, and a caster whose step is skipped never picks a list.

**A kit's notes are only in the rules browser.** "If your class can't use a spear, take a bog sling in its place" is missing where the kit is taken.

**A plain class may be offered lists meant for some kindreds only** (reported, not yet reproduced; see cl-6).

**A kindred's changes can push a score past the setting's range.** A 17 with +2 becomes 19 where the setting's highest is 18, and every table read from it breaks.

## Solution

**The lift, read once** (cl-1). The setting's races carry the lift in their own `byOption` (an empty `classMaxLevels` means no class limits). The class offer, the "May not be…" and "Level cap" lines, and the level cap wherever it is read (creation's offer; level-up's cap; the "Fixed level" stepper's cap) all read the race as its `byOption` merges it: one reader, so the cap never disagrees with the offer. A supplement's kindred follows the setting's switch through the cross-pack key. The Human's optional abilities sit inside the Human's `byOption` for the lift, so with the lift off they are not there, whatever the hidden follow-up reads.

**One list of each kind** (cl-2). A supplement's class, kindred or kindred class whose `group` names the setting's pick-many group sits in the setting's list: alphabetical with the rest (cs-38), with its "From The Reed Zine" line.

**A patch into a list** (cl-3). The stack's patch applier reads the three list forms: a member named by `id` or `name` (set only), `append` and `remove`, and a set that creates a missing section holding lists. A member it cannot find is named on the import preview and by `pack:check --stack`, and that change is not made: never guessed.

**The spell list at the top of the first spells step** (cl-4, cl-12, cl-13; 63-A). "Your spell list", one Pick row a list (its ⓘ, its name, its blurb, "14 spells at level 1"). Until a list is picked the step holds the pick alone and one quiet line, "The spells follow once a list is picked."; the foot says "Pick a spell list first", and Next answers the same in a pop-up (never disabled). Picked, the spells of that list follow as the step is built today. Changing the list puts back the spells picked from the other at once, with Undo: "Lamp lore picked. Mend the Net put back." (one spell named), "Lamp lore picked. 2 spells from Marsh rites put back." (two or more). Changeable until the GM approves the character, then fixed. A caster whose step is skipped today gets the step with the list pick alone. The GM's approval card shows the list as a choice the GM confirms (a5-6).

**A kit's notes on Gear** (cl-5, cl-14; 63-B). In the kit's ⓘ entry, a "Note" line after About; under a taken kit's row, "Note: …" in ink. A kit line the pack wrote where the book prints none carries `added: true`: no screen reads it, `pack:check` counts and lists it.

**No kindred-only lists for a plain class** (cl-6). In the "class is the race" method a class with no `race` has no kindred: a list limited by `forRaces` is not offered to it.

**Capped scores** (cl-7, cl-11, cl-15; 63-C). A kindred's score changes (and an option's) never take a score past the setting's own lowest or highest. The score stops there. The scores strip on Kindred and Class says "MGT 17 → 18 stone kin +2, capped", and that entry is a tap (with a border) opening the score's pop-up, which adds one line: "Capped at 18. Your kindred's +2 would take your 17 past 18, your setting's highest score." The review keeps the roll: "18 (rolled 17)".

## User Stories

**The lifted limits (cl-1)**
1. As a GM, I want the setting's switch that lifts the kindreds' limits to open every class to every kindred at creation, so that the table plays the rule it chose.
2. As a player, I want a kindred's "May not be…" line gone when the lift is on, so that the Class step doesn't warn me about a limit my table doesn't play.
3. As a player, I want the "Level cap" line to read the lifted race, so that the cap I see matches the class offer.
4. As a GM, I want level-up's cap and the "Fixed level" stepper to read the same lifted race, so that a character made under the lift isn't capped later by a different reading.
5. As a GM, I want a supplement's kindred to follow the setting's lift, so that one switch lifts the limits of every kindred in the stack.
6. As a GM, I want a supplement kindred naming a pack the campaign doesn't have to change nothing, so that an unknown key never breaks creation.
7. As a GM, I want a class that names a kindred's limit (`raceMaxLevels`) to lose it under the lift too, so that a lifted kindred is never limited by the back door.
8. As a GM, I want the Human's optional abilities offered only while the lift is on, so that they never apply to a game without it.
9. As a GM, I want the Human's follow-up option on by default once the lift is on, so that the book's suggestion is what I get unless I change it.
10. As a GM, I want the follow-up hidden on the Rules tab while the lift is off, so that I don't see a choice that does nothing.
11. As a GM, I want my follow-up choice kept when I switch the lift off and on again, so that nothing I chose is lost.

**One list of each kind (cl-2)**
12. As a player, I want a supplement's classes in the setting's list of classes, alphabetical with the rest, so that I meet one list, not one per pack.
13. As a player, I want a supplement's kindreds in the setting's list of kindreds, so that I choose my people from one list.
14. As a player in the "class is the race" method, I want a supplement's kindred classes in the setting's list, so that the method reads as one list.
15. As a player, I want each supplement row to say "From The Reed Zine", so that I know where it comes from.
16. As a GM, I want the setting's pick list ("9 of 12 allowed") to hold the supplement's members of that kind, so that I allow or switch off any class in one place.
17. As a GM, I want a supplement class whose group names nothing the stack has to stay in its own list, so that a bad name never hides a class.

**A patch into a list (cl-3)**
18. As a GM, I want a supplement's change to one ability of a setting's class (named by id or name) applied, so that "Read old script from level 1" plays as written.
19. As a GM, I want a supplement's additions to a setting's list (append) and its removals (remove) applied, so that "Lantern Wardens may also use the reed spear" is in the class, not in words beside it.
20. As a GM, I want a supplement's new section holding lists added to an entry that lacks it, so that a whole new set of picks reaches the class.
21. As a GM, I want a change naming a member the entry doesn't have to be named on the import preview and not made, so that the app never guesses which member was meant.
22. As a pack writer, I want `pack:check --stack` to name the same missing member, so that I fix it before the GM imports.
23. As a player, I want a changed entry's breakdown to name the patch, as every patch's does, so that I can see where a change came from.

**The spell list (cl-4, cl-12, cl-13)**
24. As a player of a class with a choice of spell lists, I want to pick the list at the top of the first spells step, so that I choose it where its spells are.
25. As a player, I want each list's row to say its blurb and how many spells it has at my level, so that I pick knowingly.
26. As a player, I want each list's ⓘ to open its entry, so that I can read it before picking.
27. As a player, I want nothing but the pick and one quiet line until a list is picked, so that I'm not shown spells from no list.
28. As a player, I want the foot to say "Pick a spell list first" and Next to say so in a pop-up, so that I'm never stuck on a greyed button.
29. As a player, I want to change my list until the GM approves the character, so that I can change my mind.
30. As a player, I want the spells picked from the old list put back at once, with Undo and a toast naming the spell (or the count), so that I know what went and can take it back.
31. As a player of a caster whose first spells start at a later level, I want the step shown with the list pick alone, so that my list is never left unpicked.
32. As a player, I want the review's Change to reopen the step (a sent-back character included), so that the pick is changeable until approval.
33. As a GM, I want the approval card to show the picked list as a choice I confirm, so that the book's word on the GM's choice holds (a5-6).
34. As a player, I want my list fixed once the GM approves, and the Magic tab and Prepare to read it, so that my spells come from the list I picked, ever after.
35. As a player, I want a long list name to wrap, so that nothing is cut at 375 px.

**A kit's notes (cl-5, cl-14)**
36. As a player, I want a kit's notes in its ⓘ entry, after About, so that I read them before taking the kit.
37. As a player, I want a taken kit's notes under its row, led by "Note:", so that I'm reminded after taking it.
38. As a player, I want a kit with no notes to show no Note line, so that the card stays short.
39. As a pack reviewer, I want `pack:check` to count and list a kit's `added` lines, so that I can check the pack didn't invent gear silently.
40. As a pack writer, I want `pack:check` to note an `added` that is not `true`, so that a typo is caught.
41. As a player, I want an `added` kit line to read like any other, so that the mark never shows on my screen.

**No kindred-only lists (cl-6)**
42. As a player of a plain class in the "class is the race" method, I want no list meant only for some kindreds, so that I'm not offered what my character can't have.
43. As a player of a kindred class, I want the lists my kindred's `forRaces` names, as today, so that nothing I'm owed goes.

**Capped scores (cl-7, cl-11, cl-15)**
44. As a player, I want a kindred's change to stop at the setting's highest or lowest score, so that my character never has a score the setting can't have.
45. As a player, I want the scores strip to say "capped" on a capped score, so that I see why the number isn't what I added.
46. As a player, I want to tap a capped score's entry and read why, so that the rule is one tap away.
47. As a player, I want the pop-up's line to name the change, my rolled score and the setting's limit, so that it explains itself.
48. As a player, I want the Adjust tiles and the review to show the capped score, so that every screen agrees.
49. As a GM, I want the review to keep the roll ("18 (rolled 17)"), so that I can see what was rolled.
50. As a player, I want an option's score change (through `byOption`) capped the same way, so that every change keeps to the range.
51. As a player in a setting with no range, I want nothing capped, so that the app never invents a limit.
52. As a player using a screen reader, I want the capped entry read as "Might 18, capped: read why", so that I hear it is a control.
53. As anyone, I want "capped" in words, not colour alone, so that greyscale reads.

**Everywhere**
54. As anyone, I want every new line to fit at 375 px with long names and 0 or 999, in light and dark, so that the phone reads as the tablet.
55. As anyone, I want each new target 44 px and 8 px from the next, the capped strip entry's wrapped lines included, so that I tap what I mean.

## Implementation Decisions

**cl-1. The lift, the cross-pack key, the follow-up (first; logic).**
- **The key reader.** The option-spec reader splits each part on its first `=` or `:`, so `"fen-rules:lift-kindred-limits=on"` reads as option `fen-rules`. It changes to: a part holding `=` whose text before the `=` holds a `:` reads as `<pack id>:<option id>=<choice>`; a part with no `=` keeps today's `<option>:<choice>` reading. The parsed part carries an optional pack id. The checker's notes on races' `byOption` use the same parse.
- **The choice it reads.** A part with a pack id is read against that pack's option, through the effective-choice reader (its stored choice, else its default; a hidden follow-up at its default). The choices map is keyed by bare option id today; the key reader is given a way to ask "this pack's option's choice" (a lookup the setting reader builds), not a new store. A pack id the campaign hasn't attached, or an option that pack lacks: the part is off, nothing changes, no screen warns (Assumption 1); `pack:check --stack` already names it.
- **The merge order the build must hold.** The setting reader merges each race's `byOption` (the race options reader) **before** a class's `raceMaxLevels` is merged in (the class reach). The class reach leaves a race whose `classMaxLevels` is empty or missing as it was. So a lifted race's empty table wins over every class's `raceMaxLevels`. This is the order on `main` (checked 5 Dec); the build keeps it, and a test proves it (Testing, seam 1). A cross-pack key on a supplement's kindred is merged in the same pass.
- **One reader of the cap.** The class offer, the "May not be…" and "Level cap" lines, level-up's cap and the "Fixed level" stepper's cap read the merged race from the campaign's setting, never the raw race entry. Any reader found reading the raw entry moves to the merged one in this loop: reading, not a level-up feature (cl-1 Synthesis).
- **The follow-up.** Existing shapes only (07, options: `requires`, `default`). The race options reader already merges `byOption` before it reads `optionalAbilities`; with `optionalAbilities` nested in the Human's `byOption` for the lift, the abilities exist only with the lift on, and their own `whenOption` names the follow-up. A test proves it with the lift off and the follow-up at its default "on". No app change is expected here; the pack carries the nesting in its next setting pass (pack work, not this loop's build).

**cl-2. A required pack's group (logic, and the GM's pick list as built).**
- The group reader resolves a class's, kindred's or kindred class's `group` in its own pack's groups first, then in the groups of each pack its `meta.requires` names (ZS-S4). A member found in a required pack's pick-many group is a member of that group: listed with its members, gated by that group's gate. Today each entry is gated by its own pack's groups only; that is the change.
- The creation lists (Kindred, Class, kindred class) need no new sort: they already order by name across packs with the "From <pack>" line (cs-38). The GM's pick list for the setting's group (page 62's built pop-up) lists the supplement's members with the setting's, each with its source line, built parts only.
- A `group` naming no group of its own pack or a required pack: the entry is not gated by a group, as today, and `pack:check` already notes it.
- **Whose gate a joining member reads (CL-1 ruled B, sitting B, 2026-12-05; cl-17).** Francis: "B supplements start off, adventures start on, settings start on". A member reads its **own pack's** rule, whichever group it sits in: a supplement's member in the setting's group is off until the GM allows it, and the GM allows it in the setting's pick list; the setting's own members start allowed, as built (62-3). So the list's count can read "12 of 15 allowed" on set-up. Its state is kept where its own pack keeps it today (the reserved pick key in its own pack link's choices), no new store. If Allow all or Allow none in one list can't be one change with one Undo without a new command, that is a scope check.
- **An adventure pack's members start on: a change.** Today they start off (checked 5 Dec: the library module's campaign allowed, `picksStartAllowed`, is true only for a pack of kind `setting` written for no other pack; a pack of kind `adventure` falls to "off until stored on", sp-3). The one rule changes: a pack of kind `adventure` has its pick-many members allowed until "off" is stored, in its own list or in the setting's, whether or not it names a setting; the gate and the switch-off's date (`switchedOffAt`) keep reading that one rule. sp-3 stands for everything else: a supplement's members, an add-on's (ruled "Keep as add-on", 4 Dec), and every part's allow Switch, an adventure part's included (sp-12, sp-4), which this ruling does not touch (B-1, below).
- The scripted pass that moves a supplement's own groups into the setting's is pack work after this loop's merge, not this loop's build.

**cl-3. The patch applier's list forms (logic, and the preview's line).**
- The path reader gains a member step, `list[id=x]` or `list[name=X]` (by `name` only where the members have no `id`); set only: a `{ delta }` or `{ times }` through a member step changes nothing and the checker errs. A name holding a dot or a bracket can't be named this way (07).
- A change may be `{ "append": [ … ] }` or `{ "remove": [ … ] }` on a list the matched entry has: append adds at the end; remove takes out each member named by its `id`, else its `name`, else its value. Several patches append in stack order, lowest first.
- A set may create a missing section that holds lists, written whole (ZS-T1 form 3). Every other path keeps of-14, pf-19 and F3: no list made or padded anywhere else, the `__proto__`, `constructor` and `prototype` steps refused, a hidden field never touched.
- **Not found.** A member step or a remove naming a member the entry lacks: that change is not made on that entry (other entries the patch matches still take it), and the applier returns a line naming the patch, the entry, the list and the member. The import preview shows it with the patch's other notes, and `pack:check --stack` names it. Draft words, the voice guide's (◈): "The Reed Zine’s change to Lantern Warden can’t find “Read old script” in its abilities, so it isn’t made." (the member in curly double quotes, sitting C, 6 Dec)
- The breakdown names the patch for each changed figure, as today. Who reads a patch (07, Who reads a patch) is unchanged.

**cl-4, cl-12, cl-13. The spell-list pick (logic, the step, the approval card; 63-A).**
- **The plan.** The first spells plan reads `spellcasting.listId` as one id or a list of ids. With a list, it returns the lists to pick (each with its entry, its blurb, its count of spells at the character's level) and the list picked, if any; until one is picked it gives no spells. With one id, nothing changes.
- **One reader of the character's list.** A character's spell list is its picked list when its class offers a choice, else the class's list. Every reader of the class's list for a character (first spells, the Magic tab, Prepare, the play state) uses it.
- **Where it is kept.** The pick is kept with the character's creation picks, through the existing creation command and its event (hard rule 3), and carried onto the made character. No new command and no migration expected; either one is a scope check.
- **The step.** "Your spell list" with "Pick 1" / "1 of 1 picked", one Pick row a list (the built Option row with its ⓘ), then "The spells follow once a list is picked." or the step as built. Foot: "Pick a spell list first"; Next answers it in the built pop-up. Changing the list: the spells picked from the other list go at once, toast "<List> picked. <Spell> put back." or "<List> picked. N spells from <other list> put back.", with Undo (cl-12). No accent row: there is no default list.
- **A step that is skipped today** (`fromLevel` above 1, or nothing to give or choose): with a choice of lists the step shows with the pick alone (cl-13); its foot and Next as above.
- **When it is fixed.** Until the GM approves, the review's Change reopens the step (a sent-back character included). After approval nothing in this loop changes it.
- **The approval card (CL-2 ruled A, sitting B, 2026-12-05; cl-18).** Francis: "Cl-2 a". A line in the card's first section, "Spell list: Marsh rites", built from the card's own line part. The GM's Approve confirms it; Send back reopens the step (When it is fixed, above). No new control. A class with one list shows no line (a5-6 asks the GM to confirm a pick, and there is none).
- A class change clears the pick with the other later picks, as today.

**cl-5, cl-14. A kit's notes and `added` (the Gear step; 63-B; the checker).**
- The kit's ⓘ entry on the Gear step gains a labelled "Note" line after About, from the kit's `notes`. A taken kit's card gains "Note: <notes>" in ink under its lines. No notes, no line.
- `added: true` on a line of a kit's `items` or a roll row's `items` is kept by the importer and read by no screen. `pack:check` counts and lists each kit's added lines, and notes an `added` that is not `true` (07's line is written; `pack-checker.md` gains the two lines with this build).

**cl-6. A plain class and `forRaces` (a bug fix, proven first).**
- Reading the code (5 Dec) did **not** find the fault: the kindred tables reader returns nothing for no kindred. The work starts with a test that reproduces it through the creation screens (a plain class in the "class is the race" method, a sheet field or trait list limited by `forRaces`, and the steps that read it: the trait list steps, Gear's kindred tables, a first-spells roll table). If one reproduces, the fix makes "no kindred matches none" hold there. If none reproduces, the piece closes with the tests kept and its `pr-text.md` says so; nothing else changes.

**cl-7, cl-11, cl-15. Capped scores (logic, the strip, the pop-up; 63-C).**
- **The cap.** Where creation adds a kindred's `abilityModifiers` (merged with any `byOption` and the Human's optional abilities), each score is held to the setting's own lowest and highest (the range the Scores step refuses beyond, caf); with no range in the setting, nothing is capped. The result carries, per capped score, the rolled value, the change and the limit. One function, read by the strip, the Adjust tiles, the review and the stored character.
- **The strip.** A capped score's entry reads "MGT 17 → 18 stone kin +2, capped" and is a button with the built border (its accessible name "Might 18, capped: read why"); it opens the score's pop-up (the built one the Scores tiles open). Other entries stay a reading line. When an entry is a tap, the strip's wrapped lines are 8 px apart (cl-16).
- **The pop-up's line.** After the score's own words: "Capped at 18. Your kindred's +2 would take your 17 past 18, your setting's highest score." Low side: "Capped at 3. Your kindred's −2 would take your 4 below 3, your setting's lowest score." The lead "Capped at N." is ruled; the rest is the voice guide's (◈). It shows wherever the pop-up opens for a capped score (the strip, the Adjust tiles).
- **The record.** The rolled score stays the record; the review shows "18 (rolled 17)".

**No new command, no migration, no new permission case, no new dependency** expected. Any of them is a scope check.

**Docs, in the same pull request** (the rulings left them to the spec): 05 (Characters, creation: the class offer reads the merged race; Order on Kindred and Class: a required pack's group; Steps, first spells: the list pick; Ability adjustments: the cap); 06 (the first spells step's list pick; the Gear step's kit row and entry Note; the Scores strip's capped entry and its 8 px; the score's pop-up line; the inventory's Code column; the voice guide's "capped"); 07 (races: the offer and the cap read the merged race; ZS-T3, ZS-S4 and ZS-T1 "not read yet" become read; options: the follow-up nested in the race's `byOption`; a5-6's "picked at creation" says where; kits' notes on Gear; `forRaces`: no kindred matches none); 11 (G-94, G-142, G-257, G-258 built); `pack-checker.md` (the `added` count and note, the missing member); 04 if the picked list is a new field on the character; 05 and 07 where they say which pick lists start allowed (an adventure pack's with the setting's, cl-17), and the comment at the top of the library module's campaign allowed with the build.

**Scope checks for the builder** (stop and ask):
- Anything on page 63 built differently, or anything visible not drawn there and not named here.
- A new command, a migration, a new permission case or a dependency.
- Any change at level-up beyond reading the merged race for the cap.
- A patch form beyond ZS-T1's three; a member guessed.
- Any pack's pick-many members starting allowed beyond the setting itself and a pack of kind `adventure` (cl-17); any change to a part's allow Switch.
- A score capped outside creation.
- cl-6: any change before a test reproduces the fault.

## Testing Decisions

A good test checks what a player or GM sees and what a tap does: which classes are offered, what the "Level cap" line says, which spells follow a list, what the toast and the pop-up say, what the checker prints. Never internal shapes. Each test's purpose is written first as a plain sentence. Every setting, supplement, class, kindred, list, spell and kit is invented.

**Seam 1: the setting reader** (prior art: the race-reach setting tests, the class limits and class reach tests, the option gate's tests, creation's options tests, the supplement groups and groups-by-pack tests, the patch and patch path tests).
- An invented setting with a lift option and a kindred limited to two classes, and a supplement with a kindred carrying `"fen-rules:lift-kindred-limits=on"`: with the lift off both kindreds keep their limits; on, every class is offered to both and the cap is lifted.
- The key reader: `"fen-rules:lift-kindred-limits=on"` reads pack, option and choice; `"lantern-oil:on"` still reads as today; a key naming an unattached pack changes nothing.
- The merge order: a class naming a kindred in `raceMaxLevels` and the lift on: the kindred's empty table wins, the class is open with no cap.
- The follow-up: the Human's optional abilities nested in its lift `byOption`; the follow-up hidden at its default "on": with the lift off the Human has no optional abilities; on, it has them; the follow-up switched off, it hasn't.
- The level-up cap and the "Fixed level" stepper's cap read the same lifted value as the offer.
- cl-2: a supplement class whose `group` names the setting's pick-many group is a member of it and listed with it; one naming no known group is not gated.
- cl-17: in the setting's group with nothing stored, the setting's own class is allowed and the supplement's is not; allowed in the setting's pick list, it is offered; an add-on's member starts off as the supplement's does. An adventure pack's member starts allowed, in its own pick-many group and in the setting's, and is out once "off" is stored; its switch-off from nothing stored has a date (`switchedOffAt`), a supplement's "Allow none" over nothing has none. An adventure part's allow Switch still starts off.
- cl-3: a member set by id and by name; append; remove by id, name and value; a new section holding lists; a missing member not changed, named, and the patch's other entries changed; a delta through a member step refused; every pf-19 refusal still refused.

**Seam 2: the creation steps rendered** (prior art: the first spells rendered tests, the kit lines and special kits tests, the kindred classes tests, the creation final A, B and C and retest tests, the creation gate bug tests).
- The first spells step with a choice of lists: the pick alone and "Pick a spell list first"; Next's pop-up; a list picked shows its spells; a change puts back one named spell and then two counted, each with Undo restoring the old list and spells; a caster with `fromLevel` above 1 sees the pick alone; the review's Change reopens it; the approval card's first section reads "Spell list: <list>", a one-list class has no such line, Approve keeps the list and Send back reopens the step (cl-18).
- The Gear step: a kit's ⓘ entry with its Note line; a taken kit's "Note: …"; a kit without notes, no line; an `added` line reads as any other.
- cl-6: the reproduction first (a plain class, a `forRaces` list, each step that reads it).
- The Kindred step: a 17 with +2 under a highest of 18 shows "17 → 18 … capped"; its tap opens the pop-up with "Capped at 18."; the low side; a setting with no range caps nothing; the Adjust tiles and the review read the capped score, the review "18 (rolled 17)".
- `pack:check`: the `added` count and list; an `added: "yes"` noted.

**Seam 3: the real-browser layout suite** (`tests/layout/`; prior art: the creation steps' layout checks).
- At 1180 × 820 and 375, light and dark: 63-A1, A2, A3 (with cl-12's toast words), 63-B1, B2, 63-C1, C2. Every target 44 px and 8 px apart, the capped strip entry's wrapped lines included; nothing overflows with the long list name, the long kit name and 999 silver. The PC frame 63-A4 at 1440. Playwright at most `--workers=2`. Gallery pictures expected to change are listed per ticket.

## Out of Scope

- Everything at level-up: trait picks at later levels (G-263), a patron's garb tiers (a level-up loop after the 10 Dec reset). Only the cap's reading is shared (cl-1).
- A kindred at the classless starting level (ZS-F16, G-50): its own loop.
- AC by level (G-61): a player tab loop.
- The pack's own work: nesting the Human's abilities, moving a supplement's groups into the setting's, marking `added` lines (the pack sessions).
- Changing a character's spell list after approval.
- A warning on screen for a cross-pack key naming a missing pack (Assumption 1).
- Capping scores outside creation.

## Further Notes

**Tickets (a guess, 7), in order:**
1. CL1 the key reader, the lift through the merged race for the offer and every cap, the follow-up nesting proven (logic; seam 1).
2. CL2 a required pack's pick-many group, in creation's lists and the GM's pick list; each member read by its own pack's gate, an adventure pack's members starting allowed (cl-17) (logic, built parts; seams 1 and 2).
3. CL3 the patch applier's three list forms, the missing-member line on the import preview and in `pack:check --stack` (logic; seam 1).
4. CL4 the spell-list pick: the plan, the one reader of a character's list, the step, the toast, the skipped-step case, the approval card (63-A; seams 2 and 3).
5. CL5 a kit's notes on Gear and `added` in `pack:check` (63-B; seams 2 and 3).
6. CL6 the `forRaces` reproduction, then the fix or the close (seam 2).
7. CL7 capped scores: the cap, the strip's tap, the pop-up's line, the review (63-C; seams 2 and 3).

The docs lines go with each ticket's own piece.

**Ruled at sitting B, 2026-12-05** (both flags ruled; none left):
- CL-1 · B, widened (cl-17). Francis: "B supplements start off, adventures start on, settings start on". A supplement's member in the setting's pick-many group is off until the GM allows it, in the setting's pick list; an adventure pack's members start on (a change, cl-2 above); the setting's start on (as built). The designer's lean was A; he ruled B.
- CL-2 · A (cl-18). Francis: "Cl-2 a". "Spell list: <list>" in the approval card's first section, confirmed by Approve; Send back reopens the step.

**B-1, ruled (sitting B, 2026-12-05).** Put to Francis as the designer's reading of his words; he confirmed it: "Adventures start "all-on" / Supplements start "all-off"". The reading: "adventures" is a pack of kind `adventure` and its pick-many members, not an adventure part's allow Switch inside a supplement, which stays off until allowed (sp-12) since the question was about pick-many members. "Settings" is the setting itself: an add-on of kind `setting` still starts off, as he ruled on 4 Dec. "Supplements" is every other attached pack (an add-on, a homebrew pack). An adventure pack that names a setting counts as an adventure.

**Noticed (technical, not this loop's):** the setting reader applies patches before a race's own `byOption`, while 07 says a patch applies after the entry's own `byOption`. It matters only where a patch and a race's `byOption` change the same field; the builder of CL3 adds a test of the order 07 states and, if it fails, lists it as a departure.

**The parts it relies on** (checked in the code, 5 Dec, on `main`):

| Part | Where it lives |
|---|---|
| The option-spec reader, the `byOption` key reader, the option gate | the library module's option gate |
| The race options reader (`byOption`, `optionalAbilities`), the class reach, the class limits reader | the library module's race options, race reach and class limits |
| The campaign's setting reader and the effective-choice reader | the app's campaign setting |
| The group reader, the pick gate, the setting's pick list | the library module's supplement groups and campaign allowed; the built pick-list pop-up |
| The patch applier and its path reader | the library module's patches and patch path |
| The first spells plan and step, the class spell list | the characters module's first spells; the app's first spells step |
| The Gear step's kit entry and taken kit | the app's starting gear |
| The kindred tables reader, the race as played | the characters module's kindred tables and creation |
| The scores strip, the score's pop-up, the score tiles | the UI's creation parts; the app's guided creation |
| The spell-list pick, the cap, the capped strip entry, the approval card's list line | not found: new in this spec |
