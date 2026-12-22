# Intent: supplement packs, taken in well

Author: Francis · Date: 2026-11-30 · Status: done (pull requests 330, 393, 400); accepted

## Problem
A supplement (a pack that is not a setting: the zine, and others like it) carries three different kinds of content, but the pack format and the app treat it mostly as one heap of options. Building and checking such a pack is slow and error-prone: the Pack Creator's pain list (30 Nov) has 36 items: 15 in the format, 10 in the tooling, 6 in the import, 5 in the review. A new issue of the zine (the seventh) is about to be added, and the pack is to be rebuilt.

Francis, 30 Nov:

> "I want to use the [zine] content (including a new, 7th issue) to help us define how supplement packs are ingested, and then I want to put the new methodology (including pain point fixes) into practice by re-generating a new version of the [zine] pack."

## Outcome
A GM attaches a supplement to a campaign and switches on exactly what the table uses, in a few taps, grouped so the list reads at a glance. The Pack Creator builds a supplement in one known shape, and the checker and importer catch its mistakes before a GM sees them.

## The three kinds of content (Francis's model)
- **Optional rules.** Rule sets added to the setting's rules. Rules of the same category sit together, nested. Some categories are **pick one** (like encumbrance: the setting's default or one of the supplement's). Some are a **list to pick from**, one by one (new classes, new races).
- **GM toolkit.** Things to fill the world: monsters, items, spells, places, tables, generators, advice. In this loop: **allow in the campaign, yes or no**. What else the app does with them is a later expansion (below).
- **Adventure modules.** Areas and places to explore: **allow in the campaign, yes or no**. A module may carry its own optional rules and toolkit material, meant for its own scope.

## Touches
- The pack format (07): a supplement's **preferred setting** (it may run with several, or none, but names one by default); each piece's kind; nested option groups; pick-one groups.
- The checker, the importer and the Update path: the pain list's items, as ruled.
- The GM's campaign set-up: where a supplement's switches are shown and set. Visible: mockups first.

## Constraints
- Two loops (Francis, 30 Nov, "Two loops"): **this loop** builds the method (format, tooling, import, the GM's switches). **The next** puts it into practice: the Pack Creator rebuilds the zine pack, all seven issues, under the new method, and the checker passes it.
- A later **GM toolkit expansion** goes on the roadmap. This loop's sitting must say what it should hold: ideas for how the material is used, and the functions it needs (Francis: "we need to be clear about what should be included in that later GM toolkit expansion").
- Replacing the current zine pack (Francis's question 3; checked in the code, 30 Nov). Characters store only the content's id. Update replaces the pack in place: an entry with the same id carries on, an entry left out is deleted, and nothing checks who used it or moves them over. For a campaign with characters and no session, a dropped or renamed id means:
  - class or race: its name and its figures vanish from the sheet, silently (no test covers it);
  - spell: shown as its raw id;
  - background (trait list): shown as its raw id;
  - patron: shown as "(pack not attached)", and the character is asked to choose again;
  - a rule choice: falls back to the option's default.
  Items and statuses survive (they keep a copy). Installed as a second pack beside the old one, the same ids clash and one copy wins without a word.
  So the rebuild keeps every id the current pack uses. Whether the format gets a "renamed from" field, and whether Update names the characters a removed id touches, are pain-list candidates for this loop.
- Rules the app does not yet run are not built here, but the sitting lists them for the roadmap: each rule the supplement carries that the app cannot yet play, with a recommendation for when (which later loop) and how (Francis: "I want it clear on the roadmap what rules need to be implemented with recommendations for when and how").
- No game IP in the repository: "the zine" and invented examples only. Francis's audit of the seven issues, which names the articles, stays in the private notes.
- Prime directive: calm screens; a long list of switches is grouped and folded.

## Out of scope
- The GM toolkit expansion itself (generators, procedural use, advice in play).
- Any new rule content; only how content is shaped, taken in and switched on.

## Answered on the draft (Francis, 30 Nov)
- Where a supplement's switches live: **both**, the campaign's Rules tab and a step of campaign set-up.
- A supplement's switches start **off** when it is attached.
- An adventure module: when it is loaded, **all its content is on** by default, its own rules included.
- A character made with a piece that is later switched off: **flagged** to the GM. This holds for every kind.
- The "one random tome at the start" for arcane casters: **not this loop**; the magic loop, after these two.
- The pain list: **all 36 items are in this loop** (Francis: "let's include the full pain list"). The items that change only the Pack Creator's scripts are built as technical work inside it.

## Open questions
- None from the draft. The sitting may split the loop's spec into parts if it is too large for one.

Francis, 30 Nov, on the draft and its answers: "yes".
