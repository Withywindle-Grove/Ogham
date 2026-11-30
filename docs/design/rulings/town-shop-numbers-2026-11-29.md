---
status: absorbed
milestone: December first play (loop 5b: map numbers on the places in town, from loop 5a's sitting C, C9)
absorbed-into: docs/04-data-model.md (Place, Pack shop), docs/07-content-packs.md (`key`; §6 `shops`), docs/specs/town-ask-buy.md (the quoted words, tsn-2), docs/09-decisions-log.md (2026-11-29); docs/specs/town-rest.md (pieces A, C and D; the build is pending); built in PR #281 (town-rest, merged 49cecec, 2026-11-30), docs caught up in `docs-loop5b-catchup`
supersedes: the words "At 3 The Reed Market." in sb5-7 (`town-ask-buy-b-2026-11-28.md`) and in `docs/specs/town-ask-buy.md`, which read "At 3. The Reed Market." from tsn-2. Nothing else: p2p-3, pf-8, sh-1 and tn-3 stand
---

# Map numbers on the places in town (2026-11-29)

A short design sitting with Francis on 29 Nov 2026, one question at a time. The question came from loop 5a's sitting C (C9, Francis: "B"): the ask card and the answer card should name a shop by its map number, as frames TW8g and TW4a draw (`docs/design/mockups/december/19-the-town-whole.html`). The app shows "At The Reed Market." today (PR #226's fix round, its ⚑ 1). The ids are `tsn-1` to `tsn-6`. The examples are invented.

## What was found first

| Fact | Where |
|---|---|
| A town has two sorts of shop. A setting's shop is a service of the rules set, keyed `service:<id>`; it is on no map. A pack's shop is a pack location one level under the town, keyed `place:<entry id>` (sh-1, tn-3) | `src/modules/expedition/town.ts`; `supabase/migrations/20261115130000_dec_3_w4b_w4c_place_in_town.sql` |
| A pack location already carries its map number, `key` (07, "the map label"). The map's pins match locations by the same `key` (pf-8). The app already copies it to the place (`packKey`, 04 Place) | 07 §2; `dec-pack-formats-2026-11-11.md`; `places.pack_key` |
| The players' town list (`scene_town`) sends a shown place's key in the list, its name, its kind and open or closed. It sends no map number | `supabase/migrations/20261122150000_c15f_reads_as_player.sql` |
| The players' place card already sends a place's map number to players | `supabase/migrations/20261121230000_p4_players_place_card.sql` |
| The player's Ask for… lists only the setting's shops (`service:` keys). A pack's shop, the only sort with a number, is not offered there. TW4c draws numbered shops in that list | `src/app/TownActions.tsx` (`shownServices`), on `town-ask-buy` |
| The one helper for a numbered name writes the number, a full stop, then the name (p2p-3, Francis on 18 Nov: "'1. …' not '1 …'"). Page 19's cards draw "At 3 The Reed Market." with no stop; its GM title draws "3. The Reed Market" | `keyedName`, `src/modules/expedition/placeTree.ts` |
| `pack:check` reads nothing about a location's `key` or a shop's `locationId` today | `scripts/check-pack.mjs`, `scripts/pack-town.mjs` |

## Rulings

| ID | Question | Ruling | Francis said |
|---|---|---|---|
| tsn-1 | Where the number lives | One home: the map number of the pack's place (the location's `key`, the one the map's pin uses), kept on the place as `packKey`. No new pack field and no number on a shop entry or in the town's list as stored. A setting's shop has no number | "1" (read as the first choice, A; told to him, not corrected) |
| tsn-2 | The full stop | p2p-3 holds everywhere: "At 3. The Reed Market." One rule and one helper (`keyedName`). The missing stop on page 19's cards is a slip in the drawing | "A" |
| tsn-3 | A place with no number | The plain name, as built: "At The Reed Market." No placeholder and no gap. A missing number is not an error. This covers a setting's shop, a pack's place with no `key`, and a place the GM made by hand | "A" |
| tsn-4 | The GM sets or changes it in the app | No. The number comes from the pack only. A place made by hand keeps no number: a known gap, with no ⚑ raised | "A" |
| tsn-5 | The pack checker | Three checks. An error: a shop's `locationId` names no location of the pack. A note: a shop's place has no `key` while another place under the same town has one. A note: two places under the same town share one `key`. A note never fails a pack | "A" |
| tsn-6 | Who reads the number | A player reads the map number of a place in town shown to their group, with its name. A hidden place sends nothing, as today (hard rule 5). The same as the players' place card already does | "A" |

## Recorded as built, no question

- An ask keeps the words it had when it was sent (`prompt.shop` is stored as words). An ask sent before the number reaches the card keeps the plain name.
- The player's Ask for… must offer a pack's shops, as TW4c draws them. It is a build gap, not a pack-format gap. It goes to loop 5b in the intent.

## Not checked

- No private pack was read. How many of a pack's shops sit at a place with a `key` is not known; the checker's notes (tsn-5) will say.
- Whether a pack's shop can be asked at through any route other than Ask for… was checked by search only, on `town-ask-buy` at 99f5892.
- PR #226 also adds a line at the end of `docs/09-decisions-log.md`. Whichever pull request merges second keeps both sides' lines.

Docs to update: 04 (Place: the town's list and the number; Pack shop), 07 (§2 `key`; §6 `shops`: the shop's place, the number, `pack:check`), `docs/specs/town-ask-buy.md` (the quoted words, tsn-2), 09. 05 and 06 are left to the build: PR #226 changes them.

09 lines (2026-11-29):

- [data] A place in town's map number has one home, the map number of its pack place (the location's `key`, on the place as `packKey`); no new field; a setting's shop has none; the GM does not set it in the app (tsn-1, tsn-4) — one number for the map's pin and the card; an editor has no drawing.
- [words] A shop in a sentence keeps p2p-3's stop: "At 3. The Reed Market."; with no number, the plain name (tsn-2, tsn-3) — one rule, one helper; page 19's missing stop was a slip.
- [packs] `pack:check`: a shop naming no location of its pack is an error; a shop's place with no `key` beside numbered places, and two places under one town with one `key`, are notes (tsn-5) — the app cannot place a shop it cannot find; a number is optional.
- [perm] A player reads the map number of a place in town shown to their group, with its name; a hidden place sends nothing (tsn-6) — the card's words are made on the player's device; the players' place card already sends numbers.
