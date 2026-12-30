---
status: written 2026-12-22 by `/to-spec`, typed by Francis (20:56 UTC). Sitting B, 2026-12-22 21:03 to 21:15 UTC: Francis answered questions 1 to 4; the test seams (question 5) are Claude's reading. Tickets filed 2026-12-22
loop: the Player tab
rulings: `docs/design/rulings/player-tab-2026-12-22.md` (ptb-1 to ptb-27; ptb-28: `docs/09-new/claude-project-thread-683r3t.md`; ptb-29: `docs/09-new/claude-project-thread-l1d18a.md`; ptb-30: `docs/09-new/claude-project-thread-q0xnmc.md`). Read with it: gms-1 to gms-5 (`scene-gm-status-2026-12-22.md`), ps-2a and ps-5, lu-1, lu-13 to lu-15 and lu-20, #1737 ("Yes, the GM approves", 2026-12-22)
intent: none of its own; the sitting opened on Francis's words of 2026-12-22 and the feedback of the game of 2026-12-20 (private notes repository, `scratch/player-tab-design/`)
mockups: `docs/design/mockups/december/99-player-tab-sitting-a.html` (page 99). Francis approved the tablet frames on 2026-12-22 from 18:02 to 20:47 UTC, and the other sizes at 20:39 UTC. He approved 99-P35 at 21:15 UTC. He approved 99-P36 on 2026-12-25, and 99-P37 and P38 on 2026-12-26. 99-Q20 to Q25 are by Claude. 99-P2, P10 and P11 were shown and have no yes of their own
migrations: five, PM1 to PM5 below. Each is built and tested on the PC (Home One)
order: starts after the new Scene (`docs/specs/scene-build.md`, PR 1718) is on `main`
go-live: after the pack work in "Order and go-live"
tickets: #1824 to #1851 (filed 2026-12-22, after Francis approved the breakdown at 22:29 UTC; native blocked-by links; each a sub-issue of #1819), with #750 from an earlier loop. By row: PLT1 #1824; PLT2 #1833, #1834; PLT3 #1835, #1836; PLT4 #1837; PLT5 #1838, #750, #2210 (filed 2026-12-25; before #1850); PLT6 #1829, #1830; PLT7 #1839, #1840, #2212 (filed 2026-12-26; the go-live does not wait for it); PLT8 #1828, #1841; PLT9 #1842; PLT10 #1825, #1843; PLT11 #1826, #1844, #1845, #1846; PLT12 #1827, #1847; PLT13 #1848 to #1851; pack work #1831, #1832. Home One: #1824 to #1828
---

# Spec: the Player tab

One page shows what a player needs in a turn. The left holds what a character spends, does, wears or has for a time. The right holds what is intrinsic. Everything else is one tap away, under three tiles. Every example is invented (hard rule 2). Frame ids start with 99: P is the player's tablet, G the GM's tablet, U the upright tablet, W the PC, Q the player's phone, H the GM's phone.

**In plain words, for Francis:**
1. This builds the page you approved. Nothing in it is redesigned here.
2. The database gets five new pieces: more kinds of pins, coin and items that count at once, points a player moves, the request to switch characters, and Dies.
3. On the first day, each player must pin the things they want at the left. Today some of them show by themselves.
4. Reference and Details need work in the packs before they can go live. The rest of the page does not.
5. It waits for the new Scene, because it uses the Scene's header, tiles, rings and Give sheet.
6. You answered four questions; the answers are at the end. The places to test are Claude's choice, and you can change them.

## Problem Statement

A player who casts spells must scroll to find them, because the six scores take the most room. On a phone the page is more than four screens long. The page fills itself with things the player did not choose. A player cannot add the coin they found, cannot move skill points, and must go through three taps to edit the sheet. The book's words are cut into pieces in several places. At 0 hit points the page says "Down" and nothing else. When a level is due, only a notice says so. During an adventure a player can switch to another character without the GM.

## Solution

| # | Row | What changes | Frames |
|---|---|---|---|
| PLT1 | Pins | Skills, details and sections of Reference can be pinned too. | none: data and logic only |
| PLT2 | The page | The Scene's header, two columns, the vitals, one Movement figure, the sizes, the GM's view. | 99-P1, P3, G1, U1, W1, Q1, Q2, Q19, H3 |
| PLT3 | The left | The weapon in hand, the pinned rows, one pop-up for a row. | 99-P1, P2, P18 to P21, Q10, Q11 |
| PLT4 | The right | The star line, the pinned half tiles, the three parent tiles, the grey tiles. | 99-P1, P4 to P7, P32, P33, Q3, Q4 |
| PLT5 | Skills and Abilities | One list sheet with the whole text. | 99-P8 to P11, Q5, Q6, P36, Q22 |
| PLT6 | Pack format | A mark for rules on characters, and the whole printed entry of a patron and of a trait-list entry. | none: data and logic only |
| PLT7 | Details and Reference | The open book, one reader for both. | 99-P12 to P17, P37, P38, U2, W2, Q7 to Q9, Q23 to Q25 |
| PLT8 | Down | A tap on the ring opens the rule. The GM has Dies there. | 99-P23, P24, G2, Q13 |
| PLT9 | The level tile | The name, the experience, blue, gold. | 99-P1, P25, P26, P34, Q14, Q15, Q20 |
| PLT10 | Coin and items a player adds | They count at once. The GM gets a note with Undo. | 99-G3, H1 |
| PLT11 | Edit | From ⋯, one open book. Points move at once; a score waits. | 99-P27 to P29, P35, Q16, Q17, Q21 |
| PLT12 | Switching characters | During an adventure, Play asks the GM. | 99-P30, P31, G4, Q18, H2 |
| PLT13 | Old parts go | The replaced parts leave; docs. | none: removal |

## User Stories

**The page**
1. As a player, I want hit points, armour class, attack, my weapon, scores and saves on the first screen, so that I answer the GM without a scroll.
2. As a player, I want the session, the turn, the hour and the day in the header, so that I know where the evening stands.
3. As a player, I want one tap on the map to open the Scene, so that I follow the party.
4. As a player, I want tile labels that look unlike the quiet lines, so that I tell a name from a detail.
5. As a player, I want the Attack tile with melee and missile, so that I can use a weapon I just picked up.
6. As a player, I want one Movement figure that already counts my load and my statuses, so that I do no sums.
7. As a player, I want "14 in the dark" under my armour class, so that I do not forget it.
8. As a player, I want "11 vs venom" under a save, for the same reason.
9. As a player with two characters, I want the name on the page, so that I know whose sheet it is.
10. As a player, I want hit points to change by one tap on − or +, so that it works as today.
11. As a player, I want one tap to put my light out, with Undo, as on the Scene.
12. As a player, I want a tap on Load to open the Pack, because that is where I change it.
13. As a player on a phone, I want the same parts in one column, with what I need in a turn first.
14. As a player with larger text, I want every name whole, so that I can read it.
15. As a player who uses a screen reader, I want each ring, tile and icon to have a spoken name.
16. As a player who uses a keyboard, I want the focus to move in the order I see.

**The left**
17. As a player, I want the weapon in my hand to show always, so that I never look for it.
18. As a player, I want to choose what else shows, so that the page holds what I use.
19. As a player, I want an icon for the kind of each row, so that I find a spell among items.
20. As a player, I want Cast, Use, Drink and Wield on the row, so that one tap does it.
21. As a player, I want to see the uses left on the row, so that I know before I tap.
22. As a player with many uses, I want a count, so that the row stays short.
23. As a player, I want a tap on a row to show the book's words, whole, with the page.
24. As a player, I want the star in that pop-up, so that I can unpin there.
25. As a player with a weapon of two grips, I want the grip switch in its pop-up.
26. As a player, I want the parts of my attack in the weapon's pop-up, so that I can check the sum.
27. As a player, I want Put away, Give and Drop there, so that I do not open the Pack.
28. As a player, I want my lit light in its own tile only, so that it does not show twice.

**The right**
29. As a player, I want my pinned skills and traits under one line, so that I see what I am good at.
30. As a player, I want a pinned skill to show its percent alone, so that I read one number.
31. As a player with nothing pinned, I want no empty line.
32. As a player, I want three tiles that hold everything else, so that I know where to look.
33. As a player, I want a tile to open its own tiles below it, and a second tap to close them.
34. As a player, I want a grey tile to say why it is grey when I tap it.
35. As a player who casts, I want the Magic tab two taps away.

**The lists and the books**
36. As a player, I want all my skills in one list, with the text of one beside it.
37. As a player, I want each chance as a percent, so that I compare them.
38. As a player, I want the book's own roll in the text, so that I roll the right die.
39. As a player, I want to see the level at which an ability comes, so that I look forward to it.
40. As a player, I want one tap on a star to pin from any list.
41. As a player, I want the whole entry of my race, class and patron, word for word, set out as in the book.
42. As a player, I want my own words apart from the book's.
43. As a player, I want every rule on making and advancing a character, by chapter.
44. As a player, I want a supplement's rules in the same chapter, under its name.
45. As a player, I want the book and the page on each section, so that I can open the book.
46. As a player, I want the book icon at Scores and at Saves to open that rule.
47. As a GM, I want no player to see that a rule is kept from them.

**Down and the level**
48. As a player at 0 hit points, I want the setting's own rule in one tap.
49. As a GM, I want to be the only one who has Dies.
50. As a GM, I want Undo after Dies, so that a wrong tap is not a dead character.
51. As a player, I want a hit point gained to take Down away.
52. As a player, I want the level tile to glow blue when I have the experience and something is missing.
53. As a player, I want to read what is missing on the tile.
54. As a player, I want the tile to glow gold when I can take the level, and a tap to start it.
55. As a player, I want to see where my experience came from, and what the party has not shared out yet.

**Coin, items, Edit, switching**
56. As a player, I want the coin I add to count at once, so that I can spend it.
57. As a player, I want the item I make to count at once.
58. As a GM, I want one note for each player who added something, so that I am not flooded.
59. As a GM, I want Undo on that note, and ✕ when it is fine.
60. As a GM, I want Undo to say what it could not take back, because some was spent.
61. As a player, I want Edit in the tab's own menu.
62. As a player, I want to move skill points without waiting.
63. As a GM, I want a note when a player moves points, with Undo.
64. As a player, I want to see that a changed score waits, and what it will be.
65. As a player, I want what I type for a save, a title or a skill to show on my sheet.
66. As a player, I want to ask to play another of my characters during an adventure.
67. As a player, I want to take that request back.
68. As a GM, I want Yes and No on that request.
69. As a player between adventures, I want the switch at once, as today.

## Implementation Decisions

### Rules for the whole tab
- **Page 99 wins** over this text where the two differ on what a person sees. Its notes "For builders" are part of this spec.
- **What it takes from the new Scene, and does not build again** (all on the `scene-build` branch, not on `main`): the header with the time diagram (`TimeDiagram`), the raised tile (`RaisedTile`), the plain ✕ and the sheets' form, the players' map tile, the GM's notice tiles, the light tile's behaviour (SB17), the one Give sheet (SB9), the single speed. The 84 px status rings with the GM's + and the true time (SB25, #1797) are on branch `scene-1797-gm-status`. A ticket that finds one of them missing stops and says so.
- **The row of three tiles has no colour wash.** Only the icons have colour, as 99-P1 draws them: gold, red and blue. Claude's reading of Francis's word on the Pack tab's tiles (2026-12-22 21:17 UTC): "icon only colored, not whole tile colored". If the Pack sitting changes the icons' colours, it changes them here too.
- **The Purse's own screen belongs to the Pack sitting**, and is not open here. Until the Purse's screen is built, the Purse tile opens the built purse sheet.
- **One reader for a figure.** A chance, a speed, a save or an attack shown here comes from the code that works it out today. A tile, a list and a pop-up never work it out twice.
- **Hidden data** (hard rule 5): a list never says that something is left out. No count, no gap, no empty chapter.
- **Every pop-up opened from a pop-up** keeps its own form (`SheetScope`, `CLAUDE.md`).
- **Offline, loading and failed states** keep the patterns of today's tab, with its words. None is drawn on page 99.
- **New tokens:** the light and dark edge of the star line, and the gold, red and blue of the three tiles' icons. They are named for these uses, so that a later change of the light or status colours does not move them.

### What the tab shows today, and where it goes

| Today | On the new tab |
|---|---|
| The name in the bar | The level tile (ptb-27) |
| Kindred | Details |
| Notices box and the one-tap strip | Behind the header's banner, as on the Scene |
| Find card | Stays above the page, as built |
| Bonus hit points, "Set max", a figure set by hand, "17 waiting" | Stay in their tiles, as built; the tile grows |
| A save bonus that every save has at times | Its line stays under the Saves heading, as built |
| Two speeds | One figure; a tap opens how it is worked out, with both |
| Languages, "N more to choose" | Details, Languages |
| Company | Details, Party |
| Backstory, the GM's own fields | Details, below the thin line, each when it has a value |
| Notes | The Notes tile |
| The class's form switch | Under the level tile, as built |
| Initiative | No place yet; the sitting on fights decides (page 99, finding 11) |
| Refill and "Use a charge" of a lit light | The light's own pop-up from the Pack. If the Pack lacks one of them, the ticket stops and says so |
| Other rows of ⋯ | ≡. The ticket lists them, and none may be lost |

### PLT1: pins
- **Migration PM1.** The stored list (`character_play.pins`) takes three more kinds: `skill`, keyed by the skill's code; `detail`, keyed by the category; `reference`, keyed by the section's pack and id. Existing pins stay as they are. The limit stays 24, and its refusal keeps its words. The ticket checks that the key's limit (80 characters) holds a pack id and a section id, and widens it if not.
- `character.pin` and `character.movePin` (`src/modules/characters/pins.ts`) take every kind. An item's pin stays on the item (`inventory.pin`) and does not count in the 24.
- A pin whose thing is gone is ignored, and comes back when the thing comes back, as built.
- **Where a pin shows** is worked out in one place: an item, a spell, an ability with `uses`, and an act with its own button go left; the rest goes right. If a pack update gives an ability `uses`, its pin moves to the left by itself.
- **Order.** Left: the weapon in hand, then spells, abilities, items; within each, the player's own order. Right: the player's own order. "Move up" and "Move down" stay where they are built, and "hold to move" too.

### PLT2: the page
- **Two columns** at 1180 and 1024, and on the PC, wider. **One column** on the phone and the upright tablet, in the order of page 99's notes (ps-2a). The reading order and the focus order follow what shows.
- **Vitals:** hit points with − and +, one point a tap (ptb-15). No pop-up with Harm and Healing. A tap on the figure opens the built sheet to type the total. Armour class; Attack; the light; Movement.
- **At most four rings,** then "+N" (ps-5). Down always shows, first.
- **Scores and Saves** each have the book icon at the right of the heading, with 8 px more above and below. It opens the setting's rule, whole. Where the pack has no such rule, there is no icon.
- **A figure that holds only at times** stands under its figure. The tile and its row grow.
- **The GM's view** (99-G1, H3) is the player's page with the band, "‹ Scene" or "‹ Players", the + for a status, and Dies (PLT8). It shows the player's own figures (pg32-3), and what the GM does there is logged as the GM's, as built.
- **With larger text** (125 %) the saves take two lines, three and two (page 99, finding 6).

### PLT3: the left
- **A weapon in hand always shows,** a block for each. A torch held as a weapon is a weapon in hand. A shield is not a weapon: it counts in Armour class.
- **Nothing else shows by itself.** The rule that At hand fills itself goes, and "Hide from At hand" with it. The stored mark (`at_hand_hidden`) stays, unread. A thing both hidden and pinned shows.
- **A row:** the icon of its kind, the name, one quiet line, its marks, its button. Up to five uses are marks; more are a count, "×6 ×2" (`Embers`).
- **A spell not ready today** keeps its row and its button. The button says why, as built.
- **The pop-up** has one shape (ptb-24): icon, name, star, ✕; what is left now; the book's words, whole, with the source line; the buttons. A weapon first shows its grip switch, when it has two grips, then its two rolls with their parts.

  | Row | Buttons |
  |---|---|
  | Weapon in hand | Put away, Give, Drop |
  | Item | Give, Drop. Its own button (Drink, Use a charge) stands at the right of the line under the name, beside what is left, plain as there, as in 100-P26 and 100-Q26 (ptb-28; it replaces the place drawn in 99-P21 and 99-Q11) |
  | Spell, ability | Its own button alone |

- Its own button does the act and closes the pop-up. No weight, value or slot (tfh-1). "Put in" stays in the Pack.
- The Attack button of the weapon goes. The whole block taps.

### PLT4: the right
- **The star line** shows only when something is pinned at the right. Its spoken name is "Pinned".
- **A pinned skill** shows its name and its percent; **an ability** its name; **a detail** its name and its value; **a section of Reference** its name. A tap opens the list sheet at that entry.
- **The parent tiles:** one open at a time, its tiles below it; a second tap closes it; the page scrolls so that they show. The inner tiles are stone.

  | Parent | Opens |
  |---|---|
  | Character | Skills, Abilities, Details |
  | Domain | Purse, Retinue, Strongholds |
  | Rules | Notes, Reference, Magic (the Magic tab) |

- **Grey tiles:** Retinue and Strongholds until each has a page; Magic for a character without magic. The tile is `aria-disabled`, never `disabled`. A tap opens the pop-up of 99-P32 or P33. This is the first approved look for a blocked button (hard rule 10): `06` and `CLAUDE.md` say so in the same ticket, for this tile only.

### PLT5: Skills and Abilities
- One sheet, no title. The names with their stars at the left, the chosen one's whole text at the right. On a phone the list, then the text, with "‹ Skills" to go back.
- **A chance reads as a percent** here, on the pinned tile and in Edit, also where the book rolls another die: the chance rounded to the nearest whole percent. A skill whose chance is not fixed (it depends on a target the GM sets) keeps the pack's own form.
- **Readers of a skill's chance that change:** the pinned tile, this sheet, Edit's Skills. **Those that keep the pack's form** (CS-5a): the full sheet, creation, the level-up preview, the log, the Scene's rule reader, the GM's screens. The ticket searches again, and lists each one it finds.
- **An ability not gained yet** is muted, with "At level N" at the right side.
- **An ability with uses** has its marks on its page (`UseDots`; 99-P36, 99-Q22; ptb-29). A tap on a ring gives one use back; a tap on a green mark spends one. Past five uses, the two counts are tapped the same way. The book stays open and the marks follow at once. The left's pop-up is unchanged (PLT3).
- **A carried item's power with uses** stands in the Abilities book, last of what is gained, as "<item>: <power>", with its star, words and uses (#2220, the coordinator's decision; Francis judges it in his end test). A power the player does not know of is not in the book.
- The text is in the book's format where the pack writes blocks. #750 (an ability in book format) lands first or in this ticket.

### PLT6: the pack format
- **The mark.** `rulesFor` gets a third value, `"character"`. It stands where the other two stand (a group, a part, a panel, an entry of a panel), and is read in the one home of the marks (`src/modules/library/rulesFor.ts`).
- **The chapter and the order.** A marked piece names its chapter and its place in it. The setting's groups are the chapters. A supplement names the setting's chapter, so its sections stand there, below the line. A chapter that the setting does not have stands last, under its own name.
- **The whole printed entry.** A class and a race have `spread` today (07). A patron and a trait-list entry (background, trade) get the same field, in the same shape. The fields the app calculates with stay beside it. A patron's `spread` never holds what only the GM may read: the checker refuses one with the `cult`'s words, and says that `cult` and `statBlockId` stay apart.
- **The checker** also says: a marked piece with no chapter, two pieces at one place, a `spread` whose words differ from the fields beside it.
- `#554` (a class's restrictions as a list of the book's lines) and `#846` (a table under its bullet) belong to this format. #846 needs its own frame for creation; here the table shows in the book's place.
- 07 and the pack-creation skill get the fields in this ticket. No migration, unless the import refuses an unknown value; then the ticket stops and says so.

### PLT7: Details and Reference
- **One reader.** Both show the same entry from one source, set out as in the book: headings, labels, lists, tables, the source line.
- **Details:** the categories alone at the left, only those this character has, in the pack's words: race, class, patron, outlook, languages, trade, background. Below a thin line the player's own words. A thing for which the pack has no `spread` shows the text the pack has. The app never writes text of its own.
- **Weapon skills** in Details (99-P37, P38, Q23 to Q25; ptb-30): a row after Languages, in the pack's word for the step, with its star. The labels are the app's (the one exception to the line above); the figures are the pack's, through the attack's own functions; the rule is the pack's text.
  - A line for each weapon picked: "Specialised" and its bonus, "No penalty", or "Not your class’s weapon" and the penalty. Both: "Specialised, +2 to hit, +1 damage; not your class’s weapon, −3 to hit". Then "Any other weapon" and the penalty, or "Any weapon" when none is picked. A pack with no penalty has no "No penalty" and no such last line.
  - Choices left open the page, where 99-P38 has them: "3 to choose" with none picked, "1 more to choose" after that.
  - Below a thin line, the pack's rule and its source. No page name over the text.
  - No row when the setting or the class has no such rule, or it is off.
- **Reference:** the chapters, one open at a time; its sections; a supplement's below a thin line, under its name; one section at the right. Subsections are headings inside the text. A star pins a section.
- **What a player gets.** Every marked section of the setting and of the supplements in the campaign, optional rules too. A section of a rule that is switched off has the built mark that says so. A piece the pack keeps for the GM is never sent. ptb-26 opens a supplement's rules on characters by changing the pack, not the app's rule.
- The level table marks the character's own level in Details and for their own class in Reference (99-P13, P15).
- A wide table has its own sideways scroll. The page never scrolls sideways.
- **With a pack that has no marks yet,** the Reference tile is grey, and a tap says that this setting has no rules marked for it. Its look is that of 99-P32.

### PLT8: Down
- The ring is built (`PlayerHead`, pss-7) with no tap. It gets one: the setting's own rule (`death`, 07), whole, with its source. With no rule in the pack, the pop-up says only that hit points are at or under the mark.
- **Dies** shows to the GM only. **Migration PM5:** a new command, `character.die`, because none exists today. It sets the status `dead`, is the GM's alone, writes a log line everyone reads ("Brannoch has died."), and has Undo. The character stays readable. When a character dies, its whole inventory moves to the Party Stash (pkb-27, Francis, 2026-12-22, after this spec was written; `docs/design/rulings/pack-tab-2026-12-22.md`). That the coin moves too is Claude's reading. The Pack tab's spec holds the move. Dies and the move are one act with one Undo: the ticket that is built second joins them.
- Nothing dies by itself. A hit point gained, or Undo, takes Down away.
- The dying rules, "Not yet" and Helped stay with fights.

### PLT9: the level tile

| State | The tile | A tap opens |
|---|---|---|
| Not enough experience | Name, class and level, the figures, the bar | Experience: where it came from, then the party's (99-P34) |
| Enough, something still needed | Blue: "Level 4 waits", "Still needed: training" | The list of needs (lu-13 to lu-15) |
| All met, or no needs in this setting | Gold: "Level up" | The level-up preview (lu-20) |
| Highest level, or no experience kept | Name, class and level; no bar | Experience, when there is any |

- One reader decides the state: the built one of the level notice (`levelGateOf`). A training under way is blue, and the second line gives its week.
- **The notice of lu-13** stays behind the banner, because it also serves the other tabs. The Player tab draws no second line for it.
- **The party's experience while the tile is blue:** the needs list has a row for the experience; a tap on it opens the Experience pop-up. While it is gold, the tab does not show it. It is back after the level is taken.

### PLT10: coin and items a player adds
- **Migration PM2.** `purse.add` also takes a player's coin into the purse of their own approved character. A player's one-off counts at once: the database no longer sets it to wait. What waits on the day of the change keeps its Approve and Send back.
- **The setting "One-off items need approval"** goes from the campaign's settings (Francis, question 3). The stored value stays, unread.
- **Readers of a waiting one-off** to check: the Made by you tile, the load, the item's own sheet, the GM's Waiting for you, creation's one-offs. A one-off on a character that is not approved yet still comes in with the character (bq3-6).
- **The note** (99-G3, H1): one tile a player, "Brannoch added 30 silver and a rope." It names what Add coin, Add item and Make an item added. It does not name what was bought in town, given, taken from the stash or sent by the GM. New adds join the open note. ✕ puts it away.
- **Undo on the note** takes back what is left, in one step, and says so: "20 of 30 silver came back. Brannoch spent 10." The player gets a toast. The note is worked out from the log, never kept as a second truth; only that it was put away is stored.
- The buttons to add coin are the Pack sitting's to draw. This ticket builds the rule, the command and the note.

### PLT11: Edit
- **⋯ on the tab** has Edit and Your characters (99-P27). Edit is the open book: the parts at the left, one part at the right, Done.
- **The parts:** Skills, Scores, Hit points, Figures, Name, Looks, Outlook, Languages, Background, Backstory. Page 99 draws Skills and Scores, and the rows of Figures (99-P35). The others keep the fields of today's form (`SheetEdit`) in the drawn frame. "Figures" holds the values a player may type over the setting's.
- **Skills** moves points where the class has a points rule: − and +, the old figure struck through, "N points left". Done saves all of it in one change. With no points rule, there is no Skills part.
- **Migration PM3.** After approval a player may move the points of their own character. The database checks the sum and each limit. Today the owner may only add (`actors.expertise`). The GM gets a note like PLT10's, with Undo.
- **A score, and the most hit points,** still wait for the GM (`sheet.requestChange`, as built). The row says "Waits for the GM".
- **#1057:** the sheet shows a save, a title or a skill that was typed, as it does for armour class (Francis, question 4; 99-P35, Q21). A save's tile has the typed figure, with the small line "setting 11" under it. Its pop-up has "Typed in Edit", then the class and level with the setting's own figure, then the source. A title and a skill follow the same rule: the typed value, and the setting's own in what a tap opens. This holds for the GM's Edit too, which keeps its own screen.

### PLT12: switching characters
- **Your characters** from ⋯ is a pop-up: the player's approved characters, "Playing now", Play. The built page, with make another, portraits, Edit and the archived ones, stays under ≡.
- **Migration PM4.** While the present character's party is on an expedition, the database refuses a player's direct switch and takes a request in its place. The rule covers both callers: this pop-up, and "Play as" on the toast (`joinedToast`).

  | Case | What happens |
  |---|---|
  | No expedition | The switch is at once, as today |
  | On an expedition | A request; the present character stays |
  | The present character is dead, or there is none | A request too |
  | No present character, and the GM approved this one during the adventure | At once: that approval was the yes |
  | A second request | It takes the place of the first |
  | The expedition ends while it waits | The switch happens then |
  | The character asked for is archived or dies while it waits | The request ends, and the player is told |

- The row says "Waits for the GM", with Take back. The GM's note has Yes and No (99-G4). Both answers are logged, with Undo while nothing has changed since. The player gets a toast.
- The GM still cannot choose a player's character (tfg-5).

### PLT13: old parts go
- Gone: the At hand list that fills itself, its hide and show rows, the Attack button, the right column's lists of traits and skills, Details on the page, the two speed boxes, the level block's extra rows, the tab's notices box.
- `inventory.atHand` stays registered, so that old log lines and their Undo still read. Nothing calls it.
- A part goes only when no other screen uses it. The full sheet's page and the GM's screens keep theirs.
- Docs: the list "Docs to update when it is built" in the rulings file.

### The migrations

| # | Holds | Row |
|---|---|---|
| PM1 | Three more kinds of pins | PLT1 |
| PM2 | A player's coin; a one-off that counts at once; the put-away of a note | PLT10 |
| PM3 | Points a player moves | PLT11 |
| PM4 | The switch request | PLT12 |
| PM5 | Dies | PLT8 |

Each only adds or widens. None drops, renames or deletes data. A new table has row-level security, is in the sandbox-copy lists, and is on the account-deletion path. A new logged command is in `logged_commands`, with its Undo and its permission cases.

## Testing Decisions

A good test does what a person does and reads what a person reads. It does not test how a part is made. Its purpose is written first, in one plain sentence.

**Seams** (Claude's reading, question 5; the two the new Scene uses):
1. **Commands and reads, through the shared scenarios** (`src/testing/scenarios/`), on the stand-in and on the real database. Everything stored, allowed or hidden is tested here.
2. **The whole Player tab,** drawn from one invented test pack, with the stand-in behind it. No test for a single tile. Prior art: `src/app/playerTabStore.test.tsx`, `src/app/gmViewAsPlayer.test.tsx`.

The pack checker has its own tests, as each format change does. Layout checks open the app's screen, not the gallery.

- **Leaks first.** A player reads Reference, Details, the log and the store, and finds no word, title, count or gap of a GM-only piece, no `cult` and no `statBlockId`. Another player finds no request to switch and no note.
- **Permissions:** for each new or widened command, the owner, another player, the GM and an outsider; a draft, a dead and an archived character.
- **Pins:** each kind; the 24th and the 25th; a pin whose thing goes and comes back; an ability that gains `uses`; old pins after PM1; a thing both hidden and pinned.
- **The left:** no weapon, one, two; two grips; a torch in hand, lit and not lit; a spell with none left; 0, 5, 6 and 28 uses.
- **Skills:** a chance on a d6, a d12 and a d100; "or higher" and "or lower"; one that is not fixed. The full sheet keeps the pack's form.
- **The level tile:** one point under, exactly enough, over; no needs, one, several; training under way; the highest level; no experience kept.
- **Coin and items:** added and undone; spent before Undo; two adds in one note; ✕, then a new add; a one-off that waited before PM2; an item bought or given makes no note.
- **Points:** a sum that is too high, a limit passed, a class with no points rule, two devices at once.
- **Switching:** each row of the table in PLT12; both callers; an expedition that ends at the same moment as Yes.
- **Down:** at the mark, under it, back over it; Dies and its Undo; no Dies for a player, also not by a direct call.
- **Layout:** 1440, 1180, 1024, 820 and 375 px, light and dark, with pictures; long names, 0 and 999; ten rows pinned, and none; larger text; targets of 44 px; no sideways scroll; axe clean. WebKit runs on GitHub.

## Out of Scope

- The Purse's own screen and the buttons to add coin (the Pack sitting).
- Pages for Retinue and Strongholds.
- Correcting a party experience line (#1134, another session).
- Fights: the dying rules, Helped, initiative.
- The Magic tab. The tile only opens it.
- The full sheet's page, creation, and the GM's own Edit screen, apart from #1057.
- A pop-up with Harm and Healing (taken back, ptb-15).
- Automatic pins on the first day.

## Further Notes

### Order and go-live
1. The new Scene is on `main` first. Its database tickets also go first on the PC.
2. PLT1 and PLT2 come first. PLT3, PLT4, PLT8 and PLT9 follow. PLT5 follows PLT4. PLT6 comes before PLT7. PLT10, PLT11 and PLT12 each start with their migration. PLT13 is last. Tickets that change `PlayerScreen` do not run at the same time.
3. **Pack work** (private packs, by the Pack Creator, after PLT6): the marks, chapters and order; each section whole in one panel; `spread` for each class, race and patron; `uses` on the abilities that say "once a day" in words only; the supplement's GM-only rules on characters opened to players; the one missing rule. The list: the private notes repository, `scratch/setting-pack-rules-check/report.md`, part E.
4. The tab goes live without the pack work only with Reference grey, and with Details showing the text the packs have. Francis decides that at sitting C.
5. The release note says: pin what you want at the left.

### Questions for sitting B
All are settled. The spec above is written to the answers.
1. **Where does a pinned section of Reference show?** Answered (Francis, 2026-12-22 21:03 UTC): at the right, a half tile with its name, as a pinned ability.
2. **Does an act with its own button and no count of uses, such as turning the undead, stand at the left when pinned?** Answered (Francis, 2026-12-22 21:06 UTC): yes, at the left, with its button.
3. **Does the setting "One-off items need approval" go?** Answered (Francis, 2026-12-22 21:07 UTC): yes, it goes.
4. **Does the sheet show a save, a title or a skill that a player types over (#1057)?** Answered (Francis, 2026-12-22 21:15 UTC, after a drawing, 99-P35): yes, the sheet shows what is typed.
5. **Are the two test seams right?** Not ruled by Francis. The coordinator took the proposal (2026-12-22 21:15 UTC): yes, the same two as for the new Scene. Francis can change it at the tickets.

### Readings (Claude's; built this way, and Francis can change each at sitting C)
- "Claude's readings" in the rulings file all stand.
- The order of the kinds at the left (PLT1), as 99-P2 draws it.
- A shield does not show at the left.
- The level notice stays behind the banner, with no second line on this tab (page 99, finding 7).
- The party's experience opens from the needs list while the tile is blue, and does not show while it is gold.
- The saves take two lines with larger text.
- Backstory and the GM's own fields stand in Details, below the line.
- The full list of characters stays under ≡.
- Points moved give the GM the same kind of note as coin, with Undo.
- Dies sets the status and moves the inventory to the Party Stash (pkb-27); before the Pack tab's part is built, it only sets the status.
- A section of a rule that is switched off still shows in Reference, with a mark.
- Hidden rows: nothing is changed in the database, and a pinned one shows again.
