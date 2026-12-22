---
status: built, merged 2026-12-03 (PR #393). Ruled at sitting B, 2026-11-30 ("yes"); tickets #302–#313 (A), #314–#321 (B), #322–#329 (C). Written by the designer from Francis's `/to-spec` of 2026-11-30. The test seam approved by Francis, 2026-11-30 ("yes"): seam 2 (the database tests on the TEST project), with seam 1's reader tests for the pure parts
loop: 7, spec B of three (sp-19): A `docs/specs/supplement-format.md`; B import and update; C `docs/specs/supplement-switches.md`
rulings: docs/design/rulings/loop7-supplement-packs-2026-11-30.md (sp-7, sp-16's F4 and F4/I3, sp-17, sp-18, sp-19; its "36 pain items mapped"). `meta.replaces` as built (07, ruled 2026-10-30); of-14 (a patch's removed entry shown "Off")
intents: docs/intents/2026-11-30-supplement-packs.md (accepted 2026-11-30)
mockups: december/56-a-supplement-in-a-campaign.html, frame 56-5 (the Update preview's names; approved 2026-11-30). Update all from several files (I2) and grouped import notes (I4): built to data and logic, stopping before the screen (B-3 A); their screens are page "Adventure shapes and Update all" (`docs/design/mockups/december/58-adventure-shapes-and-update-all.html`, page 58; its ⚑ ruled 2026-12-01, `docs/design/rulings/page-58-adventure-shapes-update-all-2026-12-01.md`; the page itself awaiting approval)
order: after spec A merges to `main` (it reads A's entry `replaces` and parts). Side by side with spec C; both touch the library reader, so this spec's reader ticket (B1) lands first and C rebases on it
estimate: 7 / 9 / 13 builder turns, low / likely / high, before review rounds (sitting A's "4 to 5 tickets"; 6 expected, I1's bench script counted)
---

# Spec: supplement packs, import and update

Loop 7 of the build loop, spec B. It makes an Update safe to run on a pack that characters already use: a renamed entry carries its characters over, a removed one stays on the sheet by name marked Off, and the preview names each character the Update changes before anything is saved (frame 56-5). It also lets the Pack Creator ship a stack of packs in one go, see its pack in the app on the test project, and read import notes without the expected ones drowning the rest. No trial copy (sp-17). Every example is invented.

## Problem Statement

**An Update can silently break characters.** Characters store only an entry's id. Update replaces a pack in place: an entry with the same id carries on, an entry left out is deleted, and nothing checks who used it. For a character, a dropped or renamed id means: a class or kindred vanishes from the sheet with its figures; a spell or a background shows as its raw id; a patron shows "(pack not attached)" and asks for a new choice; a rule choice falls back to its default. Nothing says so before the Update runs, and an Update reaches every campaign using the pack at once.

**Shipping a stack is slow.** Every build means a manual Update, one pack at a time, in the order a README gives.

**Only Francis sees a pack in the app.** The Pack Creator's faults are found at the table.

**Expected notes drown real ones.** An import lists every note the reader has; the ones a supplement always produces hide the one that matters.

**Bundles are untried.** A `.zip` with pictures imports in code, but no one has run one through the app end to end.

## Solution

**A rename carries over** (sp-16, F4). An entry whose `replaces` lists an old id is the same thing: a character, a campaign's choice and a place made in play that name the old id read the new entry. Nothing is rewritten; the old id resolves.

**A removal is said, and kept on the sheet** (sp-16, F4/I3). An entry a character uses that the new version drops stays on that character's sheet by name, marked Off, as a patch's removed entry already is (of-14). It is offered to no one.

**The preview names who changes** (frame 56-5). Before the counts, "2 characters it changes": each character by name and campaign, and in a sentence what changes for them ("Her kindred Ash-kin is now called Ash-born. She keeps it." / "His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off."). Then the counts, each opening its list: Renamed, Removed, New, Changed. One accent button, "Update in 3 campaigns". No version numbers, no "pack", no trial copy (sp-17): the names and Undo answer I3.

**Update all from several files** (I2; p58-1). No new button: the library owner picks several pack files through Import files (the button reads so from page 58, 2026-12-02; a browser picks files, not a folder; "from a folder" reads "the files of a folder"); a file already in the library becomes an Update, and with more than one file the order step opens (frame 58-2); the app orders them by `requires`, previews each in turn with its names and counts, and updates them in that order.

**Expected notes fold** (I4). Import notes the reader tags as expected (a known interim, a field kept as text until its release) are grouped under one folded line, "23 expected notes", its head styled as its neighbours' (p58-9); the rest show first.

**A bench for the Pack Creator** (sp-18, I1, I6). An account on the TEST project only, a standing "Pack bench" campaign with a character per class, and a script that signs in, imports through the app's own import (bundles included) and saves a picture per screen. Its password lives in the private notes.

## User Stories

1. As a GM, I want an Update to tell me which characters it changes, by name and campaign, before I press it, so that I never find a broken sheet at the table (56-5).
2. As a GM, I want each changed character's line to say what changes in one plain sentence, so that I know whether to warn the player.
3. As a GM, I want a renamed thing to keep working on every sheet that has it, so that a character's kindred, class, spell, background or patron survives a rename (F4).
4. As a GM, I want a rule choice my campaign made to survive its option's rename, so that my campaign's rules do not fall back to defaults.
5. As a GM, I want a place made in play from a pack entry to keep its link after a rename, so that my map stays whole.
6. As a GM, I want a thing a new version removes to stay on a character's sheet by name, marked Off, so that the player keeps what they had and sees it is no longer in play (F4/I3).
7. As a GM, I want a removed thing offered to no one afterwards, so that new characters do not pick it.
8. As a player, I want my character's removed thing to show by its name, never as a raw id, so that my sheet still reads.
9. As a GM, I want the counts (Renamed, Removed, New, Changed) under the names, each opening its list, so that I can check the details when I want to.
10. As a GM, I want counts of 0 left out and counts of 999 to fit, so that the preview stays calm with large packs.
11. As a GM, I want no characters list when the Update touches none, so that a harmless Update reads as one.
12. As a GM, I want one button saying how many campaigns the Update reaches, so that I know its reach before I press it.
13. As a GM, I want to undo an Update right after it, so that a mistake costs one tap (B-2 A, ruled at sitting B).
14. As a GM, I want a long character name and a long campaign name to wrap, so that nothing is cut.
15. As Francis, I want to update every pack of a stack from one folder, in `requires` order, so that a ship costs me one action instead of one per pack (I2).
16. As Francis, I want each pack's preview, names included, shown in turn during Update all, so that a folder update is as safe as a single one.
17. As Francis, I want a file in the folder that is not in my library offered as a new import in the same run, so that a stack's new member needs no second trip.
18. As Francis, I want a file the app cannot read named with its reason and the rest still offered, so that one bad file does not stop a ship.
19. As Francis, I want the folder's order to come from the packs' `requires`, never from file names, so that a setting is always updated before what needs it.
20. As the Pack Creator, I want expected import notes grouped under one folded line, so that a real problem is seen first (I4).
21. As the Pack Creator, I want the folded line to say how many notes it holds, so that nothing is hidden without a count.
22. As the Pack Creator, I want an account on the test project and a standing Pack bench campaign, so that I see my pack in the app before Francis does (I1).
23. As the Pack Creator, I want a script that imports through the app's own import and saves a picture per screen, so that each ship has pictures to compare.
24. As the Pack Creator, I want bundles (a `.zip` with pictures) run through that script, so that a bundle is tried before Francis imports one (I6).
25. As Francis, I want the bench account unable to reach the main project, and its password never in the repository, so that the Pack Creator's work cannot touch my real campaigns.
26. As a GM, I want an Update that fails to save nothing at all, with today's words, so that a half-updated pack is impossible.
27. As a GM offline, I want Update unavailable with the offline line's reason, as every library change is today, so that I know why.

## Implementation Decisions

**Renamed ids read through (B1, the reader ticket; lands first).**
- A rename is resolved where an id is looked up, not by rewriting stored ids: the campaign's entry lookups (the stack's resolver and the entry lookups by kind and id) take spec A's old-id map and answer an old id with its new entry. Characters, campaign option choices and places keep what they stored. This is a technical choice (no stored data changes, nothing visible differs from a rewrite) and is logged in 09 by the builder.
- `comparePacks` learns renamed: an entry whose `replaces` names a removed id is listed as renamed, not as one removed and one added.

**A removed entry kept, marked Off (B2).**
- When the new version leaves out an entry that a character, a campaign's choice or a place still uses, the entry is kept, marked removed: hidden from every offer (creation, Add item, the shop, Add foe, the library's list), still readable by name, its hidden fields still split. A character's sheet shows it by name with "Off", as of-14's removed patch entry. The import function keeps it, marked removed: one additive migration, on the test project first; nothing is deleted (B-1 A, ruled at sitting B).
- An entry no one uses is removed as today.

**The Update preview's names (B3, frame 56-5).**
- Before saving, the app reads the characters in every campaign that uses the pack (the GM's own; `loadPackUses` gives the campaigns) and finds each whose stored ids meet a renamed or removed entry: kindred, class, spell, background, patron, rule choice and held item.
- One line per character: name, campaign, and one sentence per change, in 56-5's words. Pronouns follow the character's own word if the sheet has one; otherwise the name is repeated (no guess).
- Counts as 56-5: Renamed, Removed, New, Changed, each a row with ›, opening its list; a zero count is not drawn. One accent button, "Update in N campaigns" ("Update" when N is 0). Built in the existing preview (`PackPreview`), replacing its "added / changed" lines for the update mode.

**Update all from a folder (B4; data and logic; its screen waits for the follow-up page, B-3 A).**
- A pure function orders a set of read packs by `requires` (a cycle or a missing need is named and that pack skipped) and pairs each with its library pack (by `meta.id` and `meta.replaces`) or marks it new when it has an id the library lacks; a file with no `meta.id` is skipped and named (#464, built in #498).
- Each pack's update runs the same command as a single Update, in order, stopping at the first failure with what was done said.
- The run (page 58, p58-2, p58-3): no Skip; ✕ ends the run and what is saved stays; at the end one toast with one Undo for the whole run, each file's Undo (B-2 A) in reverse.
- The built Import button's label becomes "Import files" with this ticket (page 58, approved 2026-12-02).

**Grouped import notes (B5; data and logic; its screen waits for the follow-up page, B-3 A).** The reader's notes gain a tag, expected or not; the expected set is a list kept beside the reader (a field read as text until its release, a known interim). The checker prints them grouped the same way.

**The bench (B6, technical; I1, I6).** A test-project account and its "Pack bench" campaign, made by a script in the manner of the test campaigns' seed script, reading the account from the environment (never the repository). A second script signs in, imports a given file or bundle through the app's own import (the browser, not the database), opens each named screen and saves a picture. It refuses to run against any project but the test one. It ships with its own tests beside it (the order, the refusal).

**Undo an Update (B-2 A; ticket #317).** The Update keeps the previous version's entries (B-1's kept entries) and is logged; Undo updates back to them, one tap, as 56-5 draws.

**Commands and permissions.** No new command: Update and Import stay the library's commands (owner only); the Update becomes logged for its Undo. Reading the characters for the preview uses what the GM can already read. B2 changes the import function: one additive migration, on the TEST project first, and its push to the main project is Francis's.

**Docs, in the same pull request.** 05: Update pack (the names, the kept entry, Update all). 06: the Update preview's names (Components, the preview's Code column). 07: entry `replaces` in Update's table beside `meta.replaces`. 04: a removed entry kept while used. `docs/testing.md`: the bench and its scripts.

**Scope checks for the builder** (stop and ask):
- Any screen for Update all or the grouped notes before its mockup.
- Rewriting a stored id anywhere.
- A migration that drops or renames data.
- The bench reaching the main project.

## Testing Decisions

A good test checks what a GM or the Pack Creator would see: who is named, what a sheet shows after an Update, what order a folder runs in. Each test's purpose is written first as a plain sentence. Every pack and character is invented.

**Seam 2: the database tests on the TEST project** (prior art: the library, campaign-packs and pack-delete database tests).
- Import, then Update with one entry renamed through `replaces`: a character with the old id reads the new entry; a campaign's rule choice on a renamed option keeps its choice.
- Update with one entry removed that a character uses: the entry is still readable by name, offered nowhere, and shown Off; one no one uses is gone.
- The preview's names: for a GM with two campaigns using the pack, the characters touched are named with their campaigns, and none from a campaign that does not use the pack.
- As a player, a kept removed entry's hidden fields stay hidden.
- A failed Update saves nothing.

**Seam 1's pure tests** (the reader's tests): `comparePacks` with renames; the folder order by `requires`, a cycle and a missing need; the expected-notes tag.

The 56-5 screen gets unit tests beside the preview's own (names, sentences, zero counts left out, the button's words) and a layout check at 1180 × 820 and 375 (prior art: the library's layout checks); Playwright at most `--workers=2`.

## Out of Scope

- A trial copy, or a version pinned per campaign (sp-17).
- The format of `replaces` and parts (spec A); the GM's switches (spec C).
- The Pack Creator's own sync and ship scripts (T6, T8) outside the repository.
- The zine's rebuild (loop 8).

## Further Notes

**Pain-list items this spec closes:** F4 (Update), I1, I2 (data and logic; its screen after the follow-up page, B-3 A), I3 (answered by sp-17 through the names and Undo), I4 (as I2), I6.

**Tickets (a guess, 6):** B1 renamed ids read through, `comparePacks` renamed; B2 a removed entry kept, marked Off; B3 the Update preview's names (56-5); B4 Update all from a folder, logic; B5 grouped notes, logic; B6 the bench and its scripts, bundles tried.

**Sitting B (2026-11-30):**
- B-1 · How a removed entry keeps its name. Ruled at sitting B: A, the import function keeps an entry still in use, marked removed (one additive migration on the test project first; nothing is deleted, in line with "Nothing erased") (driver, technical).
- B-2 · Undo of an Update. Ruled at sitting B: A, the Update keeps the previous version's entries and is logged, and Undo updates back to them; ticket B04 (#317) stays ("a").
- B-3 · Update all from a folder and the grouped import notes. Ruled at sitting B: A, their logic lands now; their screens wait for the designer's follow-up page "Adventure shapes and Update all" (the next free page in `docs/design/mockups/december/`, not yet drawn; F5 to F8, Update all from a folder and the grouped import notes) ("a"). Page 58 drew them; its ⚑ ruled 2026-12-01 (p58-1: the way in is Import a file, several files), the page awaiting approval.

**The parts it relies on** (checked in the code, 30 Nov, main e0b5cd75):

| Part | Where it lives |
|---|---|
| The library's Import and Update commands (`library.import`, `library.update`, both through `import_pack`) | `src/modules/library/library.ts`; `import_pack` in `supabase/migrations/` |
| The campaigns that use a pack (`loadPackUses`) | `src/modules/library/library.ts` |
| What an Update changes (`comparePacks`) | `src/modules/library/packFile.ts` |
| The import and update preview (`PackPreview`) | `src/app/PackPreview.tsx`, used by `src/app/LibraryScreen.tsx` and `src/app/SettingRules.tsx` |
| Bundles (`readBundle`, `readPackOrBundle`) | `src/modules/library/packBundle.ts`, `scripts/pack-bundle.mjs` |
| The stack's resolver | `src/modules/library/stack.ts` |
| A removed patch entry shown "Off" (of-14) | `src/modules/library/patches.ts`, `src/modules/characters/sheetCombat.ts` |
| A patron with no pack, "pack not attached" | `src/modules/characters/patrons.ts` |
| The test campaigns' seed script (the bench's prior art) | `scripts/seed-test-campaigns.mjs` (`npm run seed:test`) |
| Entry `replaces` and its old-id map | not found: spec A builds it |
| An Update's Undo | not found: built here (B-2 A, #317) |
| A removed entry kept while used | not found: built here (B-1 A) |
| Update all from a folder, the expected-note tag, the bench account and scripts | not found: new in this spec (expected) |

**Ruled at sitting C (Francis, 2026-12-03, all as recommended):** P1 the Update preview stays inline with Cancel (not 56-5's pop-up or sheet with ✕). P2 the count rows' pop-ups are approved from the picture. P3 with no Pronouns field the name is repeated. P4 the possessive (Pell’s, Wardens’) stays. P5 a rename that changes nothing a player sees names no one and still counts under Renamed. P6 the renamed-id note gets plainer words than file keys: a designer follow-up ticket. P7 only Setting rules shows the note. 1 Update all skips a file with no `meta.id` and says so: a follow-up ticket. 2 after a rename a GM change saves the new key beside the old one, the old kept and never read: kept. 3 players' ways on, shared knowledge and the town map number read through a rename: a follow-up migration ticket. 4 two switches for one rule after a rename, the newest wins: kept. 5 the "is off under …" words: a designer follow-up ticket. 6 an "Off" mark on a kept spell, kindred, class or patron: wanted, a mockup first, a follow-up ticket. 7 Undo after an Update from Setting rules too: a follow-up ticket. 8 Rules for this campaign still lists a kept option: kept. 9 the database's switch match refuses an old id as the app does: a small follow-up migration ticket. Two technical follow-ups: `private.campaign_rules_sets` reads a rule choice through a rename, and `weather_every` uses the option's default when nothing is stored. The Import button's label waits for the page-58 screen ticket.
