---
status: pending
milestone: the player tab and pack tab loop, sitting A (pp-1 to pp-20): the Player tab and the Pack tab read the rebuilt setting, its supplement and the adventures; an unidentified item's value kept from players
absorbed-into: `docs/09-new/player-pack-loop-a.md` (the 09 lines); `docs/11-modelling-gaps.md` (statuses naming this loop or the parking lot); `docs/08-roadmap.md` (Later / maybe: pp-18, pp-19); `docs/design/mockups/index.md` (page 64 approved with fixes); `docs/10-open-questions.md` (G-222's line). The ⚑ below were ruled at sitting A (5 Dec), their results in the same 09 file. Not yet absorbed: 05, 06 and 07, which the spec carries (`/to-spec`)
supersedes: none. pp-8 takes "AC by level" out of the creation loop's parking lot (cl-8, `creation-loop-a-2026-12-05.md`), as cl-8 said it would
---

# Player tab and pack tab loop: sitting A, 5 December 2026

Compiled by the designer as a studio worker from the driver's grill-me scope sitting with Francis (5 Dec 2026). His answers are quoted exactly from the sitting's record; the intent is `docs/intents/player-pack-loop-2026-12-05.md`. Item numbers are the driver's 5 Dec gap list; the issue rows are #596's. Nothing here is decided by the designer: where Francis did not say, it is under Assumptions, or a ⚑ with a lean for sitting A.

**Mockup:** `docs/design/mockups/december/64-player-pack-loop-sitting-a.html` (page 64: A the traits and their counted bonuses, B a save tile's short word and the Light pop-up's rule, C a timed condition and its end, D a new effect ending the oldest; tablet landscape first, then PC, then the phone), with the critique's findings beside it. **Approved with fixes, 2026-12-05** (Francis: "Approve"), with critique findings 1, 4 and 6 (his numbers, counted from the first finding after the score; rows 2, 5 and 7 of the page's table) and frame D redrawn as the pop-up of ⚑ 9: no ", counts" on a trait's chip; a save tile with a short word heard with the whole words; "until you rest" a full ring; D1 and D3 the pop-up that asks which effect ends (renamed `64-D1-ask-which-ends-tablet` and `64-D3-ask-which-ends-375`). The phone frames are Claude's, approved by Home One after a hand audit against the 375 px rules.

## The ⚑ for sitting A (one at a time, in this order)

| ⚑ | Ruling | Question | The lean | Ruled at sitting A (5 Dec) |
|---|---|---|---|---|
| 1 | pp-11 | How a class weapon rule bars a weapon (item 13) | `bars` on a `weaponRules` entry; a bar beats every allow | Francis: "A". The lean as written |
| 2 | pp-12 | How an option lets a class wear an armour its list forbids (item 14) | No new field: the class's `byOption` changes `armourAllowed`; the equip check reads the merged class | Francis: "A". The lean as written |
| 3 | pp-13 | Minor spells for extra classes, and for a class with no spell list (item 28) | ZS-T1's patch form adds `spellcasting.known`; one new field, `known.listId` | Francis: "A". The lean as written |
| 4 | pp-15 | A short word for a save tile (item 54, G-222) | `short` beside `vs` | Francis: "A". The lean as written |
| 5 | pp-15 | A light rule's words (item 54, G-223) | Read the light type's `notes` under "The rule"; no new field | Francis: "A". The lean as written |
| 6 | pp-16 | A condition's length in rests, and by the caster's or the spell's level (item 46) | Unit `rest`; `level` and `spellLevel` in the formula, from the cast, else asked at + Status | Francis: "A". The lean as written |
| 7 | pp-16 | What shows when a timed condition ends (item 46, frame 64-C3) | The ring goes; a toast to the player and the GM; the log line | Francis: "A". The lean as written |
| 8 | pp-17 | Where the effects cap is written, and what counts (item 47) | `cap` on the class ability, naming its conditions; counted per caster | Francis: "A". The lean as written |
| 9 | pp-17 | What shows when a new effect ends the oldest (frame 64-D1) | One toast naming both, with Undo; no confirm | Francis: "Ask first". **Not the lean**: a pop-up asks which running effect ends before the new one goes on (pp-17); a named exception to hard rule 10 |

## pp-1. One loop for the Player tab and the Pack tab

Francis: "Let's plan the loop for the player and pack tabs"; (Q1) "One loop".

One loop, one spec, one integration branch, one sitting C. **Docs to update:** none beyond this file. 09: the pp-1 line in `docs/09-new/player-pack-loop-a.md`.

## pp-2. The scope and its order

Francis (Q16): "Yes"; (CLOSE) "scope is correct".

| Group | Items, in order |
|---|---|
| 1 | Item 2 (pp-3) |
| 2 | Item 5 (pp-4), 12 (pp-5), 15 (pp-6), 18 (pp-7), AC by level (pp-8), 72 (pp-9) |
| 3 | Item 26 (pp-10) |
| 4 | Item 13 (pp-11), 14 (pp-12), 28 (pp-13): each format ruled first |
| 5 | Item 34 (pp-14), 54 (pp-15), 46 (pp-16), 47 (pp-17) |

**Docs to update:** none beyond the intent. 09: the pp-2 line.

## pp-3. An unidentified item's value reaches the GM only (item 2; first)

Francis (Q12): "In".

**A — Builder.** An item that starts unidentified sends its `value` in what players' devices receive (#596, 4 Dec item 1; the read in migration 20261122100000). The fix: the rows players read leave `value` out while the item is unidentified, as they leave out its true name; row-level security or the view that serves them does it, never the screen (hard rule 5). Once the GM identifies it, the value reaches players with the rest.

**B — Critic.**
1. A value can travel by other roads: a carried-load total, a sale price offered in town, the treasure split, an export or a log line. Any one of them leaks the same number.
2. The local copy (Dexie) on a player's device may already hold the value from before the fix.
3. "Starts unidentified" vs "made unidentified by the GM later": both must be covered.
4. A value is not always secret once identified: a cursed item (cursed-hidden, 453) may keep its own hidden fields.

**Synthesis.** As A, with: the spec lists every road a value takes to a player (load, sale, split, export, log) and each one's test proves it says nothing while the item is unidentified; the fix is in the database (a migration, the builder's), with `npm run test:db` cases for a player and for the GM; a device that already holds the value drops it on its next sync, which the spec checks against how Dexie refreshes (technical). An item made unidentified later is the same case. What else an identified cursed item hides stays as 453 ruled.

**Docs to update:** 05 (items: what an unidentified item hides, value added); 09 Standing rulings, "Hidden means hidden", if it lists the fields (to check at the spec). 09: the pp-3 line.

## pp-4. A condition whose option is off is not offered (item 5)

Francis (Q7): "Q7 in".

A condition whose `option` is off is left out of + Status, the status list and carried items' `applies`, as any entry whose option is off (of-3); one reader for all three (`conditionsOf`, `Statuses.tsx`, `campView.ts`), so they cannot disagree. A status already on a character when its option is turned off stays until taken off (Assumption 1; nothing erased).

**Docs to update:** 05 (Statuses, + Status). 09: the pp-4 line.

## pp-5. Gear with a weapon block is not refused by a class's weapon list (item 12)

Francis (Q13): "All in".

**A — Builder.** The equip check reads a class's weapon list only for a weapon. An item whose `category` is not a weapon (a torch, a flask of oil, holy water) and carries a weapon block is never refused by the list: carried, lit, held or thrown. Ammunition stays excused, as today.

**B — Critic.** Some packs file a real weapon under a gear category. And "only wielding goes by the list" (#596 item 32) means the list could still apply to an attack made with it.

**Synthesis.** As A. The test is the item's category (or its weapon tags, when it has a `weaponRules` category) as the pack writes it; a pack that files a weapon as gear is the pack's error, which `pack:check` can note (the spec decides, technical). At hand's attack line for such gear shows as for any weapon, and the GM judges the use: the app never refuses taking it in hand (Assumption 2).

**Docs to update:** 05 (Equipping against the class's rules). 09: the pp-5 line.

## pp-6. An item follows its base's weapon rules (item 15)

Francis (Q13): "All in".

The equip check reads an item with a `baseId` through its base: the class list (eq-1, as today), the base's weapon tags and `category` for `weaponRules`, and a race's limits. The item's own tags, where it has them, are added to its base's, not put in their place. An energy blade follows its ordinary twin.

**Docs to update:** 07 (Equipment, eq-1: the base read by `weaponRules` too); 05 (Weapon rules). 09: the pp-6 line.

## pp-7. A weapon with no damage figure shows none (item 18)

Francis (Q13): "All in".

While variable damage is off, `attack.weaponDamage` (of-8) sets the damage of a weapon that has a damage figure. A weapon with none (a net, a lasso) keeps none: its At hand line shows no die. A bug fix with its test.

**Docs to update:** 07 (of-8's line: a weapon with no damage figure is left as it is). 09: the pp-7 line.

## pp-8. A class's armour class by level (G-61)

Francis (Q10): "In".

`progression[].armourClass` feeds the armour class when no armour is worn, as 07 says (G-61): the row for the character's level. A shield, a kindred's or trait's bonus and a worn item's `acBonus` still add to it; the Breakdown names it "Unarmoured, level 5" (frame 64-A2). With armour worn, the armour's figure is used and `armourClass` is not. The pack writes both `armourClass` and `acBonus` today (#596 item 8); they say different things (a base and a bonus), so both are read: `acBonus` always counted (cs-7), `armourClass` only unarmoured (Assumption 3).

**Docs to update:** 07 (G-61's line: read); 05 (Armour class). 11 G-61. 09: the pp-8 line.

## pp-9. A table named in a spell's notes draws (item 72)

Francis (Q2): "Yes".

A `tableRef` block (the book format's "Table by id") draws its table where it stands, as a titled table block draws, in a spell's notes and in a class ability on the library's browse page. A table the viewer may not see (GM-only, for a player) draws nothing, not even its title (hard rule 5; Assumption 4). A reference the reader cannot find draws nothing, and `pack:check` names it (to confirm at the spec).

**Docs to update:** 07 (the book format: `tableRef` read in spells and abilities). 09: the pp-9 line.

## pp-10. Link marks in an item's plain notes (item 26)

Francis (Q13): "All in".

An item's plain `notes` read link marks as 07's Links say, drawn with the existing link part. No new screen: approved from a picture of the real screen at sitting C (pp-20).

**Docs to update:** 07 (Links: item notes). 09: the pp-10 line.

## pp-11. A class weapon rule that bars a weapon (item 13) ⚑ 1

Francis (Q14): "Both in" (13 and 14, format ruling first).

**A — Builder.** A `weaponRules` entry (eq-7) may carry **`bars: { classCategories?, classes?, races? }`**: the class categories, class ids and kindred ids that may never use a weapon of this category, whatever their list or another rule allows. Invented: `{ "category": "hand-cannon", "classCategories": ["martial"], "bars": { "classCategories": ["lettered"], "races": ["reed-folk"] }, "note": "Too loud for the lettered." }`. The equip check reads a bar before any allow; a barred weapon is refused, its pop-up naming the rule and its note.

**B — Critic.**
1. A class whose own `weaponsAllowed` names the item by id: does a bar still win? The book's ban on a category should beat a list written by hand, but it breaks "the list decides" (mb-4's `exceptClasses`).
2. Kindreds already have `weaponsAllowed` (eq-2) with `exclude` by id; a second place for a kindred's ban is two homes for one fact.
3. A bar on a category reaches a magic weapon only if its base is read (pp-6 first).
4. A character already holding a newly barred weapon (a pack updated mid-campaign).

**Synthesis (the lean).** As A, with: a bar wins over every allow, the class's own list included, since the bar is the book's sentence about the category (the rule's `note` says so in the pop-up); `exceptClasses` keeps its meaning (the rule does not apply to them, so neither does its bar); `races` in `bars` is kept because kindred limits by category have no other home (a kindred's `exclude` is by id); the base is read (pp-6); gear already held shows as a disallowed state, as today ("a pack already in a disallowed state shows it", 05). `pack:check` notes a `bars` naming a category, class or kindred no pack has.
**Alternative B:** a rule with `classCategories` reversed by `"deny": true` (a second entry per category). Shorter to write, but two entries for one category break "the first rule for a category is read" (eq-7).

**Ruled at sitting A (5 Dec):** ⚑ 1, Francis: "A". The lean as written: `bars` on a `weaponRules` entry, a bar beating every allow.

**Docs to update:** 07 (Equipment, eq-7: `bars`); `pack-checker.md` (the note); 05 (Weapon rules). 09: the pp-11 line (with the ruling's result).

## pp-12. An option that lets some classes wear an armour their list forbids (item 14) ⚑ 2

Francis (Q14): "Both in".

**A — Builder.** No new field. Any entry may carry `byOption` (of-3), a class's included: `"byOption": { "heavy-mail-for-all=on": { "armourAllowed": { "types": ["light", "medium", "heavy"], "shields": true } } }`. A supplement's class follows a setting's option through ZS-T3's cross-pack key (read by cl-1). The app's work: the equip check reads the class as its `byOption` merges it, the one reader cl-1 makes for races.

**B — Critic.**
1. `byOption` replaces `armourAllowed` whole: the pack must repeat the class's own types and shields, and a typo narrows the list.
2. "Some classes" in the book may be by category, not by id: one patch (`patches[]` with `match: { kind: "class", ids }`) does it once, without touching each class.
3. The twin of `weaponsAllowed.optional { ids, option }` would be `armourAllowed.optional { types, option }`: a closer fit to the book's "may also wear".
4. Armour worn when the option is turned off.

**Synthesis (the lean).** As A: no new field; `byOption` on the class, or a `patches[]` entry for several classes (of-13), both existing shapes. `pack:check` already lists a `byOption` that narrows; the spec checks it notes an `armourAllowed` under `byOption` that drops a type the base had (technical). Armour worn when the option is turned off stays worn, shown as a disallowed state, as today. **Alternative B:** `armourAllowed.optional: { types, option }`, the weapons' twin: one more shape, but reads as the book does.

**Ruled at sitting A (5 Dec):** ⚑ 2, Francis: "A". The lean as written: no new field; `byOption` on the class or a `patches[]` entry, the equip check reading the merged class.

**Docs to update:** 07 (classes: the equip check reads the merged class; an example under `armourAllowed`); 05 (Equipping). 09: the pp-12 line.

## pp-13. Minor spells known by level for extra classes; a class with no spell list (item 28) ⚑ 3

Francis (Q2): "Yes" (28 in).

**A — Builder.** A pack gives extra classes a count of minor spells known by level through a patch behind an option, off by default (#596 item 25). Today a patch cannot add a section holding a list (F3), so `spellcasting.known.byLevel` cannot be added to another pack's class. ZS-T1's form (3), read by cl-3, allows it: `"change": { "spellcasting": { "known": { "byLevel": [ … ], "listLevel": 0 } } }` on a class with no `spellcasting`. A class with no spell list then needs a list to pick from: one new field, **`spellcasting.known.listId`**, the list the minor spells come from, defaulting to `spellcasting.listId`.

**B — Critic.**
1. A class whose `spellcasting` holds only `known` becomes a caster everywhere the app tests for `spellcasting`: the spell book, `blockedBy`, the casting status, gates by `castingType`.
2. A patch onto a class that already has `spellcasting` must add `known` without replacing the section (a set into an object, of-14, already does it).
3. Creation: the first spells step must offer the minor picks to such a class, and level-up the next count.
4. `castingType` is needed by gates (`blockedBy.castingTypes`); a minor-only class has none.

**Synthesis (the lean).** As A, with: a class whose `spellcasting` holds `known` and no `listId` or slots is a **caster of minor spells only**: the spells step offers its minor picks (creation and level-up, by `known.byLevel`), the sheet shows them as known entries (G-49), and it has no slots and no spell book of its own; `castingType`, when the patch leaves it out, is read from the list named by `known.listId` (the list's `castingType`, else `arcane`; to confirm against the packs at the spec). `pack:check` notes a `known` with no list to read from. **Alternative B:** a rules-set field `minorSpells: { forClasses, byLevel, listId }`, one home outside the classes: shorter for many classes, but a second shape for what `known` already is.

**Ruled at sitting A (5 Dec):** ⚑ 3, Francis: "A". The lean as written: ZS-T1's patch form adds `spellcasting.known`; one new field, `known.listId`; such a class a caster of minor spells only.

**Docs to update:** 07 (`spellcasting.known.listId`; a minor-only caster; ZS-T1's example); `pack-checker.md`; 05 (Magic, minor spells). 11 (a row if none covers it: to add with the ruling). 09: the pp-13 line.

## pp-14. The kindred's and class's traits, with their bonuses counted (item 34)

Francis (Q8): "In".

**A — Builder.** The Traits section is built (cs-7: chips by source on the full sheet and the sheet beside the Player screen). What is missing is the counting (G-85, G-276, G-278): a kindred's `acBonus` (with its `when`), a class's progression `acBonus` (built) and a trait-list entry's `acBonus` count into the armour class; a kindred's and a trait entry's `saveBonus` into the saves (the save bonus rules of 2026-11-25); a kindred's XP bonus into the Experience bonus; a kindred's retainer loyalty into its retainers' loyalty; `grantsTempHp.byLevel` gives the row for the character's level. Each counted part is a row in its figure's Breakdown, named by its source ("Stone kin", "Bark hide"), and a chip whose trait counts says so in the quiet colour (", counted in AC"), as ", lv N" does.

**B — Critic.**
1. The chip's added words make chips longer; on a phone a group may fold sooner. The Breakdown alone may be enough.
2. A bonus with a `when` ("in the dark") is not always on: it must not count into the figure (05, Save bonuses in the number: at times, a caption).
3. Retainer loyalty has no screen until M9's retainers; counting it now has nowhere to show.
4. Bonus hit points by level: whether they are temporary (a status) or added to the maximum is the pack's `duration`.

**Synthesis.** As A, with: a bonus with a `when` shows at times, never counted in (the 2026-11-25 rule, one rule for AC and saves); the trait's entry gains one labelled line, **Counts**, saying what it adds and where ("+1 to armour class", "+10 % to experience", "+1 to your retainers' loyalty"), drawn in frame 64-A3; the chip's added word was drawn as a proposal (critique 2), for Francis to keep or drop, and is dropped (below); retainer loyalty is counted where loyalty is shown today (the hireling's loyalty line, if any) and otherwise is the entry's Counts line alone until M9 (Assumption 5); `grantsTempHp.byLevel` is read where `grantsTempHp` is read (M7's temporary hit points), its row chosen by level.

**Ruled at sitting A (5 Dec):** critique finding 1 (the page's row 2), among Francis's picks, "1,4,6": **no ", counts" on a trait's chip**; the figures' Breakdowns and the entry's Counts line say what a trait counts. Frames 64-A1 to A6 redrawn. Page 64 approved with fixes: "Approve".

**Docs to update:** 05 (the sheet: Traits, Armour class, Experience bonus, retainers' loyalty); 06 (Traits section: the Counts line, and no added word on the chip; Breakdown: the source rows), the page now approved; 07 (ZS-T8, ZS-T11: read). 11 G-85, G-276, G-278. 09: the pp-14 line.

## pp-15. A save tile's short word, and a light rule's words (item 54) ⚑ 4, ⚑ 5

Francis (Q6): "Both".

**The short word (G-222). A — Builder.** `saveBonus` entries `{ bonus, vs, saves? }` gain **`short`**: the word the save tile's at-times line uses in place of `vs` ("11 vs rot" for "marsh-rot fever"); the Breakdown and every other place keep `vs` whole. The same `short` on `saveBonusByCon` and on a `saveModifiers` entry.
**B — Critic.** The brief says "a condition's short word": the at-times words name a condition, but most are not a `conditions` entry, so the word belongs beside `vs`, not on a condition. Too long a `short` brings the wrap back; and two bonuses with the same `vs` and different `short`s read as two conditions.
**Synthesis (the lean, ⚑ 4).** As A: `short` beside `vs`, one or two words; `pack:check` notes a `short` over 12 letters and two entries with one `vs` and different `short`s. Without `short` the tile wraps the whole words, as ruled on 2026-11-25. Frame 64-B1.

**The light rule's words (G-223). A — Builder.** A light type's **`notes`** (already in 07) are read as "The rule" under the Light pop-up's state (PL8), plain words with link marks; with none, no line. No new field.
**B — Critic.** `notes` may hold a reminder, not the rule; a new `rule` field would say what it is for. But a light type's `notes` show nowhere a player reads today, so there is nothing to clash with.
**Synthesis (the lean, ⚑ 5).** As A: `notes` read as "The rule". **Alternative B:** a new `rule` field, `notes` kept for the rules browser. Frame 64-B2.

**Ruled at sitting A (5 Dec):** ⚑ 4, Francis: "A": `short` beside `vs`, as written. ⚑ 5, Francis: "A": the light type's `notes` read as "The rule", no new field. Critique finding 4 (the page's row 5, a short word can lose meaning), among his picks, "1,4,6", applied as the critique proposed: **the tile is heard with the whole words** (a screen reader reads "Doom 12, 10 vs marsh-rot fever"), the Breakdown says them whole, and `pack:check`'s 12-letter note stands; the short word is only what the eye reads on the tile. The drawing is unchanged.

**Docs to update:** 07 (`saveBonus.short`; `lightTypes[].notes` read by the Light pop-up); `pack-checker.md`; 06 (Save row's at-times line, heard with the whole words; the Light pop-up). 11 G-222, G-223. 10 (the G-222 line). 09: the pp-15 line.

## pp-16. A condition's length read and counted down (item 46) ⚑ 6, ⚑ 7

Francis (Q4): "In".

**A — Builder.** + Status reads a condition's `duration` (AS-T1, the spell's shape): `{ value, unit }` and `{ formula, unit }` set the timer at once; `{ roll, unit }` asks the GM for the roll (a field with the dice named; the GM may type it); words set no timer and show as the status's length. Units: `round`, `turn`, `hour`, `day` on the clock (days move with travel and downtime), and two the format lacks: **`rest`** (`{ "value": 1, "unit": "rest" }`: ends at the next rest the party takes; "until a night's rest"), and the formula's variables **`level`** (the caster's level) and **`spellLevel`** (the level of the spell that caused it). The status counts down with the clock and ends on its own.

**B — Critic.**
1. A status put on by hand has no caster: `level` and `spellLevel` are unknown.
2. A rest: which one? A short rest in a fight's lull, or a night's sleep? Packs differ.
3. `defaultRounds` and `duration` on one condition: which wins?
4. A secret length (G-10, `durationHidden`): a player's ring shows "time hidden".
5. When the clock jumps (a day's travel), several statuses end at once.

**Synthesis (the lean, ⚑ 6).** As A, with: `level` and `spellLevel` come from the cast when a spell's `conditionId` puts the status on; put on by hand, + Status asks for the one it needs ("Caster's level", a figure stepper; "Spell's level"), pre-filled from the GM's last answer for that condition (Assumption 6); `rest` means the rest the rules set calls a night's (its rest flow, B5); a rest of another kind would be a word, ◈ until a pack needs it; `duration` wins over `defaultRounds` outside a fight, `defaultRounds` stays the fight's; `durationHidden` keeps the ring's "time hidden"; a jump that ends several statuses gives one toast naming them ("3 statuses ended: …").
**⚑ 7, what shows when it ends (frame 64-C3).** The lean: the ring goes at once; one toast to the character's player and the GM, "Reed-pollen sneeze ended for Bram."; the log line ("ended: its time ran out"). No Undo on the toast (nothing was done by a person; the GM can put it on again). The ring's "ran out" state (06) is then not used for a timed condition.

**Ruled at sitting A (5 Dec):** ⚑ 6, Francis: "A". The lean as written: unit `rest`, `level` and `spellLevel` from the cast, else asked at + Status. ⚑ 7, Francis: "A". The lean as written: the ring goes, one toast to the player and the GM, the log line, no Undo. Critique finding 6 (the page's row 7, "until you rest" under a dashed ring reads as no end), among his picks, "1,4,6", applied as the critique's one alternative: **a status lasting until a rest shows a full ring** until the rest (06's "past the span: a full ring"), not the dashed track, which stays "no end" (Assumption 9). Frames 64-A1 to A4, C1 to C3 and C5 to C7 redrawn.

**Docs to update:** 07 (AS-T1: read; unit `rest`; `level` and `spellLevel` for conditions); 05 (Statuses: timed); 06 (Status ring and its sheet: the time left in days and rests, a rest's full ring; the end toast). 11 G-289. 09: the pp-16 line.

## pp-17. A cap on effects running at once, the oldest ending (item 47) ⚑ 8, ⚑ 9

Francis (Q5): "In".

**A — Builder.** A class ability may carry **`cap: { count | byLevel, conditions: [condition ids] }`**: how many of those conditions the character may have running at once, put on by them. Invented: `{ "name": "Lantern wards", "cap": { "byLevel": [{ "level": 1, "count": 2 }, { "level": 5, "count": 3 }], "conditions": ["mist-ward", "lamp-ward"] } }`. When a new one passes the cap, the oldest ends.

**B — Critic.**
1. Who "put it on"? A status set by the GM from + Status has the GM as Set by. The cap needs the caster.
2. The effects may sit on several characters (a ward on each of three friends).
3. "Oldest": by when it was put on, or by time left?
4. Ending an effect without asking is surprising: the player may have wanted another one ended.

**Synthesis (the lean, ⚑ 8).** As A, with: the cap counts the statuses of those conditions whose **Source** is the character, on anyone; + Status asks "Whose?" for a capped condition when the GM puts it on by hand (the casters who have the ability); "oldest" is the earliest put on. **⚑ 9, what shows (frame 64-D1).** The lean was: no confirm (rule 10): the oldest ends at once, one toast names both, with Undo. The status sheet of a capped effect says "2 of 2 running".

**Ruled at sitting A (5 Dec):** ⚑ 8, Francis: "A". The lean as written: `cap` on the class ability, naming its conditions, counted per caster by Source. ⚑ 9, Francis: **"Ask first"**, not the lean. When a caster at the cap puts on a new capped effect, **a pop-up asks which running effect ends** before the new one goes on ("Which ward ends?", frames 64-D1 and 64-D3, redrawn): the Player tab's pop-up you act in (tfb-1; the centred card on a tablet, the sheet from the foot on a phone), with one full-width row for each running effect, the oldest first and named so ("The oldest. 2 turns left"), each row ending that effect and putting the new one on at once, as the Light pick's rows act ("Which light?", page 35). Nothing is picked first; no accent; no Got it. **Nothing ends until they choose**: ✕, Escape or a tap outside closes it and the new effect does not go on. This is a **named exception to hard rule 10** (undo over confirm: a dialog only for an irreversible or high-cost action), ruled knowingly by Francis: ending a ward on another character is the caster's choice to make, not the app's. What shows after the choice: the new ring appears, the chosen effect's ring goes from its wearer, the log keeps one line naming both, and the wearer's player and the GM get one toast, as ⚑ 7's ("Mist ward ended for Bram."), with no Undo (the caster has just chosen it) — Francis, asked after the redraw whether the wearer gets a toast: "Yes, a toast". The status sheet keeps "2 of 2 running" (64-D2, unchanged). Critique finding 8 (the page's row 8, ending someone's effect without asking) is overtaken: nothing ends without the caster's choice.

**Docs to update:** 07 (a class ability's `cap`, ZS-F13); `pack-checker.md`; 05 (Statuses: the cap, asked first); 06 (the pop-up "Which ward ends?" and its rows; the status sheet's line; rule 10's exception); 11 G-270 (its proposed answer still says the app ends the oldest: to bring in line at the spec). 09: the pp-17 line, and the `[ui]` line for the exception to rule 10.

## pp-18. The parking lot

Francis: (Q2) "Yes"; (Q3) "Parking lot 40"; (Q9) "Yes: these five wait for the phased plan"; (Q11) "42-43 parking lot"; (Q15) "Yes".

| Items | Goes to |
|---|---|
| 39 three ways to cast (G-259); 48 a spell and an item change each other's figures (G-271) | Their own loops |
| 40 a form that changes the sheet (G-262) | Its own loop |
| 37, 38, 41, 44, 45 (G-260, G-261, ZS-F9, G-269, G-283) | The phased plan after all packs are in |
| 42 XP fields unread (G-244, G-36, G-37) | An XP loop |
| 43 the character file (G-245) | Its own loop |
| 16, 17, 19, 21, 22 (#596, 4 Dec items 10, 5, 8; G-275, G-279, G-280, G-246, G-264) | A later gear loop |
| 20 setting items have no slot figure | The Pack Creator |

**Docs to update:** 08 (Later / maybe); 11 (the rows' statuses). 09: the pp-18 line.

## pp-19. A small fixes loop after this one

Francis: "And yes fixes loop".

After the creation loop and this one: a small fixes loop for items 3, 6, 7, 71 and 59 (#596 items 3, 26, 1, 2; 4 Dec item 15).

**Docs to update:** 08 (Later / maybe). 09: the pp-19 line.

## pp-20. One mockup page, four drawings

Francis (Q17): "Yes".

Page 64 draws: A the traits and their counted bonuses (pp-14); B a save tile's short word and "The rule" in the Light pop-up (pp-15); C a timed condition, its time left and its end (pp-16); D a caster at the cap asked which effect ends (pp-17; drawn first as the oldest ending, redrawn to ⚑ 9's ruling). Everything else in the loop that a person sees (pp-4, pp-5, pp-7, pp-9, pp-10, pp-11, pp-12, pp-13) is approved from pictures of the real screen at sitting C.

**Ruled at sitting A (5 Dec):** page 64 **approved with fixes**, Francis: "Approve" (asked: approve page 64 with fixes 1, 4, 6 and frame D redrawn, ask first?). The fixes are drawn (see the header's Mockup line). The phone frames are Claude's, approved by Home One.

**Docs to update:** `design/mockups/index.md` (page 64's rows, approved 2026-12-05). 09: the pp-20 line.

## Assumptions (the designer's, for Francis to correct)
1. A status already on a character when its condition's option is turned off stays until taken off (pp-4).
2. Gear with a weapon block is never refused in hand; the GM judges its use as a weapon (pp-5).
3. `armourClass` (unarmoured base) and `acBonus` (always counted) are both read (pp-8).
4. A `tableRef` to a table the viewer may not see draws nothing, title included (pp-9).
5. Retainer loyalty from a kindred is shown in the trait's Counts line until M9's retainers have a loyalty figure (pp-14).
6. + Status remembers the GM's last caster's level for a condition (pp-16).
7. Overtaken (5 Dec): the designer assumed no toast after the choice in "Which ward ends?"; Francis ruled the wearer's player and the GM get one (pp-17).
8. When the GM puts a capped effect on by hand for a caster at the cap (+ Status, "Whose?"), the same pop-up asks the GM which effect ends (pp-17).
9. Critique finding 6 offered one change, "a full ring until the rest"; Francis's pick is read as that change (pp-16).

## Left open
- ◈ A rest other than a night's, as a condition's length (pp-16), until a pack needs it.
- ◈ The words of the toasts, the Counts lines and the pop-up "Which ward ends?" beyond their leads are the voice guide's; the drawings' words are a draft.
