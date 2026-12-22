---
status: built, merged 2026-12-04 (PR #594). Sitting B done 2026-12-04 (test seams: as described); tickets #583 (#585 to #588)
loop: 9, one spec
rulings: the zine survey's doubts, ruled with Francis on 2026-12-04 (ZS-S1 to S9, ZS-F1 to F21) and by the driver (ZS-T1 to T14, technical); the private survey and answers files sit beside the pack in Drive; the doubt file is in the private notes
intents: Francis's work order of 2026-12-04, step 1 "Zine pack import" ("1. Full build 2. Every build needs spec")
mockups: none: no screen (every visible change is on the app-gaps list, Out of Scope)
order: tickets 1 to 4 may run during the work order's pause (docs and the checker only: no player or GM sees them); the private build starts after this spec is merged to `main`; the app's reading of the new fields waits for step 4
estimate: repository tickets 3 / 4 / 6 builder turns, low / likely / high; the private build (seven stages) is not estimated here
---

# Spec: the zine rebuilt on the rebuilt setting

Loop 9. The zine pack (`zine-compendium`, built before the format could hold a supplement) is rebuilt from its seven issues with the pack creation skill, under a new id beside the old one, on the rebuilt setting (`classic-advanced-2`). The survey is done and every doubt is ruled. This spec says what the repository must hold for the build: the format lines in 07, the pack checker's new checks, the rows for the app-gaps list in 11, and the neutral id. The pack itself stays private. Every example is invented.

**In plain words, for Francis:**
1. The Pack Creator builds the zine in seven stages, one per issue, issue 7 included (it was never built). Each stage is checked like the setting's were.
2. The issues' five short adventures become adventure parts inside the zine, each off until the GM allows it. The four old adventure packs are not rebuilt.
3. Each article is its own part. Its buyable things (gear, poisons, brews) sit under the article's own option; its creatures, tables and advice sit in a GM toolkit part. So an article has at most two switches.
4. The zine's classes, kindreds and kindred classes are meant to show in the setting's own lists. Until the app can (high priority at step 4), they sit in the zine's own three lists.
5. Hidden items take ids with the zine's code first, so they never replace a setting item.
6. Where you said "the app does it", the pack carries the data now and the rule shows as words with its reference on the player tab; the app work goes on the one app-gaps list for step 4.
7. Before the build: one docs ticket writes the new format lines, two tickets teach the pack checker the new shapes, one docs ticket writes the app-gaps rows. Nothing in the app changes.

## Problem Statement

The old zine pack points at the old setting, holds no parts, keeps its adventures in four separate packs, and lacks issue 7. A campaign on the rebuilt setting has no zine. The survey found 44 doubts; 14 of them need format lines and checker checks that do not exist, so the Pack Creator cannot build those entries as data and the checker cannot check them.

## Solution

The format and the checker learn the ruled shapes first (tickets 1 to 3). Then the Pack Creator builds the zine in seven stages on `classic-advanced-2` 0.7.1, with the skill and the ruled answers, and hands it over to Drive import. What the app can't play yet shows as words, each rule's reference readable on the player tab, and each becomes a row in 11 (ticket 4) for the app-gaps list Francis plans at step 4.

## User Stories

1. As Francis, I want the zine rebuilt from all seven issues, so that issue 7's class, rules and spells reach the table.
2. As Francis, I want the zine under a new id beside the old one, so that nothing that uses the old pack changes.
3. As a GM, I want the zine to stay a homebrew pack, so that it sits above the setting and wins its same-id entries, as before.
4. As a GM, I want each article as its own part, so that I switch the zine on article by article.
5. As a GM, I want an article's buyable things under the article's own option, so that I allow its gear, poisons or brews with one switch.
6. As a GM, I want an article's creatures, tables and advice in a toolkit part, so that my GM material is apart from the players' rules.
7. As a GM, I want each issue's adventure as an adventure part, off until I allow it, so that I run it when I want.
8. As a GM, I want the zine's classes, kindreds and kindred classes in the setting's own lists of each kind, so that a player meets one list per kind.
9. As a player, I want a class printed both as a class and as a kindred to be two entries, so that I can play it either way of creation.
10. As the Pack Creator, I want hidden items to take ids with the zine's code first, so that no zine item replaces a setting item now or after a setting update.
11. As the Pack Creator, I want a patch that reaches one member of a setting's list by its id or name, so that seven changes to setting entries are data, not words.
12. As the Pack Creator, I want an entry to follow a required pack's option, so that the zine's entries obey the setting's switches.
13. As the Pack Creator, I want a choice that needs another option's choice, so that the zine's casting choices show only where they apply.
14. As the Pack Creator, I want the shapes of T5 and T7 to T13 written in 07, so that the data is written once, ready for the app.
15. As the Pack Creator, I want fighters' perks picked at set levels as a trait list with its levels (F5), so that level-up can offer them.
16. As the Pack Creator, I want the checker to note an entry behind two gates, so that no article is switched twice.
17. As the Pack Creator, I want the checker to read a required pack's groups and options in a stack, so that a cross-pack name that finds nothing is caught.
18. As a GM, I want every rule the app can't play yet to show its words, with its reference on the player tab (equipment or ability), so that I apply it by hand without searching.
19. As Francis, I want every "the app does it" ruling as a row in 11, so that I plan them in phases at step 4.
20. As Francis, I want F7 (hired work and holdings) and F8 (companions) asked in M9's design session, so that they are designed with hirelings.
21. As Francis, I want F18's day as six parts (dawn, two of day, dusk, two of night) on the app-gaps list, so that day and night rules can key to it.
22. As Francis, I want the old pack's 18 renamed setting ids moved and its 5 dead patches re-made, so that nothing the old pack did is lost.
23. As Francis, I want the hand-over counts per stage and every overturned guess, as for the setting, so that the retro sees what the skill lacked.

## Implementation Decisions

**The private build** (the Pack Creator; not in the repository): seven stages, one per issue, 0.1.0 to 0.7.0, on `classic-advanced-2` 0.7.1; the skill's checks per stage; the hand-over into Drive import. The private id is Francis's own slug; the repository names it `zine-collection`. Its `meta.code` stays the old one; `meta.kind` `homebrew` (ZS-S7); `requires` and `prefers` name `classic-advanced-2`; a `meta.changelog` from 0.1.0.

**Parts and gates** (ZS-S8 B, ZS-S9 B, ZS-T14 A): one part per article (about 60), plus five `adventure` parts (ZS-S3 B). One gate per entry, by what it is: an article's buyable things in a `rules` part under the article's own option (an article that prints none gets one; not an adventure part, which sp-13 gates); its creatures, GM tables and advice in a `toolkit` part of the article's group; classes and kindreds by the pick list only; an adventure part's entries by its own rules (sp-13).

**Format lines for 07** (ticket 1; each with its "What the app does with it" line saying "not read yet: words meanwhile" where the app does not read it):

| Ruling | The line |
|---|---|
| ZS-S4 | A class's or race's `group` may name a pick-many group of a pack it `requires`; its members are listed with that group's own |
| ZS-S5 | A hidden item's neutral id may start with the pack's `meta.code`: `<code>-<category>-<nn>`; both patterns are valid |
| ZS-T1 | A patch path may name a list member by `id` or `name` (set only); `append` and `remove` act on a list of the matched entry; a set may create a missing section that holds lists. Replaces "a patch never sets into a list" (of-14) for these forms only |
| ZS-T2 | A supplement entry under a setting's id with its own words: the stack decides which shows (already the homebrew layer's rule; one line to say so) |
| ZS-T3 | `byOption` may name a required pack's option: `"<pack id>:<option id>=<choice>"` |
| ZS-T4 | A choice may carry `requires`, as an option does |
| ZS-T5 | `castingType` without spell slots; a pack's own word, which no arcane or divine gate passes |
| ZS-T7 | `handsAllowed` on a class or race; `armour.ac` as `{ value, when }`; `usableBy` wins over `armourAllowed` |
| ZS-T8 | `acBonus` and `saveBonus` on trait entries, in the race shape |
| ZS-T9 | `statBlockRef` / `itemRef` on a contents line, a person and a treasure line; `hp` on a contents line |
| ZS-T10 | Materials gain `carriesAs`, `forArmour` / `forWeapons`, `exempt`, `notes` |
| ZS-T11 | `grantsTempHp` accepts `byLevel` rows |
| ZS-T12 | `wornKind` on an item |
| ZS-T13 | `container.capacityCount` and `container.holds` |
| ZS-F5 | `traitLists[].atLevels` with `forClasses`; a trait's second choice (G-207's `choose`) |

ZS-T6 needs no line (`charges` on the cell works today).

**Pack checker** (`pack:check`, `--stack`; tickets 2 and 3): each new shape above is accepted with no "unknown field" note; and:
- Ticket 2 (one pack): the code-first hidden id passes the neutral-id check; an entry behind two gates (a `toolkit` or `adventure` part and an `option`) is noted; a patch path naming a list member, and `append` / `remove`, pass the path check; F5's `atLevels` is read.
- Ticket 3 (a stack): a `group` naming a required pack's group resolves through `requires`; a `byOption` naming a required pack's option resolves, and an unknown one is noted; a patch's list member that matches nothing in the required pack is named; a choice's `requires` that names no choice is noted.

**The rows in 11** (ticket 4): one row per app gap in the survey's "App gaps" section (30 rows: ZS-F1 to F21 as ruled, and the technical leans T3, T4, T7 to T13 for what the app must read), plus one row each for the two app readings this spec needs (S4's cross-pack group in the pick lists; T1's patch into a list in the stack), both marked high priority for step 4 (sitting B). Neutral words, no page, roll or rules text; "Seen in": `zine-collection`. Where a row joins an existing one (G-29, G-50, G-106, G-156, G-173, G-176, G-177, G-25, G-207), the pack joins its "Seen in" instead of a new row.

**Other docs:** `docs/00-start-here.md` gains `zine-collection` in the neutral id list; `docs/09-new/zine-rebuild.md` one line per ruling (S1 to S9, F1 to F21, T1 to T14), neutral words; `docs/pack-checker.md` one line per new check.

**Not changed:** the importer, the stack's patch applier, the pick lists and every screen. The app reading any new field is step 4's.

## Testing Decisions

**A good test here** runs the checker on a small invented pack and asserts its notes, never how the checker walks the pack.

**The seam:** `pack:check` and `pack:check --stack` on invented fixture packs (no new seam). Prior art: the patch path tests (`pack-patch-path`), the option gate tests (`pack-option-gates`), the stack tests (`pack-stack`, `pack-field-gates-stack`), the hidden-id scan (`pack-hidden-scan`). Each test's purpose is written first as a plain sentence.

**Docs tickets:** `npm run docs:check` and the pre-commit name scan; the denylist scan on the 11 rows.

**The pack** is checked by the skill's own checks per stage (private): `pack:check`, the stack check with `classic-advanced-2`, the text and value checks by script, the bench import, reviewer rounds until clean.

## Out of Scope

- Any app change: reading the new fields, the cross-pack pick lists, the patch into a list, every "the app does it" ruling. They are rows in 11 for step 4.
- Any screen or mockup.
- The four old adventure packs (`zine-adventure-1` to `-4`): not rebuilt; their adventures are parts of the zine.
- The island keep adventure (its own spec, next).
- Moving anything from an old campaign.

## Further Notes

**Ruled at sitting B (Francis, 2026-12-04)**
1. **Until the app reads S4's cross-pack group:** "Setting's lists at step 4, mark as high priority". The build uses the zine's own pick-many groups, one for each of the three kinds; a scripted pass moves them to the setting's lists when the app reads them. The app reading is a high-priority row for step 4.
2. **T1's patch into a list:** "mark as high priority for step 4". The 7 changes are words until the app applies them; the app reading is a high-priority row for step 4.
3. **The repository alias:** "zine-collection".

**Assumptions (each could become a doubt):**
1. The survey's counts hold: 7 issues, about 60 articles, 832 plan lines, 5 adventure parts.
2. The register rows the survey names (G-29, G-50 and the others above) still say what the survey read.
3. The two notes for the driver in the survey (G-125 against 07's `weaponRules`; `forms` and `weaponRules` with no "What the app does" line) are fixed in ticket 1 as plain docs corrections.

**Caveats:** most tables were read from the text layer, not the page images; entries sharing a name with another pack were matched by name only. Both are the build's to settle, source beside source.
