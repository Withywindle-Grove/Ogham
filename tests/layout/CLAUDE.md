# tests/layout/ — layout checks in a real browser

Loads when you work in `tests/layout/`. The root `CLAUDE.md` rules still apply. How to run them: `docs/testing.md`, Layout checks.

## Things Claude gets wrong

- A layout spec that pictures a frame pair opens the app's screen, not the gallery: a gallery-only context hid wrong faces from review (flagged twice: #1068, #1009).
- A layout check that measures where words end reads their text nodes' rects, not a range over the element: that range also returns its spans' boxes, and a stretched span measures the row (flagged twice: #1435).
- A heading's colour is checked by its computed colour against the frame's, not by its class: `bookHeading` gives the book's label red, and the accent comes only from a scoped rule (flagged twice: #1060, 85-D2's heading).
- A pop-up opened from inside a sheet keeps its own form, and has a layout check: `src/CLAUDE.md`, Things Claude gets wrong (SheetScope).
