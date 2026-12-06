---
status: pending
milestone: the fixes loop, sitting C (fxl-10 to fxl-14), held 2026-12-06: five questions from the local review of #671 and its fix round, all ruled; three drawn on page 67 (67-14 to 67-19), approved 2026-12-06; the three questions the drawing raised (⚑ C-1 to ⚑ C-3) and the designer's two additions ruled the same day
absorbed-into: `docs/09-new/fixes-loop.md` (the 09 lines); the spec `docs/specs/fixes-loop.md` (Sitting C, in Further Notes, and the lines it changes in FX1 and FX5); 05 (A pack file imported without its pictures; Details at hand), 06 (Detail row, Import result, GM's line) and 07 (items, What a thing does), each written as ruled and not built where it is not built; `docs/design/mockups/index.md` (page 67). Not yet absorbed: the fold of the 09 lines into `docs/09-decisions-log.md`
supersedes: none whole. fxl-10 settles what "the first words" means in fxl-7 (`fixes-loop-a-2026-12-05.md`): two lines on the place card. fxl-13 replaces fxl-9's "Create campaign keeps the accent" (`fixes-loop-a-2026-12-05.md`) with the step as built. fxl-14 replaces "ft" in frame 67-3's example and in the 09 line of FX1 ⚑ 1 (`docs/09-new/fixes-loop.md`, "its short form open") with the pack's own unit word
---

# The fixes loop: sitting C, 6 December 2026

Written by the designer as a studio worker, from Home Two's brief. **Sitting C was held on 6 December 2026, Francis with the driver.** He answered the five questions of #671's "For sitting C" (the local review's Important 1 and 3, and the fix round's two departures); every answer was (a). Nothing new here is built yet.

**Mockup:** `docs/design/mockups/december/67-fixes-loop-sitting-a.html` (page 67), frames 67-14 to 67-19, added 6 December. **Approved 6 December 2026:** the tablet frames (67-14, 67-17, 67-18) and the PC's (67-15) by Francis, and the phone frames (67-16, 67-19) by Claude (Home Two), after the audit on the page, with the toast above the sheet on a phone (`data-toast-above`, as K22d has it; finding 14). Francis's answers came through the driver, as relayed: nothing of his own words is on file. The not-chosen drawing in 67-17 (the lean's words) is kept for the record only.

**Ids.** `fxl-10` to `fxl-14`, after sitting A's `fxl-1` to `fxl-9`.

## The rulings, in one list

| # | Ruling | Question | Ruled | Francis | Drawn |
|---|---|---|---|---|---|
| 1 | fxl-10 | A long note on an item's row (review Important 1) | **(a)**: two lines on the place card, ending "…"; the pop-up whole | (a) | 67-14, 67-15, 67-16 |
| 2 | fxl-11 | A `.pack.json` picked under "Import the .zip…" (FX5 ⚑ 1) | **(a)**: its own words; **B** for the words (⚑ C-1, 6 Dec): "…Pick The Sunken Mill's .zip here." | (a) | 67-17, 67-19 A |
| 3 | fxl-12 | An Update that leaves maps behind (FX5, Not done) | **(a)**: the panel carries a plain Undo; widened to IM1b after an Update (⚑ C-3, yes) | (a) | 67-18, 67-19 B, C |
| 4 | fxl-13 | The accent on the Setting rules step (FX5 departure) | **(a)**: as built; 06 reworded | (a) | none |
| 5 | fxl-14 | The unit word on a banded range | **(a)**: the pack's own word, "feet" | (a), not the lean | none; one word in 67-3, 67-4, 67-10 |

His answers came through the driver, as a letter each; no words of his are on file.

## fxl-10. A long note on an item's row · RULED

As built, an item's row on the GM's place card shows its words (`description`, else `notes`) whole: one long note takes eight lines or more on a phone. fxl-7 and 06 said "the first words"; no cut was built.

**Ruled (a)** (frames 67-14, 67-15, 67-16):

- On the GM's place card, an item's words stop at the end of their **second line**, ending "…". Words that fit in two lines show whole, with no "…".
- Only the words are cut. The figures (Damage, Range) stand on their own line first, as built, and break between pairs; they are never cut.
- Every item row on the place card: under a piece (the Count alone row too) and in "From the book, for the GM". The encounter's waiting card, the Rules browser and an item's own sheet are untouched.
- The pop-up the row opens is as built: the words whole.
- The cut is by the row's width: a PC shows more words in its two lines than a phone. It is visual only: a screen reader hears the words whole, and the row's spoken name is as built.

| # | Not chosen |
|---|---|
| 1 | (b): the words whole; the spec, 06 and fxl-7 say "its words" |

**Docs to update:** 06 (Detail row), 05 (Details at hand), 07 (What a thing does), the spec (FX1, stories 57, 63, 64; Sitting C). 09: the fxl-10 line.

- 2026-12-06 — [ui] Fixes loop, sitting C (fxl-10, (a)): an item's words on the GM's place card stop at the end of their second line, ending "…" (under a piece and in "From the book, for the GM"); the figures are never cut; the pop-up keeps the words whole; "the first words" of fxl-7 means this — Francis, (a), as relayed by the driver; the card is read at a glance and one long note filled it; drawn on page 67, 67-14 to 67-16, approved 6 Dec (67-14 and 67-15 Francis, 67-16 Claude, Home Two) — design/rulings/fixes-loop-c-2026-12-06.md (fxl-10)

## fxl-11. A pack file picked under "Import the .zip…" · RULED

As built, "Import the .zip…" reads the picked file as a .zip; a `.pack.json` is not one, so the error toast says "That .zip couldn't be read: it looks damaged. Make it again and try once more." The file is fine; it is the wrong button.

**Ruled (a)**, with the words **ruled B** (⚑ C-1, 6 December) (frames 67-17, 67-19 A):

- A file the app reads as a pack file (JSON or Markdown), picked under "Import the .zip…", gets its own words in the error toast: **"That's a pack file, not a .zip. Pick The Sunken Mill's .zip here."** (the pack's own name in place of "The Sunken Mill"). The panel opens only after the pack file is in, so the words say what this button wants and do not send the GM to import the same file again. The same words serve on New campaign, in its step's error toast. **Not chosen:** the lean's "That's a pack file, not a .zip. Pick it with Import a file." (drawn, marked "Not chosen" in 67-17).
- The panel stays open for another pick, as for every refused file.
- Any other file that is not a .zip, a photo too, keeps the built damaged-zip words, with no words of its own (⚑ C-2, ruled no, 6 December).

**Approved with the phone frame** (Claude, Home Two, 6 December): on a phone the panel asks for the toast above its top edge (K22d's `data-toast-above`), so the toast does not cover "Import the .zip…" for its 5 seconds (critique finding 14, drawn in 67-19 A). On a tablet the toast stays at the screen's foot, as built.

| # | Not chosen |
|---|---|
| 2 | (b): keep the damaged-zip words |
| 2a | The lean's words, "Pick it with Import a file." (⚑ C-1, B chosen) |
| 2b | Own words for a photo, "That's not a .zip. Pick The Sunken Mill's .zip." (⚑ C-2, no) |

**Docs to update:** 06 (Import result), 05 (A pack file imported without its pictures), the spec (FX5's table; Sitting C). 09: the fxl-11 line.

- 2026-12-06 — [words] Fixes loop, sitting C (fxl-11, (a)): a pack file (JSON or Markdown) picked under "Import the .zip…" gets its own words in the error toast, saying what this button wants, in place of the damaged-zip words: "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." (the pack's own name in place of "The Sunken Mill"; ⚑ C-1 answered B, the alternative; the lean's "Pick it with Import a file." not chosen); the panel stays; another file that is not a .zip, a photo too, keeps the built words (⚑ C-2, no) — Francis, (a), then B and no, as relayed by the driver, 6 Dec; the file was fine, the button was wrong, and the panel only opens after the pack file is in, so the words name the .zip rather than a second import; drawn on page 67, 67-17 and 67-19 A, approved 6 Dec (67-17 Francis, 67-19 Claude, Home Two, with the toast above the sheet on a phone) — design/rulings/fixes-loop-c-2026-12-06.md (fxl-11)

## fxl-12. An Update that leaves maps behind keeps its Undo · RULED

As built, after an Update from a `.pack.json` whose maps did not come with it, the panel ("Updated" over the pack's name) stands in place of the Update's toast, and its Undo is lost with the toast.

**Ruled (a)**, widened by ⚑ C-3 (6 December) (frames 67-18, 67-19 B and C):

- The panel carries **Undo** at its foot's start: the small secondary Button with the turned-back arrow (ic-2), never underlined (fl-1). "Import the .zip…" keeps the one accent, at the foot's end.
- Only after an Update. A first import's panel ("Imported") has no Undo, as its toast has none.
- The Undo lasts as long as the panel: ✕ or Escape closes the panel and the Undo goes with it, as a toast's does when it runs out.
- **Undo tapped:** the Update is undone by the built Undo (`updateWithUndo`). An Undo that cannot be made gives the built error toast ("Couldn't undo that. Check your connection and try again.", or the stale words when the pack was saved again since), and the panel stays.
- **The same Undo on IM1b** (⚑ C-3, ruled yes, 6 December): an Update from a .zip with a picture missing opens IM1b ("Updated") in place of the Update's toast, and its panel carries this Undo too, from the same part, with the same rules (Update only; lasts while the panel is open; a failure is the built toast). Not drawn: the part is the same.

**The designer's two additions, both ruled yes** (6 December, with frame 67-18): **1.** after the tap the panel closes and a toast says **"The Sunken Mill's update was undone."** (the pack's name), with no Undo of its own (critique finding 12: new words; a toast's Undo says nothing today). **2.** **The .zip read instead:** the panel gives way to the toast as built ("The Sunken Mill updated, with 4 maps."), and that toast carries the Update's Undo, as an Update from a .zip with every picture has it today (#317).

| # | Not chosen |
|---|---|
| 3 | (b): accept the loss, as IM1b does for an import, and say so in 05 |

**Docs to update:** 06 (Import result), 05 (A pack file imported without its pictures), the spec (FX5; Sitting C). 09: the fxl-12 line.

- 2026-12-06 — [ui] Fixes loop, sitting C (fxl-12, (a)): after an Update whose maps stayed behind, the panel ("Updated") carries a plain Undo, the Update's own, for as long as it is open (drawn at the foot's start, a small secondary with the turned-back arrow); after the tap the panel closes and a toast says "The Sunken Mill's update was undone." (no Undo of its own), and the toast after the pack's .zip is read keeps the Update's Undo (the designer's additions 1 and 2, yes); an Update from a .zip with a picture missing (IM1b, "Updated") carries the same Undo from the same part (⚑ C-3, yes) — Francis, (a), then yes, yes and yes, as relayed by the driver, 6 Dec; hard rule 10, and an Update is the change a GM may want back at once; drawn on page 67, 67-18 and 67-19 B and C, approved 6 Dec (67-18 Francis, 67-19 Claude, Home Two); IM1b's Undo is not drawn, the part is the same — design/rulings/fixes-loop-c-2026-12-06.md (fxl-12)

## fxl-13. The accent on the Setting rules step · RULED

fxl-9, the spec and 06 said "Create campaign keeps the accent" under New campaign's notice. On the built Setting rules step the one accent is **Next**, and "Create campaign now" is a quiet button.

**Ruled (a):** as built. Next keeps the step's accent; "Create campaign now" stays quiet; neither is ever blocked. The words of 06, 05 and the spec follow the step as built. No drawing: frame 67-9 B was a sketch of one card, where only the row and its button were approved.

| # | Not chosen |
|---|---|
| 4 | (b): the accent moves to "Create campaign now" |

**Docs to update:** 06 (Import result), the spec (FX5, story 82, the tests line). 09: the fxl-13 line.

- 2026-12-06 — [ui] Fixes loop, sitting C (fxl-13, (a)): on New campaign's Setting rules step Next keeps the one accent and "Create campaign now" stays quiet, as built; fxl-9's "Create campaign keeps the accent" is replaced by the step as built — Francis, (a), as relayed by the driver; Next is the step's usual way on — design/rulings/fixes-loop-c-2026-12-06.md (fxl-13)

## fxl-14. The unit word on a banded range · RULED

FX1 ⚑ 1 ("Bands as one figure") was built with the pack's own unit word, so the real packs read "Range 10 / 30 / 50 feet"; Francis's example and frame 67-3 said "ft". Home Two leaned to short forms ("ft", "yd") from a list of known words.

**Ruled (a), against the lean:** the pack's own word, as built. No list of short forms. The pop-up and the item's sheet keep the pack's words as before. Frames 67-3, 67-4 and 67-10 now read "feet" (one word changed after their approval, said in each caption).

| # | Not chosen |
|---|---|
| 5 | (b): short forms on the row ("ft", "yd"), any other word as written (the lean) |

**Docs to update:** 06 (Detail row), 07 (What a thing does), the spec (FX1's figures line, SB-6). 09: the fxl-14 line.

- 2026-12-06 — [ui] [packs] Fixes loop, sitting C (fxl-14, (a)): a range set out in bands reads on the item row with the pack's own unit word ("Range 10 / 30 / 50 feet"), as built; no short forms; settles the open short form of FX1 ⚑ 1's line above, and frames 67-3, 67-4 and 67-10 now read "feet" — Francis, (a), against the driver's lean to "ft", as relayed by the driver; text from a pack shows as the pack wrote it — design/rulings/fixes-loop-c-2026-12-06.md (fxl-14)

## Ruled 6 December: the three questions the drawing raised, and the designer's two additions

Francis, as relayed by the driver, 6 December 2026. Each is written into fxl-11 and fxl-12 above.

| # | Question | Ruled | What it changes |
|---|---|---|---|
| ⚑ C-1 | The words of fxl-11: the lean's, or the alternative | **B**, the alternative: "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." | Replaces the lean's words in fxl-11 (the spec, 05, 06, the toast; 67-17 and 67-19 A draw them) |
| ⚑ C-2 | A photo picked under "Import the .zip…": words of its own | **No** | Nothing: it keeps the damaged-zip words; fxl-11 says so |
| ⚑ C-3 | An Update from a .zip with a picture missing (IM1b, "Updated"): the same Undo | **Yes** | Widens fxl-12: the Undo is on IM1b after an Update too, from the same part |
| Add. 1 | Undo on the panel closes it, the toast says "The Sunken Mill's update was undone." (no Undo of its own) | **Yes** | fxl-12 states it as ruled |
| Add. 2 | After the .zip is read, the toast keeps the Update's Undo | **Yes** | fxl-12 states it as ruled |

**Docs to update:** the spec (FX5's table and its two lines on the .zip with a picture missing and on Undo after an Update; Sitting C: fxl-11, fxl-12; its tests line), 05 (A pack file imported without its pictures), 06 (Import result), page 67 and the mockup index. 09: the line below, and fxl-11's and fxl-12's above.

- 2026-12-06 — [ui] [words] Fixes loop, sitting C (⚑ C-2, ⚑ C-3): a photo (any file that is not a .zip and not a pack file) picked under "Import the .zip…" keeps the damaged-zip words, with none of its own; an Update from a .zip with a picture missing (IM1b, "Updated") carries the same Undo as the panel after a .pack.json Update, from the same part — Francis, no and yes, as relayed by the driver; the file was not the app's to name, and an Update is the change a GM may want back at once (hard rule 10) — design/rulings/fixes-loop-c-2026-12-06.md (⚑ C-2, ⚑ C-3)

## The critique's findings (10 to 17)

On the page, beside the frames. Where each stands after the rulings of 6 December is on the page. 10 (fixed by ⚑ C-1: B), 11 (stands; ⚑ C-2: no), 12 (stands; addition 1: yes), 13 and 17 (stand), 14 (approved with the phone frame), 15 and 16 (stand). The findings as drawn: 10: the ruled words may send the GM round in a circle (⚑ C-1). 11: a photo still hears "damaged" (⚑ C-2). 12: the toast after Undo is new words. 13: two dresses for one Undo. 14: a toast over the open panel covers its foot (fix drawn on the phone). 15: the cut hides how long the note is. 16: two lines by the row's width. 17: the panel's Undo ends with the panel.

## Left open

- `docs/testing.md`, gate items 35 and 50 (review nit 7): not in this brief; left for the designer's next docs pass.
- 67-18 D's Undo after the .zip's pictures are kept was not tried: if keeping a picture stamps the pack, that Undo gives the stale words. The builder checks it.
