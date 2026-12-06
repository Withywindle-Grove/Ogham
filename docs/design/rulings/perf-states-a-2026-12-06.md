---
status: pending
milestone: speed for seven people (the performance architecture loop; the states of pa-10)
absorbed-into: nothing yet (the loop's spec, `docs/specs/`, is written from this file and `performance-architecture-2026-12-06.md`)
supersedes: nothing
---

# The performance loop's states, sitting A (2026-12-06)

Ruling pa-10 of `performance-architecture-2026-12-06.md` asked for one page with every state the loop makes visible. The design session asked five questions, one at a time, relayed by the driver, and two follow-ups came from the first drawing. Q1 to Q3 are Francis's; Q4, Q5 and the follow-ups were answered by the Fable advisor, for Francis (his rule of 6 December: every decision in this loop may be taken by a Fable advisor serving as a performance expert). The page: `../mockups/december/71-perf-states-sitting-a.html`, approved 2026-12-06 (the tablet by Francis, the phone by Claude after Home Two's re-audit). Round 2 (6 Dec), after Home Two's `impeccable critique` and `impeccable audit` (the page's "Findings" section): findings 1, 2, 5 and 6 ruled by the Fable advisor, for Francis (his words: "Fable advisor's choices"), pst-8 to pst-11; the phone's findings 3, 4, 8 and 9 are Claude's (the phone is Claude's to approve, 2026-12-03), pst-12 to pst-14; findings 7 and 10 stay notes.

Nothing here is built. The states are built after the store (pa-4) and only once the page is approved.

## The rulings

| Id | Question | Ruling | Who |
|---|---|---|---|
| pst-1 | A tap the database refused (HP, move an item, spend coin): what replaces its toast | The value goes back at once to the database's value, and the same toast turns in place into the error toast (the ✕ disc, no Undo); if the toast has already gone, a fresh error toast shows. The words say what happened and where things stand ("Not spent: Wren has 8 herons now, fewer than 12."), at most about 20 words (tr-19). The error toast of a refusal carries no Try again: the control itself is the retry. Frames 71-A1 to A4, P1. | Francis, "A"; the Try again part by the Fable advisor, for Francis |
| pst-2 | A tap that waits behind another | Nothing shows for the first second. After 1 s, the dashed "waiting" tag (`SyncTag`, 06 Offline and sync states) stands beside each value not yet saved, and goes when it is saved. The toast is the newest tap's; the log keeps the first one's Undo (tr-7). Frames 71-B1, P2. | Francis, "B" |
| pst-3 | A tab that shows its last content while fresh data arrives (B3) | The last content shows at full strength and stays tappable. Nothing for the first second; after 1 s the ⓘ "Catching up…" pill (`OfflinePill`, catching-up) stands in the header, before its icons, until the fresh data is in; values change in place. On a phone the pill takes its own row at the top of the page. Frames 71-C1, P3. | Francis, "B" |
| pst-4 | The server did not answer (B9) | At the top of the screen, the Error line "The server didn’t answer." with Try again, a secondary button, beside it (under it on a phone). Last content, if any, stays under it and works; with none, the line stands alone. "Check your connection" stays only for a device that is offline. A tap that got no answer goes back, with the error toast "The server didn’t answer." and no Try again. Frames 71-D1 to D4, P4. | Fable advisor, for Francis, "A" (06's existing part for that place; the Error pattern; no middle dot; no "just") |
| pst-5 | A screen emptied because access was taken away | "You can no longer see this." with one secondary button to a place they can still see; no reason, no name, no toast; a tap in flight goes back silently. Everything that named the thing goes in the same read: the header's title, the avatar, the browser tab's title, any tab or row that led there; the line stands under a nameless header. The same words in every case (a character, the stash, the campaign, a reveal taken back, a member removed, a role change). The button starts with a verb and names where it goes: "Go to the Scene", or "See your campaigns" when the campaign is gone; never disabled or absent. Frames 71-E1, E2, P5, P6. | Fable advisor, for Francis, "A" |
| pst-6 | The sentence the "Catching up…" pill opens on a tap (⚑ 1 of the first drawing) | "Showing the last values read. Fresh ones are on the way." No time is promised; the values are from this session, the store being in memory only (pa-3). Frames 71-C2, P3. | Fable advisor, for Francis |
| pst-7 | A warning sign on the Error line (⚑ 2 of the first drawing) | No sign. The drawing drops it and the built Error line (`.form-error`, `src/app/SignIn.css`) stays as it is: ▲ belongs to the warning colour's marks, the words are the label, and a mark on `.form-error` would change every error line, outside this loop. Frames 71-D1 to D3, P4. | Fable advisor, for Francis |
| pst-8 | A value a refusal or a no-answer sent back has no cue on the value itself (finding 1) | One short fade in place on the value that went back: an existing token colour (the press flash's `--tint`, behind the value), no movement, no layout change, no new words; the toast still carries the reason. With reduced motion, no fade: the toast stands alone. It applies to every refused or unanswered value (A2 to A4, D4, P1), never to pst-5's silent go-back: a mark there would hint at what was hidden (hard rule 5). The frames draw a still of its first moment, labelled in the caption; its length and curve are for the spec. | Fable advisor, for Francis, "A" |
| pst-9 | The tap's no-answer toast (finding 2) | "Not saved: the server didn't answer.", the refusals' pattern (it says the tap did not count). The Error line at the top keeps pst-4's words. For the spec: a tap that got no answer must not land later unseen (it is cancelled, or made safe by its command id); if it did land, the next read shows it in place. Frame 71-D4. Supersedes pst-4's toast words only. | Fable advisor, for Francis, "A" |
| pst-10 | The Error line moves content down when it comes (finding 5) | Kept as built (`.form-error`, `src/app/SignIn.css`). It moves the content down: noted, accepted. Revisited only if a floating pill is later wanted for it, not in this loop. Frames 71-D1, P4. | Fable advisor, for Francis, "yes, as written" |
| pst-11 | A screen reader on an emptied screen (finding 6) | Focus moves to "You can no longer see this." and that is the one announcement (no live region as well). It says only those words: no name, no reason (hard rule 5). For the spec; the drawing does not change. Frames 71-E1, E2, P5, P6. | Fable advisor, for Francis, "yes, as written" |
| pst-12 | The phone's "Catching up…" pill (findings 3 and 4) | On the phone the pill takes the top bar's title place while it shows (the tab bar already marks Pack), so the list does not move when it comes or goes. Tapped, its sentence opens under the bar in the page's flow, so it covers no row; the list moves only for the player's own tap, and back when a tap closes it. Replaces pst-3's "its own row" and the pop-up of the first P3. Frames 71-P3, P3t. | Claude (the phone) |
| pst-13 | The error toast's wrap on the phone (finding 8) | The toast's words wrap balanced (`text-wrap: pretty`), so a value such as "20." is not left alone on the last line. Frame 71-P1. | Claude (the phone) |
| pst-14 | Add item on the phone's Pack (finding 9) | Drawn where the built phone Pack has it: at the list's end, beside the count, its own width (`PackFoot`, `src/app/PackParts.tsx`; `.pack__add`, `src/app/PackScreen.css`). Drawing only. Frames 71-P2, P3, P3t. | Claude (the phone) |

## Notes (findings kept as notes)

- Finding 7: in dark mode the pop-up barely stands off the page and its shadow disappears (C2). Left as built (`src/ui/Dialog.css`); a hairline edge on dark pop-ups is a system change, for its own sitting.
- Finding 10: the back link "‹ The Reed Marches" is drawn 20 px tall. The build checks that the built header gives it a 44 px tap area.

## Left open

- No ⚑ left: the two of the first drawing are pst-6 and pst-7.
- Home Two's critique and audit are on the page, each finding with its outcome. The tablet frames go to Francis; the redrawn phone waits for Claude's re-audit.

## Not known when ruled

- The 1 s thresholds of pst-2 and pst-3 are a design choice, not a measurement; the seven-device pass (pa-7) may move them.
- How long a tap waits before it counts as "no answer" (pst-4) is technical, for the spec.
- The fade's length and curve (pst-8) are for the spec; the page draws only its first moment.
