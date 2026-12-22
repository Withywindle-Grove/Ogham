---
status: built, merged 2026-12-12 (PR #973). Written 2026-12-10 from the `/to-spec` step (Francis typed it in the sitting's thread, after page 82's approval at 15:05 UTC). No interview: everything below was ruled at sitting A. Seams: Further Notes, "Seams".
loop: dungeon exploration (loop 11 of Francis's order of 8 Dec), spec 1 of 2: the dungeon turn (DX-1). Spec 2 is `docs/specs/dungeon-maps.md` (DX-4, with the party on the grid).
parent: #942
rulings: docs/design/rulings/dungeon-exploration-a-2026-12-10.md (dxa-6, dxa-7, dxa-13, dxa-14, dxa-15 items 2 and 7, dxa-17, dxa-18, dxa-20, dxa-22, dxa-23; P-1, P-4 (its data half), P-7, P-8, P-11, P-12); 09 lines in docs/09-new/claude-project-thread-ryx031.md. Earlier rulings read with them: DG4 and DG12 (`m5-dungeon-2026-10-30.md`; DG12 "Act…" is unparked for these actions), la-4, la-6, la-7, la-8, la-12, la-13 (page 79), sl-1 (page 81), elb-6 (a lock), ds-2 (the eye), cef-1 to cef-11 (the book format)
tickets: DT-A #944 database (Home One), DT-B #945 pack fields, DT-C #946 distance (by #944 #945), DT-D #947 players' side (by #944 #945), DT-E #948 GM's side (by #947), DT-F #949 Hidden here (by #944 #945 #947), DT-G #950 a door (by #944 #945), DT-H #951 a trap (by #949), DT-I #952 GM's place page (by #946 #948; also waits LA-T7 #899 on `main`). Filed 2026-12-10 after sitting B (sb-1, sb-2; Further Notes)
intents: docs/intents/dungeon-exploration-2026-12-10.md
mockups: december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10 (Francis, tablet; frames 82-1, 82-3, 82-8, 82-11, 82-12 for this spec). Phone frames are not part of this sitting (Francis, dxa-15 item 5): see Further Notes, "Phone". Where a frame and a ruling differ, the ruling wins
order: builds wait their place in Francis's order (after level-up, the Magic tab and the Pack tab), unless he moves them; this spec before `dungeon-maps`
migrations: yes (Player Actions, the turn's state, a way's reveal, a door's state), on Home One
tickets: (after sitting B)
---

# Spec: the dungeon turn (Player Actions, doors, traps, what is hidden here)

**Replaced on the new Scene (2026-12-22).** Player Actions (DT2) and the door pop-up 82-8 with its four states (DT4) are replaced. The turn's distance (DT1) and `way.reveal` (DT3) stay; DT1's tile goes, the feet stand at the foot of the map, and Familiar ground stands under the map's key. The trap card on entering (DT5, 82-8) is replaced: nothing opens by itself, and the GM taps the trap's name (SB24; `docs/design/rulings/scene-traps-2026-12-22.md`). Today's Scene keeps what is built here until the new Scene goes live. The rows: `docs/specs/scene-build.md`, SB20 to SB24; the rulings: `docs/design/rulings/scene-dungeon-movement-2026-12-22.md` and `scene-last-pictures-2026-12-22.md`.

The book's dungeon turn becomes the anchor of play in a dungeon mode, with the story first. Each turn the wandering check runs at its top as built; the party goes on; the GM reads the place's words; every player chooses one thing to do at the same time and taps Ready; the GM sees all of them, with each one's chance and a die; the rolls and what follows are told in the story; the GM taps Next turn, also early, for urgency. The app never forces a step or its order. Every example is invented ("The Gull Tower", "Wenna", "1–2 on d8").

## Problem Statement

In a dungeon the GM runs a turn from the book by memory. The app runs the wandering check on Next turn (built) but knows nothing of what the characters do in a turn: searching, listening at a door, looking for traps, forcing a door, talking and planning. Players call out what they do; the GM keeps it in their head, with each character's chance and who has already tried where. The turn's movement is not shown: nothing reads the mode's movement rate. Doors, listening, searching and traps are only reference text (the GM reference's Dungeons panel; DG12 parked "Act…"). A secret door the party finds cannot be shown to the players except by hand. A trapped room does not prompt when the party walks in. The GM's place page has no marching order and no place for "from the book" words.

## Solution

**The turn tile** (P-1, dxa-6; 82-1, 82-12). The GM's turn tile reads the turn's movement: "Dungeon · Turn 14" and "100 ft a turn" from the party's slowest member at the pack's rate, with a "Familiar ground" switch that uses the pack's familiar rate for this turn. Time moves only on Next turn (built). The spec `dungeon-maps` adds the feet spent ("60 of 100 ft left").

**Player Actions** (dxa-13, dxa-14, dxa-17, dxa-20, P-7, P-11; 82-1, 82-3, 82-11). Each player opens "What do you do?" from a button of that name in the turn tile of their Scene, in a dungeon mode only; the button glows until the player taps Ready this turn (sb-1; 82-13 C). The sheet holds the setting's actions as buttons (Search, Listen, Find traps, Door…), then the place's own activities and its Area's (sl-8, sb-2 of the scene loop: "Ring the drowned bell"), then Talk and plan and Something else… and the line "Select one of these actions and describe to the GM what you'd like to accomplish this turn." A tap on one, then Ready; the toast "Ready: Search" with Undo. The GM's place page has a "Player Actions" tile with a button "3 of 4 ready ›" that opens the lines as they fill in; when the last player taps Ready, the sheet "Everyone is ready" opens for the GM by itself. Each line: the character, the action and the party's place, and the action's chance with a die glyph ("1–2 on d8"), or "no roll". The GM may set a line for a player ("Set for Orrin"). Next turn sits at the sheet's right; it clears the lines and logs them. Nothing has to be filled in before Next turn. A search uses that character's turn, not the party's.

**What is hidden here** (P-4, dxa-15 item 2, dxa-22, dxa-23; 82-3). The GM's "Hidden here" for the party's place lists what the pack hides there (a secret way, a trap) with its chance, and who searched here and on which turn. Each thing carries the app's eye, bare: closed (hidden from players); a tap opens it and shows it to the players, with Undo. No Found or Nothing buttons: the GM tells the find in the story.

**A door** (dxa-7, P-7; 82-8). The door pop-up: Listen, Force it, Pick the lock, Spike it open; who; the chance with its die ("Opens on 1–2 on d8"); Opens / Stays shut; the door's state (stuck, locked, open, spiked) is kept.

**A trap on entering** (P-8; 82-8). When the party's place becomes a place with a trap the pack gives a chance, the GM is asked: "The pit in 3", "Springs on 1–3 on d8", on whom (the front of the marching order), Sprung / Not sprung, the trap's words one tap away. A trap shown to players (its eye open) asks no more.

**The GM's place page in a dungeon** (dxa-17, dxa-18, dxa-20, P-12; 82-1). The left column keeps the place's words, as in the point crawl, with a "From the book" tile in the book format ("Read aloud." and the place's read-aloud words, then its source); on entering a numbered room its own words come first, and a creature the room holds shows as "Start encounter: <name>". Move on carries its footprints icon. The right column carries the Player Actions tile, Waiting for you (built) and the marching order in the app's standard card (la-13).

## User Stories

**The turn**
1. As the GM, I want the turn tile to say how far the party goes in a turn, so that I do not work it out.
2. As the GM, I want that distance from the party's slowest member, so that the rule is kept without a check.
3. As the GM, I want a Familiar ground switch for this turn, so that the pack's faster familiar rate applies when the party knows the way.
4. As the GM, I want the switch to reset on Next turn, so that one turn's choice does not carry on unseen.
5. As the GM, I want the line still shown when no character has a speed, so that I see what the app cannot count ("Set a speed on a character").
6. As the GM, I want the wandering check at the top of the turn as built, so that nothing I rely on changes.
7. As the GM, I want Next turn to stay one tap at any moment, so that I can move time on when the talk runs long.
8. As the GM, I want nothing to force me through the turn's steps in order, so that the story leads.

**Player Actions: the players**
9. As a player, I want "What do you do?" in the turn tile of my Scene in a dungeon, glowing until I choose, so that I say what my character does this turn and do not forget to.
9a. As a player, I want this place's own activities in "What do you do?", so that I can pick "Ring the drowned bell" as my action.
10. As a player, I want the setting's actions as buttons, so that I pick one fast.
11. As a player, I want "Talk and plan" as an action, so that talking counts as my turn.
12. As a player, I want "Something else…" with my own words, so that I can do what no button names.
13. As a player, I want a short line telling me to describe my aim to the GM, so that I know the button is not the whole answer.
14. As a player, I want Ready to send my choice, so that the GM sees it.
15. As a player, I want a toast with Undo after Ready, so that I can change my mind.
16. As a player, I want to change my action until Next turn, so that a new idea replaces the first.
17. As a player, I want to see every character's line for this turn as they fill in, so that we can coordinate.
18. As a player, I want my choice cleared on the next turn, so that each turn starts fresh.
19. As a player whose character is in another group, I want my actions to count for my own group's turn, so that a split party works.

**Player Actions: the GM**
20. As the GM, I want a Player Actions tile on my place page, so that I see the turn's choices in one place.
21. As the GM, I want it to say "3 of 4 ready", so that I know who is still choosing.
22. As the GM, I want its button to open the lines as they fill in, so that I can prepare while players choose.
23. As the GM, I want the sheet to open by itself when everyone is ready, so that I never miss it.
24. As the GM, I want each line to show the action's chance with a die glyph, so that I roll without the book.
25. As the GM, I want "no roll" on an action the pack gives no chance, so that I know it is the story's.
26. As the GM, I want to set a line for a player who is away or slow, so that the turn goes on.
27. As the GM, I want Next turn at the sheet's right, so that it sits where I expect it.
28. As the GM, I want Next turn to clear the lines and log them, so that the log tells what each character did.
29. As the GM, I want to tap Next turn with lines missing, so that a slow choice never blocks time.

**Searching and what is hidden**
30. As the GM, I want "Hidden here" to list what the pack hides at the party's place, so that I know what a search can find.
31. As the GM, I want each hidden thing's chance with a die glyph, so that I roll for the search.
32. As the GM, I want to see who searched here and on which turn, so that I keep the book's one-try rule.
33. As the GM, I want the eye on each hidden thing, closed, so that I see it is hidden from the players.
34. As the GM, I want one tap on the eye to show a found secret door to the players, so that the way appears for them.
35. As the GM, I want Undo after the eye, so that a wrong tap costs nothing.
36. As a player, I want a found secret way to appear in my Move on, so that we can use it.
37. As a player, I want a hidden thing never to reach my device before the GM shows it, so that the dungeon keeps its secrets (hard rule 5).

**Doors**
38. As the GM, I want a door's pop-up with Listen, Force it, Pick the lock and Spike it open, so that the book's door actions are one tap away.
39. As the GM, I want who tries, and their chance with a die, so that I roll the right number.
40. As the GM, I want Opens / Stays shut for force and pick, so that the door's state is kept.
41. As the GM, I want the door's state (stuck, locked, open, spiked) remembered, so that the next turn knows it.
42. As the GM, I want a lock to stay "never only a key" (encounter B), so that the lock rules hold.

**Traps**
43. As the GM, I want a trapped room to ask when the party enters, so that I never forget a trap.
44. As the GM, I want the trap's chance with a die and on whom it falls, so that I roll for the right person.
45. As the GM, I want Sprung / Not sprung, so that the result is logged.
46. As the GM, I want the trap's words one tap away, so that I read its effect.
47. As the GM, I want a trap that was found and shown to ask no more, so that a known pit does not prompt again.

**The GM's place page**
48. As the GM, I want the place's read-aloud words in the book format, so that I read them out as printed.
49. As the GM, I want a numbered room's own words first when the party enters, so that I read the room before anything else.
50. As the GM, I want a room's creature as "Start encounter: <name>", so that I cut to the encounter in one tap.
51. As the GM, I want the marching order on my place page in the standard card, so that I know who walks in front.
52. As the GM, I want every roll on the page to carry its die glyph, so that the page reads as the rest of the app.

**Pack writers**
53. As a pack writer, I want an optional chance on a common player action, so that the app can show it.
54. As a pack writer, I want an optional chance on a hazard, so that a trap prompts on entering.
55. As a Pack Creator, I want the pack checker to name a malformed chance, so that I fix it before import.

## Implementation Decisions

**What is already built (no work)**
- The mode's procedure on Next turn, the wandering check at its step, Next turn always visible (05 "Procedure"; `src/app/SceneProcedure.tsx`, `src/app/SceneTime.tsx`).
- A mode's `movement` read as raw data (`movement`, `src/modules/expedition/modes.ts`); the pack's per-step rule (`{ kind: 'perStep', formula, unit }`) is in the fixtures only (`src/modules/expedition/fixtures.ts`); nothing reads it.
- A character's movement from burden (`movementOf`, `src/modules/characters/movement.ts`); the slowest member for budget modes (`slowest`, `src/modules/expedition/travel.ts`).
- The setting's common player actions and their reader (`readPlayerActions`, `src/modules/expedition/playerActions.ts`): reference only, no chance.
- Requests and their cards (`request.send`, `request.answer`, `src/modules/requests/requests.ts`; Waiting for you, `src/app/WaitingForYou.tsx`).
- Routes: `hidden`, `type` (`door`, `secret`), `locked` and `onlyAfter`, read by `src/modules/expedition/moveOnWays.ts`; `way.open` opens an `onlyAfter` way (`openWay`, `src/modules/expedition/placeMove.ts`).
- A place's `hazards` (trigger, effect, appearance) read by `src/modules/expedition/placeFromPack.ts`; a place's pieces shown to players one by one with the eye (`PieceRow`, `src/app/PlaceCard.tsx`; ds-2).
- The marching order and its circles (`MarchingOrder`, `src/app/MarchingOrder.tsx`; `src/app/partyCircles.ts`). The la-13 card is not built yet: look of the app's ticket LA-T7 #899 builds it.
- Die glyphs (`DiceWords`, `src/ui/dice.tsx`; la-12).

**DT1. The turn's movement** (P-1, dxa-6; 82-1, 82-12)
- A pure reader returns the turn's distance for a group: the slowest member's movement (`movementOf`) through the mode's `movement` when its kind is `perStep` (its `formula`, its `unit`), or through its familiar formula when the turn is marked familiar. Words in place of a formula, or no member with a speed, return "no figure" and the words to show.
- The familiar mark is kept for the group's current turn (DT2's turn state), set by the GM's switch, logged, cleared by Next turn.
- The GM's turn tile (la-7, la-8) reads "Dungeon · Turn <n>" and "<distance> a turn". The `dungeon-maps` spec changes the figure line to "<left> of <distance> left". Readers of the new line: the GM's turn tile only (the players' turn tile is unchanged).
- 07 gains the `perStep` movement and its familiar formula in prose (today in the fixtures only); `pack:check` notes a `perStep` without a formula.

**DT2. Player Actions** (dxa-13, dxa-14, dxa-17, P-7, P-11; 82-1, 82-3, 82-11)
- A new record per character per turn (a migration): the campaign, the group, the turn (the clock's step when chosen), the character, the action's id (a common player action's, `talk`, or `other` with the player's words), the party's place at the time, who set it. One live line per character per turn; a new choice replaces it (nothing erased: the old line is closed, rule 4).
- Commands: `turnAction.set` (the character's owner; the GM for any character of the group), `turnAction.clear` (the same). Logged. `permissionCases` gains their cases.
- Next turn closes the group's lines for that turn and logs them in one log line ("Turn 14: Wenna searched 1. Gate hall; …").
- Reading: the GM reads every line of the campaign; every player of the campaign reads every character's line, as it fills in (sb-2, replacing P-11's "their own"); a player still writes only their own. An action's chance is public (Francis, ⚑ 1 of #944): no pack mark keeps a roll's chance from players, Listen's included, and the rules set reaches players' devices with it; the players' screens still draw no chance where the frames draw none ("The party this turn", 82-3).
- The players' sheet (82-3): title "What do you do?"; the counter "<character> · turn <n>"; the actions as buttons in the pack's order, then the place's own activities and then its Area's (as the Activities tile lists them), then Talk and plan, then Something else… (the player's words); the line "Select one of these actions and describe to the GM what you'd like to accomplish this turn."; Ready (the accent). Toast (la-6): "Ready: <action>" / "The GM sees it.", Undo = `turnAction.clear`. Under Ready, "The party this turn" lists the other characters' lines as they fill in (action and place, or "Choosing…"), with no chance (sb-2; 82-3). The sheet opens from a "What do you do?" button (bolt icon, full width) in the players' turn tile, in a dungeon mode only; it glows (the amber ring of 82-13) until that player's Ready this turn, and Next turn lights it again; after Ready it reads "<action> · ready" (sb-1; 82-13 C). A chosen place activity reads as its own name in the GM's line, with no roll unless the pack gives one.
- The weather tile on the Scene shows an icon for the weather state before its name (Francis, comment on 82-13 C: "add an icon representing the weather state"). A small fixed set of icons (clear, cloudy, rain, storm, snow, fog, wind), chosen by an optional `icon` field on the pack's weather tag (`weather.tags.<id>.icon`; today's icon is that of the first of today's tags carrying one, because a weather table's rows never reach players, wr-1; 07, Seasons and weather); with no field, the built cloud (`weather` in src/ui/icons.tsx). The new icons and the field are requirements; filling the field is Pack Creator work.
- The GM's tile (82-1): "Player Actions" and a button "<ready> of <characters> ready ›", with "<name> is choosing." under it while one is missing. Its sheet (82-11): counter "Player Actions · turn <n>", title "<ready> of <characters> ready" or "Everyone is ready"; one row per character: name, action and place, and the chance with its die glyph or "no roll"; a missing row reads "Choosing…" with "Set for <name>"; Next turn at the sheet's right (the accent). The sheet opens by itself on the GM's device when the last line arrives, once per turn.
- An action's chance comes from a new optional `chance` on `exploration.playerActions[]` (the checks' chance format, 07); no chance: "no roll".

**DT3. What is hidden here** (P-4, dxa-15 item 2, dxa-22, dxa-23; 82-3)
- The GM's "Hidden here" for the party's place (a pop-up from the place page; the ticket places its button within 82-1's parts) lists the pack's hidden routes from the place (`hidden: true`, of any type) and its hazards, each with its chance and die where the pack gives one, and the lines "<name> searched here on turn <n>" from DT2's records.
- Each item carries the app's eye (ds-2: `eye-shut` hidden, `eye` shown), bare (no box, 44 px target).
- A hidden route's eye runs a new command `way.reveal` (the GM's alone; logged; Undo hides it again): the route counts as not hidden for this campaign from then on. A database function (a migration) beside `open_way`; the players' ways on gain it (the narrow read, `loadWaysOn`), and a hidden route never reaches a player's device before it (rule 5; a database test).
- A hazard's eye shows it to the players as the built piece eye does (its `appearance`), and marks it found (DT5 asks no more).

**DT4. A door** (dxa-7, P-7; 82-8)
- A door is a route of `type: "door"` (or `secret`, once shown). Its pop-up opens from the door on the map (`dungeon-maps`) and from Door… in Player Actions.
- Listen, Force it, Pick the lock, Spike it open are the setting's common player actions in the group "Doors" (their ids written into 07 as the expected ids; the pack names them); each shows its chance with its die.
- The pop-up as built after review (82-8): the four actions in two equal columns (Button row **grid**), the chance line led by its die (Roll row). A locked door names its key and who in the party carries it under the title, in Move on's words ("Opens with the **Brass key**. No one in the party carries it."; elb-6, 69-10; Francis, ⚑ 1 of #950); an open or spiked door says nothing of a key.
- A door's state per campaign (a migration): `stuck`, `locked`, `open`, `spiked`, from the pack's `locked` at first; set by Opens / Stays shut and Spike; logged with Undo. A lock keeps encounter B's rules (elb-6: "a lock is never only a key").

**DT5. A trap on entering** (P-8; 82-8)
- A hazard gains an optional `chance` (07; the checks' chance format) and an optional `on` ("first"; the front of the marching order). When the group's place becomes a place with such a hazard not yet found, the GM gets the trap card: "The <name> in <key>", the chance with its die, "On whoever …: <name> (front)", Sprung / Not sprung (logged), the trap's words one tap away.
- A found trap (DT3's eye open) asks no more.

**DT6. The GM's place page in a dungeon** (dxa-17, dxa-18, dxa-20, P-12; 82-1)
- Left column: the place tile (Move on with its footprints icon), the encounter check tile and the turn tile (DT1), the button group (Knowledge, Area Rules, Start encounter), and a "From the book" tile in the book format (cef-1 to cef-11): the label "Read aloud." then the place's `playerView.text`, then its source line. The tile shows only when the place has those words.
- Entering a numbered room (`key`) opens the page on that room with its words first; a creature in its `contents` shows as "Start encounter: <name>" (the encounter as built).
- Right column: the place's map tile (as built until `dungeon-maps`), then Player Actions (DT2) beside Waiting for you, then the marching order in the la-13 card.
- Every roll on the page carries its die glyph (la-12).

**Docs** (each ticket for its part): 03 (who sets and reads Player Actions; who reveals a way), 04 (Player Actions, the turn's state, a revealed way, a door's state), 05 (Expeditions: the dungeon turn, Player Actions, doors, traps; DG12 unparked), 06 (the GM's place page in a dungeon, the Player Actions sheet, the players' sheet, Hidden here, Components), 07 and `docs/pack-checker.md` (`perStep` movement, `chance` on a player action and a hazard, a hazard's `on`, the Doors ids), 11 (G-31, and the gap for dark sight if the ticket finds no field).

## Testing Decisions

- A good test reads what a person sees or what the database allows, never how a part is built inside. Each test's purpose is written first as a plain sentence.
- **Seam 1, the pure rules** (Vitest): the turn's distance from an invented party and mode (slowest member, familiar formula, no speed, words for a formula, 999 ft); an action's and a hazard's chance read; the checker's notes. Prior art: `src/modules/expedition/travel.test.ts`, `src/modules/expedition/playerActions.test.ts`.
- **Seam 2, the commands and the database**: `turnAction.set` and `.clear` allowed for the owner and the GM, refused for another player (`src/testing/permissionCases.ts`); every player reads every line of their campaign, never another campaign's; Next turn closes the turn's lines; `way.reveal` the GM's alone, and a hidden route absent from a player's ways on until revealed; a door's state set and undone. Prior art: `supabase/tests/` for requests and ways on.
- **Seam 3, the drawn screens** (Testing Library): the players' sheet (actions, the line, Ready, toast); the GM's tile ("3 of 4 ready", "is choosing"); the sheet opening by itself on the last Ready; chances with die glyphs and "no roll"; Set for; Next turn at the right; Hidden here with bare eyes; the door pop-up; the trap card and no card once found; the From the book tile only with words.
- **Seam 4, the layout suite** (real browser): 82-1, 82-3, 82-8, 82-11 at 1180 px, light and dark, with a 45-letter place name, six characters and 999 ft; the bare eye's 44 px target. Prior art: `tests/layout/` place page specs.
- No real book's words, names or numbers in any test (hard rule 2).

## Out of Scope

- The map: the grid, the marker, feet spent, fog, Reveal…, levels on the map, the players' map, VTT files (spec `dungeon-maps`).
- Hazards beyond traps (climbing, falling, swimming, darkness: DX-2), evasion and pursuit (DX-3), combat and morale (their own loops).
- Modifiers on an action's chance (a class's keen eyes): the chance as the pack gives it; the GM adjusts by hand.
- Phone frames (Further Notes, "Phone").
- Filling the new fields in the packs: the Pack Creator's job after this spec merges.

## Further Notes

**Seams** (agreed by Francis on 2026-12-10, 15:10 UTC: "Yes, the four seams"): four existing seams, no new one: 1 the pure rules, 2 the commands and the database, 3 the drawn screens, 4 the real-browser layout suite.

**Phone.** Francis left phone frames out of this sitting (dxa-15 item 5: "i'm not concerned with phone view for this"). Builders follow the app's existing 375 px rules for these parts (a pop-up becomes a sheet; groups wrap); Claude approves pictures of the built phone screens at review, after `impeccable audit`, as for any phone layout.

**For sitting B** (⚑, one at a time)
- sb-1 (⚑ 1, Francis 2026-12-10, after seeing 82-13 A, B, C: "i prefer c"): "What do you do?" is a button in the players' turn tile, dungeon mode only, glowing until the player is ready; the sheet also lists the place's own activities beside the generic actions ("the activities for the location … should be included alongside the generic options").
- sb-2 (⚑ 2, Francis 2026-12-10, card "Every player's line", against my recommendation): every player sees every character's line of Player Actions as it fills in; P-11's "their own line" is replaced.

**Order.** DT1 and DT2's migration first (Home One); DT2's commands and screens after; DT3 and DT4 share the way and door data and can go together; DT5 after DT3 (found traps); DT6 last (it composes the page). Builds touch the GM's place page (`GmPlacePage.tsx`), the players' Scene and the expedition module: they wait for the scene loop and look of the app on `main`.

**Fragile.** The la-13 marching card is built by look of the app (#899); if it is not on `main` when DT6 starts, DT6 waits. The turn index: the clock counts seconds; a "turn" here is the mode's step at the time of choosing, so a correction by Set time… can split a turn's lines (the ticket tests it).
