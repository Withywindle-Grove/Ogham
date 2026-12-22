---
status: built, merged 2026-12-02 (PR #387). Written by the designer from Francis's `/to-spec` of 2026-12-01 ("write all five 7b specs now"). The migration as Francis OK'd it, 2026-12-01 ("Yes"; CLAUDE.md, Database changes): E-D6 below, word for word. The test seams as Francis gave them, 2026-12-01: seam 1 (the pack reader), seam 2 (`pack:check`), seam 3 (the database tests on the TEST project)
loop: 7b, spec E of five (lb-9's split): A the setting's format and checker (`docs/specs/setting-format.md`); B the adventure's format; C the setting's switches; D Update at scale; E the place words (this file)
rulings: docs/design/rulings/loop7b-setting-and-adventure-packs-2026-11-30.md (lb-18; "The split into specs", row 7b-E). p2p-1 and p2p-3 (`design/rulings/scene-point-to-point-2026-11-18.md`: on screen a pack's `site` is an Area, its `area` a Location) stand for the screen; lb-18 brings the pack's words to them
intents: docs/intents/2026-11-30-setting-and-adventure-packs.md (accepted 2026-11-30)
mockups: none: data and logic only. The screen words do not change (Region, Area, Location, as p2p-1 put them on screen)
order: loop 7 spec A is on `main` (merged #330; this spec shares its reader). Before 7b-B, whose Areas are written in the new words. Side by side with 7b-A (they share only 07)
estimate: 6 / 8 / 12 builder turns, low / likely / high, before review rounds (sitting A's "4 to 5"; 5 expected; the tests' edits are many but mechanical)
---

# Spec: the place words

Loop 7b, spec E. Francis typed `/to-spec` for loop 7b on 1 December. Sitting A ruled (lb-18) that the words a pack uses for places match the words on screen: a full rename, against the lean of translating at import. This spec renames a place's `type` values in a new pack format version, keeps every older pack reading as it did, rewrites the place types already stored in campaigns (Francis's explicit OK, 1 December), and brings the database's one comparing function, the app's code, the checker and the tests to the new words. Nothing on screen changes. Every example is invented.

## Problem Statement

**One place has two names.** Since p2p-1 (18 Nov) the screen says Region, Area, Location; the pack still says `region`, `site`, `area`. The pack's `area` is the screen's Location, and the screen's Area is the pack's `site`. Every person who writes a pack, every builder who reads the code and every ruling that names a place must translate, and lb-19's Area for an adventure (a place with a mode, an arrival, its knowledge) cannot be written as `type: "area"` while `area` means a Location.

**The old word is stored.** Campaigns hold places made from packs, each with the type it was made with, so a rename in the format alone would leave old words in every campaign's places, read by the new code as the new words: every Location would become an Area.

## Solution

**A new format version, 4, renames the types.** In version 4 a place's `type` is `region`, `area`, `location`, `floor`, `room` or `building`. Versions 1, 2 and 3 keep today's words. The reader takes both, and **the pack's format version decides how `area` is read**: in an older pack, a Location; in version 4, an Area. Version 4 keeps everything in version 3.

**One function translates.** Every place the app reads, from a pack in the library, the device's cache or a campaign, passes its type through one function with its pack's version, so the rest of the app sees only the new words.

**The stored types are rewritten once.** A migration rewrites the type of every place already made in a campaign: first `area` to `location`, then `site` to `area`, so no place is renamed twice. It deletes no place, no name and no text.

**Everything that compares a type follows.** The database's players' ways-on read, six app files, the checker and 67 test files move to the new words. 07, 04 and 06 say them. After the merge, the Pack Creator rebuilds every pack holding places in version 4.

## User Stories

1. As the Pack Creator, I want to write `type: "area"` for the place the screen calls an Area, so that I never translate between the pack and the screen.
2. As the Pack Creator, I want `type: "location"` for the place the screen calls a Location, so that the word I write is the word the GM reads.
3. As the Pack Creator, I want the new words in a new format version, so that a pack says which words it uses.
4. As a GM, I want every pack I imported before the change to read exactly as before, so that no Location turns into an Area.
5. As a GM, I want the places already made in my campaign to keep what they are, so that my expedition carries on.
6. As a GM, I want nothing on my screen to change, so that the rename costs the table nothing.
7. As a player, I want the ways on and the place card to show me what they did before, so that I notice no change.
8. As a player, I want no place I was not shown to reach my device because of the rename, so that hidden stays hidden (hard rule 5).
9. As Francis, I want the migration to delete no place, name or text, so that nothing is lost (hard rule 4).
10. As Francis, I want the migration to rename each place at most once, so that no Location becomes an Area by passing through both steps.
11. As Francis, I want the migration tried on the test project before the main one, so that a mistake costs nothing.
12. As the Pack Creator, I want `pack:check` to know which words a pack's version uses, so that `site` in a version 4 pack and `location` in a version 3 pack are each noted.
13. As the Pack Creator, I want the checker's place notes (a way out, no camping, a holder of Locations) to read the type by version, so that they are right for old and new packs alike.
14. As a GM, I want a place made after the change from a pack imported before it to be stored in the new words, so that a campaign never holds both.
15. As a GM using an app that has not yet refreshed, I want a place I make still to be stored right, so that an old copy of the app cannot store a Location as an Area.
16. As a GM, I want exporting a pack, copying it to the library or making a homebrew version of one of its places to keep each place what it is, so that the copy reads the same as the original.
17. As a GM offline, I want the places on my device read by the same rule, so that the device and the server never disagree.
18. As a builder, I want one function that gives a place's type, so that no file compares the raw word.
19. As the Pack Creator, I want the converter skill's schema and the place skills to use the new words, so that a new pack is written in version 4 from the start.
20. As the Pack Creator in loops 8 to 10, I want to rebuild every pack with places in version 4 once, so that the old words leave the library.
21. As Francis, I want every example in the repository invented, so that no game's words enter it (hard rule 2).

## Implementation Decisions

Each decision has an id a ticket can name.

**The counts on today's `main` (14bd58fe, by grep, 1 December).**

| What compares a place's type | Count | Which |
|---|---|---|
| Database functions in force | 1 | `public.campaign_ways_on` (the players' ways-on read: an Area's name counts as shown on a visit alone), defined with the comparison in 3 migrations (sf-9's two, #311's); the players' place card reads the parent, not the type |
| Database constraints | 1 | the check on `places.pack_type` (the six words) |
| App files comparing the type | 6 | the pack place composer (its list of six words), place knowledge, the dungeon's way out, the place tree (`typeWord`, `isLocation`, the holders of Locations), the scene's top line, the GM's place page (`opensPanel`) |
| Other code holding the words | 4 | the checker's additions helper (its list of six words and two comparisons), the fake database's ways-on twin, the layout harness's sample places, the gallery's place specimens |
| Test files naming a place type | 67 | 24 database tests, 24 app tests, 10 expedition, 4 library, 4 checker, 1 fake-database test |
| Skills and schema | 4 | the converter's version 3 schema and playbook, the pack-places and pack-reader skills |

The ruling's estimate was about 5 migrations' functions, 13 files and 60 tests; the grep finds fewer functions (one in force), fewer app files (6, plus 4 holders of the words) and more tests (67).

**The reader and the one function.**
- **E-D1 · format version 4.** The pack file reader's known versions widen to 1, 2, 3 and 4; version 4 keeps everything in 3. A version 4 file is stored as 4, which needs `packs.format_version`'s check widened to 1 to 4 (in E-D6's migration; widening drops no data). An entry edit (`library.editEntry`) keeps a stored version 1 to 4 as it is (it saved a version 4 back as 2, which would read its Locations as no type).
- **E-D2 · `placeTypeOf(type, formatVersion)`.** One function in the expedition module gives a place's type in the new words: in versions 1 to 3, `site` → `area` and `area` → `location`; in version 4 as written; `region`, `floor`, `room` and `building` alike in both; anything else, empty, as the composer does today. One list of the six new words sits beside it. The place loaders call it with the pack's stored version (`loadFormatVersions`): the library's places, one place's entry (the composer, the read-ahead and every pick go through it, so the composer checks the type against the list and does not call `placeTypeOf` itself) and a place's chain (`loadPlaceChain`: place knowledge, the dungeon's way out, the scene's top line, the place rules). A word is trimmed before it is read, as the database does (`btrim`); an inherited name such as `constructor` is no type. No other file reads a place entry's raw `type` (One shared rule, one function). The place composer's and the checker's two lists of six words become this one.
- **E-D3 · the callers move to the new words.** The six app files compare the new words only: an Area is `area`, a Location `location`. `typeWord` maps `area` → Area and `location` → Location (the screen's words unchanged); `isLocation` reads `location`. Each file reads the type the loaders already passed through E-D2. Where a file asks "is this a Location" or "does this hold Locations" by hand, it calls the place tree's `isLocation`, or a new `isArea` beside it, instead (A shared helper for moved callers: the first ticket adds `isArea`).
- **E-D4 · copies keep the place.** An export, a Copy to library and a homebrew version of a place write a place's type in the words of the version they write (an export writes version 2 today: a pack holding places is written as version 4, with every type in the new words). One helper, `placesInNewWords` (`src/modules/library/placeWords.ts`), does the export and Copy to library. The one case that writes an old version is a homebrew version of a place: it goes through `placeTypeIn`, the inverse of E-D2, beside `placeTypeOf`.
- **E-D5 · the device's cache.** A cached pack carries its format version (`CampaignPack.formatVersion`); copies stored without it are cleared once (cache format 3; the cache refills on the next load). No place reader takes the version from the cache yet: the loaders ask the database (E-D2). Technical, the builder's choice.

**The migration (Francis's explicit OK, 2026-12-01: "Yes").**
- **E-D6 · what it rewrites, in plain words, as OK'd.** It rewrites the stored type of every place already saved in campaigns, first `area` to `location`, then `site` to `area`, so no place is renamed twice. It deletes no place, name or text. Screen words do not change. Every pack holding places is rebuilt by the Pack Creator after it.
- **E-D7 · how.** One migration, in one transaction: the check on `places.pack_type` is replaced by one allowing the old and new words; `area` → `location`; `site` → `area`; the check is replaced by one allowing only `region`, `area`, `location`, `floor`, `room`, `building`; `packs.format_version`'s check widens to 1 to 4 (E-D1); `public.campaign_ways_on` and `public.make_place_from_pack` are replaced (E-D8, E-D9). Four triggers are paused while it rewrites, so undone places and retired campaigns change without writing events or moving copy numbers. It changes nothing else: library entries (the packs' own words, read by version through E-D2), events (history, hard rule 4; nothing reads a type back from an event) and the GM-only tables keep what they hold. Applied to the TEST project first (`npm run db:push:test`, then `npm run test:db`); the push to the main project is Francis's, after a backup (`npm run db:backup`).
- **E-D8 · the database's twin of E-D2.** One private function, `private.place_type(type, format_version)`, the same rule as E-D2; `campaign_ways_on` compares through it with the entry's pack's version, so an Area is named on a visit alone in an old pack and a new one alike. The fake database's ways-on twin follows (its test, the fake-database ways-on test, beside it).
- **E-D9 · the type is the database's to write.** `make_place_from_pack` stores the type it reads from the library entry through `private.place_type`, not the `pack_type` the app sends, so a device running the app from before the change (sending `area` for a Location) cannot store a Location as an Area. The app's details keep sending it, and the function ignores it. Technical (no player or GM sees it, and it guards E-D6's data).

**The checker.**
- **E-D10.** The checker reads a place's type through E-D2 with the file's version (1 to 4 as named; any other version is read as 1): `noCamp` and `wayOut` notes on a holder, and the unknown-type note. A word of the other version is named: a version 4 pack writing `site`: "site is a version 3 word; in version 4 it is area"; a version 3 pack writing `location`: "location is a version 4 word; set formatVersion to 4, or write area". A word of neither: in version 4 the note names the six words; in versions 1 to 3 it names version 4's six words and suggests setting formatVersion to 4 (version 3's list is not exported beside `placeTypeOf`; ruled 2026-12-02).

**Docs and skills, in the same pull request.**
- **E-D11.** 07: Adventure packs' place shape in the new words, a "Version 4" line under Versions (what it changes, that the version decides how `area` is read), the nesting line (region → area → location, floor → room or building); every 07 example with a type moved to version 4 words. 04: the place nesting line. 06: rule 14's last clause ("the pack format's `type` values do not change") replaced by lb-18's (the pack's words are the screen's from version 4). 09: the build line at merge. The converter skill's schema for version 4, its playbook, and the pack-places and pack-reader skills. The Pack Creator's rebuild is not this spec's.

**Scope checks for the builder** (stop and ask):
- Any word on a screen changing.
- A second migration, a change to one already applied, or the migration touching anything E-D7 does not list (library entries, events, any table other than `places` and `packs`' check).
- A player's read sending any place, name or id it did not send before.

**Order inside the spec.** E-D1, E-D2 and the database twin first; the migration (E-D6 to E-D9) with its database tests; the callers and the checker (E-D3, E-D4, E-D5, E-D10); the tests and fixtures; the docs and skills last.

## Testing Decisions

A good test checks what a pack says and what the app, the checker or the database then does: a place read as an Area or a Location, a way named or not to a player, a type stored. It never checks internal names. Each test's purpose is written first as a plain sentence. Every sample pack is invented.

**Seam 1: the pack reader** (prior art: the reader's tests, the place tree and place-from-pack tests).
- One invented pack written twice, in version 3 and in version 4, gives the same places, each the same Area or Location, the same `typeWord` and the same holders of Locations.
- `area` in a version 3 pack is a Location; in a version 4 pack, an Area. `site` in version 4 is not a type (empty, as an unknown word today).
- An export of a pack with places reads back the same.

**Seam 2: `pack:check`** (prior art: the checker's additions tests).
- A version 4 pack writing `site`, and a version 3 pack writing `location`, are each noted with the version's word; a `wayOut` on an Area is noted in both versions.

**Seam 3: the database tests on the TEST project** (prior art: the ways-on database tests and the place-from-pack tests).
- Before and after the migration on a campaign with a Region, an Area holding two Locations and a Room: each place keeps what it is (a Location stays a Location; none becomes an Area), names and pieces untouched, the count of places equal.
- As a player, the ways-on read names exactly what it named before, for an old-version pack and a version 4 pack.
- `make_place_from_pack` sent `area` for a version 3 entry that is a Location stores `location`.
- `places.pack_type` refuses `site` after the migration.
- The migration applies on the test project before any push to the main one.

Playwright is not needed (the screen words do not change); the layout harness's sample places move to the new words and the layout run stays green. `npm run check` before every commit.

## Out of Scope

- Any word on screen (p2p-1's words stay).
- An Area's new fields (`mode`, `arrivalId`, `knowledge`; lb-19): spec 7b-B, written in this spec's words.
- Rebuilding the packs (the Pack Creator, after the merge: loops 8 to 10, and every other pack holding places).
- Rewriting library entries or events (E-D7).
- Hexes (the wilderness sitting): a hex stays a Location with a `hex`, read as today.

## Further Notes

**Seams:** three, all existing, as Francis gave them on 1 December.

**Tickets (a guess, 5):** E1 version 4 in the reader, `placeTypeOf` and its list (E-D1, E-D2); E2 the migration, `private.place_type`, `campaign_ways_on`, `make_place_from_pack`, the fake database's twin, the database tests (E-D6 to E-D9); E3 the six app files, copies and the cache (E-D3 to E-D5); E4 the checker and the 67 test files, the harness and the gallery (E-D10); E5 the docs and skills (E-D11). E2 waits for E1; E3 and E4 wait for E1; E4's database tests wait for E2.

**For sitting B (⚑, collected, not decided):**
- **⚑ E-1 · Library entries of older packs.** The OK'd migration rewrites places in campaigns only. Packs already in the library keep their words and are read by version (E-D2, E-D8) until the Pack Creator's rebuild replaces them. A: as written (lean: no stored pack data rewritten; the version rule is the one lb-18 ruled). B: also rewrite the stored entries of packs in versions 1 to 3 and mark them version 4 (a second rewrite of stored data, needing its own OK).
- **⚑ E-2 · A version 4 pack holding no places.** Lean: a pack with no places may stay at its version; the Pack Creator moves to 4 at its next rebuild, and the checker says nothing.

**The parts it relies on** (checked in the code, 1 Dec, main 14bd58fe):

| Part | Where it lives |
|---|---|
| The pack file reader's versions 1 to 3 | the library module's pack file reader |
| The stored format version and its check | `packs.format_version` (widened to 3 by #311's migration) |
| The pack place composer, its six-word list, the type it sends | the expedition module's place from pack |
| `typeWord`, `isLocation`, the holders of Locations | the expedition module's place tree |
| `campaign_ways_on`, `make_place_from_pack`, `places.pack_type` | the database (#311's migration, dec-2c's, m8b-0's) |
| The fake database's ways-on twin | the testing fake database |
| The export (writes version 2), Copy to library | the library module's export and library |
| The device's pack cache | the app's pack cache and its Dexie store |
| The checker's six-word list, `noCamp` and `wayOut` notes | the checker's additions helper |
| `placeTypeOf`, `private.place_type`, version 4 | not found: new in this spec (expected) |

No part the spec relies on is missing.

**Ruled at sitting B (Francis, 2026-12-01, "Go with your leans"):** E-1 A (the migration rewrites the places saved in campaigns only; library entries of packs in versions 1 to 3 are read by their version until the Pack Creator's rebuild). E-2 a pack with no places may keep its version; the checker says nothing.
