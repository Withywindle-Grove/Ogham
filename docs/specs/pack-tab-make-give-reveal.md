---
status: built, merged to `main` 2026-12-20 as 9c34e6cc (PR #1060; tickets #1031 to #1036, #1061, #1066). Send back's word is built in the database only; in the app it is not built: made things count at once (#1455, closed). Departures: see "Built, with departures" at the foot. Written 2026-12-10 from Francis's `/to-spec` in the sitting's thread (the second of four, pt-2; no interview: everything below was ruled at sitting A, pt-1 to pt-53, and drawn on page 85). Parts checked against the code on the branch's base (`main` at 6a909fc). The test seams are agreed and sitting B is ruled (Further Notes); the spec is final
loop: the Pack tab, loop 10b of four (pt-2): make, give, reveal, divide and the purse. Before it 10a the tab, lists and rules; after it 10c encumbrance in detail, 10d item condition
parent: #1012
rulings: docs/design/rulings/pack-tab-a-2026-12-10.md (pt-1, pt-10, pt-25, pt-30, pt-38, pt-39, pt-46, pt-48 (⚑ 5, ⚑ 6), pt-53). Read with them: K22 (the Reveal pop-up, k22-4), pk-2, pk-3 (Take from the stash), the one-off rulings of 2026-10-23 and 2026-10-24 (a player's one-off waits for the GM; the GM may edit it first), the deletion exceptions (09, Standing rulings), ds-2 (the eye toggle), mt-37 (the plain ✕)
intents: docs/intents/pack-tab-2026-12-10.md
tickets: MG-1 #1031, MG-2 #1032, MG-3 #1033, MG-4 #1034, MG-5 #1035, MG-6 #1036, MG-1b #1061, MG-1c #1066 (filed 2026-12-10; MG-1b and MG-1c on 2026-12-11 for B5 and B6, after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). Home One: MG-1, MG-1b, MG-1c, EN-1, IC-1.
mockups: december/85-pack-tab-sitting-a.html (page 85), approved 2026-12-10 (pt-53): 85-D1, 85-D2, 85-E1, 85-F1, 85-F1b, 85-F2, with the picks of 85-J (J2) and 85-K (K1). The PC does not differ from the tablet; the phone keeps the tablet's sheets one column wide (06, 375 px rules)
when: written now; builds after spec 10a's tickets on its integration branch (this loop reads 10a's tiles and button group)
migrations: one (Home One): Divide as one database step, and a told fact hidden again (B3)
---

# Spec: the Pack tab, make, give, reveal and divide (loop 10b)

**App-wide rules (`redraw-17-dec`).** Page 85 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: the Pack's foot is Make an item · Add item, one group (the phone: Make · Add item; Add item's icon sack). The GM's made-thing sheet's Edit, Send back and Approve are one group with icons. "Your GM sees it first. Until then it waits under Made by you and counts in nothing." goes behind ⓘ, and so does an item's source line (85-B1). The encounter card's answers are a group that stacks under 352 px (09 `la-1130-icon-left`); the scene's reveal reads the same `RevealPopup`. Waiting for you moves to the Notices button (#1297, page 92, `redraw-17-dec`: built before this loop's screens): where this spec says the GM answers in Waiting for you, the card lands in Notices; the frames move there once Francis answers page 92.

Today a player makes a thing the packs do not have from Add item's "Not listed? Make a one-off item" (`src/app/AddItem.tsx`); it waits for the GM, who approves it, edits it first, or declines it on the GM console (`src/app/WaitingForYou.tsx`; `inventory.approve`, `inventory.decline`, `src/modules/inventory/inventory.ts`). A waiting one-off counts in nothing (`carrierLines`, `src/modules/inventory/packView.ts`). The GM tells a hidden fact of an item through the Reveal pop-up (K22, `src/app/RevealPopup.tsx`; `inventory.tell`). The Party stash is its own screen with Take (`src/app/StashScreen.tsx`); nothing divides it. The purse is its own sheet (`src/app/PurseSheet.tsx`). This loop draws making as its own sheet, gives the GM one sheet to approve, edit or send back, hides the magic spark until the GM shows it, puts the GM's reveal on eye toggles, and divides the stash in one change.

Every example is invented (hard rule 2): Wenna Rook, Tamsin, Orrin and Pell (Down); a bone whistle, a plain silver ring that is truly the Ring of the still pool, a silver candlestick, a green glass vial, a mill bell; 412 gold and 30 silver in the stash.

## Problem Statement

A player who finds a thing no pack has must go through Add item's search to a small link, and the form does not ask what kind of thing it is, what it is worth, or where it goes. The GM approves it from a list far from the pack, and cannot send it back with a word: Decline deletes it. A hidden magic item shows the magic mark to its holder before anyone knows it is magic, which spoils the find. The GM tells a fact through a list of buttons, and cannot take a told fact back. When the party comes home with a haul in the stash, someone does the division on paper and moves each coin and thing by hand, one at a time.

## Solution

**Make an item** (pt-10, pt-23, pt-48 ⚑ 5; 85-D1). From the Pack tab's foot (**Make an item**, spec 10a) and from Add item's "Not here? Make an item". A sheet, a plain ✕:

- Name; **Type** as a button group (J2) with each type's icon; **Weight in coins** as a stepper, or **small**; **How many**; **Value** (optional; shown on the item's sheet, counted in no total until the money loop, B2); **What it is** (the words); **Copy from an item in the lists** (fills the form from an item of the Equipment lists, spec 10a, for the player to change).
- A weapon, armour or container shows its own few fields when its type is picked (damage; armour class; how much it holds).
- The foot: where it goes ("Put in: Belt pouch", the same place button as Add item's, spec 10a) and **Send to the GM** (the accent). The GM's own goes in at once, into the campaign's homebrew as built.
- A Notice at the top: "Your GM sees it first. Until then it waits under "Made by you" and counts in nothing." A waiting thing counts in no load, no list and no total (⚑ 5, ruled: as built).

**The GM's sheet for a made thing** (pt-10; 85-D2). From the GM's Waiting for you and from the player's pack: the name, "Made by Wenna Rook, today. Waiting for you.", the facts line, the words, and three buttons: **Edit** (the same form), **Send back** (an optional word, **not built: made things count at once** (#1455); it removes the thing, with Undo, B1), **Approve** (the accent; it goes where the player chose). Undo on each.

**Made by you** (spec 10a's tile) lists what waits. A thing sent back is gone; its player sees the GM's word once in a toast (B1).

**Give** (the built Give to, `inventory.move` and `inventory.giveAway`) keeps its sheet and takes the leaving fill (K1 Rose, spec 10a). Its list of who can take: the party's characters and the Party stash, as built. Retainers, followers and pack animals come later (Francis's goal 7).

**A hidden magic item** (pt-25; 85-F1, 85-F1b). Before the GM shows it is magic, its holder sees it as any plain thing: its seeming name and words, no spark, no "not yet known". Once the GM shows it is magic, the spark (the blue crystal) stays on it for good, on its row, its sheet and every list it is in. When the GM also shows its true name and words, the sheet shows them with "Magic" in the facts line.

**The GM's reveal** (pt-30; 85-F2). The GM's sheet of a hidden item: its seeming name with the spark (the GM always sees it), whose it is and where, then one row a hidden fact, each with the eye toggle (ds-2: an open eye is shown to players, a closed eye with lashes is hidden): **It is magic** ("Players see the spark"), **Truly: Ring of the still pool** (its true words under it), then any other hidden fact the built list holds (its bonus, a curse, charges, each power, a hidden field). A tap opens or shuts that eye at once, with Undo in the toast. **Edit** stays.

**Divide the stash** (pt-1, pt-38, pt-46, pt-48 ⚑ 6; 85-E1). From the Party stash's screen, a sheet:

- **Who shares**: a button group (J2) of the party's characters, several at once with ✓; a Down character shares and is chosen by default; a character who has left the campaign does not show (⚑ 6, ruled).
- **Coin**: "Coin · 412 gold, 30 silver", then "103 gold and 7 silver each" and "2 silver left over stays in the stash", with a small table beside it: each coin, in the stash, each share, left (pt-46). Coin is not changed into other coins.
- **Things**: one row a thing, its type and weight, and a button group (J2) of the people who share and **Stash**; each thing goes to one, Stash by default. "2 more things below" when the list runs on.
- **Divide** (the accent, the split icon): all of it in one change, with one Undo in the toast ("Divided: 103 gold and 7 silver each, 3 things given. Undo").
- Full Split Loot, the party fund, shares by the charter, treasure XP: the money loop (pt-1).

**The purse** keeps its built sheet (`PurseSheet`: Spend, Give to; the GM's Give coin, Take coin). This loop adds no purse screen; Divide puts each share in each purse through the built purse commands.

## User Stories

1. As a player, I want a Make an item button on the Pack tab's foot, so that I can make a thing without searching first.
2. As a player, I want to reach Make an item from Add item when my search finds nothing, so that I do not start again.
3. As a player, I want to name the thing I made, so that it reads as I found it.
4. As a player, I want to pick its type from a button group, so that it sorts with the right things.
5. As a player, I want a weapon to ask for its damage, so that it works when I attack.
6. As a player, I want armour to ask for its armour class, so that it counts when I wear it.
7. As a player, I want a container to ask how much it holds, so that I can put things in it.
8. As a player, I want to give a weight in coins, or say it is small, so that my load stays true.
9. As a player, I want to say how many, so that I can make six arrows at once.
10. As a player, I want to give a value if I know it, so that the GM can check it.
11. As a player, I want to write what it is, so that the table knows what I carry.
12. As a player, I want to copy an item from the lists and change it, so that a "dented helmet" takes a helmet's numbers.
13. As a player, I want to choose where it goes before I send it, so that it lands in the right place when approved.
14. As a player, I want a notice that the GM sees it first, so that I know why it does not count yet.
15. As a player, I want a thing I made to count in nothing until approved, so that nobody can carry a made-up thing for free.
16. As a player, I want the Made by you tile to show what waits, so that I remember it.
17. As a GM, I want my own made things to go in at once, so that I am not waiting on myself.
18. As a GM, I want one sheet for a made thing with Edit, Send back and Approve, so that I decide in one place.
19. As a GM, I want to edit a made thing before I approve it, so that I can fix its weight or value.
20. As a GM, I want to send a made thing back with a word, so that the player knows why.
21. As a player, I want to read the GM's word once when a thing is sent back, so that I can make it again better.
22. As a GM, I want Approve to put the thing where the player chose, so that nobody moves it after.
23. As a GM, I want Undo on Approve and Send back, so that a wrong tap costs nothing.
24. As a player, I want Give to list my party and the stash, so that I can hand a thing over in one tap.
25. As a player, I want Give in the leaving fill, so that I see it takes the thing out of my pack.
26. As a player, I want a hidden magic item to look plain until the GM says, so that the find is not spoiled.
27. As a player, I want the spark to show once the GM says it is magic, so that I know it is special.
28. As a player, I want the spark to stay for good, so that I never lose track of my magic things.
29. As a player, I want the true name and words to show once the GM tells them, so that I know what it does.
30. As a GM, I want to see the spark on a hidden magic item always, so that I know which things are magic.
31. As a GM, I want each hidden fact as a row with an eye, so that I can see at a glance what the player knows.
32. As a GM, I want a tap on an eye to show a fact at once, so that I can reveal in play without a dialog.
33. As a GM, I want to shut an eye again with Undo, so that a fact shown by mistake can be taken back.
34. As a GM, I want "It is magic" apart from the true name, so that a player can know it is magic before they know what it is.
35. As a GM, I want the bonus, a curse, charges and each power as their own rows, so that I reveal them one by one.
36. As a player, I want to divide the stash from its screen, so that sharing the haul takes one sheet.
37. As a player, I want to choose who shares with a button group, so that someone who left early is out.
38. As a player, I want a Down character to share by default, so that a fallen friend still gets their share.
39. As a player, I want a character who left the campaign not to show, so that the list is only the party.
40. As a player, I want to see each share of each coin before I divide, so that I know what I get.
41. As a player, I want what does not divide evenly to stay in the stash, so that nothing is lost or made up.
42. As a player, I want coin not changed into other coins, so that the division is plain.
43. As a player, I want a small table of coin in the stash, each share and what is left, so that the sum is easy to check.
44. As a player, I want each thing to go to one person or stay in the stash, so that we can share the candlestick and the vial.
45. As a player, I want things to stay in the stash by default, so that nothing moves unless we say.
46. As a player, I want Divide to happen in one change, so that it is quick at the end of a session.
47. As a player, I want one Undo for the whole division, so that a mistake is easy to put right.
48. As a player, I want the toast to say what was divided, so that I know it worked.
49. As a player, I want my share to land in my purse, so that I can spend it.
50. As a player, I want the purse sheet as it is, so that Spend and Give still work.
51. As a GM, I want Give coin and Take coin on the purse, as built, so that I can pay or fine a character.
52. As a player on a phone, I want each sheet one column wide, so that it fits 375 px.
53. As a player in dark mode, I want the eye toggles, the spark and the leaving fill to read in dark, so that the screen works at night.
54. As a player with a 45-letter name for a made thing, I want it to wrap, so that nothing is cut off.
55. As a player dividing 999 things, I want the list to run on below, so that the sheet stays usable.
56. As a player offline, I want Divide and Send to say why they wait, so that I know they will go when I am back.

## Implementation Decisions

### The readers (pure; seam A; none: data and logic only)

- **The make form's fields** by type: one pure reader of what a type asks (a weapon's damage, armour's armour class, a container's capacity), from the setting's `itemCategories` and the built item shapes (07, items), and the form's check (a name; whole numbers, hard rule 8).
- **Copy from**: a pure reader that turns an item of the lists (spec 10a's reader) into the form's values.
- **The spark** (`markerOf`, `src/modules/inventory/packView.ts`): today it reads the item's category. It becomes: a magic item shows the spark to a player only when the line's `revealedFields` holds the `magic` fact, or when the item was never hidden; to the GM always. Its readers: `ItemRow` (`src/app/ItemRow.tsx`), the item's sheet, the Equipment lists' rows, At hand's blocks (`PackScreen`'s At hand only view), the stash's rows (`StashScreen`). Each is listed in the ticket.
- **The reveal rows**: the built `factsOf` and `hiddenFacts` (`src/app/RevealPopup.tsx`, `src/modules/inventory/hiddenFacts.ts`) give the rows; this loop adds each row's state (shown or hidden) from `revealedFields`.
- **The division**: one pure function from the stash's coin and things, who shares and each thing's person to the shares (each coin divided by the number who share, rounded down; the rest stays) and the moves. Its words: "103 gold and 7 silver each", "2 silver left over stays in the stash". No coin is changed into another (pt-1).
- **Who shares**: the party's characters that are not archived (the built `archived` on a character); a Down character (`isDown`, `src/modules/characters/hp.ts`) is chosen by default (⚑ 6).

### The commands and the database (seams B and D)

- **Make** uses the built `inventory.add` with a one-off (approval `pending` for a player; the GM's into the homebrew, as built). The new fields (the value, the type's fields) ride the line's built item data.
- **Approve** and **Edit** use the built `inventory.approve` (with its `edits`, widened to the form's fields).
- **Send back** (B1, ruled) is the built `inventory.decline`, which gains an optional word (the GM's reason) in its logged change; the player's device shows it once as a toast ("Your GM sent back Bone whistle: too light for a whistle that loud."). The word and its toast are **not built: made things count at once** (#1455). Undo is the built one (`UNDOABLE_DELETIONS`, `src/core/undo.ts`). No new state.
- **Show a fact** uses the built `inventory.tell`. **Hide a told fact again** (B3, ruled) needs a command and its database twin of `tell_item` (migration): it takes the fact off `revealedFields`, logged; Undo shows it again.
- **Divide** is one command, `stash.divide`, logged as one event, its Undo one reversing event (hard rule 4). It moves each thing to its person (as `inventory.move`) and each share of coin to each purse (as `purse.give`) in one database step (a function, migration), so a half-done division never shows. Permission: any member of the party on the party's stash, as Take (pk-2); the GM. A new row in `src/testing/permissionCases.ts` and in `public.logged_commands`.
- Offline, Send, Approve and Divide wait in the built command queue and say so, as Take does (`stashToast.ts`).

### The screens (seam B; page 85)

- **The make sheet** is new, from the Pack tab's foot and Add item's "Not here?". The built "Make a one-off item" part of `AddItem` gives way to it; the creation variant (`StartingGear`) keeps its own.
- **The GM's made-thing sheet** is new; the GM console's Waiting for you (`WaitingForYou`) opens it.
- **The item's sheet** (`src/app/ItemSheet.tsx`) shows the spark by the new rule; the GM's view of a hidden item becomes 85-F2's eye rows in place of the Reveal pop-up's buttons (`RevealPopup`'s readers: the item's sheet, the hoard sheet (`src/app/HoardSheet.tsx`), the scene's reveal (`RevealToPlayers`)); each reader is listed in the ticket, and the ones page 85 does not draw keep the pop-up.
- **The divide sheet** is new, from `StashScreen`.
- **Words** follow the voice guide (06): "Make an item", "Type", "Weight in coins", "small", "How many", "Value (optional)", "What it is", "Copy from an item in the lists", "Send to the GM", "Made by … today. Waiting for you.", "Edit", "Send back", "Approve", "It is magic", "Players see the spark", "Truly: …", "Divide the stash", "Who shares", "Coin", "Things", "each", "left over stays in the stash", "Divide". The pack's words stay the pack's.

### Not changed

- The purse's sheet and commands (`PurseSheet`, `src/modules/inventory/purse.ts`), Take from the stash, Give's sheet (but its fill), the hoard hand-out, the GM's homebrew.

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes in a real browser), never how a part is built inside. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).
- **Seam A, the pure readers** (Vitest, in `src/modules/inventory/`): the form's fields by type and its checks; Copy from; the spark for a hidden item before and after `magic` is told, a never-hidden magic item, the GM; the reveal rows' states; the division with 4 sharers, a Down one, a left one, a remainder, no coin, one thing to each, all to the stash. Prior art: `hiddenFacts.test.ts`, `itemTruths.test.ts`, `coinWords.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the make sheet from both doors, the type's fields, Send to the GM, the waiting tile; the GM's sheet's Edit, Send back with a word, Approve and Undo; the spark on the row and sheet before and after; the eye rows, a tap each way and Undo; Divide's groups, table, defaults and one Undo. Prior art: `src/app/k22Reveal.test.tsx`, `revealedCard.test.tsx`, `waitingPanel.test.tsx`, `stashToast.test.tsx`, `packCoin.test.tsx`.
- **Seam C, the layout suite** (real browser, WebKit): 85-D1, 85-D2, 85-E1, 85-F1, 85-F1b, 85-F2 at 1180 and 375 px, light and dark, with a 45-letter name, ten sharers, 999 things; 44 px targets. Prior art: the pack layout specs under `tests/layout/` (`k29-pack-rows.spec.ts`, `packCoin.spec.ts`).
- **Seam D, the database** (Home One, `npm run test:db`): Divide moves all or nothing and its Undo puts all back; a stranger cannot divide; hiding a told fact takes it from the player's copy (hard rule 5); a sent-back one-off's word reaches only its owner and the GM. Prior art: the K22 tell tests, `supabase/tests/m3-health.test.ts` (logged commands).

## Out of Scope

- The tab, its tiles, Add item, the lists and rules: spec 10a.
- Load and movement in detail: 10c. Item condition: 10d.
- Full Split Loot, the party fund, the charter's shares, treasure XP, selling, valuing gems and jewellery, towns and banks: the money loop.
- Giving to retainers, followers and pack animals (later).
- An item's powers with uses (the Magic tab's 9a).

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes, the four seams"): four existing seams: A the pure readers, B the drawn screens, C the real-browser layout suite, D the database (Divide and hiding a fact again need database steps; Home One).

**Sitting B** (ruled by Francis 2026-12-10, one card each):

- **B1, Send back.** RULED by Francis 2026-12-10, 21:34 UTC (card "Delete it, as Decline does", against the lean): Send back is the built Decline (`inventory.decline`): the made thing goes, its log keeps a full copy, Undo puts it back (a deletion exception, as built); the GM's optional word rides the change and the player sees it once in a toast. The word is **not built: made things count at once** (#1455).
- **B2, a made thing's value.** RULED by Francis 2026-12-10, 21:35 UTC ("b2-a", his correction of the card he tapped): the form keeps **Value** (optional), as 85-D1 draws it; the item's sheet shows it ("Value 2 silver"); it counts in no total until the money loop.
- **B3, closing an eye again.** RULED by Francis 2026-12-10, 21:35 UTC (card "Yes, shut it again"): the GM can shut a told fact again, with Undo; the player's copy loses it (a migration for the database's twin of the tell).
- **B4, Divide's leftover things.** RULED by Francis 2026-12-10, 21:37 UTC (card "Stay in the stash", the lean): a thing nobody is given stays in the stash, as drawn; no "deal them out" button now.
- **B5, shutting "It is magic" while other facts are told** (MG-1's ⚑ 1). RULED by Francis 2026-12-11, 02:18 UTC (card "Shut only the spark", against the lean): only the spark goes; the true name, the bonus and any other told fact stay told. Telling any fact still tells "It is magic" too. MG-1 (#1031) built the other way; MG-1b (#1061, Home One, a migration) changes it and blocks MG-5 (#1035).
- **B6, opening the spark again** (MG-1b's ⚑ 1). RULED by Francis 2026-12-11, 03:24 UTC (card "Yes, the eye opens it again", the lean): once the spark is shut while the true name stays told, the GM opens it again from its eye, and telling any other fact brings it back too. MG-1c (#1066, Home One, a migration) builds it and blocks MG-5 (#1035).

**Order** (for `/to-tickets`): the database steps first (Home One: Divide, hide again), then the readers (form, spark, reveal rows, division), then the make sheet and the GM's sheet, then the spark's readers, then the eye rows, then Divide. It waits for spec 10a's button group and tiles on the integration branch.

**Fragile.** `markerOf` is read on five screens; `RevealPopup` on three. The tickets that change them list every moved picture.

## Built, with departures

PR #1060, merged to `main` 2026-12-20 as 9c34e6cc. Eleven migrations, `20261211000000` to `20261220100000`. Where a row differs from the text above, the row is what the app does.

| Spec line | Built as | Where |
|---|---|---|
| **Send back** "(an optional word)"; its player sees it once in a toast (B1) | **Not built: made things count at once** since #1825, so only older waiting things can be sent back (#1455). The database is ready: `decline_item` takes the word and keeps it apart, for the line's player and the GM. The sheet's Send back is the built Decline, with no word | `supabase/migrations/20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql:604`, `:648`, `src/modules/inventory/inventory.ts:811` |
| **Value** (B2) | Kept on the thing as `madeValue`, never `value`, so no price or total reads it; no Value field where the setting names no coin | `src/modules/inventory/makeItem.ts:111`, `:154` |
| 85-D1: Type in one row | Two rows of three on a tablet | `src/app/MakeItemSheet.tsx:72` |
| "Send to the GM (the accent)" | Only where the thing waits; the GM, and a player whose campaign asks no approval, read "Add" | `src/app/MakeItemSheet.tsx:226` |
| Offline | Send does not queue: it stays a button and says why it waits | `src/app/PackAddItem.tsx:150` |
| 85-D2: the facts line | Rows of a label and its value. "Also add to the campaign homebrew" stands in the sheet | `src/app/MadeThingSheet.tsx:138` |
| **A hidden magic item** (pt-25) | Its category is hidden too: a player's device holds the face's ("magic-ring" reads "ring") until "It is magic" is told | `supabase/migrations/20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql:52` |
| The same: "as any plain thing" | Any unidentified thing, plain or magic, says no type to a player and stands under "Other things" | `src/modules/inventory/packView.ts:115`, `src/app/PackTabList.tsx:30` |
| The spark "on every list it is in" | Not on the Equipment lists: they list the packs' entries, not a held thing. "Magic" stays in words beside the spark | `src/ui/parts.tsx:598`, `src/modules/inventory/packView.ts:99` |
| The reveal: "with Undo in the toast" | No toast: the eye glows once, a second tap turns it back, and the log keeps the Undo | `src/app/RevealEyeRows.tsx:40` |
| The reveal: other pop-ups stay | The item's Reveal pop-up is gone, and "Tell them everything" with it; the GM's view as the player has the same eye rows | `src/app/ItemSheet.tsx:379` |
| B3: a told fact hidden again | `inventory.untell`. While the hide stands, the log lines that told it are the GM's alone (`private.gm_only_event`) | `src/modules/inventory/inventory.ts:1074`, `supabase/migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql:712` |
| Undo of a give, after a stack is split | Refused once the stack's face has changed since the split, for the GM too; a player's Undo is refused when a line of it is now the GM's | `supabase/migrations/20261220100000_pack10b_fix5_1034_split_stack_changed.sql:32`, `:72`, `supabase/migrations/20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql:67` |
| **Divide the stash**: from the stash's screen | In its foot, beside Put in. The groups show full names | `src/app/StashScreen.tsx:342`, `src/app/DivideSheet.tsx:130` |
| Divide puts each share in each purse "through the built purse commands" | One command, `stash.divide`, and one database step with one Undo; a thing given does not join a same-name stack | `src/modules/inventory/stashDivide.ts:51`, `supabase/migrations/20261211000000_mg1_1031_divide_and_hide_again.sql:52`, `:243` |
| 85-D1 and 85-E1: the plain face | Both sheets keep the Pack's book type (Francis, 20 Dec) | `src/app/MakeItemSheet.tsx`, `src/app/DivideSheet.tsx` |

Sitting C (Francis, 20 Dec) kept the rest as built. Decisions: `docs/09-decisions-log.md`, 2026-12-10 to 2026-12-20 (search MG-1 to MG-6 and "PR 1060").
