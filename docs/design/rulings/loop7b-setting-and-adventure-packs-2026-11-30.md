---
status: pending
milestone: Loop 7b, sitting A (intent `docs/intents/2026-11-30-setting-and-adventure-packs.md`, accepted 2026-11-30): a setting and an adventure, shaped and taken in well
absorbed-into: nothing yet. Mockup page `docs/design/mockups/december/57-the-settings-switches.html` (drawn 2026-11-30, redrawn as ruled the same day, approved 2026-11-30, Francis: "Yes")
supersedes: nothing. Builds on loop 7 (`loop7-supplement-packs-2026-11-30.md`, sp-1 to sp-23), which it does not re-rule
---

# Loop 7b: a setting and an adventure, shaped and taken in well (sitting A)

Prepared by the designer as a studio worker from the driver's brief, 30 Nov; **ruled by Francis at sitting A the same day** (lb-10 to lb-27). Read on `main` at 11da7d44. Sources: the intent, Francis's three-part audit (the setting's two books and the adventure) and the Pack Creator's two surveys, all in the private notes; here by alias only (classic-advanced, island-keep-adventure) and with invented examples. Loop 7's parts (sp-8), groups and pick-one (sp-10), pick-many (sp-11), allow rows (sp-12) and the Switch (sp-14) are the base; this file references them and rules only what a setting and an adventure add.

**Mockup:** page 57, frames 57-1 to 57-5, light and dark; its critique (C1 to C9, with what was taken) and self-review are on the page. Redrawn once as ruled; ⚑ 2 B's comparison frame dropped.

## Ruled (Francis, 30 Nov: the intent and his audit)

| # | Ruling | His words |
|---|---|---|
| lb-1 | **Bracketed tags are guides for the app, not names.** [Downtime], [Settlement], [Expedition Mode], [Sequence of Play], [Charter], [Generator], [Encounter Tables], [Advice], [Knowledge], [Rumours], [Terminology], [Multi-Modal] say which app area or kind of content a section feeds. Which the app has, which the format carries now and which go to the roadmap: ⚑ 8 | Audit, part 1 (confirmed in chat) |
| lb-2 | **A setting's four kinds.** *Core Rules*: the base, always on, only in a setting; loop 7's `rules` part, not a fourth kind. *Core Rule Option*: pick one way among several (sp-10's pick-one). *Optional Rule*: a switch on or off by itself. *Core GM Toolkit*: a GM toolkit on by default, which the GM can switch off. A **follow-up** is offered only while its parent is on. **Groups follow the book's chapters**; optional rules sit under the core rule they change (a fight chapter's optional rules under one heading). "Core Rules + Core GM Toolkit": the rule is core; its tables and descriptions are in the toolkit | Audit, parts 1 and 2; the intent |
| lb-3 | **The Core GM Toolkit is on by default** and can be switched off (a supplement's parts still start off, sp-3) | The intent, "yes" |
| lb-4 | **An adventure module is its own category; its parts are its subcategories.** Advice, background, ending and appendices: GM toolkit. Hooks and rumours: player-facing, given out in a settlement. **Areas**: each has a mode of play (point-to-point or dungeon), its own knowledge and rules, an arrival location, a map and its key, an encounter table and its rule, stat blocks and locations. A location: description, knowledge, people, magic items, treasure, possible companions (hirelings, pets: entries the party can take on). A dungeon area: level maps to scale, rules for some levels. **An area's entrance leads to another area's location** | The intent; audit, part 3 and his answers |
| lb-5 | **Adjacency A:** where the book draws no paths, the Pack Creator draws one link sketch per area from the maps; Francis approves each; the pack marks those links "added, not in the book" | "A" |
| lb-6 | **The adventure pack is the model up to its third area**; after that it was not finished and needs work and tests | His answers, part 3 |
| lb-7 | **Ids:** each pack keeps its pack id and drops nothing; a rename goes through loop 7's `replaces`. **The setting's ~255 hidden or cursed items take neutral ids** (the rule of 22 Nov, an id hints at nothing), renamed through `replaces`; the six other packs using those ids move in the same rebuild. How: ⚑ 1 | The intent ("yes") |
| lb-8 | **One home for hidden and unidentified items in 07**, written by docs-sync after loop 7 merges: it moves and restates the rules now spread over several sections (items' `appearsAs`, `noticed`, `looks`, `gmOnly`; item categories' `unidentified`; a treasure's `magicItem`; Who sees what), the others linking to it; it says outright that every item shows players a readable name and that an id is for the machine only. It changes no behaviour; a gap it finds is a ⚑ | The intent, "yes" |
| lb-9 | **Order:** this design may start now; its specs wait for loop 7 to merge (each spec below names which loop 7 spec). Loop 7c (the skill) only after full retros of 7 and 7b; then loop 8 rebuilds the setting, 9 the zine, 10 the adventure. Rules the app cannot play yet go to the roadmap, each with when and how (appendix) | The intent, "yes" |

**lb-7 narrowed (2026-12-03):** by 7c-7 (`loop7c-pack-creation-skill-2026-12-03.md`). "Each pack keeps its pack id" now holds for an update of a pack only. A pack rebuilt after 7c takes a new pack id and sits beside the old one in the same account; packs that need each other move together. Inside a pack, entry ids are kept and renamed through `replaces`, and lb-10's neutral ids still apply.

## Ruled at sitting A (Francis, 30 Nov, in the driver's chat)

The ⚑ below this section are kept as offered; this table is what holds. Where his ruling differs from the option's words, the ruling's words here win.

| # | Ruling | His words |
|---|---|---|
| lb-10 (⚑ 1) | **A.** Every hidden or cursed item takes a neutral id, one pattern per category (`<category>-<nn>`), each with `replaces: [old id]`; the checker's `--stack` sorts the 48 hits in other packs into references (moved in the same rebuild) and text (listed). **The 22 Nov rule holds:** the field players read (the item's shown name) is never the field the machine reads (its id), and the two are named differently in 07 | "a, but again make sure that the Player-readable field is named differently than the machine readable field" |
| lb-11 (⚑ 2) | **A, without critique C2's "Choices only" toggle.** On the Rules tab each core rule is a row in its chapter, in the book's order, with its ⓘ and "Always on" in words, no control; on set-up core rules are not listed, the guide line says where to read them | "a" |
| lb-12 (⚑ 3) | **A.** `parts[].startsOn: true` on a toolkit part; the checker notes it on a part outside a setting pack | "a" |
| lb-13 (⚑ 4) | **A.** Chapters first (two levels); each chapter line counts its choices; the toolkit's parts sit in their chapter; on set-up all chapters but the first start folded | "a" |
| lb-14 (⚑ 5) | **A.** "Core Rules + Core GM Toolkit" is two parts, a `rules` part and a toolkit part in one group; an entry names one; no field is split | "a" |
| lb-15 (⚑ 6) | **A, with C4.** A follow-up is not shown while its parent is off; the parent's line says "1 more choice when on"; on, it shows under the parent at the same indent (no second indent), its line "Follows …". Format: the built `requires` | "a" (lean A included C4) |
| lb-16 (⚑ 7) | **A.** A pick-one with two named ways is segments; the Switch is only for on or off | "a" |
| lb-17 (⚑ 8) | **A.** `parts[].tags` from a closed list in 07 (now 19 words, lb-27); a word outside it is a checker note; the app ignores a tag until it has the area. A further tag review was asked for: done by the Pack Creator, ruled as lb-27 | "a, and do a further review to see if i missed any tags (i started implementing them partway through and i would not say they are complete or comprehensive)" |
| lb-18 (new, raised on ⚑ 9) | **The place words match the screen: a full rename.** A place's `type` values become `region`, `area`, `location` (today `region`, `site`, `area`; p2p-1 showed them on screen as Region, Area, Location). A new pack format version; the reader reads both versions, and **the format version decides how `area` is read** (old: today's Location; new: the screen's Area); a migration rewrites the place types stored in campaigns; the database functions that compare the types (the players' place read among them), the app code and the tests change; every pack holding places is rebuilt. **The migration rewrites stored data: Francis's explicit OK, with what it rewrites in plain words, is due at the spec** (CLAUDE.md, Database changes). Its own spec, 7b-E | "a." (A: full rename; B, translate at import, was the lean) |
| lb-19 (⚑ 9) | **A, in the new words.** An Area is a place of `type: "area"` (lb-18's word; the draft's "a location of type area" named today's Location and is withdrawn). On it: `mode: "pointToPoint" \| "dungeon" \| "settlement"`, `arrivalId` (a Location in it), `knowledge` (GM text), its rules as options in the adventure's part. **A settlement Area writes `mode: "settlement"` and carries its `settlement` block** (his choice, against the lean of the block alone); the checker notes a mismatch (one without the other). An entrance is a route to another Area's Location; a dungeon Area's levels are child places with their map | "a. also written in the mode field" |
| lb-20 (⚑ 10) | **A.** `npcs[].canJoin: "hireling" \| "retainer" \| "pet"`; a pet is an npc entry with its stat block; the Location lists them as people. Joining is M9 | "a" |
| lb-21 (⚑ 11) | **A.** `routes[].added: true`; the GM sees "Added, not in the book"; the checker counts them per Area. **The Pack Creator checks each added link with the GM before the pack is finalized** | "a, and pack creator checks with gm before finalizing" |
| lb-22 (⚑ 12) | **A.** `givenAt: <place id>` (optional) on a rumour or hook; none means anywhere | "a" |
| lb-23 (⚑ 13) | **All A, two rows changed by the Pack Creator's answers.** C-F2: `byLevel` on a skill's chance (invented: a Lantern Warden's chance rising at levels 4 and 8). **C-F5: the purse already holds coins by kind** (the rules set's `currency`); the gap is the pack's printed sheet: its coin fields have no `home`, so they take `home: "pack"` (the Pack tab). **A-F3: no stub places exist; no `stub` field.** Two places lead into a section the pack does not hold; the way stays words there. The rest as the ⚑ 13 table's A column | "all a" |
| lb-24 (⚑ 14) | **All A.** C-I1 grouped by kind with counts, folded; C-I2 the checker across a stack and the app resolving an old id through `replaces`; A-I1 `itemId` on treasure rows; A-I2 Update refreshes the words of every made place the GM has not edited, "Book's words changed" with Compare › on one he has | "all a" |
| lb-25 (C5, C6, C7, C9) | Page 57's critique taken: chapter lines count choices only, the toolkit said only when off (C5); the toolkit row says what it holds and has its ⓘ, "Off, these are offered nowhere; the core rule stays." (C6); "Optional rule" dropped where a row has nothing else to say, "Pick one" alone, "Core rule" kept (C7); "Run by hand ›" checked at 375 when built (C9). C2, C3, C4 settled by ⚑ 2, 7, 6; C8 kept. Page 57 redrawn once, 30 Nov; approved 2026-11-30 from the new pictures ("Yes") | "C5, C6, C7 and C9" |
| lb-26 (C-R4) | The Pack Creator's ask, a checker note on a sentence repeated across entries, goes to spec 7b-A as a note (no screen) | Pack Creator answers (C-R5, A-R2, A-R3 closed by loop 7) |
| lb-27 (⚑ 15, the tag review) | **The closed list is 19 words:** the 12 of lb-1, the six the Pack Creator proposed, and **[Character Creation]** (new: the class sections for late levels take it, not [Downtime]). **The inconsistencies are corrected** to one word each: the listed words, "Rumours", plural "Encounter Tables"; the 07 list rejects the others (Expedition, Rumors, Encounter Table, the "= value" form; Multi-Modal or Expedition Mode by what the section is; Knowledge, not Places or People). **The 28 untagged sections** are a Pack Creator pack task. The seven new words in ⚑ 8's groups (designer's placing): | "late-level class sections -> Character Creation / six new tags accepted / correct inconsistencies" |

The seven new tags in ⚑ 8's groups (lb-27):

| Tag | Group | Why |
|---|---|---|
| [Character Creation] | The app has the area | Creation is built (M7) |
| [Advancement] | The app has the area | XP and level-up are built (M7) |
| [Treasure] | The app has the area | Treasure rows, the purse and Split Loot are built (M7b) |
| [Bestiary] | The app has the area | Stat blocks and fights are built |
| [Hirelings] | Carry now; play later | Hirelings join with M9 (lb-20) |
| [Secret Roll] | Carry now; play later | Text as written until a GM's hidden roll is built; a G-row at absorption |
| [Holdings] | Roadmap | M9 (holdings), as Strongholds in the appendix |

## The ⚑ as offered (ruled above, lb-10 to lb-27)

### ⚑ 1 · How the ~255 hidden items are renamed, and the 48 same-string hits

| | Option | Cost |
|---|---|---|
| **A** | **All of them**, one neutral pattern per category (`<category>-<nn>`, "ring-07"), each with `replaces: [old id]`; the checker (loop 7 spec A's `--stack`) sorts the 48 hits in six other packs into real references (moved to the new id in the same rebuild) and mere text (left, listed) | Loop 8 renames 255 entries; one Update with 255 renames (needs ⚑ 14's grouping to stay readable); characters carry over through `replaces` |
| B | Only those the checker flags today (an id sharing a word with the true name) | Fewer renames; two id styles in one pack; the word check misses hints it cannot read (an abbreviation, a number) |
| C | As A, the 48 hits sorted by hand | No checker work; a missed reference leaves an old, hinting id on players' devices |

**Lean A.** The rule is "hints at nothing", which only a uniform pattern guarantees; the sort is a script. Depends on loop 7 spec A (entry `replaces`, `--stack`).

### ⚑ 2 · Core rules on screen (57-1, 57-3, 57-4)

| | Option |
|---|---|
| **A** | On the Rules tab, each core rule is a row in its chapter, in the book's order, with its ⓘ and the words **"Always on"** where a switch would be: no control, never a disabled switch. On set-up they are **not listed** (only the choices), the guide line saying where to read them |
| B | One line per chapter, "3 core rules, always on", with **Read ›** opening a reading list (57-4) |
| C | Not shown; the library holds them |

**Lean A** (the chapter reads like the book, lb-2), with critique C2's "Choices only" toggle if Francis takes it.

### ⚑ 3 · How a pack says "on from the start"

| | Option |
|---|---|
| **A** | **`parts[].startsOn: true`** on a toolkit part; the checker notes it on a part that is not in a setting pack |
| B | Every toolkit part in a setting pack starts on, implicitly |

**Lean A.** Francis's model has a Core GM Toolkit "like a regular GM toolkit option but on": a setting may still carry one that starts off.

### ⚑ 4 · The setting's layout: chapters or kinds first

| | Option |
|---|---|
| **A** | **Chapters** (two levels, sp-10: chapter, then a core rule heading its optional rules); each chapter line counts its choices and how many are on; the Core GM Toolkit's parts sit in their chapter. On set-up the chapters start folded but the first (a setting has many; page 56's kind folds start open because a supplement has three) |
| B | Page 56's kind folds first (Optional rules, GM toolkit), the chapters inside each |

**Lean A** (lb-2 says the groups follow the chapters). Page 56 stays as approved for a supplement.

### ⚑ 5 · "Core Rules + Core GM Toolkit" in the pack

| | Option | What switching the toolkit off does |
|---|---|---|
| **A** | **Two parts for the section**, a `rules` part and a toolkit part in one group; each entry names one; a field is never split (an item's words stay on the item) | The toolkit's entries (monster descriptions, treasure tables, spell texts) are offered nowhere (sp-12); the core rule and its entries stay whole |
| B | One part; entries carry `toolkitFields` hidden while the toolkit is off | A field-level gate: new reader work everywhere |
| C | Treat the whole section as core | The GM cannot switch the tables off |

**Lean A.** The checker notes a core entry that needs a toolkit entry (a kit naming a toolkit item).

### ⚑ 6 · A follow-up while its parent is off (57-2)

| | Option |
|---|---|
| **A** | **Not shown**; the parent's line says "1 more choice when on"; on, it shows under the parent, off, saying what it follows |
| B | Shown, its Switch turning the parent on too (with a toast and Undo) |
| C | Not shown, no hint |

**Lean A**, with critique C4: no second indent, its line says what it follows. Format: the built add-on `requires` (an option needing another), so no new field.

### ⚑ 7 · A pick-one with two named ways (Carrying: Light or Detailed)

| | Option |
|---|---|
| **A** | **Segments**, as for three ways; the Switch only for on or off (sp-14 read as "on/off choices") |
| B | The Switch, one way as "on" |

**Lean A.** Neither way is "off". Critique C3.

### ⚑ 8 · Tags (lb-1)

| | Option |
|---|---|
| **A** | **`parts[].tags`** from a closed list in 07 (a word outside it is a checker note); the app ignores a tag until it has the area |
| B | Not carried; the Pack Creator's notes keep them |

**Lean A.** Where each tag stands (lean):

| Tag | Today | Lean |
|---|---|---|
| [Downtime], [Settlement], [Expedition Mode], [Sequence of Play], [Encounter Tables], [Rumours] | The app has the area | Carry now |
| [Advice], [Knowledge], [Terminology] | Text the app shows as written | Carry now |
| [Multi-Modal] | Pursuit across modes (G-01, G-127) | Carry now; play later (appendix) |
| [Charter] | Not built | Roadmap: the Charter and companies |
| [Generator] | Not built (G-201, G-202 are near) | Roadmap: a generators loop after M8b |

### ⚑ 9 · An area's shape

| | Option |
|---|---|
| **A** | An area is a **location of `type: "area"`** (rg-1's nesting) with `mode: "pointToPoint" \| "dungeon"`, `arrivalId` (a location in it), `knowledge` (GM text) and its rules as options in the adventure's part (campaign-wide, sp-13; by place after M8b). An entrance is a route to another area's location (as built). A dungeon area's levels are child locations with their map |
| B | A new top-level `areas` list |

**Lean A**: no new kind, the readers already walk locations.

### ⚑ 10 · Possible companions (lb-4)

| | Option |
|---|---|
| **A** | **`npcs[].canJoin: "hireling" \| "retainer" \| "pet"`**, a pet being an npc entry with its stat block; the location lists them as people |
| B | `locations[].companions: [{ npcId \| statBlockId, as }]` |

**Lean A**: one home per person. Joining itself is M9 (hirelings).

### ⚑ 11 · Links "added, not in the book" (lb-5)

| | Option |
|---|---|
| **A** | **`routes[].added: true`**; the GM sees "Added, not in the book" on the route (words for the follow-up page); the checker counts them per area |
| B | `source: "added"` |

**Lean A**: a flag the checker and screens can read.

### ⚑ 12 · Hooks and rumours given out in a settlement (lb-4)

| | Option |
|---|---|
| **A** | **`givenAt: <location id>`** (optional) on a rumour or hook; none means anywhere |
| B | As built (no place) |

**Lean A.** Shown with loop 5's town when built.

### ⚑ 13 · The surveys' format items (one ⚑ per row; "all A" rules them together)

| Item | Need (invented example) | A (lean, unless said) | B |
|---|---|---|---|
| C-F2 | A chance that rises by level (a listening chance by class level) | `byLevel` on a skill's chance, read as G-116's `fill` | Text |
| C-F3 | Armour worth more in one situation ("+1 against arrows") | `armour.vs: [{ against, bonus }]`, shown as a note on the armour line, not added | Text |
| C-F4 | Pursuit and evasion in parts | G-127's `pursuit.parts: [{ heading, text }]`, shown as text now; play later | Extra keys, as today |
| C-F5 | Coins by kind (five metals, a rate between them) | **Question for the Pack Creator first**: what the purse lacks today; no lean until then | — |
| C-F6 | A monster figure that depends on the situation ("7, 10 in its lair") | G-134's `{ value, when }` on a field: the first number read, the rest shown | The book's words |
| C-F7 | Monster kinds spells read (undead, persons) | G-135's `kinds: [words]` on a stat block, from a closed list; read later by the magic loop | Tags as today |
| C-F8 | Barding | G-122: `armour.for: "mount"` stays data; applied with mounts (M9) | — |
| A-F1 | The timeline of events (dropped in the build) | **Keep it in the pack** (07 §10 is ruled); the app reads it later (appendix) | Drop |
| A-F2 | 15 premades (dropped in the build) | **Keep them in the pack** (07 §11 is ruled); offered later (appendix) | Drop |
| A-F3 | Stub places (a number and a name, no text) | `stub: true`, a GM line "Not described in the book"; the checker counts them | Fill by hand |
| A-F4 | One item unidentified in a category that is not | `startsUnidentified: true \| false` on an item, over its category's `unidentified`; written into lb-8's one home | — |
| A-F5 | A hoard's printed order | Array order is the printed order; 07 says so; no field | `order` field |
| A-F6 | A creature printed twice | One stat block; its `source` takes a list of pages | Two copies |
| A-F7 | What changed between versions | `meta.changelog: [{ version, date, text }]`; shown in the Update preview later (follow-up page) | Notes only |
| A-F8 | Checker notes already ruled come back each run | A side file beside the pack (`checker-accepts.json`: note, entry, ruling id) the checker reads and the app never imports | A `meta` field (shipped to every device) |

### ⚑ 14 · The surveys' import items

| Item | Need | A (lean) | B | Needs |
|---|---|---|---|---|
| C-I1 | Update preview with ~1,000 rewordings | **Group by kind with counts, folded** ("Items, 812 reworded ›"); renames and removals keep loop 7's names of characters first | A flat list | Loop 7 spec B; a follow-up mockup page |
| C-I2 | Other packs use the setting's ids | The checker, across a stack, reads entry `replaces` and names each pack still using an old id; the app resolves an old id through `replaces` at import, as `meta.requires` does | Checker only | Loop 7 spec A |
| A-I1 | Treasure rows matched to items by their words | `itemId` on every treasure row naming an item; the checker warns on a row whose words match an item but has none; the words match stays as a fallback with a note | Words only | Loop 7 spec A |
| A-I2 | Places already made in a campaign keep old words after an Update | **Update refreshes the pack's words** of every made place the GM has not edited; a GM-edited place keeps his words and its row says "Book's words changed" with a Compare ›; listed in the preview | A per-place "Refresh from the book" button | Loop 7 spec B; the follow-up mockup page |

## Every survey and audit item mapped

| Item | Goes to |
|---|---|
| Audit: tags | lb-1, ⚑ 8 (lb-17); the further review, ⚑ 15 (lb-27) |
| Audit: Core Rules, Core Rule Option, Optional Rule, follow-ups, chapters, "Core + Toolkit" | lb-2; ⚑ 2, ⚑ 4, ⚑ 5, ⚑ 6, ⚑ 7; spec 7b-C (page 57) |
| Audit: Core GM Toolkit on by default | lb-3, ⚑ 3 |
| Audit: the adventure's model, areas, companions, hooks | lb-4; ⚑ 9, ⚑ 10, ⚑ 12 (lb-19, lb-20, lb-22); spec 7b-B |
| Place words differ from the screen (raised on ⚑ 9) | lb-18; spec 7b-E |
| Audit: adjacency | lb-5, ⚑ 11 |
| Audit: model up to area 3 | lb-6; loop 10 (the rebuild) |
| C-F1 ids; the 48 hits | lb-7, ⚑ 1 |
| C-F2 to C-F8 | ⚑ 13 (lb-23; C-F5 is the printed sheet's coin fields, `home: "pack"`) |
| A-F1 to A-F8 | ⚑ 13 (lb-23; A-F3: no stub places, no field) |
| C-T1 no build from source (~40 chained scripts) | Technical, Pack Creator |
| C-T2 conversion copies the setting's entries | Technical, Pack Creator (loop 7 spec A's pins check, T7, helps) |
| C-T3 hidden-word scans by hand | Technical, Pack Creator; the checker's warning of 22 Nov already scans names; a scan of all fields is spec 7b-A's |
| A-T1 to A-T4 (chain build, scans by hand, bundle folder) | Technical, Pack Creator; a bundle folder's shape goes into 07 as a convention line (spec 7b-B) |
| C-I1, C-I2, A-I1, A-I2 | ⚑ 14 |
| C-I3 shared stat-block ids | ◈ G-130, left as ruled |
| A-I3 never run in the app | The Pack bench (sp-18), built by loop 7 spec B; its first run is loop 10's |
| C-R1 fix-forward strings, C-R3 duplicate sentences | Technical, Pack Creator (loop 8) |
| C-R2 five dropped options restored with their old ids | lb-7 (drop nothing); Pack Creator, loop 8 |
| C-R4, C-R5 | C-R4: a checker note on a sentence repeated across entries, spec 7b-A (lb-26); C-R5: closed by loop 7 (R4) |
| A-R1 the book draws no paths | lb-5, ⚑ 11 |
| A-R2 to A-R4 six outside-material questions | A-R2, A-R3 closed by loop 7. A-R4 (four premades with an outside class, one with outside gear, one page pointing to another book's table): pack content, the Pack Creator asks the GM at the adventure's rebuild (loop 10), as lb-21's links; no design ruling (Francis confirmed 2026-11-30: "Yes") |
| App can't model (both surveys) | Appendix |
| One home for hidden items | lb-8, docs-sync after loop 7 |

## The split into specs (as ruled)

Each waits for loop 7 to merge. Tickets sized for one fresh worker (near 150k tokens).

| Spec | Holds | Visible? | Waits for | Tickets |
|---|---|---|---|---|
| **7b-A · the setting's format and checker** | `startsOn` (⚑ 3), the core and toolkit split (⚑ 5), `tags` and their 19-word list (⚑ 8, ⚑ 15), C-F2 to C-F8 (⚑ 13; C-F5 the printed sheet's `home: "pack"`), the repeated-sentence note (C-R4), the neutral-id rename support and the 48-hit sort (⚑ 1), C-I2 (⚑ 14), A-F8's side file, a scan of every field for hidden words (C-T3) | No: data and logic only | Loop 7 spec A | 6 to 8 |
| **7b-B · the adventure's format** | Areas in lb-18's words with `mode` (settlement included) and the mode-and-block check (⚑ 9), companions (⚑ 10), added links (⚑ 11), `givenAt` (⚑ 12), A-F1, A-F2, A-F4 to A-F7 (⚑ 13), A-I1 (⚑ 14), the bundle folder line | No: data and logic only | Loop 7 spec A, and 7b-E's format version | 5 to 7 |
| **7b-C · the setting's switches** | Page 57 once approved: chapters (⚑ 4), core rules (⚑ 2), the toolkit on by default, follow-ups (⚑ 6), two-way pick-one (⚑ 7) on the Rules tab and set-up step 3 | Yes: page 57 | Loop 7 spec C, and 7b-A | 3 to 5 |
| **7b-D · Update at scale** | C-I1's grouping, A-I2's refresh, A-F7's changelog in the preview | Yes: **a follow-up page, not yet drawn** (with loop 7's "Adventure shapes and Update all") | Loop 7 spec B | 3 to 4 |
| **7b-E · the place words** (lb-18) | A new pack format version; the reader takes both, the version deciding how `area` is read; a migration rewriting the place types stored in campaigns (`area` to `location` first, then `site` to `area`, so no place is renamed twice); the database functions that compare types, the players' place read among them (about 5 migrations' functions); the app code (about 13 files); the tests (about 60 files); 07 and 06. **Francis's explicit OK on the migration, with what it rewrites in plain words, at the spec.** Every pack holding places is rebuilt by the Pack Creator after it | No: data and logic only (the screen words stay) | Loop 7 spec A (it shares the reader) | 4 to 5, or a block of tickets in 7b-B |

7b-A and 7b-B share no file beyond 07 and can run side by side; 7b-E goes before 7b-B (its Areas are written in the new words). ⚑ that depend on loop 7: ⚑ 1, ⚑ 3, ⚑ 5, ⚑ 8, ⚑ 13 and C-I2, A-I1 on spec A (parts, groups, entry `replaces`, `--stack`); ⚑ 2, ⚑ 4, ⚑ 6, ⚑ 7 on spec C (the Switch rows and the supplement group they extend); C-I1, A-I2 on spec B (the Update preview).

## Appendix · Rules the app cannot play yet (the roadmap)

| Rule | When (lean) | How | 11 |
|---|---|---|---|
| More than one class at a time | A classes loop after the magic loop | Two class entries on a character, XP split; "Run by hand ›" until then | New G-row |
| Individual initiative | The next fight loop | G-13's engine hook | G-13 |
| Morale | The next fight loop | A morale check step in the fight, reading G-134's first number; off by option (G-99) | G-134, G-99; new row for the check |
| Spell books | The magic loop (sp-6's) | A book as an item holding spell ids | New G-row |
| A combat options list | The next fight loop | The fight's action list reads the switched-on optional rules | New G-row |
| Non-lethal damage | The next fight loop | G-14's second counter | G-14 |
| Training | The downtime loop | G-32 | G-32 |
| Wind | With travel on water | G-106's daily wind roll | G-106 |
| Strongholds | M9 (holdings) | A holding with costs and staff; domain rules as text till then | New G-row |
| A calendar of events | With M8b's adventure overview | 07 §10's beats, reminded on their day | New G-row (the play; the data is ruled) |
| Starting from premades | With the next creation loop | 07 §11 as ruled | New G-row (the play) |
| Maps for a virtual table | ◈ | G-235, left | G-235 |
| Generators ([Generator]) | A generators loop after M8b | Tables rolled to make a dungeon, a town, a treasure (G-201, G-202) | New G-row |
| The Charter and companies ([Charter]) | Its own intent | — | New G-row |

None of these blocks the setting or the adventure pack: each is text or "Run by hand ›" until its loop.

## Questions for the Pack Creator (answered 30 Nov)

All five answered (the driver's notes): C-F5 and A-F3 changed ⚑ 13's rows (lb-23); C-F2's example is in lb-23; C-R4 is lb-26; C-R5, A-R2 and A-R3 were closed by loop 7; A-R4 is pack content for the GM (the item map).

## Docs to update (at absorption)

07 (lb-2's kinds over loop 7's parts; `startsOn`, `tags` and the 19-word list, the Area shape with `mode`, `canJoin`, `routes[].added` and the GM check, `givenAt`, ⚑ 13's fields, the printed sheet's `home: "pack"`; lb-18's place words and format version; lb-8's one home by docs-sync, with lb-10's two field names), 06 (the Optional rules list: chapters, "Always on", follow-ups at one indent, two-way pick-one, the toolkit row's ⓘ), 05 (Optional rules for a setting; Update at scale), 04 (a part's `startsOn`; the place types), 08 (the appendix's placements; spec 7b-E), 11 (the new G-rows above and one for [Secret Roll]; G-116, G-122, G-127, G-134, G-135 marked with lb-23 now), 10 (nothing held loop 7b). The 09 lines are written (30 Nov, sitting A).
