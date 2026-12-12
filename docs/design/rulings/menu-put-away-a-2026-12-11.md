---
status: superseded
milestone: December first play (look of the app follow-up, issue 1127)
absorbed-into: — (mpa-1 to mpa-5 superseded by `menu-put-away-b-2026-12-11.md`, mpd-1 to mpd-7; mpa-6 stands there)
supersedes: the landscape menu column (06 "Same on every device"), B15's fold, lr-4 (the divider handle) and mn-1 (starts folded); mn-2's folded sigil
---

# The tabs in the top bar, sitting A (2026-12-11)

Issue: #1127 (Francis, sitting C of the look of the app, frames 1, 3 and 12: "fully collapse"). Mockup: `docs/design/mockups/december/89-menu-put-away-sitting-a.html`, drawn frames 89-1, 89-1-dark, 89-3, 89-4, 89-4-retired, and the real-screen pictures `png/89-R1` to `png/89-R7` (the built app, column hidden by a style override; they win where the drawings differ). Read with: 06 Tab bar and Divider handle rows, dec-14 row 3 (the back link's 176 px), lr-4, mn-1, mn-2.

## Approvals

- Page 89 (tablet landscape, upright tablet, PC; drawn frames and real-screen pictures 89-R1 to 89-R7): APPROVED by Francis, 11 Dec 2026 21:46 UTC ("approved").
- Phone: no change (it keeps its bottom tab bar), so nothing for Claude to approve. Upright tablet: Francis approves it with the rest (it is a tablet layout).

## How it went

1. First proposal: two states, open column or put away (Francis chose two over three on a card, 21:21 UTC).
2. Francis asked to see it on a real screen (21:30 UTC). Real-screen pictures showed that at 1024 the hit points row still did not fit.
3. Francis, 21:35 UTC: "I like the icons up at top left I don't think they need to expand remove that part." The column and its grip go entirely (mpa-1).
4. Francis chose to widen the hit points tile at 1024 (card, 21:35 UTC; mpa-6).
5. The real GM picture showed the column held the only rename; Francis put the sigil right of the hairline (21:38 UTC).
6. Francis, on the look thread's upright frame (21:40 UTC): the same icons at the top left at 820 (mpa-1).

## Ruled

| id | Ruling | Source |
|---|---|---|
| mpa-1 | On every tablet (upright and landscape) and a PC there is **no menu column and no tab row**. The section tabs sit in the top bar, at its left end, always. No grip, no open state, no fold kept on the device. The phone keeps its bottom tab bar. | Francis, 21:35 UTC; upright: Francis on the look thread, 21:40 UTC ("Player/scene/pack here (icons only)"); 89-R5, 89-R6 |
| mpa-2 | Each bar tab is its icon only, 44 by 44, 8 px apart; the open tab has the Selected fill and edge and `aria-current="page"`. A hairline and 16 px separate the tabs from the back link. Each tab keeps its name for screen readers. | frames 89-1, 89-R1 |
| mpa-3 | The back link keeps its built minimum (dec-14 row 3: four targets, 176 px) after the tabs; a long character or campaign title cuts with "…" first. | 89-R3 |
| mpa-4 | A bar tab keeps what the column tab showed: the GM's Players glow and its words while something waits, a badge where the tab has one. | 89-4, 89-R4 |
| mpa-5 | The GM's campaign sigil stands in the bar, right of the hairline, just before the back link; a tap opens rename and sigil, as the heading does today (Francis, comment on the GM picture, 21:38 UTC). The campaign-name heading row goes (the name heads the Scene card). A retired campaign's mark (lock and "Retired", its pop-up with Bring back, mn-2) stands in the bar after the tabs. | 89-R6, 89-R7, 89-4-retired |
| mpa-6 | At 1024 (up to the width where − and + already fit), the hit points tile takes 60% of its row and Armour class and Attack 40%, so − and + sit beside the figure (real screen: tile 246 px; 207 px without the change, − and + under the figure). The build adds a layout check at 1024. | Francis, card, 21:35 UTC; 89-3, 89-R3 |

Docs to update (docs-sync, after the build): 06 "Same on every device" paragraph (no landscape column), 06 Tab bar row (the bar's tabs on a landscape tablet and a PC), 06 Divider handle row (retired), the Player tab's vitals at 1024; `09` line in `docs/09-new/claude-project-thread-wi0oct.md`.
