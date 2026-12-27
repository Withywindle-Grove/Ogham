# 10 — Open Questions (⚑)

Rule on these as they come up. Write each answer in `09-new/<branch-name>.md` and take the question out here.

**Before M10**
3. ⚑ Symbol family details: small-icon version of the main mark; ogham strokes checked against a scholarly chart; finalised in the style release.
5. ⚑ Inscription-style display face for the wordmark and loading screen (yes or no).

**Stored coins in a town** (`specs/town.md`, TWN10)
- ⚑ At the money changer, does each deposit keep its own day for the fee? Claude's reading is yes, and the oldest leaves first. The book's rule is checked on the PC first.

**Icons** (`06`, Components, Rule book)
- ⚑ **Another icon for the Log.** The open book now means "opens the rule" in the whole app (Francis, 2026-12-22 16:26 UTC; `06`, Components, Rule book), and the Log has the same icon. Needs a picture with a few icons to pick from.

**The standard look** (`design/rulings/design-standard-2026-12-27.md`)
- ⚑ A long list for reading, like the Log: one tile with lines between the entries, or one tile for each entry. Asked with a picture, 2026-12-27.
- ⚑ The row to pick in a pop-up (Give, Where): white and raised, or flat grey as today (97-G27).

**Rumours and hooks from a setting pack** (`11` G-313; `specs/fae-woodland-complete.md`, FW7)
- ⚑ May the GM give a rumour or a hook to players from a setting pack, as from an adventure pack? The app allows only an adventure pack today. It needs a design ruling and a migration; the pack is built without it.

**The Scene, point to point** (`design/rulings/scene-point-to-point-2026-11-18.md`)
- ⚑ **A words sweep for "piece"** (scope check; Francis, 2026-11-26, sf-24: "I don't like the term 'pieces', minimize its use"). DT1 is done in its build. Every other place the app shows the word "piece" to a person (a place's pieces, "+ Piece", "Add a piece", "Edit piece", "Remove this piece", the log's lines, the pop-ups) is listed by the builder of the sweep, with a better word each, and comes to him before any screen changes. Nothing else is changed now. `design/rulings/scene-feedback-2026-11-25.md`, sf-24 and sf-27.

**The Pack tab's finds** (page 45, approved 2026-11-26 in two sittings: `design/rulings/page-45-find-flow-2026-11-26.md`. F1, F2 and F7 are ruled: p45-21 to p45-23; F5 by #158's ⚑ 4, 28 Nov (the GM sees no "New"). F3, F4, F6 and F9 ruled as built (l4-3, 28 Nov). F8 ruled 26 Nov: keep as drawn (`09b`). The rest are not asked yet and stay ⚑ with the designer's lean; none holds a piece back: plan `plans/dec-6-the-whole-pack-tab.md`, "The find flow")
- **Not asked under p45-21:** a thing another person's tap makes by another road (an activity's yield the GM resolves; a hoard shared out, K17). Until he is asked, only the four roads p45-21 names count as "New".
- **To check, the reading of p45-23:** with a find card and a call both due, the find card shows and the call waits for "Got it".
- **Owed, the words sweep:** a find's log line drops its article ("Your GM gave Wren Bronze ring." for "gave Wren the Bronze ring"); likewise "took back" and the stash's line. p45-18, Q-11 of `plans/app-sweep.md`; not built, the words to be proposed in the sweep.
- **To draw, the step's own roll** (sf-5 ⚑ 1, ruled 2026-11-26 "change it later"): a procedure step that rolls a table, and the weather table's pick, keep their typed "Enter roll…" (`TableRoll`) for now; a new row, drawn first by the designer, may make them "Roll…" with the tapped pop-up.

**Architecture pass 1** (`design/rulings/arch-pass-1-2026-11-28.md`)
- ⚑ **The toast's words when Undo could not check** (arch1-2, Francis, 2026-11-28: "A"). Today a failed read shows "Nothing to undo.", which is false. After the undo module is built, the screens can tell the two apart. Which words? `06`'s pattern for a failed read is "Couldn't load the pack. Check your connection and try again."; one screen already says "Couldn't undo that. Check your connection and try again." For the next design sitting; then one small ticket.

**The design sitting of 4 December** (`design/rulings/design-sitting-2026-12-04.md`, Left open)
- ⚑ **What makes a part "a players' part"** (ds4-Fd, Francis, 2026-12-04: "F-d to c", a table in a players' part is readable unless marked GM-only). A part's `kind` is `rules`, `toolkit` or `adventure`; nothing says "players'". Lean: a table in a `rules` part, unless it says `"gmOnly": true`; a table in a toolkit or adventure part, or in no part, stays the GM's. Also to say: a rumours table, and a table in a section marked GM-only. Needed before the ticket is built (it changes who reads what, in the database).
- ⚑ **Two Warning rows one over the other touch** (frame 62-6, and 60-8's rows as built on the sheet): 8 px between them, or an exception like two fold lines stacked? Phone frame 62-6 is not approved until it is said.
- ⚑ **Creation's two-sided switch** (a name table's parts, ds-1d: joined, no tick): does it take the ✓ and the 8 px of ds4-5 and ds4-6, or stay as it is? Not drawn on page 62; left as it is until asked.
- **#540 needs its own design sitting and spec** (ds4-10, ds4-10b: a rules area a campaign can switch off or replace with another pack's). To carry in: how entries that are not options name their rules area.

**Left open in December**
- ⚑ **A row of the app's own for how load counts** (#2100). A setting rules pack that sets the load method with no optional rule, a rule locked once the campaign starts, and a pack removed after "Change" leave no row that changes it: the GM removes the pack and adds it again. A row of the app's own would be a new feature.
- ⚑ **The look of an unavailable button** (hr10-1, 8a and 8b; `design/rulings/hard-rule-10-reopened-2026-12-10.md`): 8a, a fainter fill or edge, a lock or ⊘ mark, or both, in light and dark, its label kept at 4.5 to 1. 8b, buttons only, or rows and options too? Needs a mockup.
- ⚑ **What a rule link opens** (#789, `09` 2026-12-08): a rule's cross-reference in a class's or kindred's text stays plain words until rules have ids.
- ⚑ **Where a class table's footnote shows** (#562, `09` 2026-12-08): from a level with `conModifierApplies: false` the hit points leave out the CON modifier, and no screen shows the book's footnote.

**The Style release**
- ⚑ **When, and whether to keep it** (`08`, Style release): its two steps were timed around table test 1, which live play replaced. To be decided after the previews of 22 Dec 2026 (Francis: "I'll decide whether we keep it or and when we would implement it if so").

**Later**
- ⚑ **Laptops, widescreen** (2026-11-24, `01` Devices): laptops are the second device, for downtime; how windows scale past the tablet's landscape layout (1024 px and up, `06`) needs a short design session before anything in `06` changes.
- ◈ **Virtual-tabletop map files (.uvtt, .dd2vtt, .df2vtt)** (Francis, 2026-11-28, `intents/2026-11-28-vtt-maps.md`, G-235): Release: parked, deliberately left open (Francis, 28 Nov: ".vtt is in parking lot until we need it"). Also open: picture only or walls and doors too; import, export or both.
- ⚑ The demonic add-on's optional rules (five, off by default; Pack Creator's table of apply vs show, 2026-11-07): held for a dedicated design session, Francis has thoughts on how to handle it (2026-11-07).
- ⚑ Before the M8b plan: check Google's current sign-in, verification and token rules for Drive file access, and the app's storage and bandwidth limits.
- ⚑ **Design sitting: replace hard rule 4's list of exceptions with a principle** (Francis, 2026-11-17: "Exceptions are not a good way to govern a setting agnostic interpretive tool"). The designer's proposed wording, not ruled: nothing that happened at the table is ever lost; a live record may go only when the log keeps a full copy, and either it never entered play or Undo can bring it back. Test all fourteen exceptions against it. Not yet checked: whether the log keeps a copy of a never-approved character that is deleted.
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
- ⚑ Start expedition was rebuilt (removed and made again) to set every group's place. Nothing else changed in it. Is it OK to do that again for future changes?
- ⚑ Places copied in for an expedition already under way skipped the usual checks and made no log lines. Only an open expedition with a start place was affected.
- ⚑ A message stays with the player who held the character when it was sent. If a character changes hands, the new player doesn't get the old messages. Is that right?

**byzantine-dungeon pack (deferred to M8b, ruled 2026-10-31)**
- ⚑ Whether the world appendix (gods, languages, institutions) becomes a GM table (gods for clerics' choices; needs a new table `use`) or stays reference text — decide when adventure packs are real.

**M6 (encounters and fights; ruled 2026-10-26)**
- ◈ Intents-first rounds (everyone declares, then resolves): not included for now; Francis decides after seeing combat without them.
- ⚑ Scope check: room features with states (a chandelier, a brazier, a bridge) that players see once revealed: M8b (adventure rooms) or R2.
- ⚑ Scope check: multi-part monsters with HP per part: R2 (M6 shows parts as notes).
- ◈ **Recovering ammunition after an encounter** (GM side): parked for M6's fight engine; a "Recover arrows" prompt returning a share of the stack (At hand session, 2026-11-08).
- ⚑ **Tablet panels, activity left / reference right** (2026-11-09): the exact split (where saves, scores and skills live when both panels show; what the left keeps when the sheet is open) waits for a mockup and a play test. The Player tab's part is ruled (ptb-22, ptb-24: `design/rulings/player-tab-2026-12-22.md`, Left and right).

**The test feedback of 19 November, sittings 2 to 7** (2026-11-19; each ruling's "Not settled" has the rest; pages M1 and M2 were approved on 2026-11-19 and settled theirs, the rest ride with page M3)
- ⚑ For a skill rolled low or by percentage, what does the pop-up's top line read? After the Pack Creator's answer (E6). (`design/rulings/dec-test-feedback-skills-2026-11-19.md`, ⚑ 1)

**Wide PC screens** (2026-11-26, clo-21, `design/rulings/dec-creation-leftovers-2026-11-21.md`)
- ⚑ Creation's two-column steps and review stretch to 1,440 px (`--page-max-wide`), then stay centred; text in a column stops at `--reading-width`. Do other screens (the Player tab, the GM's screens, the Scene) take the same cap? For a later design sitting. (`plans/creation-leftovers-2026-11-21.md`)

**Backlog, not questions** (put off with no date; each needs a design sitting, a plan or a brief before it is built. A ⚑ here still needs Francis's word when its turn comes)
- ⚑ **A save's general rule in blocks** (sc5b-3, Francis, 2026-11-30; ⚑ 1 of #271). The save notes (`specs/town-rest.md`, piece M) ship without it; `saveRule` as pf-18 blocks (`07`, "Rule text set out like the book") waits for after 5 December.
- **Drop page references into a GM's book from what players read** (tri-1, Francis, 2026-11-30: "A"; mc-72, pf-15). Today a shown piece's "p. N" reaches players whichever book it points into. Size it with pf-15's app side (a pack saying whose book is whose); likely in the database's reads, a migration. Before first play, the pack's player text is searched for page numbers by hand (pack work, Francis).
- **Text shown on hover, for a PC** (euf-8, Francis, 2026-11-19: "we'll want to support pc more in the future but not prior to dec 5"). A player asked for an ability's description on hover; on a tablet a tap on the name opens it.
- **Players arrange the sections of their own screen, saved to their view** (euf-9, 2026-11-19). "Arrange this screen" was removed on 2026-10-26; its command and log lines are kept (05). Until then the pins and their order are the player's way to arrange the Player tab.
- **The players' map's locate tool** (the post-5-December list, 2026-11-24): the players' map card opens fitted whole with no locate; a locate button on it needs a design (P5, `plans/dec-9-the-players-scene.md`; 09, 24 Nov).
- **The GM shows players the full map too, as a second step** (Scene feedback ⚑ 11, Francis, 2026-11-26: "Yes, after Dec 5"; his F13 c). For 5 December a pack may give players a picture with the key's names painted out. After it: a second eye on the map, so the GM can reveal the full map as well. **The pack format must change for it, for the Pack Creator:** a map that has a players' version can then be revealed itself (`07`). Needs a frame first (sf-17, `design/rulings/scene-feedback-2026-11-25.md`).
- **A trait that is a table** (2026-11-24): shown as the book's table until a design is ruled.
- **A hand-added map inherited by the place's areas?** (2026-11-24): for 5 December only the pack's maps flow down the place tree (#51).
- **The players' map and What we know in the GM's view of another player's Scene, as that player reads them** (Francis, 2026-11-24: "Agree"; #85 leaves them out). Needs a migration (an "as this player" form of the reads) and a plan.
- **An account-deletion migration so every kept log line reads "A former player"** (Francis, 2026-11-25: "77 accept"; #77 does it for the call card's "Got it" line only; #84 keeps every row). Needs a plan and his yes to the migration in plain words (CLAUDE.md, Database changes).
- **The eyes on a keeper's lines in town** (`plans/dec-16-town-carry.md`, row TC6; Francis, 2026-11-25: "Approve with your recommendations"). It needs a migration on a table that is now on the main database (a store of which of a person's lines are open, a read for players of the opened lines only, and one index replaced; it removes no data). **Ask Francis again, in plain words, before the migration is written:** his earlier yes (idx-1) was given while the table had not reached main. Until then the GM reads a keeper's lines aloud.
- ⚑ **A patron's weapon rule beside the class's** (Francis, 2026-11-12): a patron's `weaponsAllowed` is in the format (`11` G-204); when the class and the patron differ, which wins? For the demon patrons' pack.
- **Tags on notes, and a filter by tag** (mc-68a, Francis, 2026-11-12). A design sitting first.
- **A "Priority" sheet to order a campaign's packs**, and a line that names the primary setting (Francis, 2026-11-13; `09b`). With the campaign's Rules screens, below.
- **Share a map with one group** (sm-2: today every member reads a shared map). Needs a migration.
- **A setting's own named hours** (hr-1; dawn, noon, dusk): a pack field; see first what the new Scene's time diagram settles (`specs/scene-build.md`).
- **A pack check that an ability is listed once** (Francis, 2026-12-05): not built.
- **Rework the campaign's Rules screens** (Francis, 2026-11-18: "note for post dec 5 we need to rework the campaign rules screens"). No detail given: ask him what bothered him before any design; it likely sits with the "Priority" sheet ruled 2026-11-13 (09). A design sitting and mockups first.
- **Light sources offered as weapon-proficiency picks** (Francis, 2026-11-18: "leave it for now revisit after the fifth"). In creation's proficiency step, a pack's light source that carries a weapon line (a torch, a flask of oil) is offered as a pick. To decide then: keep it, leave lights or improvised things out of the list in the app, or change the pack.
- An item's action verb from the pack (a \`verb\` field, 07) instead of a guess from the category id; a weapon-to-ammunition link (the bow's Fire) with M6 (parked 2026-11-07).
- **A "Reference" heading for players** on their Setting rules screen: the data side is built (an open GM reference panel reaches players, LR-10); of the panels, players see on a screen only the gear rules' (Equipment rules).
- ⚑ Camp's three option rules (smoking, inebriation, asleep on watch; m5b-4) are not built, and no ruling says when. Is fae-woodland's cooking rule structured yet?
- ⚑ Date for the hirelings / holdings / organizations design session (survey, paper test, ruling): a full design session, not dated yet (M9; ruled 2026-11-04, 08).
  - On its agenda (2026-11-05): a companion whose bonuses count on its owner's sheet while it serves (familiars, ao-2; a5-5's conjured companion is the nearest shape).
- ⚑ Date for the prep-space paper test, scope tables and encounters (ha-1): after the gate and the hirelings session, before M6 starts.
  - On its agenda (2026-11-05, Francis): a creature's rolled tables used in prep as well as at the table: flavour tables (features, what it's doing, names, lairs) and variant rows that apply a modification, rolled ahead of a session and saved with the prepared foe.
- ⚑ Date for the charter + votes + Treasurer design session (ha-5): before M7b.
- The pursuit and evasion rules aren't in the private setting pack yet: add them from the book in our own words, with page references (pack work, Francis), before M6-7's Evaded and M6-11's We run are tested.
- M6-11 (ending a fight) is a first version: confirmed after the paper dry runs (M6-12). M6-10 (GM tables) was revised by the tables dry run (09, 2026-10-29).
- ⚑ **Design session: monster ingredients, parts, potions and alchemy** (the zine's optional rule; harvesting after a fight, a GM's prompt, the alchemist's downtime) — Francis, 2026-11-09; alongside the demonology options session.
- ⚑ **Homebrew tables on fae-woodland's shape** (post-gate): two shape gaps matter: tables hang on a race (`races[].tables`) vs `tables[].forRaces`, and backgrounds as a trait list vs a d20 detail table; the app must honour both and give one Details ledger (Pack Creator's list, 2026-11-09).
- A status that changes saves (a blessing's +1 for some turns), a save set by hand, and creation's review: each stays as built until it has its own frame. The fight's save prompt is ◈ CS-3, above.
- The shapes of the two pack-format flags (G-220, G-221): designed with the Pack Creator (`11`); row 8 of `plans/dec-15-save-bonus.md` is held until then.
- The at-times line under a save's figure: look at the 12 px line at the real table, at arm's length on a tablet lying flat. Nothing to build.
- **The Saves heading's line** (row 5 of `plans/dec-15-save-bonus.md`; not built): where the rules set gives every save a bonus at times, one line under the Saves heading and above the tiles, with no signed number: "Vs magic: each save 1 lower (Spell ward, from Lore)."
- **Creation in two columns on an iPad, from 700 px** (rows L3, L7 and L8 of `plans/creation-leftovers-2026-11-21.md`; not built): the review (waits for a redrawn frame, clo-19), Who they are and Details, and Magic, Languages and Weapon skills.
- ⚑ **Design session: the downtime page** behind Research, Seek counsel, Craft item, Rewrite and Replace on the Magic tab (`specs/magic-tab.md`, MGT11). Until then each button says that downtime is not in the app yet. An older design: `design/rulings/m7-downtime-2026-11-02.md`.
- ⚑ The Magic tab (`specs/magic-tab.md`, Questions for Francis): a second concentration spell and the first one's statuses; who gives a second spell book; Memorise with no book left; the words on a downtime button; a power's icon on the Player tab.
- ⚑ **An item's power in the Player tab's Abilities book** (#2220, built): it uses the approved book page and its Uses line (99-P8, 99-P36), but no drawing shows an item's power there. Its two pictures go to Francis at sitting C: is the page right as built?
- ⚑ **The Player tab's Load tile where the rules count slots** (PR 2201's review, PT-18; built with #1834): it says the level or the speed and the slots ("Nimble", "6 of 16 slots"), with no bar. The approved drawings show it only in weight, with a bar. Its pictures go to Francis at sitting C: is it right with no bar?
