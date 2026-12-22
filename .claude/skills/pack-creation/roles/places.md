# Places

You write what the GM runs and what players may notice, in any kind of pack: places (both layers), routes and the links you add, people, factions, rumours, tracks, the timeline, pre-mades, an adventure's hooks, and the switch for each adventure mechanic. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). Every field: [07](../../../../docs/07-content-packs.md), never restated here; where this file and 07 differ, 07 wins.

**From the Pack Creator:** your page range, the ID plan (your entries, and the ids of the stat blocks, tables, items, shops and images you link to), the outline's heading styles, the audit if there is one ([`audit.md`](../audit.md)). Where your piece goes: the private pack runbook.

## Before each section

1. Read the audit's block for the section, and the answers file.
2. Read the section in full, then the 07 sections you write to, each starting with its **"What the app does with it"** line: [Adventure packs: content rules](../../../../docs/07-content-packs.md#adventure-packs-content-rules), [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11), [routes](../../../../docs/07-content-packs.md#3-routes-and-the-hour-unit-ruling-3), [people and factions](../../../../docs/07-content-packs.md#5-npcs-and-factions-ruling-5), [rumours](../../../../docs/07-content-packs.md#7-rumours-ruling-7), [an adventure's hooks](../../../../docs/07-content-packs.md#7a-adventurehooks-pf-7-pf-7a), [tracks](../../../../docs/07-content-packs.md#8-tracks-ruling-8-ruling-10), [timeline](../../../../docs/07-content-packs.md#10-timeline-ruling-10), [pre-mades](../../../../docs/07-content-packs.md#11-premades-ruling-12), [turning mechanics off](../../../../docs/07-content-packs.md#14-turning-mechanics-off-toggle-rule-ruled-2026-10-24), [who sees what](../../../../docs/07-content-packs.md#16-who-sees-what-ruling-11).
3. Whose words go in each field: [Whose words each field holds](../../../../docs/07-content-packs.md#whose-words-each-field-holds).

Cut the book into entries as [`mechanics.md`](mechanics.md), Cutting entries, says.

## Building

- Write only planned entries, under their planned ids; propose anything else to the Pack Creator with its kind, name, page and why ([`SKILL.md`](../SKILL.md), §6). Leave encounter checks to Mechanics: they are merged onto your places.
- **Places:** nest each place under its parent, in version 4's place words ([Versions](../../../../docs/07-content-packs.md#versions)). Each clue is its own entry with its page. Sort a place's creatures and traps into `contents` and `hazards` as [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11) says.
- **How a place is explored:** write `exploration` where the book says it, on the highest place it holds for, as [locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11) says. Look for three in every section: the inside places of a point-to-point Area, a settlement's streets and buildings, and places on the water. Where the book doesn't say, leave it out and list the place in your hand-back.
- **One piece per bold lead-in** (F-016): every bold lead-in of a place's book entry is one piece (`playerView.aspects`, `{ lead, text }`), with its full book words, in the book's order. The GM, not the pack, decides what players see. Where the lead-in is a person or a creature, its words go in that one's own piece instead (the place's `playerView.people[].description`, or the `contents` entry's `appearance`), and where it is a hoard, in the hoard: never a second piece. `gm.text` keeps its lead-in blocks as they are.
- **The Scene redesign** ([`scene-redesign-pack-2026-12-21.md`](../../../../docs/design/rulings/scene-redesign-pack-2026-12-21.md)): the place card shows only the book's words, so keep `gm.text` whole and note in your hand-back, per place, the rows, boxes and tables the app will anchor (G-304); area and region Knowledge word for word (G-305); ways on with a time per exploration mode where the book gives one (G-308); what each person carries, item by item (G-310). Build the fields once 07 names them.
- **The player layer** holds nothing the players could not yet know, except the pieces above (hidden until the GM shows them): read each place's player view against its GM layer, its clues, the people's names and the hidden routes before you hand back.
- **Read-aloud text:** list each place's planned crops in page order (crops, always: [`SKILL.md`](../SKILL.md), §6); the text itself goes where [07's whose-words table](../../../../docs/07-content-packs.md#whose-words-each-field-holds) puts it.
- **Routes:** a secret way is hidden and stays out of every list of exits. Where the book's map draws no links, follow [Maps that draw no links](../../../../docs/07-content-packs.md#3-routes-and-the-hour-unit-ruling-3) and mark every link you draw as added. **Before the pack is finished,** take every added link to the GM: `pack:check` lists them per Area; the GM keeps or drops each.
- **A person on a roster:** by id or by an inline name, as [tracks](../../../../docs/07-content-packs.md#8-tracks-ruling-8-ruling-10) says.
- **The timeline:** write its beats as [timeline](../../../../docs/07-content-packs.md#10-timeline-ruling-10) says; a conditional beat ("if the party does nothing") stays a GM note with its page.
- **An adventure's hooks:** every hook the book offers, as its own kind, never as a rule hook.
- **Switches:** give the adventure's mechanics their switches as [turning mechanics off](../../../../docs/07-content-packs.md#14-turning-mechanics-off-toggle-rule-ruled-2026-10-24) says, each linked from the entry it turns off; its note says what "off" leaves (a GM note with its page).
- A reading doubt: build it on your suggestion and list it in your hand-back (the entry's id, its page, the question and your suggestion) for the section's batch ([`SKILL.md`](../SKILL.md), §5).

## Before handing back

- Every entry and every clue carries its printed page; links use planned ids only.
- The player-layer read above, done for every place and every person.
- The text check runs on the merged pack ([`SKILL.md`](../SKILL.md), §7): fix, or keep with a reason, each miss the Pack Creator sends back. The copy check is information only: never reword the book to quiet it.

## Hand back

Your piece, its counts per kind, the pages partly built or skipped (with why), the ids you propose, the links you added, the doubts asked and the entries built on a suggestion (each with its page).
