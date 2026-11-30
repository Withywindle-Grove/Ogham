---
status: pending
milestone: Loop 7, sitting A (intent `docs/intents/2026-11-30-supplement-packs.md`, accepted 2026-11-30): supplement packs, taken in well
absorbed-into: nothing yet
supersedes: nothing yet. If ⚑ 7 goes A, sp-4's flag sits beside pt-13 (a switched-off patron hidden, its value kept); if B, pt-13 is superseded for patrons
---

# Loop 7: supplement packs, taken in well (sitting A, draft of 2026-11-30)

A draft for sitting A, prepared by the designer as a studio worker from the driver's brief. **Nothing here is ruled except sp-1 to sp-7**, which are Francis's answers on the intent's draft (30 Nov), recorded as he gave them. Every ⚑ is his to rule, one at a time; each carries options and a lean. Read on `main` at c69c1f0d. Every example is invented; the supplement is called "the zine" (`zine-compendium`), and its articles are named only by kind of rule.

**Mockup:** `docs/design/mockups/december/56-a-supplement-in-a-campaign.html` (frames 56-1 to 56-7, light and dark; the critique's findings are on the page). Not yet approved.

## Ruled (from the intent, Francis, 30 Nov)

| # | Ruling | His words |
|---|---|---|
| sp-1 | A supplement carries **three kinds** of content: **optional rules** (added to the setting's rules; same-category rules sit together, nested; some categories are pick one, some a list to pick from one by one), **GM toolkit** (things to fill the world: allow in the campaign, yes or no) and **adventure modules** (places to explore: allow, yes or no; a module may carry its own rules and toolkit) | The intent, "yes" |
| sp-2 | A supplement's switches live in **both** places: the campaign's Rules tab and a step of campaign set-up | "both" |
| sp-3 | A supplement's switches start **off** when it is attached | "off" |
| sp-4 | An adventure module, once loaded, has **all its content on** by default, its own rules included | The intent, "yes" |
| sp-5 | A character made with a piece later switched off is **flagged to the GM**, for every kind | The intent, "yes" |
| sp-6 | The "one random tome at the start" for arcane casters is **not this loop**: the magic loop, after these two | The intent, "yes" |
| sp-7 | **All 36 pain-list items are in this loop**; those that change only the Pack Creator's scripts are built as technical work inside it. Two loops: this one builds the method; the next rebuilds the zine pack, all seven issues, keeping every id it uses today | "let's include the full pain list"; "Two loops" |

## What is already in force (the gather sheet, short)

The Optional rules list (06 Components; lr-6, lr-7, tf-1 to tf-5, rc-fold, A1, A8, ex-7) draws one folded group per pack, rows with a segmented control for up to three short choices, a `ruleKey` card for rival rules across packs, an option another pack `extends` as one row, add-ons (`requires`) once their parent is chosen, presets first, `manual` rules as "Run by hand ›". Any entry may carry `option` and `byOption`; patches never touch a list (of-1 to of-14). `meta.replaces` works for a whole pack only (07). A switched-off patron is hidden everywhere and kept (pt-13). Optional rules are off unless the book recommends (09, 2026-11-03).

What this loop adds is a **layer above the option**: the article's worth of content (a "part"), its kind, its nesting, and the allow switch for toolkit and module parts. The ⚑ below are about that layer.

## The ⚑

### ⚑ 1 · How a pack says each piece's kind

| | Option | Cost |
|---|---|---|
| **A** | A top-level **`parts: [{ id, name, kind: "rules" \| "toolkit" \| "adventure", group?, blurb?, notes?, source? }]`**; any entry carries `part: "<id>"`. An entry in a toolkit or adventure part exists in the campaign only while that part is allowed (the app reads it as `option`). An optional rule's `option` lists its `part` too, for the grouping | One field per entry; importer and checker read it; nothing moves |
| B | Three top-level blocks, `optionalRules`, `toolkit`, `adventures`, each holding its own `items`, `statBlocks`, … | Every reader learns three new homes; the zine's build splits every array |
| C | One pack per kind (the zine as three packs that require each other) | No format change; three packs to attach, update and keep in step; the GM sees three groups |

**Lean A.** It keeps every kind's array where the readers already look, makes the allow switch the app's own (the Pack Creator writes no option for it), and a pack without `parts` reads as today.

### ⚑ 2 · The preferred setting

| | Option |
|---|---|
| **A** | **`meta.prefers: "<pack id>"`** beside `meta.requires`. `requires` stays a hard need (the ▲ line of 13 Nov); `prefers` only words: on New campaign and in the library, "Written for <setting>". Attached to another setting, one quiet line, "Written for <setting>; some rules may not fit", and nothing blocked |
| B | `meta.requires` entries with `preferred: true`, the rest optional | One field doing two jobs; a supplement that runs anywhere still "requires" |
| C | No field: the pack's notes say it | The app can't sort or say it |

**Lean A.** A supplement that needs nothing keeps `requires` empty and still names its home.

### ⚑ 3 · Nested groups, against today's `ruleKey` and `extends`

| | Option |
|---|---|
| **A** | **`groups: [{ id, name, parentId?, mode?: "pickOne" \| "pickMany" }]`**, at most **two levels** (a heading, then a rule set); an option, a part or a pick list names its `group`. **A pick-one group is one option** with the setting's way as its first choice ("The setting's way · Tiring casting · Wild casting"); when the setting has its own option for the topic, the supplement's carries the same **`ruleKey`** and the list shows today's rule card (tf-1). `extends` stays for adding choices to one existing option. `category` becomes a group with no id (read as before) |
| B | `category` takes a path ("Magic / Casting"), display only; pick-one stays ruleKey alone | Least build; can't say "pick many" |
| C | Deep nesting, any depth | Calm screens lose: three folds to reach a switch |

**Lean A.** It adds only the nesting and the pick list; every pick-one rule is already expressible today, and the screen reuses the built card.

### ⚑ 4 · The per-entry list (new classes, new kindreds)

| | Option |
|---|---|
| **A** | **A pick-many group** (`mode: "pickMany"`, `of: "classes" \| "races"`, with the entries naming the group): one row, "New classes · 0 of 16 allowed ›", opening a list of checks (frame 56-2), **All** and **None** at its head, each entry's ⓘ its blurb; the campaign keeps the allowed ids. Creation offers only allowed ones |
| B | One On/Off option per class or kindred | 16 rows in a fold; the zine has three such lists (5, 12 and 16) |
| C | The whole list on or off; exceptions in the setting-rules browser | One switch; the per-entry wish (sp-1) is lost |

**Lean A.**

### ⚑ 5 · "Allow in the campaign" for toolkit and module parts

| | Option |
|---|---|
| **A** | **One Off / On row per part** (an article's creatures, a module), in two folds under the supplement, "GM toolkit" and "Adventures", each row saying what it holds ("8 creatures · 1 table"). **Off:** the part's things are offered nowhere (Add foe, Add item, the shop, encounter tables, creation), and stay readable in the library marked "Not in this campaign". **On:** offered as the setting's own |
| B | One switch for the whole toolkit, one per module | Fewer rows; the zine's 30-odd toolkit parts can't be chosen apart |
| C | Per entry | 400 switches |

**Lean A.** The off part stays readable so a GM can read before allowing.

### ⚑ 6 · A module's own rules

sp-4 turns everything in a module on. Open is how its rules show.

| | Option |
|---|---|
| **A** | **Nested under the module's row**, shown only while the module is on, each with its own switch (on by sp-4), saying "From <module>"; they hold campaign-wide. Limiting them to the module's own places waits for M8b's places (later) |
| B | Limited to the module's places now | Needs the party's place, which only M8b's adventures have |

**Lean A.**

### ⚑ 7 · The GM's flag on a character using a switched-off piece (sp-5)

| | Option |
|---|---|
| **A** | **Three places, GM only:** a Warning line on the character's card in the GM's characters list ("Uses Ash-kin, off in this campaign"); the same line at the top of the GM's view of the sheet; and on the switch's own row, "Used by 2 characters". Switching off is a toast with Undo naming them ("Ash-kin is off. Wren and Pell use it · Undo"), no confirm. The character keeps everything; the player sees nothing new. **pt-13 stands:** a patron whose option is off is still hidden from the player, and the GM's flag is added |
| B | As A, and the player sees the line too | The player can do nothing about it |
| C | Only the toast at switch-off | Forgotten by the next session |

**Lean A.** A tap on the line opens a pop-up: what is off, since when, and one button, "Turn <piece> back on" (Undo after).

### ⚑ 8 · The format pain items that need a design choice

One row each; the rest of the 36 are mapped below. Each lean is the Pack Creator's proposal unless it says otherwise.

| Item | Question | Options · **lean** |
|---|---|---|
| F3 | May a patch add a section another pack's entry lacks? | A: yes, objects only, `pack:check` names each (pf-19's "set creates keys", widened to a section) · B: no, the rule stays text. **A** |
| F4 | Renaming an entry | A: **`replaces: [old ids]` on any entry**; Update carries characters and places over, its preview says "Renamed" · B: no field; ids never change (sp-7 keeps them for the rebuild anyway). **A** (frame 56-5) |
| F4 / I3 | What Update says about a removed id | A: **the preview lists each character a removed or renamed id touches, by name and by what they lose** (frame 56-5); a removed entry a character carries stays on the sheet by name, "Off" (as a patch's removed entry, of-14), instead of vanishing; Update stays one step with Undo · B: Update refuses while a character uses a removed id. **A** |
| F5 | A route that opens after a visit | A: `opensAfter: <place id>` on a route · B: text. **A**, built with M8b's routes (spec D) |
| F6 | Flying, and ways limited to the able | A: a `fly` way and `requires: "<word>"` on a way, the GM's call shown as text · B: text. **A**, spec D |
| F7 | A table row that holds treasure | A: `rows[].treasure` in the hoard's shape · B: a loose item linked by words. **A** |
| F8 | A treasure row's worth, each or lot | A: `valueOf: "each" \| "lot"`, default lot · B: text. **A** |
| F11 | One skill on another die inside a percentage class | A: `die` per skill, shown as the skill's own chance · B: words ("N-in-6") as today. **A**, if the creation and Player screens need no new space (they show the chance already) |
| F12 | One field of an item hidden | A: build G-70 (ruled 2026-11-02) now, its migration on the test project first · B: the checker refuses `fields.X` in `gmOnly`. **A** |
| F14 | Provenance kept out of player text | A: `meta.credits` for the pack, and a GM-only `provenance` on any entry · B: the pack's notes only. **A** |
| F15 | A players' map without its keys | A: keys as data (`images[].keys: [{ n, x, y, label, players: true \| false }]`), drawn over the picture · B: two pictures by hand. **A**, spec D; its screen needs its own mockup |
| F1 | The rest of a held item's hidden piece (the slice is built: `npcs[].holds`) | A: a held thing carries the treasure row's `gmOnly` parts · B: as built. **A**, spec D |

### ⚑ 9 · I3, a trial copy before an Update reaches every campaign

| | Option |
|---|---|
| **A** | **Try it in one campaign first:** the Update preview's second button imports the new version as a trial copy attached to **one** campaign the GM picks (a test campaign); the others keep the old one. On that campaign's Setting rules: "Trial: 0.8 · Use everywhere · Drop the trial". Use everywhere runs today's Update |
| B | Each campaign pins a version and takes updates when its GM says | Versions per campaign: a data change across the library |
| C | No trial: the preview's names (⚑ 8, F4/I3) and Undo are enough | No safe trial |

**Lean A.** Costs a library change (two versions of one pack, one of them bound to one campaign); smaller than B.

### ⚑ 10 · I1, the Pack Creator sees its pack in the app

| | Option |
|---|---|
| **A** | **An account on the test project only**, with one standing campaign ("Pack bench"), a character per class; a script signs in, imports through the app's own import, and saves a picture per screen per ship. Its password lives in the private notes, never in the repository |
| B | The Pack Creator joins Francis's real campaign | Reaches the main project |
| C | A headless import check, no pictures | Misses what the screen shows |

**Lean A.**

## The split into specs (lean)

One spec would hold the format, the tooling, the import path and a new screen: too many tickets for one integration branch, and the screen waits on mockup approval while the format need not.

| Spec | Holds | Visible? | Rough size |
|---|---|---|---|
| **A · supplement format and checker** | `parts`, `prefers`, `groups` and pick lists in 07 and the readers; F2 to F4, F7, F8, F9 to F14; the checker's stack and diff (T2 to T5, T7, T9); R3's line per field | No (data and logic only) | 5 to 7 tickets |
| **B · import and update** | Update reads entry `replaces`, names the characters touched (frame 56-5); the trial copy (I3); Update all from a folder in `requires` order (I2); grouped import notes (I4); bundles tried (I6); the bench account (I1) | Yes: 56-5 | 4 to 6 tickets |
| **C · the GM's switches** | The supplement's group on the Rules tab and set-up step 3; allow rows; the pick list; a module's own rules; the GM's flag | Yes: 56-1 to 56-4, 56-6 | 4 to 6 tickets |
| **D · adventure shapes** | F1's rest, F5, F6, F15; I5 (format 3 imported as itself) | F15's screen needs its own mockup | 3 to 4 tickets; may trail into loop 8 |

**Order:** A first (B and C read its fields), then B and C side by side (they share no screen; both touch the library reader, so B's reader ticket lands first), D last. Loop 8 (the zine's rebuild) needs A and B; it can start before C and D finish, since the switches only show what the format holds.

**Lean: four specs, as above.** Option: fold D into A (one fewer sitting, one larger branch).

## The 36 pain items mapped

| Item | Where |
|---|---|
| F1 | D (the slice is built, G-228) |
| F2 | Built (G-237, plf-11); A's checker notes a class ability under an option |
| F3, F4 (format) | A |
| F4 (Update) | B |
| F5, F6, F15 | D |
| F7, F8 | A (format and checker); the hand-out reads them in D |
| F9 | Built (G-233); A's checker warns on a unit that isn't a countable word |
| F10 | Ruled (G-236, plf-4 to plf-9); A checks it is read, and builds what isn't |
| F11, F12, F14 | A |
| F13 | Built (G-212); A's checker warns on a code `meta.sourceTitles` doesn't name |
| T1, T6, T8, T10 | Technical, the Pack Creator's scripts (and the converter skill's notes) |
| T2, T3, T4, T5, T7, T9 | Technical, in A (the checker lives in the repository) |
| I1, I2, I3, I4, I6 | B (I1 technical, on the test project) |
| I5 | D |
| R1, R2, R4, R5 | Technical, the Pack Creator's scripts (R5 uses T3's diff) |
| R3 | A (a line per field in 07) |

## Appendix (a) · The later GM toolkit expansion

What this loop leaves: toolkit parts are allowed or not. What a later loop could make of them, and what each needs. Ordered by how often a table would use it.

| Use at the table | What the app needs |
|---|---|
| Allowed creatures in Add foe and in the region's encounter tables | Add foe reads allowed parts (built shape); "Add to an encounter table" from a creature, a homebrew patch on the table |
| Allowed things for sale or found: weapons, potions, garments, talismans | The shop and treasure hand-out read allowed parts; a "found" item hidden until handed (as uncommon spells, us-1) |
| Allowed spells as found in play | `uncommon` on a part's spells; the GM gives one (M7's learn-in-play) |
| Generators: roll a chain of tables (a sword's traits, a potion's look and taste, a creature built from parts) | A table row that opens a sub-table (G-42, ruled) rolled in one tap, the results kept as a note or turned into an item |
| Drop-in places: an inn with its games, a shrine | Locations in rules packs (G-58, ruled); dropped into a session from the prep space |
| Advice for the GM (adjudicating traps, rulings) | GM reference panels (built); a part's panels shown only while allowed |
| Mounts, retainers and town services | M9's hirelings and the town's services read allowed parts |
| A toolkit shelf: browse what's allowed by kind and tag | Tags on parts (Francis: tags not final), a search across allowed parts, pins for the next session's prep |

**Recommendation:** its own intent and sitting **after M8b** (the prep space and places), built in slices: creatures and things first (they reuse built screens), generators next, the shelf last.

## Appendix (b) · Rules the zine carries that the app does not yet run

Kinds of rule, in neutral words. "Runs" means the format holds it and the app plays it today; the rest, a recommendation for when and how.

| Kind of rule | Today | When · how |
|---|---|---|
| New classes and kindreds, kin-classes | Runs | This loop's pick lists (⚑ 4) |
| A thief's skills on a d6 raised by points | Runs (G-66) | — |
| A class allowed a light armour by tier | Runs (G-65) | — |
| Quick starting kits | Runs | — |
| Patrons and expanded cleric creation | Runs (pt-9) | — |
| Combat talents for fighters, picked by level | Likely runs as a level-up pick (as fae-woodland's, pk-10) | Loop 8 confirms on the rebuild; else a level-up pick ticket |
| A gunpowder-style weapon family: reload time, misfire on a low roll; an armour-piercing add-on | Text | **After M6's engine**: a weapon's `reload` and `misfire` read by the fight screen; armour-piercing as a modifier behind an option |
| Ray weapons with charges, a stun setting | Charges run; stun is text | **M6 follow-up**, with the non-lethal marker (06, HP bar) |
| Item-count encumbrance, with a strength adjustment | Format ruled (G-67) | **R2**, as 08 says; a pick-one with the setting's load method (⚑ 3) |
| Special materials on a base item | Format ruled (G-51) | **R2**: picked at hand-out |
| Treasure-share XP | Ruled (G-56) | **M7**: Award XP "as the treasure was split" |
| Valuing and haggling over goods | Text | **A town follow-up loop** after town-ask-buy: an asked price with a haggle roll |
| Brewing potions, hiring an alchemist | Deferred (G-54) | **M9's downtime** projects (weeks and gold) |
| Cantrips and a variant reading of scrolls | Format ruled (G-49, G-63) | **The magic loop** (sp-6's): known spells beside slots |
| Spell casting variants: tiring casting, wild casting | Text | **The magic loop**: a pick-one (⚑ 3); tiring as a cost on Cast, wild as a roll on a mishap table after Cast |
| One random tome at the start for arcane casters | Not this loop (sp-6) | **The magic loop** |
| Level 0 characters and level 0 kindreds | Format ruled (G-50) | **M7** with Graduate |
| Creating characters above first level | Partly (spells learned by level at creation) | **After M7**: a creation path from level N (hit points and XP by level) |
| Roll-high ability checks | Text | **A checks loop after R1**: a check mode on the rules set, read by every ability check |
| Monster sizes, body parts with their own hit points | Format ruled (G-60, G-59) | **M6 follow-up** |
| A kindred that changes class each day | Won't fix (G-64) | Stays text |

## Docs to update, once ruled

07 (parts, prefers, groups, pick lists, entry `replaces`, the F-fields), 06 (Optional rules list: the supplement's group, the allow row, the pick list variant of the choices' pop-up, the Warning line on the GM's character card; the Update preview's names), 05 (Optional rules grouped; Update pack), 04 (a campaign's allowed parts and ids), 08 (the GM toolkit expansion after M8b; appendix (b)'s placements), 11 (new G-rows for F4, F11, F14, and the rules of appendix (b) without one), 10 (remove nothing: no 10 item covers this), 09 lines:

- 2026-11-30 — [packs] Supplement packs carry three kinds (optional rules, GM toolkit, adventure modules); switches on the Rules tab and in set-up, off when attached, a module all on; a character using a switched-off piece flagged to the GM; all 36 pain items in loop 7 (sp-1 to sp-7, `design/rulings/loop7-supplement-packs-2026-11-30.md`) — Francis's intent of 30 Nov
- 2026-11-30 — [packs] (one line per ⚑ once ruled)
