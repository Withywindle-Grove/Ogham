# Intent: button and icon design references (states, labels, hierarchy, the session start, icons)

Author: Francis (his notes of 10 December 2026, compiled by Claude) · Date: 2026-12-10 · Status: draft

## Problem
Francis collected button-design references from published UI/UX articles. Most of what they say Tome already rules (06, Buttons; Words and voice; Accessibility and calm). Some points are new, some contradict a ruling, and two are direct asks: start the session the way one reference does, and use one app's screens as the house reference for labels and layout.

## Outcome
The designer checks Tome's button rules against these references in one sitting. Gaps get rulings, conflicts get Francis's call, and the two asks get mockups. Nothing already ruled is reopened without a ⚑.

## What Francis said (his words; descriptions where a picture carries the note)
1. "Use a start meeting design for starting the session." The reference: a meeting app's dashboard puts **Start meeting** inside the room card. The card is the loudest thing on the page, so the button is not the accent: a white fill with dark text on the card's colour, beside an outlined **Copy link**.
2. "I really like PayUp's design. Its labels and layout make this a strong archetypal example for our design inspirations." The reference (an invoicing app, phone): a segmented control (Submitted, Approved, Paid); a summary card with two key figures; list rows with a count and an **Edit** link; a floating **+ Create invoice** as the one coloured action; **+ Add item** as an outlined secondary; a bottom tab bar with icon and label.
3. Button rules, as he wrote them: "Use a button for any action that triggers a change on the current screen. Use a link for navigation to another page or section. Never style a link to look like a primary button, or a button to look like underlined text."
4. Button copy, as he wrote it: "1 to 3 words maximum; start with an action verb; match the label to the outcome; avoid clever or brand-voice labels; for destructive actions, make the consequence explicit."
5. Six button states from the references: normal, focus, hover, active (pressed), progress/loading, disabled ("paired with a tooltip that explains why").
6. Colour and contrast: colour shows purpose (primary dominant, destructive red, disabled faded); WCAG 1.4.1, colour never the only signal; text 4.5:1; the button's edge 3:1; test every state; a brand colour that fails gets an accessible alternative.
7. Size and spacing: 44×44 pt (Apple), 48×48 dp (Material); 12 to 48 px between buttons; an example where bigger targets and more space helped older users.
8. Further references: primary versus secondary pairs (Back outlined left, Next filled right, same size; New update beside Learn more; Invite filled over Skip); a destructive confirm (Stay grey, Leave red); icon-only versus icon-and-label toolbars ("Text and icon is often great and can be nice to default to"); a sticky Apply in a phone filter panel; avoid Apply buttons where a change can apply at once; a Submit button beside every search field; two charts of visual design principles (balance, emphasis, contrast, hierarchy, white space, rhythm and others).
9. Icon rules, as he wrote them: "Keep the design simple and schematic. Reduce the amount of graphic details by focusing on the basic characteristics of the object rather than creating a highly realistic image in order to speed up recognition. (Intricate details are difficult to distinguish at smaller sizes.) Use the 5-second rule: if it takes you more than 5 seconds to think of an appropriate icon for something, it is unlikely that an icon can effectively communicate that meaning. Test the icons for recognizability: ask people what they expect the icons to stand for. Test the icons for memorability: ask a repeat set of users if they can remember the icon's meaning after being told what it represented a couple weeks earlier." With a diagram that names icons in three kinds: object or action (user, file, download), state (active, disabled, loading), modifier (small, large, outlined).
10. Icon sets: "We're good with our current icon set for now" (game-icons.net stays, ds-5, ds-6). Looked at and liked, not adopted: a hand-drawn CC0 fantasy set, "Fantasy icons ink" ("whimsical"), and a hand-drawn "Doodle icons" set for weather.

## Against what is ruled (Claude's reading, for the designer)
- **Already ruled, no change:** buttons for actions and underline only for going somewhere (fl-1); one accent button per screen; buttons start with a verb, 1–3 words, name the result, danger word on destructive actions (Words, rules 2 and 6); 44 px targets, 48 px ± on phones; sticky bottom bar on phones; changes apply at once with Undo; icon beside the word (la-4); busy state (06, States).
- **New, needs a ruling:** a **keyboard focus state** for buttons (06 lists default, pressed, busy; PC widescreen and a tablet keyboard need focus). A **hover state** on PC only (tablets have none). A **Submit button beside search fields** (Place picker, rules search).
- **Contradicts a ruling:** "disabled with a tooltip" versus hard rule 10 (never a disabled button; a blocked action explains why in a pop-up). The Stay/Leave confirm versus Undo over confirm. The floating Create button versus the full-width sticky bar. 12–48 px spacing versus 8 px between controls. Colour never alone versus dc-colour (2026-11-12), which lets colour carry a distinction alone with Francis's approval.
- **Icons:** the set stays (ds-5, ds-6: one set, game-icons.net, nothing mixed in); no change. Icon beside its word is already la-4. New: the 5-second rule and the two icon tests have no home in 06 or `docs/testing.md`. The diagram's "disabled" state icon is a candidate for hr10-1's unavailable mark (⚑ 8a).
- **Corrections to the notes:** WCAG 1.4.3 asks 4.5:1 for normal text but 3:1 for large text (24 px, or about 18.7 px bold). WCAG 1.4.11 asks 3:1 for a button's edge only where the edge is what shows it is a button. One reference picture labels a filled button "Text"; a text button has no fill.

## Touches
06 (Buttons; States, variants and accessibility; Accessibility and calm; the Scene's accent owner, st-2); the look-of-the-app spec (`docs/specs/look-of-the-app.md`), which the start-session change must not clash with. No pack format change, no data change.

## Constraints
Hard rule 7 (tokens only, one accent button, 44 px with 8 px between, contrast in both themes). Hard rule 10 as reworded on 10 Dec (hr10-1, hr10-2): undo over confirm; a blocked button may look unavailable but always answers a tap. Mockups first. Tablet landscape first. Reference screenshots from the articles are not committed (third-party pictures, public repository): sources are linked below.

## Out of scope
The button fill, button groups, bento tiles and the toast (look-of-the-app, sitting A, closed 9 Dec). Rewording existing button labels (a sweep, if any, is its own intent).

## Open questions
- ⚑ 1. Start session: today it is the Scene's accent button in Next turn's place (st-2). Take the reference's way (the button inside a strong card, not the accent fill), or keep st-2?
- ⚑ 2. PayUp as the reference: which parts — the segmented filter, the summary figures card, rows with a count, the bottom tab bar? Its floating button conflicts with the sticky bar.
- ⚑ 3. Keyboard focus state: rule one for every button (a ring in a token colour, 3:1 against what is around it)?
- ⚑ 4. Hover state on PC: rule one, or leave pressed as the only feedback?
- ⚑ 5. Submit button beside search fields: add one, or keep search as you type?
- ⚑ 6. Spacing between buttons: keep 8 px, or raise it for phones and older players?
- ⚑ 7. Colour alone (dc-colour): keep the 2026-11-12 relaxation, or return to WCAG 1.4.1 (colour never the only signal)?
- 8. Hard rule 10, part 1, "never a disabled button": **ruled hr10-1** (10 Dec): a blocked button may look unavailable, stays tappable and says why on a tap. Its look is still open (⚑ 8a, 8b in the rulings file).
- 9. Hard rule 10, part 2, "undo over confirm": **ruled hr10-2** (10 Dec): it stays.
- ⚑ 10. Icon rules: add "simple and schematic" and the 5-second rule to 06's Icon row (an idea that fails it gets a word, not an icon)?
- ⚑ 11. Icon tests: add a recognizability check and a later memorability check to the table test (`docs/testing.md`), or leave icons untested?
- ◈ The icon set: game-icons.net stays (Francis, 10 Dec, "for now"). A change of set is a new intent, not this one.

## Sources
Eleken, "Button UI design: examples, types, and best practices" (2026; the app examples and Reddit quotes) · Baymard Institute, "Button design" (guidelines #1125 sticky Apply, and on search Submit and Apply buttons) · Nielsen Norman Group, "Button states communicate interaction" · Toptal, "The principles of design" · Apple Human Interface Guidelines and Material Design (target sizes) · WCAG 2.1: 1.4.1, 1.4.3, 1.4.11, 2.5.8 · Icons: Nielsen Norman Group, "Icon usability" and "How to test digital icons"; UserTesting, "User-friendly UI icons" (labels: 88% correct, without: 60%); Lucide, "How to pick the right icon"; the sets looked at: comigo.itch.io/fantasy-icons-ink (CC0), the "Doodle icons" Figma community file.

## Links (filled in later)
Ruling: `../design/rulings/hard-rule-10-reopened-2026-12-10.md` (hr10-1, hr10-2; the rest waits for the sitting) · Mockup: — · Spec: — · Pull request: —
