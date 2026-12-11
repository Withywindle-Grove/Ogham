---
status: pending
milestone: December first play (button design references, ⚑ 8 and ⚑ 9)
absorbed-into: —
supersedes: hard rule 10's "never a disabled button" (in part, by hr10-1); 06 "Never disabled" lines (Design principles; Component patterns 4; States, buttons), once a mockup is approved
---

# Hard rule 10 reopened (2026-12-10)

Intent: `docs/intents/button-design-references-2026-12-10.md` (⚑ 8, ⚑ 9). Francis's words, 10 Dec 2026, 20:03 ET: "8 yes, it says why on tap but appears disabled. Stick with undo".

## Ruled

| # | Ruling | Francis |
|---|---|---|
| hr10-1 | **A blocked button may look unavailable, and it still answers a tap.** It keeps its place and stays tappable; a tap opens the pop-up that says why and the way forward (the Blocked action pattern, Words and voice). It is never a true disabled control: in code it carries `aria-disabled="true"`, never the `disabled` attribute, so it stays focusable and a screen reader reads it as unavailable and can still open the reason. | "8 yes, it says why on tap but appears disabled" |
| hr10-2 | **Undo over confirm stays as ruled.** A dialog only for an irreversible or high-cost action; no "leave with unsaved changes" dialog. | "Stick with undo" |

## Left for the design sitting (not ruled here)

- ⚑ 8a. The unavailable look in light and dark (a fainter fill or edge, a lock or ⊘ mark, or both). It is not exempt from contrast: WCAG's exemption covers inactive controls, and this one still acts on a tap, so its label keeps 4.5:1 and its shape is not carried by colour alone.
- ⚑ 8b. Buttons only, or rows and options too? Today 06 keeps a row whose requirement is not met at full contrast, never greyed (2026-11-02); hr10-1 does not change rows.
- Mockup first: nothing is built from hr10-1 until a mockup page with the look is approved (tablet by Francis, phone by Claude).

## Follow-on (docs-sync, after the mockup)

06: Design principles ("Never a disabled button"), Component patterns 4, States, variants and accessibility (Buttons), the Button row of the inventory. `CLAUDE.md` hard rule 10 is reworded in this commit.
