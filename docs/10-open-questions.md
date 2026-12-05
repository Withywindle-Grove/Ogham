# 10 — Open Questions (⚑)

Rule on these as they come up. Move each answer to `09-decisions-log.md`.

**Before M10**
1. Backup destination for the weekly database backup (private GitHub repo, Google Drive, or other).
3. ⚑ Symbol family details: small-icon version of the main mark; ogham strokes checked against a scholarly chart; finalised in the style release.
4. Style release timing: ruled 2026-11-04 (08, Style release: a token pass before table test 1; the full release after it, with the name).
5. ⚑ Inscription-style display face for the wordmark and loading screen (yes or no).

**The Scene, point to point** (`design/rulings/scene-point-to-point-2026-11-18.md`)
- ⚑ **A control's edge on a pop-up in dark is 2.97 to 1, under the 3 to 1 floor** (the critique's finding 24 on page 44, measured 2026-11-25 and again 2026-11-26). It is the tokens' own pair (Control on the pop-up's ground), used across the app: a new value is a change to `06`'s tokens. Not changed on page 44, and left for later by Francis with the page's approval (2026-11-26).
- ⚑ **A words sweep for "piece"** (scope check; Francis, 2026-11-26, sf-24: "I don't like the term 'pieces', minimize its use"). DT1 is done in its build. Every other place the app shows the word "piece" to a person (a place's pieces, "+ Piece", "Add a piece", "Edit piece", "Remove this piece", the log's lines, the pop-ups) is listed by the builder of the sweep, with a better word each, and comes to him before any screen changes. Nothing else is changed now. `design/rulings/scene-feedback-2026-11-25.md`, sf-24 and sf-27.

**The Pack tab's finds** (page 45, approved 2026-11-26 in two sittings: `design/rulings/page-45-find-flow-2026-11-26.md`. F1, F2 and F7 are ruled: p45-21 to p45-23; F5 by #158's ⚑ 4, 28 Nov (the GM sees no "New"). F3, F4, F6 and F9 ruled as built (l4-3, 28 Nov). The rest are not asked yet and stay ⚑ with the designer's lean; none holds a piece back: plan `plans/dec-6-the-whole-pack-tab.md`, "The find flow")
- **Not asked under p45-21:** a thing another person's tap makes by another road (an activity's yield the GM resolves; a hoard shared out, K17). Until he is asked, only the four roads p45-21 names count as "New".
- **To check, the reading of p45-23:** with a find card and a call both due, the find card shows and the call waits for "Got it".
- **Not yet seen by him:** FD11 as redrawn to his fixes, and the new frames FD3c and FD11b, all drawn after his "Approve" (`design/mockups/index.md`, page 45, pictures 45-22 to 45-24).
- **Owed, the words sweep:** a find's log line drops its article ("Your GM gave Wren Bronze ring."); p45-18, `plans/app-sweep.md` Q-11. Not built with K18 to K21.
- **To draw, the step's own roll** (sf-5 ⚑ 1, ruled 2026-11-26 "change it later"): a procedure step that rolls a table, and the weather table's pick, keep their typed "Enter roll…" (`TableRoll`) for now; a new row, drawn first by the designer, may make them "Roll…" with the tapped pop-up.

**Architecture pass 1** (`design/rulings/arch-pass-1-2026-11-28.md`)
- ⚑ **The toast's words when Undo could not check** (arch1-2, Francis, 2026-11-28: "A"). Today a failed read shows "Nothing to undo.", which is false. After the undo module is built, the screens can tell the two apart. Which words? `06`'s pattern for a failed read is "Couldn't load the pack. Check your connection and try again."; one screen already says "Couldn't undo that. Check your connection and try again." For the next design sitting; then one small ticket.

**The design sitting of 4 December** (`design/rulings/design-sitting-2026-12-04.md`, Left open)
- ⚑ **What makes a part "a players' part"** (ds4-Fd, Francis, 2026-12-04: "F-d to c", a table in a players' part is readable unless marked GM-only). A part's `kind` is `rules`, `toolkit` or `adventure`; nothing says "players'". Lean: a table in a `rules` part, unless it says `"gmOnly": true`; a table in a toolkit or adventure part, or in no part, stays the GM's. Also to say: a rumours table, and a table in a section marked GM-only. Needed before the ticket is built (it changes who reads what, in the database).
- ⚑ **Two Warning rows one over the other touch** (frame 62-6, and 60-8's rows as built on the sheet): 8 px between them, or an exception like two fold lines stacked? Phone frame 62-6 is not approved until it is said.
- ⚑ **Creation's two-sided switch** (a name table's parts, ds-1d: joined, no tick): does it take the ✓ and the 8 px of ds4-5 and ds4-6, or stay as it is? Not drawn on page 62; left as it is until asked.
- **#540 needs its own design sitting and spec** (ds4-10, ds4-10b: a rules area a campaign can switch off or replace with another pack's). To carry in: how entries that are not options name their rules area.

**Later**
- ⚑ **After 5 December: a save's general rule in blocks** (sc5b-3, Francis, 2026-11-30; ⚑ 1 of #271). The save notes (`specs/town-rest.md`, piece M) ship without it; `saveRule` as pf-18 blocks (`07`, "Rule text set out like the book") waits for after 5 December.
- **After 5 December: drop page references into a GM's book from what players read** (tri-1, Francis, 2026-11-30: "A"; mc-72, pf-15). Today a shown piece's "p. N" reaches players whichever book it points into. Size it with pf-15's app side (a pack saying whose book is whose); likely in the database's reads, a migration. Before first play, the pack's player text is searched for page numbers by hand (pack work, Francis).
- ⚑ **Laptops, widescreen** (2026-11-24, `01` Devices): laptops are the second device, for downtime; how windows scale past the tablet's landscape layout (1024 px and up, `06`) needs a short design session before anything in `06` changes.
- ◈ **Virtual-tabletop map files (.uvtt, .dd2vtt, .df2vtt)** (Francis, 2026-11-28, `intents/2026-11-28-vtt-maps.md`, G-235): Release: parked, deliberately left open (Francis, 28 Nov: ".vtt is in parking lot until we need it"). Also open: picture only or walls and doors too; import, export or both.
- **After 5 December: text shown on hover, for a PC** (euf-8, Francis, 2026-11-19: "we'll want to support pc more in the future but not prior to dec 5"). A player asked for an ability's description on hover; on a tablet a tap on the name opens it.
- **After 5 December: players arrange the sections of their own screen, saved to their view** (euf-9, 2026-11-19). "Arrange this screen" was removed on 2026-10-26; its command and log lines are kept (05). Until then the pins and their order are the player's way to arrange the Player tab.
- **After 5 December: the players' map's locate tool** (the post-5-December list, 2026-11-24): the players' map card opens fitted whole with no locate; a locate button on it needs a design (P5, `plans/dec-9-the-players-scene.md`; 09, 24 Nov).
- **After 5 December: the GM shows players the full map too, as a second step** (Scene feedback ⚑ 11, Francis, 2026-11-26: "Yes, after Dec 5"; his F13 c). For 5 December a pack may give players a picture with the key's names painted out. After it: a second eye on the map, so the GM can reveal the full map as well. **The pack format must change for it, for the Pack Creator:** a map that has a players' version can then be revealed itself (`07`). Needs a frame first (sf-17, `design/rulings/scene-feedback-2026-11-25.md`).
- **After 5 December: a trait that is a table** (2026-11-24): shown as the book's table until a design is ruled.
- **After 5 December: a hand-added map inherited by the place's areas?** (2026-11-24): for 5 December only the pack's maps flow down the place tree (#51).
- **After 5 December: the players' map and What we know in the GM's view of another player's Scene, as that player reads them** (Francis, 2026-11-24: "Agree"; #85 leaves them out). Needs a migration (an "as this player" form of the reads) and a plan.
- **After 5 December: an account-deletion migration so every kept log line reads "A former player"** (Francis, 2026-11-25: "77 accept"; #77 does it for the call card's "Got it" line only; #84 keeps every row). Needs a plan and his yes to the migration in plain words (CLAUDE.md, Database changes).
- **After 5 December: the eyes on a keeper's lines in town** (`plans/dec-16-town-carry.md`, row TC6; Francis, 2026-11-25: "Approve with your recommendations"). It needs a migration on a table that is now on the main database (a store of which of a person's lines are open, a read for players of the opened lines only, and one index replaced; it removes no data). **Ask Francis again, in plain words, before the migration is written:** his earlier yes (idx-1) was given while the table had not reached main. Until then the GM reads a keeper's lines aloud.
- **After 5 December: rework the campaign's Rules screens** (Francis, 2026-11-18: "note for post dec 5 we need to rework the campaign rules screens"). No detail given: ask him what bothered him before any design; it likely sits with the "Priority" sheet ruled 2026-11-13 (09). A design sitting and mockups first.
- **After 5 December: light sources offered as weapon-proficiency picks** (Francis, 2026-11-18: "leave it for now revisit after the fifth"). In creation's proficiency step, a pack's light source that carries a weapon line (a torch, a flask of oil) is offered as a pick. To decide then: keep it, leave lights or improvised things out of the list in the app, or change the pack.
- ⚑ **The Pack tab's sitting: movement with the burden in one box, and the three to five heaviest things** (a player's idea; euf-7, 2026-11-19: not on the Player tab, "we'll need to figure out a way to implement it on Pack Tab"), with the same player's note on the ⓘ beside "In the backpack" (`intents/player-tab-end-user-feedback-2026-11-19.md`, messages 3, 4 and 6).
- An item's action verb from the pack (a \`verb\` field, 07) instead of a guess from the category id; a weapon-to-ammunition link (the bow's Fire) with M6 (parked 2026-11-07).
- Player-readable reference panels (`gmOnly: false`, ruled 2026-11-07): the data is in the zine; the app side (a migration splitting only GM-only panels, a player visibility test, a "Reference" heading on the players' Setting rules screen) is built later, in one migration batch with the pack cache, after the players' screens (Francis, 2026-11-07).
- ⚑ The demonic add-on's optional rules (five, off by default; Pack Creator's table of apply vs show, 2026-11-07): held for a dedicated design session, Francis has thoughts on how to handle it (2026-11-07).
- ⚑ Before the M8b plan: check Google's current sign-in, verification and token rules for Drive file access, and the app's storage and bandwidth limits.
- ⚑ A real picture, its slot and its file are removed when a portrait or the campaign's sigil is replaced or taken off (since M1); not on hard rule 4's list, and Undo cannot bring the file back. Allow it by name, or keep the old picture? (`design/rulings/lookback-sitting-2026-11-18.md`, Not settled.)
- ⚑ **Design sitting, after 5 December: replace hard rule 4's list of exceptions with a principle** (Francis, 2026-11-17: "Exceptions are not a good way to govern a setting agnostic interpretive tool"). The designer's proposed wording, not ruled: nothing that happened at the table is ever lost; a live record may go only when the log keeps a full copy, and either it never entered play or Undo can bring it back. Test all seven exceptions and the portrait case above against it. Not yet checked: whether the log keeps a copy of a never-approved character that is deleted.
6. Estate handling after a death (heirs, inheritance) — deferred. The death flow itself is ruled (see `05-features.md`).
7. Pack sharing between accounts, or a shared library of setting rules (needs IP review before ever building).


**Deliberately open (◈)**
- ◈ CS-3 save modifiers in a fight's save prompt are tentative; review after the first table test. (The tiles and the sheet were ruled on 2026-11-25: 05, "Save bonuses in the number".)
- ◈ The full sheet's compact grid (B20) is approved for now and may iterate.
- ◈ The toast's seconds may change again after use (8, then 6 on 2026-11-10, then 5 with a pause on 2026-11-25, tr-2).
- ⚑ The dark warning colour against the Copper accent: moved to #F2D46B (2026-10-25); the gallery confirms the pair.
- ◈ Idea: 'Nemeton' or 'the grove' as the name of each campaign's home space; 'airneán' as a possible name for a session. Not decided.
- ◈ Treasure splitting with no company (companies switched off, or none founded): revisit after use.
- ◈ Ogham's sayings return later, with their own place and formatting (out of R1, 2026-10-24).
- ◈ Revisit after use (tentative rulings, 2026-10-24): a note's "About…" picker (34) and unidentified items (28).
- Screen roll prompts for remote players (R3).

**M5 step 11 (places and Send; from the review of #186)**
- ⚑ Players can tell when their group and another group are in the same place (Join up appears), even if neither place has been shown to them. Is that fine, since the characters would see each other?
- ⚑ Start expedition was rebuilt (removed and made again) to set every group's place. Nothing else changed in it. Is it OK to do that again for future changes?
- ⚑ Places copied in for an expedition already under way skipped the usual checks and made no log lines. Only an open expedition with a start place was affected.
- ⚑ A message stays with the player who held the character when it was sent. If a character changes hands, the new player doesn't get the old messages. Is that right?

**M5b build plans (2026-11-01; asked at each step's start, `docs/plans/m5b-*.md`)**
- ⚑ Secret activities' cost applies when the GM accepts; answer = Yes / No plus the GM's Hit / Miss (m5b-3).
- ⚑ The three option rules (smoking, inebriation, asleep on watch) may slip past the M5b gate; decide at the gate (m5b-4). Is fae-woodland's cooking rule structured yet?

**M5b settlement (back in M5b, Francis B 2026-11-03; `plans/m5b-6-settlements.md` ⚑ 1–3; two ruled 2026-11-02, dt-2, dt-9)**

**byzantine-dungeon pack (deferred to M8b, ruled 2026-10-31)**
- ⚑ Whether the world appendix (gods, languages, institutions) becomes a GM table (gods for clerics' choices; needs a new table `use`) or stays reference text — decide when adventure packs are real.

**M9 hirelings design session (ruled 2026-11-04, 08 M9)**
- ⚑ Date for the hirelings / holdings / organizations design session (survey, paper test, ruling): a full design session after the 5 December play session, not before (Francis, 2026-11-24; was "after the M5b gate, before M7b").
  - On its agenda (2026-11-05): a companion whose bonuses count on its owner's sheet while it serves (familiars, ao-2; a5-5's conjured companion is the nearest shape).
- ⚑ Date for the prep-space paper test, scope tables and encounters (ha-1): after the gate and the hirelings session, before M6 starts.
  - On its agenda (2026-11-05, Francis): a creature's rolled tables used in prep as well as at the table: flavour tables (features, what it's doing, names, lairs) and variant rows that apply a modification, rolled ahead of a session and saved with the prepared foe.
- ⚑ Date for the charter + votes + Treasurer design session (ha-5): before M7b.

**Before table test 1**

**M6 (encounters and fights; ruled 2026-10-26)**
- ◈ Intents-first rounds (everyone declares, then resolves): not included for now; Francis decides after seeing combat without them.
- The pursuit and evasion rules aren't in the private setting pack yet: add them from the book in our own words, with page references (pack work, Francis), before M6-7's Evaded and M6-11's We run are tested.
- ⚑ Scope check: room features with states (a chandelier, a brazier, a bridge) that players see once revealed: M8b (adventure rooms) or R2.
- ⚑ Scope check: multi-part monsters with HP per part: R2 (M6 shows parts as notes).
- M6-11 (ending a fight) is a first version: confirmed after the paper dry runs (M6-12). M6-10 (GM tables) was revised by the tables dry run (09, 2026-10-29).
- ◈ **Recovering ammunition after an encounter** (GM side): parked for M6's fight engine; a "Recover arrows" prompt returning a share of the stack (At hand session, 2026-11-08).
- ⚑ **Tablet panels, activity left / reference right** (2026-11-09): the exact split (where saves, scores and skills live when both panels show; what the left keeps when the sheet is open) waits for a mockup and a play test after the M5b gate.
- ⚑ **Design session: monster ingredients, parts, potions and alchemy** (the zine's optional rule; harvesting after a fight, a GM's prompt, the alchemist's downtime) — Francis, 2026-11-09; after the M5b gate, alongside the demonology options session.
- ⚑ **Homebrew tables on fae-woodland's shape** (post-gate): two shape gaps matter: tables hang on a race (`races[].tables`) vs `tables[].forRaces`, and backgrounds as a trait list vs a d20 detail table; the app must honour both and give one Details ledger (Pack Creator's list, 2026-11-09).

**The test feedback of 19 November, sittings 2 to 7** (2026-11-19; each ruling's "Not settled" has the rest; pages M1 and M2 were approved on 2026-11-19 and settled theirs, the rest ride with page M3)
- ⚑ For a skill rolled low or by percentage, what does the pop-up's top line read? After the Pack Creator's answer (E6). (`design/rulings/dec-test-feedback-skills-2026-11-19.md`, ⚑ 1)

**Save bonuses in the number** (the four questions here were ruled on 2026-11-25: `plans/dec-15-save-bonus.md`, Ruled 2026-11-25; `09`). What is left is work to come, not a question:
- A status that changes saves (a blessing's +1 for some turns), a save set by hand, and creation's review: each stays as built until it has its own frame. The fight's save prompt is ◈ CS-3, above.
- The shapes of the two pack-format flags (G-220, G-221): designed with the Pack Creator (`11`); the plan's row 8 is held until then.
- At the 5 December session: look at the 12 px line at the real table, at arm's length on a tablet lying flat. Nothing to build.

**Wide PC screens** (2026-11-26, clo-21, `design/rulings/dec-creation-leftovers-2026-11-21.md`)
- ⚑ Creation's two-column steps and review stretch to 1,440 px (`--page-max-wide`), then stay centred; text in a column stops at `--reading-width`. Do other screens (the Player tab, the GM's screens, the Scene) take the same cap? For a later design sitting. (`plans/creation-leftovers-2026-11-21.md`)

**The fixes loop, FX7: a class offered only by its own methods** (`specs/fixes-loop.md`, Further Notes, "FX7's readings"; `design/rulings/fixes-loop-basic-only-2026-12-05.md`, fxb-1 to fxb-5 ruled). Not asked yet; each is written into FX7 as the designer's lean, and is asked before FX7 goes to a builder.
- ⚑ **A class picked, then the method changed** (FX7 a). As built a change of method never clears the class. Lean: the draft holds it, kept and flagged for the GM (as fxb-4 keeps a kept draft's). Other choice: the change of method clears the pick, with a toast and Undo.
- ⚑ **A kindred's Open classes** (FX7 b). The ruling names the Class step; a kindred's entry names classes too, as chips. Lean: a class the method hides is not a chip. Other choice: the chips as today.
- ⚑ **A held class taken off** (FX7 d). A tap on its Picked ✓ removes it with no toast, and it cannot be picked again. Lean: as built, no new words. Other choice: a toast with Undo on that tap.
