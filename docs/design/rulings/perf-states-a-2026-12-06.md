---
status: pending
milestone: speed for seven people (the performance architecture loop; the states of pa-10)
absorbed-into: nothing yet (the loop's spec, `docs/specs/`, is written from this file and `performance-architecture-2026-12-06.md`)
supersedes: nothing
---

# The performance loop's states, sitting A (2026-12-06)

Ruling pa-10 of `performance-architecture-2026-12-06.md` asked for one page with every state the loop makes visible. The design session asked five questions, one at a time, relayed by the driver, and two follow-ups came from the first drawing. Q1 to Q3 are Francis's; Q4, Q5 and the follow-ups were answered by the Fable advisor, for Francis (his rule of 6 December: every decision in this loop may be taken by a Fable advisor serving as a performance expert). The page: `../mockups/december/71-perf-states-sitting-a.html`, not approved.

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

## Left open

- No ⚑ left: the two of the first drawing are pst-6 and pst-7.
- The page's `impeccable critique` is pending from Home Two; the phone's `impeccable audit` too. The tablet frames go to Francis with the critique.

## Not known when ruled

- The 1 s thresholds of pst-2 and pst-3 are a design choice, not a measurement; the seven-device pass (pa-7) may move them.
- How long a tap waits before it counts as "no answer" (pst-4) is technical, for the spec.
