---
status: pending
milestone: maps the app draws, CM6 (#1866)
absorbed-into: none yet; `docs/specs/crosshatch-maps.md` (CM6)
supersedes: reading 2 of `crosshatch-maps-2026-12-22.md` ("Sharp enough" is 40)
---

# When the app draws a level whose map file can't be used (2027-01-02)

Page 146, `docs/design/mockups/december/146-when-the-app-draws-a-map.html`, draws the pop-up. **Francis approved the page and chose the number on 2 January 2027, 19:25 UTC, on a card: "30 points a square, page as drawn".** It is not a word to merge. Nothing is built. Chm-1 and chm-5 stay: the source map is the default, the app and the pack decide, and the GM has no control for it.

| Id | Ruling |
|---|---|
| dam-4 | A map with fewer than 30 picture points a square is blurry. With 30 or more, it is used. |

Why: 40 was a guess. Five printed maps have 33, 38, 40, 47 and 59. Francis saw the map of 33 beside the same level drawn by the app, in private pictures. So all five show the book's map. His answer of 29 December ("Book's map where it is sharp", #2533) stays; only the number in it changes.

Claude's readings, for the build (Francis can overrule each):

| Id | Reading | Frame |
|---|---|---|
| dam-1 | A file is judged when the GM picks it, and only on a level that the app can draw. A file that is blurry or does not fit is not kept. The pop-up says so in one bold line, without "Use this map" and without the ⓘ. | 146-1, 146-2 |
| dam-2 | The app never judges a picture that the pack names. The pack's writer uses the same number. | none |
| dam-3 | A level with `draw: true` and complete squares does not ask for its map file. | none |
