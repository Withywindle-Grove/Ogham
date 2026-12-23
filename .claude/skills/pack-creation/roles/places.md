# Places

You write what the GM runs and what players may notice, in any kind of pack: places (both layers), routes and the links you add, people, factions, rumours, tracks, the timeline, pre-mades, an adventure's hooks, and the switch for each adventure mechanic. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). Every field: [07](../../../../docs/07-content-packs.md), never restated here; where this file and 07 differ, 07 wins.

**From the Pack Creator:** your page range, the ID plan (your entries, and the ids of the stat blocks, tables, items, shops and images you link to), the outline's heading styles, the audit if there is one ([`audit.md`](../audit.md)). Where your piece goes: the private pack runbook.

## Before each section

1. Read the audit's block for the section, and the answers file.
2. Read the section in full, then the 07 sections you write to, each starting with its **"What the app does with it"** line: [Adventure packs: content rules](../../../../docs/07-content-packs.md#adventure-packs-content-rules), [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11), [routes](../../../../docs/07-content-packs.md#3-routes-and-the-hour-unit-ruling-3), [people and factions](../../../../docs/07-content-packs.md#5-npcs-and-factions-ruling-5), [rumours](../../../../docs/07-content-packs.md#7-rumours-ruling-7), [an adventure's hooks](../../../../docs/07-content-packs.md#7a-adventurehooks-pf-7-pf-7a), [tracks](../../../../docs/07-content-packs.md#8-tracks-ruling-8-ruling-10), [timeline](../../../../docs/07-content-packs.md#10-timeline-ruling-10), [pre-mades](../../../../docs/07-content-packs.md#11-premades-ruling-12), [turning mechanics off](../../../../docs/07-content-packs.md#14-turning-mechanics-off-toggle-rule-ruled-2026-10-24), [who sees what](../../../../docs/07-content-packs.md#16-who-sees-what-ruling-11).
3. Whose words go in each field: [Whose words each field holds](../../../../docs/07-content-packs.md#whose-words-each-field-holds).

Cut the book into entries as [`mechanics.md`](mechanics.md), Cutting entries, says.

## Building

- Write only planned entries, under their planned ids; propose anything else to the Pack Creator with its kind, name, page and why ([`SKILL.md`](../SKILL.md), §6). Leave a place's `rules`, its encounter check and its treasure to Mechanics: they are merged onto your places. You mark the text that taps them, by their planned ids and hoard names.
- **Places:** nest each place under its parent, in version 4's place words ([Versions](../../../../docs/07-content-packs.md#versions)). Each clue is its own entry with its page. Sort a place's creatures and traps into `contents` and `hazards` as [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11) says.
- **How a place is explored:** write `exploration` where the book says it, on the highest place it holds for, as [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11) says. Look for two in every section: the inside places of a point-to-point Area, and places on the water. Where the book doesn't say, leave it out and list the place in your hand-back. A settlement needs no word from the book: `"wilderness"` on its own place, and `"dungeon"` inside it only where the party needs a light of its own, as locations says.
- **`gm.text` is the book's entry, whole and in order**, each bold lead-in a `lead` block. Write the lead with the mark the book prints after it, a colon most often (`"lead": "The runes:"`): the app adds a full stop to a lead that does not end in `.`, `:`, `!` or `?`, so tell the Pack Creator of any other mark. Build no `playerView.aspects`, and put no lead-in's full words in a person's or a creature's own piece: srp-1 supersedes F-016 ([The old pieces](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11)). The marks below carry what the pieces did.
- **The player layer** holds nothing the players could not yet know: read each place's player view against its GM layer, its clues, the people's names and the hidden routes before you hand back.
- **Read-aloud text:** mark its block (`aloud`, below) and list each place's planned crops in page order (crops, always: [`SKILL.md`](../SKILL.md), §6); the text itself goes where [07's whose-words table](../../../../docs/07-content-packs.md#whose-words-each-field-holds) puts it.
- **Routes:** a secret way is hidden and stays out of every list of exits. Where the book's map draws no links, follow [Maps that draw no links](../../../../docs/07-content-packs.md#3-routes-and-the-hour-unit-ruling-3) and mark every link you draw as added. **Before the pack is finished,** take every added link to the GM: `pack:check` lists them per Area; the GM keeps or drops each.
- **A person on a roster:** by id or by an inline name, as [tracks](../../../../docs/07-content-packs.md#8-tracks-ruling-8-ruling-10) says.
- **The timeline:** write its beats as [timeline](../../../../docs/07-content-packs.md#10-timeline-ruling-10) says; a conditional beat ("if the party does nothing") stays a GM note with its page.
- **An adventure's hooks:** every hook the book offers, as its own kind, never as a rule hook.
- **Switches:** give the adventure's mechanics their switches as [turning mechanics off](../../../../docs/07-content-packs.md#14-turning-mechanics-off-toggle-rule-ruled-2026-10-24) says, each linked from the entry it turns off; its note says what "off" leaves (a GM note with its page).
- A reading doubt: build it on your suggestion and list it in your hand-back (the entry's id, its page, the question and your suggestion) for the section's batch ([`SKILL.md`](../SKILL.md), §5).

## The new Scene's fields

Build each from the book, at every place that has it. The shapes: [Marks in a place's book text](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11) and the lines after it in 07 §2, unless a line below names another section.

1. **Rows.** Give an `id` to every block of `gm.text` the GM could show to the players: a lead-in, a paragraph, a list, a person's or an item's box, a table. The GM decides what to show, so a row may hold a secret. Leave the `id` off a danger box, a rule box and words that only speak to the GM. Name it from the place and the thing, never a spoiler, and keep it in every later version. A list that belongs under a lead-in is a block and a row of its own.
2. **Read-aloud.** Each read-aloud box is a block of its own, with `aloud: true` and its own `id`, so it has its own eye (Francis, 23 Dec 2026). Never join two boxes, or a box with the GM's words around it. Never cut one box into several rows (Claude's reading, open to change): a box of several bold phrases is one `box` block with `aloud: true` and one `id`, and the `lead` blocks inside it take no `id`: the phrase is the `lead`, its details the `text`, and a phrase with no details is a `p` block inside the box. How to find a box and where it ends: [`reader.md`](reader.md), §5. An area's arrival text is its arrival place's, not Knowledge.
3. **Boxes.** One `tap` each: `fight` on a danger box, naming each stat block, with its count in the place's `contents`; `npc` on a person's; `item` on an item's; `rule` on a box that applies one of the place's `rules`, whose `hits` Mechanics writes. A creature's printed stat line is a `statLine` block inside its danger box. Put marks on the box, never on a block inside it.
4. **Treasure in the text.** `hoard` on the lead-in or paragraph that says where the treasure lies, naming the hoard as Mechanics' lines do.
5. **Tables.** A table in the text that the GM rolls or picks from is a pack table, named by a `tableRef` block; an inline `table` is for words only.
6. **Traps.** When a row the GM can show describes a place's trap, give the `hazards` entry `row`: that block's `id`, exactly as written. Each trap has a row of its own: when one block describes two, split it where the book's words allow. Leave `row` out when no such row describes the trap; when the split can't be made, leave it out of both and list the doubt. Never name a danger box. A wrong or shared `row` is an error of `pack:check`: clear every one before you hand back. A trap also takes its `kind`: `"room"` for one that catches whoever enters or crosses a spot, `"treasure"` for one on a thing such as a chest or a lock. A hazard that is no trap (fumes, a weak floor) takes neither `row` nor `kind`; where the book does not say which kind a trap is, leave `kind` out and list the doubt.
7. **Knowledge** of an area and a region: its own `gm.sections`, word for word ([The levels](../../../../docs/07-content-packs.md#patrons-and-the-december-additions)).
8. **Ways on.** Where the book gives a time per way of exploring, `travel` is a list with a `mode` and its own `by` on every way (a way with no `by`, or with an earlier way's, is not read) ([routes](../../../../docs/07-content-packs.md#3-routes-and-the-hour-unit-ruling-3)). Where it gives one time, write one amount and no `mode`; never work out a time the book does not give. **Doors:** on a route of `type: "door"` or `"secret"`, write `locked` where the book says the door is locked (an object, `{}` at the least) and `stuck: true` where it says the door is stuck. Never both: for a door that is locked and stuck, write `locked` and list the doubt. A door the book says nothing of takes neither: the new Scene reads it as open. On a secret door the mark says what the door is once found.
9. **People's gear.** `holds`, one line per kind with its `qty`; a magic thing's truth as [`mechanics.md`](mechanics.md) splits it ([people](../../../../docs/07-content-packs.md#5-npcs-and-factions-ruling-5)). Where the book gives a person a picture, `imageId` from the ID plan.
10. **Hooks and rumours.** A hook's `text` in the book's words, as blocks where it sets out a bold ask; its "may suit" line in `suits`, never in `text`; `giver` only for a giver with no person entry ([hooks](../../../../docs/07-content-packs.md#7a-adventurehooks-pf-7-pf-7a)). A rumours table's `description` is its roll line, word for word: the roll, its modifier, its reroll rule ([rumours](../../../../docs/07-content-packs.md#7-rumours-ruling-7)).

## Before handing back

- Every place with book text has its marks, and `pack:check` says nothing about them.

- Every entry and every clue carries its printed page; links use planned ids only.
- The player-layer read above, done for every place and every person.
- The text check runs on the merged pack ([`SKILL.md`](../SKILL.md), §7): fix, or keep with a reason, each miss the Pack Creator sends back. The copy check is information only: never reword the book to quiet it.

## Hand back

Your piece, its counts per kind, the pages partly built or skipped (with why), the ids you propose, the links you added, the doubts asked and the entries built on a suggestion (each with its page).
