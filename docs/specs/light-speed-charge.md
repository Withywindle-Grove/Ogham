---
status: built, merged 2026-12-18 (PR #1349). Written 2026-12-17 from the `/to-spec` step (Francis typed it in the sitting's thread, after page 91's approval at 15:00 UTC and its merge to `main`, 1354537). No interview: everything below was ruled at the sitting. Test seams agreed by Francis on 2026-12-17 (Further Notes, "Seams").
loop: the light, speed and charge tiles (from Francis's #1133 B picks P3, P4, P5, P7; one spec)
parent: #1318
rulings: docs/design/rulings/light-speed-charge-a-2026-12-17.md (lsc-1 to lsc-8); 09 lines in docs/09-new/project-thread-sidnkd.md. Earlier rulings read with them: #1132's Keep lit goes (kl lines in docs/09-new/keep-lit-goes-1132.md), #1303 (two lines, buttons behind a tap: its tile part is superseded here, its pop-up part is lsc-3's R5), la-4 (a button group), mt-23 and mt-25 (embers), st-10 (the lit-light glow colour), MG6 (a cast lights a light, page 68)
mockups: december/91-light-speed-charge-sitting-a.html, approved 2026-12-17 (Francis the tablet and PC; Claude the phone, after the check at 375). Round 2's frames are the approved ones (91-P, 91-L2b, 91-R1 to 91-R6, 91-E1, 91-E2 colour A); round 1's other options are history
order: builds start after #1297 (Waiting for you moves to Notices) is on `main` if it touches the Player tab's tiles; otherwise at once. #1303 is replaced by this spec's light rows and closes with it
migrations: none
tickets: (from /to-tickets)
---

# Spec: the light, speed and charge tiles

The Player tab's light tile becomes one glowing ring with the turns left inside it and the light's name beside it; a tap on the ring puts the light out or lights it, naming a refill or a spell, so Refill and Light another leave the tile. The speed tile shows the speed in a fight and out of one as two figures of the same size. Every count of uses (an ability, a trait, an item's charges, a light's charges) shows as the Magic tab's embers, in a new verdigris green unless the magic is arcane (blue) or divine (gold). The status rings line up at the top. Every example is invented ("Storm lantern", "Rushlight", "Glimmer", "Steady flame").

## Problem Statement

Players forget their light runs out, and the tile that tells them is crowded: a small ring with "Put out" under it, the name, "Lit, 4 turns left. 3 refills left", and a Refill button, or a pair of buttons once it burns out. The turns left, the one fact that matters at the table, is the third line. The speed tile puts the walking speed first and the fight speed in a small line, though the fight speed is the one asked for in an encounter. Uses left show as small dots with words ("1 of 1 left, back each day"), different from the glowing embers the Magic tab already uses for castings. The status rings at the top of the Player tab stagger: rings with a two-line name sit higher than rings with a one-line name.

## Solution

**The light tile** (lsc-1, lsc-2, lsc-4, lsc-8; 91-P, 91-L2b). The tile holds a 96 px ring with the turns left inside it ("4", "turns" under it) and the light's name beside it, both centred in the tile's height. No "Lit", "Out" or refills line. A warning line shows only for the last turn ("▲ Last turn") and a burnt-out light ("▲ Burnt out"). A lit ring glows: a soft halo in the lit-light glow colour round the ring and a faint wash inside it. An unlit ring has no arc and no glow. A burnt-out light's tile has no buttons. No verb shows under the ring.

**The ring's pop-up** (lsc-3; 91-R1 to 91-R4, 91-R6). A tap on the ring opens a pop-up (the app's centred pop-up; on a phone its bottom sheet):
- lit: "Put out ‹light›?" with one row, Put out;
- out, with one way to light it: "Light ‹light›?" with one row, Light;
- out, with one way that takes a refill: "Light ‹light›?", the line "It uses one refill (3 left).", one row "Light (uses one refill)";
- several ways (another light carried, a refill of this one, a spell that makes light): "Light which?" with a row each: "Light Storm lantern (uses one refill)", "Light Rushlight", "Cast Glimmer";
- no way at all: "‹light› is burnt out", the line "No refills, and nothing else to light.", and no row.
A row acts at once and closes the pop-up; its toast keeps its Undo.

**The light's own pop-up** (lsc-3, answered as drawn; 91-R5). A tap on the light's name opens its pop-up as built (`AtHandSheets`), with two rows added first, above Give to and Drop, where the holder has them: Refill (with how many are left) and Use a charge (with how many are left).

**The speed tile** (lsc-5; 91-P). Movement holds two white boxes, side by side: "In a fight" over its figure over "paces", and "Out of a fight" over its figure over "paces", the figures the same size. A tap keeps opening how the speed is worked out. On a phone, Movement takes the whole row and Encumbrance goes under it.

**The embers as the uses mark** (lsc-6; 91-E1, 91-E2 colour A). Wherever a count of uses shows, it shows as embers (`src/ui/Embers.tsx`): a glowing ember a use left, a cold dashed ring a use spent, past five one of each with "×N". Arcane stays blue and divine stays gold; everything else takes a new plain colour, verdigris green, with its own heart and glow tokens. The words "N of M left, back each ‹refill›" go from the rows; each row's screen-reader label keeps them.

**The status rings** (lsc-7; 91-P). In the status row the rings' tops line up; the names hang under them.

## User Stories

**The light at a glance**
1. As a player, I want the turns my light has left as the biggest thing on the tile, so that I see at a glance how long we have.
2. As a player, I want the ring to glow while my light burns, so that lit and out differ without reading.
3. As a player, I want an unlit ring to have no arc and no glow, so that an out light never looks lit.
4. As a player, I want "▲ Last turn" when one turn is left, so that I am warned before the dark.
5. As a player, I want "▲ Burnt out" when the light has gone out by itself, so that I know why it is out.
6. As a player, I want no other lines on the tile, so that the tile stays calm.
7. As a player, I want the ring and the name centred in the tile, so that the tile looks settled beside the level tile.
8. As a player with a long light name, I want the name to wrap beside the ring, so that nothing is cut.
9. As a player with 999 turns, I want the figure to fit inside the ring, so that big numbers stay readable.

**Lighting and putting out**
10. As a player, I want one tap on the ring to ask "Put out Storm lantern?", so that a stray tap never puts my light out.
11. As a player, I want Put out to act at once from the pop-up, with Undo on its toast, so that a mistake costs one tap.
12. As a player with one way to light, I want the pop-up to name it ("Light Storm lantern?"), so that I know what I light.
13. As a player whose light needs a refill, I want the pop-up to say it uses one refill and how many are left, so that I know the cost.
14. As a player with several ways to light, I want "Light which?" with a row each, so that I choose in one tap.
15. As a player with a light spell ready, I want "Cast Glimmer" among the ways, so that I light with magic from the same place.
16. As a player with nothing left to light, I want the pop-up to say so, so that I know to ask the party.
17. As a player, I want no Refill or Light another buttons on a burnt-out tile, so that the tile stays the same shape in every state.
18. As a player, I want Refill and Use a charge in the light's own pop-up, so that I can top up or use a charge before it burns out.
19. As a player on a phone, I want the pop-ups as the bottom sheet, so that they sit under my thumb.
20. As a player using a screen reader, I want the ring named "Put out ‹light›" or "Light ‹light›", so that I know what a tap does.

**Speed**
21. As a player in a fight, I want the fight speed as big as the walking speed, so that I answer "how far can I move?" at once.
22. As a player out of a fight, I want the walking speed beside it, the same size, so that both are always there.
23. As a player on a phone, I want Movement on its own row, so that the two boxes keep their words on one line.
24. As a player, I want a tap on Movement to still explain the speeds, so that nothing is lost.
25. As a player with messy figures (999 and 9,999), I want both figures to fit their boxes, so that nothing overflows.

**Uses as embers**
26. As a player, I want my ability's uses as glowing embers beside its name, so that I read them as I read my spells.
27. As a player, I want a used charge as a cold dashed ring, so that spent and left differ at a glance.
28. As a player, I want plain abilities and items in green, so that they never look like arcane or divine magic.
29. As a player with an arcane wand, I want its charges blue, so that the colour matches arcane spells.
30. As a player with a divine relic, I want its charges gold, so that the colour matches divine spells.
31. As a player with many charges, I want one ember with "×98", so that the row stays one line.
32. As a player using a screen reader, I want the row to still say "1 of 1 left, back each day", so that the words are not lost.
33. As a player, I want the words gone from the row, so that the row is short and calm.

**Status rings**
34. As a player, I want the status rings' tops in one line, so that the row does not look staggered.
35. As a GM, I want the same alignment wherever status rings show, so that the screens match.

## Implementation Decisions

**The light tile and its pop-ups (lsc-1 to lsc-4, lsc-8)**
- `LightInAtHand` (`src/app/LightSection.tsx`) is the one place the Player tab's light tile is drawn (via `PlayerAtHand`), on every width; the ring, the name and the warning line replace its row, its "Lit, N turns left. N refills left" words, its verb under the ring, its Refill and Use buttons on a lit light, and the burnt-out Refill and Light another button group.
- The ring is a new 96 px size of the Status ring (or a new variant of it named in `docs/06`'s components inventory), with the turns left inside: the figure in the heading face, "turn" or "turns" under it in the muted colour. Its arc is the fraction of burn time left, as today. Lit: the arc in `--light-glow`, a halo and an inner wash from `--light-glow` (tokens only; any new glow token is named in `docs/06`'s Design tokens). Out or burnt out: the track alone.
- The ring is one button with the accessible name "Put out ‹light›" (lit) or "Light ‹light›" (out, burnt out). Its target is at least the ring's 96 px.
- The pop-up's rows come from the light's options as built: `CharacterLightView.options` (lights carried), `refillAndLight` (a holder with refills), `douse` (Put out), and the pick (`LightChoices`, `LightPick`), which is reused for "Light which?". New: a spell the character can cast now that makes light (MG6's cast light, `isCastLight`) is one more option, "Cast ‹spell›"; its row runs the cast as the Magic tab does.
- The pop-up's words, exactly: "Put out ‹light›?" / Put out; "Light ‹light›?" / Light; "Light ‹light›?" / "It uses one refill (N left)." / "Light (uses one refill)"; "Light which?" / "Light ‹light› (uses one refill)", "Light ‹light›", "Cast ‹spell›"; "‹light› is burnt out" / "No refills, and nothing else to light.".
- The light's own pop-up (the item's sheet from the name, in `AtHandSheets`) gains Refill (with "N left") and Use a charge (with "N left", from `LitLightUse`'s charges) as its first rows, where the holder has them.
- **Readers of the light's words**, which this spec changes or keeps: `LightInAtHand` (the tile: changes); `PlayersStandardSpecimens` (the gallery: changes with it); the burnout toast in `useCharacterLight` ("‹light› burnt out · Light another": kept as built, its action opens the same pop-up as the ring: ⚑ 1); `LightFactSheet` (`SceneTime`), `Darkness`, `PackScreen`'s light rows, `CarrierItems`, `MagicTab` and the GM's `CharacterOverview` (kept as built: not drawn on page 91).

**The speed tile (lsc-5)**
- The Movement section of `CharacterSheet` (`src/app/CharacterSheet.tsx`, the speeds card) draws two boxes in the scores' white-box look: "In a fight" and "Out of a fight", each with its figure and "paces" (the pack's unit word). The figures come from the same speeds as built (the round speed and the base speed). The card's tap and its accessible name stay as built.
- At a phone's width the Movement and Encumbrance pair stacks: Movement the whole row, Encumbrance under it.
- **Readers of the speeds:** `CharacterSheet`'s Movement card (changes); `PackTabTiles`' load line ("40 ft a round in a fight": kept as built); the gallery's Tile grid specimen (`TileGridSpecimens`: changes with it). The same Movement card shows wherever `CharacterSheet` draws it, so the GM's view of a character changes too (lsc-b2).

**The embers as the uses mark (lsc-6)**
- `Embers` (`src/ui/Embers.tsx`) gains a plain kind, drawn in new tokens `--ember-plain`, `--ember-plain-heart`, `--ember-plain-glow` (light: core #2f7a5a, heart #e2f4ea, glow #8fcfae; dark: core #62c296, the same heart and glow), named in `docs/06`'s Design tokens. Its "none" kind for uses becomes plain.
- Readers that move from `UsePips` or words to `Embers`: the trait chips (`parts.tsx`), `PlayerTraits`' rows (abilities and traits), `MagicBlock`'s powers, the pinned item powers and `AbilityRoll`'s line (their "N of M left, back each …" words from `itemPowers.ts`), and the light's charges (`LitLightUse`). `UseDots`, the trait sheet's tap-to-mark dots, draws embers and keeps its taps (lsc-b3). The builder searches for every other printer of a uses count and lists it in `pr-text.md`.
- The kind: arcane or divine where the thing's magic is one of those (a caster's spells as built; an item only where the pack names its kind); plain otherwise. No item stores a kind today, so every item is plain until a pack names one (lsc-6, answered as drawn).
- Each row's accessible name keeps the words ("Steady flame, 1 of 1 left, back each day").

**The status rings (lsc-7)**
- The Status ring row (`src/ui/StatusRing.tsx`, `StatusRing.css`) aligns its rings at the top: each ring's mark starts at the row's top, the name under it. Every reader of the row takes it (the Player tab's head, and each other screen that draws the row).

**Docs**
- `docs/06`: the Light section row, the Status ring (the 96 px size, the glow), the Tile grid's Movement, Embers (the plain kind), the Status ring row, the Design tokens (ember-plain), and each touched component's Code column. `docs/05`: the light's actions (the ring's pop-up replaces Refill and Light another on the tile). `docs/09-new/<branch>.md`: a line per departure.

## Testing Decisions

- A good test checks what a player sees and taps (words, roles, accessible names, what a tap does), never class names or the order of calls.
- **Seam 1, component tests** (Vitest and Testing Library), prior art `src/app/lightSection.test.tsx`, `src/app/player/PlayerAtHand.test.tsx`, `src/app/player/PlayerAtHandPopup.test.tsx`: the tile's ring, name and warning lines per state (lit, last turn, out, burnt out, messy); no Refill, Use or Light another on the tile; each pop-up's title, line and rows, exactly; a row's action and its toast with Undo; the "Cast ‹spell›" row; the name's pop-up with Refill and Use a charge first.
- **Seam 2, unit tests** on `Embers` and its readers, prior art `src/ui/Embers.test.tsx`, `src/app/magicTabEmbers.test.tsx`: the plain kind's class; arcane and divine unchanged; past five; the rows lose their words and keep their accessible names; `UseDots` keeps its taps.
- **Seam 3, layout checks** (Playwright, real browser), prior art `tests/layout/light-tap.spec.ts`, `tests/layout/player-light-use.spec.ts`, `tests/layout/cast-light.spec.ts`: the Player tab at 1180, 1024 and 375, light and dark: the ring's 96 px target, the ring and name centred, the glow present only when lit, no sideways scroll, each pop-up and the phone's bottom sheet, S2's boxes (and the stack at 375), the status rings' tops on one line; pictures saved beside 91-P, 91-L2b, 91-R1 to 91-R6 and 91-E1 for sitting C. `light-tap` and `player-light-use` pin today's Refill and Use places; their purposes are rewritten for the new tile in the same edit as their assertions.
- Rules tried in order (which pop-up a tap opens) get a test where two rules give different answers: one way with a refill against one way without; one way against several; several with a spell against several without.

## Out of Scope

- The GM's light drawings (`CharacterOverview`), the Pack tab's light rows, the Scene's light fact sheet and the darkness notes: as built.
- The Pack tab's load line words ("40 ft a round in a fight").
- Storing an item's kind of magic (a pack field): a later pack-format question.
- Larger text frames: checked by the builder's layout checks, not drawn.
- Keep lit (gone, #1132) and any change to how a light burns, refills or relights.

## Further Notes

- **Seams** agreed by Francis on a card, 2026-12-17 15:13 UTC ("Yes, the three seams").
- **Sitting B, answered by Francis 2026-12-17 15:14 UTC ("1. yes 2. yes 3. yes"):**
  - lsc-b1: the burnout toast's "Light another" opens the ring's pop-up ("Light which?" or the one way), so the toast and the ring act alike.
  - lsc-b2: the Movement card is shared, so the GM's view of a character shows S2 too.
  - lsc-b3: `UseDots` (tap a dot to mark a use spent, in a trait's sheet) draws embers and keeps its taps.
- Hard rule 10: Put out now asks first (Francis ruled it, lsc-3); its toast keeps Undo.
- #1303 closes with this spec: its tile part is superseded (lsc-1), its pop-up part is lsc-3's R5.
