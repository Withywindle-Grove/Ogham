---
status: pending
milestone: the Player tab loop (its spec comes from /to-spec)
absorbed-into: nothing yet
supersedes: once built, the At hand list that fills itself and "Hide from At hand" (05, At hand; tfh-1 to tfh-6 in part); the right column's list of pinned blocks and rows (pg28-1 to pg28-8, in part); the Attack button of the weapon in hand (dec-13 C14); the Down ring with no tap (pss-7); the Player tab's Details, Skills, Abilities and traits lists on the page; Movement as two boxes (lsc-5); no Edit on the Player tab (tfr-4); the character's name in the bar (mpd, tablet and PC)
---

# The Player tab (2026-12-22)

Francis ruled this from 17:27 to 19:54 UTC, on pictures and cards, and added to it until 20:47 UTC. His last word, "All pictures on one page - approved" (19:54), was on a private page with the coin note, Edit, switching characters, the level tile and Purse. The frames, each with whose yes it has: page 99, `../mockups/december/99-player-tab-sitting-a.html`. Every step, with each picture he saw: the private notes repository, `scratch/player-tab-design/`.

This file gives the end state. An id keeps its number from the sitting; where a later ruling changed an earlier one, only the later form stands here. The notes of the sitting write the ids pt-1 to pt-26; here they are ptb-1 to ptb-26 (ptb-27 came after the critique), because pt- is taken (the patrons).

## The page

| Part | Ruled |
|---|---|
| Header | The Scene's: menu and notices, session and turn, the day's arc, the date, ⋯ and "!" |
| Top row | The portrait and the status rings (84 px, no names, gms-1). At the right the Scene's map tile: a tap opens the Scene (ptb-1) |
| Tile labels | Small capitals, apart from the quiet line under a figure (ptb-1: "i'd like to distinguish the two") |
| Vitals | Hit points; Armour class; Attack: the bonus, then melee and missile, "in case players pick up a random weapon" (ptb-1); the light; Movement, one figure (as drawn; the Scene has one too) |
| Left | The weapon in hand always; then what is pinned (ptb-22 to ptb-24) |
| Right | Scores and Saves, each with the book icon that opens its rule whole; the star line, the pinned traits, the three parent tiles |
| Foot, left | The level tile; Load with its bar; a tap opens the Pack (ptb-1; ptb-25: "this should take the player to the pack tab") |

## Other sizes and the GM

The GM's view, the upright tablet, the PC, the phone, a page with nothing pinned and a tap on a grey tile: "approved" (Francis, 20:39 UTC, on pictures). Page 99 says how each is laid out.

## Five changes after the critique

**ptb-27** Francis chose "Apply all five" on a card (20:47 UTC), on a picture of the tablet. They are in the frames of page 99 on every size.

1. The level tile shows the character's name, above the class and the level.
2. The pop-up behind the level tile also shows the party's experience: what is not shared out yet, and the last share-out (99-P34).
3. A figure that holds only at times shows under its figure, as today: "14 in the dark" on Armour class, "11 vs venom" on a save. The tile grows.
4. A weapon with two grips has its grip switch in the weapon's pop-up (99-P18).
5. The book icons at Scores and Saves have 8 px more space above and below.

## Left and right

- **ptb-22, ptb-24** "At hand should always show, and everything else shows when pinned, agreed." **Left** is what a character spends, does, wears or has for a time. **Right** is what is intrinsic.

| Thing | Where | When it shows |
|---|---|---|
| A weapon in hand | Left, first | Always |
| Another weapon, an item, a spell | Left | When pinned |
| An ability with `uses` in the pack (ptb-23) | Left | When pinned |
| A skill, an ability with no `uses`, a detail | Right, a half tile | When pinned |
| A lit light | Its own tile only; "exception being a torch wielded as a weapon, which can be pinned" | While lit |
| A section of Reference | Not settled: see "For the spec" | When pinned |

- **ptb-22** "i really like the icons used": every row at the left starts with an icon for its kind. The tiles at the right have none.
- **ptb-2** "anything can be pinned". A star in a list pins with one tap.
- **ptb-5 to ptb-7** The star line has a star at each end and a knot in the middle. It is thin, and cut in stone.
- **ptb-4** A pinned skill shows its percent alone, with no die.
- **ptb-24** A tap on a row at the left opens one pop-up: the icon, the name, the star, ✕; what is left now (a weapon: its grip switch when it has two grips (ptb-27), then its two rolls with their parts); the book's words, whole, with the page; the buttons.

| Row | Buttons |
|---|---|
| Weapon in hand | Put away, Give, Drop |
| Item | Its own button, Give, Drop |
| Spell, ability | Its own button alone |

## The three parent tiles

- **ptb-18, ptb-19, ptb-21, ptb-26** One parent opens at a time, below itself. A second tap closes it.

| Parent | Icon and colour | Opens |
|---|---|---|
| Character | Crown (`queen-crown`), gold | Skills, Abilities, Details |
| Domain | Tower with a flag (`tower-flag`), red | Purse; Retinue (`rally-the-troops`); Strongholds (`medieval-gate`) |
| Rules | d20, blue | Notes, Reference, Magic (the Magic tab) |

- The tiles inside stay stone. The GM's own d20 on the Scene stays stone.
- **Grey tiles:** Retinue and Strongholds until each has a page; Magic for a character without magic. A grey tile stays tappable, and a tap says why (99-P32, P33). For this tile it is the look that hard rule 10 waits for: `aria-disabled`, never `disabled`.
- **ptb-25** "we may remove the pack icon from "Domain" but leave it for now": ptb-26 then made it Purse. Ask again when Retinue and Strongholds are built.

## The lists and the books

- **ptb-2, ptb-3** Skills and Abilities: one sheet, no title. The names at the left with their stars; the whole text of the chosen one at the right, in the book's format. "At level N" stands at the right side.
- **ptb-3, ptb-4** A chance reads as a percent, "42% or lower", also where the book rolls another die. The book's own roll stays in the text.
- **ptb-3, ptb-4, ptb-14** Details is an open book: the categories alone at the left, the text at the right. It "should contain verbatim and formatted book sources entries for a given characters race, class, patron, etc": the whole entry of each thing this character has (race, class, patron, outlook, languages, trade, background).
- **ptb-13** Reference holds every section of the setting's source on making and advancing a character, word for word, by chapter. A supplement's matching sections stand in the same chapter, below a thin line, under the supplement's name. The source line names the book and the page. A star pins a section. Reference and Details show the same entry from one source: one reader, never two texts.
- **ptb-26** Players may read a supplement's rules on characters that only the GM can read today ("yes").

## Hit points and Down

- **ptb-15** Hit points stay as built: − and + change one point. At 20:32 UTC Francis took back the pop-up with Harm 1 to 20 and Healing 1 to 20 that he chose on a card at 18:29: "harm and healing is wrong. we are sticking with the +/-". It is on no frame.
- **ptb-16** At 0 the Down ring stands first. A tap opens the setting's own rule, whole. Only the GM has Dies there. Nothing dies by itself. A hit point gained, or Undo, takes Down away. The ring was built without a tap (#165, closed).

## The level tile

- **ptb-26** "it glows blue as soon as the xp is sufficient to hit next level, and glows gold/orange when all requirements are met."

| State | The tile | A tap opens |
|---|---|---|
| Not enough experience | The figures and the bar | Where the experience came from (Claude's: as today), then the party's experience (ptb-27) |
| Enough, something is still needed | Blue: "Level 4 waits", "Still needed: training" | The list of needs (lu-13 to lu-15) |
| All requirements met, or a setting with none | Gold: "Level up" | The level-up preview (lu-20) |

## Coin, Edit, switching

- Coin and items that a player adds count at once, with a note to the GM (Francis, 2026-12-21). **ptb-26** approved the note, with Undo and ✕.
- **ptb-26** Edit opens from ⋯ on the tab. Points a player moves count at once, with a note to the GM. A changed score waits for the GM.
- **ptb-26** Switching characters during an adventure (#1737): Play asks; the row says "Waits for the GM" with Take back; the present character stays. The GM's note has Yes and No.

## Claude's readings

Not rulings: Francis can change each at sitting C.

- A torch wielded as a weapon counts as a weapon in hand; a pinned torch that is not in hand is a row with Wield.
- "Hide from At hand" goes: only a weapon in hand shows by itself, and it always shows.
- With nothing pinned at the right, the star line does not show (99-P3). Its spoken name is "Pinned".
- Coin spent before the GM's Undo: Undo takes back what is left and says so. One note for each player.
- A tap on the hit point figure stays as built too: it opens the small sheet to type the total (06, HP box).
- The pop-ups at the left show no weight, value or slot (tfh-1), and "Put in" stays in the Pack.
- Past five uses the marks are counted, "×6 ×2".
- In Details the player's own words (name, looks, party) stand below a thin line, and a row shows only when the character has the thing.
- A patron's `cult` and `statBlockId` stay with the GM (07, Patrons).
- A dead present character, or none, also needs the GM's yes for a switch. A character the GM approves during the adventure, for a player who has none, needs no second yes. A request still open when the expedition ends takes effect then.

## For the spec

1. **Database (Home One):** pins of the kinds skill, detail and Reference section (today `spell` and `trait` only); coin that a player adds; an item that counts at once; points moved by a player; the request of #1737.
2. **Packs (07):** a mark for the rules on characters, with chapter and order (today `rulesFor` has `gear` and `adventuring`); each section whole in one panel; the whole printed entry on a class, a race and a patron; `uses` on abilities that say "once per day" in words only; the supplement's panels opened to players.
3. **Tokens (06):** the light and dark edge of the star line; the gold, red and blue of the parent tiles, so that a later change of the light or status colours does not move them.
4. **Tickets:** #1057 is needed by Edit. #554, #750 and #846 belong to the book format here. The Down ring's tap needs a new ticket.
5. **To settle:** where a pinned section of Reference shows (no picture; Claude's proposal: at the right, a half tile with its name); whether an act with its own button and no `uses` stands at the left (Claude proposed it, Francis gave no word); what happens to rows hidden today with "Hide from At hand"; the notice of lu-13 beside the blue tile; where the party's experience shows while the tile is blue or gold, because the tap then opens the needs or the preview; findings 6 and 7 on page 99.
6. **Not here:** the Purse's own screen (the Pack sitting); #1134 (another session); fights.

## Docs to update when it is built

`03`: the Death panel rows (Dies from the ring), a player who adds coin, moved points, the switch. `05`: At hand; Pinned abilities and traits; The Player screen; Down; Party XP. `06`: Player (Layouts); Status ring; Weapon in hand; At hand pop-up; Pinned mark, block and row; Player tab pop-ups. `06`, Design principles, and `CLAUDE.md` hard rule 10: "no look is approved yet". `04` and `07`: the shapes in "For the spec". `10`: nothing is open there from this sitting.
