# Ticket drafts from the design sitting of 4 December 2026

Drafts for the driver to file: none is filed. Not a spec. Each draft follows a ruling in `docs/design/rulings/design-sitting-2026-12-04.md`; the id is beside its title. All new work goes through the build loop, so the driver decides which spec's integration branch each one joins (or whether the group gets a short spec of its own). Every example is invented.

What is not here: ds4-1 to ds4-4 and findings 2, 3, 4 and 6 are in `docs/specs/setting-switches.md` and are being built in #459.

| Draft | Ruling | Issue | Mockup | Migration | Ready to build? |
|---|---|---|---|---|---|
| 1 | ds4-5, ds4-6 | new (follows #511) | 62-5 row B, approved 2026-12-04 | none | yes |
| 2 | ds4-7 | new | 62-5's lean (phone), approved by Claude 2026-12-04 | none | yes |
| 3 | ds4-8 | #537 | 62-6 (tablet), approved 2026-12-04 | none | tablet yes; the phone waits for ⚑ |
| 4 | ds4-9 | #539 | 62-7 option A, approved 2026-12-04 | none | yes |
| 5 | ds4-12 | #538 | none: data and logic only | maybe | yes |
| 6 | ds4-Fd | new | none: data and logic only | yes | no: one ⚑ first |
| 7 | ds4-11 | #544 | none: data and logic only | none | yes |
| 8 | ds4-10, ds4-10b | #540 | none yet | — | no: its own sitting and spec |

## Draft 1. The ✓ on the chosen way, on every screen that draws a rule row (ds4-5, ds4-6)

**Mockup:** `docs/design/mockups/december/62-design-sitting-4-december.html`, frame 62-5, row B (tablet), approved 2026-12-04 by Francis. Rows A, C and D are turned down.

**What to build.** Where a rule row draws its named ways as buttons side by side (two named ways, or up to three short choices), the chosen one carries ✓ before its name, on every screen that draws a rule row: the Rules tab, set-up step 3, a supplement's group, adding setting rules mid-campaign (#511's step), and the app's own rules. The buttons stay 8 px apart, as built; nothing is joined. #459 already builds the ✓ in a setting's chapters: this ticket makes it the row's one look, in the shared part, not per screen.

**Not in it.** The Switch (on or off) and the ▾ button are unchanged. Creation's two-sided switch (a name table's parts) is unchanged: ⚑ in `docs/10-open-questions.md`.

**Read.** `docs/06-screens-and-design.md`: the Components rows "Button row", "Selected state" and "Optional rules list" (each one line; search for the row's name, do not read the file).

**Done when.** A unit test per screen reads the ✓ on the chosen way and none on the other; a screen reader hears the choice as pressed, not the mark as a word; the layout suite holds 44 px and 8 px at 1180 × 820 and 375, light and dark. **Gallery pictures expected to change:** every picture that shows a rule row with named ways; the worker lists them by name in its `pr-text.md` (Announced redraws). 06's "not yet built" notes on both rows come out (the design agent's line, after the merge).

## Draft 2. The ▾ row on a phone: the description and the page on one line (ds4-7)

**Mockup:** the same page, frame 62-5, "the lean" (phone), approved 2026-12-04 by Claude after the audit (a phone layout is Claude's to approve, ruled 2026-12-03).

**What to build.** At 375 px a rule row whose control is the ▾ button keeps the button full width under its words, as built. The row's description and its page reference share one line ("How many keep watch. p. 11. Can't change once added"), wrapping when long, where today the description has a line of its own.

**Done when.** A layout check at 375 px, light and dark, with a long description and a 999-page reference: nothing past the edge, the button 44 px. May share a pull request with draft 1 (the same part). Gallery pictures expected to change: the phone pictures of rule rows with a ▾ button; listed by the worker.

## Draft 3. The Warning rows on the approval card (#537, ds4-8)

**Mockup:** the same page, frame 62-6 (tablet), approved 2026-12-04 by Francis ("A": approve as drawn). **The phone frame is not approved:** on a card with two pieces the two rows touch (0 px between two targets). ⚑ in `docs/10-open-questions.md` (8 px between them, or a ruled exception). Build the tablet; the phone follows the answer.

**What to build.** On the GM's Players page, under "Waiting for approval", a card whose character uses a switched-off piece carries the built Warning row of the sheet (frame 60-8: the Warning sign, "Uses Ash-kin, off in this campaign", the chevron; 44 px; a tap opens the same pop-up, "Turn Ash-kin back on"). One row a piece. Under the "From Sam, sent today" line and above the review. A card with nothing off has none. Approve stays plain and is never blocked; its toast says nothing of the rows.

**Use the built part** (`SwitchedOffFlag`), never a copy. GM only: a player sees nothing new.

**Done when.** Unit tests: two pieces, one, none; the row opens the pop-up; Approve works with rows showing. Layout at 1180 × 820, light and dark, with a 43-letter character name and a long player name. No migration.

## Draft 4. Room for the toast at every page's end (#539, ds4-9)

**Mockup:** the same page, frame 62-7, option A: the tablet picture approved 2026-12-04 by Francis ("A"), the phone pictures (with a toast and without) by Claude the same day.

**What to build.** Every page ends with empty room for the toast: its height and the 12 px above and below it, 84 px. So at a page's end the last row stands clear of a showing toast. The room is always there: nothing moves when a toast comes or goes. One rule in one place (the page's shell), from tokens, not a margin per screen.

**Check first, and say in `pr-text.md`:** how much room each page already leaves at its end (not measured at the sitting), and that pop-ups and sheets are not pages.

**Done when.** A layout check on three pages scrolled to their end with a toast showing (one of them `tests/layout/settingRulesUpdateUndo.spec.ts`'s page, where it was found), at 375 px and 1180 × 820, light and dark: the toast covers no target; and the page's height is the same with and without the toast. Gallery pictures expected to change: any picture of a page's end; listed by the worker.

## Draft 5. Two packs share an option id: the screens read each pack's own choice (#538, ds4-12)

**Mockup:** none: data and logic only.

**What to build.** The database's reading is the right one: each pack's option reads the choice stored for that pack. The screens change to match, wherever they take "the first option with that id" for every pack. It touches the Down mark (and so who sees a character's purse, sending and finding), whether a player may enter the weather, activities and coins.

**Done when.** One case in the shared table both sides run: pack P stores "off"; pack Q has an option with the same id, a default of "on", and an entry id that sorts first; the app and the database both read "off" for P's option and "on" for Q's. No checker warning for a reused id (ruled out). Migration: only if the database's functions need it (test project first). It waits for #524 and #528 (the same functions).

## Draft 6. A table in a players' part is readable by players unless marked GM-only (ds4-Fd)

**Mockup:** none: data and logic only.

**Blocked by one ⚑** (`docs/10-open-questions.md`): what makes a part "a players' part". The designer's lean, not ruled: a table whose `part` is a `rules` part, unless the table says `"gmOnly": true`.

**What to build, once it is said.** The database hands a campaign's members such a table as it hands one marked `"gmOnly": false` today; the reader and `pack:check` follow (no warning for a first-spells table in a players' part without the mark). A table marked `"gmOnly": true` stays the GM's. Hidden means hidden (hard rule 5): the database decides, with a visibility test run as a player for each case: in a players' part, in a toolkit part, in no part, marked GM-only, a rumours table.

**Migration:** yes (the members' read of tables). Test project first; it drops or renames nothing. **Docs:** 07's "GM-only sections" and "Who sees what", and 03 if it lists tables (the design agent's lines, after the merge).

## Draft 7. `giant` joins the kinds (#544, ds4-11)

**Mockup:** none: data and logic only.

**What to build.** `giant` is added to the closed list of stat-block kinds, in its one home in the code, so the reader keeps it and `pack:check` no longer notes it. No fold is added: "giant" on a giant animal is a size, and that block stays `animal`. Nothing reads kinds yet, so nothing a GM or player sees changes.

**Done when.** A test: a "Fen giant" with `"kinds": ["giant"]` is kept and not noted; a "Giant pike" with `"kinds": ["animal"]` is unchanged. 07's table already lists the word; its "the checker's list follows" note comes out, and 11 gets its row (the design agent's lines).

## Draft 8. Note on #540: its own design sitting and spec (ds4-10, ds4-10b)

Not a ticket to build. Ruled: a rules area becomes something a campaign can switch off, with nothing in its place, or replace with another pack's area. It is a format change, and it changes screens no mockup shows, so it starts at sitting A: intent, rulings, mockups, then `/to-spec`.

To add to #540 for that sitting:
- How entries that are **not** options name their rules area (tables, conditions, items: most of a pack). Today `group` exists only on an option, a part, a class and a race; on a table and a stat block `group` means something else. The driver ruled this part of #540, not its own ticket; until then the area map stays in the build chain and is handed over with the pack.
- "Always on" on a core rule's row (ruled 30 Nov) no longer holds for an area that is off or replaced: the row's words need a ruling.
- What an area switched off does to a character already using something from it (the GM's flag, as for a switched-off piece?).
- A row in `docs/11-modelling-gaps.md` follows that sitting's ruling.
