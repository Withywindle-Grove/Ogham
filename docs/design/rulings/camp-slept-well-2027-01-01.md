---
status: pending
milestone: camp gives spells back (#2777), its follow-up #2793
absorbed-into: none yet; `docs/05-features.md` (Camp, Sleep) and `docs/06-screens-and-design.md` change with the build
supersedes: none
---

# Camp: Slept well for one whose sleep needs no roll (2027-01-01)

Page 126, `docs/design/mockups/december/126-camp-slept-well.html`, draws it (it was page 125 when Francis approved it; the number went to the motion effects, which reached `main` first). Ticket #2793. **Francis approved it on a card on 1 January 2027, 16:17 UTC: "Yes, as drawn".** It is not a word to merge. Built on PR 2792's branch, in PR 2796.

| Id | Ruling | Frame |
|---|---|---|
| csw-1 | After an encounter of the night check, the GM has Slept well and Slept badly for each one whose Sleep step needs no roll and who is not marked. Not in a quiet night. | 126-1, 126-3 |
| csw-2 | Only the GM has them. A player's card does not change: the night check is hidden from players. | 126-4 |
| csw-3 | "A good rest, no roll" goes while the buttons show. | 126-1 |
| csw-4 | On the GM's card, Heal waits for the mark Slept well. | 126-1, 126-2 |
| csw-5 | "A bad rest, no roll" stays above the buttons, and the condition after a bad rest is offered as today (Claude's reading, in the approved drawing). | 126-5 |
| csw-6 | The two buttons have equal widths, also beside a roll; on a phone the roll's box stands on its own line; 16 px between two people and before Heal (Claude's reading, in the approved drawing). | 126-1, 126-2 |
| csw-7 | A quick camp has no Sleep step, so nobody can be marked: its night counts as quiet, also after an encounter, and everyone gets what a quiet night gives. Francis, card, 17:18 UTC: "Everyone". | none: nothing on the screen changes |

An encounter of the night counts wherever the clock stands after it: the GM may move it for the encounter (the review of the build; Claude's reading of csw-1).

Known and not changed: until the GM's mark, a player still reads "A good rest, no roll" and can tap Heal, and the card does not remember a heal.

Docs to update: `05` Camp, Sleep; `06`, a row for the Sleep step's buttons; with the build.
