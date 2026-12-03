---
status: pending
milestone: Loop 7, sitting A (intent `docs/intents/2026-11-30-supplement-packs.md`, accepted 2026-11-30): supplement packs, taken in well
absorbed-into: `docs/09-decisions-log.md` (the [packs], [ui] and [process] lines of 2026-11-30); mockup page `docs/design/mockups/december/56-a-supplement-in-a-campaign.html` (redrawn 30 Nov, approved 2026-11-30 with sp-22 and sp-23). 04 to 07 and 11 wait for the three specs (`/to-spec`)
supersedes: nothing. ⚑ 7 went A: pt-13 stands (a switched-off patron hidden from the player, its value kept), the GM's flag added beside it
---

# Loop 7: supplement packs, taken in well (sitting A, 2026-11-30)

Prepared by the designer as a studio worker from the driver's brief; **ruled by Francis at sitting A, 30 Nov**, in the driver's chat ("Ruled at sitting A" below). The ⚑ sections after it are kept as he read them, options and leans, for the record. Read on `main` at c69c1f0d. Every example is invented; the supplement is called "the zine" (`zine-compendium`), and its articles are named only by kind of rule.

**Mockup:** `docs/design/mockups/december/56-a-supplement-in-a-campaign.html` (frames 56-1 to 56-7, light and dark). Redrawn once, 30 Nov, with every finding of the independent critique (Francis: "all"); each is marked on the page with the frame it was done in. **Approved 2026-11-30** by Francis from the new pictures, with two fixes (sp-22, sp-23): "Approve page 56, with the S7 token fix AND making these drop-down menus have the same width". The equal widths are drawn (frames 56-1, 56-2's toast, 56-6); the token fix is not drawn, spec C applies it.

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

## Ruled at sitting A (Francis, 30 Nov, the driver's chat)

| # | Ruling | His words |
|---|---|---|
| sp-8 | ⚑ 1 A: a pack says each piece's kind with a top-level **`parts`** list (`id`, `name`, `kind`: rules, toolkit or adventure, optional `group`, `blurb`, `notes`, `source`); any entry carries `part`; a toolkit or adventure part's entries exist in the campaign only while it is allowed; a pack without `parts` reads as today | "1" (read as the first option; the driver said so) |
| sp-9 | ⚑ 2 A: **`meta.prefers`** names the setting a supplement was written for, beside `meta.requires` (still a hard need); it only words: "Written for <setting>", and on another setting "Written for <setting>; some rules may not fit", nothing blocked | "a", after asking how `requires` works |
| sp-10 | ⚑ 3 A: **`groups`** with `parentId` and `mode` (pick one, pick many), **two levels at most**; a pick-one is one option whose first choice is the setting's own (by its name on screen, C10), with the setting's `ruleKey` where it has one (tf-1's card); `extends` stays; `category` reads as a group with no id. On screen: on set-up the kind folds start open, one indent at most, the timing said once on the topic's line, and a kind with two topics or fewer shows them as plain headings (findings C2, C3) | "a"; findings "all" |
| sp-11 | ⚑ 4 A: a list of new classes or kindreds is **a pick-many group**: one row, "0 of 16 allowed ▾", opening the choices' pop-up in its pick-many variant, a Switch per entry, Allow all and Allow none at its head; a switch saves at once and closing the pop-up shows one toast, "Allowed 3 kin-classes." with Undo (C4); the campaign keeps the allowed ids; creation offers only those | "a"; findings "all" |
| sp-12 | ⚑ 5 A: **one allow Switch per toolkit or adventure part**, under "GM toolkit" and "Adventures"; off, its things are offered nowhere and stay readable in the library, "Not in this campaign"; allowed ones always show, the rest fold ("28 more, none allowed", C9) | "a"; findings "all" |
| sp-13 | ⚑ 6 A: an adventure's own rules sit under its row while it is on, each with its own Switch (on by sp-4), each saying "From <adventure>", campaign-wide; limiting them to its places waits for M8b | "a, but we should be using the toggle switch that is our design standard for when there are two options" |
| sp-14 | **The Switch for every two-state choice, app-wide** (ds-1c; its bare variant where the row has its own ⓘ): the supplement's rules, allow rows and pick lists, **and the built Optional rules list's on/off rows** (today segments, `ruleRows.tsx`), changed in spec C; the segmented control stays for three choices or more (critique C1, S1, settled) | ⚑ 6's words above; "a" to the app-wide question |
| sp-15 | ⚑ 7 A: the GM's flag in three places, GM only: a Warning line on the GM's character card, its own 44 px row opening the pop-up ("Uses Ash-kin, off in this campaign"); the same at the top of the GM's view of the sheet; on the piece's own row, "Used by 2 characters". Switching off is a toast, "Switched off Ash-kin. Wren and Pell use it." with Undo, no confirm; the pop-up's one button, "Turn Ash-kin back on". The player sees nothing new; pt-13 stands | "a. for all of these mockups get an impeccable critique and make sure they conform to our design and formatting standards" |
| sp-16 | ⚑ 8, all twelve A: F3 (a patch may add a section, objects only, the checker names each); F4 (`replaces: [old ids]` on any entry, Update carries characters over); F4/I3 (the Update preview names each character a renamed or removed id changes, a removed entry stays on the sheet by name, marked Off); F5 (`opensAfter` on a route); F6 (a `fly` way, `requires` on a way); F7 (`rows[].treasure`); F8 (`valueOf: each or lot`, default lot); F11 (`die` per skill); F12 (**build G-70 now, with its migration**, test project first); F14 (`meta.credits`, GM-only `provenance`); F15 (map keys as data; **its screen needs its own mockup later**, spec A holds the data only); F1 (a held thing carries the treasure row's `gmOnly` parts) | "all twelve a" |
| sp-17 | ⚑ 9 C: **no trial copy**. I3 is answered by the Update preview's names (sp-16, F4/I3) and Undo; page 56's trial button is gone | "c" |
| sp-18 | ⚑ 10 A: the Pack Creator sees its pack in the app through **an account on the test project only**, a standing "Pack bench" campaign, a script that imports through the app's own import and saves a picture per screen; its password in the private notes | "a" |
| sp-19 | **Three specs, D folded into A** (the split below) | "fold d into a i mean" |
| sp-20 | **Loop 8 carries one more ticket: the pack-creation method as one skill** (lp-12's "becomes one skill later"), written at the **end** of loop 8 from what the zine's rebuild actually did: a pack's shape, the tools, the checks, the review. Its proof: the next supplement is built from the skill alone. Not before loop 8, because loop 7 changes the format and the tooling | "add that ticket to loop 8's plan" |
| sp-21 | Page 56: **every finding of the independent critique taken** (C2 to C10, S2 to S12; C1 and S1 by sp-14; S5 moot once #290's rule 12 lands), redrawn once, then shown for approval | "all" |
| sp-22 | **S7, the dark pop-up's control edge raised to at least 3:1** (now 2.97:1, `--control` on `--popup`) by a **token change**, so it also changes every built dark pop-up, not page 56 alone; which token moves (a lighter dark `--control`, or a pop-up's own control edge) is the spec's to measure against every surface it sits on, light mode untouched. Built as **a small item in spec C** | "with the S7 token fix" |
| sp-23 | **Pick-list buttons in one group share one width**, the widest one's ("0 of 5 allowed ▾" as wide as "0 of 16 allowed ▾"), on a tablet beside the words and on a phone under them. A rule for the part (the pick list's row, 06 Components, applied by spec C): a group of these buttons is one column, its width the widest label's | "making these drop-down menus have the same width" |

**sp-20 superseded (2026-12-03):** by 7c-12 (b), `loop7c-pack-creation-skill-2026-12-03.md`. The skill is written in loop 7c, before loop 8, not at loop 8's end; its proof carries: loop 8 is built from the skill alone, and what the skill lacked is a retro fix. The order line below ("Loop 8's last ticket is the pack-creation skill") is superseded with it.

**The token question (S7), ruled by sp-22 at the approval:** a secondary button's edge (`--control`, #756B5A) on the dark pop-up (`--popup`, #28231D) is **2.97:1**, under the 3:1 a control edge needs. The built pop-ups share it (`.button-secondary` draws `--control` over `--sheet`, inside `--popup`), so it is app-wide, not page 56's: Page 56 keeps the built token in its drawing; spec C changes the token.

## What is already in force (the gather sheet, short)

The Optional rules list (06 Components; lr-6, lr-7, tf-1 to tf-5, rc-fold, A1, A8, ex-7) draws one folded group per pack, rows with a segmented control for up to three short choices, a `ruleKey` card for rival rules across packs, an option another pack `extends` as one row, add-ons (`requires`) once their parent is chosen, presets first, `manual` rules as "Run by hand ›". Any entry may carry `option` and `byOption`; patches never touch a list (of-1 to of-14). `meta.replaces` works for a whole pack only (07). A switched-off patron is hidden everywhere and kept (pt-13). Optional rules are off unless the book recommends (09, 2026-11-03).

What this loop adds is a **layer above the option**: the article's worth of content (a "part"), its kind, its nesting, and the allow switch for toolkit and module parts. The ⚑ below are about that layer.

## The ⚑ as put to Francis (ruled above)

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

## The split into specs (ruled: three, sp-19)

One spec would hold the format, the tooling, the import path and a new screen: too many tickets for one integration branch, and the screen waits on mockup approval while the format need not. Francis folded the adventure shapes (the draft's D) into A.

| Spec | Holds | Visible? | Rough size |
|---|---|---|---|
| **A · supplement format, checker and adventure shapes** | `parts`, `prefers`, `groups` and pick lists in 07 and the readers; F2 to F4, F7, F8, F9 to F14; the checker's stack and diff (T2 to T5, T7, T9); R3's line per field; and the adventure shapes: F1's rest, F5, F6, F15 (data only), I5 (format 3 imported as itself); G-70's build and migration (F12) | No: data and logic only. F15's screen needs its own mockup, later | 7 to 10 tickets |
| **B · import and update** | Update reads entry `replaces` and names the characters changed (frame 56-5); Update all from a folder in `requires` order (I2); grouped import notes (I4); bundles tried (I6); the bench account (I1). No trial copy (sp-17) | Yes: 56-5 | 4 to 5 tickets |
| **C · the GM's switches** | The supplement's group on the Rules tab and set-up step 3; allow rows; the pick list and its toast; an adventure's own rules; the GM's flag (card, sheet, pop-up); **the Switch for the built Optional rules list's on/off rows** (sp-14) | Yes: 56-1 to 56-4, 56-6 | 5 to 7 tickets |

**Order:** A first (B and C read its fields), then B and C side by side (they share no screen; both touch the library reader, so B's reader ticket lands first). A is the largest branch; its adventure-shape tickets come last in it and may trail. **Loop 8** (the zine's rebuild, all seven issues, every id kept) needs A and B; it can start before C finishes. **Loop 8's last ticket** is the pack-creation skill (sp-20), written from what the rebuild did.

## The 36 pain items mapped

| Item | Where (after sp-19: D's items now under A) |
|---|---|
| F1 | A (the slice is built, G-228) |
| F2 | Built (G-237, plf-11); A's checker notes a class ability under an option |
| F3, F4 (format) | A |
| F4 (Update) | B |
| F5, F6, F15 | A (F15 data only; its screen needs its own mockup) |
| F7, F8 | A (format and checker; the hand-out reads them, in A's adventure-shape tickets) |
| F9 | Built (G-233); A's checker warns on a unit that isn't a countable word |
| F10 | Ruled (G-236, plf-4 to plf-9); A checks it is read, and builds what isn't |
| F11, F12, F14 | A |
| F13 | Built (G-212); A's checker warns on a code `meta.sourceTitles` doesn't name |
| T1, T6, T8, T10 | Technical, the Pack Creator's scripts (and the converter skill's notes) |
| T2, T3, T4, T5, T7, T9 | Technical, in A (the checker lives in the repository) |
| I1, I2, I4, I6 | B (I1 technical, on the test project) |
| I3 | Answered by sp-17: no trial copy; the Update preview's names (B) and Undo |
| I5 | A |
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

## Docs to update

07 (parts, prefers, groups, pick lists, entry `replaces`, the F-fields), 06 (Optional rules list: the supplement's group, the allow row, the pick list variant of the choices' pop-up, the Warning line on the GM's character card; the Update preview's names; sp-22's token, sp-23's one width for a group of pick buttons, both by spec C), 05 (Optional rules grouped; Update pack), 04 (a campaign's allowed parts and ids), 08 (the GM toolkit expansion after M8b; appendix (b)'s placements), 11 (new G-rows for F4, F11, F14, and the rules of appendix (b) without one), 10 (nothing to remove: no 10 item covered this), with the three specs; done now: 09 lines:

- 2026-11-30 — [packs] Supplement packs carry three kinds (optional rules, GM toolkit, adventure modules); switches on the Rules tab and in set-up, off when attached, an adventure all on; a character using a switched-off piece flagged to the GM; all 36 pain items in loop 7 (sp-1 to sp-7, `design/rulings/loop7-supplement-packs-2026-11-30.md`) — Francis's intent of 30 Nov
- 2026-11-30 — [packs] Sitting A, loop 7 (sp-8 to sp-12): a pack says each piece's kind in a top-level `parts` list; `meta.prefers` names the setting it was written for (words only, nothing blocked); `groups` nest two levels at most, pick one or pick many, a pick-one's first choice the setting's own; new classes and kindreds are pick-many lists (a Switch per entry, one toast on close); one allow Switch per toolkit or adventure part, allowed ones always shown — Francis, sitting A; every reader keeps its arrays, and the screen reuses the built list
- 2026-11-30 — [packs] Sitting A, loop 7 (sp-13, sp-15): an adventure's own rules sit under it while it is on, each "From <adventure>", campaign-wide; the GM's flag on a character using a switched-off piece shows on the card, the sheet's top and the piece's row, GM only, switch-off a toast with Undo, pt-13 standing — Francis, sitting A; the player can do nothing about it, and a toast alone is forgotten
- 2026-11-30 — [packs] Sitting A, loop 7 (sp-16): ⚑ 8's twelve format items all A (F1, F3 to F8, F11, F12 building G-70 with its migration, F14, F15 as data with its screen's mockup later); the Update preview names each character a renamed or removed id changes, a removed entry staying on the sheet marked Off — Francis, sitting A ("all twelve a")
- 2026-11-30 — [packs] Sitting A, loop 7 (sp-17, sp-18): no trial copy before an Update (I3 answered by the preview's names and Undo); the Pack Creator sees its pack through a test-project account with a "Pack bench" campaign — Francis, sitting A; a trial copy needs two versions of a pack in one library
- 2026-11-30 — [ui] Sitting A, loop 7 (sp-14): the Switch (ds-1c) for every two-state choice, app-wide, the built Optional rules list's on/off rows included (spec C); segments stay for three choices or more — Francis, sitting A ("we should be using the toggle switch that is our design standard"); page 56 redrawn with every critique finding (sp-21)
- 2026-11-30 — [process] Sitting A, loop 7 (sp-19): loop 7 is three specs, A format, checker and adventure shapes (the draft's D folded in), B import and update, C the GM's switches; A first, then B and C side by side — Francis, sitting A ("fold d into a"); one fewer sitting
- 2026-11-30 — [process] Sitting A, loop 7 (sp-20): loop 8 ends with one more ticket, the pack-creation method as one skill (lp-12), written from what the zine's rebuild did (a pack's shape, the tools, the checks, the review); its proof, the next supplement built from the skill alone — Francis ("add that ticket to loop 8's plan"); loop 7 changes the format and tooling first
- 2026-11-30 — [ui] Page 56 approved, loop 7 (sp-22, sp-23): the dark pop-up's control edge raised to at least 3:1 by a token change, every built dark pop-up with it (a small item in spec C); the pick-list buttons in one group share one width, the widest one's — Francis approving page 56; 2.97:1 fails a control edge's 3:1, and ragged buttons read as different controls
