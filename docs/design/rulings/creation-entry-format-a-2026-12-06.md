---
status: pending
milestone: the creation entry format loop, sitting A (cef-1 to cef-7 ruled, Francis, sitting A, 2026-12-06; cef-8 to cef-11 and the second pass's picks, Francis, 6 Dec; page 70 approved 2026-12-06): creation's entry pop-up, one look for every entry kind and every pop-up with the book's heading
absorbed-into: none yet
supersedes: none (no ruling file is replaced). In part it changes cs-4's and cs-41's "the name as the brick heading" and dec-10 S3's sub-headings (`dec-creation-sweep-2026-11-12.md`, `dec-evening-2026-11-13.md`; 06, Entry, book format), mg-12's Powers label (`magic-loop-a-2026-12-05.md`), and reaches tfb-1's "the book's red heading" (06, Player tab pop-ups)
---

# Creation's entry format: sitting A, 6 December 2026

Francis, sitting A, 2026-12-06. At the magic loop's sitting C (6 Dec) he compared approved frame 68-E1 with the built entry: "The approved looks much better than what's built." This sitting chose one look; the draft's options are in this file's history (commit fd696001).

**Mockup:** `docs/design/mockups/december/70-creation-entry-format-sitting-a.html` (page 70), redrawn 2026-12-06 to these answers and to the second pass's picks. Tablet landscape (A0 today, A1, D1 to D4, G2), the PC (E1, no difference), the phone (F1 to F5, Claude's). **Approved:** tablet and PC (A1, D1 to D4, E1) by Francis, 2026-12-06, subject to the second pass's picks, drawn; the phone (F1 to F5) by Claude, 2026-12-06, once the second pass's 10 and 11 were drawn (Home Two's audit verdict: F1 to F5 meet the 375 px rules).

**Ruled so far before the sitting:** `docs/design/notes/creation-entry-ruled-so-far-2026-12-06.md`.

**Found first.** Page 68 loads no font files: 68-E1's picture shows Georgia and the system's sans, not the app's faces. Part of what looked better was the fallback faces; part was its spacing and width (finding 2).

## Ruled

| # | Ruling | Francis | Frames |
|---|---|---|---|
| cef-1 | The new look reaches every entry and pop-up with the book's heading: creation, the Player tab, the Magic tab, Prepare, Add item, the full sheet. One part, one look. | "A" | G2 |
| cef-2 | An entry's name: Bitter 700 (`--weight-book-name`), its own case, in the heading's red (`--book-label`), 24 px. Not capitals, not 900, not ink. | "A, but in red" | A1, D1 to D4 |
| cef-3 | The entry's words stay in Bitter, as all of creation (ts-1 to ts-3). | "A" | all |
| cef-4 | "In short" is dropped: a trait's, a background's and a rolled row's entry shows no blurb line; the row under the name keeps it. A class's and a kindred's unlabelled opening line is unchanged (it is their blurb, cs-32). | "B" | A1, D3, D4 |
| cef-5 | The link ("Casts <spell>") stays the Link in text: the accent, underlined (pw-5). | "A" | A1, F1 |
| cef-6 | The source keeps its words: "From your setting's rules: <book>, p. N." | "A" | all |
| cef-7 | No rule over the entry's foot: Pick stands alone at the right. Under cef-1 this reaches the read-only pop-ups' foot too: `.dialog__got-it` (`Dialog.css`, the Player tab's figure pop-ups ending in Got it) loses its rule as `.entry-panel__foot` does. | "A" (finding 11); `.dialog__got-it` named, "Fix" (second pass 7) | all |
| cef-8 | The entry pop-up keeps the built cap, 720 px (`--popup-width-max`, pw-1); no wider card for book entries. A long line at 720 already runs past a readable measure (second pass 2: 93 characters), so 760 would read worse. | "Yes" on second pass 2, so **A** | A1, D1 to D4, E1 |
| cef-9 | **New rule.** A row whose entry has nothing beyond its short line shows no ⓘ: the row reads as its siblings do, its ⓘ's 44 px column left empty so the names line up, its name, short line and Pick as on any row. "Nothing beyond" is the case the build answers today with "Your setting says nothing more about …"; that line is no longer reached from a row. | "A" (second pass 5) | F4 |
| cef-10 | The scope of the new look (finding 1's B): every book sub-heading and labelled line takes it, not creation's entries only. The screens that share the CSS (`.book-subhead`, `.book-line`, `--book-subhead`, `--weight-book-subhead`) change with it: the Scene's fact pop-ups ("The rule", P10), the knowledge sheet's place names, the GM's stock table, the Player tab's Details lines, creation's step headings ("Hit points", "Pick 2", field legends) and Where to?. No frames drawn for them. | "B" (second pass 1) | none drawn |
| cef-11 | In dark mode the name and labels part from the link and Pick: `--book-label`'s dark value is a rose brick, #E9877C (6.10:1 on the pop-up), in place of the accent's copper; the link and Pick's fill keep `--accent`. Light unchanged. Every book label in dark takes it. | "A" (finding 8, the rose as drawn) | A1, D1 to D4, E1 dark |

**Findings picked** (impeccable critique and phone audit of the first drawing; Francis picked 1, 2, 4, 6, 11, 13, 15). Drawn on page 70 as follows; their approval comes with the page's.

| Finding | As drawn |
|---|---|
| 1, the sub-headings out-ranked the name | Sub-headings in **ink** (not `--book-subhead`) and at the name's weight, 700 (down from 800), 20 px. The red name is the only red heading; it leads by size, colour and place. `--weight-book-subhead` and `--book-subhead` may go unused (true under cef-10, which moves every reader; in dark the sub-headings take `--muted`, second pass 3). |
| 2, spacing and width | Labelled lines 8 px apart (`--space-2`, was 4). Pop-ups drawn at 720 px, the built cap (`--popup-width-max`), which a long Rules line reaches. A wider card is cef-8. |
| 4, room under the name | 8 px (`--space-2`) under the head row, so a two-line name keeps its distance (F3, measured 8). |
| 6, one list style | Powers takes the Advantages' style: a sub-heading "Powers" over bullets, each power a bold lead-in closed by a full stop ("**Frost breath.** Once a day."). This changes mg-12's "under a Powers label". |
| 11 | cef-7. |
| 13, overflow on a phone | F5: a long class scrolls inside the sheet (90% cap), as built; keeping the head and Pick in view stays sweep row S-25. |
| 15, the link's tap | A link never breaks inside itself (`white-space: nowrap`); its 44 px invisible box is pw-5's, drawn dashed in F1. |

## The second pass's picks (Francis, 6 Dec)

The second impeccable pass on the redraw (page 70, findings 1 to 14; commits 6cf2dc4a, 520d5677). Drawn on page 70 as follows.

| Finding | Francis | As drawn or written |
|---|---|---|
| 1, the shared parts | "B" | cef-10. |
| 2, the measure at 720 | "Yes" | cef-8 A. |
| 3, dark sub-headings out-shone the name | "Muted" | In dark mode the sub-headings take `--muted` (6.79:1 on the pop-up). Light mode keeps ink (17.89:1): contrast gives no reason to move it (`--muted` would be 7.13:1, and the greyscale caveat holds either way). |
| 4, the card over the row | "As built" | The tablet and PC card drawn centred, as built. His words: "In short is meant for times when an abbreviated line is necessary." It stays on the row, not in the opened entry; cef-4 B stands. |
| 5, an ⓘ that opens nothing | "A" | cef-9; F4 redrawn. |
| 6, every entry kind | "List them" | The kinds covered, below. |
| 7, a second foot rule | "Fix" | cef-7 names `.dialog__got-it`. |
| 8, the accent not rare in dark | "Fix", then "A" on the value | cef-11; the split below. |
| 9, F5 scrolls its head away | "OK" | Stays with sweep row S-25. |
| 10, F1's tap box | "Fix" (drawing) | Drawn as a tint behind the words, not a dashed outline through them; caption measured (12 px into the line above, 2 px short of the source). |
| 11, F3's ✕ | "Fix" (drawing) | ✕ at the top right, level with the name's first line, as built (`.dialog__head`, tf-8); F3's entry is the first row behind it. |
| 12, 13 | "OK" | Left. |
| 14, raw letter-spacing | "OK" | Drawing left. The build sets the book table's title bar's tracking with a letter-spacing token, not a raw value (hard rule 7); A0's .02em leaves with the capitals. |

**The entry kinds cef-1 covers** (06, Entry, book format; second pass 6): a trait (with or without powers), a background, a rolled list's row, a class (its level table included), a kindred, a patron, a spell, a weapon, a kit, a class opened read-only from a kindred's chip (its "Back to <kindred>" at its top), an entry already chosen ("Picked ✓" in Pick's place), and the Player tab's entries (ending in Got it). Each keeps its own parts as 06 lists them (a patron's small-capitals line and its ladder of indented lines, `.book-line--sub`, stay); each takes the red name, the sub-headings, the 8 px spacing and the foot with no rule. Drawn: trait, background, rolled row, class, kindred, the Player tab; the others are not drawn.

**Finding 8, the dark split (cef-11; Francis chose A, the rose as drawn, 6 Dec).** In dark mode today the name, the labels, the link and Pick's fill are one colour (`--book-label` and `--accent` both copper #C9875A). Within the tokens: the name and labels keep `--book-label`, whose **dark value** moves from copper to a rose brick, **#E9877C**; the link (pw-5) and Pick's fill keep `--accent`, copper. Light mode unchanged.

| Part | Token | Dark value | On the pop-up (#28231D) | On the sheet (#1E1A16) |
|---|---|---|---|---|
| Name, labels | `--book-label` | #E9877C (was #C9875A) | 6.10:1 | 6.77:1 |
| Link, Pick's fill | `--accent` | #C9875A | 5.26:1 | 5.84:1 |
| Sub-headings | `--muted` | #B5AA96 | 6.79:1 | 7.54:1 |
| Words | `--ink` | #F1EADC | 13.01:1 | |

Label against words 2.13:1 (was 2.47, still told by colour and place, cr-c1); label against link 1.16:1 (was 1.00): they part by hue (rose, about 6°, against copper, about 24°), the link by its underline and Pick by its fill, so in grey nothing rests on the hue. It keeps cef-2's "in red" in dark, which copper did not. Because `--book-label` is shared, every book label in dark takes it (stat blocks, place lines, Details lines), as cef-10 wants. B, not chosen: the name and labels in `--book-subhead`'s tan #DBB494 (8.13:1; 1.55:1 from the link, but only 1.60:1 from the words).

## Docs to update

- 06, Entry, book format: the name (Bitter 700, its own case, `--book-label`); sub-headings in ink at 700 (`--muted` in dark); the kinds it covers (above); no ⓘ on a row whose entry has nothing beyond its short line (cef-9); labelled lines 8 px apart; 8 px under the head row; no "In short"; Powers in the Advantages' style; no rule over the foot; a link never broken inside itself.
- 06, Player tab pop-ups (tfb-1): "the book's red heading" is the name as above; `.dialog__got-it` with no rule over it (cef-7).
- 06, Pop-up widths: 720 stays the cap for book entries (cef-8 A).
- 06, the parts cef-10 reaches (Facts row's player pop-up, the knowledge sheet, the stock table, Details ledger, creation's steps, Where to?): their sub-headings and lines take the new look.
- 06, Design tokens: `--book-label` dark #E9877C (cef-11); a letter-spacing token for the book table's bar (second pass 14).
- 09: the lines in `docs/09-new/creation-entry-format-sitting-a.md`.
- Done 2026-12-06, after the approval: the 06 lines above, marked not built.

## Caveats

- In greyscale the red name reads lighter than the ink sub-headings (70-C1 grey): size and place carry the lead there, not contrast. For Francis to judge.
- cef-11 changes every book label in dark, and the rose sits 1.16:1 from the copper link, so the two part by hue, underline and fill, not by grey.
- cef-9's "nothing beyond its short line" is read as the build's empty case; whether the build already drops that ⓘ was not checked.
- cef-10 reaches screens with no frame: their look is worked out, not drawn.
- Build cost: CSS on `.book-heading`, `.book-subhead`, `.book-line`, `.entry-panel__foot` and `.dialog__got-it`; the ⓘ's test on each list row (cef-9); `traitHeadings` loses "In short"; Powers' lines become a list; the Player tab's layout baselines are redrawn (cef-1).
- Not checked: a screen reader, Larger text, WebKit; the frames beside the built screen.
