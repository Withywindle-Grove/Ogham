---
status: written by the designer from Francis's `/to-spec` of 2026-12-01 (loop 7b, all five specs at once; no interview, seams as ruled that day); awaiting sitting B. The test seam, as Francis named it on 2026-12-01: loop 7 spec B's Update preview (its unit tests beside `PackPreview`, and its database tests on the TEST project for what an Update writes), with seam 1's pure tests for the grouping
loop: 7b, spec D of five (lb-9): A `docs/specs/setting-format.md`; B `docs/specs/adventure-format.md`; C `docs/specs/setting-switches.md`; D Update at scale; E `docs/specs/place-words.md`
rulings: docs/design/rulings/loop7b-setting-and-adventure-packs-2026-11-30.md (lb-24's C-I1 and A-I2, lb-23's A-F7 shown in the preview). Loop 7 spec B (`docs/specs/supplement-import.md`: the preview's names, 56-5; B-1 A a removed entry kept; B-2 A an Update's Undo; B-3 A Update all's logic). M8b slice 0 (a place made from a pack; "a pack update changes nothing the campaign already has", which A-I2 changes for words the GM has not edited); g2b (a piece edited in place, versioned)
intents: docs/intents/2026-11-30-setting-and-adventure-packs.md (accepted 2026-11-30)
mockups: page "Adventure shapes and Update all" (`docs/design/mockups/december/58-adventure-shapes-and-update-all.html`, page 58; its ⚑ ruled 2026-12-01, `docs/design/rulings/page-58-adventure-shapes-update-all-2026-12-01.md`; the page itself awaiting approval) draws the grouped preview, the places refreshed and kept, "Book's words changed" with Compare, and the changelog (frames 58-3 to 58-6). Until Francis approves it, the tickets build data, logic and tests and stop before the screen (mockups first). Frame 56-5 (approved 2026-11-30) stays the preview's base
order: after loop 7 spec B (`supplement-import`) merges to `main`: it extends that spec's preview, its Update's Undo and its kept entries. A-F7's reading (`meta.changelog`) is 7b-B's; the changelog ticket follows 7b-B, or reads the field itself if 7b-B has not merged
estimate: 5 / 7 / 10 builder turns, low / likely / high, before review rounds, the screens' ticket counted once the page is approved (sitting A's "3 to 4 tickets"; 4 expected)
---

# Spec: Update at scale

Loop 7b of the build loop, spec D. A setting's rebuild will reword about a thousand entries and rename about 255 in one Update; an adventure's rebuild rewords places the campaign has already made. This spec keeps that Update readable and useful: the preview groups what changed by kind, with counts, folded; the words of every place the campaign made from the pack and the GM has not edited follow the new version; a place the GM has edited keeps his words and says the book's changed; and the pack's own changelog says what changed in words. Its screens have no mockup yet. Every example is invented.

## Problem Statement

**A thousand changes is a wall.** Loop 7 spec B's preview lists Renamed, Removed, New and Changed, each opening a flat list. A setting rebuild changes around a thousand entries; the GM cannot read the list, and the few that matter (a rename a character uses) sink in it.

**Made places keep old words forever.** A place made from a pack keeps the words it was made with; "a pack update changes nothing the campaign already has". When the Pack Creator fixes a place's description, the campaign never sees it, though the GM never touched that place.

**An edited place cannot be compared.** Where the GM did edit a place, there is no way to see that the book's words moved on.

**Nothing says why the pack changed.** The preview shows what changed, not why; the Pack Creator's own words about a version have nowhere to go.

## Solution

**Grouped by kind** (C-I1). The preview's names of characters stay first (56-5). Below them, what changed, grouped by kind, each kind one folded line with its counts ("Items, 812 reworded ›"; "Items, 3 renamed, 1 removed"), opening its list. Renames and removals that a character uses stay named first, as loop 7 spec B built them.

**Places refreshed** (A-I2). The Update refreshes the pack's words of every place a campaign made from it that the GM has not edited. A place the GM has edited keeps his words; its row says "Book's words changed" with Compare ›, which shows his words beside the book's. The preview lists both: how many places are refreshed, and each edited place by name.

**The changelog** (A-F7). The preview shows the pack's `meta.changelog` lines for the versions between the one in the library and the new one, newest first.

**One Undo.** The Update's Undo (loop 7 spec B, B-2 A) puts back the refreshed places' words with everything else.

## User Stories

1. As a GM updating a setting, I want the changes grouped by kind with counts, so that a thousand changes read as a handful of lines (C-I1).
2. As a GM, I want each kind's line folded until I open it, so that the preview stays calm.
3. As a GM, I want the characters an Update changes named before the counts, as today, so that what matters comes first (56-5).
4. As a GM, I want a kind with nothing changed left out, so that I read only what moved.
5. As a GM, I want 255 renames shown as one line per kind, so that a rename-heavy Update is still short.
6. As a GM, I want counts up to 9,999 to fit at 375 px, so that a large pack never breaks the line.
7. As a GM, I want the same grouping in each pack's preview during Update all, so that a folder update reads the same way.
8. As a GM, I want the places my campaign made from the pack to take the book's new words when I have not edited them, so that a fixed description reaches my table (A-I2).
9. As a GM, I want a place I have edited to keep my words, so that an Update never undoes my work.
10. As a GM, I want an edited place whose book words changed to say "Book's words changed", so that I know the book moved on.
11. As a GM, I want Compare › to show my words beside the book's new words, so that I decide whether to take any of them.
12. As a GM, I want the preview to say how many places will be refreshed and to name each edited place, so that I know what the Update does to my campaigns before I press it.
13. As a GM, I want a place whose book words did not change left alone and unmentioned, so that the preview lists only real changes.
14. As a GM, I want the Update's Undo to put back the refreshed places' words, so that one tap reverses the whole Update.
15. As a player, I want nothing I have already been shown to change under me without the GM knowing, so that the table's record holds (D-1 B: a piece already shown is refreshed, and the preview says so).
16. As a player, I want a refreshed place to keep its pieces hidden until the GM shows them, so that an Update never reveals anything.
17. As a GM, I want a place made by hand never touched by an Update, so that only the pack's own places follow the pack.
18. As a GM, I want a place whose entry the new version removes left with its words, so that a removal never empties a place (loop 7 spec B's kept entry).
19. As a GM, I want a place whose entry was renamed through `replaces` refreshed like any other, so that a rename does not freeze its words.
20. As a GM, I want the pack's changelog lines between my version and the new one shown, newest first, so that I read why it changed in the Pack Creator's words (A-F7).
21. As a GM, I want no changelog section when the pack has none, so that nothing empty is drawn.
22. As a GM, I want a long changelog folded after its first lines, so that it does not push the button off the screen.
23. As a GM, I want an Update that fails to save nothing at all, places included, so that a half-refreshed campaign is impossible.
24. As a GM offline, I want Update unavailable with the offline line's reason, as today, so that I know why.
25. As the library owner, I want an Update to refresh places only in campaigns where I am the GM, and to name any it skips, so that an Update never writes into someone else's campaign.

## Implementation Decisions

**Grouped by kind (D1; logic first, the screen after the page).**
- **One shared rule, one function:** `changesByKind` takes loop 7 spec B's comparison (`comparePacks` with renamed) and gives, per kind in a fixed order, its counts (renamed, removed, new, reworded) and its lists, kinds with nothing left out. Its words come from `KIND_WORDS`. The single Update's preview and each pack of Update all use it.
- "Reworded" is the preview's word for loop 7 spec B's Changed: which it shows is the follow-up page's; the function names both.
- The characters' names (56-5) are untouched and stay first.

**Places refreshed (D2; logic and the database).**
- A place made from a pack (`place.fromPack`; linked by the pack and the entry's id) is **not edited** when its words still equal what the previous version's entry composes (`composePackPlace` of the entry the Update keeps, B-1 A): its name, its players' name, its notes and its pieces. A pure function, `placeRefresh`, takes the place as stored, the old entry and the new entry, and gives one of: unchanged (the book's words did not change), refresh (with the new words), or kept-edited (the GM's words differ from the old composition). Comparing to the old composition, not to a stored "edited" flag, means an edit undone counts as not edited and no migration marks places.
- A place whose entry the new version removes is left as it is; one renamed through `replaces` is matched through the old-id map, as loop 7 spec B resolves every id.
- The refresh writes in the same request as the Update, through the Update's database function, so a failed Update writes nothing (story 23); it is part of the Update's one logged change, and the Update's Undo puts the old words back. Nothing is erased: the old words are kept in the change's event (hard rule 4). One migration (the Update's function, and the place words it may write), on the TEST project first; it rewrites stored place words, so its push to the main project waits for Francis's explicit OK, with what it rewrites said in plain words (CLAUDE.md, Database changes).
- Hidden means hidden: a refreshed piece keeps its shown state; a piece not yet shown stays unshown; a GM-only fact goes to the piece's GM-only columns, as `composePackPlace` already splits them. A piece already shown to players is refreshed too when its book words change (D-1 B); its row in the Update preview says "Players have seen the old words".
- The database refreshes places only in campaigns whose GM is the one updating; any other campaign using the pack is named in the result and left as it is (story 25).
- Where "Book's words changed" is kept after the Update (only in the preview, or also on the place afterwards): ⚑ D-2. If on the place, it needs a stored mark (an additive column in the same migration).

**The changelog (D3; logic first).**
- A pure function, `changelogBetween`, takes the pack's `meta.changelog` (read by 7b-B) and the library's and the file's versions and gives the lines in between, newest first. **One shared rule, one function:** the version order it uses is the one `meta.requires`' `minVersion` is compared by; if none exists as a function, D3 adds it and the requires check reuses it.

**The screens (D4; after the follow-up page is approved).**
- Built in the existing preview (`PackPreview`, loop 7 spec B's update mode), from 06's inventory parts (the fold, the counts row with ›, the toast with Undo). The grouped lines, the places' section, the edited place's row with Compare ›, Compare's view, and the changelog are drawn on the follow-up page; their words are that page's.
- Until the page is approved, D1 to D3 ship their functions and tests and the preview keeps loop 7 spec B's lists.
- As ruled on page 58 (2026-12-01): "reworded" is the word; Places and Why it changed sit under heads of their own; a kind over 50 has a find field; a place players have seen part of is listed with the kept places, "Book's words changed. 2 parts players saw kept." (p58-10); Compare underlines the book's changed words with words for a screen reader; "Why it changed" by date, three shown and the rest folded (p58-12).

**Commands and permissions.** No new command: Update stays the library owner's, logged with its Undo (loop 7 spec B). One migration (D2), above.

**Docs, in the same pull requests.** 05: Update pack (the grouping, places refreshed, the changelog). 06: the Update preview's grouped lines, the places' section, Compare (once drawn), the Code column. 04: a place made from a pack follows its pack's words until the GM edits it (replacing "a pack update changes nothing the campaign already has"). 07: `meta.changelog`'s "What the app does with it" line, once shown.

**Scope checks for the builder** (stop and ask):
- Any screen before the follow-up page is approved.
- The words of the preview row "Players have seen the old words": they need a drawing (page 60, in progress) before a builder shows them.
- A refresh written outside the Update's request, or into a campaign whose GM is not the one updating.
- Pushing D2's migration to the main project.
- A stored "edited" flag on places (D2 compares instead).

## Testing Decisions

A good test checks what the GM would see and what the campaign holds after an Update: which kinds are listed with what counts, which places took the new words, which kept the GM's, what Undo restores. Each test's purpose is written first as a plain sentence. Every pack, place and character is invented ("The Sunken Mill", "Wren").

**Seam 1's pure tests** (prior art: `comparePacks`' tests, the hoard's tests).
- `changesByKind`: 812 reworded items and 3 renamed classes give two lines; a kind with nothing changed is absent; the order is fixed.
- `placeRefresh`: an untouched place refreshes; one with an edited note is kept-edited; one edited and then undone refreshes; one whose book words did not change is unchanged.
- `changelogBetween`: versions between are given newest first; none when the pack has none; a library version newer than the file's gives none.

**Loop 7 spec B's seam: the database tests on the TEST project** (prior art: spec B's Update and Undo tests, the place-from-pack tests).
- An Update with a reworded location: a campaign's untouched place takes the new words, an edited one keeps the GM's; Undo puts the old words back.
- A piece not yet shown stays unshown after the refresh; as a player, nothing new reaches `scene_pieces`.
- A failed Update leaves every place as it was.
- A campaign using the pack whose GM is someone else is left untouched and named.

**Unit tests beside the preview** (`PackPreview`'s own) and the layout checks at 1180 × 820 and 375 come with D4, once the page is approved; Playwright at most `--workers=2`.

## Out of Scope

- The preview's names of characters, the kept entries, Undo, Update all and the expected notes (loop 7 spec B, built there).
- The changelog's format and checks (7b-B).
- A per-place "Refresh from the book" button (lb-24's B, not ruled).
- Taking some of the book's words into an edited place from Compare (not ruled; Compare only shows).
- Places made by hand.

## Further Notes

**Tickets (a guess, 4):** D1 `changesByKind` (logic); D2 `placeRefresh` and the refresh in the Update's request, its migration (logic and the database; after ⚑ D-1); D3 `changelogBetween` (logic); D4 the screens, once the follow-up page is approved.

**For sitting B (⚑):**
- D-1 · **Ruled B (Francis, 2026-12-03; replaces the A of sitting B).** A piece already shown to players when its book words change. **A** keep its words (what players were shown stays the record); refresh only pieces not yet shown, the place counting as edited for the rest; **B** refresh it too, and the place's row in the preview says "Players have seen the old words"; **C** refresh it and say nothing. (No lean: A is safest for the table's record, B keeps the book whole.)
- ⚑ D-2 · Where "Book's words changed" lives after the Update. **A** in the preview only (the list of edited places, each with Compare ›); **B** also on the place's GM page until the GM opens Compare, which needs a stored mark (one additive column). The follow-up page draws whichever is ruled.

**Mockups first:** no ticket here draws a screen until the follow-up page "Adventure shapes and Update all" is approved; the designer draws it with loop 7's pieces (F5 to F8, Update all from a folder, the grouped import notes).

**The parts it relies on** (checked in the code, 1 Dec, main 14bd58fe):

| Part | Where it lives |
|---|---|
| What an Update changes (`comparePacks`), `KIND_WORDS` | the library module's pack file reader and kind words |
| The import and update preview (`PackPreview`) | the app's pack preview |
| The campaigns that use a pack (`loadPackUses`), Update (`library.update`, through `import_pack`) | the library module; the database's import function |
| A place made from a pack (`composePackPlace`, `makePlaceInRequest`, `place.fromPack`, `make_place_from_pack`) | the expedition module; the database |
| A piece edited in place (`place.editPiece`, versioned), the place's notes and their version | the expedition module; the database |
| The players' read of shown pieces (`scene_pieces`) | the database |
| The old-id map (`replacedBy`) | the library module's replaces |
| The preview's names, renamed in `comparePacks`, a removed entry kept, an Update's Undo, Update all | not found: loop 7 spec B builds them |
| `meta.changelog` | not found: 7b-B reads it |
| `changesByKind`, `placeRefresh`, `changelogBetween`, a version order | not found: new in this spec |

**Ruled at sitting B (Francis, 2026-12-01, "Go with your leans"):** D-1 A (a piece already shown to players keeps its words; only pieces not yet shown refresh; the place counts as edited for the rest). D-2 A ("Book's words changed" in the preview only, no new column). Tickets: the app decides which places refresh (T-4). Its refresh needs the previous version's entries, which loop 7 spec B (`supplement-import`, an Update keeps them) provides: this spec waits for it. The refresh's migration rewrites stored place words: Francis's explicit OK is asked at its ticket.
