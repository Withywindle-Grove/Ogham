---
status: pending
milestone: repairs after the big test (parent #2369)
absorbed-into: none yet; each ticket below changes the lines of its own part, and the docs agent writes the rest
supersedes: in part `docs/specs/scene-build.md` (SB6, "and each session" and "Light takes Weather's place in a Dungeon"; SB10, "moves the party with no time"; readings 7 and 8 on the night; encounter reading 3); `scene-redesign-pack-2026-12-21.md`, Weather tile, "and each session", and Light tile, "underground only", with the `docs/09` line of 2026-12-23 (#1677); `dec-pack-formats-2026-11-11.md`, points 3 and 6 of the standard for maps that draw no links; `docs/09`, 2026-12-23 (#1674), Destroy takes all that is left; the word "bonus" for hit points and "over max" (page 92, 92-8; page 66, 66-R2 and 66-D4). By the answers of 29 December: `scene-build.md`, SB14 and SB17 for "What we know" and Reference on the players' Scene, and the feet left and Familiar ground on the GM's page (82-1, DT1, DT6)
---

# Rulings after the big test, with no file of their own (2026-12-28)

Francis tested the live app on 28 December 2026 and answered the questions that came from it on the same day. This file holds the answers that have no file of their own. Times are UTC. Some pictures hold words of a private book, so they stand in grimoire-notes, never here. The phone is Claude's to approve.

The other rulings of that day have their own files: moving by the map (`move-by-map-2026-12-28.md`), character creation (`character-creation-2026-12-28.md`), requests as quests (`requests-as-quests-2026-12-28.md`; it holds number 38), the shared parts (`shared-parts-2026-12-28.md`, PR #2319) and the town (`town-2026-12-27.md`, on the branch `town`; twn-45 to twn-63 hold numbers 1 to 8, 12, 14, 20 to 22, 25, 26 and 29 to 34).

**The numbers:** at 22:03 Francis answered "yes to all" to a list of 41 numbered questions, each with one advice. A row below that says "number 9" is that advice, and the words of the row are Claude's. "First set" is `classic-advanced` and "second set" is `fae-woodland`. Numbers 39 (two merges) and 41 (a test change taken off the test database) are orders, not rulings, so no file holds them.

## Rules of play

| Id | Ruling | Whose |
|---|---|---|
| tsr-1 | The app makes no rule of its own. "App should not create new rules or infer with very few exceptions" | Francis, 21:41 |
| tsr-2 | Where a pack is silent, the app asks the GM or takes nothing. An exception needs Francis's yes. The rules that the app holds today were asked one by one: the numbers below | Claude, from tsr-1 |
| tsr-3 | Obstacles and travel times that a pack's maker estimated go out of the packs: "Remove the app obstacles and estimates" | Francis, 21:41 |
| tsr-4 | A way with no time asks the GM for the turns and keeps its name (#2411). The estimated times leave a pack only when that is live | Claude, from tsr-3 |
| tsr-5 | The GM can add an obstacle to a way by hand: "later with gm toolkit" (#2412, not in this loop) | Francis, 21:41 |
| tsr-6 | Misprints: "Misprints are flagged by pack creator at time of pack creation/update". The skill lists each one (#2395) | Francis, 21:32; the second sentence is Claude's |
| tsr-7 | The corrections already in the adventure pack that was tested stay, and the rest stays as printed. Francis saw the list ("approve") | Francis, 21:48, as Claude reads it |

## Weather (#2416)

| Id | Ruling | Whose |
|---|---|---|
| tsr-8 | Weather exists in every way of exploring: "weather exists in every mode" | Francis, 21:50 |
| tsr-9 | Only a campaign with weather rules has weather: "this is only for campaigns which have weather rules" | Francis, 21:56 |
| tsr-10 | "if weather is not established at the start of a session, that counts as "start of day" for the purposes of rolling weather" | Francis, 21:55 |
| tsr-11 | When the day's weather is set, a session's start asks for no second roll | Claude, from tsr-10 |
| tsr-12 | Outdoors shows the day's weather, an adventure place too. Indoors and underground shows Light | Claude, from tsr-8; Francis was told, 21:53 |
| tsr-22 | (Light in the dark holds for players only: tsr-54.) A campaign without weather rules has no Weather tile, no weather line and no question. In a town nothing stands in its place. At every other place outdoors, nothing stands in its place by day while nothing is lit (tsr-42), and Light stands in the dark, as #2357 has it for players | Francis, 21:56 (tsr-9), the first sentence; Francis, number 30 (twn-59), the town; Claude, the last sentence, from that answer and from findings F14 and F58 |
| tsr-23 | The homebrew pack gets a word-for-word copy of the other setting's weather tables. The app joins a homebrew pack's seasons and weather to the rules that it extends | Francis, 21:54, the copy; Claude, the second sentence |
| tsr-24 | The pack says which place is outdoors, and the GM can change it. Until a pack says it, the GM sets it | Francis, number 27; the second sentence is Claude's |
| tsr-25 | A weather effect that costs travel points, in a rule set that has none: the app shows the book's words, and the GM decides | Francis, number 19, choice A |
| tsr-26 | On water, the wind and the weather are both rolled: each is a rule of a book. (Not in this loop: see the notes of 29 December) | Francis, number 36 |
| tsr-27 | The GM picks a special season on the weather card, and its own table is rolled. The book's rule for when one starts goes into the pack | Francis, number 37 |

## Nights, encounters and maps

| Id | Ruling | Whose |
|---|---|---|
| tsr-28 | A night that starts early: the GM sets the waking hour, with 8 hours filled in. It no longer runs to dawn by itself | Francis, number 9 |
| tsr-29 | (See the notes of 29 December.) After a bad night, tiredness lasts until a good night's rest, where the book says so. The GM is asked for each other effect that lasts "until rest" | Francis, number 10 |
| tsr-30 | The time to study spells is one hour, once for the whole party, as built | Francis, number 11 |
| tsr-31 | The GM decides how many foes give XP; the app does not ask. The number starts at all that were met, as today, and the pack's own words stand under the table. "Unnecessary detail. Gm decides how many give xp based on their assessment" (#2427 is not built) | Francis, 23:04, in place of number 15 |
| tsr-32 | With no figure in the pack, treasure gives no XP. The GM adds what they want under Additional XP. No setting and no figure to type (#2428) | Francis, card "Leave it out", 23:12, in place of number 16 |
| tsr-33 | A closed door stops the light and the party's marker, as built | Francis, number 17 |
| tsr-34 | A map with no scale: the GM types the size of a square. A week with no calendar stays 7 days | Francis, number 18 |

## Packs and their updates

| Id | Ruling | Whose |
|---|---|---|
| tsr-35 | The repaired adventure pack is not imported until #2423 is live | Francis, number 28 |
| tsr-36 | The four lines that two live campaigns lost stay lost. The cause gets its own repair (#2423) | Francis, number 35 |
| tsr-37 | The GM reworded a line that players had seen, and nothing else at that place: an update keeps that line and updates the rest | Francis, number 40 |

## Look

| Id | Ruling | Whose |
|---|---|---|
| tsr-38 | "Reverse" on a spell gets a sign of its own, not the arrow of Undo. The sign needs a drawing that Francis approves | Francis, number 23; the second sentence is the rule "mockups first" |
| tsr-39 | Each name that a tap opens has the link's line under it, also where the book prints none. This is an exception to the rule that a text keeps the book's formatting | Francis, number 24 |

## Giving treasure

| Id | Ruling | Whose |
|---|---|---|
| tsr-13 | (The outline is replaced: tsr-57.) A row of the GM's card whose tap can give something now has a 1 px silver outline with one soft shine, and the open hand after its last word ("make it calmer and the line thinner", 21:06). When all is given, both go and "✓ Given" stands there (#2383; pictures `scratch/give-treasure-sign/pictures/choice-light.png`, `choice-dark.png`) | Francis, "approve", 21:08; read as picture B |
| tsr-14 | (Its last sentence is replaced: tsr-57.) The sign goes on the row that names the treasure, not on the row of the person or thing that holds it. On a thing in a box, it goes on the box | Francis, the row (findings F35, F43) and the drawing, 21:08; read as picture B. The box stood in the first message with the drawing, 20:07 (`box-light.png`) |
| tsr-15 | A stack's own sheet has "How many" with − and +, on each give. It starts at all that is left. Destroy takes the number picked (#2384; `number-tablet-light.png`, `number-tablet-dark.png`) | Francis, "Approve", 21:20 |
| tsr-16 | A thing that the text only names opens its details first, with Give at the foot (#2356), and has the sign on its word (#2385; the `named-B` pictures) | Francis, "Approve", 21:22 |
| tsr-17 | After a give, "✓ Given" stands in the text, and Give stays on a thing that nobody holds, because the app does not know how many the text means. The sign on a word needs the thing in the place's treasure, or in the hands of a person who is there; a thing only mentioned stays a plain link | Francis, the first sentence, on the drawing, 21:22. The second is Claude's; Francis was told at 21:24 |

## Temporary hit points (#2380)

| Id | Ruling | Whose |
|---|---|---|
| tsr-18 | + at the maximum adds a temporary point; below it, + heals. A typed number above the maximum becomes the maximum and temporary points. − takes temporary points first. The pop-up has a line "Temporary" with its own − and +. The word "temporary" replaces "bonus" for hit points | Francis, "approve", 20:43 |
| tsr-19 | Points by hand stay until used or set to 0. Points from an ability end as the ability says | Francis, on the same drawing |
| tsr-20 | Points by hand that are added to an ability's points join them and end with them. A new use of an ability replaces what is left. No book says it | Francis: this limit stood in the message with the drawing Francis approved, 20:43. Asked again after tsr-1: yes, number 13, that points from two sources add up. The second sentence is page 66's (6 Dec), as built; that it still holds after number 13, for points by hand before an ability and for two abilities, is Claude's reading |

## Notifications

| Id | Ruling | Whose |
|---|---|---|
| tsr-21 | No "Quest" row in Notifications: "not approved. Notifications are a temporary holding zone." A rumour that was read and closed is found again in the Quest tile on the Scene; so is a call to adventure | Francis, 20:57; the call is Claude's, from finding F56 |

## Later answers of the same day (22:12 to 23:46 UTC)

"Approve all" (22:41) answers the coordinator's numbered list, each line with one advice; the words of those rows are Claude's.

| Id | Ruling | Whose |
|---|---|---|
| tsr-40 | The first Scene of a campaign: "date/time should both be set here", under "When?" (#2381) | Francis, 22:12 |
| tsr-41 | "the price as button should be a rule for buying anything with a coin cost": two coins and the price of the whole count, in the whole app. A kit in character creation shows its price, and a free kit keeps "Pick" (#2400). The shop's Ask keeps its word. The rule goes into the standard look and the town's rulings with their own pull requests | Francis, 22:26; the kit and Ask, 22:41; the whole count is Claude's |
| tsr-42 | (For players only: tsr-54.) Outdoors by day the Light tile stands while something is lit, for the GM and for players (#2357) | Francis, 22:41 |
| tsr-43 | Who searched goes from the place, and the log's line of a Search gets the place's name (#2364) | Francis, 22:41 |
| tsr-44 | These go: reading the GM's words of a trap's alert again after it is closed; the menu of notifications behind Notices on a player's Scene (#2372); pinned tables before the first expedition (#2381) | Francis, 22:41 |
| tsr-45 | A resolved row can still be picked; reading ahead asks for no turns with a split party; a hit takes the newest temporary hit points first | Francis, 22:41 |
| tsr-46 | A place in two regions: the GM picks the encounter table (#2434) | Francis, 22:41 |
| tsr-47 | A creature that a book gives only by chance does not stand at the place (#2446, #2447) | Francis, 22:41; the mark is Claude's |
| tsr-48 | A class whose first power is rolled rolls each later one, as its book says (#2404) | Francis, 22:41; the word "Roll" is Claude's |
| tsr-49 | "Approve spells after a bad night, only for settings that use that rule" (#2426) | Francis, 23:03 |
| tsr-50 | The word beside a − + control is bold, everywhere | Francis, card "Bold, everywhere", 23:03 |
| tsr-51 | The sign of Reverse is the two-faced mask (#2430) | Francis, card, 23:17 |
| tsr-52 | The book's underlines show on the text that players read, too (#2366, #2367) | Francis, card "Show underlines to players too", 23:46. The card said that an underline can tell players that the GM holds more |

## Answers of 29 December 2026

| Id | Ruling | Whose |
|---|---|---|
| tsr-53 | A new day of weather starts at dawn, in town and on the road, one rule everywhere (beside twn-59). A weather day of an expedition no longer starts at the hour the party left. Only where the weather is rolled once a day (#2464) | Francis, 02:09, "a"; A was "at dawn, in town and on the road. One rule everywhere." |
| tsr-54 | The GM's Scene has no Light tile, by day, at night or in a Dungeon. It replaces tsr-42 for the GM, and in tsr-22 the words on Light in the dark hold for players only. Players keep their Light tile (#2357) | Francis, 00:37: "no need for the light tile. we have light shown in the marching order"; that players keep theirs is Claude's reading, told to Francis |
| tsr-55 | The feet left and Familiar ground stand on the GM's map only. The list of ways has the title "Move on", with no number of feet a turn (#2454) | Francis, 00:51: "process is to move the party on the map, that's where we need to see x of y feet, not here"; 01:38: "approved" (picture 18); 01:57: "why is 120ft a turn shown here? wrong heading"; 02:03: "a" (Familiar ground leaves the pop-up) |
| tsr-56 | "What we know" and Reference leave the players' Scene. The trail over a place's name is the only way back to a visited place. The loss: a map shared at a place that the party has left can't be opened again (#2452) | Francis, 01:01: "agree remove reference"; 01:06: "B. It goes, as you ruled, and the trail stays the only way."; 01:07: "accept the loss" |
| tsr-57 | The sign for treasure is the open hand alone, with no border. It replaces the outline of tsr-13 and "On a thing in a box, it goes on the box" of tsr-14. The hand after the last word, and "✓ Given", stay. A box that the book prints keeps its own plain edge (std-22) (#2383) | Francis, 02:06: "i asked for a signal that i could tap a row to give for hoards where there was no give icon. with the give icon there's no need for the border." |

**Notes to earlier rulings**

- **tsr-26, the wind and the weather on water:** the ruling stands, but it is not in this loop. It waits for the design of water exploration (#2450; Francis, 01:21: "we haven't fully designed water exploration mode yet so this is a bit advanced of our build"). Until then a wind step works as today. The wind then gets its own tile.
- **tsr-29, the morning asks only what the book leaves open** (#2462; Francis, 01:50: "agree"). The GM is asked Ends or Stays only for an effect whose text leaves open whether it lasts through the night, and the row shows the book's words. An end that the book fixes gets no row: "until dawn" ends, "one full day of rest" stays.
- **tsr-29, "until dawn"** (#2462; Francis, 02:48, "Yes"): it ends at dawn, not only at Morning, also for someone who did not sleep.
- **tsr-29, a good sleeper** (#2462; Francis, 02:48, "Yes"): each effect "until rest" ends by itself, without a question. An effect that the pack marks as "stays", such as one that needs a full day of rest, stays for a good sleeper too (Claude).

The look of that day's answers has its own numbers: std-18 to std-33, `design-standard-2026-12-27.md`.

## Docs to update

- `docs/09-decisions-log.md`, Standing rulings: tsr-1, with its exceptions: tsr-20, tsr-30, tsr-33, the 7 days of tsr-34, and those of the town. tsr-39 is an exception to the rule on the book's formatting.
- `docs/05-features.md` (Bonus HP; weather; XP; the night), `docs/03-roles-permissions.md` and `docs/04-data-model.md` (`bonusHp`), `docs/06-screens-and-design.md` (HP bar, HP box, Treasure here, Give sheet), `docs/07-content-packs.md` (which pack gives the weather; places outdoors; "Maps that draw no links" and Routes), `docs/specs/scene-build.md` (SB6, SB10, SB14, SB26 and the readings on the night and on encounters): each with its ticket.
- `docs/09-new/claude-project-thread-ha7sw2.md`: the lines of this file.
