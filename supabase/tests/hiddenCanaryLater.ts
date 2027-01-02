// The secrets that the last tickets of the new Scene added, for the hidden-values canary (the Scene's final review, N16):
// numbers 41 to 68 of SCENE_SECRETS (hiddenCanaryScene.ts, which says how a mark is written and found). A pack of their own,
// one Update of it that renames what it can, a town, a split of the party, a return, and a level with a labelled map. And
// 69 to 73, the Magic tab's (PR 2182): a cast and a copy by a player, whose answers could tell what a pack keeps closed,
// and a spell book's name and a failed spell, which another player never reads. And 74 to 78, the Pack tab's (PR 2193):
// what an unidentified thing has of its own, through a death and a tell taken back, and the GM's row of a thing's table.
// 79 to 82, what a level that the app draws hides (#1863), are in hiddenCanaryDeep.ts.
// And 87 and 88, the lines of a place read ahead (#2388).
// And 163 and 164, the town's (#2243): two places in the market, one hidden, with the key of its map open.
// And 165 and 166 (#2244): two paragraphs of the market's own text, one open.
// And 167 and 168, a town's shop (#2257): a merchant's closed make, and an item the GM added to it.
// And 176 (#2245): the place without a name that the GM moved a character to, after the expedition ended in the market.
// And 177 to 179 and 89 to 91 (#2247): of that place, an open paragraph and an open rule, which its character's player alone reads, a
// shut paragraph, group and rule beside them, and an open special line.
// And 92 (#2251): the GM's name of the place where End expedition put the party.
// And 95 (#2259): an unidentified thing that Wren buys at that merchant's.
// And 97 and 98 (#2266): a stored place and a money changer that the pack keeps for the GM, beside one that is open.
// And 100 to 103 (#2269): a shut room there, a room of an inn the pack hides, and the room and the meal that Wren pays for.
// And 105 to 108 (#2261): what Wren ordered by its face, an item asked for and taken out of the shop since, and the make and
// the shop of two orders, shut since.
// And 110 to 113 (#2264): two hidden lines there, one with an item and one with none, and what Wren bought from a line and
// Ash paid for.
// And 115 (#2270): the room that Wren pays for and shares with Ash, who is not at that inn; a night of it is due (#2271).
// And 118 to 120 (#2275): a way of living that the pack keeps for the GM, Wren's pick, and the day of it that is due.
// And 122 to 125 (#2265): the GM's words on an item that Wren left at a service there, before its day and after it came back,
// the service, and words that the GM changed before anyone could read them.
// And 129 to 131 (#2268): a coin that Wren stored in the market, the one that Wren's request to the GM is for, and Ash's.
// And 132 and 133 (#2254): the place that Wren leaves for while Ash stays in that town, and what is shown there.
// And 134 and 135 (#2274): what a night in that town gave Wren and still waits, and what another gave, healed since.
// And 142 and 143 (#2255): the place that Wren comes to by Fast travel while Ash stays, and the GM's name of one that Wren
// suggests.
// And 144 to 146 (#2262): the words in which Wren asked that merchant for a thing, what the GM made for it, and a thing that
// the GM wrote into the shop and Wren bought by its look.
// And 153 to 155 (#2263): what a thing is that Wren offered to that merchant by its look, the price that the GM named for it,
// and the price that Wren sold another thing at.
// And 150 to 152 (#2252): the size of a town as written, the id of its art and the region around it, at the arrival there.
// And 159 (#2250): a place there with a spot on the map that players see, and no number, so the open key does not name it.
// And 156 to 158 (#2683): on the way without Ash, a secret check's result that waits for a dawn, an open one, and a note on it.
// And 160 to 162 (#2680): the words in which Wren asked for a service there, the price that the GM named for it, and the price
// that Wren paid for another one.
// And 169 to 172 (#2278): of a fight there that Ash is not in, the words shown for it, its answer, its XP and its creature.
// And 183 to 187 (#2189): the pack's own id of the table of an open check and of a public reminder, and a status's rest length.
// Every name is invented.
import { expect } from 'vitest';
import { castSpell } from '../../src/modules/characters/magicState.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { characterDies } from '../../src/modules/characters/dies.ts';
import { addToPartyXp, ENCOUNTER_FROM } from '../../src/modules/characters/partyXp.ts';
import { pinToAtHand } from '../../src/modules/characters/pins.ts';
import { useAbility } from '../../src/modules/characters/playState.ts';
import { copySpell, renameSpellBook } from '../../src/modules/characters/spellBook.ts';
import { addItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { endCondition, markCondition } from '../../src/modules/inventory/markCondition.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { latestChange, undoChange, undoLatest } from '../../src/core/undo.ts';
import { chooseGroup, joinUp } from '../../src/modules/expedition/groupPlay.ts';
import { addPictureCopy } from '../../src/modules/expedition/pictureShows.ts';
import { gmSceneOf } from '../../src/modules/expedition/sceneForGm.ts';
import { addArrivalPicture } from '../../src/modules/expedition/townArrival.ts';
import { addPackPicture } from '../../src/modules/library/packPictures.ts';
import { loadBigMapLevels } from '../../src/modules/expedition/bigMap.ts';
import { serviceRowId, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { addLevelGrid, loadLevelForPlayers, placeParty, stepParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../src/modules/expedition/dungeonTurn.ts';
import { meetEncounter, queueEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { answerSurprise } from '../../src/modules/expedition/encounterSteps.ts';
import { addReminder, editReminder, recordCheck, revealCheck, setCheckRoll, showCheckWords } from '../../src/modules/expedition/reminderPlay.ts';
import { addStatus, readCondition } from '../../src/modules/expedition/statusPlay.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { doorsToSend, sendDoors } from '../../src/modules/expedition/levelDoors.ts';
import { addNote } from '../../src/core/notes.ts';
import { showMagicRow, tableKey } from '../../src/modules/expedition/magicItemRows.ts';
import { shareMap } from '../../src/modules/expedition/placeMap.ts';
import { addPiece, loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { setCheckInForce, setRuleEye } from '../../src/modules/expedition/placeRules.ts';
import { advanceTimeBy, endExpedition, endExpeditionAt, fastTravel, loadScene, startExpedition } from '../../src/modules/expedition/play.ts';
import { sendSceneSuggestion } from '../../src/modules/expedition/sceneSuggestions.ts';
import { readyBookRow } from '../../src/modules/expedition/rowsAhead.ts';
import type { TownPlaceRef } from '../../src/modules/expedition/town.ts';
import { readSceneForPlayers } from '../../src/modules/expedition/sceneForPlayers.ts';
import { showTownKey } from '../../src/modules/expedition/townNames.ts';
import { showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
import { moveInTown } from '../../src/modules/expedition/townWhere.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { addCoin, removeCoin } from '../../src/modules/inventory/purse.ts';
import { loadMoneyChanger } from '../../src/modules/requests/moneyChanger.ts';
import { loadStoredCoins } from '../../src/modules/requests/storedCoins.ts';
import { collectLeftItem, leaveItem, loadLeftItems, setReady } from '../../src/modules/requests/townLeftItems.ts';
import { loadDaysDue, loadLifestyles } from '../../src/modules/requests/townLifestyle.ts';
import { loadRoomsLeft } from '../../src/modules/requests/townLeaving.ts';
import { loadNightsDue } from '../../src/modules/requests/townNights.ts';
import { healInTown, loadWaking } from '../../src/modules/requests/townHeal.ts';
import { loadRest } from '../../src/modules/requests/townRest.ts';
import { buyAtInn, loadOpenInn, shareRoom, takeRoom } from '../../src/modules/requests/townInn.ts';
import { answerShopAsk, askInShop, orderShopAsk } from '../../src/modules/requests/townOrders.ts';
import { answerSale, askSale, loadShopSale, sellInShop } from '../../src/modules/requests/townSell.ts';
import { answerServiceAsk, askForService } from '../../src/modules/requests/townServiceAsks.ts';
import { loadOpenServices, payForService } from '../../src/modules/requests/townServices.ts';
import { buyInShop } from '../../src/modules/requests/townShopBuy.ts';
import { addShopItem, loadOpenShop, merchantShop, showShopMake } from '../../src/modules/requests/townShops.ts';
import type { Db } from '../../src/core/supabase.ts';
import { CISTERN_DOOR, HALL_AND_STORE, SIZE, STORE_DOOR, WALLS } from '../../src/testing/scenarios/gullTower.ts';
import { DEEP_KEPT, DEEP_PLACES, DEEP_ROUTES, keepDeepSecrets } from './hiddenCanaryDeep.ts';
import type { SceneRun, SceneSecret, SceneTools } from './hiddenCanaryScene.ts';
import { must } from './world.ts';

const mark = (n: number) => `Q7Z${String(n).padStart(4, '0')}`;
const idMark = (n: number) => mark(n).toLowerCase();
/** The key of the place where Ash alone is (#2245). */
export const LOFT_KEY = `place:cn-${idMark(176)}`;
/** The key of the money changer that the pack keeps for the GM (#2266). */
export const KEPT_CHANGER = `service:cn-${idMark(98)}`;
/** A secret's mark where only a number can stand. */
export const numberMark = (n: number) => 990_000_000 + n;
/** A place's own encounter check, marked in how often it falls due. */
export const checkEvery = (n: number) => ({ replacesScheduled: true, every: { value: numberMark(n), unit: 'turn' }, chance: { die: 'd6', on: [1] } });

const MAGIC = ['function magic_rows_shown', 'function scene_for_players, part magic_rows_shown'];
/** The town's two parts in the players' reads (#2247): the place at hand, and the town's lists. */
const TOWN_PART = ['function scene_for_players, part town', 'function scene_now_for_players, part town'];
const TOWN_LISTS = ['function scene_for_players, part town_known', 'function scene_ways_for_players, part town_known'];
export const LATER_SECRETS: Record<number, SceneSecret> = {
  41: { what: "a magic item's name before a pack update renamed it, said by its own shown property (#1960)", told: [], gm: 'table magic_items, column names' },
  42: { what: "a magic item's name since that update, said by a property shown after it (#1960)", told: [], gm: 'table magic_items, column names' },
  43: { what: 'the other words of that property (#1960)', told: ['A', 'B'], tells: 'function magic_rows_shown', by: MAGIC, gm: 'table magic_row_shows, column words' },
  44: { what: "another magic item's name, in a shown property (#2027)", told: [], gm: 'table magic_row_shows, column others' },
  45: { what: 'the name of a magic item held somewhere else, in a shown book row (#2027)', told: [], gm: 'table place_row_shows, column words' },
  46: { what: "the name of a person's magic item, said by its own shown property (#1960)", told: [], gm: 'table magic_items, column name' },
  47: { what: "the name of a table's magic item, said by its own shown property (#1960)", told: [], gm: 'table magic_items, column name' },
  48: { what: "the name of a magic item of an encounter's treasure, said by its own shown property (#2090)", told: [], gm: 'table magic_items, column name' },
  49: { what: 'the name of a magic item that its line names by `itemRef` alone, said by its own shown property (#1960)', told: [], gm: 'table magic_items, column name' },
  // A player's own reads name the visit; that a shown row stands on it is the GM's.
  50: { what: "the visit of the old group that a split group's shown row stands on (#1956)", told: ['A', 'B'], tells: 'function known_places_campaign', never: /place_row_shows|scene_place_rows/, gm: 'table place_row_shows, column stands_on' },
  51: { what: 'what the pack said of its ways and places when the doors were sent (#1955)', told: [], gm: 'table level_door_ties, column shape' },
  52: { what: "a hidden way with no point on the map, so it may be any door's (#1955)", told: [], gm: 'table level_door_ties, column ties' },
  53: { what: "a town's own words, the town opened by its first place (#2098)", told: [], gm: 'table place_pieces, column body' },
  54: { what: 'a place of that town not shown (#2098)', told: [], gm: 'table places, column town' },
  55: { what: 'the place that opened the town (#2098)', told: ['A', 'B'], tells: 'function scene_town', gm: 'table places, column town' },
  56: {
    what: 'an old piece shown on an earlier visit, with no eye in the new Scene (#2019)',
    told: ['A', 'B'],
    tells: 'function known_places_campaign',
    by: [
      ...['known_places', 'known_places_campaign'].map((read) => `function ${read}`),
      ...['scene_for_players', 'scene_now_for_players'].map((read) => `function ${read}, part known_places_campaign`),
    ],
    gm: 'table place_pieces, column body',
  },
  57: { what: "a level's map with the names of its rooms on it (#2044, #2046)", told: [], gm: 'table assets, column name' },
  58: { what: 'a way shown under its old id, hidden again under the id an update gave it (#1822)', told: [], gm: 'table library_entries, column data' },
  59: { what: 'the plain way beside it (#1822)', told: ['A', 'B'], tells: 'function campaign_ways_on', gm: 'table library_entries, column data' },
  60: { what: "a rule closed under a place's old id, the place renamed since (#2064)", told: [], gm: 'table library_entries, column data' },
  61: { what: 'the open rule beside it (#2064)', told: ['A', 'B'], tells: 'function place_rules_for_players', gm: 'table library_entries, column data' },
  62: { what: "the pack's name for players of an Area the GM named otherwise, kept under an old id that two places claim (#2077)", told: [], gm: 'table library_entries, column data' },
  // Shown while the party is there, so on the visit it is on: the cellar's clue (hidden-canary.test.ts).
  63: { what: 'an old piece with no eye in the new Scene, shown at the place where the party is (#2019)', told: [], gm: 'table place_pieces, column body' },
  64: { what: "a place's encounter check that the pack keeps for the GM (#1970)", told: [], gm: 'table library_entry_secrets, column data' },
  65: { what: 'the open check of the Area around that place, which does not stand in for it (#1970)', told: [], gm: 'table library_entries, column data' },
  66: { what: "a check closed under a place's old id, the place renamed since (#2064)", told: [], gm: 'table library_entries, column data' },
  67: { what: "a place's open encounter check (#1970)", told: ['A', 'B'], tells: 'function encounter_check_for_players', gm: 'table library_entries, column data' },
  68: { what: "the name of a person's magic item shown on their sheet and only then sent, said by its own shown property (#2191)", told: [], gm: 'table magic_items, column name' },
  83: { what: "a thing's true name, told, then used, pinned and counted for XP, and hidden again (#1592)", told: [], gm: 'table library_entries, column name' },
  84: { what: "its power's name, told, used and pinned, and hidden again (#1592)", told: [], gm: 'table library_entries, column data' },
  69: { what: "a closed patch's name for a spell's status, guessed at a cast (PR 2182)", told: [], gm: 'table library_entries, column data' },
  70: { what: 'a spell that a closed patch puts on a scroll, guessed at a copy (PR 2182)', told: [], gm: 'table library_entries, column data' },
  71: { what: "the closed table of the advanced rule for spell books, asked by a copy (PR 2182)", told: [], gm: 'table library_entries, column name' },
  72: { what: "a spell book's name, its player's and the GM's (PR 2182)", told: ['A'], tells: 'table spell_books, column name', gm: 'table spell_books, column name' },
  73: { what: 'a spell that a character failed to learn (PR 2182)', told: ['A'], tells: 'table spell_failures, column spell', gm: 'table spell_failures, column spell' },
  74: { what: "an unidentified thing's modifier (#2229)", told: [], gm: 'table library_entries, column data' },
  75: { what: "an unidentified thing's own quality (#2229)", told: [], gm: 'table library_entries, column data' },
  76: { what: "an unidentified thing's own quality that is a name alone (PR 2193)", told: [], gm: 'table library_entries, column data' },
  77: { what: "a row that a thing's own table keeps for the GM, asked by its holder (#1871)", told: [], gm: 'function item_table' },
  78: { what: 'the open row beside it (#1871)', told: ['A'], tells: 'function item_table', by: ['function item_table'], gm: 'function item_table' },
  ...DEEP_KEPT,
  // The table of a check's result and of a reminder is kept by its library row's id. A status's rest length is a yes or
  // no, so it is found by the status that says it (`restsIn`) (#2189).
  183: { what: "the pack's own id of the table that an open check rolled on (#2189)", told: [], gm: 'table library_entries, column pack_entry_id' },
  184: { what: "the pack's own id of the table of a public reminder, as it was made (#2189)", told: [], gm: 'table library_entries, column pack_entry_id' },
  185: { what: "the pack's own id of the table that the GM then gave that reminder (#2189)", told: [], gm: 'table library_entries, column pack_entry_id' },
  186: { what: 'that a status lasts until a rest, which its condition keeps for the GM (#2189)', told: [], gm: 'table library_entry_secrets, column data' },
  187: { what: 'that the status beside it, whose length is open, lasts until a rest (#2189)', told: ['A', 'B'], tells: 'table character_statuses, column until_rest', gm: 'table character_statuses, column until_rest' },
  163: { what: "a hidden place of a town, with its number, while the key of the town's map is open (#2243)", told: [], gm: 'table library_entries, column data' },
  164: { what: 'the place beside it that the key names (#2243)', told: ['A', 'B'], tells: 'function town_names_for_players', by: ['function town_names_for_players', ...TOWN_LISTS], gm: 'table library_entries, column data' },
  165: { what: "a shut paragraph of a town, with its row's id, beside an open one (#2244)", told: [], gm: 'table library_entries, column data' },
  166: { what: "the town's open paragraph beside it (#2244)", told: ['A', 'B'], tells: 'function scene_place_rows', gm: 'table place_row_shows, column words' },
  // What a town's shop holds (#2257).
  167: { what: "a make of an open merchant whose eye the GM has not opened (#2257)", told: [], gm: 'function town_shop_for_gm' },
  168: { what: "an item the GM wrote into that make (#2257)", told: [], gm: 'table town_shop_marks, column value' },
  176: { what: 'the place of a town, named to nobody, that the GM moved Ash to (#2245)', told: ['B'], tells: 'table character_settlements, column spot', gm: 'table character_settlements, column spot' },
  95: { what: "what a thing is that a character bought by its face, in a shop of that town (#2259)", told: [], gm: 'table library_entries, column data' },
  // The money changer of that town (#2266).
  97: { what: 'a place to store coins that the pack keeps for the GM (#2266)', told: [], gm: 'table library_entry_secrets, column data' },
  98: { what: 'a money changer that the pack keeps for the GM, beside one that players open (#2266)', told: [], gm: 'table library_entry_secrets, column data' },
  // What Ash's player reads there, and Wren's never does (#2247).
  177: { what: "an open paragraph of the place where Ash alone is (#2247)", told: ['B'], tells: 'function scene_now_for_players, part town', by: [...TOWN_PART, ...TOWN_LISTS], gm: 'table place_row_shows, column words' },
  178: { what: "a shut paragraph beside it, with its row's id (#2247)", told: [], gm: 'table library_entries, column data' },
  179: { what: "a shut group of people beside it, with its row's id (#2247)", told: [], gm: 'table library_entries, column data' },
  89: { what: 'an open rule of that place (#2247)', told: ['B'], tells: 'function scene_now_for_players', by: TOWN_PART, gm: 'table library_entries, column data' },
  90: { what: 'a rule of that place that the GM shut (#2247)', told: [], gm: 'table library_entries, column data' },
  91: { what: "an open special line of a shop there (#2244), which the player whose character stands there reads (#2264)", told: ['B'], tells: 'function town_services_for_players', by: ['function town_services_for_players'], gm: 'table place_row_shows, column words' },
  92: { what: "the GM's name of the place where the expedition ended, a day away, which players read under another (#2251)", told: [], gm: 'table places, column name' },
  // An inn at the merchant's where Wren stands (#2269).
  100: { what: 'a special room of that inn, its eye shut (#2269)', told: [], gm: 'function town_inn_for_gm' },
  101: { what: 'a room, with its price, of an inn that the pack hides (#2269)', told: [], gm: 'table library_entries, column data' },
  102: { what: 'the room that Wren took, by the day (#2269)', told: ['A'], tells: 'table town_rooms, column name', gm: 'table town_rooms, column name' },
  103: { what: 'what Wren ate there, paid with a coin (#2269)', told: ['A'], tells: 'table events, column reason', gm: 'table events, column reason' },
  // Ash shares it from a place that is no inn, so no read or line tells their player its name yet.
  115: { what: 'the room that Wren pays for and shares with Ash (#2270)', told: ['A'], tells: 'table town_rooms, column name', gm: 'table town_rooms, column name' },
  // What Wren asked for at shops there, offered and ordered (#2261).
  105: { what: 'what a thing is that Wren ordered by its face (#2261)', told: [], gm: 'table library_entries, column data' },
  106: { what: "the GM's own item that Wren asked for, taken out of the shop since (#2261)", told: ['A'], tells: 'table requests, column prompt', gm: 'table requests, column prompt' },
  107: { what: 'the make that Wren ordered it in, its eye shut since (#2261)', told: [], gm: 'function town_shop_for_gm' },
  108: { what: 'the shop that Wren ordered at, closed to players since (#2261)', told: [], gm: 'table library_entries, column data' },
  // What Wren asked for in words, what the GM made for it, and what the GM wrote into the shop and Wren bought (#2262).
  144: { what: 'the words in which Wren asked a shop for a thing (#2262)', told: ['A'], tells: 'table requests, column text', gm: 'table requests, column text' },
  145: { what: 'what the thing is that the GM made for that ask, ordered by its look (#2262)', told: [], gm: 'function shop_asks_for_gm' },
  146: { what: "what a thing of the GM's own is that Wren bought by its look (#2262)", told: [], gm: 'table town_shop_marks, column value' },
  // What Wren offered to that shop, and sold there (#2263).
  153: { what: 'what a thing is that Wren offered to a shop by its look (#2263)', told: [], gm: 'table library_entries, column data' },
  154: { what: 'the price that the GM named for it (#2263)', told: ['A'], tells: 'table requests, column answer', gm: 'table requests, column answer' },
  155: { what: 'the price that Wren sold another thing at (#2263)', told: ['A'], tells: 'table events, column reason', gm: 'table events, column reason' },
  // What Wren asked for in words at a service there (#2680).
  160: { what: 'the words in which Wren asked for a service (#2680)', told: ['A'], tells: 'table requests, column text', gm: 'table requests, column text' },
  161: { what: 'the price that the GM named for it (#2680)', told: ['A'], tells: 'table requests, column answer', gm: 'table requests, column answer' },
  162: { what: 'the price that Wren paid for another one (#2680)', told: ['A'], tells: 'table events, column reason', gm: 'table events, column reason' },
  // A fight in that town that Wren is in and Ash is not (#2278).
  169: { what: 'the words the GM showed for the check behind that fight (#2278)', told: ['A'], tells: 'function revealed_words', gm: 'table check_reveals, column words' },
  170: { what: 'who was surprised in that fight, by the name of the other side (#2278)', told: ['A'], tells: 'table events, column after', gm: 'table encounter_answers, column other_name' },
  171: { what: "that fight's XP (#2278)", told: ['A'], tells: 'table party_xp_lines, column what', gm: 'table party_xp_lines, column what' },
  172: { what: 'the creature that they fight (#2278)', told: [], gm: 'table waiting_encounters, column pieces' },
  // The town's checks of the setting's rules (#2277), and a check of the town that the GM shows by hand for that fight.
  173: { what: "the name of a check that the setting's rules bring to every town (#2277)", told: [], gm: 'table library_entry_secrets, column data' },
  174: { what: 'the table that such a check rolls on (#2277)', told: [], gm: 'table library_entry_secrets, column data' },
  175: { what: 'the name of a hit in the town that the GM showed by hand, for those in its encounter (#2278)', told: ['A'], tells: 'table check_results, column name', gm: 'table check_results, column name' },
  // How Wren lives in a town (#2275). A way's own name is a rule that both players read, so the pick and the day have a
  // name of their own here, as after an Update of the pack.
  118: { what: 'a way of living that the pack keeps for the GM (#2275)', told: [], gm: 'table library_entry_secrets, column data' },
  119: { what: "the name of the way that Wren's player picked (#2275)", told: ['A'], tells: 'table lifestyle_picks, column name', gm: 'table lifestyle_picks, column name' },
  120: { what: 'the name of the day of living that is due (#2275)', told: ['A'], tells: 'table lifestyle_days, column name', gm: 'table lifestyle_days, column name' },
  // How Wren rests there (#2273).
  126: { what: 'a full day of rest that the pack keeps for the GM (#2273)', told: [], gm: 'table library_entry_secrets, column data' },
  127: { what: 'what a rest gave Wren, open until they heal (#2273)', told: ['A'], tells: 'table town_rest_gains, column heal', gm: 'table town_rest_gains, column heal' },
  128: { what: 'when the rest that Wren is in ends (#2273)', told: ['A'], tells: 'table town_rests, column ends_seconds', gm: 'table town_rests, column ends_seconds' },
  // What the nights there gave Wren (#2274).
  134: { what: 'what a night gave Wren, which waits for them (#2274)', told: ['A'], tells: 'function town_waking', gm: 'function town_waking' },
  135: { what: 'what a night gave Wren, who healed by it (#2274)', told: ['A'], tells: 'table town_rest_gains, column heal', gm: 'table town_rest_gains, column heal' },
  // What Wren answered about a room left behind there (#2272).
  136: { what: 'the coins that Wren paid to keep a room (#2272)', told: ['A'], tells: 'table town_leavings, column paid', gm: 'table town_leavings, column paid' },
  137: { what: 'until when Wren keeps that room (#2272)', told: ['A'], tells: 'table town_leavings, column until_seconds', gm: 'table town_leavings, column until_seconds' },
  // The merchants' lines at both (#2264).
  110: { what: 'a hidden line that names an item, its eye shut (#2264)', told: [], gm: 'function town_services_for_gm' },
  111: { what: 'a hidden line that names no item, which has no eye (#2264)', told: [], gm: 'function town_services_for_gm' },
  112: { what: 'the line that Wren bought a thing from (#2264)', told: ['A'], tells: 'table events, column reason', gm: 'table events, column reason' },
  113: { what: 'the service that Ash paid for, where Ash alone is (#2264)', told: ['B'], tells: 'table events, column reason', gm: 'table events, column reason' },
  // The coins that both store there (#2268).
  129: { what: 'the coin that Wren stored in the town (#2268)', told: ['A'], tells: 'function stored_coins_for_players', gm: 'function stored_coins_for_gm' },
  130: { what: "the coin of Wren's request that waits for the GM (#2268)", told: ['A'], tells: 'function stored_coins_for_players', gm: 'function stored_coins_for_gm' },
  131: { what: 'the coin that Ash stored in the town (#2268)', told: ['B'], tells: 'function stored_coins_for_players', gm: 'function stored_coins_for_gm' },
  // What Wren left at a service there (#2265).
  122: { what: "the GM's words on an item at a service, written before its day (#2265)", told: [], gm: 'function left_items_for_gm' },
  123: { what: 'the words that came back with an item that Wren collected (#2265)', told: ['A'], tells: 'function left_item_answers', by: ['function left_item_answers'], gm: 'function left_item_answers' },
  124: { what: 'the service that Wren left an item at (#2265)', told: ['A'], tells: 'function left_items_for_players', gm: 'function left_items_for_gm' },
  125: { what: 'words on that collected item that the GM wrote first and changed before it came back (#2265)', told: [], gm: 'table events, column after' },
  // Ash stays in the market while Wren goes (#2254).
  132: { what: 'the name of the place where the party went without Ash (#2254)', told: ['A'], tells: 'function scene_place_rows', gm: 'table places, column name' },
  133: { what: 'an open paragraph of that place (#2254)', told: ['A'], tells: 'function scene_place_rows', gm: 'table place_row_shows, column words' },
  // Then Wren travels fast, without Ash, by two places (#2255).
  156: { what: 'the name of a secret check whose result waits for a dawn in a town (#2683)', told: [], gm: 'table check_results, column name' },
  157: { what: 'the name of an open check on the way without Ash (#2683)', told: ['A'], tells: 'table check_results, column name', gm: 'table check_results, column name' },
  158: { what: "the GM's note on that check (#2683)", told: ['A'], tells: 'table notes, column text', gm: 'table notes, column text' },
  142: { what: 'the name of the place where Wren came by Fast travel, without Ash (#2255)', told: ['A'], tells: 'function places_to_suggest', gm: 'table places, column name' },
  143: { what: "the GM's name of the place that Wren suggested by its name for players (#2255)", told: [], gm: 'table places, column name' },
  // The arrival at the ferry (#2252): players get its name for players, one word of its size and a copy of its art.
  150: { what: 'the size of a town as the pack or the GM wrote it, at the arrival there (#2252)', told: [], gm: 'table places, column settlement' },
  151: { what: "the id of the town's art, whose copy players have at the arrival (#2252)", told: [], gm: 'table library_entries, column data' },
  152: { what: 'the region around the town, which the party does not know (#2252)', told: [], gm: 'table library_entries, column data' },
  159: { what: "a town's place with a spot on the map that players see, which nobody named (#2250)", told: [], gm: 'table library_entries, column data' },
  85: { what: "an unidentified thing's true name, in the words the place has for its look (#2285)", told: [], gm: 'table library_entries, column data' },
  86: { what: "the book's note beside an unidentified thing's look (#2285)", told: [], gm: 'table library_entries, column data' },
  87: { what: 'a line that waits at a place read ahead, by its id in the pack (#2388)', told: [], gm: 'table place_rows_ahead, column row_id' },
  88: { what: 'the words that an arrival showed, the arrival undone (#2388)', told: [], gm: 'table place_row_shows, column words' },
};

/**
 * Secrets 83 and 84. A thing told in full, its power used and pinned, its XP counted, then all of it hidden again (#1592): the told name and
 * the power's stood in the character's play row, in the party's XP and in the log lines of both.
 */
export async function keepUsedPower({ world, did }: SceneTools): Promise<void> {
  const { campaignId, gm, playerB } = world;
  const name = `Horn ${mark(83)}`;
  const power = `Mist ${mark(84)}`;
  const data = { id: 'canary-mist-horn', name, category: 'trinket', startsUnidentified: true, appearsAs: 'Dented horn', abilities: [{ name: power, note: 'A fog bank rolls out.', uses: { count: 2, per: 'day' } }] };
  const hornId = await did(gm, saveHomebrewEntry, { campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data });
  const entry = await findHomebrewItem(gm.db as unknown as Db, campaignId, hornId);
  const values = { campaign_id: campaignId, kind: 'pc', name: 'Lin', owner_type: 'user', owner_user_id: playerB.id, approval: 'approved', status: 'active', level: 1 };
  const lin = must(await world.admin.from('actors').insert(values).select('id').single()).id as string;
  const carrier: CarrierRef = { campaignId, actorId: lin, locationId: null, ownerUserId: playerB.id, archived: false };
  const line = await did(gm, addItem, { carrier, item: { libraryEntryId: entry, name: 'canary-mist-horn', category: 'trinket', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
  const horn = { id: line.id, carrier };
  await did(gm, tellItem, { line: horn, fact: 'everything' });
  const character = { campaignId, id: lin, ownerUserId: playerB.id, approval: 'approved' as const };
  const key = `${name}: ${power}`;
  await did(playerB, useAbility, { character, ability: key, spent: 1, of: 2 });
  await did(playerB, pinToAtHand, { character, kind: 'trait', key, pinned: true });
  await did(gm, addToPartyXp, { campaignId, source: 'treasure', amount: 5, what: name, from: { kind: 'inventory_line', ref: line.id } });
  const play = JSON.stringify(must(await world.playerA.db.from('character_play').select('uses_spent, pins').eq('actor_id', lin).single()));
  for (const n of [83, 84]) expect(play, `told: ${LATER_SECRETS[n]!.what}`).toContain(mark(n));
  await did(gm, untellItem, { line: horn, fact: 'everything' });
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether a value says, at any depth, that something lasts until a rest. */
const saysRest = (value: unknown): boolean =>
  Array.isArray(value) ? value.some(saysRest) : isObject(value) && Object.entries(value).some(([key, inner]) => (/^until_?rest$/i.test(key) && inner === true) || saysRest(inner));
/**
 * Each status that a row or an answer says lasts until a rest: its secret's number, and the column that says so. "Until a
 * rest" is a yes or no and can hold no mark, so what says it must also name the status: the status's own row, or a log
 * line about it. `rests` holds each status's id with its number.
 */
export function restsIn(value: unknown, rests: ReadonlyMap<string, number>): { index: number; column: string }[] {
  if (Array.isArray(value)) return value.flatMap((one) => restsIn(one, rests));
  if (!isObject(value)) return [];
  const fields = Object.entries(value);
  const named = new Set(fields.flatMap(([, inner]) => (typeof inner === 'string' && rests.has(inner) ? [rests.get(inner)!] : [])));
  const says = fields.filter(([key, inner]) => saysRest({ [key]: inner })).map(([column]) => column);
  return [...[...named].flatMap((index) => says.map((column) => ({ index, column }))), ...fields.flatMap(([, inner]) => restsIn(inner, rests))];
}

/**
 * The table of an open check's result and of a public reminder, and two statuses put on with + Status until a rest, one of
 * them from a condition that keeps its length for the GM (#2189; the Scene's final review, N3 and N5). Answers the two
 * statuses' ids, each with its secret's number, for `restsIn`.
 */
export async function keepTablesAndRests({ world, did }: SceneTools): Promise<Map<string, number>> {
  const { campaignId, gm } = world;
  const table = (n: number) => ({ id: `ck-${idMark(n)}`, name: 'Left behind', die: 'd4', rows: [{ min: 1, max: 4, result: 'A wet boot' }] });
  const hush = { id: 'ck-hush', name: 'Marsh hush', notes: 'Hears nothing.', duration: { value: 1, unit: 'rest', text: `Until ${mark(186)} sleeps.` }, gmOnly: ['duration'] };
  const soaked = { id: 'ck-soaked', name: 'Soaked through', notes: 'Shivers.', duration: { value: 1, unit: 'rest' } };
  const meta = { id: 'canary-kept', name: 'Canary Kept Tables', version: '1.0.0', kind: 'adventure' };
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta, tables: [183, 184, 185].map(table), conditions: [hush, soaked] }));
  if (!read.ok) throw new Error(read.message);
  const packId = String(await did(gm, importPack, { pack: read.pack }));
  await did(gm, attachPack, { campaignId, packId });

  const check = await did(gm, recordCheck, { campaignId, record: { checkKey: 'kept-check', name: 'Steps in the reeds', source: 'location', outcome: 'hit', modifiers: [], secret: false } });
  await did(gm, setCheckRoll, { campaignId, result: check, tableId: table(183).id, roll: '1–4', rowText: 'A wet boot' });
  const fields = { label: 'Listen at the reeds', kind: 'check' as const, encounterCheck: false, every: { value: 2, unit: 'turn' }, isPublic: true, chance: null, tableId: table(184).id, note: null };
  const made = await did(gm, addReminder, { campaignId, fields });
  await did(gm, editReminder, { campaignId, reminder: made, changes: { tableId: table(185).id } });
  // A player reads each of the two rows with a table on it, so the sweep looks at a column that holds one.
  for (const [from, id] of [['check_results', check.id], ['reminders', made.id]] as const) {
    expect(must(await world.playerA.db.from(from).select('table_id').eq('id', id).single()).table_id, `the table of ${from}`).not.toBeNull();
  }

  const rests = new Map<string, number>();
  const wren = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
  for (const [condition, index] of [[hush, 186], [soaked, 187]] as const) {
    const [put] = await did(gm, addStatus, { target: { campaignId, characters: [wren], secret: false }, status: { name: condition.name, condition: readCondition(condition.id, condition), timer: null, untilRest: true, secret: false } });
    rests.set(put!.id, index);
  }
  return rests;
}

/**
 * The Pack tab's (PR 2193): a thing nobody has identified, with a modifier and two qualities of its own, on three
 * characters. One dies, so the thing lies in the Party stash; one dies and the death is undone, after its thing had a
 * condition put on it and ended; the third's thing is told in full and hidden again. And a thing with a table of its own,
 * one row of it the GM's, which its holder asks by the reads behind Draw. Nobody plays the dead ones and they are in no
 * expedition's records but their deaths'.
 */
export async function keepPackTabSecrets({ world, did, registry, userOf }: SceneTools, run: SceneRun): Promise<void> {
  const { campaignId, gm, playerA, playerB } = world;
  const bell = {
    id: 'canary-bell', name: 'Canary bell', category: 'trinket', startsUnidentified: true, appearsAs: 'Dull bell',
    modifiers: [{ custom: true, name: `Hum ${mark(74)}`, words: `It hums ${mark(74)}.` }],
    ownQualities: [{ name: `Bane ${mark(75)}`, words: 'It rings at eels.' }, { name: `Ward ${mark(76)}`, words: '' }],
  };
  const bellId = await did(gm, saveHomebrewEntry, { campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data: bell });
  const entry = await findHomebrewItem(gm.db as unknown as Db, campaignId, bellId);
  const carrierOf = (actorId: string, ownerUserId: string): CarrierRef => ({ campaignId, actorId, locationId: null, ownerUserId, archived: false });
  const give = async (carrier: CarrierRef, libraryEntryId: string | null, name: string) => {
    const line = await did(gm, addItem, { carrier, item: { libraryEntryId, name, category: 'trinket', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
    return { id: line.id, carrier };
  };
  const fresh = async (name: string): Promise<CharacterRef> => {
    const values = { campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: playerB.id, approval: 'approved', status: 'active', level: 1 };
    const id = must(await world.admin.from('actors').insert(values).select('id').single()).id as string;
    return { id, campaignId, ownerType: 'user', ownerUserId: playerB.id, approval: 'approved', archived: false };
  };

  const [hob, nan] = [await fresh('Hob'), await fresh('Nan')];
  const lost = await give(carrierOf(hob.id, playerB.id), entry, 'canary-bell');
  await did(gm, characterDies, { character: hob });
  expect(must(await playerB.db.from('inventory_lines').select('actor_id, identified').eq('id', lost.id).single()), 'the dead one’s bell lies in the stash').toEqual({ actor_id: null, identified: false });

  const kept = await give(carrierOf(nan.id, playerB.id), entry, 'canary-bell');
  await did(playerB, markCondition, { line: kept, qty: 1, condition: { name: 'Damp', words: 'It drips.' } });
  const [damp] = must(await playerB.db.from('inventory_lines').select('conditions').eq('id', kept.id).single()).conditions as { id: string }[];
  await did(playerB, endCondition, { line: kept, conditionId: damp!.id });
  await did(playerB, markCondition, { line: kept, qty: 1, condition: { name: 'Damp', words: 'It drips.' } });
  await did(gm, characterDies, { character: nan });
  const undone = await undoLatest(registry, gm.db as unknown as Db, await userOf(gm), campaignId, 'character.die', { table: 'actors', id: nan.id });
  expect(undone.kind === 'undone' && undone.result.ok, 'the death was undone').toBe(true);
  expect(must(await playerB.db.from('inventory_lines').select('actor_id').eq('id', kept.id).single()), 'the bell came back').toEqual({ actor_id: nan.id });

  const told = await give(carrierOf(world.wrenId, playerA.id), entry, 'canary-bell');
  await did(gm, tellItem, { line: told, fact: 'everything' });
  const readsAll = JSON.stringify(must(await playerA.db.from('inventory_lines').select('item_data, conditions').eq('id', told.id).single()));
  for (const n of [74, 75, 76]) expect(readsAll, `told: ${LATER_SECRETS[n]!.what}`).toContain(mark(n));
  await did(gm, untellItem, { line: told, fact: 'everything' });

  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Canary Decks', version: '1.0.0' },
      items: [{ id: 'canary-deck', name: 'Deck of reeds', category: 'trinket', refs: { tableId: 'canary-draws' } }],
      tables: [{ id: 'canary-draws', name: 'Reed draws', uses: ['treasure.itemUse'], rows: [{ key: 'Reed', result: `A friend writes ${mark(78)}.` }, { key: `Moon ${mark(77)}`, result: `It wakes ${mark(77)}.`, gmOnly: true }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = String(await did(gm, importPack, { pack: read.pack }));
  await did(gm, attachPack, { campaignId, packId });
  const deck = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'canary-deck').single()).id as string;
  run.deck = (await give(carrierOf(world.wrenId, playerA.id), deck, 'canary-deck')).id;
}

/**
 * A cast and a copy by a player (PR 2182), with what the pack keeps closed: a patch that names a spell's status, a patch
 * that changes what a scroll holds, and the advanced rule's table. The player guesses each. Taken, the first two would
 * stand on the player's own rows, where the sweep finds them; the table would refuse the copy as full. The character is
 * dead, so that it is in no group and no vote. Its book's name and a spell it failed to learn are its player's and the
 * GM's: no read of another player, and no log line of theirs, holds them. The failed spell is written straight in the
 * table, since no pack may name it (every player reads a pack's spells).
 */
export async function keepMagicSecrets({ world, did, as }: SceneTools): Promise<void> {
  const { campaignId, playerA } = world;
  const closed = (id: string, kind: string, entry: string, change: object) => ({ id, name: id, byOption: 'cn-ink=on', match: { kind, ids: [entry] }, change });
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'canary-scriptorium', name: 'Canary Scriptorium', version: '1.0.0', kind: 'setting' },
      options: [
        { id: 'cn-books', name: 'Books', ruleKey: 'spell-books', default: 'advanced', choices: [{ id: 'advanced', name: 'Advanced', tableId: 'cn-learning', ability: 'INT', chanceColumn: 'Chance', capColumn: 'Most' }] },
        { id: 'cn-ink', name: 'Ink', default: 'on', choices: [{ id: 'on', name: 'On' }] },
      ],
      tables: [{ id: 'cn-learning', name: `Learning ${mark(71)}`, columns: ['Chance', 'Most'], rows: [{ key: '1+', values: ['50%', '0'] }] }],
      spells: [
        { id: 'cn-hush', name: 'Fen hush', level: 0, duration: 'concentration', reversedName: 'Fen clamour', gmOnly: ['reversedName'] },
        { id: 'cn-reed', name: 'Reed hum', level: 1 },
      ],
      classes: [{ id: 'cn-scribe', name: 'Scribe', spellcasting: { type: 'book', scrollCopy: { onFailure: 'again' } } }],
      items: [{ id: 'cn-scroll', name: 'Damp page', category: 'scroll', spells: ['cn-reed'], gmOnly: ['spells'] }],
      patches: [closed('cn-hush-patch', 'spell', 'cn-hush', { reversedName: mark(69) }), closed('cn-scroll-patch', 'item', 'cn-scroll', { spells: ['cn-reed', `cn-${idMark(70)}`] })],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = String(await did(world.gm, importPack, { pack: read.pack }));
  await did(world.gm, attachPack, { campaignId, packId });
  const scribe = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: campaignId, kind: 'pc', name: 'Odo the scribe', owner_type: 'user', owner_user_id: playerA.id, approval: 'approved', status: 'dead', level: 1,
        classes: [{ classRef: 'cn-scribe', level: 1, xp: 0 }], fields: { INT: 9 }, spell_book: ['cn-hush'],
      })
      .select('id')
      .single(),
  ).id as string;
  const character = { id: scribe, campaignId, ownerType: 'user' as const, ownerUserId: playerA.id, approval: 'approved' as const, archived: false };
  const bookId = must(await world.admin.from('spell_books').select('id').eq('actor_id', scribe).single()).id as string;
  const lineId = must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: campaignId, actor_id: scribe, name: 'Damp page', category: 'scroll', qty: 2, stack: 10, how_got: 'found', source_pack_id: packId, source_entry_id: 'cn-scroll', item_data: { spells: ['cn-reed'] } })
      .select('id')
      .single(),
  ).id as string;

  await did(playerA, castSpell, { character, spell: 'cn-hush', level: 0, name: mark(69), effect: { targets: [], conditionId: null, length: null, cumulative: null, concentration: true } });
  const rings = must(await world.admin.from('character_statuses').select('name').eq('actor_id', scribe)) as { name: string }[];
  expect(rings, 'the cast put its ring on').toHaveLength(1);
  // Refused or not, the sweep says whether the guess was taken.
  await as(playerA, copySpell, { character, lineId, spell: `cn-${idMark(70)}`, bookId, copied: true });
  const copied = await as(playerA, copySpell, { character, lineId, spell: 'cn-reed', bookId, copied: true });
  expect(copied.ok ? 'copied' : copied.message, `${LATER_SECRETS[71]!.what}, changed the answer`).toBe('copied');
  await did(world.gm, renameSpellBook, { character, bookId, name: `Book ${mark(72)}` });
  must(await world.admin.from('spell_failures').insert({ campaign_id: campaignId, actor_id: scribe, spell: `cn-${idMark(73)}`, again_at_level: 2 }).select('id').single());
}

const INN: TownPlaceRef = { key: 'lodging:the inn', name: `The ${mark(55)} inn`, group: 'lodging' };
const SMITHY: TownPlaceRef = { key: 'shop:the smithy', name: `The ${mark(54)} smithy`, group: 'shop' };
const LABELS = `labels-${idMark(57)}`;
/** The market's map, with a spot for a place that the pack hides, one that nobody named and one that the key names. */
const MARKET_MAP = {
  id: 'cn-market-map', file: 'maps/market.webp', type: 'map', title: 'The market, drawn', alt: 'Stalls on stilts', locationIds: ['cn-market'],
  pins: [{ locationId: `cn-${idMark(163)}`, x: 10, y: 20 }, { locationId: `cn-${idMark(159)}`, x: 30, y: 40 }, { locationId: 'cn-jetty', x: 50, y: 60 }],
};
/** A thing whose property says its own real name. */
const saying = (n: number, id: string) => ({ magicItem: { name: mark(n), properties: [{ id, lead: 'Own', text: `${mark(n)} hums.` }] } });

/** What the stall sells a guest (#2269): a shut special room, a room and a dish; a room for two (#2270). And (#2264) a thing, and two hidden lines. */
const INN_LINES = [
  { id: `cn-${idMark(100)}`, name: `Bunk ${mark(100)}`, price: { heron: 1 }, innList: 'lodging', special: true },
  { id: 'cn-bunk', name: `Bunk ${mark(102)}`, price: { heron: 1 }, innList: 'lodging' },
  { id: 'cn-dorm', name: `Dorm ${mark(115)}`, price: { heron: 1 }, innList: 'lodging', sleeps: 2 },
  { id: 'cn-broth', name: `Broth ${mark(103)}`, price: { heron: 1 } },
  { id: 'cn-reed-horn', name: `Horn ${mark(112)}`, itemId: 'cn-horn', price: { heron: 1 } },
  { id: `cn-${idMark(110)}`, name: `Horn ${mark(110)}`, itemId: 'cn-horn', price: { heron: 1 }, special: true },
  { id: 'cn-bind', name: `Binding ${mark(124)}`, price: { heron: 1 }, onItem: true },
  { id: `cn-${idMark(111)}`, name: `Whisper ${mark(111)}`, price: { heron: 1 }, onItem: true, special: true },
];
/** What the cask sells where Ash is (#2247, #2264): a special line that the GM opens, and a service. */
const CASK_LINES = [
  { id: 'cn-dregs', name: `Dregs of ${mark(91)}`, note: `It tastes of ${mark(91)}.`, itemId: 'cn-horn', price: { heron: 1 }, special: true },
  { id: 'cn-tallow', name: `Tallow ${mark(113)}`, price: { heron: 1 } },
];
/** The art of the town where the party arrives (#2252). */
const FERRY_ART = `cn-${idMark(151)}`;
/** The pack as first read, and as its Update makes it: the hut, the lamp, the hatch and the marsh have another id or name. */
function laterPack(updated: boolean) {
  const travel = (name: string) => [{ by: 'walk', name, value: 1, unit: 'turn' }];
  const hut = updated ? 'cn-house' : 'cn-hut';
  const marsh = updated ? 'cn-marsh' : 'cn-old-marsh';
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'canary-heron-house', name: 'Canary Heron House', version: updated ? '1.1.0' : '1.0.0', kind: 'adventure' },
      items: [{ id: 'cn-horn', name: 'Tin horn', category: 'gear' }, { id: 'cn-rod', name: `Rod ${mark(85)}`, category: 'gear', cursed: true, appearsAs: 'A grey rod' }, { id: 'cn-glass', name: `Glass of ${mark(95)}`, description: `It shows ${mark(95)}.`, category: 'gear', startsUnidentified: true, appearsAs: 'Dull glass' }, { id: 'cn-shell', name: `Shell of ${mark(105)}`, description: `It holds ${mark(105)}.`, category: 'gear', startsUnidentified: true, appearsAs: 'Dull shell' }, { id: 'cn-coil', name: `Coil of ${mark(153)}`, description: `It binds ${mark(153)}.`, category: 'gear', startsUnidentified: true, appearsAs: 'Dull coil' }],
      images: [{ id: LABELS, file: `maps/${idMark(57)}.webp`, type: 'map', title: `Rooms ${mark(57)}`, alt: mark(57), visibility: 'gm' }, { id: FERRY_ART, file: `art/${idMark(151)}.webp`, type: 'art', title: `Lamps ${mark(151)}`, alt: 'Lamps over black water.', visibility: 'revealable' }, ...(updated ? [MARKET_MAP] : [])],
      npcs: [
        { id: 'cn-odo', name: 'Odo the reed-cutter', locationId: hut, holds: [{ text: 'A grey splinter', ...saying(46, 'cn-splinter') }, { itemRef: 'canary-heron-house:cn-horn', ...saying(49, 'cn-ebb') }, { text: 'A bent spoon', ...saying(68, 'cn-spoon') }] },
        { id: 'cn-far', name: 'Marda of the far weir', holds: [{ text: 'A blue key', magicItem: { name: mark(45), properties: [] } }] },
      ],
      tables: [
        { id: 'cn-shelf', name: 'The shelf', die: '1d4', rows: [{ min: 1, max: 2, result: 'A blade', treasure: [{ text: 'A chipped blade', ...saying(47, 'cn-blade') }] }, { min: 3, max: 4, result: 'A flute', treasure: [{ text: 'A reed flute', ...saying(48, 'cn-flute') }] }] },
      ],
      locations: [
        { id: 'cn-reeds', name: 'The reeds', type: 'area', encounterCheck: checkEvery(65) },
        { id: 'cn-mire', name: `The ${mark(152)} mire`, type: 'region' },
        { id: 'cn-ferry', name: 'The ferry stage', type: 'location', parentId: 'cn-mire', settlement: { size: `${mark(150)} village`, arrival: FERRY_ART } },
        {
          id: hut,
          // With blanks around it, as the GM's device reads an old id too (#2064, #2077).
          ...(updated ? { replaces: [' cn-hut '] } : {}),
          name: 'The Heron Hut',
          type: 'location',
          parentId: 'cn-reeds',
          encounterCheck: checkEvery(64),
          gmOnly: ['encounterCheck'],
          rules: [{ id: 'cn-damp', name: `Damp ${mark(60)}`, text: 'It drips.' }, { id: 'cn-creak', name: `Creaks ${mark(61)}`, text: 'It creaks.' }],
          gm: { text: { blocks: [{ id: 'cn-straw', p: `The ${mark(45)} was lost in this straw.` }] } },
          treasure: [
            {
              text: 'A dented tin lamp',
              magicItem: {
                name: updated ? mark(42) : mark(41),
                // An update that changed the first two and the name would make it another item (#2112).
                properties: [
                  { id: 'cn-own', lead: 'Own', text: `The ${mark(41)} hums by ${mark(43)} water.` },
                  { id: 'cn-both', lead: 'Both', text: `It was cast beside the ${mark(44)}.` },
                  { id: 'cn-keen', lead: 'Keen', text: updated ? `The ${mark(42)} never dims.` : 'It never dims.' },
                ],
              },
            },
            { text: 'A cracked whistle', magicItem: { name: mark(44), properties: [] } },
            { text: `A rod, the ${mark(85)}`, itemId: 'cn-rod' },
            { text: 'A stave of wet oak', itemId: 'cn-rod' },
            { itemId: 'cn-rod', note: `It hums ${mark(86)}.` },
          ],
        },
        { id: marsh, ...(updated ? { replaces: ['cn-old-marsh'] } : {}), name: 'The marsh', playerView: { name: `The ${mark(62)} marsh` }, type: 'area' },
        ...(updated ? [{ id: 'cn-bog', replaces: ['cn-old-marsh'], name: 'The bog', type: 'area' }] : []),
        { id: 'cn-byre', name: 'The byre', type: 'location', parentId: marsh, gm: { text: { blocks: [{ id: 'cn-hay', p: 'Wet hay.' }] } } },
        { id: 'cn-mere', name: 'The mere', type: 'location' },
        { id: updated ? 'cn-market' : 'cn-old-market', ...(updated ? { replaces: ['cn-old-market'] } : {}), name: 'Stilt Market', type: 'location', encounterCheck: checkEvery(66), gm: { text: { blocks: [{ id: 'cn-planks', p: `Planks of ${mark(166)} creak.` }, { id: `cn-${idMark(165)}`, p: `The ${mark(165)} sleep below.` }] } } },
        // Two places in the market, once it has its id of now: the key of its map names one, and the pack hides the other.
        ...(updated
          ? [
              { id: `cn-${idMark(163)}`, name: `The ${mark(163)} cellar`, type: 'location', parentId: 'cn-market', key: `9${idMark(163)}`, hidden: true, offers: ['shop', 'lodging'] },
              { id: `cn-${idMark(159)}`, name: `The ${mark(159)} vault`, type: 'location', parentId: 'cn-market' },
              { id: 'cn-jetty', name: `The ${mark(164)} jetty`, type: 'location', parentId: 'cn-market', key: '2' },
              { id: 'cn-stall', name: 'The tool stall', type: 'location', parentId: 'cn-market', offers: ['shop', 'lodging'] },
              // Its id is plain: a character's own row keeps the id of a place where they stood.
              { id: 'cn-shed', name: `The ${mark(108)} shed`, type: 'location', parentId: 'cn-market', offers: ['shop'] },
              {
                id: `cn-${idMark(176)}`, name: `The ${mark(176)} loft`, type: 'location', parentId: 'cn-market',
                gm: {
                  text: {
                    blocks: [
                      { id: 'cn-ropes', p: `Ropes of ${mark(177)} hang here.` },
                      { id: `cn-${idMark(178)}`, p: `The ${mark(178)} crates are false.` },
                      { id: `cn-${idMark(179)}`, title: `The ${mark(179)} crew`, group: true, box: [{ p: `They wait for ${mark(179)}.` }] },
                    ],
                  },
                },
                rules: [
                  { id: 'cn-sway', name: 'Sway', text: `The floor sways by ${mark(89)}.` },
                  { id: `cn-${idMark(90)}`, name: `Fall ${mark(90)}`, text: `A fall of ${mark(90)}.` },
                ],
              },
            ]
          : []),
        { id: 'cn-cave', name: 'The cave', type: 'location', gm: { text: { blocks: [{ id: idMark(87), p: 'Bats hang here.' }, { id: 'cn-echo', p: `An echo says ${mark(88)}.` }] } } },
        { id: 'cn-tower', name: 'The Heron Tower', type: 'area' },
        ...(updated ? [{ id: 'cn-weir', name: `The ${mark(132)} weir`, type: 'location', gm: { text: { blocks: [{ id: 'cn-foam', p: `Foam of ${mark(133)} drifts by.` }] } } }] : []),
        { id: 'cn-floor', name: 'Lower floor', type: 'floor', parentId: 'cn-tower', vtt: { file: 'maps/lower.uvtt', gmPicture: { image: LABELS, grid: [0, 0, 100, 100] } } },
        { id: 'cn-hall', name: 'Lower hall', type: 'room', parentId: 'cn-floor' },
        { id: 'cn-store', name: 'Lower store', type: 'room', parentId: 'cn-floor' },
        ...DEEP_PLACES,
      ],
      routes: [
        ...DEEP_ROUTES,
        { id: updated ? 'cn-hatch' : 'cn-old-hatch', ...(updated ? { replaces: ['cn-old-hatch'] } : {}), from: hut, to: 'cn-mere', type: 'path', hidden: true, travel: travel(`Crawl ${mark(58)}`) },
        { id: 'cn-path', from: hut, to: 'cn-mere', type: 'path', travel: travel(`Path ${mark(59)}`) },
        { id: 'cn-lane', from: hut, to: 'cn-byre', type: 'path', travel: travel('Lane') },
        { id: 'cn-gate', from: 'cn-mere', to: 'cn-hall', type: 'path', toSquare: { x: 0, y: 0 }, travel: travel('Gate') },
        { id: `cn-guess-${idMark(52)}`, from: 'cn-hall', to: 'cn-store', type: 'secret', hidden: true, travel: travel('Behind a panel') },
      ],
      // The setting's money changer, and one more, with a place to store coins, that the pack keeps for the GM (#2266).
      ...(updated
        ? {
            rulesSets: [
              { id: 'cn-rules', name: 'Market rules', betweenAdventures: { coinChanging: true, checks: [{ id: 'cn-fog', name: `Fog over ${mark(173)}`, chance: { die: 'd6', on: [1] }, onHit: { tableId: `cn-${idMark(174)}` } }] }, settlement: { services: [{ id: 'cn-scales', name: 'The scales', kind: 'change' }] }, downtime: { storedPlaces: [{ name: 'The strongbox', kind: 'bank' }], lifestyles: [{ name: 'Reedward', rate: { heron: 1 } }] } },
              {
                id: 'cn-rules-kept', name: 'More market rules', extends: 'cn-rules', gmOnly: ['settlement', 'downtime', 'betweenAdventures'],
                betweenAdventures: { fullDayRest: { heal: '1d4', text: `Lie still by the ${mark(126)} fire.` } },
                settlement: { services: [{ id: `cn-${idMark(98)}`, name: `The ${mark(98)} scales`, kind: 'change' }] },
                downtime: { storedPlaces: [{ name: `The ${mark(97)} vault`, kind: 'bank' }], lifestyles: [{ name: `Way ${mark(118)}`, rate: { heron: 1 } }] },
              },
            ],
          }
        : {}),
      // The merchant of a stall in the market (#2257).
      ...(updated ? { shops: [{ id: 'cn-forge', name: 'The forge', locationId: 'cn-stall', trades: [{ id: 'cn-tools', name: 'Tools', goods: [{ itemId: 'cn-horn' }, { itemId: 'cn-glass', inStock: true, price: { heron: 0 } }, { itemId: 'cn-shell' }], makes: [{ id: 'cn-plain', name: 'Plain' }, { id: 'cn-odd', name: `Cast ${mark(167)}` }, { id: 'cn-brass', name: `Brass ${mark(107)}` }] }], services: INN_LINES }, { id: 'cn-hoard', name: `The ${mark(108)} hoard`, locationId: 'cn-shed', trades: [{ id: 'cn-odds', name: 'Odds', goods: [{ itemId: 'cn-horn' }] }] },{ id: 'cn-cellarer', name: 'The cellarer', locationId: `cn-${idMark(163)}`, services: [{ id: `cn-${idMark(101)}`, name: `Cot ${mark(101)}`, price: { heron: numberMark(101) }, innList: 'lodging' }] }, { id: 'cn-cask', name: 'The cask', locationId: `cn-${idMark(176)}`, services: CASK_LINES }] } : {}),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** The secrets of the later tickets, each kept again where it can be. Ends with the party on the labelled level, one group. */
export async function keepLaterSecrets({ world, registry, userOf, did, as, sweepHere }: SceneTools, run: SceneRun): Promise<void> {
  const { campaignId } = world;
  const gm: <I, T, O>(command: Parameters<typeof did<I, T, O>>[1], input: I) => Promise<O> = (command, input) => did(world.gm, command, input);
  const db = world.gm.db as unknown as Db;
  const packId = String(await gm(importPack, { pack: laterPack(false) }));
  run.laterPackId = packId;
  await gm(attachPack, { campaignId, packId });
  const placeRow = async (name: string, entryId: string, more: Record<string, unknown> = {}) =>
    must(await world.admin.from('places').insert({ campaign_id: campaignId, name, pack_id: packId, pack_entry_id: entryId, ...more }).select('id').single()).id as string;
  const goTo = async (placeId: string, name: string) => (await gm(setPlace, { campaignId, group: 1, name, placeId })).id!;
  const expedition = must(await world.admin.from('expeditions').select('id').eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).single()).id as string;

  // The byre, a row of it shown, in a marsh that the GM named for players, under an id that two places claim after the update.
  await placeRow('The marsh', 'cn-old-marsh', { players_name: 'The wet hollow' });
  const byre = await placeRow('The byre', 'cn-byre', { pack_parent_id: 'cn-old-marsh' });
  await goTo(byre, 'The byre');
  await gm(showBookRow, { campaignId, placeId: byre, group: 1, rowId: 'cn-hay' });

  // The hut: a row of its text, its rules, its ways, an old piece, and a magic item of each source, all by the ids of before.
  const hut = await placeRow('The Heron Hut', 'cn-hut');
  const first = await goTo(hut, 'The Heron Hut');
  await gm(showBookRow, { campaignId, placeId: hut, group: 1, rowId: 'cn-straw' });
  for (const [ruleId, opens] of [['cn-creak', [true]], ['cn-damp', [true, false]]] as const) for (const open of opens) await gm(setRuleEye, { campaignId, packId, entryId: 'cn-hut', ruleId, open });
  await gm(revealWay, { campaignId, packId, route: 'cn-old-hatch', label: 'The hatch', shown: true });
  const nail = (await gm(addPiece, { campaignId, placeId: hut, kind: 'description', text: `A ${mark(56)} lamp swings on a nail.` }))!;
  await gm(showPiece, { campaignId, row: { id: first }, piece: { id: nail } });
  const met = await gm(meetEncounter, { campaignId, placeId: hut, pieces: [{ npcId: 'cn-odo' }] });
  const horn = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'cn-horn').single()).id as string;
  const lineOf = async (name: string) => must(await world.admin.from('inventory_lines').select('id').eq('campaign_id', campaignId).eq('name', name).single()).id as string;
  const things = [
    { itemKey: '0:thing', name: 'A dented tin lamp', rows: ['cn-own', 'cn-both'] },
    { itemKey: 'held:cn-odo:holds-1', name: 'A grey splinter', rows: ['cn-splinter'] },
    { itemKey: tableKey('cn-shelf', 0, 0), name: 'A chipped blade', rows: ['cn-blade'] },
    { itemKey: `held:${String(met.id)}:1.0.thing.cn-shelf`, name: 'A reed flute', rows: ['cn-flute'] },
    { itemKey: 'held:cn-odo:cn-horn', entry: horn, rows: ['cn-ebb'] },
  ];
  for (const { itemKey, name, entry, rows } of things) {
    await gm(giveFind, { campaignId, to: world.wrenId, placeId: hut, things: [entry ? { libraryEntryId: entry, qty: 1 } : { name: name!, qty: 1 }], coins: {}, rows: itemKey.startsWith('table:') ? [] : [itemKey] });
    // No send names a table's row, so the GM ties that line to it with the show.
    const line = itemKey.startsWith('table:') ? { lineId: await lineOf(name!) } : {};
    for (const rowId of rows) await gm(showMagicRow, { campaignId, placeId: hut, itemKey, ...line, rowId });
  }
  // The other order: the row shown on the person's sheet while the thing is still theirs, and the thing sent after.
  const spoon = 'held:cn-odo:holds-3';
  await gm(showMagicRow, { campaignId, placeId: hut, itemKey: spoon, rowId: 'cn-spoon' });
  await gm(giveFind, { campaignId, to: world.wrenId, placeId: hut, things: [{ name: 'A bent spoon', qty: 1 }], coins: {}, rows: [spoon] });
  // An unidentified thing under the place's words for it: words with its true name, plain words, and its note sent as words.
  const rod = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'cn-rod').single()).id as string;
  const rev = Number(must(await world.admin.from('packs').select('content_rev').eq('id', packId).single()).content_rev);
  const looks = [['2:thing', `A rod, the ${mark(85)}`], ['3:thing', 'A stave of wet oak'], ['4:thing', `It hums ${mark(86)}.`]] as const;
  for (const [row, look] of looks) await gm(giveFind, { campaignId, to: world.wrenId, placeId: hut, things: [{ libraryEntryId: rod, look, qty: 1, from: { row, pack: packId, rev } }], coins: {}, rows: [row] });
  const rods = must(await world.playerA.db.from('inventory_lines').select('name').eq('campaign_id', campaignId).eq('source_entry_id', 'cn-rod')) as { name: string }[];
  expect(rods.map((l) => l.name).sort(), 'only the plain words are a look').toEqual(['A grey rod', 'A grey rod', 'A stave of wet oak']);

  run.places.push(byre, hut);
  // Each of the six reached its holder, under the thing's plain name: a line tied to no item would keep its secret for nothing.
  const reads = JSON.stringify(must(await world.playerA.db.rpc('magic_rows_shown', { campaign: campaignId })));
  for (const plain of ['The A dented tin lamp hums', 'A grey splinter hums', 'A chipped blade hums', 'A reed flute hums', 'Tin horn hums', 'A bent spoon hums']) expect(reads).toContain(plain);
  // The market's check, closed under the id of before.
  await gm(setCheckInForce, { campaignId, packId, entryId: 'cn-old-market', on: false });

  // The Update, then what the GM does under the ids of now: the hatch hidden, one more property shown by the lamp's line.
  await gm(updatePack, { packId, ownerUserId: world.gm.id, pack: laterPack(true) });
  await gm(revealWay, { campaignId, packId, route: 'cn-hatch', label: 'The hatch', shown: false });
  await gm(showMagicRow, { campaignId, lineId: await lineOf('A dented tin lamp'), rowId: 'cn-keen' });

  // A town opened by its first place; its own words and its other place stay closed.
  const market = await placeRow('Stilt Market', 'cn-old-market', { safety: 'safe' });
  run.town = await goTo(market, 'Stilt Market');
  await gm(addPiece, { campaignId, placeId: market, kind: 'description', text: `Stalls of ${mark(53)} on stilts.` });
  const eye = async (entry: TownPlaceRef, shown: boolean) => {
    const visit = (await loadGroupPlaces(db, campaignId, expedition))!.get(1)!;
    return (await gm(showTownPlace, { campaignId, place: visit.place!, entry, shown, visitId: shown ? visit.id : null })).townOpened;
  };
  await eye(SMITHY, false);
  expect(await eye(INN, true), 'the first place opens the town').toBe(true);
  // The stall's merchant: the stall open to players, one make open and one closed, and an item of the GM's own in the
  // closed one (#2257).
  run.shopTown = market;
  await eye({ key: 'place:cn-stall', name: 'The tool stall', group: 'shop' }, true);
  const forge = { campaignId, townId: market, shop: merchantShop('cn-forge'), trade: 'cn-tools' };
  await gm(showShopMake, { ...forge, make: 'cn-plain', shown: true });
  for (const shown of [true, false]) await gm(showShopMake, { ...forge, make: 'cn-odd', shown });
  await gm(addShopItem, { ...forge, make: 'cn-odd', add: { made: { name: `Bell ${mark(168)}` } } });
  const counter = await loadOpenShop(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key: 'place:cn-stall' });
  expect(counter?.shop?.trades[0]?.makes.map((make) => make.id), 'a player reads the open counter, so the sweep asks of a full one').toEqual(['cn-plain']);
  await gm(showTownKey, { campaignId, place: (await loadGroupPlaces(db, campaignId, expedition))!.get(1)!.place!, shown: true });
  // The town's map, its eye open: of its three pins a player reads the one of the place that the key names (#2250).
  const drawnFrom = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', MARKET_MAP.id).single()).id as string;
  const drawn = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The market, drawn', visibility: 'gm', map_entry_id: drawnFrom }).select('id').single()).id as string;
  must(await world.admin.from('places').update({ map_asset_id: drawn }).eq('id', market).select());
  await gm(shareMap, { campaignId, assetId: drawn, shown: true });
  const spots = must(await world.playerA.db.rpc('town_spots_for_players', { campaign: campaignId })) as { entry_key: string }[];
  expect(spots.map((spot) => spot.entry_key), 'a player reads one spot, so the sweep asks of a map with spots').toEqual(['place:cn-jetty']);
  // One paragraph of the town's own text opened, for everyone (#2244); the other stays shut.
  await gm(showBookRow, { campaignId, placeId: market, group: 1, rowId: 'cn-planks' });
  run.places.push(market);
  await sweepHere('the market');
  // The expedition ends there and the GM moves Ash to a place without a name: Ash's player alone learns it, and Wren's
  // reads that Ash is in the town. Then the end is undone, and the party goes on.
  await gm(endExpedition, { campaignId, expedition: (await loadScene(db, campaignId))!.expedition! });
  // Of that place a paragraph, a rule and a special line are open, and the rest is shut (#2247).
  const loft = await placeRow(`The ${mark(176)} loft`, `cn-${idMark(176)}`, { pack_parent_id: 'cn-market' });
  for (const rowId of ['cn-ropes', serviceRowId('cn-cask', 'cn-dregs')]) await gm(showBookRow, { campaignId, placeId: loft, group: 1, rowId });
  await gm(setRuleEye, { campaignId, packId, entryId: `cn-${idMark(176)}`, ruleId: `cn-${idMark(90)}`, open: false });
  await gm(moveInTown, { campaignId, who: [{ id: world.ashId, campaignId, ownerUserId: world.playerB.id }], to: `place:cn-${idMark(176)}` });
  // Wren goes to the stall and their player buys a thing there that nobody has identified, by its face (#2259).
  await gm(moveInTown, { campaignId, who: [{ id: world.wrenId, campaignId, ownerUserId: world.playerA.id }], to: 'place:cn-stall' });
  const stall = await loadOpenShop(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key: 'place:cn-stall' });
  const glass = stall?.shop?.trades[0]?.rows.find((row) => row.name === 'Dull glass');
  if (!glass?.price) throw new Error('The stall has no Dull glass with a price.');
  const sale = await did(world.playerA, buyInShop, { buyer: { id: world.wrenId, campaignId, ownerUserId: world.playerA.id }, key: 'place:cn-stall', trade: 'cn-tools', make: glass.make, ref: glass.ref, count: 1, price: glass.price });
  expect(sale.bought, 'Dull glass is bought').toBe(true);
  // Wren's player asks for what has no price there, the GM offers it, and it is ordered (#2261): a thing by its face, in a
  // make shut since; an item of the GM's own, taken out since; and a thing at a second shop, closed since.
  const orderAt = async (key: string, name: string, make = '') => {
    const row = (await loadOpenShop(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key }))?.shop?.trades.flatMap((trade) => trade.rows.map((r) => ({ ...r, trade: trade.id }))).find((r) => r.name === name && r.make === make);
    if (!row) throw new Error(`${key} has no ${name} for Wren.`);
    const buyer = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
    const id = await did(world.playerA, askInShop, { buyer, key, trade: row.trade, make, ref: row.ref, count: 1 });
    const ask = { id, campaignId, ownerUserId: world.playerA.id };
    await gm(answerShopAsk, { ask: { ...ask, version: 1 }, answer: { price: { heron: 1 }, days: 9 } });
    await did(world.playerA, orderShopAsk, { ask: { ...ask, version: 2 } });
  };
  await gm(showShopMake, { ...forge, make: 'cn-brass', shown: true });
  await orderAt('place:cn-stall', 'Dull shell', 'cn-brass');
  await gm(showShopMake, { ...forge, make: 'cn-brass', shown: false });
  const whistle = `Whistle ${mark(106)}`;
  const added = await gm(addShopItem, { ...forge, make: 'cn-plain', add: { made: { name: whistle } } });
  await orderAt('place:cn-stall', whistle, 'cn-plain');
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'shop.addItem', world.gm.id, { table: 'town_shop_marks', id: String(added) })), authorUserId: world.gm.id });
  const shed: TownPlaceRef = { key: 'place:cn-shed', name: 'The shed', group: 'shop' };
  await eye(shed, true);
  await gm(moveInTown, { campaignId, who: [{ id: world.wrenId, campaignId, ownerUserId: world.playerA.id }], to: shed.key });
  await orderAt(shed.key, 'Tin horn');
  await gm(moveInTown, { campaignId, who: [{ id: world.wrenId, campaignId, ownerUserId: world.playerA.id }], to: 'place:cn-stall' });
  await eye(shed, false);
  const read = await readSceneForPlayers(world.playerA.db as unknown as typeof db, campaignId);
  if (!read || read === 'refused') throw new Error("Wren's player could not read the Scene.");
  expect(read.value.town.orders.map((asked) => [asked.name, asked.state, asked.make, asked.at === null]).sort(), 'the three orders, without what is shut').toEqual([['Dull shell', 'order', null, false], ['Tin horn', 'order', null, true], [whistle, 'order', { id: 'cn-plain', name: 'Plain' }, false]]);
  // At the stall Wren's player asks in their own words, and orders what the GM makes, which players know by its look; and
  // buys, by an offer, a thing of that kind that the GM wrote into the shop (#2262).
  const buyer = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
  const unknown = (n: number, appearsAs: string) => ({ name: `Key of ${mark(n)}`, category: 'gear', weightCoin: 1, slots: null, stack: 1, details: { startsUnidentified: true, appearsAs, description: `It opens ${mark(n)}.` } });
  const worded = { id: await did(world.playerA, askInShop, { buyer, key: 'place:cn-stall', words: `A key for ${mark(144)}` }), campaignId, ownerUserId: world.playerA.id };
  await gm(answerShopAsk, { ask: { ...worded, version: 1 }, answer: { price: { heron: 1 }, days: 9, made: { libraryEntryId: null, ...unknown(145, 'Dull key') } } });
  await did(world.playerA, orderShopAsk, { ask: { ...worded, version: 2 } });
  await gm(addShopItem, { ...forge, make: 'cn-plain', add: { made: unknown(146, 'Bent key') } });
  const bent = (await loadOpenShop(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key: 'place:cn-stall' }))?.shop?.trades.flatMap((trade) => trade.rows.map((r) => ({ ...r, trade: trade.id }))).find((r) => r.name === 'Bent key');
  if (!bent) throw new Error('The stall has no Bent key.');
  const bentAsk = { id: await did(world.playerA, askInShop, { buyer, key: 'place:cn-stall', trade: bent.trade, make: bent.make, ref: bent.ref, count: 1 }), campaignId, ownerUserId: world.playerA.id };
  await gm(answerShopAsk, { ask: { ...bentAsk, version: 1 }, answer: { price: { heron: 0 }, days: 0 } });
  expect((await did(world.playerA, buyInShop, { ask: bentAsk.id, buyer, price: { heron: 0 } })).bought, 'the bent key is bought').toBe(true);
  // Wren's player offers two things to the stall, and the GM names a price for each: one stays open, the other is sold (#2263).
  const coil = must(await world.admin.from('library_entries').select('id, name').eq('pack_id', packId).eq('pack_entry_id', 'cn-coil').single());
  const pocket: CarrierRef = { campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false };
  for (const [item, price] of [
    [{ libraryEntryId: String(coil.id), name: String(coil.name) }, numberMark(154)],
    [{ libraryEntryId: null, name: 'Odd stone' }, numberMark(155)],
  ] as const) {
    const line = await gm(addItem, { carrier: pocket, item: { ...item, category: 'gear', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
    const asked = { id: await did(world.playerA, askSale, { seller: buyer, key: 'place:cn-stall', lineId: line.id, count: 1 }), campaignId, ownerUserId: world.playerA.id, version: 1 };
    await gm(answerSale, { ask: asked, price: { heron: price } });
    if (item.libraryEntryId === null) expect((await did(world.playerA, sellInShop, { ask: asked.id, seller: buyer, price: { heron: price } })).sold, 'the stone is sold').toBe(true);
  }
  // Those coins would pay Wren's nights here: the GM takes them out again.
  await gm(removeCoin, { from: pocket, coins: { heron: numberMark(155) } });
  const selling = (await loadShopSale(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key: 'place:cn-stall' }))?.shop;
  expect([selling?.asks.map((a) => [a.name, a.state]), selling?.rows.find((r) => r.name === 'Dull coil')?.prices], 'the coil is offered by its look').toEqual([[['Dull coil', 'offer']], null]);
  // The open money changer answers that player, so the sweep asks beside a full answer; the kept one does not (#2266).
  const changer = async (key: string) => (await loadMoneyChanger(world.playerA.db as unknown as typeof db, { campaignId, who: world.wrenId, key }))?.changer?.name ?? null;
  expect([await changer('service:cn-scales'), await changer(KEPT_CHANGER)], 'the money changers').toEqual(['The scales', null]);
  // The stall takes guests too: Wren's player takes the open room by the day and eats (#2269).
  const wren = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
  await gm(addCoin, { to: { campaignId, actorId: wren.id, locationId: null, ownerUserId: wren.ownerUserId, archived: false }, coins: { heron: 1 } });
  const inn = (await loadOpenInn(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id, key: 'place:cn-stall' }))?.inn;
  expect([inn?.rooms.length, inn?.food.length], 'the shut room is not there').toEqual([2, 1]);
  const guest = (row: { ref: string }) => ({ buyer: wren, key: 'place:cn-stall', ref: row.ref, price: { heron: 1 } });
  expect((await did(world.playerA, takeRoom, { ...guest(inn!.rooms[0]!), pay: 'byDay' as const })).bought, 'the room is taken').toBe(true);
  expect((await did(world.playerA, buyAtInn, { ...guest(inn!.food[0]!), count: 1 })).bought, 'the dish is paid').toBe(true);
  // Then the room for two, which Wren shares with Ash, who is in the town but not at the stall (#2270).
  const dorm = await did(world.playerA, takeRoom, { ...guest(inn!.rooms[1]!), pay: 'byDay' as const });
  if (!dorm.bought) throw new Error(dorm.message);
  expect(await did(world.playerA, shareRoom, { payer: wren, roomId: dorm.roomId, sharerIds: [world.ashId] }), 'the room is shared').not.toBeNull();
  // Both store coins in that town, and Wren's wait for the GM; a coin's own name is the secret, as after an Update of the
  // pack that dropped it (#2268). Each player's read of the store opens, so the sweep asks beside a full answer.
  const store = (actor_id: string, n: number) => ({ campaign_id: campaignId, actor_id, town_id: market, coin: `bit ${mark(n)}`, count: 5, count_left: 5, stored_seconds: 0 });
  must(await world.admin.from('town_deposits').insert([store(world.wrenId, 129), store(world.ashId, 131)]).select('id'));
  must(await world.admin.from('town_coin_asks').insert({ campaign_id: campaignId, actor_id: world.wrenId, town_id: market, coin: `bit ${mark(130)}`, count: 2, asked_seconds: 0 }).select('id'));
  const storedOf = async (person: typeof world.playerA, who: string) => {
    const read = (await loadStoredCoins(person.db as unknown as typeof db, { campaignId, who, key: 'service:cn-scales' }))?.store;
    return read ? [Object.keys(read.coins), read.request?.coin ?? null] : null;
  };
  expect([await storedOf(world.playerA, world.wrenId), await storedOf(world.playerB, world.ashId)], 'each store').toEqual([[[`bit ${mark(129)}`], `bit ${mark(130)}`], [[`bit ${mark(131)}`], null]]);
  // A line there sells a thing, and Ash's player pays for a service where Ash is (#2264).
  const ash = { id: world.ashId, campaignId, ownerUserId: world.playerB.id };
  const linesOf = async (person: typeof world.playerA, who: string, key: string) => (await loadOpenServices(person.db as unknown as typeof db, { campaignId, who, key }))?.services?.rows ?? [];
  const [horns, dregs] = [await linesOf(world.playerA, wren.id, 'place:cn-stall'), await linesOf(world.playerB, ash.id, LOFT_KEY)];
  expect([horns.length, dregs.length], 'the hidden lines are not there, and the open ones are').toEqual([2, 2]);
  for (const who of [wren, ash]) await gm(addCoin, { to: { campaignId, actorId: who.id, locationId: null, ownerUserId: who.ownerUserId, archived: false }, coins: { heron: 1 } });
  expect((await did(world.playerA, buyInShop, { buyer: wren, key: 'place:cn-stall', service: horns[0]!.ref, count: 1, price: { heron: 1 } })).bought, 'the horn is bought').toBe(true);
  expect((await did(world.playerB, payForService, { buyer: ash, key: LOFT_KEY, ref: serviceRowId('cn-cask', 'cn-tallow'), count: 1, price: { heron: 1 } })).bought, 'the service is paid').toBe(true);
  // Wren's player asks for two services there in words, and the GM names a price for each: one stays open, the other is paid
  // with just those coins (#2680).
  for (const [words, price] of [[mark(160), numberMark(161)], ['A song about eels', numberMark(162)]] as const) {
    const asked = { id: await did(world.playerA, askForService, { buyer: wren, key: 'place:cn-stall', words }), campaignId, ownerUserId: world.playerA.id, version: 1 };
    await gm(answerServiceAsk, { ask: asked, price: { heron: price } });
    if (words === mark(160)) continue;
    await gm(addCoin, { to: { campaignId, actorId: wren.id, locationId: null, ownerUserId: wren.ownerUserId, archived: false }, coins: { heron: price } });
    expect((await did(world.playerA, payForService, { ask: asked.id, buyer: wren, price: { heron: price } })).bought, 'the song is paid').toBe(true);
  }
  expect((await loadOpenServices(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id, key: 'place:cn-stall' }))?.services?.asks.map((a) => a.state), 'one ask is open').toEqual(['offer']);
  // Wren leaves two things at the service that works on an item (#2265): the glass, whose words the GM writes before its
  // day; and the horn, whose words the GM changes, and which comes back with the last ones.
  await gm(addCoin, { to: { campaignId, actorId: wren.id, locationId: null, ownerUserId: wren.ownerUserId, archived: false }, coins: { heron: 2 } });
  const carried = must(await world.admin.from('inventory_lines').select('id, name, appears_as').eq('actor_id', wren.id)) as { id: string; name: string; appears_as: string | null }[];
  const left = async (what: (line: (typeof carried)[number]) => boolean) => {
    const done = await did(world.playerA, leaveItem, { buyer: wren, key: 'place:cn-stall', ref: horns.find((row) => row.onItem)!.ref, price: { heron: 1 }, line: { id: carried.find(what)!.id } });
    if (!done.bought) throw new Error(done.message);
    return { id: done.leftId, campaignId, ownerUserId: wren.ownerUserId };
  };
  await gm(setReady, { item: await left((line) => line.appears_as === 'Dull glass' || line.name === 'Dull glass'), days: 3, answer: `It says ${mark(122)}.` });
  const comesBack = await left((line) => line.name === 'Tin horn');
  await gm(setReady, { item: comesBack, days: 9, answer: `It says ${mark(125)}.` });
  await gm(setReady, { item: comesBack, days: 0, answer: `It says ${mark(123)}.` });
  await did(world.playerA, collectLeftItem, { item: comesBack });
  expect((await loadLeftItems(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id }))?.map((item) => item.answer), 'the one that waits').toEqual([null]);
  // A fight at the stall that Ash is not in (#2278): the words shown for it, its answer and its XP are Wren's player's alone,
  // and who fights is the GM's.
  const lamps = await gm(recordCheck, { campaignId, record: { checkKey: `town:${market}:cn-lamps`, name: 'Lamps out', source: 'location', outcome: 'hit', modifiers: [], secret: true } });
  await gm(queueEncounter, { campaignId, result: lamps, who: [wren.id] });
  await gm(showCheckWords, { campaignId, resultId: lamps.id, words: `Knives and ${mark(169)}` });
  const seen = await gm(recordCheck, { campaignId, record: { checkKey: `town:${market}:cn-fog`, name: `Fog by ${mark(175)}`, source: 'location', outcome: 'hit', modifiers: [], secret: true } });
  await gm(queueEncounter, { campaignId, result: seen, who: [wren.id] });
  await gm(revealCheck, { campaignId, result: seen });
  const brawl = await gm(meetEncounter, { campaignId, placeId: market, pieces: [{ statBlockId: `cn-${idMark(172)}`, count: 2 }], who: [wren.id] });
  await gm(answerSurprise, { campaignId, encounterId: brawl.id, run: 1, otherName: `Thief ${mark(170)}`, answer: 'others' });
  await gm(addToPartyXp, { campaignId, source: 'other', amount: 5, what: `Thief ${mark(171)}`, from: { kind: ENCOUNTER_FROM, ref: brawl.id } });
  await sweepHere('the market, each on their own');
  // Wren's player picks the one way of living that they read; the kept one is not there (#2275).
  const ways = (await loadLifestyles(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id }))?.living?.ways ?? [];
  expect(ways.map((way) => way.name), 'the ways of living').toEqual(['Reedward']);
  must(await world.admin.from('lifestyle_picks').insert({ campaign_id: campaignId, actor_id: wren.id, way: ways[0]!.ref, name: `Picked ${mark(119)}`, picked_seconds: 0 }).select('id').single());
  // Wren has a room and could go to rest, and the full day that the pack keeps is not there; then they are in one that ends
  // far from now, and an earlier one gave them something (#2273).
  const open = await loadRest(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id });
  expect([open?.rest?.sleepEnds != null, open?.rest?.fullDay], 'a sleep alone').toEqual([true, null]);
  const { town_id } = must(await world.admin.from('town_rooms').select('town_id').eq('actor_id', wren.id).is('ended_by', null).eq('undone', false).single());
  const inTown = { campaign_id: campaignId, actor_id: wren.id, town_id };
  const restId = must(await world.admin.from('town_rests').insert({ ...inTown, kind: 'day', began_seconds: 0, ends_seconds: numberMark(128) }).select('id').single()).id as string;
  must(await world.admin.from('town_rest_gains').insert({ ...inTown, rest_id: restId, at_seconds: 0, what: 'day', heal: `1d4 ${mark(127)}` }).select('id').single());
  // Wren, wounded, heals by one night there, and another waits (#2274).
  must(await world.admin.from('actors').update({ hp_current: 1, hp_max: 90 }).eq('id', wren.id).select('id').single());
  const nightThere = async (n: number) => must(await world.admin.from('town_rest_gains').insert({ ...inTown, rest_id: restId, at_seconds: n, what: 'night', heal: `1d4 ${mark(n)}` }).select('id').single()).id as string;
  expect((await did(world.playerA, healInTown, { guest: wren, rolls: { [await nightThere(135)]: 2 } })).done, 'Wren healed').toBe(true);
  await nightThere(134);
  expect((await loadWaking(world.playerA.db as unknown as typeof db, { campaignId, who: wren.id }))?.waking?.heals.length, 'the night and the day that wait').toBe(2);
  // Wren left the first room behind once, and kept it for a long time (#2272).
  const kept = must(await world.admin.from('town_rooms').select('id').eq('actor_id', wren.id).eq('town_id', town_id).not('ended_by', 'is', null).limit(1).single()).id as string;
  const about = { ...inTown, expedition_id: expedition, room_id: kept, left_seconds: 0 };
  const question = must(await world.admin.from('town_leavings').insert(about).select('id').single()).id as string;
  must(await world.admin.from('town_leavings').insert({ ...about, answers: question, nights: 9, until_seconds: numberMark(137), paid: { [`bit ${mark(136)}`]: 9 } }).select('id'));
  // A day on, the purse is empty: that room's night is due, its name in the notice and in a line of Wren's player's and the
  // GM's own (#2271). Then the clock is put back.
  const clock = (await loadScene(db, campaignId))!.clock!;
  await gm(advanceTimeBy, { campaignId, clock, seconds: 86_400 });
  expect((await loadNightsDue(world.playerA.db as unknown as typeof db, campaignId))?.map((night) => night.name), 'the night is due').toEqual([`Dorm ${mark(115)}`]);
  const due = must(await world.admin.from('lifestyle_days').select('*').eq('campaign_id', campaignId).eq('what', 'due').single());
  must(await world.admin.from('lifestyle_days').insert({ ...due, id: crypto.randomUUID(), name: `Day ${mark(120)}`, at_seconds: due.at_seconds + 1 }).select('id').single());
  expect((await loadDaysDue(world.playerA.db as unknown as typeof db, campaignId))?.map((day) => day.name), 'the latest day is due').toEqual([`Day ${mark(120)}`]);
  await sweepHere('the market, after a dawn');
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'time.advanceBy', world.gm.id, { table: 'campaign_clocks', id: clock.id })), authorUserId: world.gm.id });

  // The next expedition leaves with Wren alone (#2254): Ash's player reads neither where to nor what is shown there. Then
  // the show and the start are undone.
  const weir = await placeRow(`The ${mark(132)} weir`, 'cn-weir');
  const without = await gm(startExpedition, { campaignId, mode: 'wilderness', placeId: weir, who: [world.wrenId] });
  // The room that Ash shares waits for its payer's answer, and Ash's player reads no question (#2272).
  const leftBy = async (person: typeof world.playerA) => (await loadRoomsLeft(person.db as unknown as typeof db, campaignId))?.map((q) => q.name);
  expect([await leftBy(world.playerA), await leftBy(world.playerB)], 'the question').toEqual([[`Dorm ${mark(115)}`], []]);
  const foam = await gm(showBookRow, { campaignId, placeId: weir, group: 1, rowId: 'cn-foam' });
  // The checks of that trip (#2683): one that waits for a dawn in a town, an open one, and the GM's note on it.
  const checked = (n: number, secret: boolean) => gm(recordCheck, { campaignId, record: { checkKey: 'gm:listen', name: `Ears for ${mark(n)}`, source: 'gm', outcome: 'miss', modifiers: [], secret } });
  const secretly = await checked(156, true);
  const heard = await checked(157, false);
  await gm(addNote, { campaignId, text: `It was ${mark(158)}.`, annotatesEventId: String(await latestChange(db, campaignId, 'check.record', world.gm.id, { table: 'check_results', id: heard.id })) });
  await sweepHere('the weir, without Ash');
  // The secret one is taken back, so the dawns to come don't open it; the open one stays, and the start's Undo gives Ash nothing.
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'check.record', world.gm.id, { table: 'check_results', id: secretly.id })), authorUserId: world.gm.id });
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'place.showRow', world.gm.id, { table: 'place_row_shows', id: foam! })), authorUserId: world.gm.id });
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'expedition.start', world.gm.id, { table: 'expeditions', id: without.id })), authorUserId: world.gm.id });
  // Fast travel, again without Ash (#2255): to a place, and on to one with a name for players, which Wren then suggests.
  const byRoad = { pack_id: null, pack_entry_id: null };
  const ford = await placeRow(`The ${mark(142)} ford`, '', byRoad);
  const kiln = await placeRow(`The ${mark(143)} kiln`, '', { ...byRoad, players_name: 'The old kiln' });
  const fast = await gm(fastTravel, { campaignId, mode: 'wilderness', placeId: ford, travelSeconds: 0, who: [world.wrenId] });
  const there = await goTo(kiln, '');
  const wrenPlays: CharacterRef = { id: world.wrenId, campaignId, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false };
  const asked = await did(world.playerA, sendSceneSuggestion, { character: wrenPlays, what: { kind: 'travel', place: kiln } });
  await sweepHere('the kiln, without Ash');
  await did(world.playerA, undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'sceneSuggestion.send', world.playerA.id, { table: 'scene_suggestions', id: asked })), authorUserId: world.playerA.id });
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'place.set', world.gm.id, { table: 'group_places', id: there })), authorUserId: world.gm.id });
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'expedition.fastTravel', world.gm.id, { table: 'expeditions', id: fast.id })), authorUserId: world.gm.id });
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'expedition.end', world.gm.id, { table: 'expeditions', id: expedition })), authorUserId: world.gm.id });

  // The expedition ends at a place a day away whose name the GM keeps (#2251), and is taken back too.
  const ferry = await placeRow(`The ${mark(92)} ferry`, 'cn-ferry', { players_name: 'The old ferry', settlement: { size: `${mark(150)} village` } });
  await gm(endExpeditionAt, { campaignId, expedition: (await loadScene(db, campaignId))!.expedition!, placeId: ferry, transitSeconds: 86_400 });
  await sweepHere('the end at the ferry');
  await gm(undoChange, { campaignId, eventId: String(await latestChange(db, campaignId, 'expedition.endAt', world.gm.id, { table: 'expeditions', id: expedition })), authorUserId: world.gm.id });

  // The party walks in there instead: an arrival, with the copy of the town's art (#2252).
  await gm(addPackPicture, { packId, ownerUserId: world.gm.id, mapId: FERRY_ART, type: 'art', image: new Blob(['lamps'], { type: 'image/png' }) });
  await goTo(ferry, 'The old ferry');
  const scene = (await world.gm.db.rpc('scene_for_gm' as never, { campaign: campaignId } as never)).data as { parts: Record<string, unknown> } | null;
  const arrivalId = gmSceneOf(scene!).town!.arrival!.id;
  const artCopy = await gm(addPictureCopy, { campaignId, image: new Blob(['lamps for players'], { type: 'image/png' }) });
  await gm(addArrivalPicture, { campaignId, arrivalId, copyId: artCopy });
  const small = (await world.playerA.db.rpc('scene_now_for_players', { campaign: campaignId })).data as { parts: { town: { arrival: unknown[] } } } | null;
  expect(small!.parts.town.arrival, 'the arrival as a player has it').toEqual([{ id: arrivalId, name: 'The old ferry', region: null, size: 'village', picture: artCopy }]);
  await sweepHere('the arrival at the ferry');

  // Back at the hut, and Ash sets off alone there: the new group's rows stand on the old group's visits.
  await goTo(hut, 'The Heron Hut');
  const two = Number(await did(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));
  await sweepHere('the hut, split');
  const stands = must(await world.admin.from('place_row_shows').select('stands_on').eq('campaign_id', campaignId).eq('place_id', hut).eq('group_number', two).single()).stands_on as string[];
  expect(stands, "the split group's row stands on the first visit").toContain(first);
  run.rows.set(first, 50);
  await gm(joinUp, { campaignId, together: true, from: two, into: 1 });

  // Two lines of a place read ahead: one shown by an arrival that is then undone, one that waits.
  const ahead = (rowId: string) => ({ campaignId, packId, entryId: 'cn-cave', group: 1, rowId });
  await gm(readyBookRow, ahead('cn-echo'));
  const came = await goTo(await placeRow('The cave', 'cn-cave'), 'The cave');
  const echo = JSON.stringify(must(await world.playerA.db.rpc('scene_place_rows', { campaign: campaignId })));
  expect(echo, 'the arrival shows the line').toContain(mark(88));
  const back = await undoLatest(registry, db, await userOf(world.gm), campaignId, 'place.set', { table: 'group_places', id: came });
  expect(back.kind === 'undone' && back.result.ok, 'the arrival was undone').toBe(true);
  await gm(readyBookRow, ahead(idMark(87)));
  await sweepHere('the hut, lines waiting at the cave');

  // A level whose map has the names of its rooms on it, and a hidden way that may be any of its doors'.
  const map = must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: `Lower floor, with ${mark(57)}`, visibility: 'gm' }).select('id').single()).id as string;
  const floor = await placeRow('Lower floor', 'cn-floor', { map_asset_id: map });
  await goTo(floor, 'Lower floor');
  const refused = await as(world.gm, shareMap, { campaignId, assetId: map, shown: true });
  expect(refused.ok ? 'shown' : refused.message, 'the labelled map stays the GM’s').toContain('the pack keeps it for the GM');
  const gridId = (await gm(addLevelGrid, { campaignId, placeId: floor, assetId: map, ...SIZE, walls: WALLS, doors: [STORE_DOOR, CISTERN_DOOR] })).id;
  run.laterGridId = gridId;
  const dungeon = await loadBigMapLevels(db, campaignId, { pack: { packId, entryId: 'cn-floor' } });
  if (!dungeon || dungeon === 'none') throw new Error("the lower floor's doors were not read");
  for (const doors of doorsToSend(campaignId, dungeon)) await gm(sendDoors, doors);
  const sent = must(await world.admin.from('level_door_ties').select('ties, shape').eq('grid_id', gridId).single()) as { ties: { guess?: boolean }[]; shape: string };
  expect(sent.ties.map((tie) => tie.guess), 'the way may be either door').toEqual([true, true]);
  run.rows.set(sent.shape, 51);
  await gm(placeParty, { campaignId, group: 1, gridId, at: [0, 0] });
  await gm(stepParty, { campaignId, group: 1, gridId, path: HALL_AND_STORE, sight: { doors: [0, 1], rooms: [] } });
  run.deepGridId = await keepDeepSecrets(world, packId, gm);
  await sweepHere('the lower floor');
  for (const person of [world.playerA, world.playerB]) expect(await loadLevelForPlayers(person.db as unknown as Db, gridId), 'no door of the lower floor').toMatchObject({ doors: [], looks: [] });
}
