---
status: absorbed
milestone: December first play (loop 5b, the town, the rest: piece I, ticket #276; before 5 December)
absorbed-into: docs/specs/town-rest.md (rulings line; User Story 51; Piece I; "To check, not to ask"), docs/09-decisions-log.md (2026-11-30, tri-1 to tri-4), docs/10-open-questions.md (Later: the drop of page references into a GM's book)
supersedes: nothing as a file. tri-3 names the line the spec's "place's one GM line" (plan dec-16-town-carry ⚑ 7, 2026-11-25) meant; it does not change that ruling
---

# The town, the rest: piece I, the eyes on a place's sheet (2026-11-30)

**Ruled.** Francis answered "A" to each of the four questions, one at a time, on 30 Nov 2026 in the driver's chat, after the options as drafted below. For ⚑2 he was told the toast's words have no frame and "Shown: The Lantern Chapel and its description" is a proposal; they are seen on the built screen at sitting C. The questions came from the stop report of ticket #276 (piece I of `docs/specs/town-rest.md`, never cut). The ids are `tri-1` to `tri-4`.

## Rulings

| Id | ⚑ | Ruling | His words |
|---|---|---|---|
| tri-1 | 1 | Piece I goes ahead. Page references into a GM's book in a shown piece's words stay a known gap (mc-72 stays ruled, unenforced; the to-do in `supabase/tests/dec-3-town-hidden.test.ts` stays open). The drop is sized after 5 December with pf-15's app side. Before first play, the pack's player text is searched for page numbers by hand (pack work) | "A" |
| tri-2 | 2 | An eye on a part of a place whose row in "Places in town" is hidden shows the row in the same tap (`town.showPlace`, as built, with the town too if players don't see it yet). One toast names both; its Undo closes both if this tap opened the row. The database's rule that a part never arrives ahead of its place stays | "A" |
| tri-3 | 3 | "The place's one GM line" is the pack's one line for the place (`identity`, as the town's list shows it): on the sheet only when the place has no description, with the crossed eye and "Only you see this." (l4-2), never sent | "A" |
| tri-4 | 4 | The first tap on a place nobody has touched uses the built commands, no migration: up to three lines, all the GM's alone (`town.showPlace`, `place.fromPack`, `town.showPiece`), one toast. If a later step fails, the first is put back, or the toast says what stayed done | "A" |

The draft as it was put to him follows, unchanged except for this header and the closing sections.

**Ask in this order: ⚑1, ⚑2, ⚑3, ⚑4.** ⚑4's answer depends on ⚑2's.

Invented names throughout: the town is Reedmouth, the place is The Lantern Chapel.

## In one look

| ⚑ | The question | Recommended | Migration | Delays piece I |
|---|---|---|---|---|
| 1 | A page number into a GM's book, inside words the GM shows | A: piece I goes ahead; the drop is sized after first play | No | No |
| 2 | An eye on a part of a place whose own row is still hidden | A: the tap shows the place too | No | No |
| 3 | Which line is "the place's one GM line" | A: the pack's one line for the place | No | No |
| 4 | What the first tap on an untouched place writes | A: the built commands, up to three lines | No | No |

With A four times, piece I goes back to a fresh builder with no migration and no push.

## ⚑1. A page number into a GM's book, in a part the GM shows

**In plain words.** A pack's text can say "see p. 31". Francis ruled (mc-72, 2026-11-12) that a player keeps such a reference when it points into a players' book, and loses it when it points into the GM's. Nothing does that yet.

**Can a player see one today? Yes, wherever the words hold one.**

| Where | Today | Evidence |
|---|---|---|
| A part of a place in town (this piece) | Not yet: no screen opens these eyes. From the day piece I ships, yes | `town.showPiece` is called by no screen, only by its tests (`src/modules/expedition/townParts.ts`) |
| A shown piece of any other place, or of the town itself | Yes, already | `public.scene_pieces` sends the words through the same strip (`20261122150000_c15f_reads_as_player.sql`, line 42) |

- The strip (`private.plain_link_text`, newest in `20261113200000_players_never_get_link_ids.sql`, line 29) turns a mark into its label and leaves plain words alone. A reference into another book, written as a mark with the label "p. 31", comes out as "p. 31". A bare "p. 31" passes untouched. It never asks whose book.
- The app does the same when a place is made (`composePackPlace`, `src/modules/expedition/placeFromPack.ts`, line 194), so the stored words no longer say which book a page was in.
- No pack can yet say whose book is whose. The reader keeps a book's title only when it is plain words (`readSourceTitles`, `src/modules/library/sourceTitles.ts`), and the pack checker notes the ruled form as a mistake (`scripts/pack-additions.mjs`, line 63). 07 says of pf-15: "Accepted in principle; final once the app's side is sized."
- The to-do is still a to-do: `supabase/tests/dec-3-town-hidden.test.ts`, line 236.

**How bad is it?** What leaks is a page number, in words the GM has read and chosen to show. It is clutter and a small tell, not a secret. A place's own source page is not in its pieces: it goes to the GM's notes.

**Not checked:** whether any pack at the table has a page number in a place's words for players. The private packs are not on this machine.

| | Option | Cost |
|---|---|---|
| **A** | **Piece I goes ahead now. The to-do stays open, named as a known gap. The drop gets its own sitting after 5 December, with pf-15's app side sized.** Before first play, the pack's text for players is searched for page numbers (pack work, no code) | No migration. No delay. The gap is real until then |
| B | Drop them when a place is made from its pack (on the GM's device), and teach the app and the checker pf-15's "whose book" | No migration. A new ticket of its own, about one builder. The GM's own copy loses the reference too, against mc-72's "the GM's sheet shows all". Places already made keep theirs. Piece I need not wait for it |
| C | Drop them in the database's reads for players | A migration Francis pushes, on reads of hidden data: the strip is called in six places in the newest reads file alone. Pieces must also keep their marks when made, which they do not today. Not sized. If piece I waits for it, 5 December is at risk |

**Why A.** The eyes are never cut and the harm is small. B and C both need pf-15 built first, which nobody has sized. C is the one that matches "hidden means hidden" (hard rule 5) and keeps the GM's view whole, so it is the likely end state: worth its own sitting, not a rush.

**Against A.** It ships a ruled behaviour unenforced, knowingly. If Francis holds a page number to be hidden data, the answer is C and piece I waits.

## ⚑2. An eye on a part of a place whose own row is hidden

**In plain words.** The GM opens The Lantern Chapel from the town's list and taps the eye on "The lantern". The chapel's own row in "Places in town" still has its eye closed. Today's rule in the database: players get a place's parts only while that row is shown (and the town is). So the tap would show nobody anything, and say nothing about it.

Evidence: `private.town_parts_for` (`20261122150000_c15f_reads_as_player.sql`, line 330) asks for the row's `shown` to be true and for the town to be shown. That test was the lead's, narrower than tr-1 (`docs/plans/briefs/dec-3-w4b-w4c-place-in-town-brief.md`, step 5, test 4): "a part of a place the players have not been shown never arrives ahead of the place".

| | Option | Cost |
|---|---|---|
| **A** | **The tap shows the place with the part**: the row's eye opens in the same tap, as the first place shown in a town already shows the town with it. The toast names both | No migration. In piece I. One more log line on that tap (see ⚑4). The players learn the place's name and number: a shown part carries the place's name anyway |
| B | The part alone. Players see it once the GM opens the row's eye. The toast says so | No migration. In piece I. A GM at the table shows a thing and nobody sees it. With ⚑4 it also costs an untrue log line, or a migration |
| C | The eye refuses with a pop-up: show the place first | No migration. In piece I. Two taps where one would do, and a trip back to the list |

**Why A.** Fewer taps, and the tap does what the GM meant. It reuses the built `town.showPlace`, which also shows the town when the players do not see it yet. It keeps the database's rule as it is.

**Against A.** One tap reveals more than the thing tapped. And a town with no description refuses, with the built words "Players see Reedmouth once a piece of it is shown: add a Description to the place first."

**One state stays under any answer:** a row the GM hides later keeps its parts' eyes open on the sheet, and players see none of it. No frame draws a word for that; none is proposed here.

## ⚑3. Which line is "the place's one GM line"

**In plain words.** The spec says: "Only the place's one GM line, shown when the place has no description, carries the crossed eye." No frame and no ruling says which line that is. The builder guessed a service's note.

| | Option | Cost |
|---|---|---|
| **A** | **The pack's one line for the place**: the few words the GM's town list already shows under the place's name. On the sheet it shows only when the place has no description, with the crossed eye, and is never sent | No migration. In piece I: the list has already read it |
| B | A setting's service's note (the builder's reading) | No migration. In piece I. A service has no parts and no eyes, so the crossed eye would stand alone |
| C | No such line for 5 December: a place with no description shows today's hint and nothing carries the crossed eye | Nothing to build. User Story 51 goes unbuilt: a cut Francis has to say yes to |

**Why A.** The words come from the stack this sheet was carried from: "the place's one line for the GM (shown only when the pack gives no description) is not a piece and has no eye's place" (`docs/plans/dec-3-the-whole-town.md`, the #870 round). 07 calls a place's `identity` "the one line under the title" and lists it as the GM's. The app already reads it for the list (`loadPlaceLines`, `src/modules/expedition/placePlay.ts`, line 261).

**Against A.** The stack's own code is not in this repository, so this is read from its notes, not from its sheet. TW2 draws the crossed eye on a different thing, a GM's part ("The tally"), which the same notes say is not on the sheet: nothing reads it.

**For the builder, as TW2 draws it:** the crossed eye sits in the eye's slot, and its spoken name is "Only you see this." (l4-2, sitting A). A place with no description, no parts and no such line keeps the built hint.

## ⚑4. The first tap on a place nobody has touched

**In plain words.** A place in town has no row of its own until one is needed, and the town's list has no entry for it until the GM first touches its row. The database refuses to show a part of a place the town's list does not hold ("That piece isn't in a place in this town any more."). So the first tap has to write more than the show.

Evidence: `private.town_part_of` (`20261115130000_dec_3_w4b_w4c_place_in_town.sql`, line 36) needs the list to hold the place's key. The key is written only by the row's eye or "Open today" (`withEntry`, `src/modules/expedition/town.ts`, line 269).

**If ⚑2 is A, the problem mostly goes away:** showing the place writes the entry, truthfully. What the log shows then (all three lines are the GM's alone):

| The first tap, when | Lines | What the log says |
|---|---|---|
| The row is hidden and the place was never made | 3 | "showed players The Lantern Chapel in Reedmouth" · "added The Lantern Chapel from a pack (4 pieces, unshown)" · "showed the party “The lantern…”" |
| The row is shown, the place never made | 2 | the last two |
| Any later tap | 1 | the last one |

| | Option | Cost |
|---|---|---|
| **A** | **The built commands, no migration.** Up to three lines on the very first tap, one after. One toast. Its Undo hides the part and closes the row's eye again if this tap opened it; the place's own row stays made (only the GM ever sees it) | No migration. In piece I. The builder confirms the Undo of two steps in `pr-text.md`; if only one can be undone, the toast says the place stays shown |
| B | A migration: the database accepts a pack's place under the town before the list holds it | A migration Francis pushes (a function replaced, no data touched). It is the test the players' read uses too; that read keeps its own "the row is shown" test, so by the code players get nothing new. Carried by #276 or a ticket before it. Piece I waits for the push. Saves a line only if ⚑2 is B |
| C | A migration: one new database call does the whole first tap. One line, one Undo | The largest: new code on the path that shows hidden data. Not sized. After 5 December at the earliest |

**If ⚑2 is B instead,** A here has to write the list's entry with "Open today" unchanged, and the log reads "opened a place in town in Reedmouth" when nothing was opened. Then B is the better answer, and piece I waits for a push.

**Why A.** Every line is true and none reaches a player. No push before 5 December.

**Against A.** Three lines for one tap is noisy in the GM's log. If the second or third step fails, the row is left shown with nothing under it: the builder must put the first step back, or say so.

## Not checked, not drawn

- No database test and no screen was run for this draft: every claim is read from the code at `town-rest` fa0d9f7.
- The private packs: not on this machine (⚑1).
- The stack's sheet: not in this repository (⚑3).
- Whether a place made from a pack under a town always carries its parent, as `town_part_of` needs: the builder's new database case covers it; not read here.
- Nothing visible is drawn here. Two things have no frame: the toast's words when one tap shows a place and a part (⚑2 A), and the GM line in place on a sheet with no description (⚑3 A; TW2 draws the crossed eye, on another line). Proposed toast words, by the built pattern "Shown: Reedmouth and The Lantern Chapel": "Shown: The Lantern Chapel and its description".

## Docs to update (done in this commit)

- `docs/specs/town-rest.md`: the rulings line; User Story 51; Piece I (tri-2, tri-3, tri-4; tri-1's known gap); "To check, not to ask" (the mc-72 line).
- `docs/09-decisions-log.md`: the four lines below.
- `docs/10-open-questions.md`, Later: the drop of page references into a GM's book (tri-1).
- Not changed: `docs/07-content-packs.md` (pf-15 stays "accepted in principle"; tri-1 is A). The test to-do and ticket #276 are the builder's and the driver's.

## 09 lines

- 2026-11-30 — [perm] Piece I ships with page references into a GM's book not yet dropped from a shown piece's words (mc-72 stays ruled, unenforced); the drop is sized after 5 December with pf-15's app side, and before first play the pack's player text is searched for page numbers by hand — Francis, "A"; a page number in words the GM chose to show, and no pack can yet say whose book is whose — design/rulings/town-rest-i-2026-11-30.md (tri-1)
- 2026-11-30 — [expedition] An eye on a part of a place in town whose row is hidden shows the row in the same tap (one toast naming both; Undo closes both if this tap opened the row); the database's rule that a part never arrives ahead of its place stays — Francis, "A"; a GM who shows a thing means it to be seen — design/rulings/town-rest-i-2026-11-30.md (tri-2)
- 2026-11-30 — [ui] "The place's one GM line" on a place in town's sheet is the pack's one line for the place (`identity`), shown only when the place has no description, with the crossed eye and "Only you see this.", never sent — Francis, "A"; the stack's own note and 07's "the one line under the title" — design/rulings/town-rest-i-2026-11-30.md (tri-3)
- 2026-11-30 — [expedition] The first tap on an eye of a place nobody has touched uses the built commands, no migration: up to three lines, all the GM's alone, one toast; if a later step fails the first is put back or the toast says so — Francis, "A"; every line true, none a player's, no push before 5 December — design/rulings/town-rest-i-2026-11-30.md (tri-4)
