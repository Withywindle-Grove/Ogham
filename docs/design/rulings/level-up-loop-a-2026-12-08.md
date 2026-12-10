---
status: pending
milestone: the level-up loop, sitting A (lu-1 to lu-32, from the paper dry run of 8 Dec 2026; Francis confirmed all 8 Dec): from XP gained to the sheet updated, the gates on levelling, the GM's exception
absorbed-into: `docs/09-new/claude-project-thread-c2mhv5.md` (the 09 lines). Not yet absorbed: 05 to 08 and 11, which the spec carries
supersedes: none. Changes 05 "XP and levels" where each ruling says; keeps E36 (Who shares), E43 (Learn a spell), E44 (fixed HP gains), mg-3 and mg-11 (cantrips at level-up, page 68)
---

# The level-up loop: sitting A, 8 December 2026

The intent is `docs/intents/level-up-loop-2026-12-08.md`. The walk, with Francis's answers word for word, is `docs/design/notes/level-up-dry-run-notes.md`. Pack facts come from a private read of the packs (notes repository, `scratch/level-up-loop/pack-check.md`); their rules and numbers stay there. Gaining a level only.

Ruled before the run (Francis, 8 Dec): four gate kinds, provided by packs (none, place-gated, time-gated, requirement-gated); gates can combine (training that must also happen in downtime, in a town); the GM can give XP or a level outside the rules; level-up finishes before the Magic tab loop.

## Party XP (the bank)

| Id | Ruling | Changes |
|---|---|---|
| lu-1 | The XP waiting pot is **party XP**, shared until given out; players and GM both see it, labelled as party XP | 05: the pot was GM-only |
| lu-2 | XP from foes and from setting sources goes into party XP at once and waits there until the party is back in safety | 05, XP waiting |
| lu-3 | Treasure XP counts only when the treasure reaches a settlement, and once per treasure (a second return counts nothing) | 05: Split Loot's "Treasure · N" line |
| lu-4 | The GM can give XP at any time, to characters or into party XP; rare, so out of the way | 05 |
| lu-5 | Core sources: foes, treasure, the GM's say (the classic setting's). Every other source is modelled when a pack brings it, each flagged as a gap; homebrew may add sources | 07, 11 |
| lu-6 | Party XP holds one bucket per source, as the pack lists them | 05, 07 |
| lu-7 | On the return to safety, all the treasure the setting counts goes in: non-magical, and magical only where an optional rule says so | 05, 07 |
| lu-9 | One Safe mark serves foe XP and treasure XP; a wayside inn is a very small settlement | 05 |

## The share-out

| Id | Ruling | Changes |
|---|---|---|
| lu-8 | The "Back in safety" arrival card gains "Share party XP · N"; the GM taps it and checks the split; nothing is shared by itself | 05, 06 |
| lu-10 | Tapping a character's XP (player or GM) shows a table of its sources: each bucket's part and each bonus, named | 05 (was a one-line sum) |
| lu-11 | A party table shows the split: each character, and each retainer or follower at the pack's fraction; the same table for treasure in Split Loot | 05, 06 |
| lu-12 | The pack's one-level-per-session rule is applied by the app (the excess as the pack says), shown "Capped · N lost", with Keep for a house rule. Rare, but modelled | 05: Cap / Keep was the GM's pick each time |

## The gate

| Id | Ruling | Changes |
|---|---|---|
| lu-13 | "Ready to level" is a notice in the player's Notices box; when a rule needs downtime, the notice says so, and it shows on the downtime screen too once built | 05 (was an Urgent-strip badge) |
| lu-14 | The place gate holds the XP award; the time and requirement gates hold taking the level. Each setting has its own gates, or none: the pack says | 05: Downtime only / Any time, Ask the GM; 07 `levelUp.when` |
| lu-15 | One badge; its card names what is still needed, one row each with Rules › | 05 |

## Training (a requirement)

| Id | Ruling | Changes |
|---|---|---|
| lu-16 | The GM has a list of mentors from every loaded pack (class, level, place) and can share a mentor's place with the player; training starts at the mentor's place, or anywhere when alone | new; G-32 |
| lu-19 | The GM can mark an existing NPC as a mentor; that adds them to the list | new |
| lu-17 | The player asks for training during downtime, on the downtime screen; the GM allows; the cost leaves the purse then | new |
| lu-18 | XP during training follows the pack: where it says none, the share is lost and shown so, with Keep for a house rule | new |

## The level-up itself

| Id | Ruling | Changes |
|---|---|---|
| lu-20 | The preview has four groups, every line with its source and Rules ›: Hit points; What changes (old → new); New abilities; Choices to make | 05, 06 (the R1 preview) |
| lu-21 | Packs give each level-scaled ability its level, so the preview lists it; until a pack is updated, "Read your class's level rules ›" too | pack task; 07 |
| lu-22 | The player confirms alone; the GM sees the log line | 05 as written |
| lu-23 | Choices use creation's pickers; later-level picks have one pack shape, 07's `atLevels` trait list (G-263) | 07; pack task |
| lu-24 | A class whose spells come only from books found in play gains no spell at level-up; not a gap | none |
| lu-25 | Every choice is made before Confirm; no "decide later". A player who can't decide leaves, and the level keeps waiting | new |
| lu-26 | Confirm applies everything at once, one toast with Undo; the GM's log line names the level and any mentor | 05 |
| lu-27 | A patron's garb tier reached at level-up goes into the Pack at once, free, as at creation (#596 item 24) | 05, 07 |

## The GM's exception

| Id | Ruling | Changes |
|---|---|---|
| lu-28 | "Give XP or a level…" under the GM console's ⋯: XP to characters, XP to party XP, or a level now, with a reason; logged | new |
| lu-29 | XP the GM gives straight to a character, and a level the GM gives, are taken at once, with no gate; GM XP put into party XP waits for safety | new |
| lu-30 | A level the GM gives raises the character's XP to that level's threshold when below; XP never drops | new |

## Undo

| Id | Ruling | Changes |
|---|---|---|
| lu-31 | Undo of a level is a reversing event: all it brought comes off, the level waits again, the preview reopens with the earlier picks; training stays done and its cost spent | new |
| lu-32 | The player undoes from the toast; after it, only the GM, from the log | new |

## Not walked (already covered or for later)
- Several levels pending run one preview after another (05). HP roll tiles and fixed gains (E44, G-250).
- Kindred grants by level (an ability's own `byLevel` table), skill points per level and a rune roll per level: in Choices to make (lu-20, lu-23), shapes for the pack session.
- A classless starting level graduating to level 1: its own loop (cl-8).
- Retainers levelling: with hirelings (M9); their share is in lu-11.

## Pack tasks (data, no app change)
- A gate as data, for each setting: kind, who judges safe, a requirement's time, cost, who may supply it (class, level above, place), the alone variant, a level cap per place, whether XP stops meanwhile; and the one-level rule's excess (G-32, G-244).
- XP sources as buckets (lu-6); a counted mark for treasure (lu-3 needs stored data: a migration, later).
- Mentors as data (lu-16). Levels on level-scaled abilities (lu-21). fae-woodland's fighter talents to `atLevels` (lu-23). Restore the training option the rebuilt classic pack lost.

## Docs to update (with the spec)
05 XP and levels (all of the above); 06 Award XP, XP and level up, the preview, the Notices box, the console's ⋯, Components; 07 `levelUp`, `xp`, a gate and mentor shape, `atLevels`; 08 the level-up loop row; 10 none; 11 G-32, G-244, G-250, G-263 statuses and new rows for the XP sources and the treasure mark.
