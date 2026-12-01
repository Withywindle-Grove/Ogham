---
status: absorbed
milestone: December first play (loop 6, "pop-ups wide enough to read"; intent `docs/intents/2026-11-30-popups-wide-enough-to-read.md`; builds sweep row S-24). Ruled at sitting A, 2026-11-30; its spec, from `/to-spec`, is to come
absorbed-into: docs/09-decisions-log.md (2026-11-30, pw-1 to pw-8); docs/06-screens-and-design.md (Design tokens, "Pop-up widths"; Words and voice, rule 12; Component patterns 5; Components, the atom "Link in text", not built); docs/plans/app-sweep.md (S-24 to loop 6; S-25 stays); docs/specs/town-rest.md (story 7 and the sc5b-1 line point here); docs/design/mockups/index.md (page 55, approved); docs/specs/popups-wide.md (built, phone forms as built; 2026-12-01); docs/06-screens-and-design.md (Pop-up widths, phone forms and the edit box)
supersedes: nothing as a file. Inside it: pw-1 ends fb7-7's "until then they keep beside their button" (`dec-player-popups-centred-2026-11-20.md`) and final drafts A7's "beside the button that opened it" everywhere; pw-7 rewrites 06's words rule 12 ("anchored to its button on a tablet … never a centred dialog"); pw-8 makes 09's 2026-11-26 line on the GM's detail row (centred wherever it opens) an early case of the rule
---

# Loop 6, sitting A: pop-ups wide enough to read (ruled 2026-11-30)

The designer prepared this file as a draft from the driver's brief; **Francis ruled pw-1 to pw-8 on 2026-11-30 in the driver's chat**, one at a time, each the lean, A (his words below, relayed by the driver). The sections after "Ruled" are kept as the draft asked them. Read on `main` at 21c5398, in the code only: no pop-up was measured in a browser. Every example is invented.

## Ruled

| # | Ruling | His words | Replaces |
|---|---|---|---|
| pw-1 | A. **Every card pop-up on every screen**, on a tablet and a desktop, opens centred and fits its content, 440 to 720 px (S-24 as ruled; fb7-1, fb7-4). Short choices and forms stay near 440 by themselves. Wide (720), Full, Side, Table, Picture, the drawer and Hit points keep their own sizes. **Two edit boxes are made Wide (720)**: the hook's edit box on the GM's place card (Edit before sending) and What players will see (Reveal…), since a text box has no width of its own and would stay 440 under fit (55-3 D) | "a, wide for the edit boxes too" | fb7-7's "until then they keep beside their button" and final drafts A7's "beside the button that opened it", everywhere; the 440 px card centred by its backdrop |
| pw-2 | A. **A rule's ⓘ opens centred and fitted**, as every other pop-up (55-1, 55-6 A) | "a" | Today's 440 |
| pw-3 | A. **An upright tablet (820 px) keeps the same rule**: fitted, 720 at most (55-2 A). No second rule for the full width | "a" | — |
| pw-4 | A. **720 stays the cap on every window**; the wide window (S-23, Later) may reopen it with its own pictures (55-7 A). No new token | "a" | — |
| pw-5 | A. **A name inside a fact that names a book entry is a link**: underlined in the accent, its tap area grown to 44 px tall by an invisible box above and below the words (the line's 24 px height unchanged), at least 44 px wide; two names in one fact each have their own. A new atom, **"Link in text"** (55-8 A). **A named exception to the 8 px gap rule** (06, Component patterns 5) for links in running text, as WCAG 2.5.8 makes for inline links: two links on lines straight above each other share a 10 px strip of tap area (the later one wins the tap); accepted | "a" | sc5b-1's "draws no link yet" (story 7 of `docs/specs/town-rest.md`) |
| pw-6 | A. **S-25** (a long pop-up's head and foot in view) **stays on the sweep** (fb7-8), its own mockup and loop | "a" | — |
| pw-7 | A. **06's words rule 12 is rewritten**: a pop-up comes "from the bottom on a phone, centred on a tablet and fitted to its content (Pop-up widths)"; the rest of rule 12 unchanged | "yes to both" | "anchored to its button on a tablet … never a centred dialog" |
| pw-8 | A. **The GM's detail row pop-up** (09, 2026-11-26: centred wherever it opens) **is recorded as an early case** of the rule pw-1 makes; 06's "Pop-up widths" names no exceptions | "yes to both" | — |

**The mockup page is approved, 2026-11-30** ("approve"): the A frames (the proposed or lean form in each: 55-1 B, 55-2 A, 55-3 B and D, 55-4 B, 55-5 B and C, 55-6 A, 55-7 A, 55-8 A, 55-9) draw the ruled form, the edit boxes Wide (55-3 D). The critique's finding 7 (the Pack tab's item sheet moves from beside its row to the middle, 55-5) is accepted as drawn. 55-3 D draws the hook's edit box Wide; What players will see is not drawn Wide on the page: it takes the same Wide card.

**Mockup:** `docs/design/mockups/december/55-pop-ups-wide-enough-to-read.html` (frames 55-1 to 55-9, light and dark; its critique findings 1 to 8 are on the page). Approved 2026-11-30.

## His words

> "I earlier asked that patron's pop-up sheet be widened to use more screen real-estate and make it easier to read. I'm seeing the same issue here in the rules tab. I want to do a sweep of pop-up sheets to see how many are impacted in this way (too small) - afterwards I'd like to do a loop to fix them."

> "it's too narrow on a tablet and a desktop, otherwise, ok" (on the intent's draft)

## What the app does today

- **Three placements, one width.** A plain `Dialog` is centred by its backdrop at **440 px** (`.dialog`, `--popup-width-min`). Inside a `SheetScope` (the Pack tab, creation, the full sheet, some Scene sheets, the hoard and person sheets) it is placed **beside its button**, 440 px. Inside a `CentredPopUpScope` (the Player tab, book entries, the GM's detail row, Reveal, What players see, encounter tables, a place piece's edit, Move on's way) it is **centred and fitted, 440 to 720**. `wide` pop-ups are **720** and never fitted; Full, Side, Table, Picture and the drawer keep their own sizes.
- **So the rule ⓘ on the Rules tab is centred already** (no `SheetScope` around `RulesForCampaign` as the code reads): it is narrow, not misplaced. Beside its button only where a `SheetScope` wraps a rule row (none found on the Rules tab; not checked in campaign set-up's steps).
- **The reading width is wider than the intent assumed.** `--reading-width` is 65ch, and a "ch" is a zero's width: **674 px** in Atkinson Hyperlegible 16 px (measured in the mockup's browser), not 520. A line of running text there holds about 100 characters. So a 720 card (a 696 px column) is the reading width; a 440 card (416 px) holds about 60 characters. Capped or not, a long text fits to 720.
- **A form fits to its fields.** A text box at 100% has no width of its own, so under "fit" a form stays at 440 (the hook's edit box, What players will see).

## The sweep (appendix A): the count

Confirmed: **3 too narrow** (book entries, already fixed by wbp-1 to wbp-3; a rule's ⓘ; a call to adventure's text on the GM's place card) and **12 borderline**, the same twelve kinds the intent names (the Rules tab's Change…? and Reset…?, the mode's procedure, the rest rule, the hook's edit box) and seven more. **11 more are "?"**: they hold text whose length comes from a pack or a player, unread on a device. The intent's "64 pop-ups" grouped sites; appendix A lists all 178 production open sites (tests and the gallery left out).

## The ⚑, as they were asked

### pw-1 (intent ⚑1) Which pop-ups change

| Option | What | Cost |
|---|---|---|
| **A (lean)** | **S-24 as ruled: every card pop-up on every screen** opens centred on a tablet and fits its content, 440 to 720 (fb7-1, fb7-4). Short choices and forms stay near 440 by themselves, so the 12 borderline and the 11 "?" need no list. Wide (720), Full, Side, Table, Picture, the drawer and a form fitted to itself (Hit points) keep their sizes | One part change (`CentredPopUpScope` on by default, its `SheetScope` beside-the-button placement retired on a tablet); every screen family's committed layout checks and pictures move. 3 to 5 tickets, mostly pictures |
| B | Only the 3 too narrow and the 12 borderline, named one by one | 15 call sites, each a scope; three placements stay in the app |
| C | Only the 3 too narrow | Two sites; the Rules tab's Change…? stays thin |

Why A: fit-to-content already keeps a short pop-up short, which is the intent's "short choices and small forms stay as they are". One rule everywhere ends the "sometimes left, sometimes centred" Francis named on the Player tab (fb7-1). B and C keep three placements.
Not settled by A: **the hook's edit box** and **What players will see** (a text box) stay 440 under fit (above). To widen them: make them Wide (720), a builder's one-line change but a visible one: ⚑ inside pw-1, drawn in 55-3.

### pw-2 (intent ⚑2) A rule's ⓘ: where it opens

| Option | What | Frame |
|---|---|---|
| **A (lean)** | **Centred, fitted, as every other pop-up** (it is centred today; only wider) | 55-1, 55-6 A |
| B | Beside its ⓘ, fitted | 55-6 B: sideways it hugs the left and its place moves with the row tapped |
| C | Today's: centred, 440 | 55-1 as built |

### pw-3 (intent ⚑3) An upright tablet (820 px)

| Option | What | Frame |
|---|---|---|
| **A (lean)** | **The same rule** (fb7-6): fitted, 720 at most; on 820 a long one leaves 50 px each side | 55-2 A |
| B | A long pop-up takes the full width less the margins (788) | 55-2 B: 68 px more line, about 8 more characters a line; a second rule to build and test |

### pw-4 (intent ⚑4) A desktop window wider than a tablet

| Option | What | Frame |
|---|---|---|
| **A (lean)** | **720 stays the cap** on every window; the wide window (S-23, Later) may reopen it with its own pictures | 55-7 A |
| B | A wider cap from 1440 px, a new token (drawn at 880) | 55-7 B: about 110 characters a line in body text, against the 65-character measure |

Why A: 720 is the reading width (above); 880 is past it, about 125 characters a line. His "too narrow on a desktop" is answered by 440 → 720.

### pw-5 (intent ⚑5; sc5b-1) A link inside a fact

A fact on the GM's place page names a book entry ("Watch: 6 Lantern Wardens under Captain Orla; at night a Bog lurker in the reeds"). The name opens its entry. The line keeps its 24 px height.

| Option | What | Frame |
|---|---|---|
| **A (lean)** | **The name underlined in the accent, its tap area grown to 44 px tall** by an invisible box above and below the words (the line's height unchanged), at least 44 px wide. Two names on one fact each have their own. A new atom, "Link in text" | 55-8 A |
| B | The whole fact is one button; the name underlined only to show where it goes | 55-8 B: one target, but a fact naming two entries can open only one |
| C | The name plain in the prose; a quiet button under the fact, "Read: Bog lurker", one per entry | 55-8 C: a 44 px target with nothing overlapping, but a line more per entry |

Why A: it keeps the fact one calm line and serves a fact that names two entries. Its catch: two links on lines straight above each other would share 10 px of tap area (the line is 24, the target 44); C never does. The 8 px gap rule (06, Component patterns 5) would need a named exception for links in running text, as WCAG 2.5.8 makes for inline links.

### pw-6 (new) S-25, a long pop-up's head and foot in view: joins this loop?

| Option | What |
|---|---|
| **A (lean)** | **No: it stays on the sweep (fb7-8)**, its own mockup and loop. Wider makes long pop-ups shorter, so fewer scroll |
| B | Yes: sticky head and foot in every centred pop-up; needs its own frames first, more than a ticket |

### pw-7 (new) 06's words rule 12 contradicts the built rule

Rule 12 says a pop-up is "anchored to its button on a tablet … never a centred dialog". Since fb7-1 and wbp-3 it is wrong for the Player tab and book entries; after pw-1 A it is wrong everywhere.

| Option | What |
|---|---|
| **A (lean)** | **Rewrite it**: "from the bottom on a phone, centred on a tablet and fitted to its content (Pop-up widths)"; the rest of rule 12 unchanged |
| B | Keep "anchored" and list the centred exceptions (only if pw-1 is B or C) |

### pw-8 (new) 09:1743 against fb7-7

09:1743 (2026-11-26) says the GM's detail row pop-up is "a centred card up to `--popup-width-max` on a tablet, wherever it opens"; fb7-7 (2026-11-20) kept every pop-up off the Player tab "beside its button" until S-24. **The code holds 09:1743**: `BookDetailPopUp` sets `CentredPopUpScope` (`src/app/BookDetail.tsx`). It is a later, named exception, not a clash in the app; only 06's "Pop-up widths" fails to name it.

| Option | What |
|---|---|
| **A (lean)** | **Record it as an early exception** that pw-1 A makes the rule; 06 names no exceptions after pw-1 |
| B | If pw-1 is B or C: 06's "Pop-up widths" adds the detail row to its list of centred pop-ups |

## Unchanged with any pick

- The phone: under 700 px the sheet comes up from the foot, the full width (55-9).
- ✕, Escape and a tap outside close a pop-up; focus goes back to what opened it; one accent per pop-up.
- The Player tab (fb-7, built). No pop-up gains or loses content.

## Size (if every lean)

**3 to 5 tickets** (low / likely / high: 3 / 4 / 6 builder turns), most of the work in pictures, not code. Spec: from `/to-spec` after sitting A.

| Piece | What |
|---|---|
| The part | `Dialog`: centred and fitted by default on a tablet; the beside-the-button placement (`sheetPlace`, `anchorNow`) retired from 700 px. The scope providers set today become no-ops (removed or kept, the builder's call) |
| The link | A new atom, "Link in text", on the place page's facts that name an entry (story 7 of `docs/specs/town-rest.md`) |
| Pictures and checks | Every committed layout check that measures a pop-up beside its button, per screen family; a new check: a long rule ⓘ 720 and centred at 1180 x 820 and 820 x 1180, a short form 440, the phone's sheet at 375 |
| Docs | 06 "Pop-up widths", rule 12, the Sheet and Dialog rows; the sweep's S-24 done |

**Scope checks for the builder (go in the spec):** a pop-up that changes size other than by fitting (a form that grows, a table that shrinks) is a stop-and-ask; Wide, Full, Side, Table, Picture, the drawer and Hit points keep their forms; a `SheetScope.Provider value={false}` inside a scope is listed, not changed.

## Honest notes

- Nothing measured in a browser or on an iPad: the verdicts are from reading the code and the content each pop-up holds. The 11 "?" depend on pack or player text.
- Not checked: campaign set-up's steps (whether a rule row there sits in a `SheetScope`); every committed layout check that will change; Larger text inside a 720 card (it reflows; not drawn).
- The mockup's widths come from the browser's fit of the drawn text in Atkinson Hyperlegible 16 px (Chromium, not Safari); the app's own may differ by a few pixels.
- The intent put the reading width at 520 px (an estimate); measured, 65ch is 674 px in the app's body face. The intent is his record and is not changed here.

## Docs to update (done 2026-11-30)

- `docs/09-decisions-log.md`: three lines (below).
- `docs/06-screens-and-design.md`: Design tokens, "Pop-up widths" (every screen); Words and voice, rule 12 (pw-7); Component patterns 5 (the link's exception, pw-5); Components: a new atom "Link in text" (not built). The Detail sheet row already reads "centred card on tablet"; its Code column moves with the build.
- `docs/plans/app-sweep.md`: S-24 to this loop (built with its spec); S-25 as pw-6 rules.
- `docs/specs/town-rest.md`: story 7 and the sc5b-1 line point to this loop.
- `docs/design/mockups/index.md`: page 55's rows, approved 2026-11-30; the page's own status line too.
- `docs/10-open-questions.md`: nothing (the ⚑ live here and in the intent).

## 09 lines

Entered as three lines in `docs/09-decisions-log.md` (2026-11-30, "Sitting A, loop 6"): pw-1 to pw-4 and pw-8 with the page's approval; pw-5; pw-6 and pw-7.

## Appendix A: the sweep, site by site

Read in the code at 21c5398. **Holds:** R reading text, C short choice, F small form, L list, T table, P picture, M menu. **Width now:** 440 (centred by the backdrop), 440b (beside its button, in a `SheetScope`), fit (centred, 440 to 720), 720 (Wide), own (Full, Side, Table, Picture, drawer, Hit points). **Verdict:** TN too narrow, BL borderline, OK fine; "?" unsure. "Player tab" sites are fb-7's, out of scope. Test files and the gallery are left out.

**Too narrow (3)**

| Site | Family | Holds | Now | Verdict |
|---|---|---|---|---|
| `ui/creation.tsx:1179` (`EntryPanel` as a sheet) | Creation, Magic, Pack | R | fit | TN, fixed (wbp-1 to wbp-3) |
| `ui/ruleRows.tsx:237` (a rule's ⓘ) | Rules tab | R | 440 | TN |
| `app/CallsToAdventure.tsx:547` (a call to adventure's text) | GM place card | R | 440 | TN |

**Borderline (12)**

| Site | Family | Holds | Now | Verdict |
|---|---|---|---|---|
| `app/RulesForCampaign.tsx:492` Change…? | Rules tab | R | 440 | BL |
| `app/RulesForCampaign.tsx:529` The set-up (copy by hand) | Rules tab | R | 440 | BL |
| `app/RulesForCampaign.tsx:540` Reset…? | Rules tab | R | 440 | BL |
| `ui/ruleRows.tsx:95` a rule's choices | Rules tab | R, C | 440 | BL |
| `ui/ruleRows.tsx:512` Use a preset? | Rules tab | R, L | 440 | BL |
| `app/CallsToAdventure.tsx:428` Rumours (a table) | GM place card | T | 440 | BL |
| `app/CallsToAdventure.tsx:601` Edit before sending | GM place card | F (long text) | 440 | BL (stays 440 under fit) |
| `app/SceneProcedure.tsx:135` the mode's procedure | Scene | R, L | 440 | BL |
| `app/RestPrompt.tsx:21` Rest (the rule's whole words) | Scene | R | 440 | BL |
| `app/SceneBand.tsx:435` a band fact's lines | Scene | R | 440 | BL |
| `app/MarchingOrder.tsx:386` About marching order | Scene | R | 440 | BL |
| `app/ItemSheet.tsx:407` an item's sheet | Pack tab, full sheet | R, L | 440b | BL |

**Unsure (11)**

| Site | Family | Holds | Now | Verdict |
|---|---|---|---|---|
| `app/EquipWarning.tsx:160` a blocked equip's rule note | Pack tab | R | 440b | ? (pack text) |
| `app/FinishCreation.tsx:429` Weapon skills | Creation | R | 440b | ? |
| `app/HoardSheet.tsx:428`, `:498` a hoard and a thing in it | GM place card | R, L | 440b | ? (pack text) |
| `app/RequestCard.tsx:697` a roll on a table | Town | T | 440 | ? |
| `app/SceneTime.tsx:2786` Rest is due | Scene | L, C | 440b | ? |
| `app/SceneTime.tsx:2980` a step's table roll | Scene | T | 440b | ? |
| `app/SheetParts.tsx:222` Notes (full sheet) | Full sheet | R, L | 440b | ? (player text; fit on the Player tab) |
| `app/SheetSection.tsx:110` a section to read | Full sheet | R | 440b | ? |
| `app/Statuses.tsx:502` a status | Full sheet, Scene | R | 440b | ? (fit on the Player tab) |
| `app/Messages.tsx:414`, `app/PlaceCard.tsx:441`, `:611` a picture in a 440 card | Messages, place card | P | 440 | ? (a picture, not text; not this loop's question) |

**Fine (the rest)**

| Family | Sites | Holds | Now |
|---|---|---|---|
| Already centred and fitted | `BookDetail:104`, `EncounterTables:441`, `PlaceCard:1129`, `RevealPopup:160`, `RevealToPlayers:39`, `WhatPlayersSee:77`, `MoveOnParts:380`, `:460`, `BlockedSheet:18` (reading) | R, F | fit |
| Wide | `GmTownParts:358`, `KnowledgeSheet:103`, `PlaceCard:323`, `:1366`, `PlacePicker:525`, `PlaceRules:57`, `:140`, `:168`, `:237`, `PlayersPlaceCard:177`, `:197`, `:224`, `Statuses:822`, `:856`, `:871`, `TravelCard:705`, `MoveOnParts:388`, `:434`, `creation:2443` | R, L, F | 720 |
| Own size | `AboutThisApp:51`, `CampaignSetupSteps:111`, `EncounterTables:530`, `:570`, `:632`, `:654`, `KindredTables:318`, `LibraryScreen:438`, `PersonSheet:353`, `PlaceFacts:317`, `PlayersTown:211`, `PrepareScreen:337`, `TownPlaceSheet:187`, `shellMenu:114`, `MapParts:501`, `creation:2286`, `HpInPlace:233`, `:249` | various | own |
| Player tab (fb-7, built) | `AtHandSheets:133`, `:211`, `:244`, `ItemSheet:362`, `player/NoticesSheet:38`, `player/PlayerTraits:265`, `:288`, `player/PlayerVitals:226`, `:237`, `PortraitSheet:78`, `LightSection:273`, `Statuses:363` | R, C, F | fit |
| Scene and expedition | `ActivityButtons:266`, `CalendarStart:120`, `:271`, `:310`, `CampCard:367`, `:408`, `:477`, `CampNight:81`, `:121`, `EncounterWaiting:192`, `LightSection:467`, `MarchingOrder:470`, `NightRest:161`, `PartyGroups:698`, `:742`, `ReminderCard:315`, `SceneBand:428`, `SceneReminders:134`, `SceneTime:2013`, `:2038`, `:2044`, `:2073`, `:2517`, `:2582`, `:2818`, `:2933`, `:2973`, `:2992`, `:3088`, `:3162`, `:3258`, `:3439`, `TravelCard:426`, `:469`, `:539`, `WeatherSheet:201` | C, F, L, short R | 440 or 440b |
| GM place card and town | `CallsToAdventure:296`, `:317`, `:332`, `:342`, `:415`, `:485`, `:496`, `:523`, `GmPlacePage:939`, `HoardSheet:522`, `:537`, `TownActions:277`, `:349`, `:425`, `:473`, `TownRequestCards:79`, `TownScreen:216`, `PlayersWhereTo:115`, `WhatWeKnow:68` | C, F, L | 440 or 440b |
| Pack, items, purse | `ChargesDialog:45`, `EquipWarning:177`, `:293`, `ItemMoves:131`, `ItemSheet:437`, `:493`, `:692`, `PackScreen:985`, `PurseSheet:234`, `:267`, `StashScreen:65`, `GiveCharacter:106` | C, F, L | 440b |
| Creation and the full sheet | `CampaignFields:130`, `CharacterOverview:115`, `Characters:1709`, `:2370`, `:3101`, `:3141`, `CreationReview:175`, `:205`, `:227`, `FinishCreation:241`, `:263`, `:277`, `:389`, `GuidedCreation:1221`, `:1237`, `KindredTables:374`, `SheetEdit:334`, `:414`, `BreakdownSheet:80`, `appRules:31`, `SettingRules:355` | C, F, L, short R | 440 or 440b |
| Shell and menus | `AppUpdate:103`, `Messages:546`, `MoreMenu:131`, `Retired:113`, `creation:323` | C, M, short R | 440 or 440b |
