---
status: written 2026-12-04 by /to-spec; sitting B next
loop: 10, one spec
rulings: the island keep survey's doubts, ruled with Francis on 2026-12-04 (AS-S1 to S4, AS-F1 to F7) and by the driver (AS-T1 to T4, technical); the private survey and answers files are on the PC and in Drive; the doubt file is in the private notes
intents: Francis's work order of 2026-12-04, step 2 "Adventure pack import" ("1. Full build 2. Every build needs spec 3. Both can run"); the adventure picked 2026-12-04 ("Island keep")
mockups: none: no screen (every visible change is on the app-gaps list, Out of Scope)
order: tickets 1 to 3 follow the zine's matching tickets (same files: 07, the checker, 11); the private build starts after this spec is merged to `main`; the app's reading of the new fields waits for the work order's step 4
estimate: repository tickets 2 / 3 / 5 builder turns, low / likely / high; the private build (nine parts) is not estimated here
---

# Spec: the island keep adventure rebuilt on the rebuilt setting

Loop 10. The island keep adventure was built in November up to its third area, on the old setting. It is rebuilt from the book with the pack creation skill, under a new id beside the old one, on `classic-advanced-2`. The survey is done and every doubt is ruled. This spec says what the repository must hold for the build: the format lines in 07, the checker's new checks, the rows for the app-gaps list in 11, and the neutral id. The pack stays private. Every example is invented.

**In plain words, for Francis:**
1. The Pack Creator rebuilds the whole book in nine parts: a GM toolkit, rumours and hooks, the harbour, the beach, the grounds, the cellar, and the keep's three levels. Each part is off until the GM allows it.
2. The three areas built in November are read again from the book. The old links, times and your November rulings are the starting sketch; only differences are asked. Every drawn link is marked as added, with one picture per area for your approval.
3. Four pre-made characters whose classes come from another publication are freeform, with the book's class line in their notes.
4. Where you said "the app does it", the pack carries the data now and the rule shows as words with a button or a reference; the app work goes on the one app-gaps list for step 4.
5. Before the build: one docs ticket writes the new format lines, one ticket teaches the pack checker, one docs ticket writes the app-gaps rows. Nothing in the app changes.

## Problem Statement

The old island keep pack points at the old setting, has no parts, holds only three of its areas, and carries 138 links no picture ever approved. A campaign on the rebuilt setting has no adventure to run. The survey found 15 doubts; eight need format lines or checker checks that do not exist.

## Solution

The format and the checker learn the ruled shapes first (tickets 1 and 2). Then the Pack Creator builds the adventure on `classic-advanced-2` 0.7.1 with the skill and the ruled answers, and hands it over to Drive import. What the app can't play yet shows as words, each with its button or reference, and becomes a row in 11 (ticket 3) for step 4.

## User Stories

1. As Francis, I want the whole book rebuilt, not only three areas, so that the party can reach the keep's levels.
2. As Francis, I want the new pack under a new id beside the old one, so that nothing that uses the old pack changes.
3. As a GM, I want nine parts, each off until I allow it, so that I open the adventure area by area.
4. As a GM, I want the keep's cellar and three levels as parts of their own, so that I allow one level at a time.
5. As a GM, I want my November rulings kept as the starting sketch, so that I am not asked them again.
6. As a GM, I want every drawn link marked as added, with one picture per area, so that I approve each area's links once.
7. As a GM, I want the four outside-class pre-mades as freeform characters with their class line in notes, so that a player can still pick one.
8. As a GM, I want a room's own rolls carried as data beside the area's check, so that the app can prompt them later and I roll them by button now.
9. As a GM, I want an encounter row that happens once marked so, so that the app can dim it later.
10. As a GM, I want a row that names a person to carry that person, so that the app can show whether they are dead or gone.
11. As a GM, I want a lasting change to a body as a condition with no end now, so that a later gained-trait shape can replace it and a remedy can take it away.
12. As a GM, I want the water check as a place rule with its table and button, so that I run it now and the app prompts it later.
13. As a GM, I want the returning ship as five timeline beats with a reminder, so that I know when it is in.
14. As a GM, I want the people at the fire and the pre-mades as one list, so that a replacement or a hireling comes from one place.
15. As the Pack Creator, I want a condition to carry a duration in turns, hours or days, and an adventure to carry conditions, so that a status times itself.
16. As the Pack Creator, I want a pre-made's sheet to carry gear with counts, coins, alignment, spells and its uses, so that a pre-made is complete.
17. As the Pack Creator, I want the "held by two people" warning to skip a common thing with no hidden truth, so that a trinket several people wear raises no false warning.
18. As the Pack Creator, I want a held line to be a treasure entry, so that a person's coin is handed out as coin.
19. As the Pack Creator, I want hidden things to take ids with the pack's code first, as the zine's, so that none replaces a setting entry.
20. As the Pack Creator, I want the stack checker to note an item category no pack in the stack defines, and a reference into another pack's toolkit part, so that a broken name is caught before import.
21. As Francis, I want every "the app does it" ruling as a row in 11, so that I plan them in phases at step 4.

## Implementation Decisions

**The private build** (the Pack Creator; not in the repository): nine parts, built in stages of the Pack Creator's choosing; the skill's checks per stage; the hand-over into Drive import. The private id is Francis's own slug (AS-S1); the repository names it by its alias (⚑ 1). `meta.code` stays the old one; `requires` names `classic-advanced-2` (min 0.7); a `meta.changelog`. The 23 reading questions of the private survey go to Francis with real examples and pages (his standing rule) before the stage that needs them.

**Parts** (AS-S2): one `toolkit` part (background, running it, endings, appendices, pre-mades); one `adventure` part for rumours and hooks; seven `adventure` parts: the harbour, the beach, the grounds, the cellar, level 1, level 2, level 3. The keep's opening pages (what the party knows, the arrival, the keep's table, eight stat blocks) sit in level 1's part (⚑ 2).

**The three built areas** (AS-S3): re-read from the book; every old entry id kept; the old links, times and rulings are the sketch; each link carries `added: true`; one picture per area for one approval; the 15 hidden things renamed through `replaces` (the code-first ids ruled for the zine).

**Format lines for 07** (ticket 1; each with its "What the app does with it" line, "not read yet: words meanwhile" where the app does not read it):

| Ruling | The line |
|---|---|
| AS-F1 | A place may carry `checks: [ … ]` in the exploration checks' shape (`every`, `chance`, `name`, `onHit` a table or a note), run beside the area's check, never in place of it |
| AS-F2 | A table row may carry `once: true`; a met row is campaign state |
| AS-F3 | A table row may carry `npcId` |
| AS-F4 | A lasting change is a condition with no length (AS-T1's shape); the gained-trait shape is step 4's |
| AS-F7 | A pre-made may carry `npcId` and the place it stands at; a crowd's person entry carries its count in words |
| AS-T1 | A condition may carry `duration` in the spell's shape; 07's adventure section says an adventure may carry `conditions` |
| AS-T2 | A pre-made carries `items: [{ itemRef \| name, qty }]`, `coins`, `alignment`, `spells`, and `use` as a list; `itemRefs` stays readable |
| AS-T4 | A held line may be a treasure entry (`text`, `value`, `coins`, `valueOf`) |
| Survey note 3 | `hiddenUntilSearched` gets its "What the app does with it" line |

**Pack checker** (ticket 2): each new shape above is accepted with no "unknown field" note; and:
- AS-T3: the "an item held by two people" warning skips an item with no hidden truth (not unidentified, not cursed, no `magicItem` on the line).
- Survey note 1: with `--stack`, an item whose category no pack in the stack defines is noted. Check first on `main`'s checker (the survey ran an older copy).
- Survey note 2: with `--stack`, a reference into another pack's `toolkit` part is noted (the GM can switch that part off).

**The rows in 11** (ticket 3): one row per app gap in the survey's "App gaps" section (AS-F1 to F7, as ruled); where a gap joins an existing row (G-29 for AS-F3, G-256 for AS-F6, G-255 and G-253 for AS-F7), the pack joins its "Seen in" instead. The ten causes the zine shares add this pack to the zine's rows (written by the zine's ticket) as "Seen in". AS-F4's row says the gained trait can be taken away by a remedy (Francis's example: a curse-lifting spell). AS-F2's row says the notice is in words only. Neutral words; no page, roll or rules text.

**Other docs:** `docs/00-start-here.md` gains the alias in the neutral id list; `docs/09-new/<branch>.md` one `[adventure]` line per ruling (AS-S1 to S4, F1 to F7, T1 to T4), neutral words; `docs/pack-checker.md` one line per new check.

**Not changed:** the importer, the stack, the Scene and place screens, every screen. The app reading any new field is step 4's.

## Testing Decisions

**A good test here** runs the checker on a small invented pack and asserts its notes, never how the checker walks the pack.

**The seam:** `pack:check` and `pack:check --stack` on invented fixture packs (no new seam), as the zine's spec. Prior art: the adventure checks (`pack-adventure-marks`, `pack-premades`, `pack-treasure-items`), the stack tests (`pack-stack`). Each test's purpose is written first as a plain sentence.

**Docs tickets:** `npm run docs:check`, the pre-commit name scan and the denylist scan.

**The pack** is checked by the skill's own checks (private): `pack:check`, the stack check with `classic-advanced-2`, the text and value checks by script, the bench import, reviewer rounds until clean, and the link pictures for Francis.

## Out of Scope

- Any app change: room rolls on the clock, dimmed rows, gained traits, the water check, the death-flow list. They are rows in 11 for step 4.
- Any screen or mockup.
- The other two adventures that name the old setting (valley town, the dungeon in volumes): not picked.
- The four outside classes as a pack of their own.
- Moving anything from an old campaign.

## Further Notes

**⚑ for sitting B**
1. **The repository alias** for Francis's slug (the zine took `zine-collection`). Lean: `island-keep-2`.
2. **The keep's opening pages** (what the party knows, the arrival, the keep's table, eight stat blocks) belong to no one level. Lean: level 1's part, where the arrival is.
3. **Ticket order:** tickets 1 to 3 touch the same files as the zine's tickets (07, the checker, 11), so each is blocked by the zine's matching ticket. The private build does not wait for them (it writes the ruled fields and lists the checker's notes per stage, as the zine's). Confirm.

**Assumptions (each could become a doubt):**
1. The survey's counts hold: 468 plan lines, about 445 ids, nine parts, no option, group or patch on the setting.
2. The 23 reading questions are the build's, asked with real examples before the stage that needs them.
3. The survey's notes 1 and 2 are checker gaps (technical), not format doubts.

**Caveats:** stat-block and boxed pages were read from the text layer; one die is unreadable on the page itself; no reviewer round was run on the survey; the stack check ran on an older checker copy.
