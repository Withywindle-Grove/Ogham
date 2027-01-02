---
status: pending
milestone: maps the app draws, CM6 (#1866)
absorbed-into: none yet; `docs/specs/crosshatch-maps.md` (CM6) has the text, with the number open
supersedes: reading 2 of `crosshatch-maps-2026-12-22.md` ("Sharp enough" is 40), once Francis has chosen the number
---

# When the app draws a level whose map file can't be used (2027-01-02)

Page 146, `docs/design/mockups/december/146-when-the-app-draws-a-map.html`, draws the pop-up. **Waits for Francis:** the number and the page. Nothing is built. Chm-1 and chm-5 stay: the source map is the default, the app and the pack decide, and the GM has no control for it.

**⚑ The number: how many picture points a square does a usable map have?** 40 was a guess. Five printed maps have 33, 38, 40, 47 and 59. Claude's advice is 30: the map of 33 is easy to read at Fit and at 200%, and it shows more than a drawn map can. He sees it in private pictures, because it is a printed map.

Claude's readings, for the build (Francis can overrule each):

| Id | Reading | Frame |
|---|---|---|
| dam-1 | A file is judged when the GM picks it, and only on a level that the app can draw. A file that is blurry or does not fit is not kept. The pop-up says so in one bold line, without "Use this map" and without the ⓘ. | 146-1, 146-2 |
| dam-2 | The app never judges a picture that the pack names. The pack's writer uses the same number. | none |
| dam-3 | A level with `draw: true` and complete squares does not ask for its map file. | none |
