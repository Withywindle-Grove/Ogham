---
status: absorbed
milestone: December first play (look of the app follow-up, issue 1127)
absorbed-into: 05 Player screen; 06 Top row, Tab bar, Drawer, Divider handle, Folded rail rows, Status ring, Notices box; 09 (2026-12-11 mpd lines)
supersedes: mpa-1 to mpa-5 (`menu-put-away-a-2026-12-11.md`); the tablet's and PC's top-row Log, Reference and ⋯ at a campaign's top level; the notices box in the player's head (tablet and PC)
---

# The ≡ menu on a tablet, sitting A2 (2026-12-11)

Issue: #1127. Replaces the tabs-in-the-top-bar design of the same evening (mpa-1 to mpa-5, approved 21:46 UTC, never built). mpa-6 (the hit points tile at 1024) stands. Pictures: real screens with a style override, `docs/design/mockups/december/png/89-D1` to `89-D6` (drawn by `/mnt/project-files/menu-put-away/drawer/draw3.cjs` on the layout harness). Read with: 06 Drawer, Top row and Tab bar rows; lr-4, mn-1, mn-2.

## Approvals

- Frames 89-D1 to 89-D6 (tablet landscape, upright tablet, PC): APPROVED by Francis, 11 Dec 2026 23:09 UTC ("Go"), after the comments below.
- Phone: no change (it already has ≡ and the drawer, and keeps its bottom tab bar), so nothing for Claude to approve.
- Not run before he saw them: `impeccable critique`. The pictures are the built app's own parts (the phone's drawer, the existing icons), moved.

## How it went

1. Francis, 22:40 UTC (look thread): the name and title go back to the header, so the statuses and notices get their space back.
2. Francis, 22:49 UTC: a header with ≡ and the notices on the left, the title in the middle; ≡ opens a side menu ("Much cleaner design I think"). First pictures D1 to D5.
3. Card, 23:02 UTC: tabs stay in the bar too; corrected in words 23:03 UTC: "Only inside hamburger".
4. Francis, 23:02 UTC: "Shift the icons on the right to the left menu and give them words, except messages." 23:03 UTC: "messages on right hamburger and notices on left".
5. Francis, 23:06 UTC: "Remove duration from statuses - the keep words and the ring tells duration. Tapping provides full details."
6. Card, 23:38 UTC: a notice with a one-tap action stays in the head while it has the action (mpd-8).
7. Standing rule (11 Dec): "Party", not "Company", in the menu.

## Ruled

| id | Ruling | Source |
|---|---|---|
| mpd-1 | On a tablet (upright and landscape) and a PC, at a campaign's top level (the player's Player, Scene, Pack, Magic; the GM's Scene, Players, Rules; the GM's view of a player), there is **no menu column and no tab row**. The top bar holds, on the left, one rounded group with ≡ and Notices; in the middle, the screen's title (the player: name and title, "Brannoch Fenward, the Bog folk, Warden"; the GM: the campaign's name); on the right, Messages alone. Log, Reference and ⋯ leave the bar. The title cuts with "…" first. | 22:49, 23:02, 23:03 UTC; 89-D1, 89-D3, 89-D5 |
| mpd-2 | ≡ opens the phone's drawer (06 Drawer) on a tablet and a PC too. Its first group, **Sections**, holds the screen's tabs, icon and words (the open one in the Selected wash with its edge, `aria-current="page"`), then **Log**. The GM's Players keeps its words while something waits ("Players, 1 waiting"); a badge's count stays in its words. **Reference** is the first row of "As the GM". The other groups and the foot are the phone's. Changing tab is ≡, then the tab. | 23:03 UTC; 89-D2, 89-D6 |
| mpd-3 | The notices box leaves the player's head. The Notices button (the banner icon, 44 px) in the bar's left group opens the same notices; a badge counts the new ones (the tab badge's look; none at 0), named "Notices, 2 new". The GM's Notices counts what waits for the GM (today's Players words) and opens Players. | 22:49 UTC; 89-D3, 89-D4, 89-D5 |
| mpd-4 | The player's head holds the portrait and the statuses only (the title line goes: it is in the bar). Each status shows its ring and its name, never its duration words, at every tablet and PC width; a tap opens its full details, as today. Screen readers keep the duration in the status's name. The phone's head is unchanged. | 22:40, 23:06 UTC; 89-D1, 89-D3 |
| mpd-5 | The drawer says **Party** and **Parties** (today's Company, Companies). | standing rule, 11 Dec; 89-D6 |
| mpd-6 | A sub-screen (a back link to its parent: "‹ Players", the Party stash, the full sheet) keeps its top row as built; ≡ shows only at a campaign's top level, as on the phone. | the phone's Drawer row; Claude |
| mpd-7 | The GM's rename and sigil: the campaign's name in the bar's middle is the tap (with its sigil before it when it has a picture), named "Rename <campaign> and change its sigil". A retired campaign's mark (lock and "Retired", its pop-up with Bring back, mn-2) stands in the bar's left group after Notices. | Francis, card, 23:18 UTC ("Tap the name in the bar"); the Retired mark's place carried from mpa-5; not drawn |
| mpd-8 | A notice that holds a one-tap action ("No light" with its Light button) shows in the player's head as a strip beside the statuses, only while it has that action; the strip wraps and never runs under the rings. Every other notice is only behind the bar's Notices. The bar's badge counts it too. | Francis, card, 23:38 UTC ("In the head, only while it has an action"); not drawn |
| mpa-6 | Stands: at 1024 the hit points tile takes 60% of its row. | `menu-put-away-a-2026-12-11.md` |

**Retires** (with mpa's list): the landscape column, B15's fold, lr-4's `DividerHandle`, mn-1's `useNavCollapsed` and its key, the folded sigil, the upright tablet's tab row, and the top-row Log, Reference and ⋯ at a tablet's and PC's campaign top level.

Docs to update (docs-sync, after the build): 06 Top row, Tab bar, Drawer, Divider handle rows; 06 "Same on every device"; `09` line in `docs/09-new/claude-project-thread-sgvbep.md`.
