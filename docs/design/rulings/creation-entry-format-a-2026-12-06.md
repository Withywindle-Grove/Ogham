---
status: pending
milestone: the creation entry format loop, sitting A (cef-1 to cef-7 ruled, Francis, sitting A, 2026-12-06; cef-8 still ⚑): creation's entry pop-up, one look for every entry kind and every pop-up with the book's heading
absorbed-into: none yet
supersedes: none (no ruling file is replaced). In part it changes cs-4's and cs-41's "the name as the brick heading" and dec-10 S3's sub-headings (`dec-creation-sweep-2026-11-12.md`, `dec-evening-2026-11-13.md`; 06, Entry, book format), mg-12's Powers label (`magic-loop-a-2026-12-05.md`), and reaches tfb-1's "the book's red heading" (06, Player tab pop-ups)
---

# Creation's entry format: sitting A, 6 December 2026

Francis, sitting A, 2026-12-06. At the magic loop's sitting C (6 Dec) he compared approved frame 68-E1 with the built entry: "The approved looks much better than what's built." This sitting chose one look; the draft's options are in this file's history (commit fd696001).

**Mockup:** `docs/design/mockups/december/70-creation-entry-format-sitting-a.html` (page 70), redrawn 2026-12-06 to these answers. Tablet landscape (A0 today, A1, D1 to D4, G2), the PC (E1, no difference), the phone (F1 to F5, Claude's). **Drawn, not yet approved:** Home Two runs impeccable on the redraw first.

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
| cef-7 | No rule over the entry's foot: Pick stands alone at the right. | "A" (finding 11) | all |

**Findings picked** (impeccable critique and phone audit of the first drawing; Francis picked 1, 2, 4, 6, 11, 13, 15). Drawn on page 70 as follows; their approval comes with the page's.

| Finding | As drawn |
|---|---|
| 1, the sub-headings out-ranked the name | Sub-headings in **ink** (not `--book-subhead`) and at the name's weight, 700 (down from 800), 20 px. The red name is the only red heading; it leads by size, colour and place. `--weight-book-subhead` and `--book-subhead` may go unused. |
| 2, spacing and width | Labelled lines 8 px apart (`--space-2`, was 4). Pop-ups drawn at 720 px, the built cap (`--popup-width-max`), which a long Rules line reaches. A wider card is cef-8. |
| 4, room under the name | 8 px (`--space-2`) under the head row, so a two-line name keeps its distance (F3, measured 8). |
| 6, one list style | Powers takes the Advantages' style: a sub-heading "Powers" over bullets, each power a bold lead-in closed by a full stop ("**Frost breath.** Once a day."). This changes mg-12's "under a Powers label". |
| 11 | cef-7. |
| 13, overflow on a phone | F5: a long class scrolls inside the sheet (90% cap), as built; keeping the head and Pick in view stays sweep row S-25. |
| 15, the link's tap | A link never breaks inside itself (`white-space: nowrap`); its 44 px invisible box is pw-5's, drawn dashed in F1. |

## ⚑ cef-8. A wider entry pop-up (new, from finding 2)

68-E1 was 760 px wide; every fitted card is capped at 720 (pw-1).

- **A (recommended):** keep 720. The 8 px lines bring back most of 68-E1's ease; one cap for every pop-up.
- **B:** 760 for book entries only.

## Docs to update

- 06, Entry, book format: the name (Bitter 700, its own case, `--book-label`); sub-headings in ink at 700; labelled lines 8 px apart; 8 px under the head row; no "In short"; Powers in the Advantages' style; no rule over the foot; a link never broken inside itself.
- 06, Player tab pop-ups (tfb-1): "the book's red heading" is the name as above.
- 09: the lines in `docs/09-new/creation-entry-format-sitting-a.md`.
- Not yet done in this commit: the 06 lines above wait for the page's approval.

## Caveats

- In greyscale the red name reads lighter than the ink sub-headings (70-C1 grey): size and place carry the lead there, not contrast. For Francis to judge.
- In dark mode the red name, the labels, the link and Pick's fill are one colour (finding 7, not picked).
- The tablet card is still drawn three taps down, not centred (finding 8, not picked).
- Build cost: CSS on `.book-heading`, `.book-subhead`, `.book-line` and `.entry-panel__foot`; `traitHeadings` loses "In short"; Powers' lines become a list; the Player tab's layout baselines are redrawn (cef-1).
- Not checked: a screen reader, Larger text, WebKit; the frames beside the built screen.
