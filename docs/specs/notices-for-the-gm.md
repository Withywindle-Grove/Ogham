---
status: built, merged 2026-12-19 (PR #1348). Written 2026-12-17 from the `/to-spec` step (Francis typed it for #1297, after page 92's approval and its merge to `main` with PR 1315, f578f76). No interview: everything below was ruled at the sitting or is Claude's technical decision (Implementation Decisions, marked "technical"). Test seams and the sitting B questions: Further Notes.
loop: Waiting for you moves to the GM's Notices and the urgent "!" (#1297), with fewer toasts (page 92 part 2; F-024, F-025, F-026, F-032), one spec (folded in by Francis's time savers, 17 Dec 16:43 UTC)
parent: #1327
rulings: page 92's answers (⚑ 1 to 7, and Francis's comments of 17 Dec 14:50 and 14:59 UTC), recorded on the page and in `docs/09-new/claude-project-thread-5jay6m.md` (tag `redraw-17-dec`, lines 1, 3, 5 and 7). Read with them: mpd-1 to mpd-3 (the Menu bar and Notices), #1257 ("Nothing waits for you."), sc-1 (a caller's ask), st-1, st-2 and wy-1 (the panel and the accent), mc-27 (Move on's accent), hr10-1 (a tap that can't act explains in a pop-up)
mockups: december/92-notices-for-the-gm-sitting-a.html, part 1 (92-1, 92-2, 92-3, 92-3b, 92-4, 92-5, 92-5d), tablet frames approved by Francis 2026-12-17 14:55 UTC; the phone frames 92-P1 and 92-P2 approved by Claude after the 375 px check. Part 2 (toasts: 92-T, 92-6 to 92-11, 92-P3, 92-P4), tablet frames approved by Francis 2026-12-17 15:05 UTC, ⚑ 8 to 12 answered 15:02 UTC; its phones approved by Claude. Part 3: 92-P5 (the GM's and the player's phone top rows), 92-P5s (a phone on its side) and 92-P5r (the phone's drawer), approved by Claude 2026-12-17 after the audit and the 375 px check. Part 4 (F-059, #1362): 92-12, 92-12b, 92-13, 92-14 tablet frames drawn 2026-12-18 on the built page, approved by Francis 2026-12-18 01:58 UTC with three changes, redrawn (⚑ 13 to 15 taken as drawn); 92-P6 approved by Claude 2026-12-18 after the audit and the 375 px check. The D11 frames on pages 63, 75, 82, 85, 87 and 88 belong to their own loops and follow this one
order: first of the loops that land a card in Notices (Francis's card, 17 Dec 12:21 UTC): level-up training, the dungeon caller's path (#961), Pack 10b's made thing (#1033) and the town's messages build after this spec is on `main`. Follows #903 (PR 1280, merged)
migrations: none
tickets: (from /to-tickets)
---

# Spec: Notices and the urgent "!" for the GM

The GM's place page no longer draws "Waiting for you". What waits for the GM goes into two pop-ups opened from the Menu bar. Notices, at the left, holds the slow items: what players send (sheet changes, made things, requests, armour bases, characters to approve) and the Scene's slow items (the weather to roll, a reminder, a decision, a proposed way, a caller's ask, the end of an expedition). A new "!" beside ✉ holds the urgent items: an encounter card, a rest due now, a light that goes out this turn or next. The "!" is a grey hollow ring when nothing is urgent and a solid red circle that glows when something is. Neither pop-up opens by itself. Move on is always the place page's accent. Part 2 cuts the app's toasts to two kinds (an effect out of sight, and a late error), turns refusals into a pop-up from the tapped button, and gives players their own "!". Every example is invented ("Bog lurker", "The Gull Tower").

## Problem Statement

The GM's place page has a "Waiting for you" panel in its right column (in a dungeon, a tile beside Player Actions). It takes room on the page the GM looks at most, and it is empty most of the time ("Nothing waits."). The Menu bar's Notices counts only what players send, not the Scene's own items, so its count can say 0 while an encounter card waits. What waits is in two places: Notices opens the Players tab, and the Scene's items are only on the place page. An encounter that the GM just ran ends with a toast, which Francis finds distracting. And the first waiting item takes the page's accent from Move on, so the accent jumps.

## Solution

**The place page with no panel** (92-1; #1297 point 2). The GM's place page, in a dungeon (82-1) and outside one (the tiles, #903), draws no "Waiting for you". In a dungeon, Player Actions takes the whole row. Outside a dungeon, the party tile takes the panel's place. On a phone, the place page draws no panel either.

**The waiting encounter tile** (F-059, Francis 17 Dec 2026, 8:45 to 8:47 PM ET; 92-12, 92-12b, 92-13, 92-14, 92-P6; #1362; tablet frames approved by Francis 2026-12-18 01:58 UTC). This supersedes, for an encounter only, "the encounter only behind the '!'" above. While an encounter waits, the GM's place page draws its whole card (the same `EncounterWaiting` card as the Urgent pop-up, with no "Waiting for you" heading and no card border of its own) as the first tile of the place card's tile grid; with three changes to the card, in the tile and in the Urgent pop-up alike: the reveal is an eye beside the title "An encounter" (closed until revealed, as the place rows' eyes), and the Reveal button goes, so the other buttons share the row; the table line ("Encounters in the harbour, 15–16.") with Change moves below the answers (Surprise to Reaction), just above Again and Done (before a run: below Start encounter, above Done). The buttons have three tiers (Francis, picture comment 18 Dec 2026, approved 03:46 UTC): Change is a quiet link (“Change ›”, `button-quiet`); after a run, Again is secondary and Done is the accent (`button-primary`), in one row of equal widths; before a run, the table line and Change sit above one row of Start encounter (the accent) and Done (secondary). The same tiers apply in the Urgent pop-up. The tile sits right under the title row, above "From the book, for the GM", the full width of the place card, outlined (`tile--outlined`), in a dungeon and outside one, and on a phone. With two encounters waiting, each is its own tile, oldest first (⚑ 15, taken as drawn; not drawn). The card stays behind the red "!" too; it is not in Notices and Notices does not count it. An answer in either place clears both. When no encounter waits there is no tile and the place text moves up (92-14, as built by #1334). Move on keeps the accent (⚑ 13, taken as drawn). Rest and light items stay behind the "!" only.

**Notices counts and opens everything slow** (92-1, 92-2; #1297 point 1). Notices in the Menu bar counts every slow item, the Scene's included, with the badge as built ("Notices, 3 waiting"). A tap opens a pop-up in the middle of the screen, titled "Notices", with "N waiting" and ✕ in its head. It shows every slow item at once, as a list (no "1 of 4", no "N more", no rows that open). Each item is its whole card, with a small line above it that names where it comes from ("Players · Odo Marsh", "Scene · weather"). The items are in two groups, each with its heading: Scene first, then Players. Each card keeps its own buttons, so the GM answers in place; a card answered leaves the list, and the count goes down. With nothing slow waiting, a tap says "Nothing waits for you." as built (#1257, 92-4).

**The urgent "!"** (92-1, 92-3b, 92-4, 92-5, 92-5d; ⚑ 4 to 6). The Menu bar's right group holds "!" left of ✉, always there. With nothing urgent it is a grey hollow ring with a grey "!", and a tap says "Nothing urgent." in the same pop-up as "Nothing waits for you.". With something urgent it is a solid circle in the danger colour with a glow, the "!" white in light and dark ink in dark (92-5d). It has no count. A tap opens the Urgent pop-up, in the middle like Notices: "Urgent", "N waiting", ✕, then every urgent item's whole card with its line ("Scene · encounter", "Scene · rest", "Scene · light"). When the last urgent item is answered, the pop-up closes and the "!" turns grey. Neither pop-up ever opens by itself (⚑ 5): the glow is the signal.

**Urgent and slow** (⚑ 4). Urgent: a new encounter card (a check's hit, a table that rolled, a card made at a place), a rest due now, and a light that goes out this turn or next (or burnt out with the step). Everything else is slow.

**The light's item** (92-5). One item for each light in the party that goes out this turn or next: "‹Light›: ‹owner's› goes out next turn" (or "this turn"), and for a light that burnt out with the step, "‹Light›: ‹owner's› burnt out". Its one button is "Got it", with the tick. The step's toast no longer names the burnt-out light.

**An encounter run** (92-3, 92-3b; #1297 point 3). Start encounter on the place page opens the run of sheets over the page, as built, not over a card in a panel. When the run ends there is no closing toast: the card waits behind the "!", which turns red. The run's Undo is in the log.

**Move on** (92 note; mc-27 changes). On the place page Move on is always the accent, except as built while no session runs (Start or Resume session), while a find sheet or Edit piece is open, and between expeditions. No waiting item takes the accent. Inside the two pop-ups no button is the accent.

**The phone** (92-P1, 92-P2). Each pop-up fills the screen. The GM's phone has no Menu bar, so Notices and "!" go into the phone's top row (Further Notes, sitting B, ⚑ B3). As 92-P5 draws it: ≡, Notices, the title cut with "…", "!", ✉, then ⋯ where the screen has options; plain icons, no rounded groups. Reference leaves the GM's phone top row and becomes the first row of the drawer's As the GM, as on a tablet, so the title keeps about 100 px at 375 px (92-P5r). The player's phone top row takes "!" before ✉; the player has no Notices button there.

### Part 2: fewer toasts (page 92 part 2; ⚑ 8 to 12; docs/06 "Toasts with Undo")

**The rule.** A toast shows only when a tap has an effect the person cannot see, or when the app learns too late that a change failed. Everything else says itself in place, and Undo is in the log.

| What happened | Today | Becomes | Frame |
|---|---|---|---|
| Something leaves the view (a drop, a give out of the party, emptying a container, the last of a stack) | toast with Undo | toast with Undo, kept | 92-9 |
| A change elsewhere ("Chainmail stops arcane casting", "Your class was cleared") | toast | warning toast with Undo, kept | 92-9 |
| A change the server refused after the screen moved on | error toast | error toast, kept; its ✕ log line stays | 92-10 |
| An on/off control (an eye, a switch) | toast with Undo | no toast; the row glows once (spd-4) and its words change; a second tap undoes. Familiar ground on the GM's map does not glow: the feet beside it change (#2454) | 92-6 |
| A result the screen shows ("✓ Sent to …", an HP figure, a pick, "Shown to the party") | toast with Undo | no toast; Undo in the log | 92-7 |
| A confirmation or information ("Sent to your GM.", "Note added.", "Campaign saved.") | toast | no toast | 92-T |
| A refusal the app knows at once, or an error back while the tapped button is on screen ("Pick one first.", "Only someone in the camp can cook.") | toast | a pop-up from the tapped button, until the next tap | 92-8 |
| A card or action is ready (the encounter run's end, a light burnt out) | toast | behind the "!" (the GM's, or the player's own) | 92-3b, 92-11 |
| "A new version is ready" | toast with Reload | an item in Notices with Reload (the GM's Notices; the player's Notices box) | 92-T |
| A settings screen's save (Rules for this campaign, Character fields) | "Saved" toast | a quiet "Saved" beside the screen's heading | 92-T, ⚑ 11 |

**A toast that stays** (⚑ 8, 9). It stays 3 seconds; an error toast over two lines stays 6. Any tap elsewhere, or a swipe on it, closes it; it has no close button. The hold (a finger, a pointer, focus) still pauses it. One toast at a time; a new one replaces the old one. Its look is unchanged (la-6).

**The pop-up from the button** (⚑ 10; 92-8). A small card that points at the tapped button, above or below it, whichever side has room; on a phone it takes the width between the margins. It holds the reason in bold and, where there is one, a second line. No timer, no bar. The next tap anywhere closes it. It replaces hr10-1's centred pop-up for a blocked button.

**The player's "!"** (⚑ 12; 92-11, 92-P4). The player's Menu bar has the same "!" beside ✉, grey hollow ring or solid red glowing circle. Its Urgent pop-up holds the player's own urgent items: their light that goes out this turn or next (with Light another), having no light at all (the "No light, Light a rushlight" line leaves the Player tab and becomes this item, with its action; Francis 15:07 UTC), and a roll the GM asks for now (with Enter roll). Everything else stays in the Player tab's Notices box. "Torch burnt out · Light another" is no longer a toast.

## User Stories

**The page**
1. As a GM, I want the place page to have no "Waiting for you" panel, so that the place, the map and the party have the room.
2. As a GM in a dungeon, I want Player Actions across the whole row, so that I read what each player does in one line.
3. As a GM outside a dungeon, I want the party tile where the panel was, so that the tiles stay full.
4. As a GM, I want Move on to be the accent whatever waits, so that the page's main step never moves.
5. As a GM with no session running, I want Start or Resume session to keep the accent, so that the first step is still clear.
6. As a GM on a phone, I want the place page with no panel at its top, so that the place comes first.

**Notices**
7. As a GM, I want Notices to count the Scene's slow items too, so that its count is everything I owe.
8. As a GM, I want one tap on Notices to open every slow item at once, so that I see the whole list without paging.
9. As a GM, I want the list in a pop-up in the middle of the screen, so that I keep my place on the page under it.
10. As a GM, I want each item as its whole card with its own buttons, so that I answer it in place.
11. As a GM, I want a line over each card that says where it comes from ("Players · Odo Marsh", "Scene · weather"), so that I know whose it is.
12. As a GM, I want the Scene's items first and the players' after, each under its heading, so that the table's needs come first.
13. As a GM, I want "3 waiting" in the pop-up's head, so that I know how many are left.
14. As a GM, I want an answered card to leave the list and the count to go down, so that the list is always what still waits.
15. As a GM, I want "Nothing waits for you." when nothing slow waits, so that a tap always answers.
16. As a GM, I want a player's request, sheet change, made thing, armour base and new character in Notices, so that nothing a player sends is somewhere else.
17. As a GM, I want a caller's ask and a proposed way in Notices, so that I answer them without hunting the Scene.
18. As a GM, I want the weather to roll and a reminder in Notices, so that they wait without blocking the page.
19. As a GM, I want the end of an expedition in Notices, so that I finish it when I am ready.
20. As a GM, I want ✕ to close the pop-up and leave the items waiting, so that I can come back to them.
21. As a GM, I want the pop-up to stay open while I answer several cards, so that I clear the list in one visit.

**The urgent "!"**
22. As a GM, I want a "!" beside ✉ always in the same place, so that I always know where to look.
23. As a GM, I want the "!" a grey hollow ring when nothing is urgent, so that it stays quiet.
24. As a GM, I want the "!" a solid red glowing circle when something is urgent, so that I see it from across the table.
25. As a GM, I want the red to show in dark mode too, so that it works at night.
26. As a GM, I want a tap on the grey "!" to say "Nothing urgent.", so that the tap is never dead.
27. As a GM, I want a tap on the red "!" to open every urgent card at once, in the middle of the screen, so that I deal with them together.
28. As a GM, I want the urgent pop-up never to open by itself, so that it never covers what I am doing.
29. As a GM, I want the "!" to turn grey when the last urgent card is answered, so that I know I am done.
30. As a GM, I want the urgent pop-up to close by itself once it is empty, so that I am back on the page.
31. As a GM, I want "Urgent" and "Notices" as the pop-ups' titles, so that I can tell the two apart.

**What is urgent**
32. As a GM, I want a new encounter card behind the "!", so that I deal with it now.
33. As a GM, I want a check's hit and a table that rolled behind the "!", so that every encounter is in one place.
34. As a GM, I want a rest that is due now behind the "!", so that the party rests on time.
35. As a GM, I want a light that goes out this turn or next behind the "!", so that I warn its owner in time.
36. As a GM, I want a light that burnt out with the step behind the "!", with "Got it", so that it waits until I have said it.
37. As a GM, I want the step's toast not to name the burnt-out light, so that it is said once.
38. As a GM with a split party, I want each group's items named with the group, so that I know which group they concern.

**The encounter run**
39. As a GM, I want Start encounter to open the run over the place page, so that the run starts where I tapped.
40. As a GM, I want no toast at the run's end, so that nothing distracts the table.
41. As a GM, I want the card to wait behind the "!" after the run, so that I reveal it or finish it when I am ready.
42. As a GM, I want the run's Undo in the log, so that a mistake can still be taken back.

**Other tabs**
43. As a GM on the Players or Rules tab, I want Notices and the "!" to keep the Scene's items, so that leaving Scene hides nothing.
44. As a GM on another tab, I want a tap on the "!" or on Notices with Scene items to take me to Scene with the pop-up open, so that I can answer them.

**The phone**
45. As a GM on a phone, I want Notices and the "!" in my top row, so that I reach them as on a tablet.
46. As a GM on a phone, I want each pop-up to fill the screen, so that its cards have room.
47. As a GM on a phone, I want a long name or 999 coins to wrap and three buttons to stack, so that nothing is cut.

**Access**
48. As a GM using a screen reader, I want the "!" named "Urgent, N waiting" or "Urgent, nothing waiting", so that I hear its state without the colour.
49. As a GM using a screen reader, I want each pop-up to be a dialog named by its title, with the focus inside, so that I can work through it.
50. As a GM, I want every button in the pop-ups at least 44 px, so that I hit it at the table.

**Fewer toasts**
51. As a player or GM, I want no toast when the screen already shows what my tap did, so that the table is not distracted.
52. As a player or GM, I want an eye or a switch to show its change in place with a short glow, so that I see it without a toast.
53. As a player or GM, I want a second tap on an on/off control to undo it, so that I need no Undo button.
54. As a player or GM, I want Undo for any change in the log, so that a toast is not my only way back.
55. As a player, I want a toast with Undo when something leaves my view (a drop, a give), so that I can take it back.
56. As a player, I want a warning toast when my tap changes something on another tab, so that I learn it at once.
57. As a player or GM, I want a toast to last 3 seconds, so that it goes quickly.
58. As a player or GM, I want a long error toast to last 6 seconds, so that I can read it.
59. As a player or GM, I want any tap elsewhere or a swipe on a toast to close it, so that I never aim at a small ✕.
60. As a player or GM, I want a toast to pause while my finger is on it, so that I can read it.
61. As a player or GM, I want a refusal to say its reason in a small pop-up beside the button I tapped, so that the reason sits where I look.
62. As a player or GM, I want the next tap to close that pop-up, so that it never blocks me.
63. As a player or GM, I want an error toast when the server refuses a change after I moved on, so that I know it did not happen.
64. As a GM, I want a quiet "Saved" beside a settings screen's heading, so that I know my change stuck without a toast.
65. As a player or GM, I want "A new version is ready" in my Notices with Reload, so that it waits for a calm moment.
66. As a player, I want no "Sent to your GM." toast, so that sending is calm; the card shows it is sent.

**The player's "!"**
67. As a player, I want a "!" beside ✉ that turns red when something is urgent for me, so that I see it at once.
68. As a player, I want my light going out this turn or next behind it, with Light another, so that I relight in time.
69. As a player with no light, I want that behind the "!" with its action, so that the Player tab's columns stay level.
70. As a player, I want a roll the GM asks for now behind it, with Enter roll, so that I answer at once.
71. As a player, I want no "Torch burnt out" toast, so that the "!" says it once.
72. As a player using a screen reader, I want the "!" named "Urgent, N waiting" or "Urgent, nothing waiting", so that I hear its state.

## Implementation Decisions

**The model (technical)**
- `src/modules/expedition/waitingModel.ts` gains a new kind, `light`, placed after `rest` in `WAITING_ORDER`, and a pure split of the items into urgent and slow: urgent = `encounter`, `rest`, `light`; slow = every other kind. The split gives each list in the model's order, its count, and, for Notices, the two groups (Scene: `expeditionEnd`, `weather`, `reminder`, `decision`, `way`; Players: `playerItem`). The open item, the rows, "N more" and "1 of 4" (`waitingView`, `windowFor`, `openAfterAnswer`) are no longer drawn on the GM's screens by this spec; they stay for any reader that still uses them, and the builder removes what no reader uses.
- Each item carries its source line's words ("Players · ‹name›", "Scene · ‹kind word›"). The kind words: encounter, rest, light, weather, reminder, decision, way, end. A player's item names its player.

**The provider (technical)**
- `SceneWaitingProvider` (`src/app/sceneWaiting.tsx`) moves up to the GM's campaign screen (`GmCampaign`), around the top row and every tab, so that the Menu bar reads and hosts the items. The Players tab's own provider and the Scene tab's are replaced by it.
- The two pop-ups are the hosts of the cards: each pop-up, while open, puts its items' containers into its list (`CardHost`, as the panel does today; moving a container never remounts its card, so a choice in progress and the focus survive). While both are closed, the containers stay with the provider, out of the page.
- The players' items are fed as today by `WaitingForYou`'s source, mounted under the moved provider on every tab, and by two new sources for the Players tab's "Waiting for approval" items: each waiting sheet change (`SheetChangeCard`) and each character waiting for approval, with their built cards.
- **Off Scene** (technical; ⚑ B4 for its visible part). The Scene's sources (`SceneTime`, `EncounterWaitingSource`, the end card) exist only while Scene is open. When Scene closes, the provider keeps a stub of each of its items (id, kind, title, source line), so the counts and the "!" stay right. A tap on Notices or the "!" while a stub stands goes to Scene first and opens the pop-up there, once the sources have registered again. A stub never draws a card.
- Where the strip draws its own boxes today (a town with no place page: `useWaitingPanelOn` false), it keeps doing so; the pop-ups take only what the panel took.

**Notices (`NoticesButton`, `GmCampaign`)**
- Its count is the slow items: `gmWaitingTotal` as built (`waitingTotal(gmWaiting)`, read on every tab) plus the Scene's slow items, the caller's asks included (today left out of the count, sc-1). `knownNothingWaits` takes the Scene's slow items into account; `onlyAsksWait` and its jump to Scene go (the ask is in the pop-up).
- Its tap opens the Notices pop-up (the app's centred pop-up, `Dialog`; on a phone the whole screen), with nothing slow waiting the "Nothing waits for you." pop-up as built (`BlockedSheet`), and while a read of what waits loads or has failed, the pop-up with what is known and a line "Still reading what waits." (technical: the Players tab is no longer the fallback).
- The pop-up: head "Notices", "N waiting", ✕; a group heading for each group that has items ("Scene", "Players"); each item its source line in the small muted line, then its whole card. No accent inside.

**The "!" (new part, `UrgentButton`)**
- A new part beside `MessagesButton` in the Menu bar's right group (`TopRow`'s `menuBar` gains `urgent`), drawn as 92-1 and 92-3b draw it: a 44 px target; quiet: a hollow ring in `--control` with the "!" in `--control`; on: a solid `--danger` circle with a glow, the "!" in the danger colour's ink (white in light, dark ink in dark; 92-5d). The glow from tokens only; a new glow token, if one is needed, is named in `docs/06`'s Design tokens. Under reduced motion the glow does not pulse (it is steady in the frames too).
- Its accessible name: "Urgent, N waiting" when on, "Urgent, nothing waiting" when quiet. Its tap: the Urgent pop-up when on; the blocked-action pop-up "Nothing urgent." (title alone, ✕) when quiet.
- The Urgent pop-up: head "Urgent", "N waiting", ✕; each item its source line, then its whole card; it closes by itself when its last item is answered. No accent inside.
- The part is built so the player's own "!" (92-11, a later spec) can reuse it: its look and pop-up take the items and words from the caller.

**The place page (`GmPlacePage`, `PartyGroups`)**
- `GmPlacePage` draws no `WaitingForYou` (the `waiting` element and every place it stands: the right column, the side tiles of 79-9 B, a dungeon's tile beside Player Actions, the phone's top). In a dungeon Player Actions spans the row (82-1 as redrawn); outside one the party tile takes the place (as 79-9 B draws it without the panel). `useExpectPanel` stays as the signal that the Scene's items go to the pop-ups (it may be renamed).
- **Move on's accent:** `moveOnAccent` no longer reads `useWaitingAccentItem`; `accentOwner` loses `waiting` on the place page (it keeps it where the strip draws its own boxes, a town). The reminder card's, the rest's, the hit's, the end card's and the encounter card's own accent rules (`accentOn`, `accent={owner === 'waiting'}`, enc-18's Start encounter then Done) draw their buttons plain inside the pop-ups.

**The encounter run (`EncounterCardRun`, `runAsk`, `EncounterRun`)**
- Start encounter (on the place page, `useMeetAtPlace`) asks for the run as built; `EncounterLoop` opens the run of sheets without opening a panel item first (the `panel?.open(...)` call goes). The run stays over the page.
- `EncounterRun`'s `end` shows no closing toast. The run's answers keep their log lines and the log's Undo (the builder checks the log offers Undo for the last answer; if it does not, a scope check). A refusal after the run keeps its error toast (late error, page 92 part 2).

**The light's item (`SceneTime`, `src/modules/expedition/card.ts`)**
- The advance's light lines (`light-low:` and `light-out:` in `card.ts`) become items of the kind `light` on the GM's place page, in place of the reminder items (`light-low`) and the step toast's words (`light-out`, the `ended` words in `SceneTime`'s step toast, st-1). Which lights: a light that goes out this turn or next (from the light's time left, `light.ts`, at the clock after the step), and a light that burnt out with the step. The builder checks that `warned` matches "this turn or next"; if it warns earlier, the item shows only from the turn before.
- Words: title "‹Light›: ‹owner's› goes out next turn", "… goes out this turn", "… burnt out"; one action "Got it" with the tick, which clears the line as the reminder card's Done does today.

**Toasts (part 2)**
- `ToastHost` (`src/ui/ToastHost.tsx`) and `Toast` (`parts.tsx`): the time becomes 3 seconds (it is 5, tr-2); an error toast whose words take more than two lines, 6 (tr-16, as built); a tap anywhere outside the toast, or a swipe on it, closes it. The hold, one toast at a time, the replace rule and the look stay as built.
- **Every toast call is sorted by the table above** (92-T). There are 84 files that call `useToast()` and about 650 calls (`useToast`, `useToastSwap`, `useTapToast`, `useErrorToast` and their wrappers; a scan of 17 Dec: grimoire-notes `scratch/design-reworks-carry/toasts/toast-calls-main.csv`, a map, not a count). Each call keeps its toast, drops it, or becomes the pop-up from the button. The tickets go by screen family (the Player tab, the Pack, the Magic tab, the Scene and place page, the GM's Players and Rules, creation and the library); each ticket lists every call it sorted, by file, with its row of the table, in `pr-text.md`. Undo that leaves a toast stays in the log as built (`LogView`); a builder who finds a change whose log line has no Undo writes a scope check, not a new toast.
- **The row's glow for an on/off control** is spd-4's reveal glow as built (450 ms); the control's words change as built.
- **The pop-up from the button** is a new part (`ButtonTip`, `src/ui/`), opened by `useBlockedSheet`'s `explain` in place of `BlockedSheet` when the caller gives the tapped button; `BlockedSheet` stays for "Nothing waits for you." and "Nothing urgent." (centred, title alone). Position: above or below the button, whichever has room; on a phone the width between the margins. Closed by the next tap anywhere (on a button that tap also acts since #2755; elsewhere it only closes it), by Escape, and when the button leaves the page. A screen reader hears it as a status at once. `aria-disabled` buttons keep it (hr10-1).
- **"Saved" on settings screens**: `RulesForCampaign`, `SettingRules` and Character fields show "Saved" in the muted line beside their heading for 3 seconds after a save, with no toast; a failed save keeps its error toast.
- **"A new version is ready"** (`AppUpdateProvider`): an item in the GM's Notices pop-up (Scene group: kind word "app") and in the player's Notices box, each with Reload; no toast. It counts in Notices.
- **Readers of the toast's time** (each prints or tests 5 s): `ToastHost` and its tests, `docs/06` Toast row (already says 3 s, not built), the gallery's toast specimen, and the layout checks that wait on a toast; the builder lists every other one found by searching `5000` and "5 seconds" near toasts.

**The player's "!" (part 2)**
- `PlayerScreen`'s Menu bar (`TopRow` `menuBar`, the player's) takes `UrgentButton` beside ✉, on every tab, with the player's urgent items: from `PlayerNotices` (its list is read on the Player tab only, mpa2; the "!" reads the three urgent kinds on every tab: the character's lights, the GM's asks for a roll now): a light that goes out this turn or next (`useCharacterLight`; its action Light another opens the light's pop-up, lsc-b1), no light at all ("No light", today `Darkness` beside the portrait, which leaves the Player tab), and a roll the GM asks for now (the weather or a check the GM sends, `useWeatherNotice` and the asks' read; Enter roll). The phone: in the player's phone top row, as ⚑ B3 for the GM.
- The burnout toast "‹light› burnt out · Light another" (`useCharacterLight`) goes; the item behind the "!" replaces it.

**Readers of "Waiting for you"** (each prints or names it; the builder changes each named "changes", keeps each named "kept")
- `WaitingPanel` and its region "Waiting for you" (`WaitingForYou.tsx`): changes, no longer drawn on the place page; on the Players tab per ⚑ B1.
- `GmPlacePage`'s right column, side tiles, dungeon tile and phone top: changes (gone).
- The gallery's "Waiting for you" tile (`GmTurnSpecimens`) and panel (`MoveOnSpecimens`): changes with the place page.
- The camp's blocked words, "Start it or dismiss it under Waiting for you, then make camp." and the plural (`campPlay.ts`): changes to "… behind the "!" …" ("An encounter is waiting. Start it or dismiss it behind the "!", then make camp.").
- The player-only pop-ups' "Go to Waiting for you" and "it waits for you in Waiting for you" (`playerOnly.tsx`, `playerView.ts`, `GmCampaign`'s go-there): per ⚑ B1 (kept if the Players tab keeps its panel; else "Open Notices" opening the pop-up at the item).
- The `BlockedSheet` action words "Go to Waiting for you" (`BlockedSheet.tsx`'s doc): as the line above.
- The Players tab's badge and glow and the drawer's "Players, N waiting" (`gmTabs(gmWaiting)`, mpa3): kept (they count the players' items only).
- `src/testing/openWaiting.ts` (the tests' helper that reads the panel): changes to read the pop-ups.

**Docs**
- `docs/06`: Top row (Menu bar: the "!", Notices's pop-up and count), the new Urgent button row, the Waiting for you row (gone from the place page; what is left), the GM's place page layout, Toast (the run's closing toast and the step's light words go), and each touched component's Code column. `docs/05`: what waits for the GM and where; Move on's accent. `docs/09-new/<branch>.md`: a line for each technical decision and each departure.

## Testing Decisions

- A good test checks what the GM sees and taps: words, roles, accessible names, counts, what a tap opens. Never class names, call order or the provider's inner state.
- **Seam 1, unit tests on the model** (Vitest), prior art `src/modules/expedition/waitingModel.test.ts`: the split of every kind into urgent or slow; the order inside each; the two groups of Notices; the counts; the source line words; the new `light` kind's place; repeats renamed as built.
- **Seam 2, component tests on the GM's campaign screen** (Vitest and Testing Library), prior art `src/app/gmMenuBar.test.tsx`, `src/app/gmMenuBarReview.test.tsx`, `src/app/waitingPanel.test.tsx`, `src/app/gmPlacePage.test.tsx`, `src/app/endCard.test.tsx`: Notices's count with Scene items and players' items; its pop-up's head, groups, source lines and cards; an answered card leaving and the count going down; "Nothing waits for you."; the "!" names and its two taps ("Nothing urgent.", the Urgent pop-up); the Urgent pop-up closing on its last answer; the place page with no "Waiting for you" region; Move on the accent while an item waits; the run's end with no toast and the "!" on; the light item and its Got it; the off-Scene stub and the tap that goes to Scene. Rules tried in order get a test where two rules give different answers: an item that is urgent by kind against one slow; a quiet "!" against a stub that keeps it on; Notices's three answers (nothing, still reading, the list).
- **Seam 3, layout checks** (Playwright, real browser), prior art `tests/layout/menuBar.spec.ts`, `tests/layout/waitingPanel.spec.ts`, `tests/layout/dungeonPlacePage.spec.ts`: the place page at 1180 and 1440, light and dark, with no panel (92-1); each pop-up centred (92-2, 92-5) and at 375 the whole screen (92-P1, 92-P2) with a long name, 999 coins and three stacked buttons; the "!" quiet and on (92-1, 92-3b, 92-5d), its 44 px target, its contrast in both themes; no sideways scroll. Pictures saved beside the frames for sitting C. `waitingPanel.spec.ts` pins today's panel; its purpose lines are rewritten in the same edit as its assertions.
- **Part 2, toasts** (component tests per screen family, prior art `src/ui/ToastHost.test.tsx` and each screen's own tests): for each sorted call, the tap's outcome as the table says (a toast with Undo; none, with the change shown in place; the pop-up from the button with its words). The host: 3 s, 6 s for a long error, closed by a tap outside and by a swipe, paused by a hold. `ButtonTip`: its words, its status role, the next tap closing it without acting. Tests that assert a toast which now goes have their purpose, name and assertion rewritten in one edit (the test-words rule). Layout: 92-8's pop-up above and below a button at 1180 and 375; 92-9 and 92-P3's toast; the player's "!" (92-11, 92-P4).

## Out of Scope

- The D11 frames of other loops (63 monsters at the table, 75 level-up training, 82-10 the caller's path, 85-D2 a made thing, 87 and 88 the town): each loop lands its own cards in the pop-ups once this spec is on `main`.
- The town with no place page: the strip's own boxes, as built.
- The GM's view of a player (its Menu bar keeps "‹ Players"); the player's Notices box and sheet beyond the items that move behind the "!" and the new-version item.
- A toast's look (la-6), its bar and its hold: as built.
- Any change to what an item's card shows or does inside the pop-ups (per ⚑ B2).

## Further Notes

- **Seams** agreed by Francis on a card, 2026-12-17 16:44 UTC ("Yes, the three seams"). Part 2's tests sit in the same three seams.
- **Sitting B, answered by Francis 2026-12-17 16:46 UTC ("yes to all": the recommended option of each):** nfg-b1 the Players tab keeps its panels as built; nfg-b2 each card as built inside the pop-ups; nfg-b3 the GM's phone top row gets Notices and "!" after a designer draws 92-P5 and Claude approves it (the player's phone the same); nfg-b4 off Scene the counts stay and a tap goes to Scene with the pop-up open. The questions as they were put:
  - **⚑ B1, the Players tab.** Page 92 drew only the place page. Recommended: the Players tab keeps its "Waiting for you" and "Waiting for approval" as built, the same cards also in Notices (one card in one place at a time: the open pop-up takes it). Other option: the Players tab loses both; Notices is the only home, and the player-only pop-ups' "Go to Waiting for you" becomes "Open Notices".
  - **⚑ B2, the cards in the pop-ups.** The frames draw some cards with other buttons than the built ones (92-2's made thing: Edit, Send back, Approve, against the built Approve, Edit first, Decline; 92-5's rest: Rest now and Not yet, against the built Answer). Recommended: each card as built, inside the pop-up's frame and source line; the frames' buttons were sketches. Other option: rebuild those cards to the frames.
  - **⚑ B3, the GM's phone.** The phone has no Menu bar. Recommended: Notices and "!" go into the GM's phone top row beside ≡, in the Menu bar's order; a designer draws the frame (92-P5) and Claude approves it after the 375 px check (phone layouts are Claude's, 3 Dec), before its ticket builds the screen. Other option: the phone keeps the place page's panel until a later loop.
  - **⚑ B4, off Scene.** Recommended: on Players or Rules, the "!" and Notices keep the Scene's items, and a tap that needs a Scene card goes to Scene with the pop-up open. Other option: the Scene's items count only while Scene is open.
- Hard rule 10 holds: no confirm is added; the run's Undo moves from its toast to the log.
- Hard rule 7: the "!"'s red and glow are tokens (`--danger`, the glow from it), checked in both themes.
- #1297 closes with this spec's pull request.
