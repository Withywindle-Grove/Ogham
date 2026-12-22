# Intent: pop-ups wide enough to read

Author: Francis · Date: 2026-11-30 · Status: done (pull request 333); accepted

## Problem
Pop-ups that hold reading text are too narrow on a tablet and on a desktop. Most of the screen stays empty while the text runs down a thin column. Francis, 30 Nov, after a picture of a rule's ⓘ pop-up on the campaign's Rules tab (one optional rule's text and a bullet per choice, about 440 px wide on a wide screen):

> "I earlier asked that patron's pop-up sheet be widened to use more screen real-estate and make it easier to read. I'm seeing the same issue here in the rules tab. I want to do a sweep of pop-up sheets to see how many are impacted in this way (too small) - afterwards I'd like to do a loop to fix them."

The sweep (30 Nov) found 64 pop-ups. 3 are too narrow for their text: book entries opened as a pop-up, a rule's ⓘ, and a call to adventure on the GM's place card. 12 more are borderline, among them the Rules tab's "Change…?" pop-ups, the mode's procedure, the rest rule and a hook's edit box. Each of these is 440 px wide, so its text column is 416 px against the app's 520 px reading width. Book entries are already fixed by loop 5b (wbp-1 to wbp-3).

## Outcome
On a tablet and on a desktop, a pop-up that holds reading text is wide enough to read at a glance: its text keeps the reading width, and it uses the screen's room instead of a thin column. Short choices and small forms stay as they are.

## Touches
Layout only: the pop-up widths and where a pop-up opens on a tablet and on a desktop (06, "Pop-up widths"). No data, permissions or events.

## Constraints
- Already ruled, not built: row S-24 of the app sweep (`docs/plans/app-sweep.md`; fb7-4, fb7-7). On a tablet, pop-ups open centred and fit their content, 440 to 720 px, on every screen but the Player tab. This loop builds that ruling; it does not start again.
- Mockups first: one picture per screen family before anything is built.
- The phone keeps the sheet from the foot.
- Prime directive: calm screens, text readable at a glance.

## Also in this loop
- A fact that names a book entry shows its link, cut from loop 5b at sitting C (sc5b-1). It needs a new part: a link inside prose, with a tap target of at least 44 px.

## Out of scope
- The Player tab's pop-ups (ruled apart in fb-7).
- New content in any pop-up; only width and placement.

## Open questions
- ⚑ Which of the 12 borderline pop-ups are in? The sweep checked only 3 of the 15 in a picture; the rest rest on reading the code.
- ⚑ Does a rule's ⓘ stay beside its button, or open centred like the others?
- ⚑ A wide pop-up on an upright tablet (820 px): the same rule, or full width less the margins?
- ⚑ On a desktop window wider than a tablet: S-24's 720 px cap, or wider? (The wide-window intent of 2026-11-19 was ruled Later, in the sweep.)

- ⚑ How a link inside a fact looks and how it is tapped, so the target reaches 44 px without breaking the line.

Francis, 30 Nov, on the draft: "it's too narrow on a tablet and a desktop, otherwise, ok".
