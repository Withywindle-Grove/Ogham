---
status: pending
milestone: the creation entry format loop, sitting A (cef-1 to cef-7, all ⚑, none ruled): creation's entry pop-up in frame 68-E1's style, for every entry kind
absorbed-into: none yet
supersedes: none yet. If ruled as recommended, cef-2 changes cs-4's and cs-41's "the name as the brick heading" (dec-10 S3; 06, Entry, book format) and cef-4 adds to it; cef-1 A reaches tfb-1's "the book's red heading" (06, Player tab pop-ups)
---

# Creation's entry format: sitting A, 6 December 2026 (draft)

Drafted by the designer as a studio worker for the driver. At the magic loop's sitting C (6 Dec), Francis compared approved frame 68-E1 with the built entry: "The approved looks much better than what's built." Nothing here is ruled: each item is a ⚑, one decision, the recommended option first.

**Mockup:** `docs/design/mockups/december/70-creation-entry-format-sitting-a.html` (page 70). Tablet landscape first (A to D, G), the PC (E, no difference), the phone (F). Not approved.

**Ruled so far:** `docs/design/notes/creation-entry-ruled-so-far-2026-12-06.md`.

**Found first.** Page 68 loads no font files: 68-E1's picture shows Georgia and the system's sans, not EB Garamond and Atkinson, and not creation's Bitter. Part of what looks better is the fallback faces. Frame 70-A2 draws 68-E1 in the faces it named; 70-A1 is the recommendation in creation's own face.

## ⚑ cef-1. How far the change reaches

The book format's heading is one class (`.book-heading`), shared by creation's entries and every Player tab pop-up (tfb-1).

- **A (recommended):** every entry and pop-up that takes the book's heading: creation, the Player tab, the Magic tab, Prepare, Add item, the full sheet. One look; the same kindred reads one way everywhere (frames 70-G1, G2).
- **B:** creation's entries only. The Player tab keeps the brick capitals; a kindred opened from the sheet reads differently from the same one at creation.
- **C:** entries everywhere, but a pop-up you act in (Hit points, an item) keeps the red heading.

Why A: one class, one change; B and C make two looks for one part. Cost: A changes the Player tab's pictures too (more layout baselines to redraw).

**Docs to update:** 06 (Entry, book format; Player tab pop-ups). 09: `2026-12-06 — [ui] Creation entry format, sitting A (cef-1): the new entry look reaches every pop-up with the book's heading — Francis, "<answer>"; one part, one look`.

## ⚑ cef-2. The entry's name

- **A (recommended):** Bitter at the book's name weight (700, `--weight-book-name`), its own case, in ink, 24 px (frame 70-A1).
- **B:** EB Garamond 600, its own case, in ink: 68-E1's intent with its font loaded (70-A2, 70-A3).
- **C:** as built: Bitter 900, capitals, brick (70-A0).

Why A: quiet as 68-E1, and the same face as the words and the step's own title; no new token. B mixes Garamond with Bitter inside creation (70-A3).

**Docs to update:** 06 (Entry, book format: "the name as the heading (Bitter 700, its own case, ink)"); `--weight-book-heading` may then go unused. 09: `… (cef-2): an entry's name is Bitter 700 in its own case, in ink, not brick capitals — Francis, "<answer>"; 68-E1 looks calmer`.

## ⚑ cef-3. The entry's words: which face

- **A (recommended):** Bitter, as all of creation (ts-1 to ts-3).
- **B:** Atkinson Hyperlegible, as 68-E1 (70-A2). The pop-up would be the only part of creation not in Bitter.

Why A: B reverses ts-1 for one part; if Francis prefers A2 overall, the honest question is creation's face as a whole, a bigger loop.

**Docs to update (B only):** 06 (Creation in the book's type). 09: `… (cef-3): an entry's words stay in Bitter — Francis, "<answer>"`.

## ⚑ cef-4. "In short"

Today a trait list's entry (a trait, a background, a rolled row) shows its blurb as a labelled line, "In short", between Roll and Rules (`traitHeadings`). A class and a kindred show their blurb as an unlabelled opening line. The row under the name already shows the same blurb.

- **A (recommended):** fold it into the opening line, unlabelled, before Roll, as a class does (frame 70-B2).
- **B:** drop it, as 68-E1 drew (70-B1).
- **C:** the small-capitals line under the name (70-B3).

Why A: one rule for every entry kind; on a phone the sheet covers the row, so the blurb is not lost. B is quieter still.

**Docs to update:** 06 (Entry, book format; Trait list step). 09: `… (cef-4): a trait's blurb opens its entry unlabelled, as a class's does; no "In short" — Francis, "<answer>"; one rule for every entry`.

## ⚑ cef-5. The link's colour ("Casts <spell>")

- **A (recommended):** the accent, underlined: Link in text, as built (pw-5; frame 70-C1).
- **B:** the info colour, as 68-E1 drew (70-C2).

Measured on the pop-up: accent 10.43:1 light, 5.26:1 dark; info 7.05:1 and 7.10:1. Against the ink beside it: accent 1.72 and 2.47; info 2.54 and 1.83. Told by its underline either way (greyscale strip, 70-C1 grey). In dark the accent equals the label colour (1.00:1): the underline tells them apart.

Why A: pw-5 is the app's one link; the info colour is "always with ⓘ" (06).

**Docs to update (B only):** 06 (Link in text). 09: `… (cef-5): the entry's link stays the Link in text, in the accent — Francis, "<answer>"`.

## ⚑ cef-6. The source line's words

- **A (recommended):** as ruled: "From your setting's rules: Fen Rules, p. 14." (cs-4, cs-41).
- **B:** the short form 68-E1 drew: "Fen Rules, p. 14".

Why A: it tells a new player what the line is. B is shorter.

**Docs to update (B only):** 06 (Entry, book format). 09: `… (cef-6): the source keeps its words — Francis, "<answer>"`.

## ⚑ cef-7. The rule over the foot

- **A (recommended):** drop it, as 68-E1 (70-A1).
- **B:** keep the hairline over Pick, as built (70-A0).

Why A: one line fewer in a short card; the padding parts reading from acting.

**Docs to update:** 06 (Entry, book format). 09: `… (cef-7): no rule over an entry's foot — Francis, "<answer>"`.

## Caveats

- 68-E1 is approved (mg-14) and the build follows the book format (cs-41): neither is wrong. This loop chooses between them.
- The magic loop's Powers lines (mg-12) are on `magic-loop`, not yet on `main`; page 70 draws them as 68-E1 does.
- Frames 16-A2, 16-A2b and 18-C3, named in 06, have no file in the repository.
- The phone frames wait on cef-2 to cef-4 before Claude approves them.
- Not checked: a screen reader, Larger text, WebKit. The critique and the phone audit on page 70 were run from the `impeccable` skill's text by a second worker on 2026-12-06 (findings 1 to 18; no detector or linter ran). Findings 3 and 5 bear on cef-4's why: on page 70's phone frames the sheet does not cover the opened row.
- Build cost: small if A throughout (CSS on `.book-heading` and `.entry-panel__foot`, one change in `traitHeadings` and `BookBody`), but cef-1 A redraws the Player tab's layout baselines.
