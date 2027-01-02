---
status: absorbed
milestone: the character creation loop, sitting C follow-up (issue #672): a sent-back character opens on the creation review and every step's Change works there (sb-1 to sb-6)
absorbed-into: `docs/09-new/design-672-sent-back-review.md` (the 09 line); `docs/design/mockups/index.md` (page creation/18). 05 (Characters, creation, Sent back) and 06 (The Resend pop-up, Review step, Pinned note panel, Review screen, Sent-back review), with the build of #672
supersedes: none. Builds on clo-2 (`dec-creation-leftovers-2026-11-21.md`, frame 22-G5) and keeps the Resend pop-up of 2026-10-26 (05). clo-3 and clo-23 (the review in two columns on an iPad) stand and are not changed here
---

# A sent-back character on the creation review (issue #672), 6 December 2026

At creation sitting C (Q1, "b"; 6 Dec 2026) Francis ruled that a character the GM has sent back opens on the creation review, as a draft does, and that every step's Change works there, so a player can reach First spells and every other step again. Today a sent-back character opens on the shared review screen, whose sections do not reach First spells. The designer drew page `../mockups/creation/18-sent-back-review.html` with six ⚑. Francis ruled all six on 6 December 2026, at a sitting on #672 held through the driver. His letters are quoted as the driver reported them.

**Mockup:** `../mockups/creation/18-sent-back-review.html` (frames 18-A1 to 18-C4: tablet landscape first, then the PC, then the phone), with the critique's findings and their rulings beside it. After these rulings the designer redrew B3 and B6 (⚑ 3), C1 and C3 (⚑ 5), and A5, whose greyscale strip had shown the "changed" card that ⚑ 3 ruled out. The phone frames are Claude's: audited by hand again after the redraw and approved by Claude on 2026-12-06.

## Rulings

| # | ⚑ | Frames | Ruling | Francis |
|---|---|---|---|---|
| sb-1 | 1 | 18-A1, A2 | **One column on a tablet for now**, as the draft's review is built. The review in two columns is left to clo-3 and the clo-23 drawing turn, and this screen follows whatever that turn rules. | "a" |
| sb-2 | 2 | 18-B1, B2, B4, B5 | **The GM's note is pinned at the top of every step opened from the sent-back review** (the Pinned note panel: the sign, "Your GM asks for a change", the words, the author line), as well as on the review itself, until the character is resent. | "a" |
| sb-3 | 3 | 18-B3, B6 | **After a marked part is changed, the review does not change until the character is resent** (today's rule). The marked card keeps its warning edge, its sign and "Your GM asks for a change here", and the foot still reads "1 part marked". Only the Resend pop-up stays closed once every marked part has changed. | "b" |
| sb-4 | 4 | 18-A4 | **The GM's note goes first**, then the special-approval card (clo-1), then the step cards. | "a" |
| sb-5 | 5 | 18-C1, C3 | **In the Resend pop-up, "Fix <first item>" is the accent**; "Resend anyway" is plain. On a phone the two are stacked at full width. | "b" |
| sb-6 | 6 | 18-A1 to A4 | **Back keeps what was changed** (each step saves as it goes, as on a draft). The sent-back foot stays as clo-2 ruled it: "1 part marked", Back and "Send to the GM", with no "Save and leave" and no "Start over". | "a" |

Also kept, without a ⚑: the counter "Step N of N, Review" (22-G5); a step opened from the review is the same as from a draft's review (22-G4: "From the review" where the counter would be, and one foot button, "Back to review", which is plain while nothing has changed and the accent once something has); a send with every marked part changed goes at once, followed by the toast "Sent <name> to your GM again." (22-G5).

## Left open, for the spec

- Whether the build already keeps a sent-back character's changes when the player taps Back (sb-6), and already knows when a ticked part has changed (the Resend pop-up's rule, 05). If either one fails, the builder reports to the driver before building that part.
- **Tablet frames approved by Francis on 2026-12-06** ("Frames approved", from the light pictures of 18-A1, 18-B1, 18-B3, 18-C1 and 18-C2). The PC frame 18-A2 was not shown to him: it waits for his look where it differs.

## Docs to update

05 (Characters, creation, Sent back: it opens on the creation review, every step's Change, the note pinned on the step, Fix as the accent), 06 (Review step, Pinned note panel, Review screen: the sent-back review is `CreationReview`'s with the sent-back foot, and the Pinned note panel also sits on a step opened from it). Both go through the spec. 09: `docs/09-new/design-672-sent-back-review.md`.
