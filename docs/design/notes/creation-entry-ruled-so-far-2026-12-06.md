# Creation's entry and book format: ruled so far (2026-12-06)

Compiled for sitting A of the loop "creation entry format" (`../rulings/creation-entry-format-a-2026-12-06.md`; page `../mockups/december/70-creation-entry-format-sitting-a.html`). At the magic loop's sitting C (6 Dec), Francis compared frame 68-E1 with the built entry: "The approved looks much better than what's built." One row per ruling in force, newest word on each part, with its source. `09` is `docs/09-decisions-log.md`; `06` is `docs/06-screens-and-design.md`. A working sheet: it rules nothing.

## What 68-E1 and the build differ in

Read from the page's source (`68-magic-loop-sitting-a.html`, `traitStep`) and the built code (`EntryPanel`, `BookBody` in `src/ui/creation.tsx`; `.book-heading` in `src/ui/creation.css`; `traitHeadings` in `src/modules/characters/traitLists.ts`).

| Part | 68-E1 as drawn | Built | Why they differ |
|---|---|---|---|
| The faces | `--font-heading` and `--font-body` (EB Garamond, Atkinson Hyperlegible), but **page 68 loads no font files**: the picture shows the fallbacks, Georgia and the system's sans | Creation's book type: Bitter for words and headings (`BookType`, ts-1 to ts-3) | Page 68 drew with the app's base faces, not creation's; its own notes list "the page's fonts (system fallbacks)" as not checked |
| The name | Serif, 24 px, weight 600, its own case, in ink | Bitter 900, capitals, 24 px, in `--book-label` (`.book-heading`, cs-4, cs-41) | The drawing did not use the book format's heading |
| "In short" | Absent | A labelled line between Roll and Rules, when the entry's blurb differs from its notes (`traitHeadings`) | The drawing left it out; no ruling dropped it |
| The link ("Casts …") | `--info`, underlined | `LinkInText`: the accent, underlined (pw-5) | The drawing used the info colour; pw-5 is the app's one link |
| The source | "Fen Rules, p. 14", small and muted | "From your setting's rules: <book> p. N." (cs-4, cs-41) | The drawing shortened it |
| The foot | The Pick button alone | A hairline over the foot, then Pick (`.entry-panel__foot`) | The drawing has no rule |
| The labels | `--book-label`, regular | The same (cr-c2, kw-1) | None |
| Powers' edge | An `--info` edge, marked "the build has no edge" | None | None (a drawing mark only) |

## The entry in the book format

| Part | In force | Source |
|---|---|---|
| The format | An entry (a kindred, a class, a patron, a spell, a weapon, a kit) opens in the book format: the name as the heading, a small-capitals line, coloured labelled lines, the book's paragraphs and lead-ins, tables in the book's style, the source; an X; one button, "Pick", at the right | cs-4, Francis, "Approve your changes", 2026-11-12 (`../rulings/dec-creation-sweep-2026-11-12.md`; 09, 2026-11-12 `[ui]`) |
| Approved as built | The name as the brick heading, the small-capitals line, labelled lines with coloured labels, sub-headings with bold lead-ins, tables in the book's style, the source, "Pick" at the right; a read-only entry's quiet "Back to <entry>" at its top. Headings 24 and 20 px | cs-41, Francis, "Approve", from pictures, 2026-11-13 (`../rulings/dec-evening-2026-11-13.md`; 09, 2026-11-13 `[ui]`) |
| The heading's look | Bitter 900, capitals, `--book-label`; sub-headings Bitter 800 in `--book-subhead` | dec-10 S3 (`../../plans/dec-10-creation-sweep.md`, S3; frames creation/final 16-A2, 16-A2b, 18-C3, 20-E2, 21-F6); 06, "Entry, book format" |
| The build's parts only | A class: its blurb, Requirement, Prime requisite, Hit die, Languages, Level cap by kindred, Advantages, Disadvantages, the source. A kindred: blurb, Requirement, Languages, Advantages, Disadvantages, Open classes as chips. Never invented parts | cs-32, the lead, 2026-11-12 (`../rulings/dec-creation-sweep-built-screens-2026-11-12.md`) |
| A class's or kindred's blurb | Its opening paragraph, unlabelled (`lead`, `listEntries.ts`) | cs-32; as built |
| A trait's blurb | "In short", a labelled line, only when it differs from the notes | As built (`traitHeadings`); no ruling names it |
| A trait's row | The blurb under the name on the Option row; ⓘ opens the full notes | 06, Trait list step row (2026-11-01) |
| A trait in blocks | Set out block by block, in the book format and out | tfb-5, 2026-11-19 (09, 2026-11-19 `[ui]`) |
| A trait's powers | Under a Powers label after Rules: name, uses in words, "Casts <spell>" as a tap to the spell; listed even when Rules says it | mg-12, Francis, ⚑ 6 "A", 2026-12-05 (`../rulings/magic-loop-a-2026-12-05.md`; `../../09-new/magic-loop-a.md`); frames 68-E1, 68-E2 |
| Book tables | The filled title bar, the head row over its rule, the rows banded | ds-8 (06, "Entry, book format", variant book table) |
| A tablet pop-up | Centred, fitted to its words, 440 to 720 px, on every screen outside the Player tab; the phone's sheet from the foot | wbp-1 to wbp-3, fb7-1, fb7-4, 2026-11-30 (09, 2026-11-30 `[ui]`) |
| The same format on the Player tab | Every pop-up reachable from the Player tab takes the book's format: an entry as it is; a pop-up you act in takes the book's red heading with its own buttons; one you only read ends with "Got it" | tfb-1, tfb-2, Francis, 2026-11-19 (09, 2026-11-19 `[ui]`; 06, Player tab pop-ups) |
| The book's faces elsewhere | `BookFaces` on the GM's place page; the Scene's pieces built in the book's type | po-3, the lead, 2026-11-14 (09, 2026-11-14 `[process]`) |

## Type and colour

| Part | In force | Source |
|---|---|---|
| Folio | EB Garamond for names, section labels, key numbers and sheet titles; Atkinson Hyperlegible for body text | 06, Folio (line 11) and Fonts |
| Book text | Bitter 400, its name at 700 (`--weight-book-name`); labels Bitter regular in `--book-label`; Alegreya Sans SC for small capitals; never the app's own text | type (B), Francis, 2026-11-12 (06, Book text) |
| The book's type everywhere | Bitter with Alegreya Sans SC, "everywhere in the app at the sweep"; until then creation alone repoints the body and heading faces | ts-1 to ts-3, Francis, "I'm not sure why i wouldnt want it everywhere", 2026-11-12 (09, 2026-11-12 `[ui]`); 06, Creation in the book's type |
| Labels | Coloured at the regular weight, a label colour of their own in light mode; colour may carry a distinction alone where its mockup shows the hue taken away and the contrast is measured | cr-c1, cr-c2, 2026-11-12 (changes hard rule 7) |
| One label rule | Every label that leads a line: `--book-label` at regular weight, everywhere | kw-1, Francis, 2026-11-15 |
| The plain title | A pop-up title in ink, sentence case, the Sheet's title size (`.dialog__title--plain`) | page 32, M3f, M3j; audit fix 4 (06, GM's view as the player) |
| Links | "Link in text": underlined in the accent; a 44 px tap by an invisible box; the line's height unchanged | pw-5, Francis, "a", 2026-11-30 (09, 2026-11-30 `[ui]`; 06, Link in text) |
| The info colour | Always with ⓘ | 06, tokens (`--info`) |
| Tokens only | No raw spacing, type or colour values | hard rule 7 |

## Pop-ups and calm

| Part | In force | Source |
|---|---|---|
| An X or buttons | A bare ✕ at the top right; no Close beside it | tf-8, mc-43a, cs-27 |
| The foot | Buttons right-justified; a lone accent at the right at its own width | ft-1, 2026-11-14 |
| One accent | In a sheet, Pick is the one accent; beside the list, Next keeps it | R3-9; 06, Entry, book format |
| Calm UI | Never a disabled button; Undo over confirm; 44 px targets with 8 px between | hard rules 7 and 10; 06, Accessibility and calm |

## Not found

Frames 16-A2, 16-A2b and 18-C3 have no file under `../mockups/creation/final/`: only 20-E2 and 21-F6 are there as pictures. The words above for them come from 06 and the dec-10 plan.
