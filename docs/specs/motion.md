---
status: written 2027-01-01; not built
loop: motion effects, a loop of its own
rulings: docs/design/rulings/motion-effects-2027-01-01.md (std-41 to std-50), docs/design/rulings/row-of-choices-2027-01-01.md (std-51)
intent: docs/intents/2027-01-01-motion.md
mockups: december/125-motion-effects.html, 125-1 to 125-10, approved 2027-01-01 (Francis, on the page itself); the phone approved 2027-01-01 (Claude)
migrations: none
order: after the town (PR 2354) and bundle 6 are on main. MOT1 first
parent: #2819
tickets: MOT1 #2820, MOT2 #2821, MOT3a #2822, MOT3b #2823, MOT4 #2824, MOT5 #2825, MOT6 #2826, MOT7 #2827, MOT8 #2828, MOT9 #2829, MOT10 #2830, MOT11 #2831
---

# Spec: motion effects

Nine short movements, built into the shared parts. Page 125 is a working sample: where a line here and the sample differ, the line wins.

**In plain words, for Francis:**
1. Each effect goes into the part that all screens share. You will see it everywhere at once.
2. **Every search becomes an icon.** In Add item and Memorise that is one more tap than today.
3. **A toast no longer closes when you tap elsewhere.** Up to three stay in a stack, each for its own 3 seconds.
4. Nothing moves on a device that has Reduce Motion on.
5. **The row of choices gets a new look,** from your picture: a light rose track and a raised white pill, with no lines and no red edge.
6. No database change and no new library.
7. **The swiped row waits for one more picture:** the real pack row with its ⋯, on a tablet. You see it before it is built.
8. Nothing was tried in Safari yet. The sample ran in Chrome only. Each ticket that Safari can break has a Safari run.

## Problem Statement

A tap changes the screen with no movement. The person does not always see what changed, where a menu came from, or that the app still waits for the server.

## Solution

| Effect | Where | Frame | Ticket |
|---|---|---|---|
| The mark glides | Rows of choices, tabs of a sheet, the phone's tab bar | 125-1 | MOT1 |
| The button becomes its progress | Each button that waits for the server; Import | 125-2 | MOT2, MOT3a, MOT3b |
| The search opens from its icon | All 14 searches | 125-3 | MOT4, MOT5 |
| The menu grows from its button | ⋯ menus, the small pop-up, the small question | 125-4 | MOT6 |
| The dark mode wipe | The Theme row | 125-5 | MOT7 |
| The number rolls | Hit points, the purse | 125-6 | MOT8 |
| The row lifts | Every list that can be sorted by hand | 125-7 | MOT9 |
| The stack of toasts | The whole app | 125-8 | MOT10 |
| The swiped row | The things of a person's pack | 125-9 | MOT11 |

## User Stories

1. As a player, I want the picked mark to glide to my tap, so that I see what changed.
2. As a player on a phone, I want the tab bar's mark to glide, so that I see where I went.
3. As a person who saves, I want the button to show that it waits, so that I do not tap again.
4. As a person who saves, I want the tick only after the server's yes, so that I can trust it.
5. As a person whose save failed, I want the button back with its words, so that I can try again.
6. As a person with a fast connection, I want no ring for a quick save, so that nothing flashes.
7. As a GM who imports a pack, I want to see how far it is, so that I know that it still works.
8. As a reader of a long page, I want the search out of the way until I need it, so that the page is calm.
9. As a person on an iPhone, I want the keyboard with the same tap that opens the search, so that I do not tap twice.
10. As a person who uses a keyboard, I want Escape to close the search and put me back on its icon, so that I do not lose my place.
11. As a player, I want a menu to grow from its button, so that I know what it belongs to.
12. As a player, I want a menu to close at once, so that it never slows me.
13. As a person at a dark table, I want the theme to change in one soft movement, so that it does not flash.
14. As a player who loses hit points, I want the number to roll down, so that I see that it fell.
15. As a player who taps − five times quickly, I want the right number at once, so that the roll never lags.
16. As a person who uses a screen reader, I want to hear the whole new number once, so that the roll does not disturb me.
17. As a player who sorts a list, I want the row to lift and land, so that I see what I hold.
18. As a player who drops two things quickly, I want both Undos, so that the second does not take the first away.
19. As a player, I want the stack to wait while I read it, so that an Undo does not go under my finger.
20. As a player, I want to swipe a thing for Give and Drop, so that I need fewer taps.
21. As a player who does not swipe, I want the same actions by a tap, so that nothing is hidden from me.
22. As a person with Reduce Motion on, I want every change at once, so that I do not feel ill.
23. As the GM, I want the Scene as fast as today, so that the table does not wait.

## Implementation Decisions

Each is Claude's technical choice, unless a ruling stands beside it.

**For every ticket**
- Only `transform`, `opacity`, `clip-path` and, for the search field alone, `width` move. Nothing on a page is measured again at each step.
- The times and the curve are tokens in `tokens.css`. They come with MOT1: glide 220 ms, grow 180 ms, morph 260 ms, wipe 450 ms, roll 260 ms, one shared curve. 06, Shapes gets their row.
- A tap during a movement acts at once, on the new state.
- Under `prefers-reduced-motion: reduce` no animation runs, and the last state shows at once. Both browser test set-ups ask for it already, so a still picture changes only where a ticket says so.
- No new dependency.

### MOT1: times, the new look of the row of choices, and the gliding mark (std-42, std-51)
- The look of frame 125-10, in place of the lines, the wash and the edge: the track, the raised pill, muted words. Four new tokens: the track, its hair line in dark, the pill, its shadow (`--choice-track`, `--choice-track-line`, `--choice-pill`, `--choice-pill-shadow`; `--track` is in use already). 06, Design tokens gets their rows. Frame 125-1 still draws the old look; 125-10 wins.
- The pill stands 4 px inside its part. The part keeps its 48 px, so no row changes its height and a tap has all of it.
- A row of more than one line, and the list, have the same pill and a track corner of 24 px.
- A row whose parts act at once (`answers`, `reaction`) keeps today's look and has no mark. So does the button group in rows of three (Make an item's six types, pt-38): it is no joined row.
- ⚑ **One row needs a mark of its own before the build:** in the GM's pop-up of a shop, a make that players do not see has muted words (`quiet`, #2260). In the new look every part that is not chosen has muted words. Claude's proposal: the closed eye before its word. Francis sees a picture first.
- Forced colors (a device's high contrast): the track and the pill each have an edge.
- The row has one mark element behind clear parts. The mark takes its place from the picked part and moves by `transform`. The app measures again when the row's size changes.
- It holds for every shape of the row: one line, `two`, `list`, `words`, `slide`. In a shape of more than one line, the mark also moves down and changes size.
- A row whose parts have a tone of their own (`data-tone`) keeps the tone: the mark takes the tone of the part it goes to.
- With no part picked there is no mark, and every word is in ink (std-51c). The first pick shows it in place, with no glide.
- The phone's tab bar keeps its mark above the tab (A11). The mark moves at the tap, before the page is ready.

### MOT2: the waiting button, and Import (std-43)
- One shared part draws the three states: words, ring, tick. It reads the `aria-busy` of today, and the guard against a second tap stays as it is.
- The ring comes after 200 ms. A faster answer shows no ring and no tick.
- The tick stays 1.2 seconds, or goes with the pop-up when that closes. It never holds a pop-up open.
- The circle is cut with `clip-path`, so the button and its neighbours keep their places.
- The waiting words of today ("Saving…") stay for a screen reader, and for a person with Reduce Motion on.
- A tap that the app shows at once (the device copy) has no ring.
- Import: while an import runs, the library's import button fills from the left with the count that the import card shows (`Running`, `src/app/ImportCard.tsx`: maps done of all maps). With no count yet, it has the ring. It never shows a percent that the app does not know. The card and its bar stay as they are.
- MOT2 moves the buttons of sign in, campaigns, the library and the pack preview. MOT3a and MOT3b move the others.

### MOT3a and MOT3b: the other waiting buttons
- MOT3a: the buttons for characters, players and the GM. MOT3b: those for things, the sheet, statuses, portraits and the log.
- Every other button with waiting words takes the shared part. None keeps words of its own for waiting beside it.
- Not these: a line that says that a page opens ("Opening…", "Loading…"), and a line that is no button.

### MOT4: the search part, and the pages (std-44)
- One shared search part replaces the field that each page builds today. It keeps the behaviour of `searchDone` (the keyboard's Done closes the keyboard).
- The icon is a button of 44 px with the name of the search. A tap grows the field to the left over its row, and sets the focus inside the same tap. Without that, an iPhone shows no keyboard.
- ✕ empties and closes. Escape does the same and puts the focus back on the icon. When the focus leaves an empty field, it closes. A field with words stays open, and is open when the person comes back to the page.
- What the open field covers (a heading, a row of types) is out of reach until it closes. It never covers the list.
- Pages: the library, the rules browser, the GM's reference, encounter tables, the stock table, the changes of an update, the equipment sheets, a town's lists.

### MOT5: the search in the pop-ups where a person picks
- Add item (both), first spells, Memorise, languages, statuses. Same part, same behaviour. In a pop-up with no title the icon stands in the first row, left of the ✕ and never under it.
- "Make “…”" in Add item still takes the typed words.

### MOT6: menus and small pop-ups (std-45)
- They grow from the corner or the point at their button, from half size.
- Places are measured with the layout size, not the drawn box: the drawn box is small in the first step and would give a wrong place.
- Closing has no movement. The one-tap rule (#2755) and its tests stay.

### MOT7: the dark mode wipe (std-46)
- It uses the browser's View Transitions. A browser without them changes at once.
- It starts at the tap, or at the middle of the part for a keyboard. "Device" wipes only when the theme really changes.
- The page takes taps during the wipe.

### MOT8: the rolling number (std-47)
- Hit points in the HP box and the coins of the purse. A change from another device rolls too.
- Up for more, down for less. A new tap during a roll goes straight to the newest number.
- The fade of a value that was sent back stays (pst-8), and that value does not roll.
- The digits are hidden from a screen reader, which reads the whole number once.

### MOT9: the lifted row (std-48)
- Scale 1.04, the pop-up's shadow and an edge while held; a soft landing at the end. In the shared sortable list, so in all four places at once. The circles of the marching order lift already (mc-1): they get the landing only.
- How a drag starts, the arrow keys and what is saved do not change.

### MOT10: the stack of toasts (std-49)
- The host holds up to three toasts. A fourth sends the oldest away; the log keeps its Undo.
- Each toast has its own time and its own bar. All wait while the stack is spread, or while a finger, a pointer or the focus is on it.
- A tap on a stack of two or more spreads it. A tap elsewhere folds it, and also does what it tapped. Undo and the action button act at once, in a folded stack for the front one only.
- A swipe on a toast closes that one. An error toast keeps its 6 seconds.
- What replaces a toast by its own id today (a waiting word and its answer; a burst of −) still replaces that one and adds none.
- The places above a sheet and above Add item stay: the whole folded stack keeps clear of them.
- This ticket takes "ruled, not built" out of 06 and changes "Toasts with Undo" and the Toast row.

### MOT11: the swiped row (std-50)
- **First a picture of the real row for Francis:** star, icon, name, weight, ⋯, at 1180 and 375 px, with a long name. No build before his yes.
- The row is a sideways scroll of the browser with two stops, so that the page's own scroll wins for a finger that goes up or down.
- Give and Drop do what the thing's pop-up does, with the same questions and the same Undo. A thing that cannot be given or dropped has neither, and no ⋯.
- One row is open at a time. Every row of a person's own pack, and of a pack that the GM may change; not the lists of Load, Add item, Divide or the Party Stash.

## What goes

| On the screen today | Now | Francis |
|---|---|---|
| The open search field, in 14 places | goes: an icon that opens it | yes, 2027-01-01, 22:19 UTC |
| The words in a search field ("Search items") | stay, in the open field; the icon's spoken name | as drawn |
| A tap elsewhere closes a toast | goes: it folds the stack | yes, 2027-01-01 (125-8, said on the page) |
| A new toast takes the place of the old one | goes: it lies in front of it | yes, the same |
| A swipe on a toast, its bar, its times, its Undo | stay | |
| "Saving…" and its like on a button | the ring shows in their place; the words stay for a screen reader and with Reduce Motion on | yes, 2027-01-01 (125-2) |
| The import card and its bar | stay | |
| The lines, the wash and the red edge of a row of choices | go: the track and the raised pill | yes, 2027-01-01, 23:26 and 23:46 UTC (125-10) |
| The same on rows that act at once, on chips and on list rows | stay | told, 2027-01-01 |
| The tap on a pack row, its star, its weight | stay | |

Nothing else goes or moves.

## Testing Decisions

- A test checks what a person gets: the picked part, the words heard, the number, which toasts stand, which Undo ran. It does not check a time or a style.
- Prior art: the tests beside each shared part, and the layout checks in a real browser. One layout check for each part runs with movement on: at the end of the movement, the part is where the still one is.
- Each part: with Reduce Motion on, no animation runs.
- MOT2: a fast answer, a slow one, a refused one. MOT8: five quick taps. MOT10: two drops and the older Undo; a fourth toast; a toast over a sheet.
- MOT4, MOT5, MOT7 and MOT11 have a WebKit run by hand (`docs/testing.md`). The iPhone's keyboard can only be tried by Francis on the preview.
- MOT1 and MOT6 measure the Scene before and after, with `npm run perf:count` and `npm run perf:feel`. A slower first show stops the ticket.

## Out of Scope

- The effects in Francis's two pictures that he did not ask for.
- A swipe on any other row. A setting for movement in the app.

## Further Notes

- The source of the sample: the private notes repository, `scratch/motion-effects/`.
- The counts on `main` at f2b88bd9: 14 searches; 42 waiting buttons in 31 files (MOT2: 9 in 8; MOT3a: 17 in 11; MOT3b: 16 in 12); 44 files that use a joined row or the tab bar (the change is in the part, not in them); 4 sortable lists.
