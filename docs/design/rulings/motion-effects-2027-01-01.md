---
status: pending
milestone: motion effects (`docs/specs/motion.md`)
absorbed-into: `docs/design/look.md` and `docs/06-screens-and-design.md` (The standard look) as ruled, not built; the rows of the parts change with each ticket
supersedes: in part `toast-restyle-2026-11-25.md` (tr-7) and page 92 part 2 (2026-12-17): one toast at a time, and a tap elsewhere closes it. Both hold until the stack is built
---

# Motion effects (2027-01-01)

Page 125, `docs/design/mockups/december/125-motion-effects.html`, is the drawing: open it and tap. Francis approved all nine effects on it at 22:15 UTC ("all of the changes including swipe to buttons and expanded search (at all times)"), and Claude's reading of the search at 22:19 UTC ("You interpreted search correctly"). It is not a word to merge. After the approval, only words on the page changed: the notes at 3, 8 and 9, which still spoke of open questions.

| Id | Ruling | Whose |
|---|---|---|
| std-41 | The app moves only in the nine ways below. Each is short, starts at the thing that was tapped, and holds no tap back. With Reduce Motion on, the change is at once | Claude; Francis approved the page |
| std-42 | The picked mark glides to the tapped part, in a row of choices and on the phone's tab bar (125-1) | Francis |
| std-43 | A button that waits for the server turns into a ring after 0.2 seconds, and shows a tick only after the server's yes. An error brings the button's words back. An import fills its button from the left, with the percent (125-2) | Francis; the 0.2 seconds are Claude's |
| std-44 | Every search, on a page and in a pop-up, starts as an icon and opens on a tap, with the keyboard. Its ✕ empties it and closes it. An empty search closes when the person goes elsewhere; one with words stays open (125-3) | Francis; the closing is Claude's, in the approved drawing |
| std-45 | A ⋯ menu and the small pop-up grow from their button. They close at once, and one tap still closes the pop-up and presses what was tapped (125-4; #2755) | Francis |
| std-46 | Light and dark change in a circle that grows from the tap (125-5) | Francis |
| std-47 | Hit points and coins roll to the new number. Only the digits that change roll, in one step, with no number between (125-6) | Francis; the one step is Claude's, in the approved drawing |
| std-48 | A dragged row rises a little, and lands softly (125-7) | Francis |
| std-49 | Toasts lie in a stack of up to three, the newest in front. A tap on the stack spreads it, so that each Undo can be reached. Each goes after its own time; a spread stack waits. A tap elsewhere folds a spread stack and closes no toast. A swipe on a toast still closes it. When a toast shows, and its words, do not change (125-8) | Francis; the swipe and the last sentence are Claude's |
| std-50 | A row of the pack can be swiped to the left for Give and Drop. Its ⋯ does the same with a tap, and a tap on the row opens its pop-up as today (125-9) | Francis |

**What Claude advised and Francis did not take:** to keep the field open where a person comes to search (Add item, Memorise), and to leave the swipe out. The cost of std-44 there is one more tap.

**To show Francis before its build:** the real pack row with its ⋯ (std-50). Page 125 draws a bare row; the real one also has a star and a weight, and a phone has little room.
