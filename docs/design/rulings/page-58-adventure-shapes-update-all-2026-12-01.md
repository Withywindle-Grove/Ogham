---
status: pending
milestone: Loops 7 and 7b, the follow-up page "Adventure shapes and Update all" (page 58) that loop 7's A-2 A and B-3 A and loop 7b's spec D wait for
absorbed-into: docs/09-decisions-log.md (2026-12-01); docs/specs/supplement-import.md (B4, B5, B-3); docs/specs/supplement-format.md (A-2, F5 to F8); docs/specs/update-at-scale.md (D4, the mockups line); docs/specs/setting-format.md (⚑ A-2's later page). Pending until Francis approves the redrawn page and its screens are built
supersedes: nothing. Rules page 58's ⚑ 1 to ⚑ 12 and picks its critique and hallmark findings; the page itself (`docs/design/mockups/december/58-adventure-shapes-and-update-all.html`) stays awaiting approval
---

# Page 58, adventure shapes and Update all: the ⚑ and the picks (2026-12-01)

Page 58 went up on 2026-12-01 with twelve ⚑, the impeccable critique's twelve findings and the hallmark findings H1 to H11 beside it. The driver put a recommendation for each; Francis answered the same day: "go with your recommendations and all hallmark fixes". The page was redrawn once with every pick applied; it stays **awaiting approval** for his final look. A ruling in words is not an approval of a screen.

## The ⚑

| # | Where | Ruling | What it means |
|---|---|---|---|
| p58-1 | 58-1, 58-2 | ⚑ 1 **B** | No new button. **Import a file** takes several files; a file already in the library becomes an Update; with more than one file the order step (58-2) opens. A browser picks files, not a folder: the specs' "from a folder" reads "the files of a folder". Settles H2 ("Update from files…" removed). |
| p58-2 | 58-3 | ⚑ 2 **A** | No Skip during the run; ✕ ends it, and what is saved stays saved. |
| p58-3 | 58-3 | ⚑ 3 **A** | One toast at the end, one Undo for the whole run (each file's own Undo, B-2 A, in reverse order). |
| p58-4 | 58-8 | ⚑ 4 **A** | As built: a route not yet open is not listed for the GM until the visit (F5). Critique 6 falls away. |
| p58-5 | 58-8 | ⚑ 5 **A** | As built: Fly carries the plain way mark; no new icon. |
| p58-6 | 58-8 | ⚑ 6 **A** | A way's `requires` shows for the GM as a line in the way's step, "Only for: those with wings."; never to players. |
| p58-7 | 58-9 | ⚑ 7 **A** | A rolled table row with treasure adds a **Treasure** Detail row to the encounter card, opening the find sheet as a hoard's (Send, Undo). |
| p58-8 | 58-9 | ⚑ 8 **A** | A thing's worth under it on the find sheet, GM only: "3 bits each, 12 in all" (`each`), "20 bits for the lot" (`lot`); coin has none. |
| p58-9 | 58-7 | ⚑ 9 **B** | The expected notes' fold reads "23 expected notes", one line, its head styled as its neighbours' ("Good to know", "Skipped"); also H7. |
| p58-10 | 58-5 | ⚑ 10 **A** | A place players have seen part of is listed with the kept places, with Compare. |
| p58-11 | not drawn | ⚑ 11 **A** | The C-F items' words (armour against one attack, pursuit in parts, a figure that depends on the situation) get a page of their own, later; left out of page 58. |
| p58-12 | 58-5 | ⚑ 12 **A** | "Why it changed", by date, newest first, three shown and the rest folded. |

## The critique's findings

| # | Pick | Applied as |
|---|---|---|
| 1 | Applied | The run's accent names the next file: "Update, then <next file>". |
| 2 | Applied | Places and Why it changed under sub-headings of their own in the preview. |
| 3 | Applied | A find field at the head of a kind's list over 50. |
| 4 | Applied | Compare underlines the book's changed words, with words for a screen reader; never colour alone. |
| 5 | Applied | "Book's words changed. 2 parts players saw kept." |
| 6 | Moot | ⚑ 4 A: no closed row is drawn. |
| 7 | Applied | Past three things: "<first> and 3 more". |
| 8 | Not applied | The find sheet keeps the built heading pattern. |
| 9 | Applied | "Start" becomes "Start with <first file>". |
| 10 | Not applied | The import preview moving into a pop-up is later scope. |
| 11 | Not applied | The offline pop-up kept as the blocked-action pattern. |
| 12 | Not applied | Spec C's token change lifts the dark edge. |

## The hallmark findings

All eleven applied, each as its row's Fix says: H1 the phone bar's back cell whole; H2 by ⚑ 1 B; H3 a skipped line's reason in regular ink; H4 "Compare" with its › in its own column; H5 the preview's sections in the heading face, the changelog's dates muted above each note; H6 Compare's column heads once (a phone stacks, so each block keeps a plain head); H7 with ⚑ 9 B (app-wide small caps stay a later question); **H8 kept the coin row's ›: the built hoard sheet (`src/app/HoardSheet.tsx`) opens every row, coin included, to send it**; H9 the loading accent busy as built ("Reading…", aria-busy); H10 "Pick other files" on the cycle state; H11 the frame labels on the Sheet colour.

## What this does not decide

- The page's screens: Francis approves the redrawn page, or not, at his final look.
- The C-F items' screens (p58-11): a later page; `docs/specs/setting-format.md`'s ⚑ A-2 A stands.
- Whether built small-caps labels stay app-wide (H7's second half).

## Approval (2026-12-02)

Francis approved page 58 with one fix ("Approve page 58 with that fix"): the library button "Import a file" reads **"Import files"**, because ⚑ 1 B lets it take several files. The page, its index rows and the pictures that show the button carry the new words. `docs/07-content-packs.md` line 1002 still says "Import a file" (it names the older single-file reader); it changes with B4's ticket.
