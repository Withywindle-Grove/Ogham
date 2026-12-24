---
status: replaced 2026-12-24 by `docs/specs/magic-tab.md`; nothing is built from this file any more (#1003 is taken over, #1002 and #1005 rewritten; #1004 and #1006 end). Before that: written 2026-12-10 from Francis's `/to-spec` ("for each of the next three loops"; no interview: everything below was ruled at sitting A, mt-1 to mt-38, and drawn on page 84). Parts checked against the code on the branch's base. The test seams and sitting B are ruled (Further Notes)
loop: the Magic tab, loop 9d of four (mt-1): spell effects
parent: #978
rulings: docs/design/rulings/magic-tab-a-2026-12-10.md (mt-3, mt-7, mt-8, mt-19, mt-30, mt-38 findings 2 and 4). Read with them: pp-17, pp-25, pp-26 (caps, the GM's + Status, the caster on a status), MG6 (a spell that brings light), G-53 (items that put a condition), G-135 (monster kinds spells read), and the specs of loops 9a to 9c (docs/specs/magic-tab-read-and-cast.md, magic-tab-memorise-and-pray.md, magic-tab-spell-books.md)
intents: docs/intents/magic-tab-2026-12-10.md
tickets: SE-1 #1002, SE-2 #1003, SE-3 #1004, SE-4 #1005, SE-5 #1006 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). SE-1 = Home One.
mockups: december/84-magic-tab-sitting-a.html (page 84), approved 2026-12-10. This loop builds 84-F1's "What it does in play" part, 84-F2, and the Running now tile of 84-A1 and 84-B1 for every running spell (loop 9a showed only a lit light, its ⚑ B1). The PC does not differ from the tablet; the phone shows 84-F2 as a sheet from the foot
when: after loop 9a is merged to `main` (the tab and the spell sheet). It shares no screen with 9b or 9c, so it may build beside them where no file is shared
migrations: one (the cast puts its status on party members in the same request). It runs on Home One, never in a cloud thread
---

# Spec: the Magic tab, spell effects (loop 9d)

**App-wide rules (`redraw-17-dec`).** Page 84 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: "On whom?" uses the marching order's circles (D9). They are initials only now (64 px; a tap opens the details), so the picker shows the name under each circle, as level-up's Who shares toggle does. Check this against the built circle before the screen ticket is briefed.

Today a cast spends the spell (`src/modules/characters/magicState.ts`, `castSpell`, command `character.castSpell`, RPC `cast_spell`) and, for a spell that brings light, lights the caster's light (`src/modules/expedition/spellLight.ts`, MG6). Nothing else a spell does reaches the app. A spell that frightens, blesses or holds someone puts no status on anyone: the GM opens + Status, picks the condition, the caster and the length by hand (pp-25: only the GM adds a status). A spell under concentration is not shown as running. The spell's sheet says nothing of whom it targets or whether a second casting adds. This loop makes a cast carry its effect: the spell's sheet says what it does in play; a spell that puts a condition on someone asks "on whom?"; party members get the status at once, with its caster and length; others are words to the GM until the combat loop; and Running now lists every spell the caster has running.

Every example is invented (hard rule 2): Wenna Rook (arcane), Brother Aldo (divine), Pell and Tamsin (party); spells Unmake fear (reversed: Make fear; puts on Frightened, 1 turn, save vs spells), Phantom lantern (concentration), Lamp of the saint (brings light), Ward of the fen (puts on Warded on the caster, 6 turns); 3 bog lurkers.

## Problem Statement

When a player casts a spell that does something to someone, the table stops. The player reads the spell, says who it hits, the GM opens + Status, finds the condition, types the caster and works out the length. A spell under concentration is remembered by nobody, so it runs on after the caster is struck. A second Bless on the same fighter is added twice by mistake. The player cannot see at a glance what a spell does in play: whom it targets, what it puts on, how long, and whether it adds up.

## Solution

**What it does in play** (mt-7, mt-19; 84-F1). The spell's sheet (loop 9a) gains its last part, a sub-heading **What it does in play** and one line of labelled facts: **Targets** (from the spell's new `targets` words, e.g. "creatures in range, chosen by you"), **Puts on** (the condition's name and its length worked out at the caster's level, "Frightened, 1 turn"), **Concentration** (where the spell says so) and **Cumulative** ("no: a second casting does not add"). A fact the pack does not give is left out, never guessed. A reversible spell's part follows the way it is memorised or chosen.

**On whom?** (mt-8, mt-30, mt-38 finding 2; 84-F2). Only a spell that puts a condition on someone asks. After **Cast**, a sheet "Make fear: on whom?":

- **Party**: each party member as an avatar circle (the marching-order circles, as the level-up pickers); a tap picks or unpicks. The caster's own circle is there when the spell may target the caster.
- **Others**: one line, "Others: 3 bog lurkers" (the player's words), no tick, with what it does: "Frightened, 1 turn, if they fail their save. Words for your GM, who rolls" (mt-38 finding 4).
- A Notice: "Nothing changes on a sheet for others yet." The foot: **Cast**.
- The cast and the statuses are one request: the spell is spent, each party member picked gets the condition with the caster named and the length worked out, and one toast "Make fear cast. 3 bog lurkers save or flee. Your GM sees it" has one Undo that takes back the whole cast.
- A spell that targets only the caster (`targets: self`) puts its condition on the caster without asking. Every other spell casts at once with its toast and Undo, as today.

**A save** (mt-30). A party member picked for a spell with a save gets the condition at once; the toast and the GM's log line say "save vs spells". The GM rolls or asks for the roll, and takes the status off on a save (the status sheet's Remove, built). See ⚑ B1.

**Concentration**. A spell whose pack entry says `concentration` starts a running effect named for its caster (`src/modules/expedition/effects.ts`, `startEffect` with the caster; kind `concentration`). Casting a second concentration spell asks, in the same sheet, which running one ends (the built "Which ward ends?" look of pp-26). The caster or the GM ends it from Running now. Breaking it on a hit waits for the combat loop.

**Cumulative**. A spell's new optional `cumulative` says whether a second casting on the same target adds. When it is false (the default for a condition that does not stack) and the target has the spell's condition from this spell already, the cast renews its length and does not add a second; the toast says "renewed". When true, the condition's own stacking (built in `status.add`) applies.

**Running now** (mt-3; 84-A1, 84-B1; closes loop 9a's ⚑ B1). The tile lists every effect the caster has running: a status they cast on anyone (with its length left or "concentrating"), and a lit spell light. Its value is the first one's name, and its line the rest: "Phantom lantern. Concentrating. 3 turns left". A tap opens a list sheet: each running spell, on whom, the time left, and **End** (a caster may end their own spell; the GM any). "Nothing running" when empty.

**Caps** (pp-17). A spell whose condition counts against a class ability's cap asks which running one ends, as + Status does today (`src/modules/expedition/statusCaps.ts`).

## User Stories

**The spell's sheet**
1. As a player, I want the spell's sheet to say what it does in play, so that I know before I cast.
2. As a player, I want Targets in the pack's words, so that I know whom I may pick.
3. As a player, I want Puts on with the condition and its length at my level, so that I know how long it lasts.
4. As a player, I want Concentration written where it applies, so that I know casting it ties me down.
5. As a player, I want Cumulative written, so that I know if a second casting adds.
6. As a player, I want a fact the pack does not give left out, so that the sheet never guesses.
7. As a player of a reversible spell, I want the part to follow the way I memorised, so that I read what Make fear does, not Unmake fear.
8. As a player, I want a tap on the condition's name to open the condition's rules, so that its effect is one tap away.

**On whom**
9. As a player, I want "on whom?" only for a spell that puts a condition on someone, so that every other cast is one tap.
10. As a player, I want the party as avatar circles, so that I pick a friend by face.
11. As a player, I want to pick several party members, so that a spell on many is one sheet.
12. As a player, I want myself offered when the spell may target me, so that a ward on myself is one tap.
13. As a player, I want a self-only spell to go on me without asking, so that it takes one tap.
14. As a player, I want to type the others ("3 bog lurkers"), so that my GM knows whom I aimed at.
15. As a player, I want the others' line to say what happens to them and that the GM rolls, so that I know my part ends there.
16. As a player, I want one Cast at the foot of the sheet, so that I confirm once.
17. As a player, I want one toast with one Undo for the whole cast, so that a slip takes back the spell and every status.
18. As a player, I want ✕ on the sheet to cast nothing, so that I can change my mind.
19. As a player whose party is one, I want the sheet to still offer Others, so that a lone caster can aim at foes.

**On the party member**
20. As a party member's player, I want the status on my sheet at once with who cast it, so that I know where it came from.
21. As a party member's player, I want its time left counting with the campaign clock, so that it ends on time (built statusTimer).
22. As a party member's player, I want a save written on the status's toast, so that I know to ask for a roll.
23. As a GM, I want the save in my log line, so that I ask for the roll.
24. As a GM, I want to take a status off on a save in one tap, so that the rule is kept.

**Concentration and cumulative**
25. As a caster's player, I want a concentration spell to show as running with my name, so that everyone sees I hold it.
26. As a caster's player, I want a second concentration spell to ask which one ends, so that I hold one at a time.
27. As a caster's player, I want to end my own concentration from Running now, so that I can drop it in one tap.
28. As a GM, I want to end any running spell, so that I rule when it breaks.
29. As a player, I want a second casting of a non-cumulative spell to renew the length, so that it does not stack by mistake.
30. As a player, I want the toast to say "renewed", so that I know nothing was added.
31. As a player, I want a cumulative spell to add as its condition says, so that the rule is followed.
32. As a player, I want a capped condition to ask which running one ends, so that the cap is kept (pp-17).

**Running now**
33. As a caster's player, I want Running now to list every spell I have running, so that I see what is going on.
34. As a caster's player, I want each running spell's target and time left, so that I know when it ends.
35. As a caster's player, I want "Nothing running" when none is, so that the tile is never empty.
36. As a caster's player, I want a lit spell light in the list, so that light spells are counted too.
37. As a caster's player, I want a running spell to leave the list when it ends, so that the list stays true.
38. As a GM, I want each caster's Running now on their sheet, so that I can check concentration.

**The GM**
39. As a GM, I want each cast with targets in the log with the spell, the caster, the party members and the others' words, so that I can rule.
40. As a GM, I want the others' words in my notice of the cast, so that I see them without opening the log.
41. As a GM, I want my own + Status unchanged, so that I can still put on anything by hand.
42. As a GM, I want Undo of a cast to take every status of that cast off, so that one tap undoes it.
43. As a GM, I want hidden statuses to stay hidden, so that a secret condition is not shown by a spell (hard rule 5).

**Phone and states**
44. As a player on a phone, I want "on whom?" as a sheet from the foot, so that I reach every circle with a thumb.
45. As a player on a phone, I want six circles in two rows at 375 px, so that no friend is cut off.
46. As a player offline, I want the cast to wait for the connection with a clear word, so that the statuses are never half written.
47. As a player, I want every line of these sheets at the larger reading size, so that they are easy to read (mt-35).
48. As a player with a screen reader, I want each circle read by name and picked state, so that I can pick without seeing.

## Implementation Decisions

### The data (one migration; Home One)

- **The cast with targets.** The database's cast (`cast_spell`, with its light and undo forms) gains optional targets: the party members picked, the condition, its length figures and the save, and the others' words. In one request it spends the spell and adds each status with the caster named (as `add_status` does, pp-26), or renews it when not cumulative. One Undo reverses the cast and its statuses (hard rule 4).
- **03 changes** (pp-25 widened, mt-8, mt-30): the owner of a caster may put the spell's own condition on party members by casting it; never a typed status, never on someone outside the party, never a hidden status. The owner may end a status they cast. The GM's rights are unchanged.
- **The log** gains the targets and the others' words on the cast's event; `src/core/events.ts` prints them.

### The readers (pure; seam A)

- **What it does in play**: from the spell's `targets`, `conditionId`, `duration` (worked out by `readDuration` at the caster's level), `saves`, `concentration` and `cumulative`, by the way cast. Readers of it: the spell's sheet (84-F1), the "on whom?" sheet (84-F2), the cast's toast, and the GM's log line.
- **Whether a cast asks**: a condition and targets other than `self` ask; `self` goes on the caster; no condition casts at once.
- **Running now**: the statuses with this caster (`casterId`) and the caster's spell light, each with its time left (`fill`, `statusTimer`), ordered by what ends first. Its readers: the Running now tile and its list sheet on the Magic tab (84-A1, 84-B1, 84-P1), and nothing else (loop 9a's light-only version goes).
- **Renew or add**: from `cumulative` and the condition's own stacking.

### The screens (seam B; page 84)

- **On whom?** is a new sheet; the circles are the marching-order avatar circles (built, as the level-up pickers). **Running now**'s list is a new sheet with the built list rows and **End**. A plain ✕ closes each (mt-37).
- **What it does in play** is the last part of loop 9a's spell sheet, in the book format of the day (mt-19).
- Words follow the voice guide (06): "What it does in play", "Targets", "Puts on", "Concentration", "Cumulative", "on whom?", "Others", "renewed", "Nothing running", "End".

### Pack format (07)

- A spell gains two optional fields: `targets` (`self`, or words such as "creatures in range, chosen by you", with an optional `mayIncludeCaster: true`) and `cumulative` (true or false; absent reads as the condition's own stacking). Pack pass 2 fills them. Read now: `concentration`, `saves`, `conditionId` (07 lines change).

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes), never how a part is built inside. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).
- **Seam A, the pure readers** (Vitest): what it does in play with every field present and with each missing; a reversible spell's two ways; whether a cast asks (condition, `self`, none); Running now with a status on another, a concentration, a light, an ended one; renew or add with `cumulative` true, false and absent. Prior art: `src/modules/expedition/effects.test.ts`, `statusCaps.test.ts`, `spellLight.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the sheet's in-play part; "on whom?" with picks, the others' line, ✕, Cast and the one toast with Undo; a self-only cast with no sheet; the concentration ask; Running now's tile and list with End. Prior art: `src/app/cantripScreens.test.tsx`, the status sheet's tests.
- **Seam D, the database** (`npm run test:db`, Home One): an owner's cast puts the spell's condition on a party member with the caster named; it refuses a typed status, a non-party target, a hidden status; Undo removes every status of the cast; a non-cumulative cast renews; the owner ends their own status, not another's. Prior art: `supabase/tests/` (the cast and status tests).
- **Seam C, the layout suite** (WebKit): 84-F1's in-play part, 84-F2 and Running now's list at 1180 and 375 px, light and dark; 44 px targets; six party circles with long names; a 40-letter others' line.

## Out of Scope

- Anyone outside the party getting a status, damage, saves rolled by the app, and concentration broken by a hit: the combat loop. Until then the others are words (mt-30).
- Area shapes and ranges on a map (the dungeon maps loop may read them later).
- An item's spell-like power, unless loop 9a's ⚑ B2 moves it here.
- Spell research and new spells (downtime).

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes to both"): A the pure readers, B the drawn screens, C the layout suite, and D the database tests for the one migration. No new kind of seam.

**Sitting B** (ruled by Francis 2026-12-10, card "Take all leans": each lean below is the ruling):

- **B1, a save on a party member.** Lean: the status goes on at once and the GM takes it off on a save (as above). The other way, the target's player rolls the save in the app before it goes on, needs a roll prompt the app does not have.
- **B2, a helpful spell on another party member.** Ward of the fen on Pell puts a status Pell's player did not ask for. Lean: yes at once, as any cast on a party member (mt-30); Pell's player sees the toast.
- **B3, the pack fields.** Lean: `targets` and `cumulative` as written above, filled by pack pass 2; until then a spell with a condition asks "on whom?" with the caster offered, and adds by the condition's own stacking.
- **B4, Running now's list sheet: no frame.** Page 84 draws the tile, not its list. Lean: the builder draws it from the built list rows and shows Francis the picture before the ticket closes.

**Order** (for `/to-tickets`): the migration and the 03 line (Home One); the readers; the spell sheet's in-play part; "on whom?"; concentration and renew; Running now.
