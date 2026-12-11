---
status: pending
milestone: December first play (look of the app follow-up, issue 1127)
absorbed-into: —
supersedes: the folded icon column of B15 / lr-4 / mn-1 (the fold to icons); lr-4's grip and drag stay
---

# The menu column put away, sitting A (2026-12-11)

Issue: #1127 (Francis, sitting C of the look of the app, frames 1, 3 and 12: "fully collapse"). Mockup: `docs/design/mockups/december/89-menu-put-away-sitting-a.html`, frames 89-1, 89-1-dark, 89-2, 89-3, 89-4, 89-4-retired. Read with: 06 Tab bar and Divider handle rows, lr-4, mn-1, mn-2.

## Approvals

- Page 89, tablet landscape: pending Francis.
- Phone and portrait tablet: no change (no column there), so nothing for Claude to approve.

## Ruled

| id | Ruling | Source |
|---|---|---|
| mpa-1 | On a landscape tablet and a PC the menu column has **two states**: **open** (icons and names) and **put away**. The icon-only column (B15's fold) goes. | Francis, card, 2026-12-11 21:21 UTC |
| mpa-2 | Put away, the column takes no width: the open tab spans the screen. The tab icons sit in the top bar at its left end, each 44 by 44, 8 px apart, the open tab marked with the Selected fill and edge (`aria-current="page"`); a hairline and 16 px separate them from the back link. Changing tab stays one tap. | page 89, frame 89-1 (pending) |
| mpa-3 | The **grip** (lr-4's 24 by 44 lozenge in a 44 px zone) stands first in the bar while put away (▶, named "Show the menu", `aria-expanded="false"`), 8 px clear of the first tab; one tap opens the column. Open, it stays on the column's edge (◀, named "Put the menu away", `aria-expanded="true"`). lr-4's sideways drag still opens and puts away. | frames 89-1, 89-2 (pending) |
| mpa-4 | The choice is kept on the device (the key that held the fold); a device with nothing kept starts put away (mn-1 carries over). | frame 89-2 note (pending) |
| mpa-5 | A bar tab keeps what the column tab shows: the GM's Players glow while something waits, a badge where the tab has one, and the same names for screen readers. | frame 89-4 (pending) |
| mpa-6 | The GM's campaign sigil is not in the bar (▶ does its job; the campaign's name heads the Scene card). A retired campaign's mark (lock and "Retired", its pop-up with Bring back, mn-2) stands in the bar after the tabs. | frames 89-4, 89-4-retired (pending) |
| mpa-7 | ⚑ At 1024 putting the column away does not make − and + fit beside the figure (real screen: 183 px of room, 211 needed). Proposed: at 1024 the hit points tile takes 60% of its row (Armour class and Attack 40%), which fits (tile 246 px). The build adds a layout check for it. | real-screen picture 89-5 (pending Francis's card) |

Docs to update after approval: 06 Tab bar and Divider handle rows (put away replaces the fold; names), 06 "Same on every device" paragraph; the `09` lines in `docs/09-new/claude-project-thread-wi0oct.md`.
