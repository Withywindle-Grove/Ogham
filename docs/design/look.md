# The look: read this first, before you draw, build or check a screen

In force since 29 Dec 2026 (Francis). At most 70 lines and 9,000 characters: a new rule replaces a line, it does not add a second one (`npm run docs:check` counts them). Read it from `origin/main`: it changes. ◻ = ruled, not built yet. **Draw it all the same. Build it only when your ticket names it;** the shared part then changes it everywhere at once. The ids (std-…, tsr-…, twn-…) lead to the ruling files in `rulings/`.

**What wins.** This page wins over `docs/06`, a drawing and a ticket, for how a part looks; the code is no source for the look. What a screen holds and does stays as its approved drawing has it, unless a line here names it. One exception: **Francis's own words about that very screen win over this page,** and the page then names the exception. If it does not name it yet, quote the words with their date and tell the driver; do not choose in silence. Words that a later "everywhere" of Francis replaced do not count. A screen that is not redrawn yet keeps its old look; nobody copies from it, and nobody changes it without its own approved drawing.

**Look commits,** the merges that changed the look. A branch that lacks one shows an old look (`npm run look:behind`): take `main` in before you make a picture.
- `9d5613ace` shared parts (PR 2319)

## Before you start
1. **Base.** Draw on `main`, or on a branch that has every look commit above. Then put the ◻ lines into the drawing by hand.
2. **Name what goes.** List what the page of today shows and does. Say what goes or moves ([docs/06](../06-screens-and-design.md), The standard look, Before a redraw).
3. **The book's words come whole,** with their bold, italics, lists, tables and boxes. The app adds no rule, estimate or number of its own beside them. When the book is silent, the GM decides. One exception: a page where a player makes a choice does not show the book's optional rules, unless the GM has switched one on (std-39; ◻ outside character creation).
4. **Fewer things.** No control where the GM just decides. No title that repeats what was tapped, unless its ⓘ has no other words to stand after: Notes (std-34). One exception: the GM's list of ways keeps the title "Move on" (tsr-55). No words that explain the screen. Character creation is the exception (Francis, 29 Dec 02:50 UTC): there "Type what you rolled." stays.

## The parts
| Part | The look |
|---|---|
| Typeface | Bitter. Alegreya Sans SC for the small name on a tile. Never EB Garamond or Atkinson |
| Page | Raised white tiles. No box in a tile, but for a box that the book prints (std-22) |
| Section heading | Bitter bold, 20 px, **red**, no line under it (std-23). A place's own name on its card stays black |
| Card or notice on the Scene | Title red, 24 px, on every one: a vote, a timer, a trap, travel, the night (std-33). A place's own name is not such a title. On a night's notice the moon is amber (std-33) |
| Pop-up | Title red, 24 px, or none (4 above). ✕ at the top right; only the first row makes room for it. Back at the left of the first row |
| Button | Round ends. Icon left of the words. Side by side: one height, equal widths, 8 px apart |
| Foot of a pop-up | The buttons fill the row, 56 px high. The main one is at the right |
| Main color | One main-color button on a screen. Alone on a Scene card, it stands at the right (std-36; ◻ on some cards). A card or pop-up with one clear end button has it; Move on is then quiet (std-26). Two such cards at once: not ruled, ask. A choice between two answers, a list of requests and Urgent stay plain |
| Tiles of character creation | A book's rule or note is a pale blue tile, its name in ink, no icon, no button. A thing to pick (an alignment, a spell) is a white tile with its name and Pick. A tap on either opens the book's whole text; neither has an ⓘ, on these steps only (std-40). The ⓘ stays where it is itself the button |
| Row of choices | One joined pill. Never black. On/off = the toggle. Where one part is chosen: a light rose track, no lines, the chosen part a raised pill, bold; others muted (std-51) |
| A number that a person sets | − and + in one pill; the word beside it is bold (std-20; hit points keep small capitals). A box for a dice result has none, because it also takes "3/7" (std-19); Roll for weather is the exception. Nor has a long number, four digits or more: a plain box to type in ◻ (std-38) |
| A roll to type | The die's icon and the dice in words ("2d6"). On Roll for weather the number starts at the average, with − and +. The word "Average" stands nowhere, except "The average, not rolled" on the review of character creation (std-25) |
| Dice in a card's words | The die's icon stands before the dice, for example before "1d4" (std-35). The words stay as they are |
| Price | A button that takes coins shows two coins and the price, not "Buy" or "Pay". The price stands nowhere else beside it. Ask keeps its word (std-18) |
| ⓘ | Immediately after the words it explains. Never alone, never at the end of the row (std-21, std-34) |
| Open book | Opens a rule. At the top right, beside the ✕; in a list whose rows each have a rule of their own, at the end of the row (#2514, as approved). No box, no word. One exception: in the pop-up of the date and weather, the book of the special seasons stands beside their row (#2432, as approved). In ink, like the ✕, not blue (#2462) |
| Line between rows | Thin, solid, `--rule` (lighter in dark, std-30). No line under the last row. The dotted line under words that open something stays (pw-5, ff-9) |
| Error, empty | Error: the grey band with a line at the left. Empty: muted words, 16 px |
| Must be done first | The card has the red edge and the glow (std-28). It locks nothing |
| Motion ◻ | Only page 125's nine moves (std-41 to 50; glide, wipe built): short, from the thing tapped. None holds a tap back. With Reduce Motion, the change is at once |
| Search ◻ | An icon that opens into the field on a tap, everywhere (std-44) |
| Toasts ◻ | A stack of up to three; a tap spreads it (std-49) |
| Cannot be used now | The inactive look, only where Francis approved it (std-31). A tap says why. Never `disabled` |

## Color (◻ for the icons of a town's lists, Places and rest; std-24, std-27, std-29; icons only; headings and titles are red, other words stay black, tiles stay white but for std-40)
Plum people · rose a fight · amber time · coral the land · blue things to read · green goods and trades, and a caster's spell books · a coin its metal · weather its own weather. The marching order's arrow goes from plum to coral. **The three-dots menu** takes the same colors, not red (std-37): amber Rest, Camp, Advance time, Timers · plum Grant XP, Split party, Hooks and rumours · coral End expedition, Exploration · End session muted. Memorise, the caster's glow and the embers keep their own colors. Use the shared part; set no color of your own.

## The GM's Scene, right column
Top: Caller, Weather (outdoors, with weather rules), Encounter. **No Light tile** (tsr-54, in place of tsr-42 for the GM; Francis: "no need for the light tile. we have light shown in the marching order"; players keep theirs). Then the map and the marching order. Then **Rules, Next turn, Move on**: three tiles, Next turn is not joined to Move on. Feet left and Familiar ground stand on the map only (tsr-55). Treasure has the open hand alone, no silver border (tsr-57, in place of tsr-13's outline).
Weather card after the roll (std-32): the weather's words as the red title, 20 px as approved (not 24), no "Today's weather"; the icon 65 px in a 96 px circle at the right, 48 px of space at its right. On a phone: circle 72 px, icon 49 px, at the top right.

## In a town (the rest of this page holds here too)
- **Top row.** GM: Weather, Encounter, Map. Player: Weather and a Map of double width (twn-5). No weather rules: no Weather tile, nothing in its place (tsr-22). No map: a Places tile in the place of Map (twn-16).
- **Not in a town:** Caller, marching order, Light, Move on as a tile (twn-2, twn-5, twn-8); nor Rules and Next turn, which the town's drawings do not have.
- **Action tiles** (Shops, Services, a trade, Lodgings and food) are filled in the main color, with a white icon and word. They share the row's width (twn-6). They do not count as the one main-color button. Shops or Services with nothing in it: flat and grey, a tap says why (twn-18).
- **The lists of Shops and Services:** Move on in each row is filled in the main color (twn-19). These buttons do not count as the one main-color button either.
- **A person, a group and a boxed rule at a place** are full tiles in the book's box color, not white (twn-7).

## After you draw or build
Run `npm run look:check -- <page>` (`docs/testing.md`) and mend what is yours in its "off" lines. Then a session that did not make the pictures checks them with [the picture checklist](look-checklist.md). No picture goes to Francis before its record is clean.
