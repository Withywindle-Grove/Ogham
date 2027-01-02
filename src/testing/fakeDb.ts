// An in-memory stand-in for Supabase, for click-through smoke tests of the screens.
// It answers only the calls the sign-in and campaign screens make, and mimics the database's
// behaviour for them. The real access rules are checked separately in supabase/tests.
import { RETIRED, STALE, STALE_CODE, type UndoKinds } from '../core/commands.ts';
import { isJoin } from '../core/undo.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { isRumoursTable as rumoursTable } from '../modules/library/rumours.ts';
import { joinsAtOnce, partyLowest, startLevelFixedOf, startLevelLimit, startLevelOf } from '../core/campaignSettings.ts';
import type { Db } from '../core/supabase.ts';
import { splitPackPicturePath } from '../core/files.ts';
import { gmReferenceForPlayers, panelOpenToPlayers, PATRON_GM_FIELDS, playerFacingEntry, type EntryKind } from '../modules/library/packFile.ts';
import { routeWays } from '../modules/library/routes.ts';
import { stockDefault } from '../modules/requests/shopStock.ts';
import { levelsDone, levelsOwed } from '../modules/characters/earlierLevels.ts';
import { DETAILS_KEY, detailsOf } from '../modules/characters/kindredTables.ts';
import { hiddenFacts } from '../modules/inventory/hiddenFacts.ts';
import { faceCategory } from '../modules/inventory/playerFace.ts';
import { figuresWithBonus } from '../modules/inventory/lineItem.ts';
import { weatherIconWord } from '../modules/expedition/modes.ts';
import { placeTypeOf } from '../modules/expedition/placeTree.ts';
import { oldIdsByEntry } from '../modules/library/renamedChoices.ts';
import { mayReadAsset, mayReadAssetRow, type AssetReader } from './fakeDb/assets.ts';
import { mapTitles } from './fakeDb/mapTitles.ts';
import { mapWays } from './fakeDb/mapWays.ts';
import { beenThere, carryBookRows, putBookRowsAside, rowMoment, liveShows, waitingAhead, placeInTown, rowWords, shownBookRows, townRows, specialLine, locationNow, oneLevelUnder, placeClaims } from './fakeDb/bookRowShows.ts';
import { isRowKey, isRowUnits, unitsRefusal, type Asked } from './fakeDb/treasure.ts';
import { keepSendPlace, liveMark, liveNotes, OWN_ROW_TABLES, ownRowReadable, readsSend, sendPlaces } from './fakeDb/playerMarks.ts';
import { addedNotes, markThatStands, playerAdds, putAwayUpTo, takeBackAnswer, takenBack } from './fakeDb/addedNotes.ts';
import { dungeonDoors, DUNGEON_DOOR_TABLES } from './fakeDb/dungeonDoors.ts';
import { levelDrawings } from './fakeDb/levelDrawings.ts';
import { timerRpcs } from './fakeDb/timers.ts';
import { moneyChangers } from './fakeDb/moneyChanger.ts';
import { storedCoins } from './fakeDb/storedCoins.ts';
import { townShops } from './fakeDb/townShops.ts';
import { townArrival } from './fakeDb/townArrival.ts';
import { betweenAdventuresForPlayers, checksLeak, gmTownEncounters, isTownCheck } from './fakeDb/townChecks.ts';
import { SCENE_VOTE_TABLES, sceneVoteReadable, sceneVoteReaders, sceneVoteRpcs, sceneVoteUndoRefusal } from './fakeDb/sceneVotes.ts';
import { callerOf, endSceneSuggestions, givenBack, SCENE_SUGGESTION_TABLES, sceneSuggestionLine, sceneSuggestionReadable, sceneSuggestionRpcs, sceneSuggestionUndoRefusal, suggestionsKnowTowns, type Ending } from './fakeDb/sceneSuggestions.ts';
import { playerRemoval } from './fakeDb/removePlayer.ts';
import { startingCoin } from './fakeDb/startingCoin.ts';
import { characterSwitchReadable, characterSwitchRpcs, characterSwitchUndoRefusal, endSwitchOfCharacter, switchAtTripEnd, switchGivenBack, switchRefusedOnTrip, type ChangeSwitchRow } from './fakeDb/characterSwitches.ts';
import { entryInPlay, entryByOldId } from './fakeDb/entriesInPlay.ts';
import { patronPickIn } from './fakeDb/patronPick.ts';
import { checkWords, lineWords, statusWords } from './fakeDb/lineWords.ts';
import { explorationRpcs } from './fakeDb/exploration.ts';
import { groupVisits } from './fakeDb/groupRecord.ts';
import { oldPieces, visitReads } from './fakeDb/oldPieces.ts';
import { townNames } from './fakeDb/townNames.ts';
import { townSpots } from './fakeDb/townSpots.ts';
import { dawnResults, levelPhase, trailUntil } from './fakeDb/townReturn.ts';
import { moveUndoRefusal, settlementReadable, staysBehind, townWhere } from './fakeDb/townWhere.ts';
import { playsIn, watchersOf, watchOf } from './fakeDb/watchers.ts';
import { rowsAhead } from './fakeDb/rowsAhead.ts';
import { placeReads, toldPieceKind } from './fakeDb/placeReads.ts';
import { groupNightRpcs, isNightResult, nightUndoRefusal, riskStands } from './fakeDb/groupNights.ts';
import { harmSteps, ruleHitRpcs } from './fakeDb/ruleHits.ts';
import { TRAP_TABLES, trapRpcs, trapStatesPart, trapUndoRefusal } from './fakeDb/traps.ts';
import { groupPlanRpcs } from './fakeDb/groupPlans.ts';
import { checkNameForPlayers, foesForPlayers, mentorName, otherSideForPlayers, rowTextForPlayers } from './fakeDb/personNames.ts';
import { endHookRefusal, keepSendGiver, SENT_HOOK_TABLES, sentHookRowReadable } from './fakeDb/sentHooks.ts';
import { itemTable } from './fakeDb/itemTable.ts';
import { MAGIC_TABLES, magicItemRows, magicRowAsked, magicRowsShown, placeWordsRead, tieMagicSplit, tieSentMagic, withMagicNames } from './fakeDb/magicRows.ts';
import { writeDownSent } from './fakeDb/magicSends.ts';
import { underFoundLook } from './fakeDb/foundLook.ts';
import { carryPictures, copyReady, entryPicture, gmImagesOf, livePicture, livePutAway, PICTURE_TABLES, pictureShownIn, putPicturesAside, shownPictures, type PictureAsked } from './fakeDb/pictureShows.ts';
import { backFromStack, chargesHiddenIn, copyItemDetails, isObject, itemFaceData, keepTrueCategory, keptTrueCategories, lateParts, libraryFaces, madeLine, setsInForce, startsUnidentified, unidentifiedCategories } from './fakeDb/inventory.ts';
import { eventReadable, hiddenTrap, inGroupThen, keepTrapRow, noteReadable, openedByDowntime, trapAnswerName } from './fakeDb/eventsRead.ts';
import { oldIdsIn, oneHiddenLabels, playerFacingIn, replacesOf } from './fakeDb/library.ts';
import { patchesByItem } from './fakeDb/patchesByItem.ts';
import { holdsMark, linksOpenToPlayers, linkTargets, markedDeep, plainText, playerLinkMarks, playerLinkText, playerMarkedData } from './fakeDb/playerLinks.ts';
import { clearSendBackNote, withoutSendBackNote } from './fakeDb/sendBackNote.ts';
import { withLoadWords } from './fakeDb/loadWords.ts';
import { packRefused } from './fakeDb/packLimits.ts';
import { overSize } from './fakeDb/sizeLimits.ts';
import { asksFollow } from './fakeDb/townNamesFollow.ts';
import { cardInScene, fightLine, pickedFor, readersOfHit, readersOfPartyXp, resultUntold } from './fakeDb/townFight.ts';
import { boughtStays, buyRpc, isOwnTrade, isPayment, paid, paymentUndoRefusal } from './fakeDb/payment.ts';
import { roomReadable, townInn } from './fakeDb/townInn.ts';
import { shareLineReaders, shareReadable } from './fakeDb/townShare.ts';
import { townLeaving, type TownLeaving } from './fakeDb/townLeaving.ts';
import { townLeftItems } from './fakeDb/townLeftItems.ts';
import { askUndoRefusal, isTownRequest, townOrders, townRequestReadable } from './fakeDb/townOrders.ts';
import { townServiceAsks } from './fakeDb/townServiceAsks.ts';
import { saleUndoRefusal, townSell } from './fakeDb/townSell.ts';
import { lifestylesIn, townLifestyle } from './fakeDb/townLifestyle.ts';
import { townHeal } from './fakeDb/townHeal.ts';
import { townRest, type TownRest } from './fakeDb/townRest.ts';
import { townNights, type LineAs } from './fakeDb/townNights.ts';
import { townServices } from './fakeDb/townServices.ts';
import { timeExtraOf, timeUnits, turnsPerHourOf } from '../modules/expedition/clock.ts';
import { characterDeath, deadReceiver } from './fakeDb/characterDies.ts';
import { marksOn, modifiersHidden, modifiersMoved, thingMarks, withModifiers, writesMarks } from './fakeDb/thingMarks.ts';
import { bookParts, bookRowReadable, spellBooksIn } from './fakeDb/spellBooks.ts';
import { castStatusesIn } from './fakeDb/castStatuses.ts';
import { endAtDawn } from './fakeDb/untilDawn.ts';
import { weatherStepsIn } from './fakeDb/weatherSteps.ts';
import { copySpellIn } from './fakeDb/copySpell.ts';
import { pickOwedIn } from './fakeDb/pickOwed.ts';
import { movePointsIn, takesPointsBack } from './fakeDb/movePoints.ts';
import { mayReadPackFile } from './fakeDb/packFiles.ts';

type Row = Record<string, unknown>;

/** Like private.growth_fits (#2569): one level's growth is a list of one text, 1 to 200 letters. */
const growthFits = (growth: unknown): boolean => Array.isArray(growth) && growth.length === 1 && typeof growth[0] === 'string' && growth[0].trim().length > 0 && growth[0].trim().length <= 200;

/** Like private.with_growth (#2569): the fields with one more growth after those they hold, every other detail kept. */
const withGrowth = (fields: unknown, [growth]: [string]): Row => {
  const kept = ((fields as Row | null)?.[DETAILS_KEY] ?? { tables: {} }) as Row;
  return { ...((fields ?? {}) as Row), [DETAILS_KEY]: { ...kept, growth: [...(detailsOf(fields).growth ?? []), growth.trim()] } };
};

/** The most rows one read sends, like the database's max_rows (supabase/config.toml). */
const MAX_ROWS = 1000;

/**
 * Like the database's undo lists (public.undoable_makings, public.undoable_deletions): the app registry's (LW5), made at
 * the first Undo or the first join check (`joinDone`), not when this file loads (a test that watches the registries made
 * sees only its own until then).
 */
let undoLists: UndoKinds | null = null;
const undoListsNow = () => (undoLists ??= createAppRegistry().undoKinds());

// Like the database (fm-1): the travel commands whose lines are their group's.
const TRAVEL_GROUP_LINES = ['travel.dayStart', 'travel.move', 'travel.setBudget', 'travel.forceMarch', 'travel.spendDay'];
type Result = { data: unknown; error: { message: string; code?: string } | null };

/** What postgrest answers for a request whose signal was aborted before it went: nothing sent, nothing changed. */
const ABORTED: Result = { data: null, error: { message: 'AbortError: This operation was aborted' } };

/** The code every fake sign-in email "contains". */
export const FAKE_EMAIL_CODE = '246810';

export interface FakeWorld {
  db: Db;
  tables: Record<
    | 'profiles'
    | 'campaigns'
    | 'members'
    | 'actors'
    | 'character_alignments'
    | 'companies'
    | 'invites'
    | 'field_definitions'
    | 'assets'
    | 'events'
    | 'notes'
    | 'packs'
    | 'library_entries'
    | 'campaign_packs'
    | 'campaign_pack_secrets'
    | 'library_entry_secrets'
    | 'campaign_rules_revs'
    | 'known_items'
    | 'inventory_lines'
    | 'locations'
    | 'inventory_line_secrets'
    | 'carrier_loads'
    | 'rolls'
    | 'character_layouts'
    | 'character_play'
    | 'patron_standings'
    | 'spell_books'
    | 'spell_failures'
    | 'spell_risks'
    | 'company_invitations'
    | 'campaign_clocks'
    | 'sessions'
    | 'expeditions'
    | 'expedition_places'
    | 'places'
    | 'place_notes'
    | 'group_places'
    | 'place_moves'
    | 'place_pieces'
    | 'piece_shows'
    | 'town_piece_shows'
    | 'place_row_shows'
    | 'place_rows_ahead'
    | 'place_units_gone'
    | 'place_rule_switches'
    | 'exploration_choices'
    | 'knowledge_shares'
    | 'gm_messages'
    | 'message_recipients'
    | 'messages'
    | 'requests'
    | 'sheet_changes'
    | 'reminders'
    | 'check_results'
    | 'table_pins'
    | 'table_reads'
    | 'waiting_encounters'
    | 'check_dismissals'
    | 'way_states'
    | 'level_grids'
    | 'grid_moves'
    | 'grid_reveals'
    | 'level_grid_views'
    | 'group_plans'
    | 'group_nights'
    | 'rule_hits'
    | 'trap_changes'
    | 'trap_spring_lines'
    | 'trap_alerts'
    | 'turn_actions'
    | 'turn_states'
    | 'way_reveals'
    | 'door_states'
    | 'level_door_ties'
    | 'level_drawings'
    | 'group_sights'
    | 'encounter_answers'
    | 'character_lights'
    | 'weather_rolls'
    | 'marching_orders'
    | 'party_groups'
    | 'party_group_members'
    | 'character_statuses'
    | 'status_secrets'
    | 'status_hidden_parts'
    | 'character_rests'
    | 'travel_groups'
    | 'travel_group_secrets'
    | 'group_lost'
    | 'camps'
    | 'camp_entries'
    | 'activity_runs'
    | 'purses'
    | 'hook_sends'
    | 'hook_send_places'
    | 'player_marks'
    | 'player_notes'
    | 'scene_votes'
    | 'scene_ballots'
    | 'campaign_timers'
    | 'scene_suggestions'
    | 'scene_suggestions_put_away'
    | 'character_switches'
    | 'character_settlements'
    | 'removed_players'
    | 'hook_send_givers'
    | 'trap_answer_rows'
    | 'hook_send_ends'
    | 'magic_items'
    | 'magic_row_shows'
    | 'picture_shows'
    | 'picture_put_aways'
    | 'added_note_marks'
    | 'finds_seen'
    | 'calls_seen'
    | 'shop_stock'
    | 'town_shop_marks'
    | 'town_arrivals'
    | 'town_rooms'
    | 'town_nights'
    | 'lifestyle_picks'
    | 'lifestyle_days'
    | 'town_deposits'
    | 'town_coin_asks'
    | 'town_rests'
    | 'town_rest_gains'
    | 'town_leavings'
    | 'dawn_openings'
    | 'town_left_items'
    | 'town_left_answers'
    | 'town_room_shares'
    | 'check_reveals'
    | 'party_xp_lines'
    | 'party_xp_counts'
    | 'xp_shares'
    | 'given_levels'
    | 'level_ups'
    | 'earlier_rolls'
    | 'trainings'
    | 'mentors',
    Row[]
  >;
  /** Stored files by path (<campaign id>/<asset id>). */
  files: Map<string, Blob>;
  /** Emails a sign-in code was sent to, in order. */
  codesSentTo: string[];
  addPerson(email: string, displayName?: string): string;
  addCampaign(name: string, gmId: string): string;
  addMember(campaignId: string, userId: string, role: 'gm' | 'player', activeActorId?: string): void;
  addCharacter(
    campaignId: string,
    name: string,
    options?: { ownerId?: string; approval?: 'draft' | 'pending' | 'approved' | 'rejected'; companyName?: string },
  ): string;
  addInvite(campaignId: string, code: string, status?: string): void;
  /** Start the app already signed in as this person. */
  signInAs(userId: string): void;
  /** The options each signOut call was given, in order. */
  signOutCalls: Array<{ scope?: string }>;
  /** Sends an auth event to the app without changing the stored session (a sign-out the device didn't ask for). */
  emitAuthEvent(event: string, userId: string | null): void;
  /** Forgets the stored session without telling the app (storage cleared or a refresh token revoked). */
  loseStoredSession(): void;
  /** Every request to this table fails with this message (a lost connection, say) until it is set back with null (cs-32). */
  failTable(table: keyof FakeWorld['tables'], message: string | null): void;
  /**
   * From now on a player of this campaign reads an item only once the party has held it (`known_items`, as
   * private.items_open_in, without its items on sale or in a kit); without it a member reads every item (ST2, #1199).
   */
  closeItemsUntilKnown(campaignId: string): void;
}

/**
 * A read of the stand-in in the middle of its chain, as a test that fails one read of a table (not the whole table, as
 * `failTable` does) sees it: `failing` makes this request fail, the same failure `failTable` gives (#905's left-over lines).
 */
export interface FailingRead {
  in(column: string, values: unknown[]): FailingRead;
  failing(error: { message: string }): FailingRead;
}

/** The parts a move changes, and those the players' small first read leaves out (#2318). */
const MOVED_PARTS = ['campaign_ways_on', 'visited_place_names', 'town_known'];
const LEFT_OUT_PARTS = [...MOVED_PARTS, 'inventory_lines', 'stashes', 'item_truths', 'magic_rows_shown', 'field_definitions', 'companies'];

export function createFakeDb(): FakeWorld {
  let nextId = 1;
  const newId = (prefix: string) => `${prefix}-${nextId++}`;
  const tables: FakeWorld['tables'] = {
    profiles: [],
    campaigns: [],
    members: [],
    actors: [],
    // A character's alignment, in its own table (M5b step 0c): read as the setting's alignmentVisibility allows.
    character_alignments: [],
    companies: [],
    invites: [],
    field_definitions: [],
    assets: [],
    events: [],
    notes: [],
    packs: [],
    library_entries: [],
    campaign_packs: [],
    campaign_pack_secrets: [],
    library_entry_secrets: [],
    campaign_rules_revs: [],
    // The items the party has held (M4b), kept by a stand-in find only (ST2, #1199): each with the known-items stamp it
    // was made known at. Read by a player only in a campaign `closeItemsUntilKnown` named.
    known_items: [],
    // Inventory (M4): read by the log for item and place names; screens arrive in step 4.
    inventory_lines: [],
    locations: [],
    inventory_line_secrets: [],
    carrier_loads: [],
    rolls: [],
    character_layouts: [],
    character_play: [],
    // MP-1 (#989; …_mp1_989_patron_standing.sql): a character's standing with its patron, the GM's to set.
    patron_standings: [],
    // MGT2 (#996; …_mgt2_996_spell_books.sql): a character's spell books, and the spells it failed to learn.
    spell_books: [],
    spell_failures: [],
    // Why a caster's spells may fail (#2426; …_scene_2426_spell_risk.sql).
    spell_risks: [],
    company_invitations: [],
    // The clock, sessions and expeditions (M5 step 5).
    campaign_clocks: [],
    sessions: [],
    expeditions: [],
    // Where an expedition started (M5 step 10, DG1): the GM's alone.
    expedition_places: [],
    // Places per group and messages (M5 step 11): kept empty in the stand-in (supabase/tests/m5-places.test.ts
    // checks the real rules).
    places: [],
    place_notes: [],
    group_places: [],
    // Move on's records (December step 4, piece c): the way taken and its turns, the GM's alone.
    place_moves: [],
    // A place's pieces and which a group sees (M5b g2): the GM's alone; players read shown ones through scene_pieces.
    place_pieces: [],
    piece_shows: [],
    // Which pieces of places in town a group's visit to the town shows (W4b, W4c; …_dec_3_w4b_w4c_place_in_town.sql):
    // the GM's alone; piece I's eyes write it through show_town_place_piece.
    town_piece_shows: [],
    // The rows of a place's book text the GM has shown (M1 of the Scene build, …_m1_1657_place_rows_shown.sql): the GM's
    // alone; players read the words through scene_place_rows.
    place_row_shows: [],
    // Those that wait for a group's arrival (#2388, …_scene_2388_eyes_ahead.sql): the GM's alone.
    place_rows_ahead: [],
    // Units of a treasure destroyed at a place (M5 of the Scene build, …_m5_1659_part_of_a_stack.sql): the GM's alone.
    place_units_gone: [],
    // The GM's switches on a place's rules (December dec-7 piece 3): the GM's alone; players read through
    // place_rules_for_players and encounter_check_for_players.
    place_rule_switches: [],
    // The GM's way of exploring for a place (M4 of the Scene build, …_m4_1663_region_switches_and_way.sql): the GM's alone;
    // players read each of their groups' way through group_exploration.
    exploration_choices: [],
    // The GM's shares of a place's Knowledge (P4, p4s-2): the GM's alone; players read through knowledge_for_players.
    knowledge_shares: [],
    gm_messages: [],
    message_recipients: [],
    // Messaging (M5b g4): one row per message, in its character's thread.
    messages: [],
    // Requests (M5 step 12): a player asks, the GM answers; read by the GM and the requester (everyone, the party's).
    requests: [],
    // Sheet changes (m5b sheet revised, B): a score or Max HP asked of the GM; read by the GM and the character's player.
    sheet_changes: [],
    // The GM's reminders and check results (M5 step 6).
    reminders: [],
    check_results: [],
    // The row of the book's text each trap's answer is about (#1668, …_m1b_1668_trap_told.sql).
    trap_answer_rows: [],
    // The GM's pins for this session and rows read by hand (M5b step g3).
    table_pins: [],
    table_reads: [],
    // Encounter waiting cards (M5b step 2), the GM's alone.
    waiting_encounters: [],
    // Due encounter checks the GM dismissed (G-225, EN2's check_dismissals), the GM's alone.
    check_dismissals: [],
    // Party XP (the level-up loop, LU2's …_lu2_824_party_xp.sql): one row a line; every member reads them.
    party_xp_lines: [],
    // A treasure's count (LU7b): how many units each line of party XP counted, on which inventory line they are now.
    party_xp_counts: [],
    // The share-out record (LU2): one row a character a share-out; the GM and the character's owner read it.
    xp_shares: [],
    // A level the GM gave (LU7's …_lu7_830_training_data.sql, LU9): the GM and the character's owner read it.
    given_levels: [],
    // Trainings (LU7): read by the GM and the character's owner; LU9 reads them, LU10 writes them.
    trainings: [],
    // The GM's mentor list (LU7; LU10 reads and writes it): the GM reads every row, a member a mentor shown (lu-16).
    mentors: [],
    // The level-up record (LU7; level.confirm writes it, LU12a): read by the GM and the character's owner.
    level_ups: [],
    // The rolls made later for a level taken before (#2569; level.rollEarlier writes it): read as the level-up record is.
    earlier_rolls: [],
    // A way's state for the campaign (EB8, …_eb8_805_way_states.sql): a lock left open, a way opened; the GM's alone.
    way_states: [],
    // The dungeon maps (DM-C, …_dm_c_955_dungeon_maps.sql): a level's grid, a group's moves on it (its marker and the
    // squares it explored) and the squares revealed; the GM's alone (players read them through level_for_players).
    level_grids: [],
    grid_moves: [],
    grid_reveals: [],
    // HO-2 (…_ho2_dm_copy_per_group.sql): each group's players' copy of a level (the GM's rows; players read their
    // copy through level_for_players, and its file only while it is tied to one of their groups).
    level_grid_views: [],
    // M10 of the Scene build (…_m10_1790_group_plans.sql): each group's plan on a level; the GM's alone.
    group_plans: [],
    // M13 of the Scene build (…_m13_1804_group_nights.sql): each group's open night; the GM's alone.
    group_nights: [],
    // M14 of the Scene build (…_m14_1911_rule_hits.sql): who a place's rule caught; the GM's alone.
    rule_hits: [],
    // M12 of the Scene build (…_m12_1796_trap_state.sql): each change of a trap's state, what players may read of a spring,
    // and the caught players' alerts; the tables are the GM's alone.
    trap_changes: [],
    trap_spring_lines: [],
    trap_alerts: [],
    // The dungeon turn (DT-A, …_dt_a_944_dungeon_turn.sql): Player Actions (every member's), the turn's familiar mark,
    // a hidden way's reveal and a door's state (the GM's alone).
    turn_actions: [],
    turn_states: [],
    way_reveals: [],
    door_states: [],
    // M11 (…_m11_1791_dungeon_doors.sql): which door is which way, and what each group saw (the GM's alone).
    level_door_ties: [],
    level_drawings: [],
    group_sights: [],
    // An encounter's answers (the encounter loop, EN2): one record a step answered in a run, the GM's alone.
    encounter_answers: [],
    // Lights (M5 step 7): one row per character, made by the database with it (here, when first read).
    character_lights: [],
    // Today's weather (M5b).
    weather_rolls: [],
    // Marching order (M5 step 8): one row per campaign, made by the database with it (here, when first read).
    marching_orders: [],
    // Party groups (M5 step 8, DG14): group 1 per campaign and a member row per character, made by the database
    // (here, when first read or changed).
    party_groups: [],
    party_group_members: [],
    // Statuses and rest (M5 step 9): statuses on characters, secret timers (the GM's alone), and a rest row per
    // character (made by the database with it; here, when first read or changed).
    character_statuses: [],
    status_secrets: [],
    // KG-2 (#968; …_kg2_968_secret_statuses.sql): the truth of a status from a secret condition, the GM's alone.
    status_hidden_parts: [],
    character_rests: [],
    // Travel per group and Lost (M5b step 1): the GM reads all; a player their own group's travel, and its Lost only
    // while the campaign's Getting lost is Open.
    travel_groups: [],
    // The GM's part of a travel row (fm-1): the place the group is entering, as the GM names it. Only the GM reads it.
    travel_group_secrets: [],
    group_lost: [],
    // Camp (M5b step 4) and activities (M5b step 3): made through the functions (campRpcs), read by group.
    camps: [],
    camp_entries: [],
    activity_runs: [],
    // Purses (December step 6a): a row per character, hireling and Party stash (made by the database with them; here,
    // when first read). Read by the owner and the GM, a Down or dead character's too (#1871); by everyone for the stash.
    purses: [],
    // Calls to adventure (dec-12 piece B): one row per send of a hook, made by send_hook.
    hook_sends: [],
    // M7 of the Scene build (…_m7_1658_put_away_archive_notes.sql): the place each send was given at (the GM's alone,
    // kept with the send), and each player's own marks and Notes (theirs and the GM's to read).
    hook_send_places: [],
    player_marks: [],
    player_notes: [],
    // M8 of the Scene build (…_m8v_1660_votes.sql): a group's votes, and each player's ballot (theirs alone to read).
    scene_votes: [],
    scene_ballots: [],
    // M9 (…_m9_1666_timers.sql): the GM's timer and the length of a vote, one row a campaign; every member reads it.
    campaign_timers: [],
    // M8 part 2 (…_m8s_1661_suggestions.sql): the players' suggestions, and who put one away from their own view.
    scene_suggestions: [],
    scene_suggestions_put_away: [],
    character_switches: [],
    // Where each character is in a town (#2245, …_town_2245_who_is_where.sql): written by move_in_town alone, and by Undo.
    character_settlements: [],
    removed_players: [],
    // Who gave each sent hook, kept with the send, and the sends the GM ended (#1728, …_hook_1728_giver_and_end.sql).
    hook_send_givers: [],
    hook_send_ends: [],
    // Which magic item is which, and its rows the GM has shown (M2 of the Scene build, …_m2_1665_magic_rows_shown.sql).
    magic_items: [],
    magic_row_shows: [],
    // A creature's or a person's picture shown to a group, and put away by a player (M3 of the Scene build, …_m3_1664_shown_picture.sql).
    picture_shows: [],
    picture_put_aways: [],
    added_note_marks: [],
    // The seen mark (K20, pk-13): one row per character, written only by mark_finds_seen.
    finds_seen: [],
    // The seen mark on a call (P7, p7-1): one row a send and a player, written only by mark_call_seen.
    calls_seen: [],
    // A shop's stock for the day (W12): written only by set_shop_stock and reset_shop_stock.
    shop_stock: [],
    // What the GM set in a town's shops (#2257): written only by its functions (./fakeDb/townShops.ts).
    town_shop_marks: [],
    // The arrivals in a town (#2252): no device reads one; written by ./fakeDb/townArrival.ts alone.
    town_arrivals: [],
    // The rooms that characters took (#2269): written by take_town_room alone, and by Undo.
    town_rooms: [],
    town_nights: [],
    // How each character lives in a town, and what each dawn asked for it (#2275): ./fakeDb/townLifestyle.ts.
    lifestyle_picks: [],
    lifestyle_days: [],
    town_deposits: [],
    town_coin_asks: [],
    // Who rests in a town, and what each night and full day gave (#2273): ./fakeDb/townRest.ts.
    town_rests: [],
    town_rest_gains: [],
    // The rooms that characters left behind at a start, and the answers (#2272): ./fakeDb/townLeaving.ts.
    town_leavings: [],
    dawn_openings: [],
    town_left_items: [],
    town_left_answers: [],
    // Who shares them (#2270): written by share_town_room, leave_town_room and what ends a share, and by Undo.
    town_room_shares: [],
    // A reveal of a hit's words (sf-7a): written only by show_check_words and take_back_check_words.
    check_reveals: [],
  };
  const files = new Map<string, Blob>();
  // Like the hosted storage in front of `pack-files` (#769, proved on TEST): a download keeps the file it first served
  // at its address (the path and any cacheNonce) and serves it again after the file is replaced (the hosted one, for up
  // to about a minute). A pack's file lists with its last save's stamp (`updated_at`), new for each upload, even of
  // the same Blob again, as in `supabase/tests/b14-pack-files.test.ts` ("keeps a map's picture, reads it and replaces it").
  const packReads = new Map<string, Blob>();
  const savedStamps = new Map<string, { blob: Blob; stamp: string }>();
  let saves = 0;
  // An upload always gets a new stamp; a file put straight into `files` (a test's setup) gets one when first listed.
  const stampFile = (key: string, blob: Blob) => savedStamps.set(key, { blob, stamp: `save-${++saves}` });
  const stampOf = (key: string) => {
    const blob = files.get(key);
    if (blob && savedStamps.get(key)?.blob !== blob) stampFile(key, blob);
    return savedStamps.get(key)?.stamp;
  };
  // Like the database (#2082): what a pack's file is, as sent with it; one sent without it is a picture unless its image
  // was the GM's in an earlier version (private.pack_gm_images).
  const fileTypes = new Map<string, unknown>();
  const gmImages = new Set<string>();
  const pictureIn = (path: string) => files.has(`pack-files/${path}`) && (fileTypes.get(path) ?? (gmImages.has(path) ? 'crop' : 'art')) === 'art';

  // Like the storage rules: the GM, or whoever uploaded a portrait, may write or remove its file;
  // members may read files they can see (portraits are visible to all members).
  // A portrait's larger copy ("…-large") is its asset's own file (private.can_read_file, private.can_write_file); no other kind has one.
  const assetAt = (path: string) =>
    tables.assets.find((a) => `${String(a.campaign_id)}/${String(a.id)}` === path.replace(/-large$/, '') && (a.kind === 'portrait' || !path.endsWith('-large')));
  const isGmOf = (campaignId: unknown) =>
    tables.members.some((m) => m.campaign_id === campaignId && m.user_id === me() && m.base_role === 'gm');
  // Like private.score_keys: the top attached rules set's abilities (one an option switches off left out, #1994), each as
  // written and as a field key.
  const scoreKeysOf = (campaignId: unknown): string[] => {
    const inForce = setsInForce(tables, campaignId);
    const sets = tables.campaign_packs
      .filter((cp) => cp.campaign_id === campaignId)
      .flatMap((cp) => {
        const pack = tables.packs.find((pk) => pk.id === cp.pack_id);
        return tables.library_entries
          .filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet' && inForce.some((s) => s.packId === e.pack_id && s.packEntryId === String(e.pack_entry_id)) && Array.isArray((e.data as Row | null)?.abilities) && ((e.data as Row).abilities as unknown[]).length > 0)
          .map((e) => ({ homebrew: pack?.kind === 'homebrew' ? 1 : 0, priority: Number(cp.priority ?? 0), abilities: (e.data as Row).abilities as unknown[] }));
      })
      .sort((a, b) => b.homebrew - a.homebrew || b.priority - a.priority);
    const keys = (sets[0]?.abilities ?? []).flatMap((a) => (typeof a === 'string' ? [a] : a && typeof a === 'object' && typeof (a as Row).key === 'string' ? [String((a as Row).key)] : []));
    return keys.flatMap((k) => [k, k.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36)]);
  };
  const isMemberOf = (campaignId: unknown) => tables.members.some((m) => m.campaign_id === campaignId && m.user_id === me());
  // Like private.group_read_as (C15f; ruling a2): whose characters' groups a players' read answers for: the reader's own,
  // or with `as_player` that player's, for the campaign's GM only and a member named; anyone else, nobody's.
  const readerAs = (campaign: unknown, asPlayer: unknown): string =>
    asPlayer == null ? String(me()) : isGmOf(campaign) && tables.members.some((m) => m.campaign_id === campaign && m.user_id === asPlayer) ? String(asPlayer) : '(nobody)';
  const mayWrite = (path: string) => {
    const asset = assetAt(path);
    if (!asset || !(isGmOf(asset.campaign_id) || (asset.kind === 'portrait' && asset.uploaded_by === me()))) return false;
    // A players' copy: only before it is shown or tied (#1925).
    return asset.kind !== 'mapView' || (asset.visibility === 'gm' && !tables.level_grid_views.some((v) => v.asset_id === asset.id) && !tables.level_grids.some((g) => g.view_asset_id === asset.id));
  };
  // Like the database's trigger (supabase/migrations/…_m2_events.sql): an event for every changed row.
  // A live channel: the campaign it watches, what it calls, whose it is, and whether it is the tick table's
  // (public.campaign_ticks, perf P1: every change of the campaign ticks it, whoever may read the change).
  // A watcher of the log (table `events`) is handed the new line as Realtime hands it (`payload.new`; ST2, #1199).
  // One of the timer's row (#1687) is told of each change of that row, any member's, and of nothing else.
  // `onSignal`: what it calls when a group's signal moves (public.group_place_signals), for a change whose line is the GM's.
  type Watcher = { campaignId: string; onNew: (payload?: { new: Row }) => void; onSignal?: () => void; me: string | null; ticks: boolean; log: boolean; timer: boolean };
  const watchers = new Set<Watcher>();
  let seq = 0;
  // The next log number: past every line already in the log, so lines a page seeded by hand (the layout page's
  // event-1 to event-5) are never numbered or named twice (the duplicate key event-5 on #741's pictures).
  const nextSeq = () => (seq = Math.max(seq, ...tables.events.map((e) => Number(e.seq) || 0)) + 1);
  const mayRead = (event: Row, userId: string | null) => eventReadable(tables, event, userId);
  // The character's player, for a seen mark's lines (like private.log_audience_finds_seen); null for a party's or the GM's.
  const markOwner = (row: Row): string | null => {
    const actor = tables.actors.find((a) => a.id === row.actor_id);
    return actor && actor.owner_type === 'user' && typeof actor.owner_user_id === 'string' ? actor.owner_user_id : null;
  };
  /** Like private.log_audience_purses: the player whose character's purse it is (a hireling's employer); null otherwise. */
  const purseOwner = (row: Row): string | null => {
    const actor = row.actor_id ? tables.actors.find((a) => a.id === row.actor_id) : undefined;
    return actor && (actor.owner_type ?? 'user') === 'user' && typeof actor.owner_user_id === 'string' ? actor.owner_user_id : null;
  };
  // TC12: the answer ask_for_thing gives the request it is making (the database's `grimoire.stock_answer`).
  let stockAnswer: { campaign: string; actor: string; item: string; answer: Row } | null = null;
  // Like private.level_take_backs (#1925, …_fix_1925_send_after_take_back.sql): the take-backs counted on each grid.
  const levelTakeBacks = new Map<string, number>();
  // Like private.replaced_copies (#1925): the copies a newer one took the place of, until they are deleted.
  const replacedCopies = new Set<string>();
  // Like private.unshown_copies (#1925): the copies made for players and never shown to them, and when each was made.
  const unshownCopies = new Map<string, number>();
  // Like private.painted_since_take_back: a picture painted before a take-back, or that doesn't say.
  const changedMap = { data: null, error: { message: 'That map has changed since.', code: 'GR409' } };
  const paintedBefore = (grid: unknown, asOf: unknown) => asOf !== (levelTakeBacks.get(String(grid)) ?? 0);
  /** Whether a players' copy's file is there: none is shown without one. */
  const hasFile = (asset: Row) => files.has(`${String(asset.campaign_id)}/${String(asset.id)}`);
  /** A copy never shown that is this old: from an hour on it may be deleted. */
  const unshownFor = (asset: Row, minutes: number) => (unshownCopies.get(String(asset.id)) ?? Infinity) < Date.now() - minutes * 60_000;
  /** Like private.copy_ready: the GM's still, its file there, and not so old that another device may be deleting it. */
  const levelCopyReady = (asset: Row) => asset.visibility === 'gm' && hasFile(asset) && !unshownFor(asset, 50);
  const holdCopy = (asset: unknown) => {
    const copyRow = tables.assets.find((a) => a.id === asset && a.kind === 'mapView');
    if (copyRow) copyRow.visibility = 'gm';
  };
  // A take-back on a grid: counted, and the players' copies of it held back (one group's, or every group's: null).
  // mirrors: private.hide_level_copies from 20270102001070_maps_1590_1619_1863.sql
  const hideLevelCopies = (gridId: unknown, group: number | null) => {
    drawingsOfLevels.empty(gridId, group);
    levelTakeBacks.set(String(gridId), (levelTakeBacks.get(String(gridId)) ?? 0) + 1);
    const level = tables.level_grids.find((g) => g.id === gridId);
    if (level?.view_asset_id) holdCopy(level.view_asset_id);
    for (const v of tables.level_grid_views) if (v.grid_id === gridId && !v.undone && v.asset_id && (group === null || Number(v.group_number) === group)) holdCopy(v.asset_id);
  };
  // A way hidden again: every live level of its adventure with a secret door (#1925).
  // mirrors: private.hide_copies_when_way_hidden from 20261224010000_fix_1925_send_after_take_back.sql
  const hideCopiesWhenWayHidden = (before: Row, after: Row) => {
    if (before.shown !== true || before.undone === true || (after.shown === true && after.undone !== true)) return;
    for (const g of tables.level_grids) {
      const secret = Array.isArray(g.doors) && (g.doors as Row[]).some((d) => d.secret === true);
      if (g.campaign_id === after.campaign_id && !g.replaced && !g.undone && secret && tables.places.some((p) => p.id === g.place_id && p.pack_id === after.pack_id)) hideLevelCopies(g.id, null);
    }
  };
  // The same way hidden again: its steps may be in a drawing, on any live level of its adventure (#1863).
  // mirrors: private.empty_drawings_when_way_hidden from 20270102001070_maps_1590_1619_1863.sql
  const emptyDrawingsWhenWayHidden = (before: Row, after: Row) => {
    if (before.shown !== true || before.undone === true || (after.shown === true && after.undone !== true)) return;
    for (const g of tables.level_grids) {
      if (g.campaign_id !== after.campaign_id || g.replaced || g.undone || !tables.places.some((p) => p.id === g.place_id && p.pack_id === after.pack_id)) continue;
      // Only a level that the app draws: it has no map file, or a drawing was sent.
      if (g.asset_id && !tables.level_drawings.some((d) => d.grid_id === g.id)) continue;
      // Those with a secret door, or a door tied to the way, are counted and emptied by the two rules beside this one.
      if ((g.doors as Row[]).some((d) => d.secret === true)) continue;
      if (tables.level_door_ties.some((t) => t.grid_id === g.id && t.pack_id === after.pack_id && (t.ties as Row[]).some((tie) => tie.route === after.route_entry_id || doorsOfLevels.wasOnce(t.pack_id, tie.route, after.route_entry_id)))) continue;
      levelTakeBacks.set(String(g.id), (levelTakeBacks.get(String(g.id)) ?? 0) + 1);
      drawingsOfLevels.empty(g.id, null);
    }
  };
  // Like the trigger private.hide_players_copy (HO-1; per group since HO-2, …_ho2_dm_copy_per_group.sql): a change that shrinks what players
  // see on a grid (a move undone, a reveal hidden or undone, a grid replaced or undone) holds the grid's players' copy
  // back (visibility `gm`), unlogged. Every write of those rows passes through the log, so it is watched here.
  // mirrors: private.hide_players_copy from 20261218110000_ho2_dm_copy_per_group.sql
  const holdCopyOnTakeBack = (table: string, before: Row, after: Row) => {
    if (table === 'way_reveals') {
      emptyDrawingsWhenWayHidden(before, after);
      hideCopiesWhenWayHidden(before, after);
    }
    if (table === 'level_grid_views') drawingsOfLevels.pictureTied(after);
    // A copy untied from its grid, or from its group (HO-2: a later tie, or the tie undone), is held back too.
    if (table === 'level_grids' && before.view_asset_id && before.view_asset_id !== after.view_asset_id) holdCopy(before.view_asset_id);
    if (table === 'level_grid_views' && before.asset_id && (before.asset_id !== after.asset_id || (after.undone === true && before.undone !== true))) holdCopy(before.asset_id);
    const flipped = (key: string) => after[key] === true && before[key] !== true;
    const gridId =
      table === 'grid_moves' && flipped('undone')
        ? after.grid_id
        : table === 'grid_reveals' && (flipped('undone') || flipped('hidden'))
          ? after.grid_id
          : table === 'level_grids' && (flipped('undone') || flipped('replaced'))
            ? after.id
            : null;
    // M11 (private.hide_copies_of_way): a way hidden again may have its door in a painted copy, also when its
    // mark is under an id the way had before a rename (#1822, private.hide_copies_of_renamed_way).
    if (table === 'way_reveals' && before.shown === true && before.undone !== true && (after.undone === true || after.shown !== true))
      for (const t of tables.level_door_ties) if (t.campaign_id === after.campaign_id && t.pack_id === after.pack_id && (t.ties as Row[]).some((tie) => tie.route === after.route_entry_id || doorsOfLevels.wasOnce(t.pack_id, tie.route, after.route_entry_id))) hideLevelCopies(t.grid_id, null);
    if (gridId === null || gridId === undefined) return;
    // HO-2: each group's copy of the grid; a move's own group's only.
    hideLevelCopies(gridId, table === 'grid_moves' ? Number(after.group_number) : null);
  };
  /** On while a thing of a fight in a town goes to a character, or back (#2278): its line is the receiver's own. */
  let ownFind = false;
  const log: EventLog = (table, before, after, tag, reverting) => {
    if (before && after) holdCopyOnTakeBack(table, before, after);
    if (table === 'inventory_lines' && before && after && before.name !== after.name) asksFollow(tables, after, (text) => playerLinkText(text, []));
    const row = after ?? before!;
    // Like the database: a library entry is logged only in the campaign whose own homebrew holds it.
    const campaignId =
      table === 'campaigns' ? row.id : table === 'library_entries' ? (tables.packs.find((p) => p.id === row.pack_id)?.campaign_id ?? null) : row.campaign_id;
    if (campaignId === null || campaignId === undefined) return;
    // Like the database: a link's GM-only part is made and goes with the link; only its changes are logged.
    if (table === 'campaign_pack_secrets' && !(before && after)) return;
    // Like the database: a line's version number is never in the log (M5 step 4).
    const unversioned = (r: Row | null) => {
      if (!r || !('version' in r)) return r;
      const rest = { ...r };
      delete rest.version;
      return rest;
    };
    let changedBefore: Row | null = unversioned(before);
    let changedAfter: Row | null = unversioned(after);
    if (before && after) {
      changedBefore = {};
      changedAfter = {};
      for (const key of Object.keys(after)) {
        if (key !== 'updated_at' && key !== 'version' && JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
          changedBefore[key] = before[key] ?? null;
          changedAfter[key] = after[key];
        }
      }
      if (Object.keys(changedAfter).length === 0) return;
    }
    // Like the database: what a character carries is seen like the character.
    const carried =
      table === 'inventory_lines' ||
      table === 'carrier_loads' ||
      table === 'character_layouts' ||
      table === 'character_play' ||
      table === 'character_lights' ||
      table === 'character_statuses' ||
      table === 'character_rests';
    // Like the database (#2265, private.log_audience_inventory_lines): a line at a service is its owner's.
    const carrierId = row.actor_id ?? (table === 'inventory_lines' && row.left_item_id ? leftItems.ownerIdOf(row) : null);
    const carrier = carried && carrierId ? tables.actors.find((a) => a.id === carrierId) : undefined;
    const approved = carried ? !carrier || carrier.approval === 'approved' : before?.approval === 'approved' || after?.approval === 'approved';
    // Like the database (fm-1, private.log_audience_travel_groups): a travel command's line, and its undo, are the
    // group's: read by the players in the group when the line is written, and the GM.
    // So is a vote's (M8 of the Scene build, private.log_audience_scene_votes): read by who votes in it, and the GM.
    // Like private.log_audience_encounter_answers (EN2): a split party's answers are the lines of the group that met them.
    const groupLine = table === 'scene_votes' || (table === 'encounter_answers' && row.kind !== 'reaction' && (reverting ? reverting.audience === 'group' : (row.group_number ?? null) !== null)) || (table === 'travel_groups' && (reverting ? reverting.audience === 'group' : TRAVEL_GROUP_LINES.includes(String(tag?.type))));
    // And a suggestion's (M8 part 2): read by its writer, the caller and the GM; an ending's, by the GM alone.
    const suggestionLine = table === 'scene_suggestions' ? sceneSuggestionLine(tables, before, after) : null;
    // Who reads a line of a shared room (#2270): src/testing/fakeDb/townShare.ts.
    // And of a fight in a town (#2278): src/testing/fakeDb/townFight.ts.
    const shareLine = table === 'town_room_shares' ? shareLineReaders(tables as unknown as Record<string, Row[]>, row, tag?.type, reverting) : fightLine(tables, table, row);
    // A send, or the send an end is of.
    const sent = table === 'hook_sends' ? row : table === 'hook_send_ends' ? tables.hook_sends.find((s) => s.id === row.send_id) : undefined;
    const audience =
      table === 'notes'
        ? String(row.audience)
        : shareLine
          ? shareLine.audience
        : groupLine || suggestionLine
          ? 'group'
        : table === 'scene_suggestions'
          ? 'gm'
        : table === 'scene_suggestions_put_away'
          ? row.by_gm === true
            ? 'gm'
            : 'owner'
        : // Like the database (M5b step 0c): an alignment's lines are its owner's (the GM reads every line).
          table === 'character_alignments'
          ? row.owner_user_id
            ? 'owner'
            : 'gm'
        : // Like the database (m5b sheet changes): a change's lines are its player's (the GM reads every line).
          table === 'sheet_changes'
          ? row.requester_id
            ? 'owner'
            : 'gm'
        : // Like the database (PM4, private.log_audience_character_switches): a request to switch is its player's and the GM's.
          table === 'character_switches'
          ? row.player_user_id
            ? 'owner'
            : 'gm'
        : // Like the database (#2245): the line of a move in a town is its player's and the GM's.
          // mirrors: private.log_audience_character_settlements from 20270102001740_town_2245_who_is_where.sql
          // So is the line of a room (#2269).
          // mirrors: private.log_audience_town_rooms from 20270102001800_town_2269_rooms.sql
          // So is the line of a night of one (#2271, private.log_audience_town_nights), and of an item at a service (#2265).
          // And how a character lives, and a day of it (#2275).
          // mirrors: private.log_audience_lifestyle_picks from 20270102001860_town_2275_lifestyle.sql
          // mirrors: private.log_audience_lifestyle_days from 20270102001860_town_2275_lifestyle.sql
          // And coins stored in a town, with a request to take them out (#2268).
          // mirrors: private.log_audience_town_deposits from 20270102001890_town_2268_stored_coins.sql
          // mirrors: private.log_audience_town_coin_asks from 20270102001890_town_2268_stored_coins.sql
          // And an ask at a shop (#2261).
          // mirrors: private.log_audience_requests from 20270102001880_town_2261_orders.sql
          // And their rest there, with what it gave (#2273).
          // mirrors: private.log_audience_town_rests from 20270102001900_town_2273_rest.sql
          // mirrors: private.log_audience_town_rest_gains from 20270102001900_town_2273_rest.sql
          // And a room that they left (#2272).
          // mirrors: private.log_audience_town_leavings from 20270102001950_town_2272_leave.sql
          (table === 'requests' && isTownRequest(row.kind)) || table === 'character_settlements' || table === 'town_rooms' || table === 'town_nights' || table === 'lifestyle_picks' || table === 'lifestyle_days' || table === 'town_rests' || table === 'town_rest_gains' || table === 'town_leavings' || table === 'town_deposits' || table === 'town_coin_asks' || table === 'town_left_items'
          ? markOwner(row)
            ? 'owner'
            : 'gm'
        : // Like the database (M5b g4, private.log_audience_messages): a message's lines are its player's and the GM's; a
          // disappearing one's the GM's alone.
          table === 'messages'
          ? row.disappears === true
            ? 'gm'
            : 'owner'
        : // Like the database (dec-12 B): a send to the party is everyone's; to a character, its player's.
          // So does its end (#1728, private.log_audience_hook_send_ends).
          sent
          ? sent.actor_id === null
            ? 'all'
            : sent.player_user_id
              ? 'owner'
              : 'gm'
        : // Like the database (P7): a call's seen mark's lines are its player's alone, even for a call to the party.
          // So are a player's own marks and Notes (M7 of the Scene build, private.log_audience_player_marks).
          table === 'calls_seen' || table === 'player_marks' || table === 'player_notes' || table === 'picture_put_aways'
          ? 'owner'
        : // Like the database (LU2, private.log_audience_xp_shares): a share-out record's lines are its character's
          // owner's (the GM reads every line); a character no person owns, the GM's alone. So are a given level's and a
          // training's (LU7, private.log_audience_given_levels and log_audience_trainings).
          table === 'xp_shares' || table === 'given_levels' || table === 'trainings' || table === 'level_ups' || table === 'earlier_rolls'
          ? markOwner(row)
            ? 'owner'
            : 'gm'
        : // Like the database (K20): a seen mark's lines are its character's player's (the GM reads every line).
          table === 'finds_seen'
          ? markOwner(row)
            ? 'owner'
            : 'gm'
        : // Like the database (MP-1): a patron standing's lines are its character's player's and the GM's. So are a spell
          // book's and a failed spell's (#996, private.log_audience_spell_books and log_audience_spell_failures).
          table === 'patron_standings' || table === 'spell_books' || table === 'spell_failures' || table === 'spell_risks'
          ? markOwner(row)
            ? 'owner'
            : 'gm'
        : // Like the database (December step 6a): a purse's lines are its player's (the GM reads every line), a party's
          // or the GM's own character's the GM's alone; the stash's coin lines everyone's.
          table === 'purses'
          ? purseOwner(row)
            ? 'owner'
            : row.location_id
              ? 'all'
              : 'gm'
        : table === 'invites' ||
            table === 'campaign_pack_secrets' ||
            table === 'inventory_line_secrets' ||
            // Like the database (M5 step 9): a secret timer's lines are the GM's alone.
            table === 'status_secrets' ||
            // Like the database (LU7, private.log_audience_mentors): a mentor's lines are the GM's alone (hard rule 5).
            table === 'mentors' ||
            // Like the database (KG-2): a secret condition's truth is the GM's alone.
            table === 'status_hidden_parts' ||
            // Like the database (M5 step 10): where an expedition started is the GM's alone (DG9).
            table === 'expedition_places' ||
            // Like the database (M5 step 11): places and where groups are are the GM's lines alone.
            table === 'places' ||
            table === 'place_notes' ||
            table === 'group_places' ||
            // Like the database (December step 4, piece c): a move's record (the way taken) is the GM's alone.
            table === 'place_moves' ||
            table === 'place_pieces' ||
            table === 'piece_shows' ||
            table === 'town_piece_shows' ||
            table === 'place_row_shows' ||
            table === 'place_rows_ahead' ||
            table === 'place_units_gone' ||
            // Like the database (#1825): a player is never told that their adds made a note.
            table === 'added_note_marks' ||
            table === 'magic_row_shows' ||
            table === 'picture_shows' ||
            // Like the database (fm-1): the GM's part of a travel row is the GM's alone.
            table === 'travel_group_secrets' ||
            table === 'place_rule_switches' ||
            table === 'exploration_choices' ||
            table === 'knowledge_shares' ||
            // Like the database (W12): a shop's stock lines are the GM's alone (whether players read a thing coming in is open).
            table === 'shop_stock' ||
            // Like the database (#2257): what the GM set in a town's shop is the GM's alone.
            table === 'town_shop_marks' ||
            // Like the database (#2252): the GM's answer to an arrival, and the art tied to it.
            table === 'town_arrivals' ||
            // Like the database (M5b step g3): pins and rows read by hand are the GM's alone.
            table === 'table_pins' ||
            table === 'table_reads' ||
            // Like the database (M5b step 2): waiting encounters are the GM's alone.
            table === 'waiting_encounters' ||
            // Like the database (G-225, EN2): a dismissed check's line is the GM's alone.
            table === 'check_dismissals' ||
            // Like the database (EB8): a way's state, its line included, is the GM's alone.
            table === 'way_states' ||
            // Like the database (DM-C): a grid, a move and a reveal hold squares; their lines are the GM's alone.
            table === 'level_grids' ||
            table === 'grid_moves' ||
            table === 'grid_reveals' ||
            table === 'level_grid_views' ||
            // Like the database (M10 of the Scene build): a plan holds squares, so its lines are the GM's alone.
            table === 'group_plans' ||
            // Like the database (M9 of the Scene build): what the GM did with a timer is the GM's alone; members read the row.
            table === 'campaign_timers' ||
            // Like the database (M13 of the Scene build): that a night is open, and whether it is broken, is the GM's alone.
            table === 'group_nights' ||
            // Like the database (M14 of the Scene build): which rule caught whom is the GM's alone, an open rule's too.
            table === 'rule_hits' ||
            // Like the database (M12 of the Scene build): a trap's state is the GM's alone; what players may read of a spring is
            // trap_spring_lines, everyone's, and held back until its row is shown (./fakeDb/eventsRead.ts).
            table === 'trap_changes' ||
            // Like the database (DT-A): the familiar mark, a way's reveal and a door's state are the GM's alone.
            table === 'turn_states' ||
            table === 'way_reveals' ||
            table === 'door_states' ||
            table === 'group_sights' ||
            // Like the database (#2265): the GM's words on an item at a service.
            table === 'town_left_answers' ||
            // Like the database (EN2, enc-21): the reaction's line is the GM's alone; surprise, distance and initiative are everyone's.
            (table === 'encounter_answers' && row.kind === 'reaction') ||
            // Like the database (M5b step 1): Lost lines are the GM's (players read the state itself). So is a change
            // to a travel row that isn't a travel command's own line or its undo (fm-1: an activity's cost, a secret
            // activity the GM accepted).
            (table === 'travel_groups' && !groupLine) ||
            table === 'group_lost' ||
            (table === 'assets' && !['portrait', 'sigil'].includes(String(row.kind))) ||
            // Like the database (look-back review of #437): a patch's targets decide too (any campaign using the pack),
            // on the row before and after (local review of #629: `before` must not carry a hidden patch to everyone).
            (table === 'library_entries' &&
              // #2157: and a line whose old or new words hold a link mark is the GM's (Undo writes those words back).
              [before, after].some((r) => r && (!playerFacingIn(tables, r, () => true) || holdsMark([r.name, r.data])))) ||
            // Like the database (M5 step 6): a reminder's lines are everyone's only while it's public before and after.
            (table === 'reminders' && !((!before || before.is_public === true) && (!after || after.is_public === true)))
        ? 'gm'
        : // Like private.log_audience (M13 of the Scene build): what a character got in a night, and every Undo of it.
          // And every line of a character's own trade, such as a purchase, and of its Undo (#2259, #2266, #2269).
          // mirrors: private.log_audience from 20270102001770_town_2259_buy.sql
          // mirrors: private.log_audience_actors from 20270102001940_town_2274_heal.sql
          (table === 'actors' || carried) && (!approved || ownFind || isOwnTrade(tag?.type) || isOwnTrade(reverting?.type) || (table !== 'character_rests' && (tag?.type === 'night.slept' || isNightResult(tables.events, reverting))))
          ? (table === 'actors' ? row.owner_type : carrier?.owner_type) === 'user'
            ? 'owner'
            : 'gm'
          : 'all';
    // Like the database (#1591): a character's line for everyone holds no send-back note.
    if (table === 'actors' && audience === 'all') {
      const kept = withoutSendBackNote(before, after, changedBefore, changedAfter);
      if (!kept) return;
      changedBefore = kept.before;
      changedAfter = kept.after;
    }
    nextSeq();
    const event: Row = {
      id: `event-${seq}`,
      seq,
      campaign_id: campaignId,
      type: tag?.type ?? `${table}.${before && after ? 'update' : after ? 'insert' : 'delete'}`,
      level: reverting ? reverting.level : tag?.level === 'simple' ? 'simple' : 'verbose',
      actor_user_id: me(),
      target_table: table,
      target_id: row.id ?? row.actor_id ?? null,
      before: changedBefore,
      after: changedAfter,
      // Like the database: only the GM's changes can be fiat.
      fiat: !!tag?.fiat && isGmOf(campaignId),
      // A spend's few words (December step 6b) when it isn't a GM ruling with its own reason.
      // A purse function's own words (a spend's, a move's "with:…") win over a GM ruling's reason, as the database has it.
      reason: tag?.whatFor ?? (tag?.fiat && isGmOf(campaignId) && tag.reason ? tag.reason : null),
      reverts_event_id: reverting?.id ?? null,
      audience,
      owner_user_id:
        audience === 'owner'
          ? ((shareLine ? shareLine.owner : table === 'purses' ? purseOwner(row) : table === 'earlier_rolls' || (table === 'requests' && isTownRequest(row.kind)) || table === 'character_settlements' || table === 'town_rooms' || table === 'town_nights' || table === 'lifestyle_picks' || table === 'lifestyle_days' || table === 'town_rests' || table === 'town_rest_gains' || table === 'town_leavings' || table === 'town_deposits' || table === 'town_coin_asks' || table === 'town_left_items' || table === 'finds_seen' || table === 'patron_standings' || table === 'spell_books' || table === 'spell_failures' || table === 'spell_risks' || table === 'xp_shares' || table === 'given_levels' || table === 'trainings' || table === 'level_ups' ? markOwner(row) : carried ? carrier?.owner_user_id : (row.owner_user_id ?? row.requester_id ?? (sent ?? row).player_user_id ?? row.by_user_id)) ?? null)
          : null,
      // Like the database (fm-1): a group's line keeps its group and who was in it then; a note's copies its entry's.
      group_number: suggestionLine ? suggestionLine.group : shareLine ? null : groupLine ? Number(row.group_number) : null,
      group_user_ids: suggestionLine ? suggestionLine.readers : shareLine ? shareLine.readers : audience !== 'group' ? null : table === 'notes' ? ((row.group_user_ids as string[] | null) ?? []) : table === 'scene_votes' ? sceneVoteReaders(tables, row) : groupReaders(campaignId, Number(row.group_number)),
      // Like the database (private.log_reveal_check_results): a secret check result's lines wait for Downtime (or show
      // while the result is open: ./fakeDb/eventsRead.ts), an open check's show now.
      reveal_at: table === 'check_results' && (row.secret !== false || isTownCheck(row.check_key)) ?'downtime' : 'now',
      request_id: tag?.requestId ?? null,
      created_at: new Date().toISOString(),
    };
    tables.events.push(event);
    if (table === 'actors' && before && after) coinAtStart.follows(before, after, tag, reverting);
    if (table === 'party_group_members' && before && after) carryIntoGroup(after, Number(before.group_number), reverting ? Number(reverting.seq) : null);
    for (const watcher of watchers) {
      if (watcher.timer) {
        // A vote's pause has its line on the timer's row and does not change it.
        if (watcher.campaignId === campaignId && table === 'campaign_timers' && row.vote === undefined && tables.members.some((m) => m.campaign_id === campaignId && m.user_id === watcher.me)) queueMicrotask(() => watcher.onNew());
        continue;
      }
      // Like the database's private.tick_place_rule_switch (dec-7 piece 3): a switch on a place's rule ticks every
      // group's signal, so players' screens read again though the line itself is the GM's. So does a piece of a place in
      // town shown or hidden (private.tick_town_piece_show, …_dec_3_w4b_w4c_place_in_town.sql).
      // mirrors: private.tick_town_piece_show from 20261115130000_dec_3_w4b_w4c_place_in_town.sql
      if (watcher.campaignId === campaignId && (watcher.ticks || mayRead(event, watcher.me) || (table === 'place_rule_switches' && (after ?? before)?.which !== 'encounters') || table === 'town_piece_shows' || table === 'place_row_shows')) queueMicrotask(() => watcher.onNew(watcher.log ? { new: structuredClone(event) } : undefined));
      // A picture shown, hidden or undone (#1673) moves its group's signal, and only that reaches the players.
      // mirrors: private.tick_picture_show from 20261226021551_m3_1664_shown_picture.sql
      if (table === 'picture_shows' && watcher.campaignId === campaignId && watcher.onSignal) queueMicrotask(watcher.onSignal);
    }
    // Like the triggers spell_books_follow and spell_list_follows (#996): the old list and the books, kept equal.
    if (table === 'actors' && after && JSON.stringify(before?.spell_book ?? []) !== JSON.stringify(after.spell_book ?? [])) books.booksFollowList(after, event, reverting);
    if (table === 'spell_books' && after && (!before || JSON.stringify([before.spells, before.undone]) !== JSON.stringify([after.spells, after.undone]))) books.listFollowsBooks(after.actor_id, tag, reverting);
  };
  // Like the database: an entry's gmOnly fields (and the list) are kept apart, where players can't read them.
  const splitHidden = (entry: Row, dataChanged: boolean) => {
    const data = (entry.data ?? {}) as Row;
    // A rules set's GM-only sections are kept apart too (2026-10-23).
    // Special seasons' start chances and encounter swaps are the GM's (2026-10-30): the whole section is kept apart,
    // and players get it without them.
    const forPlayers = (seasons: unknown) =>
      Array.isArray(seasons) ? seasons.map((s) => (s && typeof s === 'object' ? Object.fromEntries(Object.entries(s as Row).filter(([k]) => k !== 'start' && k !== 'encounterSwap')) : s)) : seasons;
    const seasonsLeak = entry.kind === 'rulesSet' && JSON.stringify(forPlayers(data.specialSeasons)) !== JSON.stringify(data.specialSeasons);
    // A rules set's GM reference is kept apart when a panel in it is the GM's (LR-10, G-247): players get the open ones.
    const panelsLeak = entry.kind === 'rulesSet' && 'gmReference' in data && JSON.stringify(gmReferenceForPlayers(data.gmReference)) !== JSON.stringify(data.gmReference);
    const playersOverrides = entry.kind === 'rulesSet' ? overridesForPlayers(data, forPlayers) : null;
    const overridesLeak = playersOverrides !== null && JSON.stringify(playersOverrides) !== JSON.stringify(data.byOption);
    const sections =
      entry.kind === 'rulesSet'
        ? Object.entries(data)
            .filter(([key, value]) => RULES_SET_SECRET_SECTIONS.includes(key) || (key === 'specialSeasons' && seasonsLeak) || (key === 'gmReference' && panelsLeak) || (key === 'betweenAdventures' && checksLeak(value)) || (value !== null && typeof value === 'object' && (value as Row).gmOnly === true))
            .map(([key]) => key)
            // An optional rule's override that carries a hidden section is kept apart whole; players get it without.
            .concat(overridesLeak ? ['byOption'] : [])
        : // A patron's cult and stat block are the GM's (20261111130000_dec_1a_patrons.sql).
          entry.kind === 'patron'
          ? PATRON_GM_FIELDS.filter((key) => key in data)
          : // An item's startsUnidentified is always the GM's (#375, …_af_375_starts_unidentified.sql; ⚑ B-3 = A).
            entry.kind === 'item' && 'startsUnidentified' in data
            ? ['startsUnidentified']
            : [];
    if (Array.isArray(data.gmOnly) || sections.length > 0) {
      const names = [...(Array.isArray(data.gmOnly) ? (data.gmOnly as unknown[]).map(String) : []), ...sections];
      const hidden: Row = Array.isArray(data.gmOnly) ? { gmOnly: data.gmOnly } : {};
      const visible: Row = {};
      for (const [key, value] of Object.entries(data)) {
        if (names.includes(key)) hidden[key] = value;
        else if (key !== 'gmOnly') visible[key] = value;
      }
      // Like the database (KG-2, private.split_hidden_fields): a secret condition's readable part keeps its gmOnly list,
      // so the read rule tells it from the data alone (playerFacingEntry).
      if (entry.kind === 'condition' && Array.isArray(data.gmOnly)) visible.gmOnly = data.gmOnly;
      // One labelled custom field (`"fields.<label>"`, G-70; …_g70_one_hidden_field.sql): players keep the rest of
      // `fields`, and the hidden part holds the whole block, so the GM's merge gives every field back.
      const labels = oneHiddenLabels(data, names);
      if (labels.length > 0) {
        hidden.fields = data.fields;
        visible.fields = Object.fromEntries(Object.entries(data.fields as Row).filter(([label]) => !labels.includes(label)));
      }
      // Players receive a rules set's magicItems.charges (2026-10-23); the rest of magicItems stays the GM's.
      const magic = data.magicItems as Row | undefined;
      if (entry.kind === 'rulesSet' && magic && typeof magic.charges === 'object') visible.magicItems = { charges: magic.charges };
      // A special seasons list the rules set's own gmOnly names stays the GM's whole (#764, …_fx2_764_listed_seasons_hidden.sql).
      if (seasonsLeak && !(Array.isArray(data.gmOnly) && (data.gmOnly as unknown[]).map(String).includes('specialSeasons'))) {
        visible.specialSeasons = forPlayers(data.specialSeasons);
      }
      // Players keep a rules set's open panels, unless its own gmOnly list names the whole GM reference (LR-10).
      const panels = panelsLeak ? gmReferenceForPlayers(data.gmReference) : null;
      if (panels && panels.length > 0 && !(Array.isArray(data.gmOnly) && (data.gmOnly as unknown[]).map(String).includes('gmReference'))) visible.gmReference = panels;
      if (overridesLeak) visible.byOption = playersOverrides;
      // The checks of a town are the GM's; players keep the rest of the section (#2277).
      if (entry.kind === 'rulesSet' && checksLeak(data.betweenAdventures) && data.betweenAdventures.gmOnly !== true && !(Array.isArray(data.gmOnly) && (data.gmOnly as unknown[]).map(String).includes('betweenAdventures'))) {
        visible.betweenAdventures = betweenAdventuresForPlayers(data.betweenAdventures);
      }
      entry.data = visible;
      tables.library_entry_secrets = tables.library_entry_secrets.filter((s) => s.id !== entry.id);
      tables.library_entry_secrets.push({ id: entry.id, pack_id: entry.pack_id, data: hidden });
    } else if (dataChanged) {
      tables.library_entry_secrets = tables.library_entry_secrets.filter((s) => s.id !== entry.id);
    }
  };
  const importPack = (args: Row): Result => {
    const user = me();
    const meta = args.meta as Row;
    const entries = args.entries as Row[];
    if (!user) return { data: null, error: { message: 'Sign in first.', code: '42501' } };
    if (!Array.isArray(entries) || entries.length === 0) return { data: null, error: { message: 'A pack needs at least one entry.' } };
    const refused = packRefused(meta, entries, Boolean(args.replace_pack_id));
    if (refused) return { data: null, error: refused };
    const kinds = ['fieldTemplate', 'item', 'class', 'xpTable', 'rulesSet', 'condition', 'lightType', 'statBlock', 'table', 'calendar', 'option', 'race', 'spell', 'spellList', 'treasureType', 'startingKit', 'hook', 'traitList', 'gmReferencePanel', 'location', 'patch', 'patron', 'route', 'adventureHook', 'map', 'npc', 'shop'];
    if (entries.some((e) => !kinds.includes(String(e.kind)))) return { data: null, error: { message: 'invalid kind' } };
    const now = new Date().toISOString();
    const details = {
      name: meta.name,
      version: meta.version ?? '',
      kind: meta.kind ?? 'setting',
      format_version: meta.format_version ?? 1,
      source: meta.source ?? '',
      notes: meta.notes ?? '',
      extra_meta: meta.extra ?? {},
      // Later than every line of the log, as on the database: a send from before this save reads as before it (#2097).
      updated_at: new Date(Math.max(Date.now(), ...tables.events.map((e) => (Date.parse(String(e.created_at)) || 0) + 1))).toISOString(),
    };
    let packId: string;
    if (args.replace_pack_id) {
      const pack = tables.packs.find((x) => x.id === args.replace_pack_id && x.owner_user_id === user);
      if (!pack) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      // Like private.bump_pack_content_rev: its entries change with every save.
      Object.assign(pack, details, { content_rev: Number(pack.content_rev ?? 0) + 1 });
      packId = String(pack.id);
      for (const id of gmImagesOf(tables.library_entries.filter((e) => e.pack_id === packId))) gmImages.add(`${packId}/${id}`);
      const keep = new Set(entries.map((e) => `${String(e.kind)}/${String(e.pack_entry_id)}`));
      // Like the database (#316): an entry the file leaves out that the app names in meta.keep stays, marked removed.
      const spared = new Set((Array.isArray(meta.keep) ? (meta.keep as Row[]) : []).map((k) => `${String(k.kind)}/${String(k.pack_entry_id)}`));
      const stays = (e: Row) => e.pack_id !== packId || keep.has(`${String(e.kind)}/${String(e.pack_entry_id)}`) || spared.has(`${String(e.kind)}/${String(e.pack_entry_id)}`);
      for (const e of tables.library_entries) if (!stays(e)) keepTrueCategory(tables, e);
      tables.library_entries = tables.library_entries.filter(stays);
      for (const e of tables.library_entries) {
        if (e.pack_id === packId && !keep.has(`${String(e.kind)}/${String(e.pack_entry_id)}`)) e.removed = true;
      }
    } else {
      packId = newId('pack');
      tables.packs.push({ id: packId, owner_user_id: user, campaign_id: null, created_at: now, ...details });
    }
    // Like the database (spec review, finding 3): on a save over a stored pack, an entry of the file that meta.restore_kept
    // names is written as it is and marked removed (an Update's Undo writing back a kept entry); a new import ignores it.
    const restored = new Set(
      (args.replace_pack_id && Array.isArray(meta.restore_kept) ? (meta.restore_kept as Row[]) : []).map((k) => `${String(k.kind)}/${String(k.pack_entry_id)}`),
    );
    for (const e of entries) {
      const removed = restored.has(`${String(e.kind)}/${String(e.pack_entry_id)}`);
      const found = tables.library_entries.find((x) => x.pack_id === packId && x.kind === e.kind && x.pack_entry_id === e.pack_entry_id);
      if (found) {
        keepTrueCategory(tables, found, e.data);
        Object.assign(found, { name: e.name, data: e.data, removed });
        splitHidden(found, true);
      } else {
        const made: Row = { id: newId('entry'), pack_id: packId, kind: e.kind, pack_entry_id: e.pack_entry_id, name: e.name, data: e.data, removed };
        splitHidden(made, false);
        tables.library_entries.push(made);
      }
    }
    return { data: packId, error: null };
  };
  // Like private.reveal_check_results (#1589): going into Downtime opens the campaign's check results so far, undone ones
  // left out; an Undo that goes back into it opens only what a Start downtime that stands had opened.
  // mirrors: private.reveal_check_results from 20261225030000_fix_1589_downtime_undo_checks.sql
  const openCheckResults = (campaignId: unknown, byUndo = false) => {
    for (const r of tables.check_results) {
      if (r.campaign_id !== campaignId || r.revealed || r.undone || isTownCheck(r.check_key)) continue;
      if (!byUndo || openedByDowntime(tables, r)) r.revealed = true;
    }
  };
  // Like private.unreveal_check_results (#1589): an Undo that leaves Downtime closes each secret result which was recorded
  // closed, not shown by hand, and opened by no Downtime that stands; an undone one too.
  // mirrors: private.unreveal_check_results from 20261225030000_fix_1589_downtime_undo_checks.sql
  const closeCheckResults = (campaignId: unknown) => {
    for (const r of tables.check_results) {
      if (r.campaign_id !== campaignId || !r.revealed || r.secret === false || r.revealed_by_hand) continue;
      const made = tables.events.find((e) => e.target_table === 'check_results' && e.target_id === r.id && !e.before);
      if (made && (made.after as Row).revealed === false && !openedByDowntime(tables, r)) r.revealed = false;
    }
  };
  const undo = (eventId: string, tag: { type: string; level: string; requestId: string } | null): Result => {
    const picked = tables.events.find((e) => e.id === eventId);
    // Like the database (review of #475, finding 4): an undo filed under the very request id of what it undoes is that
    // request again, not an undo of it, and is refused.
    if (picked?.request_id && tag?.requestId === picked.request_id) return { data: null, error: { message: 'That request was already made.' } };
    const user = me();
    const gm = picked && tables.members.some((m) => m.campaign_id === picked.campaign_id && m.user_id === user && m.base_role === 'gm');
    if (!picked || !(gm || picked.actor_user_id === user)) {
      return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    // Like the database (fm-1, private.undo_own_march): a player undoes their own forced march only on a line they
    // read as one of the group's players, and while they are still in that group.
    const march = picked.type === 'travel.forceMarch';
    if (march && picked.target_table === 'travel_groups' && !gm && !(inGroupThen(picked, user) && playsInGroup(picked.campaign_id, Number(picked.group_number)))) {
      return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    let changes = tables.events
      // Like the database: one action's changes share its request id AND its author.
      .filter((e) => e.id === picked.id || (picked.request_id && e.request_id === picked.request_id && e.actor_user_id === picked.actor_user_id))
      .sort((a, b) => Number(b.seq) - Number(a.seq));
    // mirrors: public.undo_request from 20270102001850_town_2265_left_items.sql
    const leftBack = leftItems.undo(picked, { type: 'event.undo', level: tag?.level ?? 'simple', requestId: crypto.randomUUID() } as Tag);
    if (leftBack) return leftBack;
    const partBack = marks.undoMarkedPart(picked, tag);
    if (partBack) return partBack;
    const deathBack = death.undo(picked, !!gm, { type: 'event.undo', level: tag?.level ?? 'simple', requestId: crypto.randomUUID() } as Tag);
    if (deathBack) return deathBack;
    const playerBack = removal.undo(changes, tag);
    if (playerBack) return playerBack;
    const rowOf = (e: Row) => tables[e.target_table as (typeof LOGGED)[number]].find((r) => (r.id ?? r.actor_id) === e.target_id);
    // A night (#1804): the Undo stands on what came after it.
    // mirrors: private.undo_as_gm from 20270102001700_town_2258_pay_any_coins.sql
    const nightStays = nightUndoRefusal(tables, changes);
    if (nightStays) return { data: null, error: { message: nightStays } };
    // The Undo of a payment (#2258): src/testing/fakeDb/payment.ts. Its lines go under an id of the database's own.
    const payment = isPayment(tables.events, picked);
    if (payment) {
      const stays = paymentUndoRefusal(picked, changes, !!gm, (id) => ownsPurse(tables.purses.find((p) => p.id === id) ?? {}));
      if (stays) return stays;
      tag = { type: tag?.type ?? 'event.undo', level: tag?.level ?? 'simple', requestId: crypto.randomUUID() };
    }
    if (coinAtStart.gone(changes)) return { data: null, error: { message: "That's changed since. Undo the later change first." } };
    // Like private.trap_change_rules (#1796): a trap changed since stays as it is.
    const trapStays = gm ? trapUndoRefusal(tables, changes) : null;
    if (trapStays) return { data: null, error: { message: trapStays } };
    // A group's one answer (#1662): the player who gave it, while they are the caller of everyone it was for.
    // mirrors: private.undo_group_rest from 20261226021553_m6_1662_group_rest.sql
    if (picked.type === 'rest.answerGroup' && !picked.reverts_event_id && !gm) {
      const theirs = changes.every((e) => e.target_table === 'character_rests' && callerOf(tables, picked.campaign_id, groupNumberOf(rowOf(e)?.actor_id)) === user);
      if (!theirs) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    // Like private.coin_action_lines (the lead, 2026-11-13): an Undo of a coin line can't itself be undone. The GM reads
    // why; a player picking their own reversal gets the plain refusal, as the database's own path gives them.
    if (!payment && picked.target_table === 'purses' && picked.reverts_event_id) {
      return gm
        ? { data: null, error: { message: "An Undo of coin can't be undone. Move the coin again instead." } }
        : { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    // Like private.coin_action_lines (review, 2026-11-13): a coin action is undone only exactly as the purse functions
    // made it: its request id, no reversal in it, every line on a purse and of one type, a spend, add or remove one line,
    // a give or take exactly two lines on two purses balancing coin by coin. Like private.undo_coin_checked, its
    // reversal lines are filed under an id of the database's own, never the device's.
    // Like private.divide_action_lines (MG-1): a division goes back whole, only exactly as public.divide_stash made it
    // (every line a stash.divide change to a purse or a line, none a reversal, the coin balancing); for a player, while
    // every character it reached is still open to coin. Its reversal lines go under an id of the database's own.
    if (picked.type === 'stash.divide' && !picked.reverts_event_id) {
      tag = { type: tag?.type ?? 'event.undo', level: tag?.level ?? 'simple', requestId: crypto.randomUUID() };
      const totals = new Map<string, number>();
      for (const e of changes.filter((c) => c.target_table === 'purses')) {
        const was = ((e.before as Row | null)?.coins ?? {}) as Record<string, number>;
        const now = ((e.after as Row | null)?.coins ?? {}) as Record<string, number>;
        for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) totals.set(k, (totals.get(k) ?? 0) + Number(now[k] ?? 0) - Number(was[k] ?? 0));
      }
      const shaped =
        !!picked.request_id && [...totals.values()].every((n) => n === 0) &&
        changes.every((e) => e.type === 'stash.divide' && ['purses', 'inventory_lines'].includes(String(e.target_table)) && e.before && e.after && !e.reverts_event_id);
      if (!shaped) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      if (!gm && changes.some((e) => e.target_table === 'purses' && !mayReceiveCoin(tables.purses.find((p) => p.id === e.target_id) ?? {}))) {
        return { data: null, error: { message: "That's changed since. Undo the later change first." } };
      }
    } else if (!payment && (picked.target_table === 'purses' || changes.some((e) => e.target_table === 'purses'))) {
      tag = { type: tag?.type ?? 'event.undo', level: tag?.level ?? 'simple', requestId: crypto.randomUUID() };
      const coinTypes = ['purse.add', 'purse.remove', 'purse.spend', 'purse.give', 'purse.take'];
      const single = ['purse.add', 'purse.remove', 'purse.spend'].includes(String(picked.type));
      const totals = new Map<string, number>();
      for (const e of changes) {
        const was = ((e.before as Row | null)?.coins ?? {}) as Record<string, number>;
        const now = ((e.after as Row | null)?.coins ?? {}) as Record<string, number>;
        for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) totals.set(k, (totals.get(k) ?? 0) + Number(now[k] ?? 0) - Number(was[k] ?? 0));
      }
      const balanced = [...totals.values()].every((n) => n === 0);
      const shaped =
        !!picked.request_id && !picked.reverts_event_id && coinTypes.includes(String(picked.type)) &&
        changes.every((e) => e.target_table === 'purses' && e.type === picked.type && !e.reverts_event_id) &&
        (single ? changes.length === 1 : changes.length === 2 && new Set(changes.map((e) => e.target_id)).size === 2 && balanced);
      if (!shaped) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      // mirrors: private.undo_own_coin_add from 20261229000060_plt10_1825_players_add_coin_and_items.sql
      if (!gm && picked.type === 'purse.add' && !ownsPurse(tables.purses.find((p) => p.id === picked.target_id) ?? {})) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      // For a player, as the purses are now: their own side still theirs and in play, a give's receiver still open.
      if (!gm) {
        const way = (e: Row) => {
          const was = ((e.before as Row | null)?.coins ?? {}) as Record<string, number>;
          const now = ((e.after as Row | null)?.coins ?? {}) as Record<string, number>;
          return Math.sign([...new Set([...Object.keys(was), ...Object.keys(now)])].reduce((sum, k) => sum + Number(now[k] ?? 0) - Number(was[k] ?? 0), 0));
        };
        const stale = changes.some((e) => {
          const purse = tables.purses.find((p) => p.id === e.target_id);
          if (!purse) return false;
          const w = way(e);
          if ((picked.type === 'purse.spend' || picked.type === 'purse.give') && w < 0) return !ownsPurse(purse);
          if (picked.type === 'purse.give' && w > 0) return !mayReceiveCoin(purse);
          if (picked.type === 'purse.take' && w > 0) return !ownsPurse(purse);
          return false;
        });
        if (stale) return { data: null, error: { message: "That's changed since. Undo the later change first." } };
      }
    }
    // Like private.coin_action_lines (the lead, 2026-11-13): a player's take goes back only while they may still read
    // the purse it came from (the stash; never another player's character, Down or dead too: #1871).
    if (!gm && picked.type === 'purse.take') {
      const source = changes.find((e) => {
        const was = ((e.before as Row | null)?.coins ?? {}) as Record<string, number>;
        const now = ((e.after as Row | null)?.coins ?? {}) as Record<string, number>;
        return Object.keys(was).some((k) => Number(now[k] ?? 0) < Number(was[k]));
      });
      const purse = source ? tables.purses.find((p) => p.id === source.target_id) : undefined;
      if (purse && (!mayReadPurseRow(purse) || !mayReceiveCoin(purse))) return { data: null, error: { message: "That's changed since. Undo the later change first." } };
    }
    // Like the database: a drop or a gift outside the party are the deletions that can be undone (ruled
    // 2026-10-25); a line the action both made and removed (part of a stack given away) is left out.
    const lists = undoListsNow();
    const drop = lists.deletions.includes(String(picked.type));
    const removed = new Set(changes.filter((e) => !e.after && e.target_table === 'inventory_lines').map((e) => e.target_id));
    const passing = new Set(changes.filter((e) => !e.before && e.target_table === 'inventory_lines' && removed.has(e.target_id)).map((e) => e.target_id));
    if (drop) changes = changes.filter((e) => !(['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && passing.has(e.target_id)));
    const dropped = changes.filter((e) => !e.after && e.target_table === 'inventory_lines');
    const refused = (message: string): Result => ({ data: null, error: { message } });
    // Like the database: part of a stack moved (ruled 2026-10-26) merges back while it's as the move left it.
    const splits = new Set(
      picked.type === lists.split ? changes.filter((e) => !e.before && e.after && e.target_table === 'inventory_lines').map((e) => e.target_id) : [],
    );
    // Like private.given_left (5b): what's left of a moved line, refused if some was passed on or there's more of it.
    const givenLeft = (moved: Row): { back?: { left: number; of: number; name: string; by: string }; refusal?: string } => {
      const row = rowOf(moved);
      if (!row || Number(row.qty) < 1) return { refusal: 'None of it is left, so nothing can come back.' };
      const later = tables.events.filter((e) => e.target_table === 'inventory_lines' && e.target_id === moved.target_id);
      if (later.some((e) => Number(e.seq) > Number(moved.seq) && ['inventory.move', 'inventory.giveAway'].includes(String(e.type)) && e.after && 'qty' in (e.after as Row))) {
        return { refusal: "Some of it was passed on since, so it can't go back. Undo that first." };
      }
      const counted = later.filter((e) => Number(e.seq) <= Number(moved.seq) && e.after && 'qty' in (e.after as Row)).sort((a, b) => Number(b.seq) - Number(a.seq))[0];
      const of = counted ? Number((counted.after as Row).qty) : Number(row.qty);
      if (Number(row.qty) > of) return { refusal: "That's changed since. Undo the later change first." };
      const by = String(tables.actors.find((a) => a.id === row.actor_id)?.name ?? tables.locations.find((l) => l.id === row.location_id)?.name ?? '');
      return { back: { left: Number(row.qty), of, name: String(row.name), by } };
    };
    let cameBack: { left: number; of: number; name: string; by: string } | null = null;
    let used = 0;
    for (const change of changes.filter((e) => e.target_table === 'inventory_lines' && splits.has(e.target_id) && !e.before)) {
      if (tables.events.some((e) => e.reverts_event_id === change.id)) return refused('That was already undone.');
      const row = rowOf(change);
      if (!row) return refused('None of it is left, so nothing can come back.');
      const expected: Row = {};
      for (const e of [...changes].reverse()) if (e.target_id === change.target_id && e.after) Object.assign(expected, e.after);
      if (Object.keys(expected).some((key) => key !== 'updated_at' && key !== 'qty' && JSON.stringify(row[key]) !== JSON.stringify(expected[key]))) {
        return refused("The part that was moved has changed since, so it can't go back.");
      }
      const left = givenLeft(change);
      if (left.refusal) return refused(left.refusal);
      cameBack = left.back!;
      used = cameBack.of - cameBack.left;
    }
    // Like private.undo_check_join and private.undo_unjoin (Q2, sw-4, sw-9): a joined stack gives back what's left of the
    // added part, never going below what it had; a whole line a move merged in is made again with it.
    const joinChanges = changes.filter((e) => e.target_table === 'inventory_lines' && isJoin(String(picked.type), { before: e.before, after: e.after }, lists));
    const mergedChanges = joinChanges.length > 0 && picked.type === lists.split ? changes.filter((e) => e.target_table === 'inventory_lines' && !e.after) : [];
    const unjoins: { row: Row; change: Row; left: number }[] = [];
    for (const change of joinChanges) {
      if (tables.events.some((e) => e.reverts_event_id === change.id)) return refused('That was already undone.');
      const row = rowOf(change);
      if (!row || Number(row.qty) < 1) return refused('None of it is left, so nothing can come back.');
      const handedOn = tables.events.some(
        (e) =>
          e.target_table === 'inventory_lines' &&
          e.target_id === change.target_id &&
          Number(e.seq) > Number(change.seq) &&
          !e.reverts_event_id &&
          e.request_id !== picked.request_id &&
          !!e.after &&
          ['actor_id', 'location_id', 'name', 'item_data'].some((key) => key in (e.after as Row)),
      );
      if (handedOn) return refused("It's changed since, so it can't go back.");
      // Like private.joined_left: some of it handed on (a give, or out of the party) refuses; moved within the same
      // pack (into a bag, onto another stack there) only leaves fewer here (sw-4).
      const gaveSome = tables.events.some((e) => {
        const was = (e.before ?? {}) as Row;
        const now = (e.after ?? {}) as Row;
        if (e.target_table !== 'inventory_lines' || e.target_id !== change.target_id || Number(e.seq) <= Number(change.seq) || e.reverts_event_id) return false;
        if (!['inventory.move', 'inventory.giveAway'].includes(String(e.type)) || !('qty' in now) || Number(now.qty) >= Number(was.qty)) return false;
        const others = tables.events.filter((o) => o.request_id === e.request_id && o.target_table === 'inventory_lines' && o.target_id !== change.target_id && o.after);
        const handed = others.map((o) => ({ ...(o.after as Row), ...(o.before === null ? {} : (tables.inventory_lines.find((l) => l.id === o.target_id) ?? {})) }));
        return handed.some((h) => !!h.given_to || (h.actor_id ?? null) !== (row.actor_id ?? null) || (h.location_id ?? null) !== (row.location_id ?? null));
      });
      if (gaveSome) return refused("Some of it was given on since, so it can't go back.");
      const had = Number((change.before as Row).qty);
      const added = Number((change.after as Row).qty) - had;
      const left = Math.min(added, Number(row.qty) - had);
      // mirrors: private.undo_check_join from 20270102001770_town_2259_buy.sql
      if (left >= 1 && left < added && picked.type === 'shop.buy') return refused("That's changed since. Undo the later change first.");
      if (left < 1) return refused('None of it is left, so nothing can come back.');
      const by = String(tables.actors.find((a) => a.id === row.actor_id)?.name ?? tables.locations.find((l) => l.id === row.location_id)?.name ?? '');
      cameBack = { left, of: added, name: String(row.name), by };
      used = added - left;
      unjoins.push({ row, change, left });
    }
    if (mergedChanges.some((change) => rowOf(change))) return refused("That's changed since. Undo the later change first.");
    changes = changes.filter((e) => !joinChanges.includes(e) && !mergedChanges.includes(e));
    // Like private.undo_body and private.undo_check_garb (LU12a, deletion exception 5): a level's garb lines come out
    // while untouched (version 1, no later change from another request, nothing inside); once touched, nothing is undone.
    // So does the line that a purchase made (#2259).
    // mirrors: private.undo_body from 20270102002260_db_2185_characters_in_one_order.sql
    const garbMade = picked.type === 'level.confirm' || picked.type === 'shop.buy' ? changes.filter((e) => !e.before && e.after && e.target_table === 'inventory_lines') : [];
    const garbIds = new Set(garbMade.map((e) => e.target_id));
    for (const change of garbMade) {
      const stays = picked.type === 'shop.buy' ? boughtStays(tables as unknown as Record<string, Row[]>, change) : null;
      if (stays) return refused(stays);
      if (picked.type === 'shop.buy') continue;
      if (tables.events.some((e) => e.reverts_event_id === change.id)) return refused('That was already undone.');
      const row = rowOf(change);
      const later = tables.events.some((e) => ['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === change.target_id && Number(e.seq) > Number(change.seq) && e.request_id !== change.request_id);
      if (!row || Number(row.version ?? 1) !== 1 || later || tables.inventory_lines.some((l) => l.container_line_id === change.target_id)) return refused('The garb has been used since. Put it back first.');
    }
    changes = changes.filter((e) => !(['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && garbIds.has(e.target_id)));
    // Like private.place_row_show_rules (M1 of the Scene build) and private.picture_show_rules (M3): what an earlier group of that number was shown is kept as it is.
    if (changes.some((e) => ['place_row_shows', 'place_rows_ahead', 'picture_shows'].includes(String(e.target_table)) && rowOf(e)?.replaced === true)) return refused('That group has changed since.');
    // And a row shown to one group is not shut by an Undo while it is open to everyone (#2244).
    if (changes.some((e) => {
      const row = e.target_table === 'place_row_shows' ? rowOf(e) : undefined;
      const shuts = row?.shown === true && !row.undone && Number(row.group_number) > 0 && (e.before as Row | null)?.shown !== true;
      return shuts && tables.place_row_shows.some((z) => z.place_id === row.place_id && Number(z.group_number) === 0 && z.row_id === row.row_id && (z.table_row ?? null) === (row.table_row ?? null) && z.shown === true && !z.undone && !z.replaced);
    })) return refused('Everyone can read that now. Hide it with its eye.');
    // Like private.place_row_ahead_rules (#2388): what an arrival took along is no longer the eye's to undo.
    if (changes.some((e) => e.target_table === 'place_rows_ahead' && !e.before && rowOf(e)?.arrival_id)) return refused('That group has arrived there since.');
    if (changes.some((e) => e.target_table === 'place_rows_ahead' && (e.before as Row | null)?.waiting === true && rowOf(e)?.waiting === false && aheadRows.isThere(rowOf(e)!))) return refused('That group has arrived there since.');
    // Like private.place_units_gone_rules (M5 of the Scene build): a destroy undone never comes back. Nor does a hook's
    // end (#1728, private.hook_send_end_rules).
    if (changes.some((e) => ['place_units_gone', 'hook_send_ends'].includes(String(e.target_table)) && rowOf(e)?.undone === true && e.before)) return refused("That can't be changed.");
    // Like private.player_mark_rules and private.player_note_rules (M7 of the Scene build): the player's alone, not the GM's.
    if (changes.some((e) => ['player_marks', 'player_notes', 'picture_put_aways'].includes(String(e.target_table)) && rowOf(e)?.player_user_id !== user)) {
      return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    const splitParts = changes.filter((e) => e.target_table === 'inventory_lines' && splits.has(e.target_id) && !e.before);
    // Like the database (M5 step 5): a session or an expedition the action started is marked undone, never removed,
    // while it's as the action left it. A request sent or asked too (private.made_tables reads public.undoable_tables,
    // where …_m5_requests.sql puts requests; FX3-15, #940).
    const madeRows = lists.makings.includes(String(picked.type))
      ? changes.filter((e) => !e.before && e.after && ['added_note_marks', 'character_switches', 'character_settlements', 'town_rooms', 'town_room_shares', 'lifestyle_picks', 'town_rests', 'town_leavings', 'town_deposits', 'town_shop_marks', 'sessions', 'expeditions', 'expedition_places', 'places', 'place_notes', 'group_places', 'place_moves', 'place_pieces', 'piece_shows', 'town_piece_shows', 'place_row_shows', 'place_rows_ahead', 'place_units_gone', 'magic_row_shows', 'picture_shows', 'picture_put_aways', 'place_rule_switches', 'exploration_choices', 'knowledge_shares', 'reminders', 'check_results', 'weather_rolls', 'character_statuses', 'table_pins', 'table_reads', 'waiting_encounters', 'check_dismissals', 'way_states', 'turn_actions', 'turn_states', 'way_reveals', 'door_states', 'group_sights', 'level_grids', 'grid_moves', 'grid_reveals', 'level_grid_views', 'group_plans', 'group_nights', 'rule_hits', 'trap_changes', 'trap_spring_lines', 'encounter_answers', 'messages', 'sheet_changes', 'travel_groups', 'group_lost', 'camps', 'camp_entries', 'hook_sends', 'hook_send_ends', 'player_marks', 'player_notes', 'scene_votes', 'scene_suggestions', 'scene_suggestions_put_away', 'shop_stock', 'requests', 'party_xp_lines', 'xp_shares', 'given_levels', 'trainings', 'mentors', 'level_ups', 'earlier_rolls', 'spell_books', 'spell_failures'].includes(String(e.target_table)))
      : [];
    for (const change of madeRows) {
      const row = rowOf(change);
      if (tables.events.some((e) => e.reverts_event_id === change.id) || row?.undone) return refused('That was already undone.');
      if (!row) return refused("You don't have permission to do that.");
      // Like the access rules of camps and their steps (#2685): the GM's Undo, or that of one who plays in the group still.
      if ((change.target_table === 'camps' || change.target_table === 'camp_entries') && !gm && !playsInGroup(row.campaign_id, Number(row.group_number))) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      // Like the database (M5b step 4, private.camp_rules): a camp with steps done, or cooking whose portions were eaten.
      if (change.target_table === 'camps' && tables.camp_entries.some((en) => en.camp_id === row.id && !en.undone)) return refused("Undo the camp's steps first.");
      if (change.target_table === 'camp_entries' && row.kind === 'cook') {
        const others = tables.camp_entries.filter((en) => en.camp_id === row.camp_id && en.kind === 'cook' && !en.undone && en.id !== row.id).reduce((sum, en) => sum + Number(en.qty), 0);
        const eaten = tables.camp_entries.filter((en) => en.camp_id === row.camp_id && en.kind === 'meal' && en.from_pot === true && !en.undone).length;
        if (others < eaten) return refused('Some of those portions were eaten: undo the meals first.');
      }
      if (row.ended_at !== null && row.ended_at !== undefined) return refused("That's changed since. Undo the later change first.");
      // Like the database (M5b, A10): a player undoes their weather entry only while the toast could still show.
      if (change.target_table === 'weather_rolls' && !gm && Date.now() - Date.parse(String(row.entered_at)) > 30_000) {
        return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      }
      // Like the database (M5 step 6): a later change to it that still stands (an edit, a roll entered) comes first.
      const later = tables.events.some(
        (l) =>
          l.target_id === change.target_id &&
          Number(l.seq) > Number(change.seq) &&
          !l.reverts_event_id &&
          (!change.request_id || l.request_id !== change.request_id) &&
          // A tap that opened the town there goes with the visit (#2098).
          !(l.target_table === 'group_places' && l.before && l.after && 'town_shown_at' in (l.after as Row)) &&
          // The pack's map, tied to the place by the GM's device, while it is the GM's alone (#2841; 20270102002310).
          !(l.target_table === 'places' && l.type === 'place.setMap' && l.before && tables.assets.some((a) => a.id === (l.after as Row | null)?.map_asset_id && a.campaign_id === l.campaign_id && a.map_entry_id && a.visibility === 'gm')) &&
          !tables.events.some((r) => r.reverts_event_id === l.id),
      );
      if (later) return refused("That's changed since. Undo the later change first.");
    }
    const moveStays = changes.map((e) => moveUndoRefusal(tables, e)).find((words) => words !== null);
    if (moveStays) return refused(moveStays);
    // A share of a room comes back only while there is a bed (#2270).
    const noBed = inns.shares.undoRefusal(changes, madeRows);
    if (noBed) return refused(noBed);
    // One request for stored coins waits at a time (#2268).
    const waitsAgain = stored.undoRefusal(changes);
    if (waitsAgain) return refused(waitsAgain);
    // A night stays paid after its dusk, and the clock goes back over a dawn only while what it did stands (#2271).
    const clockLine = changes.find((e) => e.target_table === 'campaign_clocks' && e.before && e.after);
    const nightStands = nights.payUndoRefusal(changes) ?? rest.restUndoRefusal(changes, madeRows) ?? waking.undoRefusal(changes) ?? leaving.answerUndoRefusal(madeRows) ?? (clockLine && nights.undoRefusal(picked.campaign_id, Number((clockLine.before as Row).seconds)));
    if (nightStands) return refused(nightStands);
    // Like private.scene_vote_rules (M8 of the Scene build): a call is taken back by its caller alone, while it is open.
    for (const change of changes.filter((e) => e.target_table === 'scene_votes')) {
      const refusal = sceneVoteUndoRefusal(rowOf(change), user);
      if (refusal) return { data: null, error: refusal };
    }
    // Like private.refuse_a_watcher, and the rules of weather_rolls and marching_orders (#2685): one who watches takes back nothing of the group's.
    if (changes.some((e) => ['party_group_members', 'activity_runs', 'scene_votes', 'weather_rolls', 'marching_orders'].includes(String(e.target_table))) && watchOf(tables, picked.campaign_id, user) !== null) {
      return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    }
    // Like private.guard_member_update and private.character_switch_rules (PM4 of the Player tab, #1827).
    for (const change of changes) {
      const row = rowOf(change);
      const refusal =
        change.target_table === 'character_switches' ? characterSwitchUndoRefusal(tables, change, row, user) : change.target_table === 'members' && row ? switchRefusedOnTrip(tables, row, user) : null;
      if (refusal) return { data: null, error: refusal };
    }
    for (const change of changes.filter((e) => SCENE_SUGGESTION_TABLES.includes(String(e.target_table)))) {
      const refusal = sceneSuggestionUndoRefusal(tables, change, rowOf(change), user, !!gm);
      if (refusal) return { data: null, error: refusal };
    }
    // Like the database (fm-1, private.undo_check_march): a forced march whose points were spent since (a later
    // change to the row's `spent` that still stands) comes after what spent them.
    const marchRow = march ? changes.find((e) => e.target_table === 'travel_groups')?.target_id : undefined;
    if (marchRow !== undefined) {
      const lastSeq = Math.max(...changes.map((e) => Number(e.seq)));
      const spentSince = tables.events.some(
        (l) =>
          l.target_table === 'travel_groups' &&
          l.target_id === marchRow &&
          Number(l.seq) > lastSeq &&
          !l.reverts_event_id &&
          !!l.after &&
          'spent' in (l.after as Row) &&
          !tables.events.some((r) => r.reverts_event_id === l.id),
      );
      if (spentSince) return refused("That's changed since. Undo the later change first.");
    }
    changes = changes.filter((e) => !madeRows.includes(e));
    changes = changes.filter((e) => !(['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && splits.has(e.target_id)));
    for (const change of changes) {
      if (!change.before || (!change.after && !(drop && ['inventory_lines', 'inventory_line_secrets'].includes(String(change.target_table))))) {
        return refused("Making or deleting things can't be undone.");
      }
      // Like the database's undoable tables: a seen mark (K20) and the GM's timer (M9 of the Scene build) are not among them.
      if (['finds_seen', 'campaign_timers'].includes(String(change.target_table))) return refused("That can't be undone.");
      if (tables.events.some((e) => e.reverts_event_id === change.id)) return refused('That was already undone.');
      const row = rowOf(change);
      if (!change.after) {
        if (row) return refused("That's changed since. Undo the later change first.");
        const was = change.before as Row;
        if (change.target_table !== 'inventory_lines') continue;
        const carrier = was.actor_id ? tables.actors.find((a) => a.id === was.actor_id) : null;
        if (was.actor_id && (!carrier || carrier.status === 'archived')) return refused("Whoever carried it isn't in play any more, so it can't come back.");
        const container = was.container_line_id ? tables.inventory_lines.find((l) => l.id === was.container_line_id) : null;
        if (
          was.container_line_id &&
          !dropped.some((e) => e.target_id === was.container_line_id) &&
          (!container || container.actor_id !== was.actor_id || container.location_id !== was.location_id)
        ) {
          return refused("The container it was in is gone or has moved, so it can't go back.");
        }
        continue;
      }
      // A change to a line the action then removed comes back with it.
      if (change.target_table === 'inventory_lines' && dropped.some((e) => e.target_id === change.target_id)) continue;
      const after = change.after as Row;
      if (!row && picked.type === lists.split && change.target_table === 'inventory_lines') return refused('None of it is left, so nothing can come back.');
      if (!row || Object.keys(after).some((key) => JSON.stringify(row[key]) !== JSON.stringify(after[key]))) {
        return refused("That's changed since. Undo the later change first.");
      }
      // Like private.refuse_rolled_untell (…_fix_1995_face_charges.sql): the Undo of a tell waits for the Undo of a count
      // rolled since, which would else stay on the hidden line with its item's dice.
      if (change.target_table === 'inventory_lines') {
        const back: Row = { ...row, ...((change.before as Row) ?? {}) };
        const block = (back.item_data as Row | undefined)?.charges;
        if (
          back.identified === false && isObject(block) && Object.keys(block).length === 0 &&
          ((back.charges_hidden === true && row.charges_hidden !== true && ((back.charges_left ?? null) !== null || (back.last_roll ?? null) !== null)) ||
            (row.identified !== false && (back.last_roll ?? null) !== null && !((back.revealed_fields as string[] | undefined) ?? []).includes('charges')))
        ) {
          return refused("That's changed since. Undo the later change first.");
        }
        // Like the trigger refuse_recharged_untell (…_fix_2047_face_parts.sql): so too for a recharge by the item's own dice.
        const dice = isObject(row.item_data) && isObject(row.item_data.recharge) ? row.item_data.recharge.amount : undefined;
        if (
          back.identified === false && !((back.revealed_fields as string[] | undefined) ?? []).includes('charges') && dice !== undefined &&
          !('recharge' in ((back.item_data as Row | undefined) ?? {})) && String(back.last_roll ?? '').startsWith(`${String(dice).trim()} → `)
        ) {
          return refused("That's changed since. Undo the later change first.");
        }
      }
      // A request's answer goes back only while nothing later stands on it, such as the player's reply (TC13 piece B:
      // the GM's Undo refused once the player replied). Modelled on the later-change rule of private.undo_check_made
      // (20261124140000_account_deletion_keeps_calls.sql), which the database applies to made rows only; for a
      // change, private.undo_check_change (20261029170000_m5_clock.sql) compares the changed fields. No supabase/tests
      // case yet shows the real database refusing the answer's Undo after a reply (loop 5a's review, standards 5).
      if (
        change.target_table === 'requests' &&
        tables.events.some((l) => l.target_table === 'requests' && l.target_id === change.target_id && Number(l.seq) > Number(change.seq) && !l.reverts_event_id && (!change.request_id || l.request_id !== change.request_id) && !tables.events.some((r) => r.reverts_event_id === l.id))
      ) {
        return refused("That's changed since. Undo the later change first.");
      }
      if (change.target_table === 'requests' && isTownRequest(row.kind) && !gm && !townRequestReadable(tables.actors, row, user)) return refused("You don't have permission to do that.");
      const askStays = change.target_table === 'requests' && isTownRequest(row.kind) ? (row.kind === 'shopSell' || row.kind === 'serviceAsk' ? saleUndoRefusal : askUndoRefusal)(row, change.before as Row) : null;
      if (askStays) return refused(askStays);
      // A whole line moved: what's left of it comes back (5b).
      if (picked.type === lists.split && change.target_table === 'inventory_lines' && !('qty' in after)) {
        const left = givenLeft(change);
        if (left.refusal) return refused(left.refusal);
        cameBack = left.back!;
      }
    }
    // Like private.expedition_rules and private.refuse_downtime_under_way (#1589): no Undo leaves an expedition under way
    // in Downtime. An expedition this Undo marks undone is not under way.
    // mirrors: private.expedition_rules from 20270102001870_town_2254_start_with_who_goes.sql
    // mirrors: private.refuse_downtime_under_way from 20261225030000_fix_1589_downtime_undo_checks.sql
    const modeChange = changes.find((e) => e.target_table === 'campaigns' && 'mode' in ((e.before ?? {}) as Row));
    const modeThen = modeChange ? (modeChange.before as Row).mode : (tables.campaigns.find((c) => c.id === picked.campaign_id)?.mode ?? 'downtime');
    const underWay = (x: Row) => x.campaign_id === picked.campaign_id && x.ended_at === null && !x.undone && !madeRows.some((e) => e.target_id === x.id);
    const reopens = changes.some((e) => e.target_table === 'expeditions' && (e.before as Row | null)?.ended_at === null && (e.after as Row | null)?.ended_at != null);
    if (modeThen === 'downtime' && (reopens || (modeChange && tables.expeditions.some(underWay)))) return refused("That's changed since. Undo the later change first.");
    // Like the database (…_dec_give_character_reassign.sql, private.reassign_owner_rules, which fires on Undo's
    // put-back too): a character goes back only to a player of the campaign (gp-9: not to one who has left).
    for (const change of changes.filter((e) => e.after && e.target_table === 'actors')) {
      const was = change.before as Row;
      if (!was.owner_user_id) continue;
      const stillPlayer = tables.members.some((m) => m.campaign_id === picked.campaign_id && m.user_id === was.owner_user_id && m.base_role === 'player');
      if (!stillPlayer) return { data: null, error: { message: 'A character can only be given to a player of this campaign.', code: '42501' } };
    }
    // Like the database (private.undo_put_back is security invoker, so row-level security decides each put-back; review
    // of #1337, Important 5; supabase/tests/magic-loop-cast-undo.test.ts, "handed on with the time the cast kept on
    // it"): a player's Undo that would change a line another now carries is refused. A move's put-back goes through
    // private.unmove_line instead, so it is left to the move's own rules above. A division's put-back runs as the
    // database (private.undo_divide, MG-1), so its divider undoes it though another player's character now holds a
    // thing it gave (supabase/tests/mg1-divide-hide.test.ts, "a division of things only").
    if (!gm && picked.type !== 'inventory.move' && picked.type !== 'stash.divide') {
      for (const change of changes.filter((e) => e.before && e.after && e.target_table === 'inventory_lines')) {
        const row = rowOf(change);
        if (!row?.actor_id) continue;
        const carrier = tables.actors.find((a) => a.id === row.actor_id);
        if (!carrier || (typeof carrier.owner_user_id === 'string' && carrier.owner_user_id !== user)) {
          return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
        }
      }
    }
    // Like private.no_things_for_the_dead and private.no_coin_for_the_dead (KM2, #1870): an Undo of what is older than the death
    // brings the dead nothing.
    for (const change of changes.filter((e) => e.before)) {
      const was = change.before as Row;
      const row = rowOf(change);
      const more = change.target_table === 'purses' && Object.entries((was.coins ?? {}) as Record<string, number>).some(([key, n]) => n > Number(((row?.coins ?? {}) as Row)[key] ?? 0));
      const comes = change.target_table === 'inventory_lines' && !!was.actor_id && (row?.actor_id !== was.actor_id || Number(was.qty) > Number(row?.qty));
      const dead = more || comes ? deadReceiver(tables.actors, more ? row?.actor_id : was.actor_id, { line: change, events: tables.events }) : null;
      if (dead) return dead;
    }
    // The dropped lines come back first (containers before what was in them), then their GM-only rows.
    const comeBack = [
      ...dropped.filter((e) => !mergedChanges.includes(e)).sort((a, b) => Number(!!(a.before as Row).container_line_id) - Number(!!(b.before as Row).container_line_id) || Number(a.seq) - Number(b.seq)),
      ...changes.filter((e) => !e.after && e.target_table === 'inventory_line_secrets'),
    ];
    for (const change of comeBack) {
      const row = structuredClone(change.before as Row);
      tables[change.target_table as 'inventory_lines' | 'inventory_line_secrets'].push(row);
      log(change.target_table as (typeof LOGGED)[number], null, structuredClone(row), tag, change);
    }
    for (const change of garbMade) {
      const row = rowOf(change)!;
      tables.inventory_lines.splice(tables.inventory_lines.indexOf(row), 1);
      log('inventory_lines', structuredClone(row), null, tag, change);
    }
    for (const change of splitParts) {
      const row = rowOf(change)!;
      tables.inventory_lines.splice(tables.inventory_lines.indexOf(row), 1);
      log('inventory_lines', structuredClone(row), null, tag, change);
    }
    for (const { row, change, left } of unjoins) {
      const was = structuredClone(row);
      row.qty = Number(row.qty) - left;
      row.version = Number(row.version ?? 1) + 1;
      log('inventory_lines', was, structuredClone(row), tag, change);
    }
    for (const change of mergedChanges) {
      const row: Row = { ...backFromStack(structuredClone(change.before as Row), unjoins.at(-1)?.row), qty: unjoins.at(-1)?.left ?? (change.before as Row).qty, version: 1 };
      tables.inventory_lines.push(row);
      countedBack(change, Number(row.qty));
      log('inventory_lines', null, structuredClone(row), tag, change);
    }
    for (const change of madeRows) {
      const row = rowOf(change)!;
      const was = structuredClone(row);
      row.undone = true;
      row.version = Number(row.version ?? 1) + 1;
      log(change.target_table as (typeof LOGGED)[number], was, structuredClone(row), tag, change);
      if (change.target_table === 'expeditions') switchAtTripEnd(tables, row, changeSwitch(tag, change));
      if (change.target_table === 'expeditions') leaving.startUndone(row.id, tag);
      // What a room or a share ended when it was made is open again (#2270).
      if (change.target_table === 'town_rooms' || change.target_table === 'town_room_shares') inns.shares.reopen(row.id, tag);
      if (change.target_table === 'group_places') aheadRows.takenBack(row);
    }
    for (const change of changes.filter((e) => e.after)) {
      const row = rowOf(change)!;
      const was = structuredClone(row);
      const before = { ...(change.before as Row) };
      // The stack a used split-off part came from gets back only what's left (5b).
      if (used > 0 && 'qty' in before) before.qty = Number(before.qty) - used;
      if (change.target_table === 'town_room_shares') inns.shares.beforeBack(row, tag);
      Object.assign(row, before);
      if (change.target_table === 'town_rooms' && was.undone === true && row.undone !== true) inns.shares.endShareOf(row.actor_id, row.id, tag);
      if (change.target_table === 'actors') clearSendBackNote(was, row);
      if (change.target_table === 'inventory_lines' && Number(row.qty) > Number(was.qty)) countedBack(change, Number(row.qty) - Number(was.qty));
      // Like the database (…_magic_loop_cast_undo.sql, the trigger light_given_back_on_undo): a spell's light going
      // back past its cast gives the light before it back as the cast's own Undo does.
      if (change.target_table === 'character_lights' && was.spell_id && was.line_id === null && was.before_cast && JSON.stringify(row.before_cast ?? null) !== JSON.stringify(was.before_cast)) {
        Object.assign(row, lightGivenBack(row, was.before_cast as Row));
      }
      if (change.target_table === 'scene_suggestions') Object.assign(row, givenBack(tables, was, row));
      if (change.target_table === 'character_switches') Object.assign(row, switchGivenBack(tables, was, row));
      // Like the database (…_m8b_0_safe_place_answer.sql): an expedition under way again forgets In a safe place?.
      if (change.target_table === 'expeditions' && row.ended_at === null && row.ended_safe != null) row.ended_safe = null;
      if (['character_switches', 'campaign_clocks', 'sessions', 'expeditions', 'reminders', 'check_results', 'marching_orders', 'party_group_members', 'weather_rolls', 'table_pins', 'waiting_encounters', 'encounter_answers', 'travel_groups', 'group_lost', 'camps', 'camp_entries', 'purses', 'player_notes'].includes(String(change.target_table))) row.version = Number(row.version ?? 1) + 1;
      if (change.target_table === 'requests' && isTownRequest(row.kind)) row.version = Number(was.version) + 1;
      const modeMoved = change.target_table === 'campaigns' && was.mode !== row.mode;
      log(change.target_table as (typeof LOGGED)[number], was, structuredClone(row), tag, change);
      if (change.target_table === 'actors') endSwitchOfCharacter(tables, row, changeSwitch(tag, change));
      if (change.target_table === 'campaign_clocks') nights.moved(row.campaign_id, Number(was.seconds), Number(row.seconds), true, tag);
      // After its own log line is there: the change it takes back counts as undone from here.
      if (modeMoved && row.mode === 'downtime') openCheckResults(row.id, true);
      if (modeMoved && was.mode === 'downtime') closeCheckResults(row.id);
    }
    // mirrors: private.undo_put_back from 20261226021609_scene_1682_clock_went_back.sql
    if (changes.some((e) => e.target_table === 'campaign_clocks' && Number((e.before as Row).seconds) < Number((e.after as Row | null)?.seconds))) clockWentBack(picked.campaign_id, tag);
    return { data: cameBack, error: null };
  };
  // Like private.units_counted, private.move_counted and the trigger counted_with_units (LU7b): the units of an inventory
  // line that standing lines of party XP counted; what leaves a line is what was counted first; an Undo that gives a line
  // its units back (`gave`: its own log entry) brings them back from the lines that took them in the same request.
  const unitsCounted = (lineId: unknown) => tables.party_xp_counts.filter((c) => c.line_id === lineId && tables.party_xp_lines.some((l) => l.id === c.xp_line_id && !l.undone));
  const moveCounted = (from: unknown, to: unknown, howMany: number): number => {
    let moved = 0;
    for (const c of unitsCounted(from)) {
      const part = Math.min(Number(c.units), howMany - moved);
      if (part < 1) continue;
      c.units = Number(c.units) - part;
      const there = tables.party_xp_counts.find((o) => o.xp_line_id === c.xp_line_id && o.line_id === to);
      if (there) there.units = Number(there.units) + part;
      else tables.party_xp_counts.push({ ...c, line_id: to, units: part });
      moved += part;
    }
    return moved;
  };
  const countedBack = (gave: Row, gained: number) => {
    const qtyOf = (row: unknown) => Number((row as Row | null)?.qty ?? NaN);
    if (gave.target_table !== 'inventory_lines' || !gave.request_id || (gave.after && !(qtyOf(gave.after) < qtyOf(gave.before)))) return;
    const took = tables.events.filter((e) => e.request_id === gave.request_id && e.actor_user_id === gave.actor_user_id && e.target_table === 'inventory_lines' && e.target_id !== gave.target_id && (!e.before || qtyOf(e.after) > qtyOf(e.before)));
    let left = gained;
    for (const taker of new Set(took.map((e) => e.target_id))) left -= moveCounted(taker, gave.target_id, left);
  };
  const people = new Map<string, string>(); // email → user id
  const codesSentTo: string[] = [];
  let session: { user: { id: string } } | null = null;
  const listeners = new Set<(event: string, value: typeof session) => void>();

  const setSession = (userId: string | null, event: string) => {
    session = userId ? { user: { id: userId } } : null;
    for (const listener of listeners) listener(event, session);
  };
  const me = () => session?.user.id ?? null;
  const signOutCalls: Array<{ scope?: string }> = [];
  /** Tables whose every request fails, with the message it fails with (failTable). */
  const failingTables = new Map<keyof FakeWorld['tables'], string>();
  /** Campaigns whose items a player reads only once known (closeItemsUntilKnown). */
  const closedItemCampaigns = new Set<string>();
  /** The campaign's stamps row (campaign_rules_revs), made at 0 when it has none. */
  const revsOf = (campaign: unknown): Row => {
    let row = tables.campaign_rules_revs.find((r) => r.campaign_id === campaign);
    if (!row) {
      row = { campaign_id: campaign, seen_rev: 0, known_rev: 0 };
      tables.campaign_rules_revs.push(row);
    }
    return row;
  };
  // mirrors: private.learn_item from 20261028100000_m4b_known_items.sql
  // mirrors: private.stamp_known_items from 20261213010000_st2_1199_known_items_read.sql
  /**
   * Like private.learn_item (…_m4b_known_items.sql) with private.stamp_known_items (…_st2_1199_known_items_read.sql): the party knows the item
   * from now on, at the next known-items stamp; the seen stamp does not move. Answers whether it was new.
   */
  const learnItem = (campaign: unknown, itemId: string): boolean => {
    if (tables.known_items.some((k) => k.campaign_id === campaign && k.item_id === itemId)) return false;
    const revs = revsOf(campaign);
    revs.known_rev = Number(revs.known_rev ?? 0) + 1;
    tables.known_items.push({ campaign_id: campaign, item_id: itemId, known_since: new Date().toISOString(), known_rev: revs.known_rev });
    return true;
  };

  function addPerson(email: string, displayName?: string): string {
    const id = newId('user');
    people.set(email, id);
    tables.profiles.push({
      id,
      display_name: displayName ?? email.split('@')[0],
      named_at: displayName ? '2026-10-19T00:00:00Z' : null,
    });
    return id;
  }

  /** The campaign each new-campaign request made, by its person, request id and part. */
  const campaignRequests = new Map<string, string>();

  function addCampaign(name: string, gmId: string): string {
    const id = newId('campaign');
    tables.campaigns.push({ id, name, sigil_asset_id: null, out_day: false, active_night: false });
    // Like the database: every campaign has its Party stash.
    tables.locations.push({ id: `location-stash-${id}`, campaign_id: id, kind: 'stash', name: 'Party stash' });
    // Like the database (M5 step 5): every campaign has its clock, at 0.
    tables.campaign_clocks.push({ id: `clock-${id}`, campaign_id: id, seconds: 0, version: 1 });
    addMember(id, gmId, 'gm');
    return id;
  }

  function addMember(campaignId: string, userId: string, role: 'gm' | 'player', activeActorId?: string) {
    tables.members.push({
      id: newId('member'),
      campaign_id: campaignId,
      user_id: userId,
      base_role: role,
      active_actor_id: activeActorId ?? null,
      joined_at: '2026-10-19T12:00:00Z',
    });
  }

  function addCharacter(
    campaignId: string,
    name: string,
    options: { ownerId?: string; approval?: 'draft' | 'pending' | 'approved' | 'rejected'; companyName?: string } = {},
  ): string {
    let companyId: string | null = null;
    if (options.companyName) {
      companyId = newId('company');
      tables.companies.push({ id: companyId, campaign_id: campaignId, name: options.companyName });
    }
    const id = newId('actor');
    tables.actors.push({
      id,
      campaign_id: campaignId,
      kind: 'pc',
      name,
      owner_type: options.ownerId ? 'user' : 'gm',
      owner_user_id: options.ownerId ?? null,
      approval: options.approval ?? 'approved',
      company_id: companyId,
      ...characterDefaults(),
    });
    return id;
  }

  function addInvite(campaignId: string, code: string, status = 'pending') {
    tables.invites.push(newInvite({ campaign_id: campaignId, code, status }));
  }

  // Like the database's defaults: an id, a fresh code, pending, 14 days to use it.
  function newInvite(row: Row): Row {
    const n = nextId++;
    return {
      id: `invite-${n}`,
      code: fakeCode(n),
      email: null,
      status: 'pending',
      expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      created_at: new Date(Date.now() + n).toISOString(),
      ...row,
    };
  }

  // The waiting invite a code opens for this person, or undefined; ten codes that match nothing lock them out (#1608).
  // mirrors: private.find_invite from 20261225090000_hardening_1608_invites.sql
  const inviteTries = new Map<string, { failed: number; since: number }>();
  const findInvite = (code: string, user: string): Row | undefined => {
    const mostFailures = 10;
    const now = Date.now();
    const kept = inviteTries.get(user);
    const tried = kept && now - kept.since < 10 * 60_000 ? kept : { failed: 0, since: now };
    if (tried.failed >= mostFailures) return undefined;
    const invite = tables.invites.find((i) => i.code === code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    if (!invite) {
      const failed = tried.failed + 1;
      inviteTries.set(user, { failed, since: failed >= mostFailures ? now : tried.since });
      return undefined;
    }
    return invite.status === 'pending' && Date.parse(String(invite.expires_at)) > now ? invite : undefined;
  };

  // Companies run by the players (ruled 2026-10-24), like the database's functions: who may, one company each.
  const companiesOnIn = (campaignId: unknown) => (tables.campaigns.find((c) => c.id === campaignId)?.settings as { companies?: unknown } | undefined)?.companies !== false;
  const mayActFor = (actor: Row | undefined) =>
    !!actor && actor.status !== 'archived' && (isGmOf(actor.campaign_id) || (actor.owner_user_id === me() && actor.approval === 'approved' && isMemberOf(actor.campaign_id)));
  const memberOf = (companyId: unknown) => tables.actors.some((a) => a.company_id === companyId && a.owner_user_id === me() && a.status !== 'archived');
  const refused = (message: string): Result => ({ data: null, error: { message, code: '42501' } });
  const joinCompany = (actor: Row, companyId: string) => {
    actor.company_id = companyId;
    for (const inv of tables.company_invitations) if (inv.actor_id === actor.id && inv.status === 'open') inv.status = 'cancelled';
  };
  const invite = (campaignId: unknown, companyId: string, actorId: string, kind: string) => {
    const id = `invitation-${tables.company_invitations.length + 1}`;
    tables.company_invitations.push({ id, campaign_id: campaignId, company_id: companyId, actor_id: actorId, kind, status: 'open', created_by: me() });
    return id;
  };
  // Like the database: a member tells the GM a rule couldn't be checked (a GM-only log line).
  const ruleRpcs: Record<string, (args: Row) => Result> = {
    note_rule_skipped: ({ campaign, hook }) => {
      if (!tables.members.some((m) => m.campaign_id === campaign && m.user_id === me())) return refused("You don't have permission to do that.");
      nextSeq();
      tables.events.push({
        id: `event-${seq}`, seq, campaign_id: campaign, type: 'rule.skipped', level: 'simple', actor_user_id: me(), target_table: 'campaigns', target_id: campaign,
        before: null, after: { hook }, fiat: false, reason: null, reverts_event_id: null, audience: 'gm', owner_user_id: null, reveal_at: 'now', request_id: null, created_at: new Date().toISOString(),
      });
      return { data: null, error: null };
    },
  };
  const companyRpcs: Record<string, (args: Row) => Result> = {
    found_company: ({ actor, company_name, cofounders }) => {
      const founder = tables.actors.find((a) => a.id === actor);
      if (!mayActFor(founder)) return refused("You can't found a company for that character.");
      if (!companiesOnIn(founder!.campaign_id)) return { data: null, error: { message: 'Companies are switched off in this campaign.' } };
      if (founder!.company_id) return { data: null, error: { message: 'That character is already in a company.' } };
      const name = String(company_name ?? '').trim();
      if (!name) return { data: null, error: { message: 'Give the company a name.' } };
      const id = `company-${tables.companies.length + 1}`;
      tables.companies.push({ id, campaign_id: founder!.campaign_id, name, founder_ids: [founder!.id] });
      joinCompany(founder!, id);
      for (const other of (cofounders as string[] | undefined) ?? []) {
        const them = tables.actors.find((a) => a.id === other && a.campaign_id === founder!.campaign_id && !a.company_id && a.approval === 'approved');
        if (them && them.id !== founder!.id) invite(founder!.campaign_id, id, String(them.id), 'cofounder');
      }
      return { data: id, error: null };
    },
    ask_or_invite: ({ company, actor, ask }) => {
      const co = tables.companies.find((c) => c.id === company);
      const target = tables.actors.find((a) => a.id === actor);
      if (!co || !target || co.campaign_id !== target.campaign_id || !isMemberOf(co.campaign_id)) return { data: null, error: { message: "That company or character isn't here." } };
      if (!companiesOnIn(co.campaign_id)) return { data: null, error: { message: 'Companies are switched off in this campaign.' } };
      if (target.company_id) return { data: null, error: { message: 'That character is already in a company.' } };
      if (ask ? !mayActFor(target) : !(isGmOf(co.campaign_id) || memberOf(co.id))) return refused('Not yours to do.');
      return { data: invite(co.campaign_id, String(co.id), String(target.id), ask ? 'ask' : 'invite'), error: null };
    },
    answer_invitation: ({ invitation, accept }) => {
      const inv = tables.company_invitations.find((i) => i.id === invitation);
      if (!inv || !isMemberOf(inv.campaign_id) || inv.status !== 'open') return { data: null, error: { message: "That isn't waiting any more." } };
      const target = tables.actors.find((a) => a.id === inv.actor_id);
      const mine = isGmOf(inv.campaign_id) || (inv.kind === 'ask' ? memberOf(inv.company_id) : mayActFor(target));
      if (!mine) return refused("That isn't yours to answer.");
      inv.status = accept ? 'accepted' : 'declined';
      if (accept && target) {
        if (target.company_id) return { data: null, error: { message: 'That character is already in a company.' } };
        joinCompany(target, String(inv.company_id));
        if (inv.kind === 'cofounder') {
          const co = tables.companies.find((c) => c.id === inv.company_id);
          if (co) co.founder_ids = [...((co.founder_ids as string[]) ?? []), target.id];
        }
      }
      return { data: null, error: null };
    },
    cancel_invitation: ({ invitation }) => {
      const inv = tables.company_invitations.find((i) => i.id === invitation);
      if (!inv || !isMemberOf(inv.campaign_id) || inv.status !== 'open') return { data: null, error: { message: "That isn't waiting any more." } };
      if (!(isGmOf(inv.campaign_id) || inv.created_by === me())) return refused('Only whoever sent it can take it back.');
      inv.status = 'cancelled';
      return { data: null, error: null };
    },
  };

  // Like the database: every attached pack has its GM-only row (tests that push links straight in get one here).
  const withSecretsRows = () => {
    for (const link of tables.campaign_packs) {
      if (!tables.campaign_pack_secrets.some((row) => row.id === link.id)) tables.campaign_pack_secrets.push({ id: link.id, campaign_id: link.campaign_id, overrides: {} });
    }
  };

  /** An item line as the database's last trigger leaves it (#2157): src/testing/fakeDb/lineWords.ts. */
  const storedLine = (row: Row, was: Row | null): Row => lineWords(row, was, tables, itemOpenIn);
  /** A free line of one of this library entry on a character: a garb item, as a level or a pick in play brings it. */
  const garbLine = (entry: Row, campaign: unknown, actor: unknown): Row => {
    const data = (entry.data ?? {}) as Row;
    const line: Row = {
      id: newId('line'), campaign_id: campaign, location_id: null, actor_id: actor, library_entry_id: entry.id, name: String(entry.name),
      category: typeof data.category === 'string' ? data.category : '', weight_coin: typeof data.weightCoin === 'number' ? data.weightCoin : null, slots: typeof data.slots === 'number' ? data.slots : null,
      stack: Math.max(1, Number(data.stack ?? 1)), container_line_id: null, equipped: false, cost: '', notes: '', item_data: data,
      source_pack_id: entry.pack_id, source_entry_id: entry.pack_entry_id, charges_left: null, charges_hidden: false, charges_used: 0,
      spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, qty: 1, how_got: 'found',
      created_at: new Date().toISOString(), version: 1,
    };
    Object.assign(line, storedLine(line, null));
    return line;
  };

  // Like the database (supabase/migrations/…_m5_clock.sql): the clock, sessions and expeditions, the GM's alone.
  // A save from an old copy is refused; the same request sent again changes nothing.
  type Tag = ReturnType<typeof readTag>;
  const changeRow = (
    table:
      | 'character_settlements'
      | 'spell_risks'
      | 'campaign_clocks'
      | 'patron_standings'
      | 'sessions'
      | 'expeditions'
      | 'campaigns'
      | 'character_play'
      | 'reminders'
      | 'check_results'
      | 'table_pins'
      | 'waiting_encounters'
      | 'check_dismissals'
    | 'way_states'
      | 'level_grids'
      | 'grid_moves'
      | 'grid_reveals'
      | 'level_grid_views'
      | 'group_nights'
      | 'actors'
      | 'turn_actions'
      | 'turn_states'
      | 'way_reveals'
      | 'door_states'
      | 'character_lights'
      | 'inventory_lines'
      | 'marching_orders'
      | 'party_group_members'
      | 'character_statuses'
      | 'status_secrets'
      | 'status_hidden_parts'
      | 'character_rests'
      | 'group_places'
      | 'places'
      | 'place_pieces'
      | 'piece_shows'
      | 'town_piece_shows'
      | 'place_row_shows'
      | 'place_rows_ahead'
      | 'magic_row_shows'
      | 'picture_shows'
      | 'place_rule_switches'
      | 'exploration_choices'
      | 'knowledge_shares'
      | 'weather_rolls'
      | 'requests'
      | 'sheet_changes'
      | 'scene_suggestions'
      | 'campaign_timers'
      | 'travel_groups'
      | 'travel_group_secrets'
      | 'group_lost'
      | 'camps'
      | 'camp_entries'
      | 'activity_runs'
      | 'messages'
      | 'hook_sends'
      | 'shop_stock'
      | 'town_shop_marks'
      | 'town_rooms'
      | 'purses'
      | 'inventory_line_secrets'
      | 'party_xp_lines',
    row: Row,
    patch: Row,
    tag: Parameters<EventLog>[3],
  ) => {
    const was = structuredClone(row);
    Object.assign(row, patch);
    if (table === 'inventory_lines') Object.assign(row, storedLine(row, was));
    if ((table === 'character_statuses' || table === 'status_secrets') && 'ends_at' in patch) endAtDawn(tables, row);
    if (table === 'character_statuses') Object.assign(row, statusWords(row, was));
    if (table === 'check_results') Object.assign(row, checkWords(row, was));
    if ('version' in row) row.version = Number(row.version) + 1;
    log(table, was, structuredClone(row), tag);
    // Each dawn and dusk that the clock passed, or went back over (#2271): src/testing/fakeDb/townNights.ts.
    if (table === 'campaign_clocks') nights.moved(row.campaign_id, Number(was.seconds), Number(row.seconds), false, tag);
  };
  // A request to switch characters, or who a member plays, changed by a command, or with a change an Undo takes back.
  const changeSwitch =
    (tag: Tag, reverting?: Row): ChangeSwitchRow =>
    (table, row, patch) => {
      const was = structuredClone(row);
      Object.assign(row, patch);
      if ('version' in row) row.version = Number(row.version) + 1;
      log(table, was, structuredClone(row), tag, reverting);
    };
  // Like private.end_scene_suggestions_at (M8 part 2 of the Scene build): what a move, a rest, a wait or the clock ends.
  const changeSuggestion = (row: Row, patch: Row, tag: Tag) => changeRow('scene_suggestions', row, patch, tag);
  const endSuggestions = (campaign: unknown, group: number | null, why: Ending, tag: Tag, onlyPaths = false) => endSceneSuggestions(tables, changeSuggestion, tag, campaign, group, why, onlyPaths);
  // Places (M5 step 11): a place of that name for the campaign (made if new), and a group put at it, hidden.
  // Like …_m8b_0_places_from_packs.sql: a typed name finds a typed place first, else the one pack place of that name.
  const namePlace = (campaign: unknown, name: string, tag: Tag, settlement: Row | null = null): Row => {
    const named = tables.places.filter((p) => p.campaign_id === campaign && !p.undone && String(p.name).toLowerCase() === name.toLowerCase());
    const found = named.find((p) => !p.pack_entry_id) ?? (named.length === 1 ? named[0] : undefined);
    if (found) return found;
    const place: Row = { ...packlessPlace, settlement, id: newId('place'), campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date(Date.now() + nextId).toISOString() };
    tables.places.push(place);
    log('places', null, structuredClone(place), tag);
    const notes: Row = { id: place.id, campaign_id: campaign, traps: '', puzzles: '', encounters: '', treasure: '', doors: '', version: 1, undone: false, updated_at: new Date().toISOString() };
    tables.place_notes.push(notes);
    log('place_notes', null, structuredClone(notes), tag);
    return place;
  };
  const packlessPlace = { pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null, players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, settlement: null, key_shown: false, common_shut: false };
  // A settlement (M8b slice 0, pull request 2): marked by its pack, or (older places) Safe or Hostile by the GM.
  // A `place:<entry id>` entry of a pack town, as public.scene_town reads it (ticket #267; tsn-1, pn-1; #2077): the
  // campaign's own row of the place (live, same pack, one that sits in the town first), else its pack location. The name
  // for players, and the map number where the place sits in the town (and, with no row, its pack is attached). The town and
  // the place are read through a rename. Null when neither is found: the line is not sent. Any other entry has the list's
  // own name.
  const townPlaceRead = (town: Row, key: string, listed: string): { name: string; mapNumber: string | null } | null => {
    if (!key.startsWith('place:') || !town.pack_id) return { name: listed, mapNumber: null };
    const entryId = key.slice('place:'.length);
    const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const location = fakeLocationNow(town.pack_id, entryId);
    const townNow = entryNow(town.pack_id, town.pack_entry_id);
    const inside = (parent: unknown) => parent === town.pack_entry_id || (!!parent && entryNow(town.pack_id, parent) === townNow);
    const rows = tables.places.filter(
      (q) =>
        q.campaign_id === town.campaign_id && !q.undone && q.pack_id === town.pack_id &&
        (q.pack_entry_id === entryId || (!!location && fakeLocationNow(q.pack_id, q.pack_entry_id) === location)),
    );
    const here = rows.filter((q) => inside(q.pack_parent_id));
    const row = byOwnId(here.length ? here : rows, entryId);
    // The players' name: this row's, else another's of the same place.
    const given = [row, ...here, ...rows].map((q) => words(q?.players_name)).find((name) => name !== null);
    if (!given && namedInDoubt(town.campaign_id, town.pack_id, location?.pack_entry_id ?? entryId)) return null;
    if (row) return { name: given ?? String(row.name), mapNumber: here.length ? placeNumber(row) : null };
    if (!location) return null;
    const data = (location.data ?? {}) as { parentId?: unknown; key?: unknown; playerView?: { name?: unknown } };
    const attached = tables.campaign_packs.some((cp) => cp.campaign_id === town.campaign_id && cp.pack_id === town.pack_id);
    const sitsHere = data.parentId === town.pack_entry_id || data.parentId === townNow;
    return { name: words(data.playerView?.name) ?? listed, mapNumber: attached && sitsHere ? words(data.key) : null };
  };
  const isSettlementRow = (p: Row) => (!!p.settlement && typeof p.settlement === 'object') || p.safety === 'safe' || p.safety === 'hostile';
  const placeInCampaign = (campaign: unknown, placeId: unknown): Row | undefined => tables.places.find((p) => p.id === placeId && p.campaign_id === campaign && !p.undone);
  const putGroupAt = (campaign: unknown, expedition: unknown, group: number, placeId: unknown, tag: Tag): Row => {
    for (const old of tables.group_places.filter((g) => g.expedition_id === expedition && g.group_number === group && !g.moved_on && !g.undone)) changeRow('group_places', old, { moved_on: true }, tag);
    const made: Row = { id: newId('group-place'), campaign_id: campaign, expedition_id: expedition, group_number: group, place_id: placeId, shown: false, moved_on: false, undone: false, created_at: new Date(Date.now() + nextId).toISOString() };
    tables.group_places.push(made);
    log('group_places', null, structuredClone(made), tag);
    aheadRows.arrived(made, tag);
    endSuggestions(campaign, group, 'moved', tag);
    return made;
  };
  /**
   * Like the database (sf-7a, sf-20): a reveal's two lines of one request, the GM's own and the players', written
   * directly. Each keeps which of the command's requests wrote it (`request_part`), as the database's lines do.
   */
  const revealLines = (reveal: Row, type: string, forGm: Row, forPlayers: Row, tag: Tag) => {
    const requestId = tag?.requestId ?? crypto.randomUUID();
    const readers = readersOfHit(tables, reveal.check_result_id);
    for (const [audience, after] of [['gm', forGm], [readers ? 'group' : 'all', forPlayers]] as const) {
      nextSeq();
      const event: Row = {
        id: `event-${seq}`, seq, campaign_id: reveal.campaign_id, type, level: 'simple', actor_user_id: me(), target_table: 'check_reveals', target_id: reveal.id,
        before: null, after, fiat: false, reason: null, reverts_event_id: null, audience, owner_user_id: null, group_user_ids: audience === 'group' ? readers : null, reveal_at: 'now', request_id: requestId, request_part: tag?.part ?? null, created_at: new Date().toISOString(),
      };
      tables.events.push(event);
      for (const watcher of watchers) if (watcher.campaignId === reveal.campaign_id && !watcher.timer && (watcher.ticks || mayRead(event, watcher.me))) queueMicrotask(watcher.onNew);
    }
  };
  const repeated = (tag: Tag, id: unknown) => !!tag?.requestId && tables.events.some((e) => e.request_id === tag.requestId && e.target_id === id);
  // Like private.made_by_request, for a line that keeps its request's part (a reveal's, sf-7a): a repeat is the same
  // request and the same part, and a request that names no part matches none. The log's other lines here keep no part.
  const samePart = (e: Row, tag: Tag) => !('request_part' in e) || (tag?.part !== undefined && e.request_part === tag.part);
  const madeBy = (table: string, tag: Tag) =>
    tag?.requestId ? tables.events.find((e) => e.request_id === tag.requestId && e.target_table === table && e.before === null && e.actor_user_id === me() && samePart(e, tag) && !writtenHere(e)) : undefined;
  /** A repeat's answer (#2487): the row as it stands, for whoever may still ask for it; else the first call's refusal. */
  const givenAgain = (row: Row | undefined, may: (row: Row) => boolean): Result => (row && may(row) ? { data: { ...row }, error: null } : refused("You don't have permission to do that."));
  // Like private.written_here: inside a turn (public.take_turn, #1790), what its own earlier parts wrote is no repeat.
  let turnFrom = Infinity;
  const writtenHere = (e: Row) => Number(e.seq) > turnFrom;
  /** A call of many parts, as the database's transaction runs it: refused, every row is as it was. */
  const allOrNothing = (run: () => Result): Result => {
    const were = (Object.entries(tables) as [string, Row[]][]).map(([name, rows]) => ({ name, rows, kept: rows.map((row) => ({ row, was: structuredClone(row) })) }));
    turnFrom = Math.max(seq, ...tables.events.map((e) => Number(e.seq) || 0));
    const result = run();
    turnFrom = Infinity;
    if (result.error) {
      for (const { name, rows, kept } of were) {
        for (const { row, was } of kept) {
          for (const key of Object.keys(row)) delete row[key];
          Object.assign(row, was);
        }
        rows.splice(0, rows.length, ...kept.map((k) => k.row));
        (tables as unknown as Record<string, Row[]>)[name] = rows;
      }
    }
    return result;
  };
  /** Whether a member of the line's campaign may read it (the lines' own rule, as public.item_truths asks it). */
  const readsLine = (l: Row): boolean => {
    const carrier = tables.actors.find((a) => a.id === l.actor_id);
    return isGmOf(l.campaign_id) || !!l.location_id || (!!carrier && (carrier.approval === 'approved' || carrier.owner_user_id === me()));
  };
  const books = spellBooksIn({ tables, log, newId, isGm: isGmOf, repeated, madeBy });
  const isStale = (row: Row, seen: unknown) => seen !== undefined && seen !== null && row.version !== seen;
  const staleResult: Result = { data: null, error: { message: STALE, code: STALE_CODE } };
  const plain = (message: string): Result => ({ data: null, error: { message } });
  /** A refusal a function raised, as Postgres reports one: its words and the code `raise exception` gives (P0001). */
  const raised = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const copy = (row: Row | undefined): Result => ({ data: row ? { ...row } : null, error: null });
  // The clock went back, by a move of it or by the Undo of one (#1682): lights lit and timed statuses given after its time
  // start at it, whole (ruled 2026-10-29); what ended stays ended.
  // mirrors: private.clock_went_back from 20261226021609_scene_1682_clock_went_back.sql
  const clockWentBack = (campaign: unknown, tag: Tag) => {
    const now = Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds);
    for (const l of tables.character_lights) if (l.campaign_id === campaign && l.lit_at !== null && Number(l.lit_at) > now) changeRow('character_lights', l, { lit_at: now }, tag);
    for (const st of tables.character_statuses) {
      if (st.campaign_id !== campaign || st.ended_at !== null || st.undone || st.ends_at === null || st.total_seconds === null) continue;
      if (Number(st.ends_at) - Number(st.total_seconds) > now) changeRow('character_statuses', st, { ends_at: now + Number(st.total_seconds) }, tag);
    }
    for (const x of tables.status_secrets) {
      const st = tables.character_statuses.find((r) => r.id === x.id);
      if (x.campaign_id !== campaign || !st || st.ended_at !== null || st.undone) continue;
      if (Number(x.ends_at) - Number(x.total_seconds) > now) changeRow('status_secrets', x, { ends_at: now + Number(x.total_seconds) }, tag);
    }
  };
  const moveClock = (campaign: unknown, seen: unknown, tag: Tag, to: (seconds: number) => number, rest: unknown = null): Result => {
    if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
    const clock = tables.campaign_clocks.find((c) => c.campaign_id === campaign);
    if (!clock) return refused("You don't have permission to do that.");
    if (repeated(tag, clock.id)) return copy(clock);
    if (isStale(clock, seen)) return staleResult;
    const from = Number(clock.seconds);
    changeRow('campaign_clocks', clock, { seconds: to(from) }, tag);
    const now = Number(clock.seconds);
    // Like the database (DT-A, private.close_turn): any change of the clock closes the turn's live lines and marks.
    if (now !== from) {
      for (const t of tables.turn_actions) if (t.campaign_id === campaign && t.closed === null && !t.undone) changeRow('turn_actions', t, { closed: 'turn' }, tag);
      for (const s of tables.turn_states) if (s.campaign_id === campaign && !s.closed && !s.undone) changeRow('turn_states', s, { closed: true }, tag);
      if (['time.advanceBy', 'time.partOfDay'].includes(String(tag?.type))) endSuggestions(campaign, null, 'waited', tag);
      else endSuggestions(campaign, null, 'turn', tag, true);
    }
    if (now > from) burnLights(campaign, from, now, tag);
    // Like the database (M5 step 9): an advance applies the rest choices; any move forwards ends the status timers
    // that ran out.
    if (now > from && rest) applyRests(campaign, from, rest, tag);
    if (now > from) endStatuses(campaign, now, tag);
    if (now < from) clockWentBack(campaign, tag);
    return copy(clock);
  };
  // Like the database (supabase/migrations/…_m5_light.sql): every character's light row, made with it.
  const withLightRows = () => {
    for (const a of tables.actors) {
      if ((a.kind ?? 'pc') !== 'pc' && a.kind !== 'hireling') continue;
      if (tables.character_lights.some((l) => l.actor_id === a.id)) continue;
      tables.character_lights.push({
        id: newId('light'), actor_id: a.id, campaign_id: a.campaign_id, line_id: null, type_id: null, name: '', lit_at: null, burn_seconds: null,
        full_seconds: null, warn_seconds: null, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, spell_id: null,
        before_cast: null, version: 1,
      });
    }
  };
  // Like the database (supabase/migrations/…_dec_6a_purse_data.sql): every character's, hireling's and Party stash's
  // purse row, made with it, empty.
  const withPurseRows = () => {
    for (const a of tables.actors) {
      if ((a.kind ?? 'pc') !== 'pc' && a.kind !== 'hireling') continue;
      if (tables.purses.some((p) => p.actor_id === a.id)) continue;
      tables.purses.push({ id: newId('purse'), campaign_id: a.campaign_id, actor_id: a.id, location_id: null, coins: {}, version: 1 });
    }
    for (const l of tables.locations) {
      if (l.kind !== 'stash' || tables.purses.some((p) => p.location_id === l.id)) continue;
      tables.purses.push({ id: newId('purse'), campaign_id: l.campaign_id, actor_id: null, location_id: l.id, coins: {}, version: 1 });
    }
    // A purse goes with its character (on delete cascade).
    tables.purses = tables.purses.filter((p) => p.actor_id === null || tables.actors.some((a) => a.id === p.actor_id));
  };
  // One of a line used up: the stack loses one, the line goes with the last (the log keeps a copy).
  const spendOne = (lineId: unknown, tag: Tag) => {
    const line = tables.inventory_lines.find((l) => l.id === lineId);
    if (!line) return;
    if (Number(line.qty) > 1) return changeRow('inventory_lines', line, { qty: Number(line.qty) - 1 }, tag);
    tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== lineId);
    log('inventory_lines', structuredClone(line), null, tag);
  };
  const fuelLine = (actor: unknown, fuel: unknown) =>
    fuel ? (tables.inventory_lines.find((l) => l.actor_id === actor && (l.approval ?? 'approved') === 'approved' && Number(l.qty) >= 1 && l.source_entry_id === fuel)?.id ?? null) : null;
  // Like the database (…_keep_lit_goes_1132.sql): lights whose time ran out burn out with the clock, logged as
  // light.burnOut (Simple). None is lit again, whatever its stored Keep lit (#1132): someone taps Light.
  // A light in a town burns nothing (#2246): its start moves on with the clock, in the move's own line.
  // mirrors: private.burn_lights from 20270102001910_town_2246_gm_page.sql
  // mirrors: private.lights_kept_in_town from 20270102001910_town_2246_gm_page.sql
  const keptInTown = (campaign: unknown, tag: Tag) => (light: Row): boolean => {
    if (inTowns.isInTown(campaign, light.actor_id) || staysBehind(tables, light.actor_id)) return true;
    const group = groupNumberOf(light.actor_id);
    if (!names.townOfGroup(campaign, group)) return false;
    // A move writes its place before it moves the clock: a group whose visit this request made was on its way there.
    const visit = townVisit(campaign, group);
    return !tables.events.some((e) => tag?.requestId && e.request_id === tag.requestId && e.target_id === visit?.id && e.before === null);
  };
  const burnLights = (campaign: unknown, from: number, to: number, tag: Tag) => {
    withLightRows();
    for (const light of tables.character_lights.filter((l) => l.campaign_id === campaign && l.lit_at !== null && l.burn_seconds !== null).filter(keptInTown(campaign, tag))) changeRow('character_lights', light, { lit_at: Number(light.lit_at) + to - from }, tag);
    const burnTag = tag ? { ...tag, type: 'light.burnOut', level: 'simple' } : tag;
    const due = tables.character_lights
      .filter((l) => l.campaign_id === campaign && l.lit_at !== null && l.burn_seconds !== null && Number(l.lit_at) + Number(l.burn_seconds) <= to)
      .sort((a, b) => Number(a.lit_at) + Number(a.burn_seconds) - (Number(b.lit_at) + Number(b.burn_seconds)));
    for (const light of due) {
      const ends = Number(light.lit_at) + Number(light.burn_seconds);
      if (light.consumed && light.line_id) spendOne(light.line_id, burnTag);
      changeRow('character_lights', light, { lit_at: null, left_seconds: null, out_at: ends }, burnTag);
      // Like the database (…_m5_light_refill_sticks.sql): a holder that burnt out needs fuel, marked on its line.
      const holder = !light.consumed && light.fuel_item ? tables.inventory_lines.find((l) => l.id === light.line_id) : undefined;
      if (holder && holder.needs_fuel !== true) changeRow('inventory_lines', holder, { needs_fuel: true }, burnTag);
    }
  };
  const lightOf = (actor: unknown): Row | undefined => {
    withLightRows();
    const row = tables.character_lights.find((l) => l.actor_id === actor);
    const who = tables.actors.find((a) => a.id === actor);
    return row && who && who.approval === 'approved' && (isGmOf(who.campaign_id) || (who.owner_user_id === me() && isMemberOf(who.campaign_id))) ? row : undefined;
  };
  // Like the database (…_m5_party_groups.sql): every campaign's party (group 1), and every character's and hireling's
  // member row (its id the character's), made with them.
  // The reader's groups at a town shown to them (public.scene_town's rule): the group's current visit in the newest
  // expedition (under way or ended), at a live settlement place, the town shown to it (private.town_open).
  const townsShown = (campaign: unknown, asPlayer: unknown): { group: number; visit: Row; place: Row }[] => {
    withGroupRows();
    const groups = groupsRead(campaign, asPlayer);
    return groups.flatMap((group) => {
      const visit = townVisit(campaign, group);
      const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone && isSettlementRow(p));
      if (!visit || !place) return [];
      // The place itself is shown to the group: a piece of it on the visit (review finding 2, ruled B), or before it (#2019).
      return townOpen(visit) ? [{ group, visit, place }] : [];
    });
  };
  // private.town_parts_for: the shown pieces of the places in a reader's shown town, in the order shown.
  const townPartsFor = (campaign: unknown, asPlayer: unknown): { group: number; entryKey: string; placeName: string; piece: Row }[] =>
    townsShown(campaign, asPlayer).flatMap(({ group, visit, place: town }) =>
      tables.town_piece_shows
        .filter((s) => s.group_place_id === visit.id && s.shown === true && !s.undone)
        .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)))
        .flatMap((s) => {
          const piece = tables.place_pieces.find((pc) => pc.id === s.piece_id && !pc.undone && pc.kind !== 'person');
          const part = piece && tables.places.find((p) => p.id === piece.place_id && !p.undone && p.campaign_id === town.campaign_id);
          if (!piece || !part || !oneLevelUnder(tables, part, town)) return [];
          const entryKey = `place:${String(part.pack_entry_id)}`;
          const entry = ((town.town ?? {}) as Record<string, { shown?: boolean }>)[entryKey];
          if (entry?.shown !== true) return [];
          return [{ group, entryKey, placeName: String(part.players_name || part.name), piece }];
        }),
    );
  const withGroupRows = () => {
    for (const c of tables.campaigns) {
      if (!tables.party_groups.some((g) => g.campaign_id === c.id && g.number === 1)) tables.party_groups.push({ id: `group-${String(c.id)}-1`, campaign_id: c.id, number: 1 });
    }
    for (const a of tables.actors) {
      if (['pc', 'hireling'].includes(String(a.kind ?? 'pc')) && !tables.party_group_members.some((m) => m.actor_id === a.id)) {
        tables.party_group_members.push({ id: a.id, actor_id: a.id, campaign_id: a.campaign_id, group_number: 1, version: 1 });
      }
    }
  };
  // Like the database (supabase/migrations/…_m5_marching.sql, …_m5_party_groups.sql): a marching order per group.
  const withMarchingRows = () => {
    withGroupRows();
    for (const g of tables.party_groups) {
      if (!tables.marching_orders.some((m) => m.campaign_id === g.campaign_id && (m.group_number ?? 1) === g.number)) {
        tables.marching_orders.push({
          id: g.number === 1 ? `marching-${String(g.campaign_id)}` : `marching-${String(g.campaign_id)}-${String(g.number)}`,
          campaign_id: g.campaign_id, group_number: g.number, rows: [], presets: [], last_preset: null, locked: false, version: 1,
        });
      }
    }
  };
  // Like private.carry_place_rows (M1 of the Scene build), on every change of a character's group; `backTo` is the number
  // of the log line an Undo is putting back.
  const carryIntoGroup = (member: Row, from: number, backTo: number | null) => {
    const to = Number(member.group_number);
    if (to === from) return;
    const playedIn = (group: number) => activeIn(member.campaign_id).some((a) => a.id !== member.actor_id && groupNumberOf(a.id) === group);
    if (!playedIn(to)) carryBookRows(tables, member.campaign_id, from, to, seq, backTo, () => newId('place-row-show'));
    if (!playedIn(from)) putBookRowsAside(tables, member.campaign_id, from, seq);
    // And private.carry_picture_shows (M3), the same rule for the pictures.
    if (!playedIn(to)) carryPictures(tables, member.campaign_id, from, to, seq, backTo, () => newId('picture-show'));
    if (!playedIn(from)) putPicturesAside(tables, member.campaign_id, from, seq);
  };
  const groupNumberOf = (actor: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === actor)?.group_number ?? 1);
  // Like the access rules (M5 step 12): a request is the GM's, its requester's, or everyone's when it's the party's.
  // A town's requests have their own functions (#2261).
  const requestForMe = (row: Row) => !isTownRequest(row.kind) && (isGmOf(row.campaign_id) || (isMemberOf(row.campaign_id) && (row.requester_id === me() || (row.requester_id === null && row.direction === 'gmAsks'))));
  const activeIn = (campaign: unknown) =>
    tables.actors.filter((a) => a.campaign_id === campaign && ['pc', 'hireling'].includes(String(a.kind ?? 'pc')) && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
  // The groups a players' read answers for, lowest first: those of the reader's characters in play, less one who stays in a
  // town while the party is away (#2245); and the group that the reader watches (#2685).
  // mirrors: private.group_read_as from 20270102002220_scene_2685_watchers.sql
  const groupsRead = (campaign: unknown, asPlayer: unknown): number[] => {
    const reader = readerAs(campaign, asPlayer);
    const watch = watchOf(tables, campaign, reader);
    return [...new Set([...activeIn(campaign).filter((a) => a.owner_user_id === reader && !staysBehind(tables, a.id)).map((a) => groupNumberOf(a.id)), ...(watch ? [watch.group] : [])])].sort((a, b) => a - b);
  };
  // The groups that hear a send (M7 of the Scene build, private.keep_send_place): its character's, or each one in play.
  const hearingGroups = (campaign: unknown, actor: unknown): number[] => {
    withGroupRows();
    return [...new Set(activeIn(campaign).filter((a) => actor === null || a.id === actor).map((a) => groupNumberOf(a.id)))];
  };
  // Like private.mark_for_me: one mark of the player's own, refused for the GM and for a send they may not read; a repeat
  // answers the mark as it is.
  const markForMe = (campaign: unknown, mark: string, kind: unknown, about: unknown, tag: Tag): Result => {
    const ownAlert = (id: unknown) => tables.trap_alerts.some((a) => a.id === id && a.campaign_id === campaign && a.player_user_id === me() && tables.trap_changes.some((c) => c.id === a.change_id && !c.undone));
    if (!isMemberOf(campaign) || isGmOf(campaign) || (['hook', 'rumour'].includes(String(kind)) && !readsSend(tables, campaign, kind, about, me())) || (kind === 'trap' && !ownAlert(about))) {
      return refused("You don't have permission to do that.");
    }
    const made = madeBy('player_marks', tag);
    if (made) return givenAgain(tables.player_marks.find((m) => m.id === made.target_id), (m) => m.campaign_id === campaign);
    if (!['level', 'hook', 'rumour', 'vote', 'ask', 'rest', 'trap'].includes(String(kind)) || !/^[A-Za-z0-9:_-]{1,200}$/.test(String(about))) {
      return { data: null, error: { message: 'new row for relation "player_marks" violates check constraint', code: '23514' } };
    }
    const wanted: Row = { campaign_id: campaign, player_user_id: me(), mark, kind, about };
    const kept = liveMark(tables, wanted);
    if (kept) return copy(kept);
    const at = new Date(Date.now() + nextId).toISOString();
    const row: Row = { id: newId('player-mark'), ...wanted, undone: false, created_at: at, updated_at: at };
    tables.player_marks.push(row);
    log('player_marks', null, structuredClone(row), tag);
    return copy(row);
  };
  // A place's picture (M5b step 1 follow-up; ruled B), like private.place_picture_shown_to_me: for each of the reader's
  // groups, the picture piece shown to it on its current visit (the newest shown).
  const shownPlacePictures = (campaign: unknown, asPlayer?: unknown): { group: number; assetId: string }[] => {
    withGroupRows();
    const groups = groupsRead(campaign, asPlayer);
    return groups.flatMap((group) => {
      const visit = tables.group_places
        .filter((g) => g.campaign_id === campaign && Number(g.group_number) === group && !g.undone && !g.moved_on)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
      const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
      if (!visit || !place) return [];
      const shown = tables.piece_shows
        .filter((s) => s.group_place_id === visit.id && s.shown === true && !s.undone)
        .sort((a, b) => String(b.shown_at).localeCompare(String(a.shown_at)))
        .map((s) => tables.place_pieces.find((pc) => pc.id === s.piece_id && !pc.undone && pc.kind === 'picture' && typeof pc.asset_id === 'string'))
        .find((pc) => pc !== undefined);
      return shown ? [{ group, assetId: String(shown.asset_id) }] : [];
    });
  };
  // As private.is_rumours_table (20261114220000_dec_12e_rumours.sql).
  // mirrors: private.is_rumours_table from 20261114220000_dec_12e_rumours.sql
  const isRumoursTable = (data: Row): boolean => {
    const uses = (value: unknown): unknown[] => (typeof value === 'string' ? [value] : Array.isArray(value) ? value : []);
    return [...uses(data.uses), ...uses(data.use)].includes('world.rumours') || data.kind === 'rumours';
  };
  // A place's name as players read it goes through `plainText` too (#1302: …_fix_1302_place_names_plain.sql, part A, and
  // …_fix_1302b_more_place_names_plain.sql, part B); the GM's reads, and town_parts_for, keep the name as typed.
  // A place's or Area's activity as players get it (#915; fix round of PR 1056, finding 1): an entry keeps only
  // id, name, group, text, source and chance, so no other key a writer added reaches a player.
  const PLAYERS_ACTION_KEYS = ['id', 'name', 'group', 'text', 'source', 'chance'];
  // Null for an entry that is not an object (the read sends none).
  const playersActionOf = (entry: unknown): Row | null =>
    entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).filter(([k]) => PLAYERS_ACTION_KEYS.includes(k))) : null;
  // A rule's button as `r.value ->> 'button'` gives it, put into words: a string as it is, an object as its JSON text
  // (pf-12e's `{ icon, words }`), nothing as ''.
  const fakeButtonText = (value: unknown): string =>
    typeof value === 'string' ? plainText(value) : value && typeof value === 'object' ? plainText(JSON.stringify(value)) : '';
  const { isTown, townOpen, visitShown } = visitReads(tables);
  // A pack's location and every place it sits in (`parentId`, same pack), nearest first, at most 12.
  // A pack's locations as the rename reader reads entries, each with its row.
  const locationsOf = (pack: unknown) =>
    tables.library_entries.filter((e) => e.pack_id === pack && e.kind === 'location').map((row) => ({ row, kind: 'location', packEntryId: String(row.pack_entry_id), data: (row.data ?? {}) as Row }));
  // A pack's location by a stored id, as the GM's device finds it: the entry with that id, else the one entry that claims it
  // (locationNow, fakeDb/bookRowShows.ts).
  // mirrors: private.location_now from 20261226021630_fix_2077_place_in_doubt.sql
  const fakeLocationNow = (pack: unknown, entryId: unknown): Row | undefined => locationNow(tables, pack, entryId);
  // The id a stored id's entry has now; one nothing replaced, or two entries claim, as stored (…_renamed_place_reads_465.sql).
  const entryNow = (pack: unknown, entryId: unknown): unknown => fakeLocationNow(pack, entryId)?.pack_entry_id ?? entryId;
  // Of the places made from one entry, the one under its own id, else the oldest.
  const byOwnId = (places: Row[], entryId: unknown): Row | undefined =>
    [...places].sort((a, b) => Number(b.pack_entry_id === entryId) - Number(a.pack_entry_id === entryId) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))[0];
  /** An id the pack wrote, without the blanks around it (private.stock_trim). */
  const trimId = (value: unknown): string => String(value ?? '').trim();
  // A GM's switch on a place, read through a rename like the players' reads (private.switch_names_place): one naming the
  // entry's id, an old id it alone of the pack's places claims, by the whole entries, or one it alone lists as written in
  // the part players may read; the newest first.
  const switchOf = (campaign: unknown, pack: unknown, entry: Row, ruleId: unknown, which: string): Row | undefined => {
    const wholes = locationsOf(pack).map((place) => ({ ...place, data: wholeEntry(place.row) }));
    const old = oldIdsByEntry(wholes).get(`location/${String(entry.pack_entry_id)}`) ?? [];
    const onlyLister = (id: unknown) => {
      const listers = locationsOf(pack).filter((place) => Array.isArray(place.data.replaces) && place.data.replaces.includes(id));
      return listers.length === 1 ? listers[0]!.row : undefined;
    };
    const names = (id: unknown) => id === entry.pack_entry_id || old.includes(String(id)) || (fakeLocationNow(pack, id)?.pack_entry_id !== id && onlyLister(id) === entry);
    return tables.place_rule_switches
      .map((s, at) => ({ s, at }))
      .filter(({ s }) => s.campaign_id === campaign && s.pack_id === pack && s.rule_id === ruleId && s.which === which && !s.undone && names(s.entry_id))
      .sort((a, b) => String(b.s.updated_at ?? '').localeCompare(String(a.s.updated_at ?? '')) || b.at - a.at)[0]?.s;
  };
  // private.place_chain; with `whole`, private.place_chain_whole (#1957): each parent read from the whole entry, the part
  // the pack keeps for the GM too. Never `whole` for what a player is sent of the places themselves. Blanks around a
  // parent's id are dropped by both (#2018).
  const fakeChain = (pack: unknown, entryId: unknown, whole = false): Row[] => {
    const chain: Row[] = [];
    let at = fakeLocationNow(pack, entryId);
    while (at && chain.length < 12 && !chain.includes(at)) {
      chain.push(at);
      const parent = (whole ? wholeEntry(at) : (at.data as Row | undefined))?.parentId;
      at = typeof parent === 'string' ? fakeLocationNow(pack, parent.trim()) : undefined;
    }
    return chain;
  };
  // The name players see for a rule's or a check's place (the lead's ruling on ⚑ b, 2026-11-13): a place this group was
  // shown by its players' name; any other (a region the shown place sits in) under the shown place's own name.
  const fakeShownPlaceName = (campaign: unknown, group: number, pack: unknown, entry: Row, shownName: string): string => {
    const shown = tables.places.find(
      (p) =>
        p.campaign_id === campaign &&
        p.pack_id === pack &&
        entryNow(pack, p.pack_entry_id) === entry.pack_entry_id &&
        !p.undone &&
        placeShown(campaign, group, p.id),
    );
    return plainText(shown ? String(shown.players_name || shown.name) : shownName);
  };
  // private.named_in_doubt: the GM named a place for players on a row that is of this place by an id in doubt alone: one of
  // the two claims the other's id, and one of them finds no place that is still in the pack. Then no read of the players
  // has the pack's own name, or the GM's, for it.
  const namedInDoubt = (campaign: unknown, pack: unknown, entryId: unknown): boolean => {
    const place = fakeLocationNow(pack, entryId);
    const inPack = (found: Row | undefined) => !!found && found.removed !== true;
    return tables.places.some((m) => {
      if (m.campaign_id !== campaign || m.pack_id !== pack || m.undone || !String(m.players_name ?? '').trim()) return false;
      const now = fakeLocationNow(pack, m.pack_entry_id);
      const tied = (!!place && placeClaims(tables, place).includes(String(m.pack_entry_id))) || (!!now && placeClaims(tables, now).includes(String(entryId)));
      return tied && !(inPack(place) && inPack(now));
    });
  };
  // The name of a pack's place when it counts as shown to the group (P4's private.known_entry_name): a place made from it
  // the group was shown, or (ppf-1) a place inside it the group was shown, then under the players' name of the campaign's
  // oldest place made from it that has one (pn-1, #2042), else the pack's name for players.
  const fakeKnownEntryName = (campaign: unknown, group: number, pack: unknown, entry: Row): string | null => {
    const shown = fakeShownPlaceName(campaign, group, pack, entry, '');
    if (shown) return shown;
    const inside = tables.places.some(
      (q) =>
        q.campaign_id === campaign &&
        q.pack_id === pack &&
        !q.undone &&
        q.pack_entry_id !== entry.pack_entry_id &&
        placeShown(campaign, group, q.id) &&
        fakeChain(pack, q.pack_entry_id).slice(1).includes(entry),
    );
    const view = ((entry.data ?? {}) as Row).playerView as Row | undefined;
    const [given] = tables.places
      .filter((m) => m.campaign_id === campaign && m.pack_id === pack && !m.undone && String(m.players_name ?? '').trim() && entryNow(pack, m.pack_entry_id) === entry.pack_entry_id)
      .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
    if (inside && given) return plainText(String(given.players_name).trim());
    if (namedInDoubt(campaign, pack, entry.pack_entry_id)) return null;
    return inside ? plainText(typeof view?.name === 'string' && view.name.trim() ? view.name.trim().slice(0, 200) : String(entry.name ?? '')) : null;
  };
  // private.group_read_as: the reader (or the player the GM reads as) has an active character of their own in the group.
  const readsGroup = (campaign: unknown, group: number, asPlayer: unknown): boolean => {
    withGroupRows();
    return groupsRead(campaign, asPlayer).includes(group);
  };
  // private.current_group_place: where a group is now, on the expedition under way.
  const currentVisit = (campaign: unknown, group: number): Row | undefined =>
    tables.group_places
      .filter((g) => g.campaign_id === campaign && Number(g.group_number) === group && !g.undone && !g.moved_on && tables.expeditions.some((x) => x.id === g.expedition_id && !x.undone && (x.ended_at ?? null) === null))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  // What decides the players' reads of a place (#1924, …_reads_1924_new_eyes.sql).
  const visitsOf = groupVisits(tables);
  const trailOf = (campaign: unknown, group: number, asPlayer: unknown) => trailUntil(tables, campaign, group, readerAs(campaign, asPlayer));
  const { placeShown, placeNumber, replacedRule, visitedPlaceNames } = placeReads(tables, { visitShown, visits: visitsOf, chain: fakeChain, entryNow: fakeLocationNow, knownName: fakeKnownEntryName, readsGroup, trailUntil: trailOf, inTowns: (campaign, asPlayer) => inTowns.placesKnown(campaign, readerAs(campaign, asPlayer)), plain: plainText });
  // A map's title as players read it (#2037, src/testing/fakeDb/mapTitles.ts).
  const titles = mapTitles(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readersGroups: (campaign, asPlayer) => [...new Set(activeIn(campaign).map((a) => groupNumberOf(a.id)))].filter((group) => readsGroup(campaign, group, asPlayer)),
    placeShown: (campaign, group, place) => placeShown(campaign, group, place),
    visits: visitsOf,
    knownName: fakeKnownEntryName,
    plain: plainText,
  });
  // The old pieces with an eye (#2019).
  const { pieceHasEye, townVisit, readable } = oldPieces(tables, { currentVisit, entryNow: fakeLocationNow });
  // The names of a town (#2243).
  const names = townNames(tables, { townVisit, chain: (pack, entryId) => fakeChain(pack, entryId, true), entryNow: fakeLocationNow, nameOf: townPlaceRead, plainText });
  // The rules players may read at a place and those around it, narrowest first.
  // mirrors: private.rules_of_place from 20270102001750_town_2247_players_read.sql
  const rulesOfPlace = (campaign: unknown, group: number, place: Row, byGroup: boolean, knownAs: string | null = null): Row[] => {
    if (!place.pack_id || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place.pack_id)) return [];
    const chain = fakeChain(place.pack_id, place.pack_entry_id);
    const replaced = replacedRule(chain);
    return chain.flatMap((entry, depth) => {
      const rules = Array.isArray((entry.data as Row).rules) ? ((entry.data as Row).rules as Row[]) : [];
      return rules.flatMap((r) => {
        if (!r || typeof r !== 'object' || !trimId(r.id) || !r.name || replaced(depth, r)) return [];
        const eye = switchOf(campaign, place.pack_id, entry, trimId(r.id), 'eye');
        // Never a rule the pack keeps for the GM, whatever a switch says; else open unless the GM closed it.
        if (r.gmOnly === true || (eye && eye.value !== true)) return [];
        const own = plainText(knownAs ?? String(place.players_name || place.name));
        const placeName = depth === 0 || !byGroup ? own : fakeShownPlaceName(campaign, group, place.pack_id, entry, own);
        return [{ place_name: placeName, name: plainText(String(r.name)), body: r.text === undefined ? null : markedDeep(r.text), button: fakeButtonText(r.button) }];
      });
    });
  };
  // The arrival in a town (#2252).
  const arrivals = townArrival<Tag>(tables, {
    newId: () => newId('town-arrival'),
    isGm: isGmOf,
    townOfGroup: names.townOfGroup,
    entryNow: fakeLocationNow,
    chain: fakeChain,
    whole: (entry) => wholeEntry(entry),
    kept: (entry) => (tables.library_entry_secrets.find((s) => s.id === entry.id)?.data ?? {}) as Row,
    isRegion: (pack, type) => typeof type === 'string' && placeTypeOf(type.trim(), Number(tables.packs.find((k) => k.id === pack)?.format_version ?? 1)) === 'region',
    nameOf: (town) => townPlaceRead(town, `place:${String(town.pack_entry_id)}`, String(town.name))?.name ?? null,
    knownName: fakeKnownEntryName,
    plainText,
    groupOf: groupNumberOf,
    staysBehind: (actor) => staysBehind(tables, actor),
    artIn: pictureIn,
    savedAs: (path) => stampOf(`pack-files/${path}`),
    copyReady: (campaign, players) => copyReady(tables, campaign, players, (path) => files.has(path)),
    logLine: (row, answered, tag) => log('town_arrivals', null, { id: row.id, campaign_id: row.campaign_id, answered }, tag),
  });
  // Who is where in a town (#2245), Move on there, and what a player reads of it (#2247).
  const inTowns = townWhere<Tag>(tables, {
    me,
    newId: () => newId('character-settlement'),
    isGm: isGmOf,
    isMember: isMemberOf,
    readerAs,
    groupOf: groupNumberOf,
    townOfGroup: names.townOfGroup,
    placeOfGroup: (campaign, group) => tables.places.find((p) => p.id === townVisit(campaign, group)?.place_id),
    namesOf: names.namesOf,
    entryNow: fakeLocationNow,
    chain: (pack, entryId) => fakeChain(pack, entryId, true),
    visitShown,
    plainText,
    arrivalsTo: arrivals.playersPart,
    ownName: (town) => {
      const given = String(town.players_name ?? '').trim();
      if (given || !town.pack_id) return plainText(given || String(town.name));
      if (namedInDoubt(town.campaign_id, town.pack_id, town.pack_entry_id)) return null;
      const entry = fakeLocationNow(town.pack_id, town.pack_entry_id);
      const inPack = ((entry?.data as Row | undefined)?.playerView as Row | undefined)?.name;
      if (typeof inPack === 'string' && inPack.trim()) return plainText(inPack.trim());
      const kept = entry && tables.library_entry_secrets.some((s) => s.id === entry.id && 'name' in (s.data as Row));
      return kept ? null : plainText(String(town.name));
    },
    madeBefore: (tag) => new Set(tag?.requestId ? tables.events.filter((e) => e.request_id === tag.requestId && e.target_table === 'character_settlements' && e.before === null && e.actor_user_id === me()).map((e) => e.target_id) : []),
    logMade: (row, tag) => log('character_settlements', null, structuredClone(row), tag),
    change: (row, patch, tag) => changeRow('character_settlements', row, patch, tag),
    placeShown: (campaign, group, place) => placeShown(campaign, group, place),
    rulesOf: (campaign, group, place, byGroup, knownAs) => rulesOfPlace(campaign, group, place, byGroup, knownAs),
    // mirrors: private.town_part_orders from 20270102002020_town_2680_service_asks.sql
    ordersOf: (campaign, reader) => [...orders.read(campaign, reader), ...sales.read(campaign, reader).map((ask) => ({ ...ask, sale: true })), ...serviceAsks.read(campaign, reader).map((ask) => ({ ...ask, service: true }))],
    rowsOf: (campaign, reader, places) => townRows(tables, campaign, groupsRead(campaign, reader === me() ? null : reader), places, plainText).map((r) => ({ ...r, words: placeWordsRead(tables, r.words as Row) })),
  });
  suggestionsKnowTowns(tables, inTowns.isInTown);
  // The last place shown to a group, on the expedition under way (mc-39b).
  const lastShownVisit = (campaign: unknown, group: number): Row | undefined =>
    visitsOf(campaign, group)
      .filter((g) => placeShown(campaign, group, g.place_id) && tables.expeditions.some((x) => x.id === g.expedition_id && (x.ended_at ?? null) === null))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  // The campaign's shares of Knowledge, one for each section: the newest, where one was made under an old id of the place
  // and one under its new id (…_renamed_place_reads_465.sql).
  const newestShares = (campaign: unknown): Row[] => {
    const newest = new Map<string, Row>();
    for (const k of tables.knowledge_shares) {
      if (k.campaign_id !== campaign || k.undone) continue;
      const key = [k.group_number, k.pack_id, entryNow(k.pack_id, k.entry_id), k.section_at].join('|');
      const other = newest.get(key);
      if (!other || String(k.updated_at ?? '') >= String(other.updated_at ?? '')) newest.set(key, k);
    }
    return [...newest.values()];
  };
  // With one group left, everyone is the party (group 1) again.
  const tidyGroups = (campaign: unknown, tag: Tag) => {
    if (new Set(activeIn(campaign).map((a) => groupNumberOf(a.id))).size > 1) return;
    for (const m of tables.party_group_members) if (m.campaign_id === campaign && m.group_number !== 1) changeRow('party_group_members', m, { group_number: 1 }, tag);
  };
  // Like the deferred trigger on party_group_members (audit row 92, #2008): when an action has left a group number with
  // nobody in it, the number's open lost mark, travel row and live turn state close, under a request of their own; the
  // action's Undo opens them again, unless a row changed since or a new one has its place. (The database does it too when
  // the number's last character is deleted for good; the stand-in's delete does not.)
  // mirrors: private.end_group_number from 20261226000710_audit_92_group_number_again.sql
  const endingGroups = (run: () => Result, tag: Tag, undoneEvent?: string): Result => {
    const were = tables.party_group_members.map((m) => ({ row: m, campaign: m.campaign_id, group: Number(m.group_number) }));
    const result = run();
    if (result.error) return result;
    const moved = were.filter(({ row, group }) => Number(row.group_number) !== group);
    // Under no command's name: the lines are plain changes, as the database types them.
    const tagged = (request: unknown): Tag => ({ requestId: request ? `${String(request)}:group-ended` : null }) as Tag;
    const openLost = (trip: unknown, group: number) => tables.group_lost.find((l) => l.expedition_id === trip && Number(l.group_number) === group && l.found_day === null && !l.undone);
    const openTurn = (campaign: unknown, group: number) => tables.turn_states.find((s) => s.campaign_id === campaign && Number(s.group_number) === group && !s.closed && !s.undone);
    for (const { campaign, group } of moved) {
      if (tables.party_group_members.some((m) => m.campaign_id === campaign && Number(m.group_number) === group)) continue;
      const travel = travelRowOf(campaign, group);
      const lost = openLost(tripOf(campaign)?.id, group);
      const turn = openTurn(campaign, group);
      if (lost) changeRow('group_lost', lost, { found_day: Math.max(Number(lost.since_day), Number(travel?.day ?? lost.since_day)) }, tagged(tag?.requestId));
      if (travel) changeRow('travel_groups', travel, { undone: true }, tagged(tag?.requestId));
      if (turn) changeRow('turn_states', turn, { closed: true }, tagged(tag?.requestId));
    }
    const undone = undoneEvent ? tables.events.find((e) => e.id === undoneEvent) : undefined;
    if (!undone?.request_id || moved.length === 0) return result;
    const closes = tables.events.filter((e) => e.request_id === `${String(undone.request_id)}:group-ended` && e.actor_user_id === undone.actor_user_id && !tables.events.some((r) => r.reverts_event_id === e.id));
    for (const close of closes) {
      const table = close.target_table as 'group_lost' | 'travel_groups' | 'turn_states';
      const row = tables[table].find((r) => r.id === close.target_id);
      const group = Number(row?.group_number);
      if (!row || !moved.some((m) => m.campaign === row.campaign_id && Number(m.row.group_number) === group)) continue;
      const trip = tripOf(row.campaign_id)?.id;
      const was = structuredClone(row);
      if (table === 'group_lost' && row.expedition_id === trip && !row.undone && row.found_day === (close.after as Row).found_day && !openLost(trip, group)) row.found_day = null;
      else if (table === 'travel_groups' && row.expedition_id === trip && row.undone && !travelRowOf(row.campaign_id, group)) row.undone = false;
      else if (table === 'turn_states' && row.closed && !row.undone && !openTurn(row.campaign_id, group)) row.closed = false;
      else continue;
      if ('version' in row) row.version = Number(row.version) + 1;
      log(table, was, structuredClone(row), tagged(tag?.requestId), close);
    }
    return result;
  };
  // Travel (M5b step 1), like supabase/migrations/…_m5b_1_travel.sql: a travel row per group, paid in points; the
  // shortfall owed is paid first and the group arrives (its place moves on) when it's paid in full.
  // Who acts for a group (`playsInGroup`), and who reads what it reads (#2685): one who watches it only reads.
  // mirrors: private.in_my_group from 20270102002220_scene_2685_watchers.sql
  const playsInGroup = (campaign: unknown, group: number) => isMemberOf(campaign) && playsIn(tables, campaign, group, me());
  // mirrors: private.only_watches from 20270102002220_scene_2685_watchers.sql
  const onlyWatches = (campaign: unknown) => watchOf(tables, campaign, me()) !== null;
  const inMyGroup = (campaign: unknown, group: number) => isMemberOf(campaign) && (playsIn(tables, campaign, group, me()) || watchOf(tables, campaign, me())?.group === group);
  // Like the DM-C helpers (…_dm_c_955_dungeon_maps.sql): the reader's groups (the GM: group 1, or the one named), a
  // level a group visited (shown its place, or a live move on it), a level known (visited, or anything revealed).
  const gridReadersGroups = (campaign: unknown, group: unknown): number[] => {
    const numbers = [...new Set([1, ...tables.party_group_members.filter((m) => m.campaign_id === campaign).map((m) => Number(m.group_number))])];
    if (isGmOf(campaign)) return [group == null ? 1 : Number(group)];
    return numbers.filter((n) => inMyGroup(campaign, n) && (group == null || n === Number(group)));
  };
  const liveReveals = (gridId: unknown) => tables.grid_reveals.filter((r) => r.grid_id === gridId && !r.hidden && !r.undone);
  const gridVisited = (grid: Row, group: unknown) => {
    const groups = gridReadersGroups(grid.campaign_id, group);
    return (
      tables.group_places.some((gp) => gp.campaign_id === grid.campaign_id && gp.place_id === grid.place_id && !gp.undone && groups.includes(Number(gp.group_number)) && visitShown(gp.id)) ||
      tables.grid_moves.some((m) => m.grid_id === grid.id && !m.undone && groups.includes(Number(m.group_number)))
    );
  };
  const gridKnown = (grid: Row, group: unknown) => !grid.replaced && !grid.undone && isMemberOf(grid.campaign_id) && (liveReveals(grid.id).length > 0 || gridVisited(grid, group));
  // mirrors: private.group_readers from 20270102002220_scene_2685_watchers.sql
  // Like private.group_readers (fm-1): the players with an approved, active character of their own in the group now.
  // mirrors: private.party_split from 20270102001990_town_middle_repairs.sql
  const partySplit = (campaign: unknown): boolean => {
    withGroupRows();
    const inPlay = tables.actors.filter((a) => a.campaign_id === campaign && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && tables.party_group_members.some((m) => m.actor_id === a.id));
    return new Set(inPlay.map((a) => groupNumberOf(a.id))).size > 1 || inPlay.some((a) => staysBehind(tables, a.id));
  };
  const groupReaders = (campaign: unknown, group: number): string[] => [
    ...new Set(activeIn(campaign).filter((a) => groupNumberOf(a.id) === group && !staysBehind(tables, a.id) && (a.owner_type ?? 'user') === 'user' && typeof a.owner_user_id === 'string').map((a) => String(a.owner_user_id))),
    ...watchersOf(tables, campaign, group),
  ];
  const gettingLostOpen = (campaign: unknown) => (tables.campaigns.find((c) => c.id === campaign)?.settings as { gettingLost?: unknown } | undefined)?.gettingLost === 'open';
  const tripOf = (campaign: unknown) => tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
  const travelRowOf = (campaign: unknown, group: number): Row | undefined => {
    const trip = tripOf(campaign);
    return trip ? tables.travel_groups.find((t) => t.expedition_id === trip.id && t.group_number === group && !t.undone) : undefined;
  };
  const travelDone = (table: 'travel_groups' | 'group_lost', tag: Tag, may: (row: Row) => boolean = () => true): Result | null => {
    const done = requestTargets(table, tag);
    return done.length > 0 ? givenAgain(tables[table].find((t) => t.id === done[0]), may) : null;
  };
  /** The GM, or a player with a character in the row's group now. */
  const ofItsGroup = (row: Row) => isGmOf(row.campaign_id) || playsInGroup(row.campaign_id, Number(row.group_number));
  const mayRollLost = (row: Row) => isGmOf(row.campaign_id) || (gettingLostOpen(row.campaign_id) && playsInGroup(row.campaign_id, Number(row.group_number)));
  const goesTo = (campaign: unknown, group: number, name: unknown, tag: Tag) => {
    const trip = tripOf(campaign);
    if (!trip) return;
    const text = typeof name === 'string' ? name.trim() : '';
    const place = text ? namePlace(campaign, text, tag) : null;
    const here = tables.group_places.find((g) => g.expedition_id === trip.id && g.group_number === group && !g.moved_on && !g.undone);
    if (here && place && here.place_id === place.id) return;
    putGroupAt(campaign, trip.id, group, place ? place.id : null, tag);
  };
  const goesToId = (campaign: unknown, group: number, placeId: unknown, tag: Tag) => {
    const trip = tripOf(campaign);
    if (!trip) return;
    // Like the database (fm-1, the #528 nit): a place undone since is no place; the group arrives somewhere unnamed.
    const there = placeInCampaign(campaign, placeId) ? placeId : null;
    const here = tables.group_places.find((g) => g.expedition_id === trip.id && g.group_number === group && !g.moved_on && !g.undone);
    if (here && (here.place_id ?? null) === there) return;
    putGroupAt(campaign, trip.id, group, there, tag);
  };
  // Like …_fm1_group_log_audience.sql (7): the GM's part of a travel row (the place it is entering, as the GM names it
  // and by its id), made with the row and never logged at its making.
  const travelSecretOf = (row: Row): Row => {
    let secret = tables.travel_group_secrets.find((s) => s.id === row.id);
    if (!secret) {
      secret = { id: row.id, campaign_id: row.campaign_id, pending_place_name: null, pending_place_id: null };
      tables.travel_group_secrets.push(secret);
    }
    return secret;
  };
  // Like private.entering_name_for_players: what a group's players may read of the place it is entering: that place's
  // players' name, and only when one of its pieces has been shown to that group on a visit; otherwise nothing.
  const enteringNameForPlayers = (campaign: unknown, group: number, placeId: unknown, name: unknown): string | null => {
    const typed = typeof name === 'string' ? name.trim().toLowerCase() : '';
    const named = typed ? tables.places.filter((p) => p.campaign_id === campaign && !p.undone && String(p.name).toLowerCase() === typed) : [];
    const fromPacks = named.filter((p) => p.pack_entry_id);
    const place = placeId ? placeInCampaign(campaign, placeId) : (named.find((p) => !p.pack_entry_id) ?? (fromPacks.length === 1 ? fromPacks[0] : undefined));
    if (!place) return null;
    const shown = tables.group_places.some(
      (gp) =>
        gp.place_id === place.id &&
        gp.campaign_id === campaign &&
        Number(gp.group_number) === group &&
        !gp.undone &&
        tables.expeditions.some((x) => x.id === gp.expedition_id && !x.undone) &&
        visitShown(gp.id),
    );
    // A players' name with no words once its marks are labels gives no name, as the database since #1302, part C.
    return shown ? plainText(String(place.players_name || place.name)) || null : null;
  };
  const noPending = { pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, pending_owed: null };
  const payOwed = (row: Row, points: number, tag: Tag): Row => {
    if (row.pending_owed === null || row.pending_owed === undefined) return row;
    const paid = Math.min(Number(row.pending_owed), Math.max(points, 0));
    const left = Number(row.pending_owed) - paid;
    if (left > 0) {
      changeRow('travel_groups', row, { spent: Number(row.spent) + paid, pending_owed: left }, tag);
      return row;
    }
    // Like the database (fm-1): the place being entered is read from, and cleared in, the GM's part of the row.
    const secret = travelSecretOf(row);
    const name = secret.pending_place_name;
    const placeId = secret.pending_place_id;
    changeRow('travel_groups', row, { spent: Number(row.spent) + paid, terrain_id: row.pending_terrain_id, route_id: row.pending_route_id, ...noPending }, tag);
    changeRow('travel_group_secrets', secret, { pending_place_name: null, pending_place_id: null }, tag);
    if (placeId) goesToId(row.campaign_id, Number(row.group_number), placeId, tag);
    else goesTo(row.campaign_id, Number(row.group_number), name, tag);
    return row;
  };
  const travelRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    start_travel_day: ({ campaign, group_no, day, total, pace, gm_per_day }, tag) => {
      const made = madeBy('travel_groups', tag);
      if (made) return copy(tables.travel_groups.find((t) => t.id === made.target_id));
      const done = travelDone('travel_groups', tag);
      if (done) return done;
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (typeof day !== 'number' || day < 0 || typeof total !== 'number' || total < 0 || !['foot', 'riding', 'cart'].includes(String(pace))) return plain('A day, a budget and a pace are needed.');
      const trip = tripOf(campaign);
      if (!trip) return plain('Start an expedition first.');
      withGroupRows();
      if (!tables.party_groups.some((g) => g.campaign_id === campaign && g.number === group_no)) return plain("That group isn't there any more.");
      const found = travelRowOf(campaign, Number(group_no));
      if (!found) {
        const row: Row = {
          id: newId('travel'), campaign_id: campaign, expedition_id: trip.id, group_number: Number(group_no), day, total, gm_per_day: gm_per_day ?? null, pace,
          spent: 0, forced: 0, terrain_id: null, route_id: null, ...noPending, created_by: me(), undone: false, version: 1, created_at: new Date().toISOString(),
        };
        tables.travel_groups.push(row);
        log('travel_groups', null, structuredClone(row), tag);
        return copy(row);
      }
      if (Number(found.day) >= day) return copy(found);
      changeRow('travel_groups', found, { day, total, pace, gm_per_day: gm_per_day ?? null, spent: 0, forced: 0 }, tag);
      return copy(payOwed(found, total, tag));
    },
    travel_move: ({ campaign, group_no, cost, terrain_id, route_id, place_name, place_id, seen_version }, tag) => {
      const done = travelDone('travel_groups', tag);
      if (done) return done;
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (typeof cost !== 'number' || cost < 0 || cost > 100000) return plain('A whole cost, 0 or more, is needed.');
      let name = typeof place_name === 'string' && place_name.trim() ? place_name.trim() : null;
      if (place_id) {
        const place = tables.places.find((p) => p.id === place_id && p.campaign_id === campaign && !p.undone);
        if (!place) return plain("That place isn't in this campaign.");
        name = String(place.name);
      }
      const row = travelRowOf(campaign, Number(group_no));
      if (!row) return plain('Start the day first.');
      if (isStale(row, seen_version)) return staleResult;
      const pay = Math.min(Math.max(Number(row.total) - Number(row.spent), 0), cost);
      const owed = cost - pay;
      if (owed > 0) {
        // Like the database (fm-1): the GM's name and the place go to the GM's part of the row; the players' part gets
        // only what that group's players may read of it.
        const forPlayers = enteringNameForPlayers(campaign, Number(group_no), place_id, name);
        changeRow('travel_groups', row, { spent: Number(row.spent) + pay, pending_place_name: forPlayers, pending_place_id: null, pending_terrain_id: terrain_id ?? null, pending_route_id: route_id ?? null, pending_owed: owed }, tag);
        endSuggestions(campaign, Number(group_no), 'moved', tag);
        changeRow('travel_group_secrets', travelSecretOf(row), { pending_place_name: name, pending_place_id: place_id ?? null }, tag);
        return copy(row);
      }
      changeRow('travel_groups', row, { spent: Number(row.spent) + pay, terrain_id: terrain_id ?? null, route_id: route_id ?? null, ...noPending }, tag);
      endSuggestions(campaign, Number(group_no), 'moved', tag);
      changeRow('travel_group_secrets', travelSecretOf(row), { pending_place_name: null, pending_place_id: null }, tag);
      if (place_id) goesToId(campaign, Number(group_no), place_id, tag);
      else goesTo(campaign, Number(group_no), name, tag);
      return copy(row);
    },
    set_travel_budget: ({ campaign, group_no, total, pace, gm_per_day, seen_version }, tag) => {
      const done = travelDone('travel_groups', tag);
      if (done) return done;
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (typeof total !== 'number' || total < 0 || !['foot', 'riding', 'cart'].includes(String(pace))) return plain('A budget and a pace are needed.');
      const row = travelRowOf(campaign, Number(group_no));
      if (!row) return plain('Start the day first.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('travel_groups', row, { total, pace, gm_per_day: gm_per_day ?? null }, tag);
      return copy(row);
    },
    // mirrors: public.force_march from 20270102002220_scene_2685_watchers.sql
    force_march: ({ campaign, group_no, added, seen_version }, tag) => {
      const done = travelDone('travel_groups', tag, ofItsGroup);
      if (done) return done;
      if (!(isGmOf(campaign) || playsInGroup(campaign, Number(group_no)))) return refused("You don't have permission to do that.");
      if (typeof added !== 'number' || added < 0 || added > 100000) return plain('A whole number of points, 0 or more, is needed.');
      const row = travelRowOf(campaign, Number(group_no));
      if (!row) return plain('Start the day first.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('travel_groups', row, { total: Number(row.total) + added, forced: Number(row.forced) + 1 }, tag);
      payOwed(row, added, tag);
      // Rest falls due that evening in camp's Sleep step (ruled 2026-11-03, SC-4-3 A): nothing is called now.
      return copy(row);
    },
    spend_travel_day: ({ campaign, group_no, seen_version }, tag) => {
      const done = travelDone('travel_groups', tag);
      if (done) return done;
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const row = travelRowOf(campaign, Number(group_no));
      if (!row) return plain('Start the day first.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('travel_groups', row, { spent: Math.max(Number(row.spent), Number(row.total)) }, tag);
      return copy(row);
    },
    set_lost: ({ campaign, group_no, day, note }, tag) => {
      const made = madeBy('group_lost', tag);
      if (made) return copy(tables.group_lost.find((l) => l.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const trip = tripOf(campaign);
      if (!trip) return plain('Start an expedition first.');
      withGroupRows();
      if (!tables.party_groups.some((g) => g.campaign_id === campaign && g.number === group_no)) return plain("That group isn't there any more.");
      const open = tables.group_lost.find((l) => l.expedition_id === trip.id && l.group_number === group_no && l.found_day === null && !l.undone);
      if (open) return copy(open);
      const row: Row = {
        id: newId('lost'), campaign_id: campaign, expedition_id: trip.id, group_number: Number(group_no), since_day: Math.max(Number(day ?? 0), 0), found_day: null, attempts: 0,
        roll: null, roll_by: null, note: typeof note === 'string' ? note.trim() : '', created_by: me(), undone: false, version: 1, created_at: new Date().toISOString(),
      };
      tables.group_lost.push(row);
      log('group_lost', null, structuredClone(row), tag);
      return copy(row);
    },
    // mirrors: public.enter_lost_roll from 20270102002220_scene_2685_watchers.sql
    enter_lost_roll: ({ lost, roll, seen_version }, tag) => {
      const done = travelDone('group_lost', tag, mayRollLost);
      if (done) return done;
      const row = tables.group_lost.find((l) => l.id === lost);
      if (!row || !mayRollLost(row)) return refused("You don't have permission to do that.");
      if (row.found_day !== null || row.undone) return plain('The group already found the way.');
      const text = typeof roll === 'string' ? roll.trim() : '';
      if (!text || text.length > 20) return plain('What did the dice show?');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('group_lost', row, { roll: text, roll_by: me() }, tag);
      return copy(row);
    },
    resolve_lost: ({ lost, outcome, day, seen_version }, tag) => {
      const done = travelDone('group_lost', tag);
      if (done) return done;
      const row = tables.group_lost.find((l) => l.id === lost);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.found_day !== null || row.undone) return plain('The group already found the way.');
      if (isStale(row, seen_version)) return staleResult;
      if (outcome === 'found') changeRow('group_lost', row, { found_day: Math.max(Number(day ?? row.since_day), Number(row.since_day)) }, tag);
      else if (outcome === 'still') changeRow('group_lost', row, { attempts: Number(row.attempts) + 1, roll: null, roll_by: null }, tag);
      else return plain('Found the way, or still lost?');
      return copy(row);
    },
  };
  // EB8 (…_eb8_805_way_states.sql): a route's whole entry, its GM-only part included (private.route_whole), and a way's
  // state row made as the database's functions make it.
  const isPlainObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
  const routeWholeOf = (pack: string, route: string): Row | null => {
    const entry = tables.library_entries.find((e) => e.pack_id === pack && e.kind === 'route' && e.pack_entry_id === route);
    return entry ? { ...((entry.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === entry.id)?.data ?? {}) as Row) } : null;
  };
  const addWayState = (campaign: unknown, pack: string, route: string, state: 'open' | 'opened', label: unknown, tag: Tag): Row => {
    const words = typeof label === 'string' ? label.trim().slice(0, 200) : '';
    const row: Row = { id: newId('way-state'), campaign_id: campaign, pack_id: pack, route_entry_id: route, state, label: words || null, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    tables.way_states.push(row);
    log('way_states', null, structuredClone(row), tag);
    return row;
  };
  // Like private.grid_squares_ok and private.grid_squares_union (DM-C): squares inside the grid, each once, sorted by
  // row then column; undefined when one isn't a square of it.
  const gridSquares = (value: unknown, level: Row): [number, number][] | undefined => {
    if (!Array.isArray(value)) return undefined;
    const keys = new Map<string, [number, number]>();
    for (const s of value) {
      if (!Array.isArray(s) || s.length !== 2 || !s.every((n) => Number.isInteger(n) && n >= 0)) return undefined;
      if (s[0] >= Number(level.width) || s[1] >= Number(level.height)) return undefined;
      keys.set(`${s[0]},${s[1]}`, [s[0], s[1]]);
    }
    return [...keys.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  };
  // Like private.grid_path_ok (DM-C): one to 500 squares of the grid, each next to the one before.
  const gridPathOk = (path: unknown, level: Row): boolean => {
    if (!Array.isArray(path) || path.length < 1 || path.length > 500 || !gridSquares(path, level)) return false;
    const steps = path as [number, number][];
    return steps.every((s, i) => i === 0 || Math.max(Math.abs(s[0] - steps[i - 1]![0]), Math.abs(s[1] - steps[i - 1]![1])) === 1);
  };
  const drawingsOfLevels = levelDrawings(tables, { isGm: isGmOf, paintedBefore, holdCopy, replaced: (asset) => replacedCopies.add(asset) });
  // A dungeon's doors (M11, #1791): what the functions below share.
  const doorsOfLevels = dungeonDoors<Tag>(tables, {
    me,
    isGm: isGmOf,
    newId: () => newId('door'),
    madeBefore: (tag) => madeBy('door_states', tag)?.target_id,
    repeated,
    change: (row, patch, tag) => changeRow('door_states', row, patch, tag),
    log: (table, row, tag) => log(table, null, row, tag),
    holdCopies: (grid) => hideLevelCopies(grid, null),
  });
  const aheadRows = rowsAhead<Tag>(tables, {
    isGm: isGmOf,
    newId,
    now: () => seq,
    madeBefore: (tag) => madeBy('place_rows_ahead', tag)?.target_id,
    change: (table, row, patch, tag) => changeRow(table, row, patch, tag),
    log: (table, row, tag) => log(table, null, structuredClone(row), tag),
    currentVisit,
    plain: plainText,
    withNames: (place, words) => withMagicNames(tables, place, words, () => newId('magic-item')),
    routeWhole: routeWholeOf,
    wayHidden: doorsOfLevels.wayHidden,
    wayShown: doorsOfLevels.wayShown,
    inPlay: (campaign, entry, anyPart) => entryInPlay(tables, campaign, entry, anyPart),
  });
  // Like private.add_grid_move (DM-C; M11): a move on a live grid of the campaign, by the GM, and what comes into sight.
  const gridMove = (args: Row, kind: 'step' | 'place', path: unknown, tag: Tag): Result => {
    const made = madeBy('grid_moves', tag);
    if (made) return copy(tables.grid_moves.find((m) => m.id === made.target_id));
    if (!isGmOf(args.campaign)) return refused("You don't have permission to do that.");
    const level = tables.level_grids.find((g) => g.id === args.grid);
    if (!level || level.campaign_id !== args.campaign || level.replaced || level.undone) return raised("That map isn't in this campaign.");
    withGroupRows();
    if (!tables.party_groups.some((g) => g.campaign_id === args.campaign && g.number === Number(args.party_group))) return raised("That group isn't in this campaign.");
    const steps = path as [number, number][];
    if (!gridPathOk(path, level)) return raised("That path isn't on this map.");
    const cleared = gridSquares(args.explored ?? [], level);
    if (!cleared) return raised("Those squares aren't on this map.");
    const last = steps[steps.length - 1]!;
    const row: Row = {
      id: newId('grid-move'), campaign_id: args.campaign, group_number: Number(args.party_group), grid_id: level.id, kind, path: steps, at_col: last[0], at_row: last[1],
      feet: kind === 'step' ? steps.length * Number(level.feet) : 0, clock_seconds: Number(tables.campaign_clocks.find((c) => c.campaign_id === args.campaign)?.seconds ?? 0),
      explored: gridSquares([...steps, ...cleared], level), undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    tables.grid_moves.push(row);
    log('grid_moves', null, structuredClone(row), tag);
    endSuggestions(args.campaign, Number(args.party_group), 'moved', tag);
    const unkept = isPlainObject(args.sight) ? doorsOfLevels.keepSight(level, Number(args.party_group), args.sight, tag) : null;
    return unkept ? { data: null, error: unkept } : copy(row);
  };
  /** Who reads for the character `who`: their own player; undefined for any other. */
  const ownCharacterReader = (campaign: unknown, who: unknown, asPlayer: unknown): string | undefined => {
    const reader = readerAs(campaign, asPlayer);
    return isMemberOf(campaign) && activeIn(campaign).some((a) => a.id === who && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader) ? reader : undefined;
  };
  // A town's shops: prices, stock and what the GM sets there (#2257): src/testing/fakeDb/townShops.ts.
  const shops = townShops<Tag>(tables, {
    newId: () => newId('town-shop-mark'),
    isGm: isGmOf,
    isRetired: (campaign) => tables.campaigns.some((c) => c.id === campaign && c.retired_at),
    retired: { data: null, error: { message: RETIRED } },
    madeBefore: (tag) => madeBy('town_shop_marks', tag)?.target_id,
    repeated,
    change: (row, patch, tag) => changeRow('town_shop_marks', row, patch, tag),
    logMade: (row, tag) => log('town_shop_marks', null, structuredClone(row), tag),
    me,
    rulesSets: (campaign) => rulesSetsOf(campaign),
    winningItem,
    whole: (entry) => wholeEntry(entry),
    forSale: (whole) => entryForSale(whole),
    readablePrice: (campaign, whole) => (startsUnidentified(whole, unidentifiedCategories(tables, campaign)) ? undefined : visiblePart(whole).value),
    faceOf: (campaign, whole) => {
      const said = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
      const named = whole.identified !== false && !startsUnidentified(whole, unidentifiedCategories(tables, campaign)) && said(visiblePart(whole).name) !== '';
      return named ? null : said(whole.appearsAs) || singularOf(campaign, faceCategory(said(whole.category), itemFaceData(whole)));
    },
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    ordersAt: (campaign, reader, who, key) => orders.read(campaign, reader, who, key),
    secretCondition: (campaign, id) => !!secretConditionIn(campaign, id),
    plainText,
    entryNow: fakeLocationNow,
    chain: fakeChain,
    changerOf: (town, key) => changers.changerOf(town, key),
  });
  // The money changer there (#2266): src/testing/fakeDb/moneyChanger.ts.
  const changers: ReturnType<typeof moneyChangers<Tag>> = moneyChangers<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    repeated,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    servicesOf: names.servicesOf,
    coinChanging: names.coinChanging,
    worthsOf: shops.worthsOf,
    untagged: (tag) => {
      const action = coinAction(tag, 'shop.changeCoins');
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    writePurse: (purse, coins, tag, reason) => writePurse(purse, coins, tag, reason),
  });
  // A purchase there (#2259): src/testing/fakeDb/payment.ts.
  const buying = buyRpc<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    lineBefore: (tag) => (tag?.requestId ? tables.events.find((e) => e.request_id === tag.requestId && e.target_table === 'inventory_lines' && e.actor_user_id === me())?.target_id : undefined),
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    shops,
    plainText,
    untagged: (tag) => {
      const action = coinAction(tag, 'shop.buy');
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    writePurse: (purse, coins, tag, reason) => writePurse(purse, coins, tag, reason),
    join: (args, tag) => joinRpcs.join_added_line!(args, tag).data,
    itemOf: winningItem,
    whole: (entry) => wholeEntry(entry),
    conditionOn: (campaign, id) => withModifiers(tables, campaign, [], [{ id }], false) as Row[],
    madeLine: (campaign, made) => madeLine(tables, campaign, made),
    chargesHidden: (campaign, category, data) =>
      chargesHiddenIn(tables, campaign) &&
      ((isObject(data) && isObject(data.charges)) || rulesSetsOf(campaign).some((set) => typeof ((set.magicItems as Row | undefined)?.charges as Row | undefined)?.[String(category)] === 'string')),
    land: (values, tag, reason) => {
      const dead = deadReceiver(tables.actors, values.actor_id);
      if (dead) return { refusal: dead };
      const line = copyItemDetails(
        {
          id: `line-${crypto.randomUUID()}`, location_id: null, cost: '', notes: '', source_pack_id: null, source_entry_id: null, charges_left: null, charges_used: 0,
          spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, created_at: new Date().toISOString(), version: 1, ...values,
        },
        tables,
      )!;
      const wrong = modifiersMoved(tables, line);
      if (wrong) return { refusal: raised(wrong) };
      Object.assign(line, storedLine(line, null));
      tables.inventory_lines.push(line);
      log('inventory_lines', null, structuredClone(line), tag ? { ...tag, whatFor: reason } : tag);
      return { id: line.id };
    },
    allOrNothing,
  });
  // Rooms, food and a bath at an inn (#2269).
  const payInn = (campaign: unknown, actor: unknown, sum: Record<string, number>, name: string, tag: Tag, reason: string): { purse: unknown } | { refusal: Result } => {
    const purse = purseOf(campaign, actor, null)!;
    const held = (purse.coins ?? {}) as Record<string, number>;
    const left = paid(held, sum, shops.worthsOf(campaign), name);
    if ('refusal' in left) return left;
    if (Object.keys({ ...held, ...left.coins }).some((coin) => (held[coin] ?? 0) !== (left.coins[coin] ?? 0))) writePurse(purse, left.coins, tag, reason);
    return { purse: purse.id };
  };
  const untaggedInn = (tag: Tag, command: string): Result | null => {
    const action = coinAction(tag, command);
    return 'refusal' in action ? action.refusal : null;
  };
  const living = lifestylesIn(tables, (campaign) => rulesSetsOf(campaign));
  const inns = townInn<Tag>(tables, {
    newId: () => newId('town-room'),
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    keyNow: inTowns.keyNow,
    shops,
    rulesSets: (campaign) => rulesSetsOf(campaign),
    whole: (entry) => wholeEntry(entry),
    entryNow: fakeLocationNow,
    chain: fakeChain,
    madeBefore: (table, tag) => requestTargets(table, tag)[0],
    untagged: (tag, command) => untaggedInn(tag, command),
    pay: (...how) => payInn(...how),
    freeFor: living.freeFor,
    clock: (campaign) => Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0),
    change: (row, patch, tag, reason) => changeRow('town_rooms', row, patch, tag ? { ...tag, whatFor: reason } : tag),
    logMade: (row, tag, reason) => log('town_rooms', null, structuredClone(row), tag ? { ...tag, whatFor: reason } : tag),
    logShare: (before, after, tag, { type, request, reason, reverting }) =>
      log('town_room_shares', before, after, tag ? { ...tag, ...(type ? { type } : {}), ...(request ? { requestId: request } : {}), ...(reason ? { whatFor: reason } : {}) } : tag, reverting),
    allOrNothing,
  });
  // What dawn and dusk do to a room (#2271).
  const linedAs = (tag: Tag, { type, request, reason }: LineAs): Tag => (tag ? { ...tag, ...(type ? { type } : {}), ...(request ? { requestId: request } : {}), ...(reason ? { whatFor: reason } : {}) } : tag);
  const campaignUnits = (campaign: unknown) => {
    const sets = rulesSetsOf(campaign);
    const lengths = ((tables.campaigns.find((c) => c.id === campaign)?.settings as { time?: Row } | undefined)?.time ?? {}) as Record<string, number>;
    return timeUnits({ roundSeconds: lengths.roundSeconds ?? 6, turnMinutes: lengths.turnMinutes ?? 10, dayHours: lengths.dayHours ?? 24, turnsPerHour: turnsPerHourOf(sets) }, timeExtraOf(sets));
  };
  const nights = townNights<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    guestOf: inns.guestOf,
    whereOf: inTowns.whereOf,
    rulesSets: (campaign) => rulesSetsOf(campaign),
    units: (campaign) => campaignUnits(campaign),
    clock: (campaign) => clockNow(campaign),
    sharersOf: inns.shares.sharersOf,
    living,
    resting: (): TownRest<Tag> => rest,
    leftAs: (...room) => leaving.leftAs(...room),
    results: (campaign, at, undo) => {
      const opened = new Set<unknown>();
      dawnResults(tables, campaign, at, undo, opened, { isTownCheck, whereOf: inTowns.whereOf });
      for (const id of opened) if (!tables.dawn_openings.some((d) => d.check_result_id === id)) tables.dawn_openings.push({ check_result_id: id, campaign_id: campaign, at_seconds: at });
    },
    resultsWait: (campaign) => tables.check_results.some((r) => r.campaign_id === campaign && !r.revealed && !r.undone),
    pay: (campaign, actor, sum, name, tag, reason, as) => payInn(campaign, actor, sum, name, linedAs(tag, as), reason),
    payFor: inns.payFor,
    paidBefore: (tag) => requestTargets('town_nights', tag)[0],
    givenUpBefore: (tag) => requestTargets('town_rooms', tag)[0],
    untagged: untaggedInn,
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      if (patch && 'version' in row) row.version = Number(row.version) + 1;
      log(table, was, structuredClone(row), linedAs(tag, as), as.reverting);
    },
    allOrNothing,
  });
  // A character's rest in a town (#2273).
  const rest: TownRest<Tag> = townRest<Tag>(tables, {
    living,
    me,
    isGm: isGmOf,
    readerOf: ownCharacterReader,
    guestOf: inns.guestOf,
    whereOf: inTowns.whereOf,
    sharersOf: inns.shares.sharersOf,
    // mirrors: private.open_rules_sets from 20270102001900_town_2273_rest.sql
    rulesSets: (campaign) => rulesSetsOf(campaign, false),
    clock: (campaign) => clockNow(campaign),
    dayOf: (campaign) => campaignUnits(campaign).day!,
    dawnAfter: nights.dawnAfter,
    before: (tag) => requestTargets('town_rests', tag)[0],
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      log(table, was, structuredClone(row), linedAs(tag, as), as.reverting);
    },
    allOrNothing,
  });
  // Healing at dawn there, and Prepare spells after a night (#2274).
  const waking = townHeal<Tag>(tables, {
    guestOf: inns.guestOf,
    before: (tag) => requestTargets('town_rest_gains', tag),
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      log(table, was, structuredClone(row), linedAs(tag, as), as.reverting);
    },
    allOrNothing,
  });
  // The rooms that characters leave behind at a start (#2272).
  const leaving: TownLeaving<Tag> = townLeaving<Tag>(tables, {
    living,
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    guestOf: inns.guestOf,
    whereOf: inTowns.whereOf,
    clock: (campaign) => clockNow(campaign),
    dayOf: (campaign) => campaignUnits(campaign).day!,
    dawnAfter: nights.dawnAfter,
    rest,
    shares: inns.shares,
    payFor: inns.payFor,
    before: (tag) => requestTargets('town_leavings', tag)[0],
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      if (patch && 'version' in row) row.version = Number(row.version) + 1;
      log(table, was, structuredClone(row), linedAs(tag, as), as.reverting);
    },
    allOrNothing,
  });
  // How a character lives in a town (#2275).
  const lifestyle = townLifestyle<Tag>(tables, {
    living,
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    guestOf: inns.guestOf,
    whereOf: inTowns.whereOf,
    clock: (campaign) => clockNow(campaign),
    duskAfter: nights.duskAfter,
    before: (table, tag) => requestTargets(table, tag)[0],
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    payFor: inns.payFor,
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      log(table, was, structuredClone(row), linedAs(tag, as));
    },
    allOrNothing,
  });
  // Services, and a line that sells a thing (#2264): src/testing/fakeDb/townServices.ts.
  const services: ReturnType<typeof townServices<Tag>> = townServices<Tag>(tables, {
    isGm: isGmOf,
    me,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    servicesOf: names.servicesOf,
    shops,
    whole: (entry) => wholeEntry(entry),
    inns,
    landBought: buying.landBought,
    madeBefore: (table, tag) => requestTargets(table, tag)[0],
    asksOf: (campaign, reader, who, key) => serviceAsks.read(campaign, reader, who, key),
    allOrNothing,
  });
  // Coins stored there (#2268): src/testing/fakeDb/storedCoins.ts.
  const stored = storedCoins<Tag>(tables, {
    newId: () => newId('stored'),
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    guestOf: inns.guestOf,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    changerOf: (town, key) => changers.changerOf(town, key),
    storedPlace: names.storedPlace,
    worthsOf: shops.worthsOf,
    dayOf: (campaign) => campaignUnits(campaign).day ?? 86_400,
    calendarOf: (campaign) => ({
      calendar: tables.campaign_packs
        .filter((cp) => cp.campaign_id === campaign)
        .sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0))
        .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'calendar'))[0]?.data as Row | undefined,
      start: (tables.campaigns.find((c) => c.id === campaign)?.settings as Row | undefined)?.calendarStart,
    }),
    clock: (campaign) => clockNow(campaign),
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    changedCoins: (purse, coins, sign) => changedCoins(purse, coins, sign),
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch);
      else tables[table].push(row);
      if (patch && 'version' in row) row.version = Number(row.version) + 1;
      log(table, was, structuredClone(row), linedAs(tag, as));
    },
    madeBefore: (table, tag) => requestTargets(table, tag),
    allOrNothing,
  });
  // An item left at a service (#2265): src/testing/fakeDb/townLeftItems.ts.
  const leftItems = townLeftItems<Tag>(tables, {
    newId: (kind) => (kind === 'left-item' || kind === 'left-line' ? newId(kind) : crypto.randomUUID()),
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    keyNow: inTowns.keyNow,
    inns,
    serviceFor: services.rowFor,
    servicesAt: services.rowsAt,
    clock: (campaign) => clockNow(campaign),
    day: (campaign) => campaignUnits(campaign).day ?? 86_400,
    plainText,
    trueName: (line) => {
      const entry = tables.library_entries.find((e) => e.kind === 'item' && e.pack_id === line.source_pack_id && e.pack_entry_id === line.source_entry_id);
      return entry ? plainText(String(wholeEntry(entry).name ?? entry.name)) : null;
    },
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    changedCoins: (purse, coins, sign) => changedCoins(purse, coins, sign),
    partOf: (line, part) => {
      moveCounted(line.id, part.id, 1);
      tieMagicSplit(tables, line.id, part.id);
    },
    joinedBack: (line, part) => void moveCounted(part.id, line.id, 1),
    log: (table, before, after, tag, { reverting, ...as }) => log(table, before, after, linedAs(tag, as), reverting),
    madeBefore: (table, tag) => requestTargets(table, tag),
    allOrNothing,
  });
  // A thing asked for at a shop, offered, ordered and bought (#2261): src/testing/fakeDb/townOrders.ts.
  const orders: ReturnType<typeof townOrders<Tag>> = townOrders<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    keyNow: inTowns.keyNow,
    standsAt: leftItems.standsAt,
    groupOf: groupNumberOf,
    shops,
    inns,
    buying,
    clock: (campaign) => clockNow(campaign),
    day: (campaign) => campaignUnits(campaign).day ?? 86_400,
    plainText,
    // The line as the pack's own rules would leave it.
    // mirrors: private.made_line_shown from 20270102001930_town_2262_made.sql
    shownMade: (campaign, made) => {
      const line: Row = { campaign_id: campaign, library_entry_id: null, source_pack_id: null, revealed_fields: [], conditions: [], ...structuredClone(madeLine(tables, campaign, made)) };
      const wrong = modifiersMoved(tables, line);
      if (wrong) return wrong;
      const { identified, name, appears_as, noticed, category, weight_coin, slots, stack, item_data, conditions } = { ...line, ...storedLine(line, null) } as Row;
      return { identified, name, appears_as, noticed, category, weight_coin, slots, stack, item_data, conditions };
    },
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    writePurse: (purse, coins, tag, reason) => writePurse(purse, coins, tag, reason),
    log: (before, after, tag, as) => log('requests', before, after, linedAs(tag, as)),
    otherPlaceOf: (ask) => (ask.kind === 'serviceAsk' ? serviceAsks.placeOf(ask) : sales.shopOf(ask)),
    madeBefore: (table, tag) => requestTargets(table, tag),
    allOrNothing,
  });
  // A thing sold at a shop, or offered to one (#2263): src/testing/fakeDb/townSell.ts.
  const sales: ReturnType<typeof townSell<Tag>> = townSell<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    readerOf: ownCharacterReader,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    keyNow: inTowns.keyNow,
    standsAt: leftItems.standsAt,
    groupOf: groupNumberOf,
    shops,
    inns,
    plainText,
    whole: (entry) => wholeEntry(entry),
    hiddenOn: (line) => lineFacts(line, wholeOfEntry(entryOfLine(line))),
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    changedCoins: (purse, coins, sign) => changedCoins(purse, coins, sign),
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch, { version: Number(row.version ?? 1) + 1 });
      else tables[table].push(row);
      log(table, was, structuredClone(row), linedAs(tag, as));
    },
    takeOut: (line, tag, as) => {
      tables.inventory_lines.splice(tables.inventory_lines.indexOf(line), 1);
      const secret = tables.inventory_line_secrets.findIndex((s) => s.id === line.id);
      if (secret >= 0) log('inventory_line_secrets', tables.inventory_line_secrets.splice(secret, 1)[0]!, null, linedAs(tag, as));
      log('inventory_lines', structuredClone(line), null, linedAs(tag, as));
    },
    madeBefore: (table, tag) => requestTargets(table, tag),
    allOrNothing,
  });
  // A service that a player asks for (#2680): src/testing/fakeDb/townServiceAsks.ts.
  const serviceAsks: ReturnType<typeof townServiceAsks<Tag>> = townServiceAsks<Tag>(tables, {
    me,
    isGm: isGmOf,
    isMember: isMemberOf,
    whereOf: inTowns.whereOf,
    namesTo: inTowns.namesTo,
    keyNow: inTowns.keyNow,
    standsAt: leftItems.standsAt,
    groupOf: groupNumberOf,
    shops,
    inns,
    whole: (entry) => wholeEntry(entry),
    servicesFor: (campaign, who, entry_key) => services.rpcs.town_services_for_players!({ campaign, who, entry_key }, null as Tag).data as { name: string; rows: Row[] } | null,
    servicesAt: services.rowsAt,
    leaveFor: leftItems.leaveFor,
    landBought: buying.landBought,
    untagged: (tag, command) => {
      const action = coinAction(tag, command);
      return 'refusal' in action ? action.refusal : null;
    },
    write: (table, row, patch, tag, as) => {
      const was = patch ? structuredClone(row) : null;
      if (patch) Object.assign(row, patch, { version: Number(row.version ?? 1) + 1 });
      else tables[table].push(row);
      log(table, was, structuredClone(row), linedAs(tag, as));
    },
    madeBefore: (table, tag) => requestTargets(table, tag),
    allOrNothing,
  });
  const groupRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    choose_party_group: (args, tag) => {
      withGroupRows();
      const who = tables.actors.find((a) => a.id === args.actor);
      if (!who || !['pc', 'hireling'].includes(String(who.kind ?? 'pc')) || (who.approval ?? 'approved') !== 'approved') return refused("You don't have permission to do that.");
      if (!(isGmOf(who.campaign_id) || (who.owner_user_id === me() && isMemberOf(who.campaign_id)))) return refused("You don't have permission to do that.");
      const found = tables.party_group_members.find((m) => m.actor_id === who.id)!;
      if (repeated(tag, found.id)) return copy(found);
      const from = Number(found.group_number);
      let target = args.to_group === null || args.to_group === undefined ? null : Number(args.to_group);
      if (target === null) {
        const alone = !activeIn(who.campaign_id).some((a) => a.id !== who.id && groupNumberOf(a.id) === from);
        if (alone && from !== 1) return plain("They're in a group of their own already.");
        const empty = tables.party_groups
          .filter((g) => g.campaign_id === who.campaign_id && Number(g.number) > 1 && !tables.party_group_members.some((m) => m.campaign_id === g.campaign_id && m.group_number === g.number))
          .map((g) => Number(g.number))
          .sort((a, b) => a - b)[0];
        if (empty !== undefined) target = empty;
        else {
          target = Math.max(...tables.party_groups.filter((g) => g.campaign_id === who.campaign_id).map((g) => Number(g.number))) + 1;
          tables.party_groups.push({ id: `group-${String(who.campaign_id)}-${target}`, campaign_id: who.campaign_id, number: target });
        }
      } else if (!tables.party_groups.some((g) => g.campaign_id === who.campaign_id && g.number === target)) return plain("That group isn't there any more.");
      if (target === from) return copy(found);
      if (onlyWatches(who.campaign_id)) return refused("You don't have permission to do that.");
      changeRow('party_group_members', found, { group_number: target }, tag);
      if (who.kind === 'pc' && who.owner_user_id) {
        for (const m of tables.party_group_members) {
          const h = tables.actors.find((a) => a.id === m.actor_id);
          if (h && h.kind === 'hireling' && h.owner_user_id === who.owner_user_id && m.group_number === from) changeRow('party_group_members', m, { group_number: target }, tag);
        }
      }
      tidyGroups(who.campaign_id, tag);
      return copy(found);
    },
    join_party_groups: (args, tag) => {
      withGroupRows();
      if (!isMemberOf(args.campaign)) return refused("You don't have permission to do that.");
      const from = Number(args.from_group);
      const into = Number(args.into_group);
      if (from === into) return plain('Which groups join up?');
      const found = tables.party_groups.find((g) => g.campaign_id === args.campaign && g.number === into);
      if (!found || !tables.party_groups.some((g) => g.campaign_id === args.campaign && g.number === from)) return plain("That group isn't there any more.");
      if (onlyWatches(args.campaign)) return refused("You don't have permission to do that.");
      for (const m of tables.party_group_members) if (m.campaign_id === args.campaign && m.group_number === from) changeRow('party_group_members', m, { group_number: into }, tag);
      tidyGroups(args.campaign, tag);
      return copy(found);
    },
    // Where now? (M5 step 11): the group goes to the place of that name (blank: unnamed), hidden until shown.
    set_group_place: ({ campaign, group_no, place_name }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('group_places', tag);
      if (made) return copy(tables.group_places.find((g) => g.id === made.target_id));
      const expedition = tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
      if (!expedition) return plain('No expedition is under way.');
      const name = typeof place_name === 'string' ? place_name.trim() : '';
      return copy(putGroupAt(campaign, expedition.id, Number(group_no), name ? namePlace(campaign, name, tag).id : null, tag));
    },
    // Where now? by place id (M8b slice 0): the place meant, even when another shares its name.
    set_group_place_at: ({ campaign, group_no, place }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('group_places', tag);
      if (made) return copy(tables.group_places.find((g) => g.id === made.target_id));
      const expedition = tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
      if (!expedition) return plain('Start an expedition first.');
      const found = placeInCampaign(campaign, place);
      if (!found) return plain("That place isn't in this campaign.");
      return copy(putGroupAt(campaign, expedition.id, Number(group_no), found.id, tag));
    },
    // A place from a pack's location (M8b slice 0), like …_m8b_0_places_from_packs.sql: the campaign's place for
    // that link, made with its notes and its unshown pieces if there isn't one; the one made before otherwise.
    make_place_from_pack: ({ campaign, pack, entry_id, details, notes, pieces }, tag) => {
      const made = madeBy('places', tag);
      if (made) return copy(tables.places.find((p) => p.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return plain("That place isn't in an attached pack.");
      // Read through a rename (…_supplement_315c_renamed_places.sql): the entry by its id or the id that replaced it; the
      // campaign's place made from its id or any id it had before, its own first.
      const entry = fakeLocationNow(pack, entry_id);
      if (!entry) return plain("That place isn't in an attached pack.");
      const live = tables.places.filter((p) => p.campaign_id === campaign && p.pack_id === pack && !p.undone);
      const existing = live.find((p) => p.pack_entry_id === entry.pack_entry_id) ?? live.find((p) => fakeLocationNow(pack, p.pack_entry_id) === entry);
      if (existing) return copy(existing);
      const facts = (details ?? {}) as Row;
      const given = (notes ?? {}) as Row;
      const parts = Array.isArray(pieces) ? (pieces as Row[]) : [];
      if (parts.length > 200) return plain('A place has at most 200 pieces.');
      for (const h of ['traps', 'puzzles', 'encounters', 'treasure', 'doors']) if (String(given[h] ?? '').length > 4000) return plain('A note is at most 4000 characters.');
      for (const pc of parts) {
        if (!['description', 'exit', 'person', 'clue', 'treasure', 'hazard', 'other'].includes(String(pc.kind))) return plain('Pick what kind of piece it is.');
        if (!String(pc.body ?? '').trim()) return plain('Write what players will see.');
        if (String(pc.body).trim().length > 4000) return plain('A piece is at most 4000 characters.');
        if ([pc.gm_value, pc.gm_trigger, pc.gm_stat_line].some((v) => String(v ?? '').length > 1000)) return plain("A piece's GM note is at most 1000 characters.");
      }
      const nothing = (v: unknown) => (typeof v === 'string' && v ? v : null);
      // The stored type is read from the entry (its GM-only part over it), trimmed, by its pack's format version, never
      // the `pack_type` the app sends (E-D9; …_place_words_357_stored_types.sql).
      const whole: Row = { ...((entry.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === entry.id)?.data ?? {}) as Row) };
      const entryType = placeTypeOf(typeof whole.type === 'string' ? whole.type.trim() : null, Number(tables.packs.find((k) => k.id === pack)?.format_version ?? 1));
      const place: Row = {
        ...packlessPlace, id: newId('place'), campaign_id: campaign, name: entry.name, description: '', version: 1, undone: false, created_by: me(),
        pack_id: pack, pack_entry_id: entry.pack_entry_id, pack_type: entryType || null, pack_parent_id: nothing(facts.pack_parent_id), pack_key: nothing(facts.pack_key),
        players_name: String(facts.players_name ?? '').trim(), terrain_id: nothing(facts.terrain_id), region_id: nothing(facts.region_id),
        settlement: facts.settlement && typeof facts.settlement === 'object' ? facts.settlement : null,
        created_at: new Date().toISOString(), updated_at: new Date(Date.now() + nextId).toISOString(),
      };
      tables.places.push(place);
      log('places', null, structuredClone(place), tag);
      const noteRow: Row = { id: place.id, campaign_id: campaign, traps: String(given.traps ?? ''), puzzles: String(given.puzzles ?? ''), encounters: String(given.encounters ?? ''), treasure: String(given.treasure ?? ''), doors: String(given.doors ?? ''), version: 1, undone: false, updated_at: new Date().toISOString() };
      tables.place_notes.push(noteRow);
      log('place_notes', null, structuredClone(noteRow), tag);
      parts.forEach((pc, position) => {
        const piece: Row = { id: newId('piece'), campaign_id: campaign, place_id: place.id, kind: pc.kind, body: String(pc.body).trim(), position, gm_value: String(pc.gm_value ?? ''), gm_trigger: String(pc.gm_trigger ?? ''), gm_stat_line: String(pc.gm_stat_line ?? ''), lead: typeof pc.lead === 'string' && pc.lead.trim() ? pc.lead.trim() : null, undone: false, version: 1, created_at: new Date(Date.now() + nextId).toISOString() };
        tables.place_pieces.push(piece);
        log('place_pieces', null, structuredClone(piece), tag);
      });
      return copy(place);
    },
    ...travelRpcs,
    // Pieces (M5b g2), like supabase/migrations/…_m5b_g2_place_pieces.sql: + Piece, Show / Hide one, Hide all (the
    // GM's), and a player's shown pieces of their groups' current places, in the order shown.
    add_place_piece: ({ place, kind, body }, tag) => {
      const made = madeBy('place_pieces', tag);
      if (made) return copy(tables.place_pieces.find((pc) => pc.id === made.target_id));
      const found = tables.places.find((p) => p.id === place && !p.undone);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      const text = typeof body === 'string' ? body.trim() : '';
      if (!text) return plain('Write what players will see.');
      const position = Math.max(-1, ...tables.place_pieces.filter((pc) => pc.place_id === place).map((pc) => Number(pc.position))) + 1;
      const piece: Row = { id: newId('piece'), campaign_id: found.campaign_id, place_id: place, kind, body: text, position, gm_value: '', gm_trigger: '', gm_stat_line: '', lead: null, undone: false, created_at: new Date(Date.now() + nextId).toISOString() };
      tables.place_pieces.push(piece);
      log('place_pieces', null, structuredClone(piece), tag);
      return copy(piece);
    },
    show_place_piece: ({ visit, piece, show_it }, tag) => {
      const made = madeBy('piece_shows', tag);
      if (made) return copy(tables.piece_shows.find((s) => s.id === made.target_id));
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      if (here.undone || here.moved_on) return plain('That group has moved on from there.');
      const thisPiece = tables.place_pieces.find((pc) => pc.id === piece && !pc.undone);
      if (!thisPiece || thisPiece.place_id !== here.place_id) return plain("That piece isn't in this place any more.");
      const row = tables.piece_shows.find((s) => s.group_place_id === visit && s.piece_id === piece && !s.undone);
      if (!row) {
        if (show_it !== true) return { data: null, error: null };
        const shown: Row = { id: newId('piece-show'), campaign_id: here.campaign_id, group_place_id: visit, piece_id: piece, group_number: here.group_number, shown: true, shown_at: new Date(Date.now() + nextId).toISOString(), undone: false };
        tables.piece_shows.push(shown);
        log('piece_shows', null, structuredClone(shown), tag);
        return copy(shown);
      }
      if (row.shown !== (show_it === true)) changeRow('piece_shows', row, show_it === true ? { shown: true, shown_at: new Date(Date.now() + nextId++).toISOString() } : { shown: false }, tag);
      return copy(row);
    },
    // A place in town shown at the group's visit (#2098): the town's list, and the town opened with it, both or neither.
    // mirrors: public.show_town_place from 20261226021641_scene_2098_town_opens.sql
    show_town_place: ({ visit, list, seen_version }, tag) => {
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      const town = tables.places.find((p) => p.id === here.place_id && !p.undone);
      if (town && repeated(tag, town.id)) return { data: { town: { ...town }, opened: repeated(tag, here.id) }, error: null };
      if (town && isStale(town, seen_version)) return staleResult;
      if (!town || !isTown(town.id)) return plain("That place isn't a town.");
      const opens = !townOpen(here);
      if (opens && (here.undone || here.moved_on || currentVisit(here.campaign_id, Number(here.group_number))?.id !== here.id)) return plain('That group has moved on from there.');
      changeRow('places', town, { town: list }, tag);
      // A step later than the row made last: a group that came before the tap must not read as one that came after it.
      if (opens) changeRow('group_places', here, { town_shown_at: new Date(Date.now() + ++nextId).toISOString() }, tag);
      return { data: { town: { ...town }, opened: opens }, error: null };
    },
    // A place in town's pieces (W4b, W4c), like …_dec_3_w4b_w4c_place_in_town.sql: Show / Hide one (the GM's), on the
    // group's visit to the TOWN, for a live piece of a place one level under it that the town's list holds
    // (private.town_part_of, the town by any id it had: #1138); and the GM's eyes (town_parts_shown). No reset markers: a group never empties here.
    show_town_place_piece: ({ visit, piece, show_it }, tag) => {
      const made = madeBy('town_piece_shows', tag);
      if (made) return copy(tables.town_piece_shows.find((s) => s.id === made.target_id));
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      if (here.undone || here.moved_on) return plain('That group has moved on from there.');
      const thisPiece = tables.place_pieces.find((pc) => pc.id === piece && !pc.undone && pc.campaign_id === here.campaign_id);
      const town = tables.places.find((t) => t.id === here.place_id && !t.undone && (t.safety != null || t.settlement != null));
      const part = thisPiece && tables.places.find((p) => p.id === thisPiece.place_id && !p.undone);
      const listed = (list: unknown, key: string) => !!list && typeof list === 'object' && key in (list as Row);
      if (!thisPiece || !town || !part || !oneLevelUnder(tables, part, town) || !listed(town.town, `place:${String(part.pack_entry_id)}`)) {
        return plain("That piece isn't in a place in this town any more.");
      }
      const row = tables.town_piece_shows.find((s) => s.group_place_id === visit && s.piece_id === piece && !s.undone);
      if (!row) {
        if (show_it !== true) return { data: null, error: null };
        const shown: Row = { id: newId('town-piece-show'), campaign_id: here.campaign_id, group_place_id: visit, piece_id: piece, group_number: here.group_number, shown: true, shown_at: new Date(Date.now() + nextId).toISOString(), undone: false };
        tables.town_piece_shows.push(shown);
        log('town_piece_shows', null, structuredClone(shown), tag);
        return copy(shown);
      }
      if (row.shown !== (show_it === true)) changeRow('town_piece_shows', row, show_it === true ? { shown: true, shown_at: new Date(Date.now() + nextId++).toISOString() } : { shown: false }, tag);
      return copy(row);
    },
    // Like public.show_place_row and public.scene_place_rows (M1 of the Scene build, …_m1_1657_place_rows_shown.sql):
    // one row of a place's book text shown to a group or hidden, its words copied from the pack here; and the players' read.
    show_place_row: ({ the_place, party_group, book_row, show_it, tapped_row }, tag) => {
      const place = tables.places.find((p) => p.id === the_place);
      if (!place || !isGmOf(place.campaign_id)) return refused("You don't have permission to do that.");
      const made = madeBy('place_row_shows', tag);
      if (made) return copy(tables.place_row_shows.find((s) => s.id === made.target_id));
      // In a town the tap is for everyone, under the number 0, and asks for no visit (#2244).
      const inTown = placeInTown(tables, place);
      const group = inTown ? 0 : Number(party_group);
      const tapped = typeof tapped_row === 'number' ? tapped_row : null;
      if (show_it !== true) {
        // In a town an eye opened from the road waits no more, for whichever group (#2388).
        for (const a of inTown ? waitingAhead(tables, place, String(book_row), tapped) : []) changeRow('place_rows_ahead', a, { waiting: false }, tag);
        const rows = liveShows(tables, place, inTown ? null : [0, group], String(book_row), tapped);
        const shut = rows[0];
        for (const one of rows) if (one.shown === true) changeRow('place_row_shows', one, { shown: false }, tag);
        return copy(shut);
      }
      if (inTown ? place.undone : !beenThere(tables, place, group)) return raised("That group hasn't been there.");
      const rows = liveShows(tables, place, [0, group], String(book_row), tapped);
      if (rows[0]?.shown === true) return copy(rows[0]);
      const row = rows.find((s) => Number(s.group_number) === group);
      const line = String(book_row).startsWith('service:');
      const special = line && inTown && tapped === null ? specialLine(tables, place, String(book_row), plainText) : null;
      const said = special ? { words: special, at: 0 } : rowWords(tables, place, String(book_row), tapped, plainText);
      if (typeof said === 'string') return raised(said);
      const at = new Date(Date.now() + nextId).toISOString();
      const kept = withMagicNames(tables, place, said.words, () => newId('magic-item'));
      if (row) {
        changeRow('place_row_shows', row, { shown: true, shown_at: at, words: kept, book_order: said.at }, tag);
        return copy(row);
      }
      const shown: Row = { id: newId('place-row-show'), campaign_id: place.campaign_id, place_id: place.id, group_number: group, row_id: book_row, table_row: tapped, words: kept, book_order: said.at, shown: true, shown_at: at, undone: false, replaced: false, replaced_at: null, carried: false, stands_on: [], stands_only: false, created_by: me(), created_at: rowMoment(seq) };
      tables.place_row_shows.push(shown);
      log('place_row_shows', null, structuredClone(shown), tag);
      return copy(shown);
    },
    scene_place_rows: ({ campaign, as_player }) => {
      const now = groupsRead(campaign, as_player);
      // One who stays reads what the group knew when it left (#2683).
      const groups = [...new Set([...activeIn(campaign).filter((a) => a.owner_user_id === readerAs(campaign, as_player)).map((a) => groupNumberOf(a.id)), ...now])]
        .sort((a, b) => a - b)
        .flatMap((group) => (now.includes(group) ? { group, until: Infinity } : ((until) => (until === null ? [] : { group, until }))(trailOf(campaign, group, as_player))));
      const known = groups.some((g) => g.until !== Infinity) ? inTowns.placesKnown(campaign, readerAs(campaign, as_player)) : [];
      const inTown = (group: number, place: Row) => known.some((k) => k.group === group && k.place === place);
      return { data: isMemberOf(campaign) ? shownBookRows(tables, campaign, groups, inTown, plainText).map((r) => ({ ...r, words: placeWordsRead(tables, r.words as Row) })) : [], error: null };
    },
    // Like public.show_magic_row, public.magic_item_rows and public.magic_rows_shown (M2 of the Scene build,
    // …_m2_1665_magic_rows_shown.sql): one row of a magic item shown to everyone or hidden; the GM's eyes; the players' read.
    show_magic_row: ({ campaign, magic_row, show_it, the_place, item_key, the_line }, tag) => {
      const elsewhere = (table: 'places' | 'inventory_lines', id: unknown) => id != null && !tables[table].some((r) => r.id === id && r.campaign_id === campaign);
      if (!isGmOf(campaign) || elsewhere('places', the_place) || elsewhere('inventory_lines', the_line)) return refused("You don't have permission to do that.");
      const made = madeBy('magic_row_shows', tag);
      if (made) return copy(tables.magic_row_shows.find((s) => s.id === made.target_id));
      const asked = magicRowAsked(tables, { campaign, the_place, item_key, the_line }, String(magic_row), show_it === true, () => newId('magic-item'));
      if (typeof asked === 'string') return raised(asked);
      if (!asked?.now && !asked?.copied) return { data: null, error: null };
      const { item, now, copied } = asked;
      if (now) {
        if (show_it !== true && now.shown === true) changeRow('magic_row_shows', now, { shown: false }, tag);
        else if (copied) changeRow('magic_row_shows', now, { ...copied, shown: true, shown_at: rowMoment(seq) }, tag);
        return copy(now);
      }
      const shown: Row = { id: newId('magic-row-show'), campaign_id: campaign, magic_item_id: item.id, row_id: magic_row, ...copied, shown: true, shown_at: rowMoment(seq), undone: false };
      tables.magic_row_shows.push(shown);
      log('magic_row_shows', null, structuredClone(shown), tag);
      return copy(shown);
    },
    // Like public.item_table (#1871, …_pt_1871_who_reads_coin.sql): a thing's own table, for its holder and the GM.
    item_table: ({ the_line, row_at }) => {
      const line = tables.inventory_lines.find((l) => l.id === the_line);
      if (!line) return { data: null, error: null };
      const asGm = isGmOf(line.campaign_id) && !(line.actor_id && othersDraft(line));
      return { data: itemTable(tables, { me: me(), asGm, isMember: isMemberOf(line.campaign_id) }, line, (row_at as number | null | undefined) ?? null), error: null };
    },
    magic_item_rows: ({ campaign, the_place, item_key, the_line }) => ({ data: isGmOf(campaign) ? magicItemRows(tables, { campaign, the_place, item_key, the_line }) : null, error: null }),
    magic_rows_shown: ({ campaign }) => ({ data: isMemberOf(campaign) ? magicRowsShown(tables, campaign, readsLine) : [], error: null }),
    // Like public.show_picture, public.hide_picture, public.picture_eye, public.shown_pictures and public.put_picture_away
    // (M3 of the Scene build, …_m3_1664_shown_picture.sql).
    show_picture: ({ players_copy, ...rest }, tag) => {
      const asked = rest as unknown as PictureAsked;
      const { campaign, party_group } = asked;
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('picture_shows', tag);
      if (made) return copy(tables.picture_shows.find((s) => s.id === made.target_id));
      const group = Number(party_group);
      if (!activeIn(campaign).some((a) => groupNumberOf(a.id) === group)) return raised("There's nobody in that group.");
      const row = livePicture(tables, asked);
      if (row?.shown === true) return copy(row);
      const picture = entryPicture(tables, asked, pictureIn, plainText);
      if (!picture) return raised("There's no picture of that to show.");
      if (!copyReady(tables, campaign, players_copy, (path) => files.has(path))) return raised("The picture didn't arrive. Try again.");
      const now = { entry_name: picture.name, asset_id: players_copy, alt: picture.alt, shown: true, shown_at: rowMoment(seq) };
      if (row) {
        changeRow('picture_shows', row, now, tag);
        return copy(row);
      }
      const shown: Row = { id: newId('picture-show'), campaign_id: campaign, group_number: group, pack_id: asked.pack, entry_kind: asked.the_kind, entry_id: asked.the_entry, ...now, undone: false, replaced: false, replaced_at: null, carried: false, created_by: me(), created_at: rowMoment(seq) };
      tables.picture_shows.push(shown);
      log('picture_shows', null, structuredClone(shown), tag);
      return copy(shown);
    },
    hide_picture: (args, tag) => {
      const asked = args as unknown as PictureAsked;
      if (!isGmOf(asked.campaign)) return refused("You don't have permission to do that.");
      const row = livePicture(tables, asked);
      if (row?.shown === true) changeRow('picture_shows', row, { shown: false }, tag);
      return copy(row);
    },
    picture_eye: (args) => {
      const asked = args as unknown as PictureAsked;
      if (!isGmOf(asked.campaign)) return { data: [], error: null };
      const picture = entryPicture(tables, asked, pictureIn, plainText);
      return { data: [{ picture_path: picture?.path ?? null, alt: picture?.alt ?? null, shown: livePicture(tables, asked)?.shown === true }], error: null };
    },
    shown_pictures: ({ campaign, as_player }) => {
      const player = readerAs(campaign, as_player);
      const groups = [...new Set([...activeIn(campaign).filter((a) => a.owner_user_id === player).map((a) => groupNumberOf(a.id)), ...[watchOf(tables, campaign, player)?.group ?? []].flat()])];
      return { data: isMemberOf(campaign) ? shownPictures(tables, campaign, groups, player) : [], error: null };
    },
    put_picture_away: ({ campaign, players_copy }, tag) => {
      if (!isMemberOf(campaign) || isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('picture_put_aways', tag);
      if (made) return givenAgain(tables.picture_put_aways.find((p) => p.id === made.target_id), (p) => p.campaign_id === campaign);
      if (!pictureShownIn(tables, players_copy, (at, group) => at === campaign && inMyGroup(at, group))) return raised("That picture isn't shown to you now.");
      const kept = livePutAway(tables, players_copy, me());
      if (kept) return copy(kept);
      const row: Row = { id: newId('picture-put-away'), campaign_id: campaign, player_user_id: me(), asset_id: players_copy, undone: false, created_at: rowMoment(seq) };
      tables.picture_put_aways.push(row);
      log('picture_put_aways', null, structuredClone(row), tag);
      return copy(row);
    },
    town_parts_shown: ({ visit }) => {
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return { data: [], error: null };
      return {
        data: tables.town_piece_shows
          .filter((s) => s.group_place_id === visit && s.shown === true && !s.undone)
          .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)))
          .map((s) => ({ piece_id: s.piece_id })),
        error: null,
      };
    },
    // B15 (…_p2p_b15_item_truth.sql), a stand-in for the layout pictures only: the GM's eye on a magic item's piece
    // shows it and writes a pointer to it (`item_data.truthPiece`) on the given lines; item_truths gives a reader the
    // real name and words of a line they read whose pointer names a piece shown to any group and not undone. It skips
    // the check that a GM wrote the pointer: the real database's, tested in supabase/tests/p2p-b15-item-truth.test.ts.
    show_item_truth: ({ visit, piece, lines }, tag) => {
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      const truth = tables.place_pieces.find((pc) => pc.id === piece && !pc.undone);
      if (!truth || truth.kind !== 'other' || !String(truth.lead ?? '').trim()) return plain("That piece isn't a magic item's truth.");
      const shown = groupRpcs.show_place_piece!({ visit, piece, show_it: true }, tag);
      if (shown.error) return shown;
      let named = 0;
      for (const id of Array.isArray(lines) ? (lines as unknown[]) : []) {
        const line = tables.inventory_lines.find((l) => l.id === id && l.campaign_id === here.campaign_id);
        const data = (line?.item_data ?? {}) as Row;
        if (!line || data.truthPiece === piece) continue;
        changeRow('inventory_lines', line, { item_data: { ...data, truthPiece: piece } }, tag);
        named += 1;
      }
      return { data: named, error: null };
    },
    // A thing sent after the reveal (the local review of #10): the pointer on the given lines, nothing shown; refused for
    // a piece not shown to some group (a show not undone).
    name_item_truth: ({ piece, lines }, tag) => {
      const truth = tables.place_pieces.find((pc) => pc.id === piece && !pc.undone);
      if (!truth || !isGmOf(truth.campaign_id)) return refused("You don't have permission to do that.");
      if (truth.kind !== 'other' || !String(truth.lead ?? '').trim()) return plain("Only a magic item's piece can name an item.");
      if (!tables.piece_shows.some((s) => s.piece_id === piece && !s.undone)) return plain("That magic item hasn't been shown yet.");
      let named = 0;
      for (const id of Array.isArray(lines) ? (lines as unknown[]) : []) {
        const line = tables.inventory_lines.find((l) => l.id === id && l.campaign_id === truth.campaign_id);
        const data = (line?.item_data ?? {}) as Row;
        if (!line || data.truthPiece === piece) continue;
        changeRow('inventory_lines', line, { item_data: { ...data, truthPiece: piece } }, tag);
        named += 1;
      }
      return { data: named, error: null };
    },
    item_truths: ({ campaign }) => {
      if (!isMemberOf(campaign)) return { data: [], error: null };
      const out = tables.inventory_lines.flatMap((l) => {
        const pointer = ((l.item_data ?? {}) as Row).truthPiece;
        if (l.campaign_id !== campaign || typeof pointer !== 'string' || !readsLine(l)) return [];
        const truth = tables.place_pieces.find((pc) => pc.id === pointer && !pc.undone && pc.kind === 'other' && String(pc.lead ?? '').trim());
        if (!truth || !tables.piece_shows.some((s) => s.piece_id === pointer && !s.undone)) return [];
        return [{ line_id: l.id, name: String(truth.lead), body: String(truth.body) }];
      });
      return { data: out, error: null };
    },
    hide_all_pieces: ({ visit }, tag) => {
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      const shown = tables.piece_shows.filter((s) => s.group_place_id === visit && s.shown === true && !s.undone);
      for (const s of shown) changeRow('piece_shows', s, { shown: false }, tag);
      return { data: shown.length, error: null };
    },
    // After they're added (M5b g2b), like supabase/migrations/20261102320000_m5b_g2b_pieces_follow_up.sql: Edit piece
    // (kind and text, the version moving on; a save from an old copy refused), Remove this piece (the undone flag),
    // and Back at (the new visit starts with what the place's last visit showed, in its order).
    edit_place_piece: ({ piece, kind, body, seen }, tag) => {
      const found = tables.place_pieces.find((pc) => pc.id === piece);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      if (found.undone) return plain('That piece was removed.');
      const text = typeof body === 'string' ? body.trim() : '';
      if (!text) return plain('Write what players will see.');
      if (isStale({ ...found, version: Number(found.version ?? 1) }, seen)) return staleResult;
      if (found.kind !== kind || found.body !== text) {
        if (!('version' in found)) found.version = 1;
        changeRow('place_pieces', found, { kind, body: text }, tag);
      }
      return copy(found);
    },
    // place.setPicture (M5b step 1 follow-up, ruled B), like …_m5b_1b_picture_shown_on_its_own.sql: the old picture
    // piece is retired; with an asset, a new picture piece, hidden.
    set_place_picture: ({ place, asset }, tag) => {
      const made = madeBy('place_pieces', tag);
      if (made) return copy(tables.place_pieces.find((pc) => pc.id === made.target_id));
      const found = tables.places.find((p) => p.id === place && !p.undone);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      if (asset !== null && !tables.assets.some((a) => a.id === asset && a.kind === 'place' && a.campaign_id === found.campaign_id)) return refused("That picture can't be this place's picture.");
      for (const old of tables.place_pieces.filter((pc) => pc.place_id === place && pc.kind === 'picture' && !pc.undone && pc.asset_id !== asset)) changeRow('place_pieces', old, { undone: true }, tag);
      if (asset === null) return { data: null, error: null };
      const there = tables.place_pieces.find((pc) => pc.place_id === place && pc.kind === 'picture' && !pc.undone && pc.asset_id === asset);
      if (there) return copy(there);
      const position = Math.min(1, ...tables.place_pieces.filter((pc) => pc.place_id === place).map((pc) => Number(pc.position))) - 1;
      const piece: Row = { id: newId('piece'), campaign_id: found.campaign_id, place_id: place, kind: 'picture', body: 'A picture', position, asset_id: asset, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false, version: 1, created_at: new Date(Date.now() + nextId).toISOString() };
      tables.place_pieces.push(piece);
      log('place_pieces', null, structuredClone(piece), tag);
      return copy(piece);
    },
    remove_place_piece: ({ piece }, tag) => {
      const found = tables.place_pieces.find((pc) => pc.id === piece);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      if (!found.undone) changeRow('place_pieces', found, { undone: true }, tag);
      return copy(found);
    },
    // mirrors: public.back_at_place from 20261226021639_scene_2019_return_visits.sql
    back_at_place: ({ visit }, tag) => {
      const here = tables.group_places.find((g) => g.id === visit);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      if (!here.place_id) return { data: 0, error: null };
      if (here.undone || here.moved_on) return plain('That group has moved on from there.');
      if (tables.piece_shows.some((s) => s.group_place_id === visit && !s.undone)) {
        return { data: tables.piece_shows.filter((s) => s.group_place_id === visit && s.shown === true && !s.undone).length, error: null };
      }
      const last = tables.group_places
        .filter((g) => g.campaign_id === here.campaign_id && g.place_id === here.place_id && g.id !== here.id && !g.undone && String(g.created_at) < String(here.created_at))
        // A group still there first (what the room shows now), then the visit left last.
        .sort((a, b) => Number(a.moved_on === true) - Number(b.moved_on === true) || String(b.updated_at ?? b.created_at).localeCompare(String(a.updated_at ?? a.created_at)))[0];
      if (!last) return { data: 0, error: null };
      const shows = tables.piece_shows
        .filter((s) => s.group_place_id === last.id && s.shown === true && !s.undone && tables.place_pieces.some((pc) => pc.id === s.piece_id && !pc.undone && pieceHasEye(pc)))
        .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)));
      for (const s of shows) {
        const made: Row = { id: newId('piece-show'), campaign_id: here.campaign_id, group_place_id: visit, piece_id: s.piece_id, group_number: here.group_number, shown: true, shown_at: s.shown_at, undone: false };
        tables.piece_shows.push(made);
        log('piece_shows', null, structuredClone(made), tag);
      }
      return { data: shows.length, error: null };
    },
    // mirrors: public.scene_pieces from 20261226021639_scene_2019_return_visits.sql
    scene_pieces: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      const rows = groups.flatMap((group) => {
        const visit = tables.group_places
          .filter((g) => g.campaign_id === campaign && Number(g.group_number) === group && !g.undone && !g.moved_on)
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
        if (!visit || !place) return [];
        return tables.piece_shows
          .filter((s) => s.group_place_id === visit.id && s.shown === true && !s.undone)
          .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)))
          .flatMap((s) => {
            const pc = tables.place_pieces.find((x) => x.id === s.piece_id && !x.undone);
            return pc && pieceHasEye(pc) ? [{ group_number: group, place_name: plainText(String(place.players_name || place.name)), piece_id: pc.id, kind: toldPieceKind(pc.kind), body: plainText(String(pc.body)), lead: pc.lead == null ? null : plainText(String(pc.lead)) }] : [];
          });
      });
      return { data: rows, error: null };
    },
    // A place's rules and its check (December dec-7 piece 3), like …_dec_7_3_place_check_and_rules.sql: the GM's
    // switches; the rules of the place a group is shown and the places it sits in, less those not open; the last
    // shown place's check when it stands in for the setting's.
    set_place_rule_switch: ({ campaign, pack, entry_id, rule_id, which, value }, tag) => {
      // Matched and kept without the blanks around it (#2053), as the GM's device sends it.
      const ruleId = trimId(rule_id);
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!ruleId) return plain("That isn't a switch on a rule.");
      const entry = tables.library_entries.find((e) => e.pack_id === pack && e.kind === 'location' && e.pack_entry_id === entry_id);
      if (!entry || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return plain("That place isn't in an attached pack.");
      const data = (entry.data ?? {}) as Row;
      const rules = Array.isArray(data.rules) ? (data.rules as Row[]) : [];
      const check = data.encounterCheck && typeof data.encounterCheck === 'object' ? (data.encounterCheck as Row) : null;
      const theRule = rules.find((r) => r && typeof r === 'object' && trimId(r.id) === ruleId);
      // Like the database: a switch names a rule the place has, or a place with its own check; a rule the pack keeps
      // for the GM is never opened.
      // The Region's two switches (M4 of the Scene build): any place of the pack may have them; they name themselves.
      const region = which === 'encounters' || which === 'resting';
      if (region && ruleId !== which) return plain("That isn't a switch on a rule.");
      if (which === 'inForce' && !check) return plain('That place has no encounter check of its own.');
      if (which === 'eye' && !theRule) return plain("That rule isn't in that place.");
      if (which === 'eye' && value === true && theRule!.gmOnly === true) return plain('The book keeps this for the GM: players never see it.');
      const ruleName = region ? String(which) : which === 'inForce' ? String(check!.name ?? '').trim() || 'Encounter check' : String(theRule!.name ?? '');
      const row = tables.place_rule_switches.find((s) => s.campaign_id === campaign && s.pack_id === pack && s.entry_id === entry_id && s.rule_id === ruleId && s.which === which && !s.undone);
      if (!row) {
        const made: Row = { id: newId('rule-switch'), campaign_id: campaign, pack_id: pack, entry_id, rule_id: ruleId, which, value: value === true, rule_name: ruleName, place_name: String(entry.name ?? ''), undone: false, updated_at: new Date(Date.now() + nextId).toISOString() };
        tables.place_rule_switches.push(made);
        log('place_rule_switches', null, structuredClone(made), tag);
        return copy(made);
      }
      if (row.value !== (value === true)) changeRow('place_rule_switches', row, { value: value === true, updated_at: new Date(Date.now() + nextId).toISOString() }, tag);
      return copy(row);
    },
    place_rules_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      const rows = groups.flatMap((group) => {
        const visit = currentVisit(campaign, group);
        const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
        return visit && place && placeShown(campaign, group, place.id) ? rulesOfPlace(campaign, group, place, true).map((r) => ({ group_number: group, ...r })) : [];
      });
      return { data: rows, error: null };
    },
    encounter_check_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      const rows = groups.flatMap((group) => {
        const visit = lastShownVisit(campaign, group);
        const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
        if (!visit || !place || !place.pack_id) return [];
        const chain = fakeChain(place.pack_id, place.pack_entry_id);
        // A town keeps its checks for the GM (#2277).
        if (place.settlement || place.safety || chain.some((e) => isPlainObject(wholeEntry(e).settlement))) return [];
        // The whole entry decides whose check is in force; one the pack keeps for the GM is sent as none at all
        // (…_reads_1970_players_check.sql).
        const owner = chain.find((e) => isPlainObject(wholeEntry(e).encounterCheck));
        if (!owner || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place.pack_id)) return [];
        const check = (owner.data as Row).encounterCheck as Row | undefined;
        if (!check) return [];
        // G-27 piece B (dg-3; mirrors 20261128141000_dec5_b_none_for_players.sql): a "none" that is `true` stands in,
        // marked `none`; a `none` that isn't is no check at all.
        const none = check.none === true;
        if ('none' in check && !none) return [];
        if (!none && check.replacesScheduled !== true) return [];
        const off = switchOf(campaign, place.pack_id, owner, 'encounterCheck', 'inForce')?.value === false;
        if (off) return [];
        const checked = none ? { none: true } : Object.fromEntries(['when', 'every', 'chance'].filter((k) => check[k] !== undefined && check[k] !== null).map((k) => [k, check[k]]));
        const own = plainText(String(place.players_name || place.name));
        return [{ group_number: group, place_name: chain[0] === owner ? own : fakeShownPlaceName(campaign, group, place.pack_id, owner, own), checked }];
      });
      return { data: rows, error: null };
    },
    // The players' place card (P4), like …_p4_players_place_card.sql: the GM's eye on a section of Knowledge (its words
    // copied from the pack), a player's card of the place their group is shown, and the sections shared with them.
    set_knowledge_share: ({ campaign, group_no, pack, entry_id, section_at, share }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const entry = fakeLocationNow(pack, entry_id);
      if (!entry || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return plain("That place isn't in an attached pack.");
      const gm = ((entry.data ?? {}) as Row).gm as Row | undefined;
      const sections = gm && Array.isArray(gm.sections) ? (gm.sections as Row[]) : [];
      const section = sections[Number(section_at)];
      if (!section || typeof section !== 'object') return plain("That section isn't in that place's knowledge.");
      const clock = Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
      // The section's rows, of any group and by any id the place had, the newest first; and the open one, if any: one eye
      // for the campaign (…_reads_1924_new_eyes.sql).
      const newestFirst = (a: Row, b: Row) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''));
      const mine = tables.knowledge_shares.filter((k) => k.campaign_id === campaign && !k.undone && k.pack_id === pack && entryNow(pack, k.entry_id) === entry.pack_entry_id && Number(k.section_at) === Number(section_at)).sort(newestFirst);
      const openNow = newestShares(campaign).filter((k) => mine.includes(k) && k.shared === true).sort(newestFirst)[0];
      const row = openNow ?? mine[0];
      if (!row) {
        if (share !== true) return { data: null, error: null };
        const made: Row = { id: newId('knowledge-share'), campaign_id: campaign, group_number: Number(group_no), pack_id: pack, entry_id: entry.pack_entry_id, section_at: Number(section_at), heading: String(section.heading ?? ''), body: section.text ?? null, shared: true, shared_clock: clock, place_name: String(entry.name ?? ''), undone: false, updated_at: new Date(Date.now() + nextId).toISOString() };
        tables.knowledge_shares.push(made);
        log('knowledge_shares', null, structuredClone(made), tag);
        return copy(made);
      }
      const updated_at = new Date(Date.now() + nextId).toISOString();
      if (share === true && !openNow) changeRow('knowledge_shares', row, { shared: true, shared_clock: clock, updated_at }, tag);
      if (share !== true) for (const open of mine.filter((k) => k.shared === true)) changeRow('knowledge_shares', open, { shared: false, updated_at }, tag);
      return copy(row);
    },
    place_card_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      const rows = groups.flatMap((group) => {
        const visit = currentVisit(campaign, group);
        const place = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
        // A detached pack's place sends nothing (local review of the P4 fixes, 1).
        if (!visit || !place || (place.pack_id && !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place.pack_id))) return [];
        const out: Row[] = [{ group_number: group, kind: 'here', at: 0, place_id: place.id, key: '', name: plainText(String(place.players_name || place.name)) }];
        // On arrival the name alone (pts-15; #2045); the rest once something of the place is shown.
        if (!place.pack_id || !placeShown(campaign, group, place.id)) return out;
        const above = fakeChain(place.pack_id, place.pack_entry_id).slice(1);
        const names = above.map((entry) => fakeKnownEntryName(campaign, group, place.pack_id, entry));
        const trail = names.filter((n): n is string => !!n).reverse();
        trail.forEach((name, i) => out.push({ group_number: group, kind: 'trail', at: i + 1, place_id: null, key: null, name }));
        if (names[0]) out.push({ group_number: group, kind: 'area', at: 0, place_id: null, key: null, name: names[0] });
        const parent = String(place.pack_parent_id ?? '');
        if (parent) {
          const known = tables.places.filter(
            (q) =>
              q.campaign_id === campaign && !q.undone && q.pack_id === place.pack_id && String(q.pack_parent_id ?? '') === parent && q.id !== place.id && q.pack_entry_id !== place.pack_entry_id &&
              placeShown(campaign, group, q.id),
          );
          const nameOf = (q: Row) => plainText(String(q.players_name || q.name));
          known.sort((a, b) => nameOf(a).toLowerCase().localeCompare(nameOf(b).toLowerCase()) || String(a.id).localeCompare(String(b.id)));
          // Each with the first piece the group was shown there (ppf-4), never a picture.
          const lineOf = (q: Row) => {
            const visits = new Set(visitsOf(campaign, group, q.id).map((g) => g.id));
            const first = tables.piece_shows
              .filter((sh) => visits.has(sh.group_place_id) && sh.shown === true && !sh.undone)
              .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)))
              .map((sh) => tables.place_pieces.find((pc) => pc.id === sh.piece_id && !pc.undone && pc.kind !== 'picture' && String(pc.body ?? '').trim()))
              .find(Boolean);
            return first ? plainText(String(first.body)) : '';
          };
          known.forEach((q, i) => out.push({ group_number: group, kind: 'known', at: i + 1, place_id: q.id, key: '', name: nameOf(q), line: lineOf(q) }));
        }
        // The place's own activities, then its Area's (#915, …_sl7_915_place_activities_for_players.sql): the nearest
        // Area above a place that is neither an Area nor a Region; each side only when it is a list with something in it.
        const version = Number(tables.packs.find((k) => k.id === place.pack_id)?.format_version ?? 1);
        const chain = fakeChain(place.pack_id, place.pack_entry_id).map((e) => (e.data ?? {}) as Row);
        const typeOf = (d: Row) => (typeof d.type === 'string' ? placeTypeOf(d.type.trim(), version) : null);
        // Each list as players may read it (…_sl7_915_place_activities_for_players.sql; review of PR 1056, finding 1;
        // hard rule 5): only the entries that are objects, each with only the fields the reader reads (one with none
        // of them is dropped), their link marks made plain (private.plain_link_marks); a list with nothing left is none.
        const listOf = (d: Row | undefined) => {
          const kept = (d && Array.isArray(d.playerActions) ? d.playerActions : []).flatMap((a: unknown) => {
            const entry = playersActionOf(a);
            return entry && Object.keys(entry).length > 0 ? [markedDeep(entry)] : [];
          });
          return kept.length > 0 ? kept : null;
        };
        const own = chain[0];
        const holder = !own || typeOf(own) === 'area' || typeOf(own) === 'region';
        const activities = { place: listOf(own), area: holder ? null : listOf(chain.slice(1).find((d) => typeOf(d) === 'area')) };
        if (activities.place || activities.area) out.push({ group_number: group, kind: 'activities', at: 0, place_id: place.id, key: null, name: null, line: JSON.stringify(activities) });
        // In the database's order: by kind, then by place in it.
        return out.sort((a, b) => String(a.kind).localeCompare(String(b.kind)) || Number(a.at) - Number(b.at));
      });
      return { data: rows, error: null };
    },
    knowledge_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      const placeOf = (group: number): Row | undefined => {
        const visit = currentVisit(campaign, group);
        return visit && tables.places.find((p) => p.id === visit.place_id && !p.undone);
      };
      // Whether a group's place holds a section: its own, one of a place it sits in, or of another place of its Area;
      // never from a pack no longer attached. By the ids the entries have now (…_renamed_place_reads_465.sql).
      const holds = (place: Row | undefined, k: Row): boolean => {
        if (!place?.pack_id || k.pack_id !== place.pack_id || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === place.pack_id)) return false;
        const entry = fakeLocationNow(k.pack_id, k.entry_id);
        if (!entry) return false;
        if (fakeChain(place.pack_id, place.pack_entry_id).some((e) => e.pack_entry_id === entry.pack_entry_id)) return true;
        const parent = String(place.pack_parent_id ?? '');
        const sitsIn = trimId(((entry.data ?? {}) as Row).parentId);
        return !!parent && (sitsIn === parent || sitsIn === entryNow(place.pack_id, parent));
      };
      // Each open section once, whichever group it was shared with, while a group in play is at a place that holds it
      // (Francis, 2026-12-23: a shared section is everyone's in the campaign).
      const inPlayAt = [...new Set(activeIn(campaign).map((a) => groupNumberOf(a.id)))].map(placeOf);
      const sections = new Map<string, Row>();
      for (const k of newestShares(campaign).filter((s) => s.shared === true)) {
        const key = [k.pack_id, entryNow(k.pack_id, k.entry_id), k.section_at].join('|');
        const other = sections.get(key);
        if (!other || String(k.updated_at ?? '') >= String(other.updated_at ?? '')) sections.set(key, k);
      }
      const open = [...sections.values()].filter((k) => inPlayAt.some((place) => holds(place, k))).sort((a, b) => Number(a.shared_clock) - Number(b.shared_clock));
      const rows = groups.flatMap((group) => {
        const place = placeOf(group);
        const own = place ? plainText(String(place.players_name || place.name)) : '';
        return open.map((k) => {
          const entry = fakeLocationNow(k.pack_id, k.entry_id)!;
          const itself = !!place && k.pack_id === place.pack_id && entry.pack_entry_id === entryNow(place.pack_id, place.pack_entry_id);
          // The place it belongs to, when the group may know its name; else the group's own place where that holds it.
          const placeName = itself ? own : (fakeKnownEntryName(campaign, group, k.pack_id, entry) ?? (holds(place, k) ? own : ''));
          return { group_number: group, share_id: k.id, place_name: placeName, heading: plainText(String(k.heading ?? '')), body: k.body === null || k.body === undefined ? null : markedDeep(k.body), shared_clock: Number(k.shared_clock) };
        });
      });
      return { data: rows, error: null };
    },
    // The players' map (P5), like …_p5_players_map.sql: for each of the reader's groups, the copy of the map of the last
    // place shown to it on the expedition under way (its own tie, else the copy another place holds for the same pack
    // map, up the place's trail), only while its eye is open. With no expedition under way, that of the place in a town
    // where the last one ended (#2248).
    // mirrors: public.map_for_players from 20270102002230_town_2751_stayers_map_and_eyes.sql
    map_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const packMap = (packId: unknown, entryId: unknown) => {
        if (!packId || !entryId) return null;
        const maps = tables.library_entries
          .filter((e) => e.pack_id === packId && e.kind === 'map' && Array.isArray((e.data as Row)?.locationIds))
          .sort((a, b) => String(a.pack_entry_id).localeCompare(String(b.pack_entry_id)));
        for (const entry of fakeChain(packId, entryId)) {
          const found = maps.find((m) => ((m.data as Row).locationIds as unknown[]).includes(entry.pack_entry_id));
          if (found) return String(found.pack_entry_id);
        }
        return null;
      };
      const groups = groupsRead(campaign, as_player);
      const endedInTown = (group: number) => {
        const visit = townVisit(campaign, group);
        const ended = tables.expeditions.some((x) => x.id === visit?.expedition_id && (x.ended_at ?? null) !== null);
        return visit && ended && names.townOfGroup(campaign, group) && placeShown(campaign, group, visit.place_id) ? visit : undefined;
      };
      // The towns where the reader's own characters stay while the party is away, once shown to them (#2751).
      const reader = readerAs(campaign, as_player);
      const stays = activeIn(campaign).flatMap((a) => {
        const town = (a.kind ?? 'pc') === 'pc' && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === reader && staysBehind(tables, a.id) ? tables.character_settlements.find((s) => s.actor_id === a.id && (s.left_by ?? null) === null && !s.undone)?.place_id : undefined;
        const group = groupNumberOf(a.id);
        if (!town) return [];
        const toAll = tables.place_row_shows.some((s) => s.place_id === town && Number(s.group_number) === 0 && s.shown === true && !s.undone && !s.replaced && !String(s.row_id).startsWith('service:'));
        return toAll || placeShown(campaign, group, town, trailUntil(tables, campaign, group, reader) ?? -1) ? [{ group, at: town, town: town as string | null }] : [];
      });
      const oneEach = stays.filter((s, i) => stays.findIndex((o) => o.group === s.group && o.at === s.at) === i);
      const ofGroups = groups.flatMap((group) => {
        const visit = lastShownVisit(campaign, group) ?? endedInTown(group);
        return visit ? [{ group, at: visit.place_id, town: null as string | null }] : [];
      });
      const rows = [...oneEach, ...ofGroups].sort((a, b) => a.group - b.group).flatMap(({ group, at, town }) => {
        const place = tables.places.find((p) => p.id === at && !p.undone);
        if (!place) return [];
        const own = packMap(place.pack_id, place.pack_entry_id);
        const held = own
          ? tables.places
              .filter((q) => q.campaign_id === campaign && !q.undone && q.id !== place.id && q.map_asset_id && q.pack_id === place.pack_id && packMap(q.pack_id, q.pack_entry_id) === own)
              .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))[0]
          : undefined;
        const assetId = place.map_asset_id ?? held?.map_asset_id ?? null;
        const asset = assetId && tables.assets.find((a) => a.id === assetId && a.campaign_id === campaign && a.kind === 'map' && a.visibility === 'all');
        if (!asset) return [];
        // The title as players read the place they are at (pn-1, rp-11; #2037).
        return [{ group_number: group, asset_id: asset.id, title: titles.toldTitle(campaign, asset, town === null ? [group] : [], place.id), town }];
      });
      return { data: rows, error: null };
    },
    // The maps and handouts a person may see, each under its title as they may read it (#2037).
    shown_images: ({ campaign, as_player }) => ({ data: titles.shownImages(campaign, as_player), error: null }),
    // A place's picture (M5b step 1 follow-up), like …_m5b_1b_place_picture.sql: each of the reader's groups shown its
    // current place (a piece shown on this visit) gets the place's picture, if it has one.
    scene_pictures: ({ campaign, as_player }) => {
      return { data: shownPlacePictures(campaign, as_player).map(({ group, assetId }) => ({ group_number: group, asset_id: assetId })), error: null };
    },
    // The town screen (M5b step 6c), like …_m5b_6c_town_screen.sql (map numbers: …_town_rest_a_scene_town_map_number.sql): each of the reader's groups at a settlement place
    // (its current visit in the newest expedition, under way or ended) gets the places in town shown to players.
    scene_town: ({ campaign, as_player }) => {
      const rows = townsShown(campaign, as_player).flatMap(({ group, place }) => {
        const town = (place.town ?? {}) as Record<string, { name: string; kind?: string; shown: boolean; open: boolean }>;
        return Object.entries(town)
          .filter(([, e]) => e.shown === true)
          .flatMap(([key, e]) => {
            const inTown = townPlaceRead(place, key, e.name);
            return inTown ? [{ key, e, inTown, said: plainText(inTown.name) }] : [];
          })
          .sort((x, y) => x.said.toLowerCase().localeCompare(y.said.toLowerCase()) || x.key.localeCompare(y.key))
          .map(({ key, e, inTown, said }) => ({ group_number: group, place_name: plainText(String(place.players_name || place.name)), entry_key: key, name: said, kind: e.kind ?? '', open: e.open, map_number: inTown.mapNumber }));
      });
      return { data: rows, error: null };
    },
    // mirrors: public.town_names_for_players from 20270102001710_town_2243_names.sql
    town_names_for_players: ({ campaign, as_player }) => {
      withGroupRows();
      const groups = groupsRead(campaign, as_player);
      return { data: names.forGroups(campaign, groups), error: null };
    },
    town_spots_for_players: (asked) => {
      const read = townSpots(tables as unknown as Parameters<typeof townSpots>[0], {
        shownMaps: (campaign, asPlayer) => groupRpcs.map_for_players!({ campaign, as_player: asPlayer }, null).data as Row[],
        townOfGroup: names.townOfGroup,
        namesTo: (town, asPlayer) => inTowns.namesTo(town, asPlayer ? String(asPlayer) : String(me())),
        keyNow: (town, key) => inTowns.keyNow(town, key),
      });
      return { data: read(asked), error: null };
    },
    // Piece K1's signal (trk-1), like …_town_rest_k1_scene_town_here.sql: each of the reader's groups in a town shown to
    // them, by its number alone, even with no place in it shown.
    scene_town_here: ({ campaign, as_player }) => ({ data: townsShown(campaign, as_player).map(({ group }) => ({ group_number: group })), error: null }),
    // A player's read of a place in town's shown pieces and pictures (W4b, W4c), like private.town_parts_for in
    // …_scene_2019_return_visits.sql: a live piece (never a person) of a place one level under the group's shown town, shown
    // on the visit, while the place's row in the town's list is shown (tri-2).
    // mirrors: private.town_parts_for from 20261226021639_scene_2019_return_visits.sql
    scene_town_pieces: ({ campaign, as_player }) => ({
      data: townPartsFor(campaign, as_player).map((t) => ({ group_number: t.group, place_name: plainText(t.placeName), piece_id: t.piece.id, kind: toldPieceKind(t.piece.kind), body: t.piece.body ?? '', lead: t.piece.lead ?? '', entry_key: t.entryKey })),
      error: null,
    }),
    scene_town_pictures: ({ campaign, as_player }) => {
      const seen = new Set<string>();
      const rows = [...townPartsFor(campaign, as_player)]
        .reverse()
        .filter((t) => t.piece.kind === 'picture' && t.piece.asset_id != null)
        .filter((t) => (seen.has(`${t.group}|${t.entryKey}`) ? false : (seen.add(`${t.group}|${t.entryKey}`), true)))
        .map((t) => ({ group_number: t.group, entry_key: t.entryKey, asset_id: t.piece.asset_id }));
      return { data: rows, error: null };
    },
    // Requests (M5 step 12), like supabase/migrations/…_m5_requests.sql: a player sends for their own character in
    // play; the GM asks each player character (or the party as one); the requester cancels or enters while it waits;
    // the GM answers, and with a cost the clock moves on in the same request.
    // Messaging (M5b g4), like supabase/migrations/20261102120000_m5b_g4_messages.sql: the GM writes to characters in
    // play (one message each), a player to the GM as their own character; only the GM attaches a picture; the
    // recipient reads (a repeat changes nothing).
    send_messages: ({ campaign, to_characters, body, disappears, attachment }, tag) => {
      const madeBefore = tables.messages.filter((m) => tables.events.some((e) => e.request_id === tag?.requestId && e.target_id === m.id && e.before === null));
      if (madeBefore.length > 0) return { data: madeBefore.map((m) => ({ ...m })), error: null };
      if (!isMemberOf(campaign)) return refused("You don't have permission to do that.");
      const gm = isGmOf(campaign);
      const to = Array.isArray(to_characters) ? (to_characters as unknown[]) : [];
      if (to.length === 0) return plain('Pick at least one character.');
      if (!gm && to.length > 1) return plain('A player writes to the GM as one character at a time.');
      const text = typeof body === 'string' ? body.trim() : '';
      if (!text && !attachment) return plain('Write something to send.');
      if (attachment && !gm) return plain('Only the GM can attach a file.');
      const file = attachment as { name?: string; type?: string; size?: number } | null;
      if (file && Number(file.size ?? 0) > 10 * 1024 * 1024) return plain('That picture is too large. Choose one under 10 MB.');
      const rows: Row[] = [];
      for (const actorId of to) {
        const character = tables.actors.find((a) => a.id === actorId && a.campaign_id === campaign);
        if (!character) return plain("That character isn't in this campaign.");
        if (character.kind !== 'pc' || character.approval !== 'approved' || (character.status ?? 'active') !== 'active' || character.owner_type !== 'user' || !character.owner_user_id) {
          return plain("Messages go to a player's character in play.");
        }
        if (!gm && character.owner_user_id !== me()) return refused("You don't have permission to do that.");
        rows.push({
          id: newId('message'),
          campaign_id: campaign,
          actor_id: actorId,
          player_user_id: character.owner_user_id,
          from_gm: gm,
          sender_user_id: me(),
          body: text,
          attachment_name: file ? String(file.name ?? 'Picture') : null,
          attachment_type: file ? String(file.type ?? 'image/jpeg') : null,
          attachment_size: file ? Number(file.size ?? 0) : null,
          disappears: disappears === true,
          read_at: null,
          undone: false,
          created_at: new Date(Date.now() + nextId).toISOString(),
        });
      }
      for (const row of rows) {
        tables.messages.push(row);
        log('messages', null, structuredClone(row), tag);
      }
      return { data: rows.map((r) => ({ ...r })), error: null };
    },
    read_messages: ({ message_ids }, tag) => {
      const ids = Array.isArray(message_ids) ? (message_ids as unknown[]) : [];
      const recipientIsMe = (m: Row) => isMemberOf(m.campaign_id) && (m.from_gm ? m.player_user_id === me() : isGmOf(m.campaign_id));
      const mine = tables.messages.filter((m) => ids.includes(m.id) && !m.undone && recipientIsMe(m));
      if (mine.length === 0) return refused("You don't have permission to do that.");
      let count = 0;
      for (const row of mine) {
        if (row.read_at !== null) continue;
        changeRow('messages', row, { read_at: new Date().toISOString() }, tag);
        count += 1;
      }
      return { data: count, error: null };
    },
    send_request: ({ campaign, actor, kind, body, cost_text, prompt }, tag) => {
      // M5b step 6e (…_m5b_6e_town_requests.sql): buy and sell get their answer kinds; a listed lodging the GM shows,
      // open, in the asker's group's town is answered at once.
      const asked = (prompt ?? {}) as Record<string, unknown>;
      const listed = kind === 'lodging' && asked.listed === true;
      const made = madeBy('requests', tag);
      if (made) return copy(tables.requests.find((r) => r.id === made.target_id));
      if (!isMemberOf(campaign)) return refused("You don't have permission to do that.");
      const character = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign && a.owner_type === 'user');
      if (!character) return plain("That character isn't in this campaign.");
      if (character.owner_user_id !== me()) return refused("You don't have permission to do that.");
      if (character.approval !== 'approved' || (character.status ?? 'active') !== 'active') return plain('Only a character in play can ask.');
      if (isTownRequest(kind)) return refused("You don't have permission to do that.");
      const text = typeof body === 'string' ? body.trim() : '';
      if (!text) return plain('Write what you want to do.');
      const trip = tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
      const row: Row = {
        id: newId('request'),
        campaign_id: campaign,
        expedition_id: trip?.id ?? null,
        group_number: trip ? groupNumberOf(actor) : null,
        requester_id: me(),
        actor_id: actor,
        kind,
        direction: 'playerAsks',
        text,
        cost_text: typeof cost_text === 'string' ? cost_text.trim() : '',
        prompt: prompt ?? {},
        entry: null,
        status: 'waiting',
        answer_kind: kind === 'buy' ? 'hitMissChoice' : kind === 'sell' ? 'offer' : 'yesNo',
        answer: null,
        answered_at: null,
        reply: null,
        undone: false,
        version: 1,
        created_by: me(),
        created_at: new Date(Date.now() + nextId).toISOString(),
      };
      if (listed) {
        const place = townPlaceOf(campaign, groupNumberOf(actor));
        const entry = place ? ((place.town ?? {}) as Record<string, { shown: boolean; open: boolean }>)[String(asked.key ?? '')] : undefined;
        if (!entry || !String(asked.key ?? '').startsWith('lodging:') || entry.shown !== true || entry.open !== true) return plain('That lodging isn\'t offered here.');
        Object.assign(row, { status: 'answered', answer: { kind: 'stay', listed: true }, answered_at: new Date().toISOString() });
      }
      // TC12 (…_dec16_tc12_ask_answered_at_once.sql): ask_for_thing's answer, like the database's transaction setting
      // read by private.request_stock_answer: only for this very ask (its campaign, character and thing).
      if (stockAnswer && kind === 'buy' && stockAnswer.campaign === campaign && stockAnswer.actor === actor && String(asked.itemId ?? '') === stockAnswer.item) {
        Object.assign(row, { status: 'answered', answer: stockAnswer.answer, answered_at: new Date().toISOString() });
      }
      const tooLarge = overSize('requests', [row]);
      if (tooLarge) return { data: null, error: tooLarge };
      tables.requests.push(row);
      log('requests', null, structuredClone(row), tag);
      return copy(row);
    },
    ask_requests: ({ campaign, kind, who, prompt, body }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('requests', tag);
      if (made) return { data: tables.requests.filter((r) => tables.events.some((e) => e.request_id === tag?.requestId && e.target_id === r.id && e.before === null)).map((r) => ({ ...r })), error: null };
      const trip = tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
      if (!trip) return plain('Start an expedition first.');
      if (who !== 'party' && who !== 'each') return plain('Ask each character, or the party.');
      // Like the database (review of #194): only the characters who went on this expedition.
      const went = Array.isArray(trip.who_went) ? trip.who_went : [];
      const asked = who === 'party' ? [null] : activeIn(campaign).filter((a) => a.kind === 'pc' && a.owner_type === 'user' && a.owner_user_id && went.includes(a.id));
      if (asked.length === 0) return plain('Nobody to ask: no character went on this expedition.');
      const rows = asked.map((a): Row => ({
        id: newId('request'),
        campaign_id: campaign,
        expedition_id: trip.id,
        group_number: a ? groupNumberOf(a.id) : null,
        requester_id: a ? a.owner_user_id : null,
        actor_id: a ? a.id : null,
        kind,
        direction: 'gmAsks',
        text: typeof body === 'string' ? body : '',
        cost_text: '',
        prompt: prompt ?? {},
        entry: null,
        status: 'waiting',
        answer_kind: 'yesNo',
        answer: null,
        answered_at: null,
        undone: false,
        version: 1,
        created_by: me(),
        created_at: new Date(Date.now() + nextId).toISOString(),
      }));
      const tooLarge = overSize('requests', rows);
      if (tooLarge) return { data: null, error: tooLarge };
      for (const row of rows) {
        tables.requests.push(row);
        log('requests', null, structuredClone(row), tag);
      }
      return { data: rows.map((r) => ({ ...r })), error: null };
    },
    withdraw_request: ({ request, seen_version }, tag) => {
      const row = tables.requests.find((r) => r.id === request && requestForMe(r));
      if (!row) return refused("You don't have permission to do that.");
      if (row.status === 'withdrawn') return copy(row);
      if (row.status !== 'waiting') return plain('The GM has answered it already.');
      if (isStale(row, seen_version)) return staleResult;
      if (isGmOf(row.campaign_id) || row.requester_id !== me()) return refused("You don't have permission to do that.");
      if (row.direction !== 'playerAsks') return plain('Only the GM takes back what the GM asked.');
      changeRow('requests', row, { status: 'withdrawn' }, tag);
      return copy(row);
    },
    // Got it (K20, pk-13), like supabase/migrations/20261115003000_dec_6_k20_finds_seen.sql: the character's own player,
    // on an approved character in play in a campaign they're in, never the GM, sets the mark to the server's now.
    mark_finds_seen: ({ character }, tag) => {
      const actor = tables.actors.find((a) => a.id === character);
      const campaign = actor?.campaign_id;
      if (
        !actor || actor.kind !== 'pc' || actor.approval !== 'approved' || (actor.status ?? 'active') !== 'active' ||
        actor.owner_type !== 'user' || actor.owner_user_id !== me() || !isMemberOf(campaign) || isGmOf(campaign)
      ) {
        return refused("You don't have permission to do that.");
      }
      const seen = new Date(Date.now() + nextId).toISOString();
      // Like the database: the function names its own line (grimoire.event_type), tagged by the app or not.
      const named: NonNullable<Tag> = { ...(tag ?? { requestId: crypto.randomUUID() }), type: 'character.seenFinds', level: 'verbose' };
      const was = tables.finds_seen.find((r) => r.actor_id === character);
      if (was) {
        const before = structuredClone(was);
        Object.assign(was, { seen_at: seen, updated_at: seen });
        log('finds_seen', before, structuredClone(was), named);
      } else {
        const row: Row = { id: newId('finds-seen'), campaign_id: campaign, actor_id: character, seen_at: seen, created_at: seen, updated_at: seen };
        tables.finds_seen.push(row);
        log('finds_seen', null, structuredClone(row), named);
      }
      return { data: seen, error: null };
    },
    // Got it on a call (P7, p7-1 to p7-3), like supabase/migrations/20261124120000_p7_calls_seen.sql: a member who isn't
    // the GM, on a live send they may read, marks it seen; a repeat changes nothing and gives back the first time.
    mark_call_seen: ({ send }, tag) => {
      const sent = tables.hook_sends.find((s) => s.id === send);
      const campaign = sent?.campaign_id;
      if (!sent || sent.undone || !isMemberOf(campaign) || isGmOf(campaign) || ((sent.actor_id ?? null) !== null && sent.player_user_id !== me())) {
        return refused("You don't have permission to do that.");
      }
      const was = tables.calls_seen.find((r) => r.send_id === send && r.player_user_id === me());
      if (was) return { data: was.seen_at, error: null };
      const seen = new Date(Date.now() + nextId).toISOString();
      const row: Row = { id: newId('call-seen'), campaign_id: campaign, send_id: send, player_user_id: me(), seen_at: seen, created_at: seen, updated_at: seen };
      tables.calls_seen.push(row);
      log('calls_seen', null, structuredClone(row), { ...(tag ?? { requestId: crypto.randomUUID() }), type: 'hook.seen', level: 'verbose' });
      return { data: seen, error: null };
    },
    // Calls to adventure (dec-12 piece B), like supabase/migrations/20261113210000_dec_12b_calls_to_adventure.sql: the
    // GM sends a hook of an attached adventure to a player's character in play or to the party; one live send of a
    // hook to each hearer; a repeat of the request changes nothing.
    // mirrors: public.send_hook from 20270102000900_db_2487_repeated_request_check.sql
    send_hook: ({ campaign, pack, hook_key, body, pays, to_actor }, tag) => {
      const made = madeBy('hook_sends', tag);
      if (made) return givenAgain(tables.hook_sends.find((r) => r.id === made.target_id), (r) => isGmOf(r.campaign_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const hook = tables.library_entries.find(
        (e) => e.pack_id === pack && e.pack_entry_id === hook_key && e.kind === 'adventureHook' && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack),
      );
      if (!hook) return plain("That call to adventure isn't in an adventure this campaign uses.");
      // As 20261113220000_dec_12b_send_hook_refusals.sql: the name as players will read it, said in words.
      const named = plainText(String(hook.name ?? '')).trim();
      if (!named) return plain('This call to adventure has no name the players can read. It needs fixing in its pack.');
      // In characters, as Postgres's length(): an emoji is one.
      if ([...named].length > 200) return plain("A call to adventure's name is at most 200 characters.");
      const actorId = typeof to_actor === 'string' ? to_actor : null;
      const who = actorId ? tables.actors.find((a) => a.id === actorId && a.campaign_id === campaign) : undefined;
      if (actorId && (!who || who.kind !== 'pc' || who.approval !== 'approved' || (who.status ?? 'active') !== 'active' || who.owner_type !== 'user' || !who.owner_user_id)) {
        return plain("Send it to a player's character in play, or to the party.");
      }
      // A link's code never reaches a player (rp-11): kept as its words.
      const words = typeof body === 'string' ? plainText(body).trim() : '';
      const paid = typeof pays === 'string' ? plainText(pays).trim() : '';
      if (!words) return plain('Write the words to send.');
      if (words.length > 4000) return plain('The words are at most 4000 characters.');
      if (paid.length > 500) return plain('What it pays is at most 500 characters.');
      if (tables.hook_sends.some((s) => s.campaign_id === campaign && s.pack_id === pack && s.hook_key === hook_key && (s.actor_id ?? null) === actorId && !s.undone)) {
        return plain(`It wasn't sent again: ${actorId ? String(who?.name) : 'the party'} already has it. Nothing changed.`);
      }
      const clock = tables.campaign_clocks.find((c) => c.campaign_id === campaign);
      const row: Row = {
        id: newId('hook-send'), campaign_id: campaign, pack_id: pack, hook_key, actor_id: actorId, player_user_id: who?.owner_user_id ?? null,
        name: named, body: words, pays: paid, clock_seconds: Number(clock?.seconds ?? 0), undone: false, version: 1,
        created_by: me(), created_at: new Date(Date.now() + nextId).toISOString(), kind: 'hook',
      };
      tables.hook_sends.push(row);
      keepSendPlace(tables, row, hearingGroups(campaign, actorId));
      keepSendGiver(tables, row, plainText);
      log('hook_sends', null, structuredClone(row), tag);
      return copy(row);
    },
    // Votes and secret ballots (M8 of the Scene build): a ballot writes no line and tells no watcher; the end's line names nobody.
    watched_group: ({ campaign, as_player }) => ({ data: isMemberOf(campaign) ? (watchOf(tables, campaign, readerAs(campaign, as_player === me() ? null : as_player))?.group ?? null) : null, error: null }),
    ...sceneVoteRpcs<Tag>(tables, {
      me,
      newId: () => newId('scene-vote'),
      madeBefore: (tag) => madeBy('scene_votes', tag)?.target_id,
      logCall: (vote, tag) => log('scene_votes', null, structuredClone(vote), tag),
      logEnd: (vote, tag) => {
        nextSeq();
        const event: Row = {
          id: `event-${seq}`, seq, campaign_id: vote.campaign_id, type: 'sceneVote.end', level: 'simple', actor_user_id: null, target_table: 'scene_votes', target_id: vote.id,
          before: null, after: { state: vote.state, result: vote.result }, fiat: false, reason: null, reverts_event_id: null, audience: 'group', owner_user_id: null,
          group_number: vote.group_number, group_user_ids: sceneVoteReaders(tables, vote), reveal_at: 'now', request_id: tag?.requestId ?? null, created_at: new Date().toISOString(),
        };
        tables.events.push(event);
        for (const watcher of watchers) if (watcher.campaignId === vote.campaign_id && !watcher.timer && (watcher.ticks || mayRead(event, watcher.me))) queueMicrotask(() => watcher.onNew(watcher.log ? { new: structuredClone(event) } : undefined));
      },
    }),
    // The GM's timer and a vote's pause (M9 of the Scene build), whose event is on the timer's row, never on the vote.
    ...timerRpcs<Tag>(tables, {
      newId: () => newId('campaign-timer'),
      isGm: isGmOf,
      isMember: isMemberOf,
      isRetired: (campaign) => tables.campaigns.some((c) => c.id === campaign && c.retired_at),
      retired: { data: null, error: { message: RETIRED } },
      repeated,
      change: (row, patch, tag) => changeRow('campaign_timers', row, patch, tag),
      logPause: (vote, timer, paused, tag) =>
        log('campaign_timers', { id: timer.id, campaign_id: timer.campaign_id, paused_seconds: vote.paused_seconds }, { id: timer.id, campaign_id: timer.campaign_id, vote: vote.id, paused_seconds: paused }, tag),
    }),
    // A town's shops: src/testing/fakeDb/townShops.ts and payment.ts.
    ...shops.rpcs,
    ...changers.rpcs,
    buy_in_town_shop: buying.buy,
    // An inn there (#2269): src/testing/fakeDb/townInn.ts.
    ...inns.rpcs,
    ...nights.rpcs,
    ...lifestyle.rpcs,
    ...rest.rpcs,
    ...waking.rpcs,
    ...leaving.rpcs,
    ...services.rpcs,
    ...stored.rpcs,
    ...leftItems.rpcs,
    ...orders.rpcs,
    ...sales.rpcs,
    ...serviceAsks.rpcs,
    // Dies (#1828, KM2 #1870): src/testing/fakeDb/characterDies.ts.
    character_dies: (args, tag) => death.dies(args, tag),
    remove_player: (args, tag) => removal.remove(args, tag),
    // A player's suggestions (M8 part 2 of the Scene build): sent, passed on and put away; and the read.
    ...sceneSuggestionRpcs<Tag>(tables, {
      me,
      newId: () => newId('scene-suggestion'),
      madeBefore: (table, tag) => madeBy(table, tag)?.target_id,
      logMade: (table, row, tag) => log(table, null, structuredClone(row), tag),
      change: changeSuggestion,
      waysOn: (campaign) => (campRpcs.campaign_ways_on!({ campaign }, null).data ?? []) as Row[],
      gridKnown,
      onExpedition: (campaign) => tripOf(campaign) !== undefined,
      placesToSuggest: (campaign) => visitedPlaceNames(campaign, null, false),
    }),
    // Switching characters (PM4 of the Player tab, #1827): at once, or a request to the GM on an expedition.
    ...characterSwitchRpcs<Tag>(tables, {
      me,
      newId: () => newId('character-switch'),
      madeBefore: (tag) => madeBy('character_switches', tag)?.target_id,
      repeated,
      stale: (row, seen) => (isStale(row, seen) ? staleResult : null),
      logMade: (row, tag) => log('character_switches', null, structuredClone(row), tag),
      change: (tag) => changeSwitch(tag),
    }),
    // Who is where in a town (#2245), and Move on there.
    ...inTowns.rpcs,
    ...arrivals.rpcs,
    // The way of exploring (M4 of the Scene build): the GM's choice, each group's way, and the visited places' names.
    ...explorationRpcs<Tag>(tables, {
      me,
      newId: () => newId('exploration-choice'),
      isGm: isGmOf,
      readsGroup,
      chain: fakeChain,
      entryNow: fakeLocationNow,
      logMade: (row, tag) => log('exploration_choices', null, structuredClone(row), tag),
      change: (row, patch, tag) => changeRow('exploration_choices', row, patch, tag),
    }),
    visited_place_names: ({ campaign, as_player }) => ({ data: visitedPlaceNames(campaign, as_player), error: null }),
    // What the time gate of a level reads for a character (#2683): the player's own, and the GM's any.
    level_phase: ({ campaign, actor }) => {
      if (!isMemberOf(campaign)) return { data: null, error: null };
      const own = tables.actors.some((a) => a.id === actor && a.campaign_id === campaign && (isGmOf(campaign) || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === me())));
      const parts = { whereOf: inTowns.whereOf, broughtBy: inTowns.broughtBy, dawnAfter: nights.dawnAfter, clock: clockNow, mode: (id: unknown) => tables.campaigns.find((c) => c.id === id)?.mode };
      return { data: levelPhase(tables, campaign, actor, own, parts), error: null };
    },
    places_to_suggest: ({ campaign, as_player }) => ({ data: visitedPlaceNames(campaign, as_player, false), error: null }),
    // Each group's open night and its morning (M13 of the Scene build): one call of the built functions too.
    ...groupNightRpcs<Tag>(tables, {
      me,
      newId: () => newId('group-night'),
      isGm: isGmOf,
      ready: () => {
        withGroupRows();
        withRestRows();
      },
      members: (campaign, group) => activeIn(campaign).filter((a) => groupNumberOf(a.id) === group),
      stays: (actor) => staysBehind(tables, actor),
      madeBefore: (tag) => madeBy('group_nights', tag)?.target_id,
      repeated,
      logMade: (row, tag) => log('group_nights', null, structuredClone(row), tag),
      change: changeRow,
      named: (tag, type) => (tag ? { ...tag, type, level: 'simple' } : tag),
      stale: staleResult,
      advance: (args, tag) => clockRpcs.advance_clock!(args, tag),
      startDays: (campaign, days, tag) => startTravelDays(campaign, days, tag),
      rest: (campaign, at, rest, tag) => applyRests(campaign, at, rest, tag, true),
      addStatus: (args, tag) => statusRpcs.add_status!(args, tag),
      condition: (campaign, id) => conditionWholeIn(campaign, id),
      allOrNothing,
    }),
    // Who a place's rule caught (M14 of the Scene build): one call of the built functions too.
    ...ruleHitRpcs<Tag>(tables, {
      me,
      newId: () => newId('rule-hit'),
      isGm: isGmOf,
      ready: withGroupRows,
      madeBefore: (tag) => madeBy('rule_hits', tag)?.target_id,
      logMade: (row, tag) => log('rule_hits', null, structuredClone(row), tag),
      change: changeRow,
      named: (tag, type) => (tag ? { ...tag, type, level: 'simple' } : tag),
      addStatus: (args, tag) => statusRpcs.add_status!(args, tag),
      clock: (campaign) => clockNow(campaign),
      condition: (campaign, id) => conditionWholeIn(campaign, id),
      chain: fakeChain,
      whole: (entry) => wholeEntry(entry),
      plain: plainText,
      allOrNothing,
    }),
    // A trap's state, its spring and the caught players' alerts (M12 of the Scene build): one call of the built functions too.
    ...trapRpcs<Tag>(tables, {
      me,
      newId: () => newId('trap'),
      isGm: isGmOf,
      isMember: isMemberOf,
      madeBefore: (tag) => madeBy('trap_changes', tag)?.target_id,
      logMade: (table, row, tag) => log(table, null, structuredClone(row), tag),
      ...harmSteps<Tag>(tables, {
        change: changeRow,
        named: (tag, type) => (tag ? { ...tag, type, level: 'simple' } : tag),
        addStatus: (args, tag) => statusRpcs.add_status!(args, tag),
        clock: (campaign) => clockNow(campaign),
        condition: (campaign, id) => conditionWholeIn(campaign, id),
      }),
      entryNow: fakeLocationNow,
      whole: (entry) => wholeEntry(entry),
      plain: plainText,
      allOrNothing,
    }),
    // Each group's plan on a dungeon map, and the whole turn (M10 of the Scene build): one call of the built functions.
    ...groupPlanRpcs<Tag>(tables, {
      me,
      newId: () => newId('group-plan'),
      isGm: isGmOf,
      ready: withGroupRows,
      played: (campaign, group) => activeIn(campaign).some((a) => groupNumberOf(a.id) === group),
      visit: (campaign, group) => tables.group_places.filter((g) => g.campaign_id === campaign && g.expedition_id === tripOf(campaign)?.id && Number(g.group_number) === group && !g.moved_on && !g.undone).at(-1),
      hasRoute: (pack, route) => routeWholeOf(String(pack), route) !== null,
      pathOk: gridPathOk,
      madeBefore: (tag) => madeBy('group_plans', tag)?.target_id,
      repeated,
      logMade: (row, tag) => log('group_plans', null, structuredClone(row), tag),
      stale: staleResult,
      step: (args, tag) => clockRpcs.step_party!(args, tag),
      setPlace: (args, tag) => groupRpcs.set_group_place_at!(args, tag),
      backAtPlace: (args, tag) => groupRpcs.back_at_place!(args, tag),
      advance: (args, tag) => clockRpcs.advance_clock!(args, tag),
      allOrNothing,
    }),
    // Like public.send_places, public.put_notice_away, public.archive_hook and public.write_player_notes (M7 of the Scene
    // build, …_m7_1658_put_away_archive_notes.sql; the first from …_reads_1969_send_places.sql): where a send was given,
    // and the place directly above it, as the reader may have them; and the player's
    // own marks and Notes, refused for the GM.
    send_places: ({ campaign, as_player }) => {
      const own = as_player == null || as_player === me();
      if (!isMemberOf(campaign) || (!own && readerAs(campaign, as_player) !== as_player)) return { data: [], error: null };
      const player = own && isGmOf(campaign) ? null : readerAs(campaign, own ? null : as_player);
      const groups = [...new Set([...activeIn(campaign).filter((a) => a.owner_user_id === player).map((a) => groupNumberOf(a.id)), ...[watchOf(tables, campaign, player)?.group ?? []].flat()])];
      return { data: sendPlaces(tables, campaign, { player, groups }, { placeShown, visits: visitsOf, chain: fakeChain, knownName: fakeKnownEntryName, plain: plainText }), error: null };
    },
    put_notice_away: ({ campaign, notice_kind, notice_about }, tag) => markForMe(campaign, 'putAway', notice_kind, notice_about, tag),
    archive_hook: ({ send }, tag) => markForMe(tables.hook_sends.find((s) => s.id === send)?.campaign_id, 'archived', 'hook', send, tag),
    // Like public.end_hook (#1728, …_hook_1728_giver_and_end.sql): the GM ends one send of a hook, once.
    end_hook: ({ send }, tag) => {
      const sent = tables.hook_sends.find((s) => s.id === send);
      if (!sent || !isGmOf(sent.campaign_id)) return refused("You don't have permission to do that.");
      const made = madeBy('hook_send_ends', tag);
      if (made) return copy(tables.hook_send_ends.find((e) => e.id === made.target_id));
      const refusal = endHookRefusal(tables, sent);
      if (refusal) return plain(refusal);
      const at = new Date(Date.now() + nextId).toISOString();
      const row: Row = { id: newId('hook-end'), campaign_id: sent.campaign_id, send_id: sent.id, undone: false, created_at: at, updated_at: at };
      tables.hook_send_ends.push(row);
      log('hook_send_ends', null, structuredClone(row), tag);
      return copy(row);
    },
    write_player_notes: ({ campaign, body, was_version }, tag) => {
      if (!isMemberOf(campaign) || isGmOf(campaign)) return refused("You don't have permission to do that.");
      const typed = typeof body === 'string' ? body : '';
      if ([...typed].length > 20000) return raised('Your Notes are at most 20000 characters.');
      const made = madeBy('player_notes', tag);
      if (made) return givenAgain(tables.player_notes.find((n) => n.id === made.target_id), (n) => n.campaign_id === campaign);
      const kept = liveNotes(tables, campaign, me());
      const at = new Date(Date.now() + nextId).toISOString();
      if (!kept) {
        if (was_version != null) return staleResult;
        const row: Row = { id: newId('player-notes'), campaign_id: campaign, player_user_id: me(), body: typed, undone: false, version: 1, created_at: at, updated_at: at };
        tables.player_notes.push(row);
        log('player_notes', null, structuredClone(row), tag);
        return copy(row);
      }
      if (kept.body === typed || repeated(tag, kept.id)) return copy(kept);
      if (kept.version !== was_version) return staleResult;
      const was = structuredClone(kept);
      Object.assign(kept, { body: typed, version: Number(kept.version) + 1, updated_at: at });
      log('player_notes', was, structuredClone(kept), tag);
      return copy(kept);
    },
    // A shop's stock for the day (W12), like supabase/migrations/20261115110000_dec_3_w12_shop_stock.sql: the GM sets a
    // thing in or out (the day's live row changed, or one made), or puts the listed things back on undecided; a member
    // reads the things in force in, never one out or undecided.
    // mirrors: public.set_shop_stock from 20270102000900_db_2487_repeated_request_check.sql
    set_shop_stock: ({ campaign, service, item, on_day, answer }, tag) => {
      const made = madeBy('shop_stock', tag);
      if (made) return givenAgain(tables.shop_stock.find((r) => r.id === made.target_id), (r) => isGmOf(r.campaign_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (answer !== 'in' && answer !== 'out') return plain('Set it in stock or not in stock.');
      const ids = [service, item].map((v) => (typeof v === 'string' ? v : ''));
      if (ids.some((v) => v.length < 1 || v.length > 200)) return plain("That shop or thing isn't known.");
      if (typeof on_day !== 'number' || !Number.isInteger(on_day) || on_day < 1) return plain("That day isn't on the campaign's clock.");
      const live = tables.shop_stock.find((r) => r.campaign_id === campaign && r.service_id === service && r.item_id === item && r.day === on_day && !r.undone);
      if (live) {
        if (live.answer !== answer) changeRow('shop_stock', live, { answer, updated_at: new Date(Date.now() + nextId).toISOString() }, tag);
        return copy(live);
      }
      const at = new Date(Date.now() + nextId).toISOString();
      const row: Row = { id: newId('shop-stock'), campaign_id: campaign, service_id: service, item_id: item, day: on_day, answer, undone: false, created_by: me(), created_at: at, updated_at: at };
      tables.shop_stock.push(row);
      log('shop_stock', null, structuredClone(row), tag);
      return copy(row);
    },
    reset_shop_stock: ({ campaign, service, on_day, items }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (typeof on_day !== 'number' || !Number.isInteger(on_day) || on_day < 1) return plain("That day isn't on the campaign's clock.");
      const listed = Array.isArray(items) ? items : [];
      if (listed.length > 2000) return plain("That's too many things at once.");
      const rows = tables.shop_stock.filter((r) => r.campaign_id === campaign && r.service_id === service && r.day === on_day && !r.undone && r.answer !== 'undecided' && listed.includes(r.item_id));
      for (const row of rows) changeRow('shop_stock', row, { answer: 'undecided', updated_at: new Date(Date.now() + nextId).toISOString() }, tag);
      return { data: rows.length, error: null };
    },
    // Ask for… answered at once (TC12), like supabase/migrations/20261125180000_dec16_tc12_ask_answered_at_once.sql and
    // its review fixes (20261126100000_dec16_tc12_ask_only_offered_shop.sql): only at a shop offered where the asker's
    // group is (its town's list has it shown and open; a pack's shop also its place live, one level under that town),
    // what the day's stock says of the thing (as private.stock_answer_for: the winning entry for sale, a stored answer,
    // else the default for a setting's shop; a pack's shop its stored answers alone), never a day before the newest day
    // with a live row; "in" with the entry's own price (never the device's), or "out", makes the request already
    // answered; else it waits for the GM as send_request's does. A price is written only for a thing open in the campaign,
    // or one the shop has in stock today (20261225180000_audit_6_75_83_shop_readers.sql).
    ask_for_thing: ({ campaign, actor, body, on_day, prompt }, tag) => {
      const made = madeBy('requests', tag);
      if (made) return copy(tables.requests.find((r) => r.id === made.target_id));
      if (!isMemberOf(campaign)) return refused("You don't have permission to do that.");
      const words = typeof body === 'string' ? body.trim() : '';
      if (!words) return plain('Write what you want to do.');
      if (typeof on_day !== 'number' || !Number.isInteger(on_day) || on_day < 1) return plain("That day isn't on the campaign's clock.");
      const asked = (prompt && typeof prompt === 'object' && !Array.isArray(prompt) ? prompt : {}) as Row;
      const service = typeof asked.serviceId === 'string' ? asked.serviceId : '';
      const item = typeof asked.itemId === 'string' ? asked.itemId : '';
      const liveDays = tables.shop_stock.filter((r) => r.campaign_id === campaign && !r.undone).map((r) => Number(r.day));
      let decided: 'in' | 'out' | null = null;
      let price = '';
      if (service && item && shopOfferedTo(campaign, actor, service) && !(liveDays.length > 0 && on_day < Math.max(...liveDays))) {
        const winner = winningItem(campaign, item);
        const whole = winner ? wholeEntry(winner) : null;
        if (whole && entryForSale(whole)) {
          const stored = tables.shop_stock.find((r) => r.campaign_id === campaign && r.service_id === service && r.item_id === item && r.day === on_day && !r.undone)?.answer;
          const said = service.startsWith('place:') ? stored : (stored ?? stockDefault(whole.availability, null));
          decided = said === 'in' || said === 'out' ? said : null;
          // The price said is the entry's readable value, in the database's words (private.stock_price_for): no comma yet (#571).
          if (decided === 'in') price = stockPriceOf(campaign, whole);
        }
      }
      const answer = decided === 'in' && price ? { kind: 'buy', result: 'inStock', price, note: '' } : decided === 'out' ? { kind: 'buy', result: 'notHere', price: '', note: '' } : null;
      stockAnswer = answer ? { campaign: String(campaign), actor: String(actor), item, answer } : null;
      // Review fix, round 2 (…_dec16_tc12_ask_prompt_server_price.sql): the prompt stored, and so logged, is the buy
      // prompt's own fields as sent with the server's price: the entry's (waiting or not), '' with no thing named, or one
      // neither open in the campaign nor in stock at this shop today.
      const winner = item ? winningItem(campaign, item) : undefined;
      const stored: Row = Object.fromEntries(Object.entries(asked).filter(([key]) => ['serviceId', 'shop', 'itemId', 'item'].includes(key)));
      stored.price = winner && (decided === 'in' || itemOpenIn(campaign, item)) ? stockPriceOf(campaign, wholeEntry(winner)) : '';
      try {
        return groupRpcs.send_request!({ campaign, actor, kind: 'buy', body: words, cost_text: '', prompt: stored }, tag);
      } finally {
        stockAnswer = null;
      }
    },
    // A rumour given (dec-12 piece E), like supabase/migrations/20261226021628_scene_2087_rumours_of_every_pack.sql: the
    // GM gives the row of a rumours table of any attached pack whose range is row_min to row_max; only its words are
    // copied (never its truth or note), as a send of kind 'rumour'; one live give of a row to each hearer.
    // mirrors: public.give_rumour from 20270102000900_db_2487_repeated_request_check.sql
    give_rumour: ({ campaign, pack, table_key, row_min, row_max, to_actor }, tag) => {
      const made = madeBy('hook_sends', tag);
      if (made) return givenAgain(tables.hook_sends.find((r) => r.id === made.target_id), (r) => isGmOf(r.campaign_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const entry = tables.library_entries.find(
        (e) =>
          e.pack_id === pack && e.pack_entry_id === table_key && e.kind === 'table' && isRumoursTable((e.data ?? {}) as Row) &&
          tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack),
      );
      if (!entry) return plain("That table of rumours isn't in this campaign.");
      const rows = Array.isArray((entry.data as Row).rows) ? ((entry.data as Row).rows as Row[]) : [];
      const found = rows.find((r) => r && typeof r === 'object' && r.min === row_min && r.max === row_max);
      if (!found) return plain("That rumour isn't in its table any more.");
      const said = typeof found.result === 'string' ? found.result : typeof found.value === 'string' ? found.value : '';
      const words = plainText(said).trim();
      if (!words) return plain('This rumour has no words the players can read. It needs fixing in its pack.');
      if (words.length > 4000) return plain('The words are at most 4000 characters.');
      // rm-2 (…_dec_12e_rumour_name.sql): a give is named "A rumour", never the table's name.
      const named = 'A rumour';
      const key = `${String(table_key)}#${String(row_min)}-${String(row_max)}`;
      const actorId = typeof to_actor === 'string' ? to_actor : null;
      const who = actorId ? tables.actors.find((a) => a.id === actorId && a.campaign_id === campaign) : undefined;
      if (actorId && (!who || who.kind !== 'pc' || who.approval !== 'approved' || (who.status ?? 'active') !== 'active' || who.owner_type !== 'user' || !who.owner_user_id)) {
        return plain("Send it to a player's character in play, or to the party.");
      }
      if (tables.hook_sends.some((s) => s.campaign_id === campaign && s.pack_id === pack && s.hook_key === key && (s.actor_id ?? null) === actorId && !s.undone)) {
        return plain(`It wasn't sent again: ${actorId ? String(who?.name) : 'the party'} already has it. Nothing changed.`);
      }
      const clock = tables.campaign_clocks.find((c) => c.campaign_id === campaign);
      const row: Row = {
        id: newId('hook-send'), campaign_id: campaign, pack_id: pack, hook_key: key, actor_id: actorId, player_user_id: who?.owner_user_id ?? null,
        name: named, body: words, pays: '', clock_seconds: Number(clock?.seconds ?? 0), undone: false, version: 1,
        created_by: me(), created_at: new Date(Date.now() + nextId).toISOString(), kind: 'rumour',
      };
      tables.hook_sends.push(row);
      keepSendPlace(tables, row, hearingGroups(campaign, actorId));
      log('hook_sends', null, structuredClone(row), tag);
      return copy(row);
    },
    // Sheet changes (m5b sheet revised), like supabase/migrations/20261108200000_m5b_sheet_changes.sql: the character's
    // player asks for a score or Max HP; one change waits per figure; the player takes it back; the GM answers, and an
    // approval writes the figure onto the character in the same request.
    // As 20261108210000_m5b_sheet_changes_guard.sql: only a score of the pack's (its field in use), Max HP or the level.
    // mirrors: public.request_sheet_change from 20270102000900_db_2487_repeated_request_check.sql
    request_sheet_change: ({ actor, field, label, to_value }, tag) => {
      const isMine = (a: Row | undefined): a is Row => !!a && a.owner_type === 'user' && a.owner_user_id === me() && isMemberOf(a.campaign_id);
      const made = madeBy('sheet_changes', tag);
      if (made) return givenAgain(tables.sheet_changes.find((r) => r.id === made.target_id), (r) => isMine(tables.actors.find((a) => a.id === r.actor_id && a.campaign_id === r.campaign_id)));
      const who = tables.actors.find((a) => a.id === actor);
      if (!isMine(who)) return refused("You don't have permission to do that.");
      if (who.approval !== 'approved' || (who.status ?? 'active') !== 'active') return plain('Only a character in play asks the GM for a change.');
      const to = Number(to_value);
      if (!Number.isInteger(to) || to < 1 || to > 9999) return plain('Ask for a whole number from 1 to 9999.');
      const words = typeof label === 'string' ? label.trim() : '';
      if (!words || words.length > 80) return plain('Say what the change is to.');
      let before: number | null;
      // A null Max HP stays null, as in the database (from_value is then null).
      if (field === 'hpMax') before = typeof who.hp_max === 'number' ? who.hp_max : null;
      else if (field === 'level') before = typeof who.level === 'number' ? who.level : null;
      else if (
        typeof field === 'string' &&
        scoreKeysOf(who.campaign_id).includes(field) &&
        tables.field_definitions.some((f) => f.campaign_id === who.campaign_id && f.key === field && f.type === 'number' && !f.hidden)
      ) {
        const raw = ((who.fields ?? {}) as Row)[field];
        before = typeof raw === 'number' ? Math.trunc(raw) : null;
      } else return plain('That figure saves at once: only a score, Max HP or the level waits for the GM.');
      if (before === to) return plain("That's the figure already.");
      for (const old of tables.sheet_changes.filter((c) => c.actor_id === actor && c.field === field && c.status === 'waiting' && !c.undone)) changeRow('sheet_changes', old, { status: 'withdrawn' }, tag);
      const row: Row = {
        id: newId('sheet-change'), campaign_id: who.campaign_id, actor_id: actor, requester_id: who.owner_user_id, field, label: words,
        from_value: before, to_value: to, status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1,
        created_by: me(), created_at: new Date(Date.now() + nextId).toISOString(),
      };
      tables.sheet_changes.push(row);
      log('sheet_changes', null, structuredClone(row), tag);
      return copy(row);
    },
    take_back_sheet_change: ({ change, seen_version }, tag) => {
      const row = tables.sheet_changes.find((r) => r.id === change);
      if (!row || row.requester_id !== me() || !isMemberOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.status === 'withdrawn') return copy(row);
      if (row.status !== 'waiting' || row.undone) return plain('Your GM has answered it already.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('sheet_changes', row, { status: 'withdrawn' }, tag);
      return copy(row);
    },
    answer_sheet_change: ({ change, approve, reason, seen_version }, tag) => {
      const row = tables.sheet_changes.find((r) => r.id === change);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if ((row.status === 'approved' || row.status === 'refused') && repeated(tag, row.id)) return copy(row);
      if (row.status === 'withdrawn') return plain('Its player took it back.');
      if (row.status !== 'waiting' || row.undone) return plain(`That change was already ${String(row.status)}.`);
      if (isStale(row, seen_version)) return staleResult;
      const words = typeof reason === 'string' ? reason : '';
      if (words.length > 500) return plain('Keep the reason under 500 characters.');
      if (approve === true) {
        const character = tables.actors.find((a) => a.id === row.actor_id);
        if (character) {
          // The figure must still be the one asked from (20261108210000).
          const rawNow = row.field === 'hpMax' ? character.hp_max : row.field === 'level' ? character.level : ((character.fields ?? {}) as Row)[String(row.field)];
          const now = typeof rawNow === 'number' ? Math.trunc(rawNow) : null;
          if (now !== (row.from_value ?? null)) return { data: null, error: { message: `That's changed since: the sheet reads ${now ?? 'nothing'} now. Refuse it, or ask the player to send it again.`, code: 'GR409' } };
          const was = structuredClone(character);
          if (row.field === 'hpMax') character.hp_max = row.to_value;
          else if (row.field === 'level') character.level = row.to_value;
          else character.fields = { ...((character.fields ?? {}) as Row), [String(row.field)]: row.to_value };
          log('actors', was, structuredClone(character), tag);
        }
      }
      changeRow('sheet_changes', row, { status: approve === true ? 'approved' : 'refused', reason: approve === true ? '' : words.trim(), answered_by: me(), answered_at: new Date().toISOString() }, tag);
      return copy(row);
    },
    enter_request: ({ request, entry, seen_version }, tag) => {
      const row = tables.requests.find((r) => r.id === request && requestForMe(r));
      if (!row) return refused("You don't have permission to do that.");
      if (row.status !== 'waiting') return plain(`That request was already ${String(row.status)}.`);
      if (isStale(row, seen_version)) return staleResult;
      // C7 (20261101141000_m5b_g1_gm_enters_roll.sql): the GM enters only on what the GM asked.
      if (isGmOf(row.campaign_id) && row.direction !== 'gmAsks') return refused("You don't have permission to do that.");
      changeRow('requests', row, { entry: entry ?? null }, tag);
      return copy(row);
    },
    answer_request: ({ request, answer, cost_text, cost_seconds, seen_version }, tag) => {
      const row = tables.requests.find((r) => r.id === request && !isTownRequest(r.kind));
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.status === 'answered' && repeated(tag, row.id)) return copy(row);
      if (row.status !== 'waiting') return plain(`That request was already ${String(row.status)}.`);
      if (!answer) return plain('Give an answer.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('requests', row, { status: 'answered', answer, cost_text: typeof cost_text === 'string' ? cost_text.trim() : row.cost_text, answered_by: me(), answered_at: new Date().toISOString() }, tag);
      const by = Number(cost_seconds);
      if (Number.isInteger(by) && by > 0) {
        const moved = moveClock(row.campaign_id, null, tag, (seconds) => seconds + by);
        if (moved.error) return moved;
      }
      return copy(row);
    },
    // The requester's reply to a priced answer (M5b step 6e): once, on an answered buy or sell with a price.
    reply_request: ({ request, accept, seen_version }, tag) => {
      const row = tables.requests.find((r) => r.id === request && requestForMe(r));
      if (!row) return refused("You don't have permission to do that.");
      if (row.reply && repeated(tag, row.id)) return copy(row);
      if (isStale(row, seen_version)) return staleResult;
      if (row.requester_id !== me()) return refused("You don't have permission to do that.");
      const answer = (row.answer ?? {}) as Record<string, unknown>;
      if (row.status !== 'answered' || !['hitMissChoice', 'offer'].includes(String(row.answer_kind)) || !String(answer.price ?? '').trim()) return plain("There's nothing to answer yet.");
      if (row.reply) return plain("You've answered it already.");
      changeRow('requests', row, { reply: accept ? 'accept' : 'decline', replied_at: new Date().toISOString() }, tag);
      return copy(row);
    },
    // request.undoBuy (W11b, bu-1/bu-2): the buyer's own Undo of their own purchase; the bought line comes out while its version is the one the purchase gave it.
    undo_buy: ({ request }, tag) => {
      const row = tables.requests.find((r) => r.id === request);
      if (!row || !isMemberOf(row.campaign_id) || row.requester_id !== me()) return forbidden();
      if (row.undone) return plain('That was already undone.');
      if (row.kind !== 'buy' || row.reply !== 'accept') return plain("There's no purchase to undo.");
      const replyEvent = tables.events
        .filter((e) => e.target_table === 'requests' && e.target_id === row.id && e.before && (e.after as Row).reply === 'accept' && (e.before as Row).reply == null)
        .sort((x, y) => Number(y.seq) - Number(x.seq))[0];
      const none = plain("There's no purchase to undo.");
      if (!tables.actors.some((a) => a.id === row.actor_id && a.owner_type === 'user' && a.owner_user_id === me() && a.status !== 'archived')) return none;
      if (!replyEvent || !replyEvent.request_id) return none;
      const madeEvent = tables.events
        .filter((e) => e.target_table === 'inventory_lines' && e.before === null && e.request_id === replyEvent.request_id && e.actor_user_id === row.requester_id && e.type === 'request.reply')
        .sort((x, y) => Number(x.seq) - Number(y.seq))[0];
      if (!madeEvent) return none;
      const line = tables.inventory_lines.find((l) => l.id === madeEvent.target_id);
      if (!line || line.actor_id !== row.actor_id || line.how_got !== 'bought') return none;
      if (
        Number(line.version) !== 1 ||
        tables.character_lights.some((c) => c.line_id === line.id) ||
        tables.inventory_lines.some((o) => o.container_line_id === line.id) ||
        // bu-2b: any logged change after the one that made it, to the line, its secrets, or a light that ever pointed at it.
        tables.events.some(
          (e) =>
            (['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === line.id && Number(e.seq) > Number(madeEvent.seq)) ||
            (e.target_table === 'character_lights' && ((e.before as Row | null)?.line_id === line.id || (e.after as Row | null)?.line_id === line.id)),
        )
      ) {
        return plain(`That's changed since: the ${String(line.name)} was used or moved. Undo the later change first.`);
      }
      const gone = structuredClone(line);
      tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== line.id);
      log('inventory_lines', gone, null, tag, madeEvent);
      const was = structuredClone(row);
      Object.assign(row, { undone: true, version: Number(row.version) + 1 });
      log('requests', was, structuredClone(row), tag, replyEvent);
      return copy(row);
    },
    // Which groups share a place (M5 step 11). The stand-in keeps no places, so every group is in the same one.
    groups_meeting: (args) => {
      withGroupRows();
      if (!isMemberOf(args.campaign)) return refused("You don't have permission to do that.");
      const numbers = [...new Set(activeIn(args.campaign).map((a) => groupNumberOf(a.id)))].sort((a, b) => a - b);
      return { data: numbers.map((n) => ({ group_number: n, meets: numbers[0] })), error: null };
    },
  };
  // TC12's review fix (private.shop_offered_to): a shop offered where the asker's group is: its town's list has it
  // (`service:<id>`, or a pack shop's own `place:<entry id>` key) shown and open, and a pack shop's place is live, one
  // level under that town, by any id the town had (#1138). Never to one who stays in another town.
  // mirrors: private.shop_offered_to from 20270102002290_town_1138_renamed_town.sql
  function shopOfferedTo(campaign: unknown, actor: unknown, service: string): boolean {
    if (service.length < 1 || service.length > 200 || staysBehind(tables, actor)) return false;
    const town = townPlaceOf(campaign, groupNumberOf(actor));
    if (!town) return false;
    const packShop = service.startsWith('place:');
    const entry = ((town.town ?? {}) as Record<string, { shown?: unknown; open?: unknown } | undefined>)[packShop ? service : `service:${service}`];
    if (!entry || entry.shown !== true || entry.open !== true) return false;
    return (
      !packShop ||
      tables.places.some((p) => p.campaign_id === campaign && !p.undone && p.pack_entry_id === service.slice(6) && oneLevelUnder(tables, p, town))
    );
  }
  // Like private.class_level_of: a character's one class is at the character's level; one of several at its own, or the
  // character's where the class has none.
  // mirrors: private.class_level_of from 20261226000210_audit_90_one_class_level.sql
  const classLevelOf = (hero: Row, classes: Row[], at: number): number =>
    classes.length !== 1 && typeof classes[at]!.level === 'number' ? Math.floor(Number(classes[at]!.level)) : Number(hero.level);
  // The item's winning version in the campaign (as the shop's readers pick it, the live copies alone: one its pack no
  // longer has, kept marked removed (#316), is offered nowhere; with `kept`, the copies marked removed alone, which open
  // an item only where it has no live one, as in private.items_open_in), its whole entry (the GM-only
  // part merged over the readable part), whether a shop sells it (private.for_sale), its readable part
  // (private.visible_part) and a value's words (private.price_words, the device's priceText).
  function winningItem(campaign: unknown, item: string, kept = false): Row | undefined {
    const attached = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign);
    const rank = (e: Row): [number, number, number, string] => {
      const cp = attached.find((c) => c.pack_id === e.pack_id)!;
      const overrides = (tables.campaign_pack_secrets.find((x) => x.id === cp.id)?.overrides ?? {}) as Row;
      const homebrew = tables.packs.find((p) => p.id === e.pack_id)?.kind === 'homebrew';
      return [Object.hasOwn(overrides, `item:${String(e.pack_entry_id)}`) ? 1 : 0, homebrew ? 1 : 0, Number(cp.priority ?? 0), String(e.pack_id)];
    };
    let best: Row | undefined;
    for (const e of tables.library_entries.filter((x) => x.kind === 'item' && x.pack_entry_id === item && !!x.removed === kept && attached.some((cp) => cp.pack_id === x.pack_id))) {
      if (!best) {
        best = e;
        continue;
      }
      const [a, b] = [rank(e), rank(best)];
      const better = a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || (a[3] < b[3] ? 1 : a[3] > b[3] ? -1 : 0);
      if (better > 0) best = e;
    }
    return best;
  }
  const wholeEntry = (e: Row): Row => ({ ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === e.id)?.data ?? {}) as Row) });
  const entryForSale = (whole: Row): boolean => (typeof whole.forSale === 'boolean' ? whole.forSale : !/(^|-)magic(-|$)/.test(typeof whole.category === 'string' ? whole.category : ''));
  const visiblePart = (whole: Row): Row => {
    if (!Array.isArray(whole.gmOnly)) return whole;
    const out: Row = { ...whole };
    for (const key of [...whole.gmOnly, 'gmOnly']) if (typeof key === 'string') delete out[key];
    const labels = oneHiddenLabels(whole);
    if (labels.length > 0) out.fields = Object.fromEntries(Object.entries(whole.fields as Row).filter(([label]) => !labels.includes(label)));
    return out;
  };
  const priceWords = (value: unknown): string =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.entries(value as Row)
          .filter(([, amount]) => typeof amount === 'number')
          .map(([coin, amount]) => `${Number.isInteger(amount) && Number(amount) >= 0 ? Number(amount).toLocaleString('en') : String(amount)} ${coin}`)
          .join(' ')
      : '';
  // Like private.item_open_in (…_dec_hd2_ways_on_read.sql): the campaign has opened the item to its players: known to
  // the party, for sale by its readable part, listed in a starting kit, or named as a patron's holy garb.
  // mirrors: private.item_open_in from 20261111190000_dec_hd2_ways_on_read.sql
  // mirrors: private.item_in_kit from 20270102001390_batch3_old_ids_and_camps.sql
  // mirrors: private.item_in_patron_garb from 20270102001390_batch3_old_ids_and_camps.sql
  const itemOpenIn = (campaign: unknown, item: string): boolean => {
    if (tables.known_items.some((k) => k.campaign_id === campaign && k.item_id === item)) return true;
    const winner = winningItem(campaign, item) ?? winningItem(campaign, item, true);
    if (winner && entryForSale((winner.data ?? {}) as Row)) return true;
    const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((v): v is Row => typeof v === 'object' && v !== null) : []);
    const attached = tables.library_entries.filter((e) => tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id));
    const named = (id: string) =>
      attached.some((e) => {
        const data = (e.data ?? {}) as Row;
        const names = (value: unknown) => rows(value).some((v) => v.itemId === id);
        if (e.kind === 'startingKit') return names(data.items) || rows(data.rolls).some((roll) => rows(roll.rows).some((row) => names(row.items)));
        return e.kind === 'patron' && rows(data.holyGarb).some((garb) => Array.isArray(garb.itemIds) && garb.itemIds.includes(id));
      });
    if (named(item)) return true;
    // By an old id that is the item's alone now (#1858), and that no copy of it keeps for the GM.
    const copies = attached.filter((e) => e.kind === 'item' && !e.removed && e.pack_entry_id === item);
    const kept = copies.flatMap((e) => oldIdsIn(tables.library_entry_secrets.find((x) => x.id === e.id)?.data));
    return copies.flatMap((e) => oldIdsIn(e.data)).some((old) => old !== item && !kept.includes(old) && named(old) && entryByOldId(tables, campaign, 'item', old) === item);
  };
  // Like private.stock_price_for (…_pp1_value_off_face.sql, pp-3): the winning version's readable price in words; none
  // for a thing that starts unidentified in the campaign (its value is the GM's until its name is told).
  // mirrors: private.stock_price_for from 20261225180000_audit_6_75_83_shop_readers.sql
  const stockPriceOf = (campaign: unknown, whole: Row): string => (startsUnidentified(whole, unidentifiedCategories(tables, campaign)) ? '' : priceWords(visiblePart(whole).value));
  // A group's town (M5b step 6e): its current visit's place in the newest expedition, when marked Safe or Hostile.
  function townPlaceOf(campaign: unknown, group: number): Row | undefined {
    const newest = tables.expeditions
      .filter((x) => x.campaign_id === campaign && !x.undone)
      .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))[0];
    if (!newest) return undefined;
    const visit = tables.group_places
      .filter((g) => g.campaign_id === campaign && g.expedition_id === newest.id && Number(g.group_number) === group && !g.undone && !g.moved_on)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    return visit && tables.places.find((p) => p.id === visit.place_id && !p.undone && isSettlementRow(p));
  }
  // Rows of 1–3 of the campaign's own characters and hirelings, each once.
  const marchingRowsOk = (campaign: unknown, rows: unknown) => {
    if (!Array.isArray(rows)) return false;
    const ids = rows.flatMap((row) => (Array.isArray(row) ? row : [null]));
    return (
      rows.every((row) => Array.isArray(row) && row.length >= 1 && row.length <= 3) &&
      ids.every((id) => typeof id === 'string') &&
      new Set(ids).size === ids.length &&
      ids.every((id) => tables.actors.some((a) => a.id === id && a.campaign_id === campaign && ['pc', 'hireling'].includes(String(a.kind ?? 'pc'))))
    );
  };
  // The rules the database applies to any change: the GM always; players wherever the setting is on. A stored lock
  // stops nobody (B11; …_p2p_b11_marching_no_lock.sql).
  const marchingChange = (campaign: unknown, seen: unknown, tag: Tag, patch: (order: Row) => Row | Result, group: unknown = 1): Result => {
    withMarchingRows();
    const number = group === null || group === undefined ? 1 : Number(group);
    const order = tables.marching_orders.find((m) => m.campaign_id === campaign && (m.group_number ?? 1) === number);
    if (!isMemberOf(campaign) || onlyWatches(campaign)) return refused("You don't have permission to do that.");
    if (!order) return plain("That group isn't there any more.");
    if (repeated(tag, order.id)) return copy(order);
    if (isStale(order, seen)) return staleResult;
    const next = patch(order);
    if ('error' in next) return next as Result;
    if (!isGmOf(campaign)) {
      const settings = tables.campaigns.find((c) => c.id === campaign)?.settings as Row | undefined;
      if ('locked' in next && next.locked !== order.locked) return refused('Only the GM locks the marching order.');
      if (settings?.playersReorderMarching === false) return refused('Only the GM sets the marching order in this campaign.');
    }
    if ('rows' in next && JSON.stringify(next.rows) !== JSON.stringify(order.rows)) {
      if (!marchingRowsOk(campaign, next.rows)) return plain('Each row holds 1 to 3 of the party, each once.');
      if ((next.rows as unknown[][]).flat().some((id) => groupNumberOf(id) !== number)) return staleResult;
    }
    if (Object.keys(next).some((key) => JSON.stringify(next[key]) !== JSON.stringify(order[key]))) changeRow('marching_orders', order, next, tag);
    return copy(order);
  };
  const marchingRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    set_marching_order: (args, tag) => marchingChange(args.campaign, args.seen_version, tag, () => ({ rows: args.new_rows ?? [], last_preset: null }), args.party_group),
    use_marching_preset: (args, tag) =>
      marchingChange(
        args.campaign,
        args.seen_version,
        tag,
        (order) => {
          const party = tables.marching_orders.find((m) => m.campaign_id === args.campaign && (m.group_number ?? 1) === 1)!;
          const named = String(args.preset_name ?? '').trim().toLowerCase();
          const preset = (party.presets as Row[]).find((p) => String(p.name).trim().toLowerCase() === named);
          if (!preset) return plain("That saved order isn't there any more.");
          const here = (id: unknown) =>
            tables.actors.some((a) => a.id === id && a.campaign_id === args.campaign && ['pc', 'hireling'].includes(String(a.kind ?? 'pc'))) && groupNumberOf(id) === (order.group_number ?? 1);
          const rows = (preset.rows as unknown[][]).map((row) => row.filter(here)).filter((row) => row.length > 0);
          return { rows, last_preset: String(preset.name).trim() };
        },
        args.party_group,
      ),
    save_marching_preset: (args, tag) => {
      withMarchingRows();
      const source = tables.marching_orders.find((m) => m.campaign_id === args.campaign && (m.group_number ?? 1) === Number(args.party_group ?? 1));
      return marchingChange(args.campaign, args.seen_version, tag, (order) => {
        const named = String(args.preset_name ?? '').trim();
        if (named.length < 1 || named.length > 60) return plain('Give the saved order a name (up to 60 characters).');
        if (((source?.rows as unknown[]) ?? []).length === 0) return plain("There's no order to save yet.");
        const others = (order.presets as Row[]).filter((p) => String(p.name).trim().toLowerCase() !== named.toLowerCase());
        if (others.length >= 12) return plain('There are 12 saved orders already. Delete one, or replace one by saving under its name.');
        return { presets: [...others, { name: named, rows: source!.rows }] };
      });
    },
    delete_marching_preset: (args, tag) =>
      marchingChange(args.campaign, args.seen_version, tag, (order) => {
        const named = String(args.preset_name ?? '').trim().toLowerCase();
        const others = (order.presets as Row[]).filter((p) => String(p.name).trim().toLowerCase() !== named);
        if (others.length === (order.presets as Row[]).length) return plain("That saved order isn't there any more.");
        return { presets: others };
      }),
    lock_marching_order: (args, tag) => {
      if (!isGmOf(args.campaign)) return refused('Only the GM locks the marching order.');
      return marchingChange(args.campaign, args.seen_version, tag, () => ({ locked: args.lock_it === true }));
    },
  };
  // The holder a light replaces keeps the fuel left in it, on its line (a torch's leftover time is dropped).
  const keepHolderFuel = (row: Row, line: unknown, tag: Tag) => {
    if (!row.line_id || row.line_id === line || !row.fuel_item || row.consumed) return;
    const left = row.lit_at !== null && row.burn_seconds !== null ? Math.max(1, Number(row.lit_at) + Number(row.burn_seconds) - clockNow(row.campaign_id)) : row.left_seconds;
    const holder = tables.inventory_lines.find((l) => l.id === row.line_id);
    if (holder && typeof left === 'number' && holder.fuel_left_seconds !== left) changeRow('inventory_lines', holder, { fuel_left_seconds: left }, tag);
  };
  // Like the database (supabase/migrations/…_m5_statuses.sql): a rest row per character and hireling, made with it.
  const withRestRows = () => {
    for (const a of tables.actors) {
      if ((a.kind ?? 'pc') !== 'pc' && a.kind !== 'hireling') continue;
      if (tables.character_rests.some((r) => r.actor_id === a.id)) continue;
      tables.character_rests.push({ id: newId('rest'), actor_id: a.id, campaign_id: a.campaign_id, chosen_at: null, rested_at: null, pushing_at: null, pushed_on_at: null, period_from: null, called_at: null, called_by: null, version: 1 });
    }
  };
  // The GM, or the owner of an approved character in the campaign (private.may_play).
  const mayPlayActor = (campaign: unknown, actor: unknown) => {
    const who = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
    return !!who && (who.approval ?? 'approved') === 'approved' && (isGmOf(campaign) || (who.owner_user_id === me() && isMemberOf(campaign)));
  };
  /** The rests a repeat gives back (#2487): those the caller may still ask for; with none, the first call's refusal. */
  const restsAgain = (done: unknown[], may: (row: Row) => boolean): Result => {
    const rests = tables.character_rests.filter((r) => done.includes(r.id) && may(r)).map((r) => ({ ...r }));
    return rests.length > 0 ? { data: rests, error: null } : refused("You don't have permission to do that.");
  };
  const requestTargets = (table: string, tag: Tag) => (tag?.requestId ? tables.events.filter((e) => e.request_id === tag.requestId && e.target_table === table && e.actor_user_id === me() && samePart(e, tag) && !writtenHere(e)).map((e) => e.target_id) : []);
  // Like the database (20261102330000_m5b_g6_rest_flow.sql): Next turn applies the open flows' answers. Resting
  // counts as rest (the rest condition ends); Push on and unanswered get the condition, stacked, and owe a rest; the
  // countdown restarts for everyone in the flow. Logged rest.applied (Simple) in the move's request.
  // `night` (M13 of the Scene build): a night's end; everyone in it has rested, whatever they answered. One that names no
  // next rest leaves the countdown as it is, with a called rest and its answer (#2106).
  // `stays` and `bonusStays`, in a night alone: what the GM said stays on for one who slept badly (#2425).
  // `outlastsRest` on the condition: no rest ends it, so it goes on as one of the setting's (#2462).
  // mirrors: private.apply_rest_flow from 20270102001000_scene_2462_ends_or_stays.sql
  const applyRests = (campaign: unknown, from: number, rest: unknown, tag: Tag, night = false) => {
    const staysOn = (key: 'stays' | 'bonusStays', id: unknown) => {
      const ids = (rest as Row)[key];
      return night && Array.isArray(ids) && ids.includes(id);
    };
    withRestRows();
    if (!rest || typeof rest !== 'object' || !Array.isArray((rest as Row).actors)) return;
    const wanted = ((rest as Row).actors as unknown[]).map(String);
    const cond = (rest as Row).condition as Row | null | undefined;
    // 20261103120000_m5b_g6c_next_rest_due.sql: a well-formed nextDue is kept on every row in the flow.
    const due = (rest as Row).nextDue as Row | null | undefined;
    const nextDue =
      due && typeof due === 'object' && Number.isInteger(due.at) && Number.isInteger(due.number) && typeof due.unit === 'string' && due.unit.trim()
        ? { at: due.at, unit: due.unit.trim(), number: due.number }
        : null;
    const restTag = tag ? { ...tag, type: night ? 'night.rested' : 'rest.applied', level: 'simple' } : tag;
    const rows = tables.character_rests.filter((r) => r.campaign_id === campaign && wanted.includes(String(r.actor_id)));
    const pushers = night ? [] : rows.filter((r) => r.chosen_at === null);
    // The condition first (the fake has no transactions: add_status would otherwise see this request's other rows).
    if (pushers.length > 0 && cond && typeof cond.name === 'string' && cond.name.trim()) {
      statusRpcs.add_status!(
        { campaign, actors: pushers.map((r) => r.actor_id), status_name: cond.name, condition_id: cond.conditionId ?? null, icon: cond.icon ?? null, stacking: cond.stacks === true, levels: cond.levels ?? null, note: cond.note ?? null, source: cond.outlastsRest === true && conditionWholeIn(campaign, String(cond.conditionId ?? '')) ? 'condition' : 'rest' },
        restTag,
      );
    }
    const countdown = night && !nextDue ? {} : { chosen_at: null, pushing_at: null, called_at: null, called_by: null, period_from: from, next_due: nextDue };
    for (const r of rows) {
      if (r.chosen_at !== null || night) {
        changeRow('character_rests', r, { rested_at: from, pushed_on_at: null, ...countdown }, restTag);
        endSuggestions(campaign, groupNumberOf(r.actor_id), 'rested', restTag);
        for (const st of tables.character_statuses) {
          if (st.actor_id === r.actor_id && (st.source === 'rest' || st.until_rest === true) && st.ended_at === null && !st.undone && !staysOn('stays', st.id)) changeRow('character_statuses', st, { ended_at: from, end_reason: 'rested' }, restTag);
        }
        const actor = tables.actors.find((a) => a.id === r.actor_id);
        if (actor?.bonus_hp_until_rest === true && !staysOn('bonusStays', actor.id)) {
          changeRow('actors', actor, { bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null }, restTag);
        }
      } else {
        changeRow('character_rests', r, { pushed_on_at: r.pushed_on_at ?? from, pushing_at: null, period_from: from, called_at: null, called_by: null, next_due: nextDue }, restTag);
      }
    }
  };
  // Like the database: every status whose timer ran out ends with the clock's move (logged as status.timerEnd).
  const endStatuses = (campaign: unknown, to: number, tag: Tag) => {
    const endTag = tag ? { ...tag, type: 'status.timerEnd', level: 'simple' } : tag;
    for (const st of tables.character_statuses) {
      if (st.campaign_id !== campaign || st.ended_at !== null || st.undone) continue;
      const ends = st.secret ? tables.status_secrets.find((x) => x.id === st.id)?.ends_at : st.ends_at;
      if (ends !== null && ends !== undefined && Number(ends) <= to) changeRow('character_statuses', st, { ended_at: Number(ends), end_reason: 'timer' }, endTag);
    }
  };
  /**
   * private.condition_whole_in: a condition of the campaign's packs, its hidden part laid over: by its id, else by an old
   * id one entry of a pack claims; the pack that comes first wins.
   */
  const conditionWholeIn = (campaign: unknown, conditionId: string): Row | null => {
    const links = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0));
    const inPacks = links.map((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'condition'));
    const claimed = (entries: Row[]) => {
      const claims = entries.filter((e) => replacesOf(tables, e).includes(conditionId));
      return claims.length === 1 ? claims[0] : undefined;
    };
    const entry = inPacks.map((entries) => entries.find((e) => e.pack_entry_id === conditionId)).find(Boolean) ?? inPacks.map(claimed).find(Boolean);
    return entry ? { ...((entry.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === entry.id)?.data ?? {}) as Row) } : null;
  };
  /**
   * KG-2 (private.condition_whole_in, as add_status reads it): a condition of the campaign's packs that keeps a part
   * secret, read whole (its hidden part laid over), with its secret parts and the name players see; null for any other.
   */
  const secretConditionIn = (campaign: unknown, conditionId: string) => {
    const whole = conditionWholeIn(campaign, conditionId);
    if (!whole) return null;
    const parts = (Array.isArray(whole.gmOnly) ? (whole.gmOnly as unknown[]) : []).filter((p): p is string => typeof p === 'string' && ['name', 'notes', 'duration', 'levels'].includes(p));
    if (parts.length === 0) return null;
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const name = text(whole.name) ?? '';
    const levels = Array.isArray(whole.levels) && whole.levels.length > 0 ? (whole.levels as Row[]).map((l) => ({ id: String(l.id ?? l.name), name: String(l.name ?? '').trim() })) : null;
    return {
      name,
      playersName: parts.includes('name') ? text(whole.appearsAs) : name,
      note: text(whole.notes) ?? text(whole.note),
      levels,
      icon: text(whole.icon),
      tone: ['light', 'harm', 'boon', 'neutral'].includes(String(whole.tone)) ? String(whole.tone) : null,
      stacks: whole.stacks === true,
      parts,
    };
  };
  /**
   * Like private.set_status_part (KG-2): shows (`showing`) or hides one secret part of a status: `name`, `notes`,
   * `duration` or `level:<n>`. Show copies the part onto the status (a length from status_secrets onto it); hide takes
   * it back off. The condition's id is on the status only while nothing is hidden. A part already as asked, or a
   * repeat of the request, changes nothing.
   */
  const setStatusPart = (args: Row, tag: Tag, showing: boolean): Result => {
    const st = tables.character_statuses.find((x) => x.id === args.status);
    if (!st || !isGmOf(st.campaign_id)) return refused("You don't have permission to do that.");
    if (repeated(tag, st.id)) return copy(st);
    const t = tables.status_hidden_parts.find((h) => h.id === st.id);
    if (!t) return plain('Nothing of that status is kept from the party.');
    if (st.undone || st.ended_at !== null) return plain('That status has already ended.');
    const what = String(args.part ?? '').trim();
    const parts = (t.parts ?? []) as string[];
    const truthLevels = (t.levels ?? null) as Row[] | null;
    const at = /^level:\d{1,2}$/.test(what) ? Number(what.slice(6)) : null;
    if (['name', 'notes', 'duration'].includes(what) ? !parts.includes(what) : at === null || !parts.includes('levels') || !truthLevels || at >= truthLevels.length) {
      return plain(['name', 'notes', 'duration'].includes(what) || at !== null ? "That part of the status isn't kept from the party." : 'Which part of the status?');
    }
    const was = (t.shown ?? []) as string[];
    if (was.includes(what) === showing) return copy(st);
    const shown = showing ? [...was, what] : was.filter((p) => p !== what);
    changeRow('status_hidden_parts', t, { shown }, tag);
    const patch: Row = {};
    if (what === 'name') patch.name = showing ? t.name : t.players_name;
    else if (what === 'notes') patch.note = showing ? t.note : null;
    else if (what === 'duration') {
      const sec = tables.status_secrets.find((x) => x.id === st.id);
      if (showing && st.secret && sec) Object.assign(patch, { ends_at: sec.ends_at, total_seconds: sec.total_seconds, unit: sec.unit, length_figures: sec.length_figures ?? null, secret: false });
      else if (!showing && !st.secret && st.ends_at !== null) {
        const back = { ends_at: st.ends_at, total_seconds: st.total_seconds ?? Math.max(Number(st.ends_at) - Number(st.started_at), 1), unit: st.unit, length_figures: st.length_figures ?? null };
        if (sec) changeRow('status_secrets', sec, back, tag);
        else {
          const row = { id: st.id, campaign_id: st.campaign_id, ...back, version: 1 };
          endAtDawn(tables, row);
          tables.status_secrets.push(row);
          log('status_secrets', null, structuredClone(row), tag);
        }
        Object.assign(patch, { ends_at: null, total_seconds: null, unit: null, length_figures: null, secret: true });
      }
    } else patch.levels = truthLevels!.map((l, i) => (!parts.includes('levels') || shown.includes(`level:${i}`) ? l : {}));
    const allShown = parts.every((p) => (p === 'levels' ? (truthLevels ?? []).every((_, i) => shown.includes(`level:${i}`)) : shown.includes(p)));
    changeRow('character_statuses', st, { ...patch, condition_id: allShown ? t.condition_id : null }, tag);
    return copy(st);
  };
  // Like private.gm_alone_ends (#1273): a status whose secret condition still hides a part is the GM's alone to end.
  // mirrors: private.gm_alone_ends from 20270102001130_db_1273_secret_status_end_and_reminder_table.sql
  const gmAloneEnds = (st: Row) => st.condition_id === null && !isGmOf(st.campaign_id) && tables.status_hidden_parts.some((h) => h.id === st.id);
  const statusRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    add_status: (args, tag) => {
      const done = requestTargets('character_statuses', tag);
      // pp-26 (20261206010000): a repeat returns what the first call put on, not the status it ended.
      if (done.length > 0) return { data: tables.character_statuses.filter((st) => done.includes(st.id) && st.id !== args.end_status).map((st) => ({ ...st })), error: null };
      const actors = Array.isArray(args.actors) ? args.actors : [];
      const name = String(args.status_name ?? '').trim();
      if (actors.length === 0) return plain('Who has it?');
      if (name.length < 1 || name.length > 80) return plain('Give the status a name of up to 80 characters.');
      const timer = args.timer_seconds === null || args.timer_seconds === undefined ? null : Number(args.timer_seconds);
      const hidden = args.secret === true && timer !== null;
      const source = String(args.source ?? 'typed');
      // C1 (20261101140000_m5b_g1_status_gm_only.sql): only the GM gives a status.
      if (!isGmOf(args.campaign)) return refused('Only the GM gives a status.');
      let condition: string | null = typeof args.condition_id === 'string' && args.condition_id.trim() ? args.condition_id.trim() : null;
      const levels = Array.isArray(args.levels) ? (args.levels as Row[]).map((l) => ({ id: String(l.id ?? l.name), name: String(l.name ?? '').trim() })) : null;
      const now = clockNow(args.campaign);
      // pp-26: the caster (a character of this campaign), the length's figures (only with a timer; a secret length's
      // in the GM's table) and a running status ended in the same request, after the new one is on.
      const caster = typeof args.caster === 'string' ? args.caster : null;
      if (caster && !tables.actors.some((a) => a.id === caster && a.campaign_id === args.campaign)) return plain('Whose is it? Pick a character in this campaign.');
      const figuresIn = args.length_figures as Row | null | undefined;
      const figureKeys = ['level', 'spellLevel', 'roll'];
      if (figuresIn !== null && figuresIn !== undefined) {
        const bad = typeof figuresIn !== 'object' || Array.isArray(figuresIn) || Object.entries(figuresIn).some(([k, v]) => !figureKeys.includes(k) || typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 9999);
        if (bad) return plain("The length's figures are whole numbers from 1 to 9999.");
      }
      const figures = figuresIn && Object.keys(figuresIn).length > 0 ? figuresIn : null;
      if (figures && timer === null) return plain('Only a timed status keeps the figures of its length.');
      const ending = typeof args.end_status === 'string' ? tables.character_statuses.find((st) => st.id === args.end_status && st.campaign_id === args.campaign) : undefined;
      if (typeof args.end_status === 'string' && !ending) return refused("You don't have permission to do that.");
      if (ending && (ending.undone || ending.ended_at !== null)) return plain('That status has already ended.');
      // Like the database (…_kpg_review_secret_fixes.sql, …_kpg_rest_by_name.sql): a status from the conditions is
      // refused when it finds no one condition of the campaign's packs (by its id, or the one entry of a pack whose
      // `replaces` lists it; an old id two entries of a pack claim finds neither). A rest (Push on, the Next turn's
      // rest) naming an id no condition has or claims goes on by its name, with no condition id; one some condition
      // claims that still finds no one entry is refused (driver's rule, 12 Dec 2026).
      const packsIn = new Set(tables.campaign_packs.filter((cp) => cp.campaign_id === args.campaign).map((cp) => cp.pack_id));
      // `replaces` read from the whole entry, each old id trimmed, as private.replaces_of (`replacesOf`).
      const claimants = (id: string) =>
        tables.library_entries.filter((e) => packsIn.has(e.pack_id) && e.kind === 'condition' && (e.pack_entry_id === id || replacesOf(tables, e).includes(id)));
      const finds = (id: string) => {
        const all = claimants(id);
        if (all.some((e) => e.pack_entry_id === id)) return true;
        const perPack = new Map<unknown, Set<unknown>>();
        for (const e of all) perPack.set(e.pack_id, (perPack.get(e.pack_id) ?? new Set()).add(e.pack_entry_id));
        return [...perPack.values()].some((ids) => ids.size === 1);
      };
      if (source === 'condition' && !(condition && finds(condition))) {
        return plain("That condition isn't in this campaign's setting rules. Read the setting again and pick it there.");
      }
      if (source === 'rest' && condition && !finds(condition)) {
        if (claimants(condition).length > 0) return plain("More than one condition in this campaign's setting rules answers to that one. Read the setting again and pick it there.");
        condition = null;
      }
      // Like the database (KG-2, …_kg2_968_secret_statuses.sql): a condition whose winning entry keeps a part secret is
      // put on from the GM's own read of it; the row keeps only what players may read, the truth goes to
      // status_hidden_parts, and a secret length is a secret timer.
      const secretOf = condition ? secretConditionIn(args.campaign, condition) : null;
      // A length until a rest that is the GM's alone is not written on the row (20261227000037_scene_review_table_and_rest_kept.sql).
      const restTold = args.until_rest === true && args.secret !== true && !secretOf?.parts.includes('duration') && !(condition && conditionWholeIn(args.campaign, condition)?.durationHidden === true);
      if (secretOf && secretOf.parts.includes('name') && !secretOf.playersName) return plain("This condition's name is secret and its pack gives no name for players.");
      const truthOf = (st: Row) => tables.status_hidden_parts.find((h) => h.id === st.id);
      const touched: Row[] = [];
      for (const who of actors) {
        if (!mayPlayActor(args.campaign, who)) return refused("You don't have permission to do that.");
        const found = tables.character_statuses.find(
          (st) =>
            st.actor_id === who && st.ended_at === null && !st.undone && st !== ending &&
            (condition
              ? st.condition_id === condition || truthOf(st)?.condition_id === condition
              : st.condition_id === null && !truthOf(st) && String(st.name).toLowerCase() === name.toLowerCase()),
        );
        if (found) {
          if (found.stacking && Number(found.stacks) < 99) changeRow('character_statuses', found, { stacks: Number(found.stacks) + 1 }, tag);
          else if (Array.isArray(found.levels) && Number(found.level ?? 0) < found.levels.length - 1) changeRow('character_statuses', found, { level: Number(found.level ?? 0) + 1 }, tag);
          touched.push(found);
          continue;
        }
        const secretly = (secretOf ? hidden || (secretOf.parts.includes('duration') && timer !== null) : hidden);
        const row: Row = {
          id: newId('status'), campaign_id: args.campaign, actor_id: who, name, condition_id: condition, icon: args.icon ?? null, stacks: 1, stacking: args.stacking === true,
          levels, level: levels ? 0 : null, source, note: args.note ?? null, started_at: now, ends_at: timer !== null && !secretly ? now + timer : null,
          total_seconds: secretly ? null : timer, unit: timer !== null && !secretly ? (args.timer_unit ?? null) : null, secret: secretly, until_rest: restTold, ended_at: null, end_reason: null,
          caster_id: caster, length_figures: secretly ? null : figures, ended_for: null,
          undone: false, version: 1, created_at: new Date().toISOString(),
        };
        if (secretOf) {
          Object.assign(row, {
            name: secretOf.playersName,
            condition_id: null,
            icon: secretOf.icon,
            tone: secretOf.tone,
            stacking: secretOf.stacks,
            levels: secretOf.levels && secretOf.parts.includes('levels') ? secretOf.levels.map(() => ({})) : secretOf.levels,
            level: secretOf.levels ? 0 : null,
            note: secretOf.parts.includes('notes') ? null : secretOf.note,
          });
          tables.status_hidden_parts.push({
            id: row.id, campaign_id: args.campaign, condition_id: condition, name: secretOf.name, note: secretOf.note, levels: secretOf.levels,
            players_name: secretOf.playersName, parts: secretOf.parts, shown: [], version: 1,
          });
        }
        endAtDawn(tables, row);
        Object.assign(row, statusWords(row, null));
        tables.character_statuses.push(row);
        log('character_statuses', null, structuredClone(row), tag);
        if (secretly) {
          const kept: Row = { id: row.id, campaign_id: args.campaign, ends_at: now + timer!, total_seconds: timer, unit: args.timer_unit ?? null, length_figures: figures, version: 1 };
          endAtDawn(tables, kept);
          tables.status_secrets.push(kept);
        }
        touched.push(row);
      }
      if (ending) changeRow('character_statuses', ending, { ended_at: now, end_reason: 'removed', ended_for: touched[0]?.id ?? null }, tag);
      return { data: touched.map((st) => ({ ...st })), error: null };
    },
    remove_status: (args, tag) => {
      const row = tables.character_statuses.find((st) => st.id === args.status);
      if (!row || !mayPlayActor(row.campaign_id, row.actor_id)) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.undone || row.ended_at !== null) return plain('That status has already ended.');
      if (gmAloneEnds(row)) return refused("You don't have permission to do that.");
      if (isStale(row, args.seen_version)) return staleResult;
      changeRow('character_statuses', row, { ended_at: clockNow(row.campaign_id), end_reason: 'removed' }, tag);
      return copy(row);
    },
    step_status: (args, tag) => {
      const row = tables.character_statuses.find((st) => st.id === args.status);
      if (!row || !mayPlayActor(row.campaign_id, row.actor_id)) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.undone || row.ended_at !== null) return plain('That status has already ended.');
      if (!Array.isArray(row.levels)) return plain('That status has no levels.');
      const levels = row.levels as Row[];
      const at = Number(row.level ?? 0);
      if (args.step === -1 && at <= 0 && gmAloneEnds(row)) return refused("You don't have permission to do that.");
      if (isStale(row, args.seen_version)) return staleResult;
      if (args.step === 1 && at >= levels.length - 1) return plain(`It's at its last level already: ${String(levels[levels.length - 1]!.name ?? row.name)}.`);
      if (args.step === -1 && at <= 0) changeRow('character_statuses', row, { ended_at: clockNow(row.campaign_id), end_reason: 'stepped' }, tag);
      else changeRow('character_statuses', row, { level: at + Number(args.step) }, tag);
      return copy(row);
    },
    // As supabase/migrations/20261108120000_m5b_status_time.sql: the GM's only; a secret timer is set in status_secrets.
    set_status_time: (args, tag) => {
      const row = tables.character_statuses.find((st) => st.id === args.status);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.undone || row.ended_at !== null) return plain('That status has already ended.');
      const left = Number(args.seconds_left);
      if (!Number.isInteger(left) || left < 1) return plain('It needs some time left. To end it, use End it now.');
      if (isStale(row, args.seen_version)) return staleResult;
      const now = clockNow(row.campaign_id);
      const secret = row.secret ? tables.status_secrets.find((x) => x.id === row.id) : undefined;
      const timed = secret ?? (row.ends_at !== null ? row : undefined);
      if (!timed) return plain('That status has no timer.');
      changeRow(secret ? 'status_secrets' : 'character_statuses', timed, { ends_at: now + left, total_seconds: Math.max(Number(timed.total_seconds ?? left), left) }, tag);
      return copy(row);
    },
    // MP-1, as public.set_patron_standing (…_mp1_989_patron_standing.sql): the GM sets a character's whole standing; a
    // missing row is made favoured with nothing on a line of its own, so the change is an update and undoes.
    set_patron_standing: (args, tag) => {
      const actor = tables.actors.find((a) => a.id === args.actor);
      if (!actor || !isGmOf(actor.campaign_id)) return refused("You don't have permission to do that.");
      if (typeof args.favoured !== 'boolean') return plain('Favoured or not?');
      const words = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
      let row = tables.patron_standings.find((s) => s.actor_id === actor.id);
      if (row && repeated(tag, actor.id)) return copy(row);
      if (!row) {
        row = { actor_id: actor.id, campaign_id: actor.campaign_id, favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null };
        tables.patron_standings.push(row);
        log('patron_standings', null, structuredClone(row), tag ? { ...tag, requestId: newId('request'), type: 'patron_standings.insert' } : tag);
      }
      changeRow(
        'patron_standings',
        row,
        {
          favoured: args.favoured,
          since: row.favoured !== args.favoured ? clockNow(actor.campaign_id) : row.since,
          rolls: typeof args.rolls === 'number' ? args.rolls : null,
          spells_a_day: Array.isArray(args.spells_a_day) ? args.spells_a_day : [],
          other: words(args.other),
          why: words(args.why),
          atone: words(args.atone),
        },
        tag,
      );
      return copy(row);
    },
    // KG-5, as private.set_status_part (…_kg2_968_secret_statuses.sql): the GM shows or hides one secret part.
    // mirrors: private.set_status_part from 20261211080000_kg2_968_secret_statuses.sql
    show_status_part: (args, tag) => setStatusPart(args, tag, true),
    hide_status_part: (args, tag) => setStatusPart(args, tag, false),
    choose_rest: (args, tag) => {
      withRestRows();
      const done = requestTargets('character_rests', tag);
      if (done.length > 0) return { data: tables.character_rests.filter((r) => done.includes(r.id)).map((r) => ({ ...r })), error: null };
      const actors = Array.isArray(args.actors) ? args.actors : [];
      const campaign = tables.actors.find((a) => a.id === actors[0])?.campaign_id;
      if (!campaign) return refused("You don't have permission to do that.");
      if (!tables.expeditions.some((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)) return plain('Resting counts during an expedition. Start one first.');
      const touched: Row[] = [];
      for (const who of actors) {
        if (!mayPlayActor(campaign, who)) return refused("You don't have permission to do that.");
        const row = tables.character_rests.find((r) => r.actor_id === who)!;
        if ((row.chosen_at !== null) !== (args.resting === true)) changeRow('character_rests', row, { chosen_at: args.resting === true ? clockNow(campaign) : null }, tag);
        touched.push(row);
      }
      return { data: touched.map((r) => ({ ...r })), error: null };
    },
    answer_rest: (args, tag) => {
      withRestRows();
      const done = requestTargets('character_rests', tag);
      if (done.length > 0) return { data: tables.character_rests.filter((r) => done.includes(r.id)).map((r) => ({ ...r })), error: null };
      const actors = Array.isArray(args.actors) ? args.actors : [];
      const answer = String(args.answer ?? '');
      if (actors.length === 0 || !['rest', 'push', 'wait'].includes(answer)) return plain('Who rests?');
      const campaign = tables.actors.find((a) => a.id === actors[0])?.campaign_id;
      if (!campaign) return refused("You don't have permission to do that.");
      if (!tables.expeditions.some((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)) return plain('Resting counts during an expedition. Start one first.');
      const now = clockNow(campaign);
      const touched: Row[] = [];
      for (const who of actors) {
        if (!mayPlayActor(campaign, who)) return refused("You don't have permission to do that.");
        const row = tables.character_rests.find((r) => r.actor_id === who)!;
        const change = (answer === 'rest' && row.chosen_at === null) || (answer === 'push' && row.pushing_at === null) || (answer === 'wait' && (row.chosen_at !== null || row.pushing_at !== null));
        if (change) changeRow('character_rests', row, { chosen_at: answer === 'rest' ? now : null, pushing_at: answer === 'push' ? now : null }, tag);
        touched.push(row);
      }
      return { data: touched.map((r) => ({ ...r })), error: null };
    },
    // The group's one answer (M6 of the Scene build, #1662): the caller's player, or the GM, for everyone in play in it.
    // mirrors: public.answer_group_rest from 20270102001990_town_middle_repairs.sql
    answer_group_rest: ({ campaign, group_no, answer }, tag) => {
      withRestRows();
      const done = requestTargets('character_rests', tag);
      if (done.length > 0) return restsAgain(done, (r) => isGmOf(r.campaign_id) || inMyGroup(r.campaign_id, Number(group_no)));
      const group = Number(group_no);
      if (!isGmOf(campaign) && !(me() !== null && isMemberOf(campaign) && callerOf(tables, campaign, group) === me())) return refused("You don't have permission to do that.");
      if (answer !== 'rest' && answer !== 'push') return plain('Rest, or push on?');
      if (!tables.expeditions.some((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)) return plain('Resting counts during an expedition. Start one first.');
      const mates = new Set(activeIn(campaign).filter((a) => groupNumberOf(a.id) === group && !staysBehind(tables, a.id)).map((a) => a.id));
      if (mates.size === 0) return plain('Nobody is in that group.');
      const now = clockNow(campaign);
      const changed = tables.character_rests.filter((r) => mates.has(r.actor_id) && (answer === 'rest' ? r.chosen_at : r.pushing_at) === null);
      for (const r of changed) changeRow('character_rests', r, { chosen_at: answer === 'rest' ? now : null, pushing_at: answer === 'push' ? now : null }, tag);
      return { data: changed.map((r) => ({ ...r })), error: null };
    },
    // mirrors: public.call_rest from 20270102001990_town_middle_repairs.sql
    call_rest: (args, tag) => {
      withRestRows();
      const done = requestTargets('character_rests', tag);
      if (done.length > 0) return restsAgain(done, (r) => mayPlayActor(r.campaign_id, args.actor));
      const caller = tables.actors.find((a) => a.id === args.actor && ((a.kind ?? 'pc') === 'pc' || a.kind === 'hireling'));
      if (!caller || !mayPlayActor(caller.campaign_id, caller.id)) return refused("You don't have permission to do that.");
      const campaign = caller.campaign_id;
      if (staysBehind(tables, caller.id) || !tables.expeditions.some((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)) return plain('Resting counts during an expedition. Start one first.');
      const now = clockNow(campaign);
      const groupOf = (id: unknown) => Number(tables.party_group_members.find((m) => m.actor_id === id)?.group_number ?? 1);
      const mates = tables.actors.filter(
        (a) => a.campaign_id === campaign && ((a.kind ?? 'pc') === 'pc' || a.kind === 'hireling') && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && groupOf(a.id) === groupOf(caller.id) && !staysBehind(tables, a.id),
      );
      const touched: Row[] = [];
      for (const mate of mates) {
        const row = tables.character_rests.find((r) => r.actor_id === mate.id);
        if (!row) continue;
        const mine = mate.id === caller.id;
        changeRow('character_rests', row, { called_at: now, called_by: caller.id, ...(mine ? { chosen_at: now, pushing_at: null } : {}) }, tag);
        touched.push(row);
      }
      return { data: touched.map((r) => ({ ...r })), error: null };
    },
  };
  const lightRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    light_light: (args, tag) => {
      const row = lightOf(args.actor);
      if (!row) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      const line = tables.inventory_lines.find((l) => l.id === args.line);
      if (!line || line.actor_id !== args.actor || (line.approval ?? 'approved') !== 'approved' || Number(line.qty) < 1) return plain("That light isn't in their pack any more.");
      if (row.lit_at !== null && row.line_id === args.line) return plain('That light is already lit.');
      if (line.needs_fuel === true || (row.lit_at === null && row.out_at !== null && row.line_id === args.line && row.fuel_item)) return plain('It burnt out. Refill it first.');
      if (isStale(row, args.seen_version)) return staleResult;
      const type = String(args.light_type).trim();
      // Like the database (…_m5_party_groups.sql): a holder burns on from the fuel kept on its line; the holder it
      // replaces keeps the fuel left in it. A torch too, since MG6 (…_magic_loop_cast_light.sql): a cast keeps its time there.
      const kept = typeof line.fuel_left_seconds === 'number' ? line.fuel_left_seconds : null;
      const burn = row.line_id === args.line && row.type_id === type && row.left_seconds !== null ? row.left_seconds : (kept ?? args.burn_seconds ?? null);
      keepHolderFuel(row, args.line, tag);
      if (typeof line.fuel_left_seconds === 'number') changeRow('inventory_lines', line, { fuel_left_seconds: null }, tag);
      changeRow('character_lights', row, {
        line_id: args.line, type_id: type, name: String(args.light_name).trim(), lit_at: clockNow(row.campaign_id), burn_seconds: burn,
        full_seconds: args.burn_seconds ?? null, warn_seconds: args.warn_seconds ?? null, left_seconds: null, consumed: args.consumed === true,
        fuel_item: trimmed(args.fuel_item), out_at: null, keep_lit: row.type_id === type ? row.keep_lit : false, spell_id: null, before_cast: null,
      }, tag);
      return copy(row);
    },
    douse_light: (args, tag) => {
      const row = lightOf(args.actor);
      if (!row) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.lit_at === null) return plain("That light isn't lit.");
      if (isStale(row, args.seen_version)) return staleResult;
      const left = row.burn_seconds === null ? null : Math.max(1, Number(row.lit_at) + Number(row.burn_seconds) - clockNow(row.campaign_id));
      changeRow('character_lights', row, { lit_at: null, left_seconds: left }, tag);
      return copy(row);
    },
    keep_light_lit: (args, tag) => {
      const row = lightOf(args.actor);
      if (!row) return refused("You don't have permission to do that.");
      if (isStale(row, args.seen_version)) return staleResult;
      if (row.keep_lit !== (args.keep === true)) changeRow('character_lights', row, { keep_lit: args.keep === true }, tag);
      return copy(row);
    },
    refill_light: (args, tag) => {
      const row = lightOf(args.actor);
      if (!row) return refused("You don't have permission to do that.");
      if (requestTargets('inventory_lines', tag).length > 0) return copy(row);
      if (!row.fuel_item || !row.line_id || row.full_seconds === null) return plain("That light doesn't take fuel.");
      if (!tables.inventory_lines.some((l) => l.id === row.line_id && l.actor_id === args.actor)) return plain("That light isn't in their pack any more.");
      const fuel = fuelLine(args.actor, row.fuel_item);
      if (!fuel) return plain("There's no fuel left in their pack.");
      if (isStale(row, args.seen_version)) return staleResult;
      spendOne(fuel, tag);
      const holder = tables.inventory_lines.find((l) => l.id === row.line_id);
      if (holder && (holder.needs_fuel === true || typeof holder.fuel_left_seconds === 'number')) changeRow('inventory_lines', holder, { needs_fuel: false, fuel_left_seconds: null }, tag);
      changeRow('character_lights', row, { lit_at: clockNow(row.campaign_id), burn_seconds: row.full_seconds, left_seconds: null, out_at: null }, tag);
      return copy(row);
    },
    refill_and_light: (args, tag) => {
      const row = lightOf(args.actor);
      if (!row) return refused("You don't have permission to do that.");
      if (requestTargets('inventory_lines', tag).length > 0) return copy(row);
      if (!trimmed(args.fuel_item) || !(Number(args.burn_seconds) >= 1)) return plain("That light doesn't take fuel.");
      const line = tables.inventory_lines.find((l) => l.id === args.line);
      if (!line || line.actor_id !== args.actor || (line.approval ?? 'approved') !== 'approved' || Number(line.qty) < 1) return plain("That light isn't in their pack any more.");
      if (row.lit_at !== null && row.line_id === args.line) return plain('That light is already lit.');
      const fuel = fuelLine(args.actor, trimmed(args.fuel_item));
      if (!fuel) return plain("There's no fuel left in their pack.");
      if (isStale(row, args.seen_version)) return staleResult;
      spendOne(fuel, tag);
      keepHolderFuel(row, args.line, tag);
      if (line.needs_fuel === true || typeof line.fuel_left_seconds === 'number') changeRow('inventory_lines', line, { needs_fuel: false, fuel_left_seconds: null }, tag);
      const type = String(args.light_type).trim();
      changeRow('character_lights', row, {
        line_id: args.line, type_id: type, name: String(args.light_name).trim(), lit_at: clockNow(row.campaign_id), burn_seconds: args.burn_seconds,
        full_seconds: args.burn_seconds, warn_seconds: args.warn_seconds ?? null, left_seconds: null, consumed: false,
        fuel_item: trimmed(args.fuel_item), out_at: null, keep_lit: row.type_id === type ? row.keep_lit : false,
      }, tag);
      return copy(row);
    },
  };
  // Like the database (…_k22_tell.sql; K2 brings it, as the stub here promised): the GM's tell and his edit of what
  // players see. The fact list is the app's own (hiddenFacts, the database's twin); the told facts come from the entry.
  const entryOfLine = (l: Row): Row | undefined =>
    tables.library_entries.find((e) => e.kind === 'item' && e.pack_id === l.source_pack_id && e.pack_entry_id === l.source_entry_id);
  const singularOf = (campaign: unknown, category: string): string => {
    const packs = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0));
    for (const cp of packs) {
      for (const r of tables.library_entries.filter((e) => e.kind === 'rulesSet' && e.pack_id === cp.pack_id)) {
        const cats = (r.data as Row).itemCategories;
        const c = Array.isArray(cats) ? (cats as Row[]).find((x) => x?.id === category) : undefined;
        const said = String(c?.singular ?? '').trim() || String(c?.name ?? '').trim();
        if (said) return said;
      }
    }
    const tidy = category.replace(/[-_]+/g, ' ').trim();
    return tidy ? `${tidy.charAt(0).toUpperCase()}${tidy.slice(1)}` : 'Item';
  };
  // Like private.face_category, private.line_true_category and private.shown_category (MG-4 ⚑ 1, #1034;
  // …_pack10b_1034_1033_category_and_sent_back_word.sql): while "magic" is hidden a line carries its category's face
  // ("magic-ring" → "ring"); its true category is its entry's when the line carries that category's face.
  // A line whose entry is gone, or is in another category now, reads the category kept for it (#1550).
  // mirrors: private.face_category from 20270102001380_batch1_2669_1636_unidentified_items.sql
  // mirrors: private.line_true_category from 20270102001380_batch1_2669_1636_unidentified_items.sql
  // mirrors: private.shown_category from 20270102001380_batch1_2669_1636_unidentified_items.sql
  // Send back's words (MG-3 #1033, B1; private.sent_back_words): kept apart from the line and its log lines.
  const sentBackWords: { event_id: unknown; campaign_id: unknown; owner_user_id: unknown; word: string }[] = [];
  const wholeOfEntry = (entry: Row | undefined): Row | null =>
    entry ? { ...((entry.data as Row) ?? {}), ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined) ?? {}) } : null;
  const trueCategoryOf = (l: Row): string => {
    const own = String(l.category ?? '');
    const theirs = wholeOfEntry(entryOfLine(l))?.category;
    const entryCategory = typeof theirs === 'string' ? theirs.slice(0, 60) : null;
    const details = isObject(l.item_data) ? l.item_data : {};
    const wearsFaceOf = (category: string) => faceCategory(category) === own || faceCategory(category, details) === own;
    if (entryCategory !== null && (entryCategory === own || wearsFaceOf(entryCategory))) return entryCategory;
    return keptTrueCategories(tables).find((k) => k.pack_id === l.source_pack_id && k.pack_entry_id === l.source_entry_id && k.category !== own && wearsFaceOf(k.category))?.category ?? own;
  };
  const lineFacts = (line: Row, whole: Row | null) =>
    hiddenFacts(
      { identified: line.identified !== false, revealedFields: (line.revealed_fields as string[] | undefined) ?? [], details: (line.item_data as Row) ?? {}, chargesHidden: line.charges_hidden === true, category: String(line.category) },
      whole,
    ).map((f) => f.id as string);
  /** The category the line's copy carries after a change (column and copy alike): the face's while "magic" stays hidden. */
  const shownCategory = (data: Row, trueCategory: string, left: string[]): string => {
    const category = left.includes('magic') ? faceCategory(trueCategory, data) : trueCategory;
    if ('category' in data) data.category = category;
    return category;
  };
  /** Like private.gm_scene_part_recharging (…_fix_2047_face_parts.sql): an unidentified line's `recharge` is read from its entry (not one the pack keeps the GM's), else from what the GM keeps. */
  const rechargingLines = (campaign: unknown): Row[] =>
    (tables.inventory_lines as Row[])
      .filter((l) => l.campaign_id === campaign)
      .flatMap((l) => {
        const data = (l.item_data as Row | null) ?? {};
        if (isObject(data.recharge)) return [l];
        if (l.identified !== false) return [];
        const entry = entryOfLine(l);
        const kept = tables.inventory_line_secrets.find((s) => s.id === l.id)?.kept;
        const recharge = (entry ? visiblePart(wholeOfEntry(entry) ?? {}) : undefined)?.recharge ?? (isObject(kept) ? kept.recharge : undefined);
        return isObject(recharge) ? [{ ...l, item_data: { ...data, recharge } }] : [];
      });
  // #2157: a power or an ability is found on the line by its plain words (the line's copy holds no mark a player can't open).
  const plainJson = (value: unknown) => JSON.stringify(playerLinkMarks(value, []));
  const k22Rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    tell_item: (args, tag) => {
      const l = tables.inventory_lines.find((x) => x.id === args.line);
      if (!l || !isGmOf(l.campaign_id)) return refused("You don't have permission to do that.");
      if (isStale(l, args.seen_version)) return staleResult;
      const entry = entryOfLine(l);
      const whole = entry ? { ...(entry.data as Row), ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined) ?? {}) } : null;
      const facts = (line: Row) =>
        hiddenFacts(
          { identified: line.identified !== false, revealedFields: (line.revealed_fields as string[] | undefined) ?? [], details: (line.item_data as Row) ?? {}, chargesHidden: line.charges_hidden === true, category: String(line.category) },
          whole,
        ).map((f) => f.id as string);
      const hidden = facts(l);
      const asked = Array.isArray(args.facts) ? (args.facts as string[]) : [];
      let told = asked.includes('everything') ? hidden : hidden.filter((h) => asked.includes(h));
      if (told.length === 0) return { data: 0, error: null };
      if (hidden.includes('magic') && !told.includes('magic')) told = ['magic', ...told];
      // …_fix_1995_face_charges.sql: where the setting shows charges, the true name tells the count too, set or not.
      const kept = tables.inventory_line_secrets.find((s) => s.id === l.id);
      const total = kept?.charges_total ?? null;
      const shownCharges = whole && isObject(visiblePart(whole).charges) ? (whole.charges as Row) : null;
      const chargesOpen = shownCharges !== null && !chargesHiddenIn(tables, l.campaign_id);
      if (chargesOpen && told.includes('name') && hidden.includes('charges') && !told.includes('charges')) told = [...told, 'charges'];
      const data: Row = { ...((l.item_data as Row) ?? {}) };
      const patch: Row = {};
      if (told.includes('name')) {
        if (!entry) return raised("Its setting rules are gone, so its name can't be told.");
        Object.assign(patch, { name: entry.name, identified: true });
        // pp-3 (…_pp1_value_off_face.sql): the value comes with the name, unless the pack keeps it GM-only.
        const gmOnly = Array.isArray(whole?.gmOnly) ? (whole.gmOnly as unknown[]) : [];
        if (whole && whole.value != null && !gmOnly.includes('value')) data.value = whole.value;
      }
      if (told.includes('bonus') && whole) {
        if ('bonus' in whole) data.bonus = whole.bonus;
        for (const block of ['weapon', 'armour']) {
          const part = whole[block] as Row | undefined;
          const picked = part ? Object.fromEntries(['magicBonus', 'bonusVs'].filter((k) => k in part).map((k) => [k, part[k]])) : {};
          // …_fix_2208_old_bonus.sql: a figure from before the setting split the bonus out of it becomes the plain one.
          const mine = isObject(data[block]) ? data[block] : {};
          const plain = part ? Object.fromEntries(figuresWithBonus(block, mine, part).map((k) => [k, part[k]])) : {};
          if (Object.keys(picked).length > 0) data[block] = { ...mine, ...plain, ...picked };
        }
      }
      if (told.includes('cursed') && whole && 'cursed' in whole) data.cursed = whole.cursed;
      if (told.some((t) => t.startsWith('power:')) && whole && Array.isArray(whole.properties)) {
        const own = Array.isArray(data.properties) ? (data.properties as unknown[]).map(plainJson) : [];
        data.properties = (whole.properties as unknown[]).filter((p, i) => told.includes(`power:${i}`) || own.includes(plainJson(p)));
      }
      // …_rc10a_988_item_abilities_hidden.sql (RC-10a): a told ability with uses is laid on the line, and only that one.
      if (told.some((t) => t.startsWith('ability:')) && whole && Array.isArray(whole.abilities)) {
        const own = Array.isArray(data.abilities) ? (data.abilities as unknown[]).map(plainJson) : [];
        data.abilities = (whole.abilities as unknown[]).filter((a, i) => told.includes(`ability:${i}`) || own.includes(plainJson(a)));
      }
      for (const t of told.filter((x) => x.startsWith('fields.'))) data.fields = { ...((data.fields as Row) ?? {}), [t.slice(7)]: (whole?.fields as Row)[t.slice(7)] };
      if (told.includes('charges')) {
        if (total === null && !chargesOpen) return raised('Set its charges first, then tell them.');
        Object.assign(patch, { charges_hidden: false, charges_left: total === null ? null : Math.max(0, Number(total) - Number(l.charges_used ?? 0)), spent_shown: false });
      }
      // …_fix_1995_face_charges.sql: a tell of the charges, or of the true name, brings the entry's charges back whole;
      // where the pack keeps them the GM's, a tell of the charges brings the count's unit alone.
      const wholeCharges = whole?.charges;
      if (shownCharges) {
        if (told.includes('charges') || told.includes('name')) data.charges = shownCharges;
      } else if (isObject(wholeCharges) && told.includes('charges')) {
        const unit = Object.fromEntries(['unit', 'units'].filter((k) => wholeCharges[k] != null).map((k) => [k, wholeCharges[k]]));
        if (Object.keys(unit).length > 0) data.charges = { ...(isObject(data.charges) ? data.charges : {}), ...unit };
      } else if (!isObject(wholeCharges) && isObject(kept?.charges) && (told.includes('charges') || told.includes('name'))) {
        // An entry that is gone, or has no charges any more: the line's own, kept for the GM, come back.
        data.charges = kept.charges;
      }
      // …_fix_2047_face_parts.sql: how it recharges comes the same way, unless the pack keeps it the GM's.
      if (whole && 'recharge' in visiblePart(whole) && (told.includes('charges') || told.includes('name'))) data.recharge = whole.recharge;
      // An entry that is gone: what the GM kept of it.
      if (!whole && isObject(kept?.kept) && kept.kept.recharge !== undefined && told.includes('charges')) data.recharge = kept.kept.recharge;
      const revealed = [...((l.revealed_fields as string[] | undefined) ?? []), ...told.filter((t) => !((l.revealed_fields as string[] | undefined) ?? []).includes(t))];
      const after = { ...l, ...patch, item_data: data, revealed_fields: revealed };
      const left = facts(after);
      if (left.length === 0 && whole) for (const key of ['description', 'source']) if (key in whole) data[key] = whole[key];
      // …_fix_2047_face_parts.sql: and every other part its face left out.
      const wasFace = l.identified === false || ((l.revealed_fields as string[] | undefined) ?? []).includes('name');
      if (left.length === 0 && whole && wasFace) Object.assign(data, lateParts(whole));
      // MG-4 ⚑ 1 (#1034): the true category once "magic" is told; the face's while it stays hidden.
      const category = shownCategory(data, trueCategoryOf(l), left);
      // Like private.guard_conditions (#2229): the modifiers its entry brings become its conditions.
      const line: Row = { ...l, item_data: data };
      modifiersMoved(tables, line, { told: true });
      changeRow('inventory_lines', l, { ...patch, category, item_data: line.item_data, conditions: marksOn(line), revealed_fields: revealed }, tag);
      return { data: told.length, error: null };
    },
    edit_item_look: (args, tag) => {
      const l = tables.inventory_lines.find((x) => x.id === args.line);
      if (!l || !isGmOf(l.campaign_id)) return refused("You don't have permission to do that.");
      if (isStale(l, args.seen_version)) return staleResult;
      const appears = String(args.appears_as ?? '').trim().slice(0, 200);
      const noticed = String(args.noticed ?? '').trim().slice(0, 2000);
      // …_pack10b_fix3_1034_face_word_and_hidden_lines.sql: with no "appears as", the word of the category the line shows.
      changeRow('inventory_lines', l, { appears_as: appears, noticed, ...(l.identified === false ? { name: appears || singularOf(l.campaign_id, String(l.category ?? '')) } : {}) }, tag);
      return { data: null, error: null };
    },
    // Like public.untell_item (MG-1, B3; MG-1b, B5; newest body …_fix_1995_face_charges.sql), in short: the GM takes told facts
    // off the line ("everything": every told one; "magic": only the spark), and what each tell laid on the copy comes off it again (the
    // stand-in has no item face, so a key comes off unless the entry's visible part holds it). Not told: nothing changes.
    untell_item: (args, tag) => {
      const l = tables.inventory_lines.find((x) => x.id === args.line);
      if (!l || !isGmOf(l.campaign_id)) return refused("You don't have permission to do that.");
      if (isStale(l, args.seen_version)) return staleResult;
      const asked = Array.isArray(args.facts) ? (args.facts as string[]) : [];
      const told = (l.revealed_fields as string[] | undefined) ?? [];
      const hiding = asked.includes('everything') ? [...told] : told.filter((f) => asked.some((a) => playerLinkText(a, []) === playerLinkText(f, [])));
      if (hiding.length === 0) return { data: 0, error: null };
      const entry = entryOfLine(l);
      if (!entry) return raised("Its setting rules are gone, so what was told can't be hidden again.");
      const visible = (entry.data as Row) ?? {};
      // …_fix_1995_face_charges.sql: where the setting shows charges, the count came with the true name, and goes with it.
      if (hiding.includes('name') && told.includes('charges') && !hiding.includes('charges') && isObject(visible.charges) && !chargesHiddenIn(tables, l.campaign_id)) hiding.push('charges');
      const data: Row = { ...((l.item_data as Row) ?? {}) };
      const back = (key: string) => (key in visible ? (data[key] = visible[key]) : delete data[key]);
      const patch: Row = {};
      const trueCategory = trueCategoryOf(l);
      if (hiding.includes('name')) {
        Object.assign(patch, { identified: false, name: String(l.appears_as ?? '') || singularOf(l.campaign_id, trueCategory) });
        ['unitName', 'pluralName', 'value'].forEach(back);
      }
      if (hiding.includes('bonus')) {
        back('bonus');
        for (const block of ['weapon', 'armour']) if (data[block] && typeof data[block] === 'object') data[block] = Object.fromEntries(Object.entries(data[block] as Row).filter(([k]) => !['magicBonus', 'bonusVs'].includes(k)));
      }
      if (hiding.includes('cursed')) back('cursed');
      if (hiding.some((h) => h.startsWith('power:'))) back('properties');
      // …_pack10b_1066_hidden_facts_both_rules.sql: a hidden ability comes off the copy, and only that one (the entry's
      // visible part here may hold every ability, so `back` would lay them all on); the list goes once empty.
      if (hiding.some((h) => h.startsWith('ability:')) && Array.isArray(data.abilities)) {
        const whole: Row = { ...visible, ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined) ?? {}) };
        const all = Array.isArray(whole.abilities) ? (whole.abilities as unknown[]) : [];
        const gone = all.filter((_, i) => hiding.includes(`ability:${i}`)).map(plainJson);
        data.abilities = (data.abilities as unknown[]).filter((a) => !gone.includes(plainJson(a)));
        if ((data.abilities as unknown[]).length === 0) delete data.abilities;
      }
      for (const h of hiding.filter((x) => x.startsWith('fields.'))) if (isObject(data.fields)) data.fields = Object.fromEntries(Object.entries(data.fields).filter(([label]) => playerLinkText(label, []) !== playerLinkText(h.slice(7), [])));
      ['description', 'source', 'notes'].forEach(back);
      const revealedAfter = told.filter((f) => !hiding.includes(f));
      // …_fix_1995_face_charges.sql: the charges go once neither they nor the true name are told; the block stays, empty.
      // The count goes with them, and a count or a roll's words that only the line held are kept for the GM.
      const wasFace = l.identified === false || told.includes('name');
      const rechargeOff = 'recharge' in data && (hiding.includes('charges') || hiding.includes('name')) && !revealedAfter.includes('charges') && !revealedAfter.includes('name');
      const chargesOff = isObject(data.charges) && (hiding.includes('charges') || hiding.includes('name')) && !revealedAfter.includes('charges') && !revealedAfter.includes('name');
      if (chargesOff && !isObject(visible.charges) && !(wasFace && !isObject(wholeOfEntry(entry)?.charges))) delete data.charges;
      else if (chargesOff && wasFace) data.charges = {};
      // …_fix_2047_face_parts.sql: how it recharges goes the same way, on an item that started as its face.
      if (wasFace && rechargeOff) delete data.recharge;
      const rollOff = (chargesOff || rechargeOff) && (patch.identified ?? l.identified) === false;
      const countBack = hiding.includes('charges') || (chargesOff && rollOff && (l.charges_left ?? null) === null);
      // An entry with no charges any more: the line's own are kept for the GM, for a later tell.
      const ownCharges = chargesOff && rollOff && !isObject(wholeOfEntry(entry)?.charges) && Object.keys((l.item_data as Row).charges as Row).length > 0 ? (l.item_data as Row).charges : null;
      let kept = tables.inventory_line_secrets.find((s) => s.id === l.id);
      if (countBack) {
        const total = kept?.charges_total ?? l.charges_left ?? null;
        Object.assign(patch, { charges_hidden: true, charges_left: null, ...(l.charges_left != null ? { charges_used: Math.max(0, Number(total) - Number(l.charges_left)) } : {}) });
      }
      if (rollOff) {
        patch.last_roll = null;
        // private.hide_charge_roll: the roll itself becomes the GM's, found by its words.
        for (const r of tables.rolls) if (r.campaign_id === l.campaign_id && r.purpose === 'charges' && l.last_roll === `${String(r.expression)} → ${String(r.result)}`) r.gm_only = true;
      }
      if ((countBack && l.charges_left != null && kept?.charges_total == null) || (rollOff && l.last_roll != null) || ownCharges) {
        if (!kept) tables.inventory_line_secrets.push((kept = { id: l.id, campaign_id: l.campaign_id, charges_total: null, spent: false, last_roll: null }));
        changeRow('inventory_line_secrets', kept, {
          ...(countBack ? { charges_total: kept.charges_total ?? l.charges_left ?? null } : {}),
          ...(rollOff ? { last_roll: l.last_roll ?? kept.last_roll ?? null } : {}),
          ...(ownCharges ? { charges: kept.charges ?? ownCharges } : {}),
        }, tag);
      }
      // MG-4 ⚑ 1 (#1034): "magic" hidden again puts the face's category back.
      const left = lineFacts({ ...l, ...patch, item_data: data, revealed_fields: revealedAfter }, wholeOfEntry(entry));
      const category = shownCategory(data, trueCategory, left);
      // …_fix_2047_face_parts.sql: something hidden again (the shut spark not counted): every other part its face leaves out goes.
      if (wasFace && left.some((f) => f !== 'magic')) for (const key of Object.keys(lateParts(data))) delete data[key];
      // …_pack10b_fix3_1034_face_word_and_hidden_lines.sql: with no "appears as", the hidden name is the word of the
      // category the line shows after the hide (the face's while "magic" is hidden).
      if (hiding.includes('name') && !String(l.appears_as ?? '')) patch.name = singularOf(l.campaign_id, category);
      // Like private.guard_conditions (#2229): the modifiers its entry brought go with the parts its face leaves out.
      const conditions = wasFace && hiding.some((f) => f !== 'magic') ? modifiersHidden(l) : marksOn(l);
      changeRow('inventory_lines', l, { ...patch, category, item_data: data, conditions, revealed_fields: revealedAfter }, tag);
      return { data: hiding.length, error: null };
    },
    // Like public.recharging_lines (…_fix_2047_face_parts.sql): the GM's own read of the lines that recharge on a timer.
    recharging_lines: (args) => ({ data: isGmOf(args.campaign) ? structuredClone(rechargingLines(args.campaign)) : [], error: null }),
    // Like public.line_true_categories (MG-4 ⚑ 1, #1034): the GM's own read of the true category of each line whose copy
    // carries a face's category; anyone else gets no row.
    line_true_categories: (args) => {
      if (!isGmOf(args.campaign)) return { data: [], error: null };
      const rows = tables.inventory_lines
        .filter((l) => l.campaign_id === args.campaign && (l.identified === false || ((l.revealed_fields as string[] | undefined) ?? []).includes('name')))
        .map((l) => ({ line_id: l.id, category: trueCategoryOf(l), own: String(l.category ?? '') }))
        .filter((r) => r.category !== r.own)
        .map(({ line_id, category }) => ({ line_id, category }));
      return { data: rows, error: null };
    },
    // Like public.decline_item (MG-3 #1033, B1): the GM sends a line back in one step, logged as inventory.decline with its
    // full copy; a word (trimmed, at most 200 letters) is kept apart under that log line, never on the line; a retry of
    // the same request changes nothing twice.
    decline_item: (args, tag) => {
      const l = tables.inventory_lines.find((x) => x.id === args.line);
      if (!l) {
        const gone = tables.events.filter((e) => e.target_table === 'inventory_lines' && e.target_id === args.line && e.after === null);
        if (tag?.requestId && gone.some((e) => e.request_id === tag.requestId && e.actor_user_id === me())) return { data: null, error: null };
        return gone.length > 0 ? staleResult : refused("You don't have permission to do that.");
      }
      if (!isGmOf(l.campaign_id)) return refused("You don't have permission to do that.");
      if (isStale(l, args.seen_version)) return staleResult;
      const said = String(args.word ?? '').trim().slice(0, 200);
      tables.inventory_lines.splice(tables.inventory_lines.indexOf(l), 1);
      log('inventory_lines', structuredClone(l), null, { type: 'inventory.decline', level: 'simple', requestId: tag?.requestId ?? crypto.randomUUID(), ...(tag?.part !== undefined ? { part: tag.part } : {}) });
      if (said) {
        const event = tables.events[tables.events.length - 1]!;
        const owner = tables.actors.find((a) => a.id === l.actor_id && a.campaign_id === l.campaign_id)?.owner_user_id ?? null;
        sentBackWords.push({ event_id: event.id, campaign_id: l.campaign_id, owner_user_id: owner, word: said });
      }
      return { data: null, error: null };
    },
    // Like public.sent_back_words (B1): the words the reader may read (the line's owner, the GM), oldest first, leaving
    // out a decline that was undone.
    sent_back_words: (args) => {
      const undone = (id: unknown) =>
        tables.events.some((r) => r.reverts_event_id === id && !tables.events.some((rr) => rr.reverts_event_id === r.id));
      const rows = sentBackWords
        .filter((w) => w.campaign_id === args.campaign && (isGmOf(w.campaign_id) || (w.owner_user_id !== null && w.owner_user_id === me() && isMemberOf(w.campaign_id))) && !undone(w.event_id))
        .map((w) => ({ event_id: w.event_id, word: w.word }));
      return { data: rows, error: null };
    },
  };
  // Like the database (supabase/migrations/…_m5b_weather_roll.sql): today's weather. The weather tables the campaign's
  // rules sets name; the row a typed roll lands on (its result and tags); who may enter it; the first entry counts.
  // `readable`: those that the part of the rules sets that players read names (private.campaign_readable_weather_tables).
  const weatherTables = (campaign: unknown, readable = false): string[] => {
    const ids = new Set<string>();
    const tablesIn = (value: unknown) => {
      if (value && typeof value === 'object') for (const id of Object.values(value as Row)) if (typeof id === 'string') ids.add(id);
    };
    const scan = (rules: Row) => {
      tablesIn((rules.weather as Row | undefined)?.tables);
      const modes = (rules.exploration as Row | undefined)?.modes;
      for (const m of Array.isArray(modes) ? (modes as Row[]) : []) {
        tablesIn((m.weather as Row | undefined)?.tables);
        for (const s of Array.isArray(m.procedure) ? (m.procedure as Row[]) : []) {
          if (s.icon !== 'weather') continue;
          if (typeof s.tableId === 'string') ids.add(s.tableId);
          tablesIn(s.tableBySeason);
        }
      }
      for (const s of Array.isArray(rules.specialSeasons) ? (rules.specialSeasons as Row[]) : []) if (typeof s.weatherTableId === 'string') ids.add(s.weatherTableId);
    };
    for (const cp of tables.campaign_packs.filter((link) => link.campaign_id === campaign)) {
      for (const e of tables.library_entries.filter((x) => x.pack_id === cp.pack_id && x.kind === 'rulesSet')) {
        const data = { ...((e.data ?? {}) as Row), ...(readable ? {} : ((tables.library_entry_secrets.find((s) => s.id === e.id)?.data ?? {}) as Row)) };
        scan(data);
        if (data.byOption && typeof data.byOption === 'object') for (const o of Object.values(data.byOption as Row)) if (o && typeof o === 'object') scan(o as Row);
      }
    }
    return [...ids];
  };
  // Like private.settle_encounter (M5b step 2): a waiting card started or dismissed, once; refused from an old copy.
  const settleEncounter = (encounter: unknown, to: 'started' | 'dismissed', seen: unknown, tag: Tag): Result => {
    const row = tables.waiting_encounters.find((w) => w.id === encounter);
    if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
    if (row.undone) return plain('That encounter was undone.');
    if (row.state === to) return copy(row);
    if (row.state !== 'waiting') return plain(`That encounter was already ${String(row.state)}.`);
    if (isStale(row, seen)) return staleResult;
    changeRow('waiting_encounters', row, to === 'started' ? { state: to, started_at: new Date().toISOString() } : { state: to, dismissed_at: new Date().toISOString() }, tag);
    return copy(row);
  };
  // Like public.table_pins_now (M5b step g3): live pins made after the last session that ended (not undone).
  const pinsNow = (campaign: unknown): Row[] => {
    const ends = tables.sessions.filter((x) => x.campaign_id === campaign && !x.undone && x.ended_at).map((x) => Date.parse(String(x.ended_at)));
    const last = ends.length ? Math.max(...ends) : -Infinity;
    return tables.table_pins
      .filter((p) => p.campaign_id === campaign && !p.undone && p.unpinned_at === null && Date.parse(String(p.pinned_at)) > last)
      .sort((a, b) => String(a.pinned_at).localeCompare(String(b.pinned_at)));
  };
  const campaignTableEntry = (campaign: unknown, tableId: unknown): Row | null => {
    const links = tables.campaign_packs
      .filter((cp) => cp.campaign_id === campaign)
      .sort((a, b) => Number(tables.packs.find((p) => p.id === b.pack_id)?.kind === 'homebrew') - Number(tables.packs.find((p) => p.id === a.pack_id)?.kind === 'homebrew') || Number(b.priority ?? 0) - Number(a.priority ?? 0));
    for (const cp of links) {
      const e = tables.library_entries.find((x) => x.pack_id === cp.pack_id && x.kind === 'table' && x.pack_entry_id === tableId);
      if (e) return e;
    }
    return null;
  };
  const campaignTable = (campaign: unknown, tableId: unknown): Row | null => {
    const e = campaignTableEntry(campaign, tableId);
    return e && ((e.data ?? {}) as Row);
  };
  // A table by its library row's id, as a check's result and a reminder keep it: a row's id already, or gone, stays.
  // Here a row's id need not be shaped as a uuid, so a table row's own id passes too; no GM check: only the GM's functions ask it.
  // mirrors: private.table_row_id from 20261227000037_scene_review_table_and_rest_kept.sql
  const tableRowId = (campaign: unknown, tableId: unknown): string | null => {
    const asked = trimmed(tableId);
    const found = campaignTableEntry(campaign, asked);
    if (found) return String(found.id);
    return asked !== null && (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(asked) || tables.library_entries.some((e) => e.id === asked && e.kind === 'table')) ? asked : null;
  };
  const rangeOfSpec = (value: unknown): [number, number] | null => {
    const said = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
    let m = /^(\d+)$/.exec(said);
    if (m) return [Number(m[1]), Number(m[1])];
    m = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(said);
    if (m) return [Number(m[1]), Number(m[2])];
    m = /^(\d+)\s*\+$/.exec(said);
    return m ? [Number(m[1]), Number.MAX_SAFE_INTEGER] : null;
  };
  // The row's words with each link mark as its label, cut after that (#2072).
  // mirrors: private.weather_reading from 20270102000980_scene_2459_weather_icon.sql
  const weatherRead = (campaign: unknown, tableId: unknown, roll: unknown): { result: string; tags: string[]; icon: string | null } | string => {
    const said = String(roll ?? '').replace(/\s+/g, '');
    if (!said) return 'Type what the dice showed.';
    if (!weatherTables(campaign).includes(String(tableId))) return "That isn't one of the setting's weather tables.";
    const table = campaignTable(campaign, tableId);
    if (!table) return "That weather table isn't in the setting rules.";
    const n = /^\d{1,4}$/.test(said) ? Number(said) : null;
    for (const r of Array.isArray(table.rows) ? (table.rows as Row[]) : []) {
      let hit: boolean;
      if (n === null) hit = typeof r.key === 'string' && r.key.replace(/\s+/g, '').replace(/[\\|,]/g, '/') === said;
      else {
        const range = typeof r.min === 'number' ? ([r.min, typeof r.max === 'number' ? r.max : r.min] as [number, number]) : (rangeOfSpec(r.roll) ?? rangeOfSpec(r.level) ?? (String(r.key ?? '').includes('/') ? null : rangeOfSpec(r.key)));
        hit = !!range && n >= range[0] && n <= range[1];
      }
      const result = [r.result, r.value, Array.isArray(r.results) ? r.results[0] : undefined].map((v) => (typeof v === 'string' || typeof v === 'number' ? playerLinkText(String(v), []).trim() : '')).find(Boolean);
      if (hit && result) return { result: result.slice(0, 1000), tags: Array.isArray(r.tags) ? (r.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [], icon: weatherIconWord(r.icon) };
    }
    return `No row of the weather table has ${said}. Check the roll.`;
  };
  const weatherSteps = weatherStepsIn(tables, {
    me,
    isGm: isGmOf,
    rulesSets: (campaign) => rulesSetsOf(campaign),
    units: campaignUnits,
    clock: (campaign) => clockNow(campaign),
    ways: (campaign) => (groupRpcs.group_exploration!({ campaign }, null).data ?? []) as Row[],
  });
  // mirrors: private.weather_table_told from 20270102001540_weather_rolls_small_repair.sql
  const tableTold = (campaign: unknown, tableId: unknown): string => {
    const id = String(tableId).trim();
    return weatherTables(campaign, true).includes(id) ? id : '-';
  };
  const weatherRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    enter_weather: (args, tag) => {
      const made = madeBy('weather_rolls', tag);
      if (made) return copy(tables.weather_rolls.find((w) => w.id === made.target_id));
      if (!isMemberOf(args.campaign) || onlyWatches(args.campaign)) return refused("You don't have permission to do that.");
      // In a town (#2421): the GM, or a player with a character of their own in one.
      const trip = args.expedition ?? null;
      const mayHere = trip === null
        ? isGmOf(args.campaign) || tables.actors.some((a) => a.campaign_id === args.campaign && a.owner_user_id === me() && inTowns.isInTown(args.campaign, a.id))
        : tables.expeditions.some((x) => x.id === trip && x.campaign_id === args.campaign && x.ended_at === null && !x.undone);
      if (!mayHere) return plain('The weather is entered while an expedition is under way.');
      const settings = (tables.campaigns.find((c) => c.id === args.campaign)?.settings ?? {}) as Row;
      if (!isGmOf(args.campaign) && settings.weatherRolledBy === 'gm') return refused("You don't have permission to do that.");
      const step = weatherSteps.due(args.campaign, trip);
      const why = weatherSteps.refusal(args.campaign, trip, Number(args.period), step);
      if (why) return plain(why);
      const onTime = step?.period === Number(args.period);
      // As in the database (wl-1): a player names only a table of the readable rules.
      if (!isGmOf(args.campaign) && tableTold(args.campaign, args.table_id) === '-') return plain("That isn't one of the setting's weather tables.");
      const reading = weatherRead(args.campaign, args.table_id, args.roll);
      if (typeof reading === 'string') return plain(reading);
      const period = weatherSteps.number(args.campaign, trip, Number(args.period), onTime);
      if (tables.weather_rolls.some((w) => w.campaign_id === args.campaign && (w.expedition_id ?? null) === trip && w.period === period && !w.undone)) {
        return plain("Someone entered the weather first. It's on the card now.");
      }
      const row: Row = {
        id: newId('weather'),
        campaign_id: args.campaign,
        expedition_id: trip,
        period,
        starts_at: onTime ? step.startsAt : Number(args.starts_at),
        table_id: tableTold(args.campaign, args.table_id),
        roll: String(args.roll).replace(/\s+/g, ''),
        result: reading.result,
        tags: reading.tags,
        icon: reading.icon,
        entered_by: me(),
        entered_at: new Date().toISOString(),
        corrected_by: null,
        undone: false,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      tables.weather_rolls.push(row);
      log('weather_rolls', null, structuredClone(row), tag);
      return copy(row);
    },
    correct_weather: (args, tag) => {
      const row = tables.weather_rolls.find((w) => w.id === args.weather);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That weather was undone.');
      if (repeated(tag, row.id)) return copy(row);
      if (isStale(row, args.seen_version)) return staleResult;
      const reading = weatherRead(row.campaign_id, args.table_id, args.roll);
      if (typeof reading === 'string') return plain(reading);
      changeRow('weather_rolls', row, { table_id: tableTold(row.campaign_id, args.table_id), roll: String(args.roll).replace(/\s+/g, ''), result: reading.result, tags: reading.tags, icon: reading.icon, corrected_by: me(), updated_at: new Date().toISOString() }, tag);
      return copy(row);
    },
    // mirrors: public.weather_die from 20270102001540_weather_rolls_small_repair.sql
    weather_die: (args) => {
      if (!isMemberOf(args.campaign)) return refused("You don't have permission to do that.");
      if (!weatherTables(args.campaign, !isGmOf(args.campaign)).includes(String(args.table_id))) return { data: null, error: null };
      const table = campaignTable(args.campaign, args.table_id);
      const die = typeof table?.die === 'string' ? table.die : typeof table?.roll === 'string' ? table.roll : null;
      return { data: die, error: null };
    },
  };
  const setCampaignMode = (campaignId: unknown, mode: string, tag: Tag) => {
    const campaign = tables.campaigns.find((c) => c.id === campaignId);
    if (campaign && (campaign.mode ?? 'downtime') !== mode) {
      // Like the database (M5b step 6.0, sw-3): going into Downtime turns the town switches off, in the same change.
      changeRow('campaigns', campaign, mode === 'downtime' ? { mode, out_day: false, active_night: false } : { mode }, tag);
      if (mode === 'downtime') endSuggestions(campaignId, null, 'rested', tag);
      // Like the database (M5 step 6): going into Downtime reveals the check results so far (not logged).
      if (mode === 'downtime') openCheckResults(campaignId);
    }
  };
  const clockNow = (campaignId: unknown) => Number(tables.campaign_clocks.find((c) => c.campaign_id === campaignId)?.seconds ?? 0);
  const trimmed = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
  // Like private.start_travel_days (20261112100000_fix_travel_day_with_clock.sql): the days a move of the clock, or a
  // night's end that moves none (M13 of the Scene build), starts. A bad one is refused before anything is written.
  const badTravelDays = (days: unknown): Result | null => {
    const starts = Array.isArray(days) ? (days as Row[]) : [];
    const whole = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
    const bad = starts.some((d) => !d || typeof d !== 'object' || !whole(d.group) || !whole(d.day) || !whole(d.total) || !['foot', 'riding', 'cart'].includes(String(d.pace ?? 'foot')));
    return bad ? plain('A day, a budget and a pace are needed.') : null;
  };
  const startTravelDays = (campaign: unknown, days: unknown, tag: Tag): Result | null => {
    const bad = badTravelDays(days);
    if (bad) return bad;
    const dayTag = tag ? { ...tag, type: 'travel.dayStart', level: 'simple' } : tag;
    for (const d of tripOf(campaign) && Array.isArray(days) ? (days as Row[]) : []) {
      const found = travelRowOf(campaign, Number(d.group));
      // A group's first day is the travel card's to make; a day already started is left as it is.
      if (!found || Number(found.day) >= Number(d.day)) continue;
      // One change to the row (the day with yesterday's shortfall already paid), so the move's Undo can check it.
      const owed = found.pending_owed === null || found.pending_owed === undefined ? null : Number(found.pending_owed);
      const paid = Math.min(owed ?? 0, Number(d.total));
      const arrived = owed !== null && owed - paid <= 0;
      // Like the database (fm-1): the place being entered is read from the GM's part of the row.
      const secret = travelSecretOf(found);
      const name = secret.pending_place_name;
      const placeId = secret.pending_place_id;
      changeRow(
        'travel_groups',
        found,
        {
          day: d.day, total: d.total, pace: d.pace ?? 'foot', gm_per_day: d.gmPerDay ?? null, spent: paid, forced: 0,
          ...(arrived ? { terrain_id: found.pending_terrain_id, route_id: found.pending_route_id, ...noPending } : { pending_owed: owed === null ? null : owed - paid }),
        },
        dayTag,
      );
      // Like the database (20261114100000_fix_travel_day_arrival_secrets.sql): the GM's part is cleared with the arrival.
      if (arrived) changeRow('travel_group_secrets', secret, { pending_place_name: null, pending_place_id: null }, dayTag);
      if (arrived && placeId) goesToId(campaign, Number(d.group), placeId, dayTag);
      else if (arrived) goesTo(campaign, Number(d.group), name, dayTag);
    }
    return null;
  };
  const clockRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    // Like the database (supabase/migrations/…_m5_reminders.sql): the GM's reminders and check results.
    add_reminder: (args, tag) => {
      const made = madeBy('reminders', tag);
      if (made) return copy(tables.reminders.find((r) => r.id === made.target_id));
      if (!isGmOf(args.campaign)) return refused("You don't have permission to do that.");
      if (!trimmed(args.label)) return plain('Give the reminder a few words.');
      if (!Number.isInteger(Number(args.every_value)) || Number(args.every_value) < 1) return plain('How often: a whole number above 0.');
      const check = args.kind === 'check';
      const row: Row = {
        id: newId('reminder'),
        campaign_id: args.campaign,
        label: trimmed(args.label),
        kind: check ? 'check' : 'reminder',
        encounter_check: check && args.encounter_check === true,
        every_value: Number(args.every_value),
        every_unit: String(args.every_unit ?? 'turn').trim(),
        anchor: clockNow(args.campaign),
        active: true,
        is_public: args.is_public === true,
        chance: check && args.chance && typeof args.chance === 'object' ? args.chance : null,
        table_id: check ? tableRowId(args.campaign, args.table_id) : null,
        note: trimmed(args.note),
        created_by: me(),
        undone: false,
        version: 1,
        created_at: new Date(Date.UTC(2026, 9, 29) + createdOrder++).toISOString(),
      };
      tables.reminders.push(row);
      log('reminders', null, structuredClone(row), tag);
      return copy(row);
    },
    edit_reminder: ({ reminder, changes, seen_version }, tag) => {
      const row = tables.reminders.find((r) => r.id === reminder);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That reminder was undone.');
      if (repeated(tag, row.id)) return copy(row);
      if (isStale(row, seen_version)) return staleResult;
      const c = (changes ?? {}) as Row;
      const patch: Row = {};
      for (const key of ['label', 'kind', 'encounter_check', 'every_value', 'every_unit', 'is_public', 'chance', 'table_id', 'note', 'active']) if (key in c) patch[key] = c[key];
      // An edit that names no table keeps the one it holds when no pack in play has it, but on a reminder that players read (#2209).
      const held = (patch.is_public ?? row.is_public) === true ? null : row.table_id;
      patch.table_id = 'table_id' in patch ? tableRowId(row.campaign_id, patch.table_id) : (tableRowId(row.campaign_id, row.table_id) ?? held);
      if ('note' in patch) patch.note = trimmed(patch.note);
      const kind = (patch.kind ?? row.kind) === 'check' ? 'check' : 'reminder';
      if (kind !== 'check') Object.assign(patch, { encounter_check: false, chance: null, table_id: null });
      const restart =
        (patch.active === true && row.active === false) ||
        ('every_value' in patch && patch.every_value !== row.every_value) ||
        ('every_unit' in patch && patch.every_unit !== row.every_unit);
      if (restart) patch.anchor = clockNow(row.campaign_id);
      changeRow('reminders', row, patch, tag);
      return copy(row);
    },
    record_check: (args, tag) => {
      const made = madeBy('check_results', tag);
      if (made) return copy(tables.check_results.find((r) => r.id === made.target_id));
      if (!isGmOf(args.campaign)) return refused("You don't have permission to do that.");
      if (args.outcome !== 'hit' && args.outcome !== 'miss') return plain('A check is a hit or a miss.');
      const row: Row = {
        id: newId('check'),
        campaign_id: args.campaign,
        expedition_id: tables.expeditions.find((x) => x.campaign_id === args.campaign && x.ended_at === null && !x.undone)?.id ?? null,
        check_key: String(args.check_key),
        name: checkNameForPlayers(tables, args.campaign, String(args.name), plainText),
        source: args.source ?? 'mode',
        outcome: args.outcome,
        at_seconds: clockNow(args.campaign),
        modifiers: Array.isArray(args.modifiers) ? args.modifiers : [],
        note: trimmed(args.note),
        table_id: null,
        roll: null,
        row_text: null,
        // Like the database (ruled 2026-10-29): an open check, or one recorded in Downtime, shows to players at once.
        secret: args.secret !== false,
        // A town's check never does (#2277).
        revealed: !isTownCheck(args.check_key) && (args.secret === false || (tables.campaigns.find((c) => c.id === args.campaign)?.mode ?? 'downtime') === 'downtime'),
        revealed_by_hand: false,
        created_by: me(),
        undone: false,
        version: 1,
        // On the same clock as the camps' stamp (now, plus the id counter to keep the order): the night check compares
        // a check recorded with Encounter check against when the camp was made (#619).
        created_at: new Date(Date.now() + nextId).toISOString(),
      };
      row.name = trapAnswerName(tables, row) as string;
      Object.assign(row, checkWords(row, null));
      tables.check_results.push(row);
      keepTrapRow(tables, row);
      log('check_results', null, structuredClone(row), tag);
      return copy(row);
    },
    reveal_check: ({ result, seen_version }, tag) => {
      const row = tables.check_results.find((r) => r.id === result);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That result was undone.');
      if (row.revealed) return copy(row);
      if (isStale(row, seen_version)) return staleResult;
      changeRow('check_results', row, { revealed: true, revealed_by_hand: true }, tag);
      return copy(row);
    },
    set_check_roll: ({ result, table_id, roll, row_text, seen_version }, tag) => {
      const row = tables.check_results.find((r) => r.id === result);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That result was undone.');
      if (row.outcome !== 'hit') return plain('Only a hit rolls a table.');
      if (repeated(tag, row.id)) return copy(row);
      if (isStale(row, seen_version)) return staleResult;
      changeRow('check_results', row, { table_id: tableRowId(row.campaign_id, table_id), roll: trimmed(roll), row_text: rowTextForPlayers(tables, row.campaign_id, trimmed(row_text), plainText) }, tag);
      return copy(row);
    },
    // A reveal's words (sf-7a), like supabase/migrations/20261126200000_sf_7a_reveal_words.sql: the GM shows the players
    // words for a hit, and takes them back. One reveal stands for a hit at a time; the result itself stays unrevealed.
    // Each writes two lines itself (the table has no log trigger): the GM's with the words, the hit and the row, the
    // players' with the words they were shown and nothing of the check (sf-20).
    show_check_words: ({ result, words }, tag) => {
      const made = madeBy('check_reveals', tag);
      if (made) {
        const was = tables.check_reveals.find((r) => r.id === made.target_id);
        return was && isGmOf(was.campaign_id) ? copy(was) : refused("You don't have permission to do that.");
      }
      const hit = tables.check_results.find((r) => r.id === result);
      if (!hit || !isGmOf(hit.campaign_id)) return refused("You don't have permission to do that.");
      if (hit.undone) return plain('That result was undone.');
      if (hit.outcome !== 'hit') return plain('Only a hit has something to show.');
      const said = typeof words === 'string' ? words.trim() : '';
      if (!said) return plain('Write what the players see first.');
      if (said.length > 2000) return plain("That's too long to show. Keep it under 2,000 characters.");
      const standing = tables.check_reveals.find((r) => r.check_result_id === hit.id && !r.taken_back);
      if (standing) return standing.words === said ? copy(standing) : plain('The players were shown other words for this. Take those back first.');
      const now = new Date(Date.now() + nextId).toISOString();
      // #2157: the words the players are shown hold no link mark (private.shown_words_for_players).
      const row: Row = { id: newId('reveal'), campaign_id: hit.campaign_id, check_result_id: hit.id, words: playerLinkText(said, []), shown_at: now, taken_back: false, created_at: now, updated_at: now };
      tables.check_reveals.push(row);
      revealLines(row, 'check.showWords', { words: row.words, check_result_id: hit.id, ...(hit.row_text ? { row: hit.row_text } : {}) }, { shown: true, words: row.words }, tag);
      return copy(row);
    },
    take_back_check_words: ({ reveal }, tag) => {
      const row = tables.check_reveals.find((r) => r.id === reveal);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.taken_back) return copy(row);
      row.taken_back = true;
      row.updated_at = new Date().toISOString();
      revealLines(row, 'check.takeBackWords', { words: row.words, check_result_id: row.check_result_id, taken_back: true }, { shown: false }, tag);
      return copy(row);
    },
    // Like public.revealed_words: for a member, the reveals that stand (not taken back, their check result not undone),
    // newest first, as three columns and no other. Someone outside the campaign gets nothing.
    revealed_words: ({ campaign }) => ({
      data: isMemberOf(campaign)
        ? tables.check_reveals
            .filter((r) => r.campaign_id === campaign && !r.taken_back && (isGmOf(campaign) || (readersOfHit(tables, r.check_result_id)?.includes(String(me())) ?? true)) && tables.check_results.some((c) => c.id === r.check_result_id && !c.undone && (isGmOf(campaign) || !resultUntold(tables, c, me()))))
            .sort((x, y) => String(y.shown_at).localeCompare(String(x.shown_at)))
            .map((r) => ({ id: r.id, words: r.words, shown_at: r.shown_at }))
        : [],
      error: null,
    }),
    // Like the database (M5b step g3): the pins in play now are those made since the last session ended.
    table_pins_now: ({ campaign }) => {
      if (!isGmOf(campaign)) return { data: [], error: null };
      return { data: pinsNow(campaign).map((p) => structuredClone(p)), error: null };
    },
    pin_table: ({ campaign, table_id }, tag) => {
      const made = madeBy('table_pins', tag);
      if (made) return copy(tables.table_pins.find((p) => p.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const id = typeof table_id === 'string' ? table_id.trim() : '';
      if (!id || !campaignTable(campaign, id)) return plain("That table isn't in your setting rules.");
      if (pinsNow(campaign).some((p) => p.table_id === id)) return plain('That table is already pinned.');
      const row: Row = {
        id: newId('pin'),
        campaign_id: campaign,
        table_id: id,
        pinned_at: new Date().toISOString(),
        unpinned_at: null,
        created_by: me(),
        undone: false,
        version: 1,
      };
      tables.table_pins.push(row);
      log('table_pins', null, structuredClone(row), tag);
      return copy(row);
    },
    unpin_table: ({ pin, seen_version }, tag) => {
      const row = tables.table_pins.find((p) => p.id === pin);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That pin was undone.');
      if (row.unpinned_at !== null) return copy(row);
      if (isStale(row, seen_version)) return staleResult;
      changeRow('table_pins', row, { unpinned_at: new Date().toISOString() }, tag);
      return copy(row);
    },
    // Like the database (M5b step 2): one Encounter waiting card per hit that stands; Start and Dismiss settle it.
    queue_encounter: ({ result, who }, tag) => {
      const made = madeBy('waiting_encounters', tag);
      if (made) return copy(tables.waiting_encounters.find((w) => w.id === made.target_id));
      const hit = tables.check_results.find((r) => r.id === result);
      if (!hit || !isGmOf(hit.campaign_id)) return refused("You don't have permission to do that.");
      if (hit.outcome !== 'hit' || hit.undone) return plain('Only a hit that stands can wait as an encounter.');
      const already = tables.waiting_encounters.find((w) => w.check_result_id === result && !w.undone);
      if (already) return copy(already);
      const picked = pickedFor(tables, hit.campaign_id, who);
      if ('refused' in picked) return raised(picked.refused);
      const row: Row = {
        id: newId('waiting'),
        ...picked,
        campaign_id: hit.campaign_id,
        expedition_id: hit.expedition_id ?? null,
        check_result_id: result,
        watch: null,
        state: 'waiting',
        started_at: null,
        dismissed_at: null,
        created_by: me(),
        undone: false,
        version: 1,
        created_at: new Date().toISOString(),
      };
      tables.waiting_encounters.push(row);
      log('waiting_encounters', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.meet_encounter (EN2): a waiting card made at a place, for the pieces the GM picked there, with no hit;
    // in a split party `party_group` names the group that meets them. Its line is the GM's, Verbose.
    meet_encounter: ({ place, pieces, party_group, who }, tag) => {
      const made = madeBy('waiting_encounters', tag);
      if (made) return copy(tables.waiting_encounters.find((w) => w.id === made.target_id));
      const met = tables.places.find((p) => p.id === place);
      if (!met || !isGmOf(met.campaign_id)) return refused("You don't have permission to do that.");
      if (met.undone) return raised('That place was undone.');
      if (!Array.isArray(pieces) || pieces.length === 0) return raised('Pick who they meet first.');
      for (const picked of pieces as unknown[]) {
        const p = (picked && typeof picked === 'object' ? picked : {}) as Record<string, unknown>;
        if (!p.piece && !trimmed(p.statBlockId) && !trimmed(p.npcId)) return raised("That isn't someone at this place.");
        // A count is a whole number from 1 to 999, or a dice count as the book writes it (C2 "A"), a multiplied one up to 999.
        const parts = typeof p.count === 'string' ? /^([0-9]{0,2})d([0-9]{1,3})(?: ?([+−-]) ?([0-9]{1,3}))?(?: ?[×x*] ?([0-9]{1,3}))?$/i.exec(p.count) : null;
        const most = parts ? (Number(parts[1] || 1) * Number(parts[2]) + (parts[3] === '+' ? 1 : -1) * Number(parts[4] ?? 0)) * Number(parts[5] ?? 1) : 0;
        const dice = !!parts && (parts[5] === undefined || (most >= 1 && most <= 999));
        if (p.count !== undefined && !dice && (!Number.isInteger(p.count) || Number(p.count) < 1 || Number(p.count) > 999)) return raised("That isn't someone at this place.");
        if (p.piece && !tables.place_pieces.some((pp) => pp.id === p.piece && pp.place_id === met.id && !pp.undone)) return raised("That isn't someone at this place.");
      }
      const those = pickedFor(tables, met.campaign_id, who);
      if ('refused' in those) return raised(those.refused);
      const row: Row = {
        id: newId('waiting'),
        ...those,
        campaign_id: met.campaign_id,
        expedition_id: tables.expeditions.find((x) => x.campaign_id === met.campaign_id && x.ended_at === null && !x.undone)?.id ?? null,
        check_result_id: null,
        place_id: met.id,
        pieces: structuredClone(pieces),
        group_number: typeof party_group === 'number' ? party_group : null,
        watch: null,
        state: 'waiting',
        started_at: null,
        dismissed_at: null,
        created_by: me(),
        undone: false,
        version: 1,
        created_at: new Date().toISOString(),
      };
      tables.waiting_encounters.push(row);
      log('waiting_encounters', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.open_way (EB8, …_eb8_805_way_states.sql): the GM opens a way that waits for an event (`onlyAfter`);
    // refused for another route, or one open already (through a rename, #1822).
    // mirrors: public.open_way from 20261226021601_ways_1822_renamed_ways.sql
    open_way: ({ campaign, pack, route, label }, tag) => {
      const made = madeBy('way_states', tag);
      if (made) return copy(tables.way_states.find((w) => w.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return plain("That adventure isn't in this campaign.");
      const said = typeof route === 'string' ? route.trim() : '';
      const whole = said && said.length <= 200 ? routeWholeOf(String(pack), said) : null;
      if (!whole) return plain("That isn't a way of this adventure.");
      if (!isPlainObject(whole.onlyAfter)) return plain("That way doesn't wait to be opened.");
      if (doorsOfLevels.wayStateKept(campaign, pack, said, 'opened')) return plain('That way is open already.');
      return copy(addWayState(campaign, String(pack), said, 'opened', label, tag));
    },
    // Like the database (DM-C, …_dm_c_955_dungeon_maps.sql): a level's grid beside the place's map copy, the GM's; a
    // new one replaces the place's live one in the same request.
    add_level_grid: ({ place, asset, width, height, feet, pixels, walls, doors }, tag) => {
      const made = madeBy('level_grids', tag);
      if (made) return copy(tables.level_grids.find((g) => g.id === made.target_id));
      const here = tables.places.find((p) => p.id === place);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      const map = tables.assets.find((a) => a.id === asset);
      if (!map || map.campaign_id !== here.campaign_id || map.kind !== 'map') return raised("That map isn't in this campaign.");
      if (map.visibility !== 'gm') return raised("Players see this map. Hide it from them first: they see a level's map through its fog.");
      const size = (n: unknown, most: number) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= most;
      if (!size(width, 500) || !size(height, 500)) return raised("A map's grid is 1 to 500 squares each way.");
      if (!size(feet, 1000)) return raised('A square is 1 to 1000 feet.');
      if (!size(pixels, 10000)) return raised("That file's grid can't be read.");
      for (const live of tables.level_grids.filter((g) => g.place_id === here.id && !g.replaced && !g.undone)) changeRow('level_grids', live, { replaced: true }, tag);
      const row: Row = { id: newId('level-grid'), campaign_id: here.campaign_id, place_id: here.id, asset_id: map.id, width, height, feet, pixels, walls: walls ?? [], doors: doors ?? [], view_asset_id: null, replaced: false, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      tables.level_grids.push(row);
      log('level_grids', null, structuredClone(row), tag);
      return copy(row);
    },
    // mirrors: public.set_grid_feet from 20270102000250_scene_2429_square_feet.sql
    set_grid_feet: ({ grid, feet }, tag) => {
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !isGmOf(level.campaign_id)) return refused("You don't have permission to do that.");
      if (level.replaced || level.undone) return raised('That map has changed since.');
      if (!Number.isInteger(feet) || Number(feet) < 1 || Number(feet) > 1000) return raised('A square is 1 to 1000 feet.');
      if (level.feet !== feet) changeRow('level_grids', level, { feet }, tag);
      return copy(level);
    },
    // mirrors: public.draw_level_grid from 20270102000620_scene_1862_drawn_grid.sql
    // Like public.draw_level_grid (#1862): a grid with no map file; a place with a live one gives that one back.
    draw_level_grid: ({ place, width, height, feet, walls = [], doors = [] }) => {
      const here = tables.places.find((p) => p.id === place);
      if (!here || !isGmOf(here.campaign_id)) return refused("You don't have permission to do that.");
      if (here.undone) return raised("That place isn't in this campaign.");
      const live = tables.level_grids.find((g) => g.place_id === here.id && !g.replaced && !g.undone);
      if (live) return copy(live);
      const size = (n: unknown, most: number) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= most;
      if (!size(width, 500) || !size(height, 500)) return raised("A map's grid is 1 to 500 squares each way.");
      if (!size(feet, 1000)) return raised('A square is 1 to 1000 feet.');
      const fits = (pieces: unknown) =>
        (pieces as { squares: [number, number][] }[]).every((p) => p.squares.length > 0 && p.squares.every(([x, y]) => x >= 0 && y >= 0 && x < Number(width) && y < Number(height)));
      if (!fits(walls)) return raised("That level's walls can't be read.");
      if (!fits(doors)) return raised("That level's doors can't be read.");
      const at = new Date().toISOString();
      const row: Row = { id: newId('level-grid'), campaign_id: here.campaign_id, place_id: here.id, asset_id: null, width, height, feet, pixels: Math.min(70, Math.floor(2400 / Math.max(Number(width), Number(height)))), walls, doors, view_asset_id: null, replaced: false, undone: false, version: 1, created_by: me(), created_at: at, updated_at: at };
      tables.level_grids.push(row);
      // No tag: the command is in no logged_commands, so the database names the line after its table.
      log('level_grids', null, structuredClone(row), null);
      return copy(row);
    },
    // Like public.level_take_backs (#1925): each level's take-backs, for the GM alone.
    level_take_backs: ({ campaign }) => ({
      data: isGmOf(campaign) ? tables.level_grids.filter((g) => g.campaign_id === campaign && levelTakeBacks.has(String(g.id))).map((g) => ({ grid_id: g.id, take_backs: levelTakeBacks.get(String(g.id)) })) : [],
      error: null,
    }),
    // Like public.start_level_copy (#1925): a copy of its own for a send, the GM's until it is shown, unlogged.
    start_level_copy: ({ grid, copy_name }) => {
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !isGmOf(level.campaign_id)) return refused("You don't have permission to do that.");
      const id = `asset-${crypto.randomUUID()}`;
      tables.assets.push({ id, campaign_id: level.campaign_id, kind: 'mapView', name: String(copy_name ?? '').slice(0, 200), visibility: 'gm', visible_to: [], uploaded_by: me() });
      unshownCopies.set(id, Date.now());
      return { data: id, error: null };
    },
    // Like public.send_level_view (#1925; HO-1, HO-2): a new copy in the place of the group's copy the device knew, shown
    // (`users`: the group it is tied to reads it), the old one held back, unlogged; refused as stale when something was
    // taken back since the picture was painted, or another device has sent since.
    send_level_view: ({ grid, replaces, asset, as_of }) => {
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !isGmOf(level.campaign_id)) return refused("You don't have permission to do that.");
      if (level.replaced || level.undone || paintedBefore(level.id, as_of)) return changedMap;
      const live = tables.level_grid_views.find((v) => v.grid_id === level.id && v.asset_id === replaces && !v.undone);
      if (!live || !replaces) return changedMap;
      const fresh = tables.assets.find((a) => a.id === asset && a.campaign_id === level.campaign_id && a.kind === 'mapView');
      if (!fresh || !levelCopyReady(fresh) || replacedCopies.has(String(asset)) || tables.level_grid_views.some((v) => v.asset_id === asset) || tables.level_grids.some((g) => g.view_asset_id === asset)) return raised("That isn't the players' copy of this map.");
      const old = tables.assets.find((a) => a.id === replaces);
      if (old) old.visibility = 'gm';
      live.asset_id = fresh.id;
      fresh.visibility = 'users';
      unshownCopies.delete(String(fresh.id));
      replacedCopies.add(String(replaces));
      // Those never shown once an hour old: a younger one may still be on its way.
      const spare = tables.assets.filter((a) => a.campaign_id === level.campaign_id && (replacedCopies.has(String(a.id)) || unshownFor(a, 60)));
      return { data: spare.map((a) => a.id), error: null };
    },
    // Like public.delete_spare_copies (#1925): of these, only a copy a newer one took the place of or one never shown and
    // an hour old, held back, tied to nothing and whose file is gone; unlogged.
    delete_spare_copies: ({ campaign, copies }) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const gone = tables.assets.filter(
        (a) =>
          (replacedCopies.has(String(a.id)) || unshownFor(a, 60)) && (copies as string[]).includes(String(a.id)) && a.campaign_id === campaign && a.kind === 'mapView' && a.visibility === 'gm' &&
          !hasFile(a) && !tables.level_grid_views.some((v) => v.asset_id === a.id) && !tables.level_grids.some((g) => g.view_asset_id === a.id),
      );
      for (const row of gone) {
        tables.assets.splice(tables.assets.indexOf(row), 1);
        replacedCopies.delete(String(row.id));
        unshownCopies.delete(String(row.id));
      }
      return { data: gone.length, error: null };
    },
    // Like public.set_level_group_view (#1925, …_fix_1925_send_after_take_back.sql): a group's players' copy tied to the
    // grid (map.setView): the first tie makes the group's row and shows the copy, one never shown whose file is there;
    // refused as stale as a send is.
    set_level_group_view: ({ grid, party_group, asset, as_of }, tag) => {
      const made = madeBy('level_grid_views', tag);
      if (made) return copy(tables.level_grid_views.find((v) => v.id === made.target_id));
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !isGmOf(level.campaign_id)) return refused("You don't have permission to do that.");
      if (level.replaced || level.undone) return changedMap;
      const group = Number(party_group);
      if (group !== 1 && !tables.party_groups.some((g) => g.campaign_id === level.campaign_id && Number(g.number) === group)) return raised("That group isn't in this campaign.");
      if (asset !== null && asset !== undefined) {
        const own = (v: Row) => v.asset_id === asset && !v.undone && v.grid_id === level.id && Number(v.group_number) === group;
        const isCopy = tables.assets.some((a) => a.id === asset && a.campaign_id === level.campaign_id && a.kind === 'mapView' && (levelCopyReady(a) || tables.level_grid_views.some(own)));
        const elsewhere = tables.level_grid_views.some((v) => v.asset_id === asset && !v.undone && !own(v)) || tables.level_grids.some((g) => g.view_asset_id === asset);
        if (!isCopy || elsewhere || replacedCopies.has(String(asset))) return raised("That isn't the players' copy of this map.");
      }
      if (asset && paintedBefore(level.id, as_of)) return changedMap;
      const show = () => {
        const copyRow = tables.assets.find((a) => a.id === asset);
        if (copyRow) copyRow.visibility = 'users';
        unshownCopies.delete(String(asset));
      };
      const live = tables.level_grid_views.find((v) => v.grid_id === level.id && Number(v.group_number) === group && !v.undone);
      if (!live) {
        const at = new Date().toISOString();
        const row: Row = { id: newId('level-grid-view'), campaign_id: level.campaign_id, grid_id: level.id, group_number: group, asset_id: asset ?? null, undone: false, version: 1, created_by: me(), created_at: at, updated_at: at };
        tables.level_grid_views.push(row);
        log('level_grid_views', null, structuredClone(row), tag);
        drawingsOfLevels.pictureTied(row);
        show();
        return copy(row);
      }
      if ((live.asset_id ?? null) === (asset ?? null)) return copy(live);
      if (live.asset_id && asset) return changedMap;
      changeRow('level_grid_views', live, { asset_id: asset ?? null }, tag);
      show();
      return copy(live);
    },
    // Like public.send_level_drawing (map.sendDrawing, #1863): a group's drawing of a level that the app draws; unlogged.
    send_level_drawing: (args) => drawingsOfLevels.send(args),
    // Like public.step_party and public.place_party (DM-C): a group's move on a live grid, the GM's; its feet, the
    // clock's seconds and every square it cleared (the path's own included).
    step_party: (args, tag) => gridMove(args, 'step', args.path, tag),
    place_party: (args, tag) => gridMove(args, 'place', [[args.x, args.y]], tag),
    // Squares, always given, shown to every player, with the doors on them; `whole`: the whole level (#1816).
    // mirrors: public.reveal_grid from 20261226021556_rock_1816_found_map.sql
    reveal_grid: ({ grid, label, squares, whole }, tag) => {
      const made = madeBy('grid_reveals', tag);
      if (made) return copy(tables.grid_reveals.find((r) => r.id === made.target_id));
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !isGmOf(level.campaign_id)) return refused("You don't have permission to do that.");
      if (level.replaced || level.undone) return raised('That map has changed since.');
      const outline = gridSquares(squares, level);
      if (!outline || outline.length === 0) return raised("Those squares aren't on this map.");
      if (tables.grid_reveals.some((r) => r.grid_id === level.id && !r.hidden && !r.undone && JSON.stringify(r.squares) === JSON.stringify(outline) && (r.whole === true) === (whole === true))) return raised('That room is shown already.');
      const words = typeof label === 'string' ? label.trim().slice(0, 200) : '';
      const row: Row = { id: newId('grid-reveal'), campaign_id: level.campaign_id, grid_id: level.id, label: words || null, squares: outline, whole: whole === true, hidden: false, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      tables.grid_reveals.push(row);
      log('grid_reveals', null, structuredClone(row), tag);
      const on = new Set(outline.map(([x, y]) => `${x},${y}`));
      doorsOfLevels.keepSight(level, null, { doors: ((level.doors as Row[]) ?? []).flatMap((d, i) => ((d.squares as [number, number][]).some(([x, y]) => on.has(`${x},${y}`)) ? [i] : [])) }, tag);
      return copy(row);
    },
    // Like public.hide_grid_reveal (DM-C): a reveal hidden again, the GM's.
    hide_grid_reveal: ({ reveal }, tag) => {
      const row = tables.grid_reveals.find((r) => r.id === reveal);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone || row.hidden) return row.hidden && !row.undone && repeated(tag, row.id) ? copy(row) : raised('That is hidden already.');
      changeRow('grid_reveals', row, { hidden: true }, tag);
      return copy(row);
    },
    // Like public.levels_for_players (DM-C): the levels the reader knows (visited by their groups, or with anything
    // revealed): the grid, its place, visited and revealed. For the GM, as group 1 (or `party_group`) knows them.
    levels_for_players: ({ campaign, party_group }) => ({
      data: tables.level_grids
        .filter((g) => g.campaign_id === campaign && gridKnown(g, party_group))
        .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')) || String(a.id).localeCompare(String(b.id)))
        .map((g) => ({ grid_id: g.id, place_id: g.place_id, visited: gridVisited(g, party_group), revealed: liveReveals(g.id).length > 0 })),
      error: null,
    }),
    // Like public.level_for_players (DM-C): a level as players see it, or null when the reader doesn't know it: the
    // explored (the reader's groups') and revealed squares, the walls and doors touching one (never a secret door),
    // the reader's groups' markers, and the players' copy of the picture. A level shown whole sends no squares and no
    // walls, only that it is a found map (#1816); one that the app draws neither, nor that it was found (#1863); `fresh`:
    // when the newest of the squares seen was first seen.
    // mirrors: public.level_for_players from 20270102002180_maps_1865_drawn_before_sent.sql
    level_for_players: ({ grid, party_group }) => {
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !gridKnown(level, party_group)) return { data: null, error: null };
      const groups = gridReadersGroups(level.campaign_id, party_group);
      const reveals = liveReveals(level.id);
      const found = reveals.some((r) => r.whole === true);
      const seen = new Map<string, [number, number]>();
      const first = new Map<string, string>();
      const lists = [
        ...tables.grid_moves.filter((m) => m.grid_id === level.id && !m.undone && groups.includes(Number(m.group_number))).map((m) => ({ squares: m.explored, at: m.created_at })),
        ...reveals.filter((r) => r.squares !== null).map((r) => ({ squares: r.squares, at: r.created_at })),
      ];
      for (const { squares, at } of lists)
        for (const s of (squares as [number, number][]) ?? []) {
          const key = `${s[0]},${s[1]}`;
          seen.set(key, [s[0], s[1]]);
          if (typeof at === 'string' && !(first.get(key)! <= at)) first.set(key, at);
        }
      // M11: no hidden door, and no painted copy while the GM's device has not looked at the level's hidden ways.
      const { held, ...drawn } = doorsOfLevels.forPlayers(level, groups, new Set(seen.keys()));
      const newest = new Map<number, Row>();
      for (const m of tables.grid_moves.filter((m) => m.campaign_id === level.campaign_id && !m.undone && groups.includes(Number(m.group_number))).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))))
        newest.set(Number(m.group_number), m);
      // HO-2: each of the reader's groups' own copy, shown or held back.
      const pictures = tables.level_grid_views
        .filter((v) => v.grid_id === level.id && !v.undone && groups.includes(Number(v.group_number)))
        .flatMap((v) => {
          const asset = tables.assets.find((a) => a.id === v.asset_id);
          const back = held || asset?.visibility === 'gm';
          return asset ? [{ group: Number(v.group_number), view: back ? null : String(asset.id), held: back }] : [];
        });
      const drawings = drawingsOfLevels.copies(level.id, groups, held);
      // A grid with no picture, and none sent: drawn from the start (#1865).
      const byApp = drawings.length > 0 || (pictures.length === 0 && !level.asset_id);
      const views = [...pictures, ...drawings].sort((a, b) => a.group - b.group);
      const shownCopy = views[0]?.view ?? null;
      const data = {
        grid: level.id,
        place: level.place_id,
        width: level.width,
        height: level.height,
        feet: level.feet,
        pixels: level.pixels,
        // HO-1, HO-2: the reader's (first) group's copy only while it is shown; held back after a take-back.
        view: shownCopy,
        held: views[0]?.held ?? false,
        views,
        drawn: byApp,
        found: found && !byApp,
        fresh: [...first.values()].sort().at(-1) ?? null,
        squares: found || byApp ? [] : [...seen.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]),
        ...drawn,
        ...(found || byApp ? { walls: [] } : {}),
        markers: [...newest.values()].filter((m) => m.grid_id === level.id).sort((a, b) => Number(a.group_number) - Number(b.group_number)).map((m) => ({ group: m.group_number, col: m.at_col, row: m.at_row })),
      };
      return { data, error: null };
    },
    // Like public.set_turn_action (DT-A, …_dt_a_944_dungeon_turn.sql): a character's action for the turn, by its player
    // or the GM, while its group stands at a place; a new choice closes the live line; the same choice writes nothing.
    // mirrors: public.set_turn_action from 20270102001290_db_turn_action_repeat.sql
    set_turn_action: ({ actor, action_id, action_name, words }, tag) => {
      const made = madeBy('turn_actions', tag);
      const mayAct = (hero: Row | undefined) => !!hero && (isGmOf(hero.campaign_id) || (isMemberOf(hero.campaign_id) && hero.owner_type === 'user' && hero.owner_user_id === me()));
      if (made) return givenAgain(tables.turn_actions.find((t) => t.id === made.target_id), (t) => mayAct(tables.actors.find((a) => a.id === t.actor_id)));
      const who = tables.actors.find((a) => a.id === actor);
      if (!who || !mayAct(who)) return refused("You don't have permission to do that.");
      if (who.kind !== 'pc' || (who.approval ?? 'approved') !== 'approved' || (who.status ?? 'active') !== 'active') return raised('Only a character in play chooses an action.');
      const id = typeof action_id === 'string' ? action_id.trim() : '';
      const name = typeof action_name === 'string' ? action_name.trim() : '';
      const said = typeof words === 'string' && words.trim() ? words.trim() : null;
      if (!id || id.length > 200 || !name || name.length > 200) return raised('Pick an action first.');
      if (id === 'other' && !said) return raised('Say what they do first.');
      // And private.turn_action_rules: one who stays in a town has no turn of the party.
      // mirrors: private.turn_action_rules from 20270102001990_town_middle_repairs.sql
      if (staysBehind(tables, who.id)) return raised("There's no expedition under way.");
      const group = groupNumberOf(who.id);
      const visit = tables.group_places.find((v) => v.campaign_id === who.campaign_id && Number(v.group_number) === group && !v.undone && !v.moved_on && tables.expeditions.some((x) => x.id === v.expedition_id && x.ended_at === null && !x.undone));
      if (!visit) return raised("There's no expedition under way.");
      const seconds = Number(tables.campaign_clocks.find((c) => c.campaign_id === who.campaign_id)?.seconds ?? 0);
      const live = tables.turn_actions.find((t) => t.actor_id === who.id && t.closed === null && !t.undone);
      if (live && live.action_id === id && live.action_name === name && live.words === said && Number(live.group_number) === group && Number(live.clock_seconds) === seconds && live.place_id === visit.place_id) return copy(live);
      if (live) changeRow('turn_actions', live, { closed: 'replaced' }, tag);
      const row: Row = { id: newId('turn-action'), campaign_id: who.campaign_id, actor_id: who.id, group_number: group, clock_seconds: seconds, place_id: visit.place_id, action_id: id, action_name: name, words: said, closed: null, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      tables.turn_actions.push(row);
      log('turn_actions', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.clear_turn_action (DT-A): the character's live line closes; its player or the GM.
    clear_turn_action: ({ actor }, tag) => {
      const who = tables.actors.find((a) => a.id === actor);
      if (!who || !(isGmOf(who.campaign_id) || (isMemberOf(who.campaign_id) && who.owner_type === 'user' && who.owner_user_id === me()))) return refused("You don't have permission to do that.");
      const live = tables.turn_actions.find((t) => t.actor_id === who.id && t.closed === null && !t.undone);
      if (!live) {
        const cleared = [...tables.turn_actions].reverse().find((t) => t.actor_id === who.id && t.closed === 'cleared' && !t.undone);
        return cleared && repeated(tag, cleared.id) ? copy(cleared) : raised("There's no choice to clear.");
      }
      changeRow('turn_actions', live, { closed: 'cleared' }, tag);
      return copy(live);
    },
    // Like public.set_turn_familiar (DT-A): the GM's Familiar ground switch for a group's turn.
    set_turn_familiar: ({ campaign, party_group, familiar }, tag) => {
      const made = madeBy('turn_states', tag);
      if (made) return copy(tables.turn_states.find((s) => s.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const live = tables.turn_states.find((s) => s.campaign_id === campaign && Number(s.group_number) === Number(party_group) && !s.closed && !s.undone);
      if ((live?.familiar ?? false) === (familiar === true)) return live && repeated(tag, live.id) ? copy(live) : raised(familiar === true ? 'This turn is on familiar ground already.' : "This turn isn't on familiar ground.");
      if (live) {
        changeRow('turn_states', live, { familiar: familiar === true }, tag);
        return copy(live);
      }
      const row: Row = { id: newId('turn-state'), campaign_id: campaign, group_number: Number(party_group), clock_seconds: Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0), familiar: true, closed: false, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      tables.turn_states.push(row);
      log('turn_states', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.reveal_way (DT-A; M11): the GM shows a route the pack hides to the players, or hides it again (`shown`).
    // Hide again changes the newest mark under an old id when none is under the id now (#1822).
    // mirrors: public.reveal_way from 20261226021601_ways_1822_renamed_ways.sql
    reveal_way: ({ campaign, pack, route, label, shown, sights }, tag) => {
      const made = madeBy('way_reveals', tag);
      if (made) return copy(tables.way_reveals.find((w) => w.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return plain("That adventure isn't in this campaign.");
      const said = typeof route === 'string' ? route.trim() : '';
      const whole = said && said.length <= 200 ? routeWholeOf(String(pack), said) : null;
      if (!whole) return plain("That isn't a way of this adventure.");
      if (!doorsOfLevels.wayHidden(pack, said)) return raised("That way isn't hidden.");
      const showing = shown !== false;
      const named = typeof label === 'string' && label.trim() ? label.trim().slice(0, 200) : null;
      const own = tables.way_reveals.find((w) => w.campaign_id === campaign && w.pack_id === pack && w.route_entry_id === said && !w.undone);
      const standing = own ?? (showing ? undefined : doorsOfLevels.revealOf(campaign, pack, said));
      if (doorsOfLevels.wayShown(campaign, pack, said) === showing) return standing && repeated(tag, standing.id) ? copy(standing) : raised(showing ? 'That way is shown already.' : 'That way is hidden already.');
      let row = standing;
      if (row) changeRow('way_reveals', row, { shown: showing, ...(named ? { label: named } : {}), updated_at: new Date(Date.now() + nextId).toISOString() }, tag);
      else {
        row = { id: newId('way-reveal'), campaign_id: campaign, pack_id: pack, route_entry_id: said, label: named, shown: true, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), updated_at: new Date(Date.now() + nextId).toISOString() };
        tables.way_reveals.push(row);
        log('way_reveals', null, structuredClone(row), tag);
      }
      const unkept = doorsOfLevels.keepSights(campaign, sights, tag);
      return unkept ? { data: null, error: unkept } : copy(row);
    },
    // A door's state, and which door is which way (M11).
    ...doorsOfLevels.rpcs,
    // The rows of a place read ahead (#2388).
    ...aheadRows.rpcs,
    // Like the database (G-225, EN2's public.dismiss_check): a due check dismissed, by its shown name, the GM's alone.
    dismiss_check: ({ campaign, check_key, name }, tag) => {
      const made = madeBy('check_dismissals', tag);
      if (made) return copy(tables.check_dismissals.find((d) => d.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const key = typeof check_key === 'string' ? check_key.trim() : '';
      if (!key || key.length > 300) return plain("That isn't a check on the card.");
      const shown = (typeof name === 'string' ? name.trim() : '') || 'Encounter check';
      const row: Row = {
        id: newId('dismissal'),
        campaign_id: campaign,
        expedition_id: tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)?.id ?? null,
        check_key: key,
        name: shown.slice(0, 200),
        clock_seconds: Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0),
        undone: false,
        version: 1,
        created_by: me(),
        created_at: new Date().toISOString(),
      };
      tables.check_dismissals.push(row);
      log('check_dismissals', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.add_party_xp (LU2, …_lu2_824_party_xp.sql): one line of party XP, the GM's alone; a treasure counted
    // once (the unique index on a standing treasure line's from_kind and from_ref).
    add_party_xp: ({ campaign, source, amount, what, from_kind, from_ref }, tag) => {
      const made = madeBy('party_xp_lines', tag);
      if (made) return copy(tables.party_xp_lines.find((l) => l.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0 || amount > 10000000) return raised('Party XP is a whole number from 0 to 10,000,000.');
      const said = typeof what === 'string' ? what.trim() : '';
      if (!said) return raised('Say what the XP is for.');
      const kind = typeof from_kind === 'string' ? from_kind : null;
      let ref = typeof from_ref === 'string' ? from_ref : null;
      // Like the database (LU7b, …_lu7b_834_spell_book_guard.sql): a treasure carried is counted by its units not
      // counted yet, the line's second count named "<line>#2".
      const treasure = source === 'treasure' && kind === 'inventory_line' ? tables.inventory_lines.find((l) => l.id === ref && l.campaign_id === campaign) : undefined;
      const units = treasure ? Number(treasure.qty) - unitsCounted(treasure.id).reduce((sum, c) => sum + Number(c.units), 0) : 0;
      if (treasure) {
        if (units < 1) return raised('That treasure has been counted already.');
        const earlier = tables.party_xp_lines.filter((l) => l.campaign_id === campaign && l.source === 'treasure' && l.from_kind === kind && String(l.from_ref).split('#')[0] === ref).length;
        if (earlier > 0) ref = `${ref}#${earlier + 1}`;
      }
      if (source === 'treasure' && kind && tables.party_xp_lines.some((l) => l.campaign_id === campaign && l.source === 'treasure' && l.from_kind === kind && l.from_ref === ref && !l.undone)) {
        return { data: null, error: { message: 'duplicate key value violates unique constraint "party_xp_lines_treasure_once"', code: '23505' } };
      }
      const row: Row = { id: newId('party-xp'), campaign_id: campaign, source, amount, what: source === 'foes' ? foesForPlayers(tables, campaign, said, plainText) : said, from_kind: kind, from_ref: ref, shared_in: null, removed: false, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString() };
      tables.party_xp_lines.push(row);
      if (treasure) tables.party_xp_counts.push({ xp_line_id: row.id, line_id: treasure.id, campaign_id: campaign, units });
      log('party_xp_lines', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.edit_party_xp_line and public.remove_party_xp_line (LU2): a waiting line's amount and words, or taken
    // out; the GM's alone, refused once it is shared, taken out or undone, or from an older copy.
    edit_party_xp_line: ({ line, amount, what, seen_version }, tag) => {
      const row = tables.party_xp_lines.find((l) => l.id === line);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.shared_in !== null || row.removed || row.undone) return raised('That party XP has been shared out or taken out already.');
      if (isStale(row, seen_version)) return staleResult;
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0 || amount > 10000000) return raised('Party XP is a whole number from 0 to 10,000,000.');
      const said = typeof what === 'string' ? what.trim() : '';
      if (!said) return raised('Say what the XP is for.');
      changeRow('party_xp_lines', row, { amount, what: said }, tag);
      return copy(row);
    },
    remove_party_xp_line: ({ line, seen_version }, tag) => {
      const row = tables.party_xp_lines.find((l) => l.id === line);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (repeated(tag, row.id)) return copy(row);
      if (row.shared_in !== null || row.removed || row.undone) return raised('That party XP has been shared out or taken out already.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('party_xp_lines', row, { removed: true }, tag);
      return copy(row);
    },
    // Like public.share_out_party_xp (LU2): the waiting lines the GM saw go out in one share-out; one record a character,
    // its XP raised class by class (private.add_class_xp); refused whole when a line changed since. A repeat gives back
    // the share-out's records.
    share_out_party_xp: ({ campaign, lines, shares }, tag) => {
      const made = madeBy('xp_shares', tag);
      if (made) {
        const first = tables.xp_shares.find((r) => r.id === made.target_id);
        return { data: tables.xp_shares.filter((r) => r.share_out === first?.share_out).map((r) => ({ ...r })), error: null };
      }
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const ids = Array.isArray(lines) ? [...new Set(lines.map(String))] : [];
      if (ids.length === 0) return raised("There's no party XP to share out.");
      const waiting = tables.party_xp_lines.filter((l) => ids.includes(String(l.id)) && l.campaign_id === campaign && l.shared_in === null && !l.removed && !l.undone);
      if (waiting.length !== ids.length) return { data: null, error: { message: "That party XP has changed since. Here's the latest.", code: 'GR409' } };
      const each = Array.isArray(shares) ? (shares as Row[]) : [];
      if (each.length === 0) return raised('Choose who shares the party XP.');
      // Checked whole before anything is written, as the database's one transaction refuses it whole.
      for (const share of each) {
        const actor = tables.actors.find((a) => a.id === share.actor && a.campaign_id === campaign);
        if (!actor || actor.approval !== 'approved' || actor.status === 'archived') return raised("That character isn't in play in this campaign.");
        const gains = Array.isArray(share.gains) ? share.gains : [];
        if (gains.length > (Array.isArray(actor.classes) ? actor.classes.length : 0)) return raised("That's more XP lines than the character has classes.");
        if (gains.some((g) => typeof g !== 'number' || !Number.isInteger(g) || g < 0)) return raised('XP is a whole number, 0 or more.');
      }
      const shareOut = newId('share-out');
      for (const line of waiting) changeRow('party_xp_lines', line, { shared_in: shareOut }, tag);
      const made_: Row[] = [];
      for (const share of each) {
        const actor = tables.actors.find((a) => a.id === share.actor)!;
        const gains = share.gains as number[];
        const classes = structuredClone(actor.classes as Row[]);
        gains.forEach((g, i) => {
          if (g > 0) classes[i] = { ...classes[i], xp: Math.floor(Number(classes[i]!.xp ?? 0)) + g };
        });
        if (JSON.stringify(classes) !== JSON.stringify(actor.classes)) {
          const was = structuredClone(actor);
          actor.classes = classes;
          log('actors', was, structuredClone(actor), tag);
        }
        const parts = share.parts && typeof share.parts === 'object' && !Array.isArray(share.parts) ? share.parts : {};
        const row: Row = { id: newId('xp-share'), campaign_id: campaign, share_out: shareOut, actor_id: actor.id, given: gains.reduce((a, b) => a + b, 0), parts, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString() };
        tables.xp_shares.push(row);
        log('xp_shares', null, structuredClone(row), tag);
        made_.push(row);
      }
      return { data: made_.map((r) => ({ ...r })), error: null };
    },
    // Like public.give_level (LU7, …_lu7_830_training_data.sql; level.give, lu-28 to lu-30): the GM's next level for one
    // class, kept with its reason, and the XP raised class by class (private.add_class_xp). A repeat gives back its row.
    give_level: ({ campaign, actor, class_at, to_level, why, gains }, tag) => {
      const made = madeBy('given_levels', tag);
      if (made) return copy(tables.given_levels.find((g) => g.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const said = typeof why === 'string' ? why.trim() : '';
      if (!said) return raised('Say why you give the level.');
      const hero = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!hero || hero.approval !== 'approved' || (hero.status ?? 'active') !== 'active') return raised("That character isn't in play in this campaign.");
      const classes = Array.isArray(hero.classes) ? (hero.classes as Row[]) : [];
      const at = Number(class_at);
      if (!classes[at]) return raised('That character has no such class.');
      const was = classLevelOf(hero, classes, at);
      if (to_level !== was + 1) return raised(`A level is given one at a time: the next is level ${was + 1}.`);
      if (tables.given_levels.some((g) => g.actor_id === actor && g.class_index === at && g.level === to_level && !g.undone)) return raised(`Level ${String(to_level)} is given already.`);
      const row: Row = { id: newId('given-level'), campaign_id: campaign, actor_id: actor, class_index: at, level: to_level, reason: said, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString() };
      tables.given_levels.push(row);
      log('given_levels', null, structuredClone(row), tag);
      const each = Array.isArray(gains) ? (gains as number[]) : [];
      if (each.some((g) => g > 0)) {
        const now = structuredClone(classes);
        each.forEach((g, i) => {
          if (g > 0 && now[i]) now[i] = { ...now[i], xp: Math.floor(Number(now[i]!.xp ?? 0)) + g };
        });
        const before = structuredClone(hero);
        hero.classes = now;
        log('actors', before, structuredClone(hero), tag);
      }
      return copy(row);
    },
    // Like public.confirm_level (LU12a, …_lu12a_1329_confirm_garb.sql; level.confirm, lu-25 to lu-27): the owner or the
    // GM takes the next level of one class, its hit points, figures and learned spells, its record, and the garb the
    // level reaches (`picks.garb`, library entries a patron's holy garb names) as lines of their own, in one request.
    // An allowed training for that level is marked done (LU12b, #834). A repeat gives back its record. The stand-in skips
    // the score and trait-spell parts.
    confirm_level: ({ campaign, actor, class_at, to_level, hp_gain, hp_roll, figures, picks, training }, tag) => {
      const made = madeBy('level_ups', tag);
      if (made) return copy(tables.level_ups.find((l) => l.id === made.target_id));
      const hero = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!isGmOf(campaign) && !(isMemberOf(campaign) && hero?.owner_user_id === me())) return refused("You don't have permission to do that.");
      if (!hero || hero.approval !== 'approved' || (hero.status ?? 'active') !== 'active') return raised("That character isn't in play in this campaign.");
      const classes = Array.isArray(hero.classes) ? (hero.classes as Row[]) : [];
      const at = Number(class_at);
      if (!classes[at]) return raised('That character has no such class.');
      const was = classLevelOf(hero, classes, at);
      if (to_level !== was + 1 || Number(to_level) > 100) return raised(`A level is taken one at a time: the next is level ${was + 1}.`);
      if (typeof hp_gain !== 'number' || !Number.isInteger(hp_gain) || hp_gain < 0 || hp_gain > 999) return raised('Hit points are a whole number from 0 to 999.');
      const chosen = (picks ?? {}) as Row;
      const garb = chosen.garb;
      if (garb !== undefined && garb !== null && (!Array.isArray(garb) || garb.length > 20 || new Set(garb).size < garb.length || garb.some((g) => typeof g !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(g)))) return raised("The level's picks don't fit.");
      const garbEntries = ((garb ?? []) as string[]).map((id) => tables.library_entries.find((e) => e.id === id));
      const isGarb = (entry: Row | undefined) =>
        !!entry &&
        entry.kind === 'item' &&
        tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === entry.pack_id) &&
        tables.library_entries.some(
          (p) =>
            p.kind === 'patron' &&
            tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === p.pack_id) &&
            (Array.isArray((p.data as Row)?.holyGarb) ? ((p.data as Row).holyGarb as Row[]) : []).some((tier) => Array.isArray(tier?.itemIds) && (tier.itemIds as unknown[]).includes(entry.pack_entry_id)),
        );
      if (!garbEntries.every(isGarb)) return raised("That item isn't in this campaign's setting rules.");
      const learned = ['spells', 'cantrips'].flatMap((list) => (Array.isArray(chosen[list]) ? (chosen[list] as unknown[]).map(String) : []));
      // As the database's guard on the spell book says (private.guard_spell_book; #2569).
      const booked = [...(Array.isArray(hero.spell_book) ? hero.spell_book : []), ...learned];
      if (learned.length > 0 && new Set(booked).size < booked.length) return raised('Each spell goes in the book once.');
      if (chosen.growth !== undefined && chosen.growth !== null && !growthFits(chosen.growth)) return raised("The level's picks don't fit.");
      const trained = training ? tables.trainings.find((t) => t.id === training) : undefined;
      if (training && (!trained || trained.actor_id !== actor || trained.undone || trained.level !== to_level || trained.state !== 'allowed')) return raised("That training isn't for this level.");
      const before = structuredClone(hero);
      const now = structuredClone(classes);
      now[at] = { ...now[at], level: to_level };
      hero.level = Number(hero.level ?? 0) + 1;
      hero.classes = now;
      if (typeof hero.hp_max === 'number') hero.hp_max = hero.hp_max + hp_gain;
      if (typeof hero.hp_current === 'number') hero.hp_current = hero.hp_current + hp_gain;
      if (figures && typeof figures === 'object' && Object.keys(figures).length > 0) hero.fields = { ...((hero.fields ?? {}) as Row), ...(figures as Row) };
      if (chosen.growth) hero.fields = withGrowth(hero.fields, chosen.growth as [string]);
      if (learned.length > 0) hero.spell_book = booked;
      if (chosen.expertise && typeof chosen.expertise === 'object') hero.expertise = chosen.expertise;
      log('actors', before, structuredClone(hero), tag);
      const row: Row = {
        id: newId('level-up'), campaign_id: campaign, actor_id: actor, class_index: at, level: to_level, hp_roll: typeof hp_roll === 'number' ? hp_roll : null, hp_gain, picks: chosen,
        mentor_id: trained?.mentor_id ?? null, mentor_name: trained?.mentor_name ?? null, training_id: trained?.id ?? null, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(),
      };
      tables.level_ups.push(row);
      log('level_ups', null, structuredClone(row), tag);
      for (const entry of garbEntries as Row[]) {
        const line = garbLine(entry, campaign, actor);
        tables.inventory_lines.push(line);
        log('inventory_lines', null, structuredClone(line), tag);
      }
      // Training done stays done after the level's Undo (lu-31): the stand-in marks it without a line to undo.
      if (trained) trained.state = 'done';
      return copy(row);
    },
    // character.pickPatron and its Undo (#2681; fakeDb/patronPick.ts).
    ...patronPickIn({ tables, me, isGm: isGmOf, isMember: isMemberOf, repeated, log, garbLine }),
    // Like public.roll_earlier_level (#2569, …_level_2569_earlier_rolls.sql; level.rollEarlier): the owner or the GM keeps
    // the roll of a level taken before, a miss too, while that level still owes one. A repeat gives back its row. Which
    // levels owe one is the app's own reader (`levelsOwed`); the real database's is held to the same cases by its test.
    roll_earlier_level: ({ campaign, actor, kind, class_at, at_level, picks }, tag) => {
      const made = madeBy('earlier_rolls', tag);
      if (made) return copy(tables.earlier_rolls.find((r) => r.id === made.target_id));
      const hero = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!isGmOf(campaign) && !(isMemberOf(campaign) && hero?.owner_user_id === me())) return refused("You don't have permission to do that.");
      if (!hero || hero.approval !== 'approved' || (hero.status ?? 'active') !== 'active') return raised("That character isn't in play in this campaign.");
      const chosen = (picks ?? {}) as Row;
      const classes = Array.isArray(hero.classes) ? (hero.classes as Row[]) : [];
      const at = Number(class_at);
      const held = Array.isArray(hero.spell_book) ? hero.spell_book.map(String) : [];
      let learned: string[] = [];
      if (kind === 'growth') {
        if (at !== 0 || !growthFits(chosen.growth) || 'spells' in chosen) return raised("That roll doesn't fit.");
      } else {
        if (kind !== 'roll') return raised("That roll doesn't fit.");
        if (!classes[at]) return raised('That character has no such class.');
        const copies = tables.library_entries.filter((e) => e.kind === 'class' && e.pack_entry_id === classes[at]!.classRef && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id));
        if (copies.length > 0 && !copies.some((e) => ((e.data as Row | undefined)?.spellcasting as Row | undefined)?.runeRoll)) return raised('That class makes no roll at each level.');
        const steps = (chosen.roll as Row | undefined)?.steps;
        const spells = chosen.spells;
        if (!Array.isArray(steps) || steps.length === 0 || !Array.isArray(spells) || spells.length > 10 || spells.some((s) => typeof s !== 'string') || 'growth' in chosen) return raised("That roll doesn't fit.");
        learned = [...new Set(spells as string[])].filter((s) => !held.includes(s));
        const known = tables.library_entries.filter((e) => e.kind === 'spell' && tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === e.pack_id));
        // As private.entries_named: by its own id, or by an old id that exactly one entry's `replaces` names.
        const named = (s: string) => known.some((e) => e.pack_entry_id === s) || new Set(known.filter((e) => replacesOf(tables, e).includes(s)).map((e) => e.pack_entry_id)).size === 1;
        if (known.length > 0 && !learned.every(named)) return raised("That spell isn't in your setting rules.");
      }
      const done = { growth: levelsDone('growth', tables.level_ups.filter((l) => l.actor_id === actor), tables.earlier_rolls.filter((r) => r.actor_id === actor)), roll: levelsDone('roll', tables.level_ups.filter((l) => l.actor_id === actor), tables.earlier_rolls.filter((r) => r.actor_id === actor)) };
      const owed = levelsOwed(kind, { level: Number(hero.level), classLevel: classes[at] ? classLevelOf(hero, classes, at) : Number(hero.level), fields: hero.fields, done });
      if (!owed.includes(Number(at_level))) return raised('No roll is left for that level.');
      if (kind === 'growth' || learned.length > 0) {
        const before = structuredClone(hero);
        if (kind === 'growth') hero.fields = withGrowth(hero.fields, chosen.growth as [string]);
        if (learned.length > 0) hero.spell_book = [...held, ...learned];
        log('actors', before, structuredClone(hero), tag);
      }
      const row: Row = { id: newId('earlier-roll'), campaign_id: campaign, actor_id: actor, kind, class_index: at, level: at_level, picks: chosen, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString() };
      tables.earlier_rolls.push(row);
      log('earlier_rolls', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.ask_training (LU7, …_lu7_830_training_data.sql; training.ask, lu-17): the owner asks to train for a
    // level, alone or with a mentor the GM has shown; the training (asked) and its request (kind `training`) in one go.
    ask_training: ({ campaign, actor, to_level, weeks_count, coins, mentor, body }, tag) => {
      const made = madeBy('trainings', tag);
      if (made) return copy(tables.trainings.find((t) => t.id === made.target_id));
      const hero = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
      if (!hero || !isMemberOf(campaign) || hero.owner_user_id !== me()) return refused("You don't have permission to do that.");
      if (hero.approval !== 'approved' || hero.status === 'archived') return raised('Only a character in play can ask.');
      if (typeof weeks_count !== 'number' || weeks_count < 1 || weeks_count > 520) return raised('Training takes 1 to 520 weeks.');
      const chosen = mentor ? tables.mentors.find((m) => m.id === mentor && m.campaign_id === campaign && m.shown && !m.undone) : undefined;
      if (mentor && !chosen) return raised("That mentor isn't one your GM has shown.");
      const busy = tables.trainings.some((t) => {
        if (t.actor_id !== actor || t.undone) return false;
        const r = tables.requests.find((q) => q.id === t.request_id);
        return t.state === 'allowed' || (t.state === 'asked' && r?.status === 'waiting' && !r.undone);
      });
      if (busy) return raised('A training is already asked for or under way.');
      const trainingId = newId('training');
      const request: Row = {
        id: newId('request'), campaign_id: campaign, expedition_id: null, group_number: null, requester_id: me(), actor_id: actor, kind: 'training', direction: 'playerAsks',
        text: typeof body === 'string' ? body.trim() : '', cost_text: '',
        prompt: { training: trainingId, level: to_level, weeks: weeks_count, cost: coins ?? {}, mentor: chosen?.id ?? null, mentorName: chosen?.name ?? null },
        entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1, created_by: me(), created_at: new Date(Date.now() + nextId).toISOString(),
      };
      tables.requests.push(request);
      log('requests', null, structuredClone(request), tag);
      const row: Row = { id: trainingId, campaign_id: campaign, actor_id: actor, level: to_level, mentor_id: chosen?.id ?? null, mentor_name: chosen?.name ?? null, weeks: weeks_count, cost: coins ?? {}, started_clock: null, state: 'asked', request_id: request.id, undone: false, version: 1, created_by: me(), created_at: new Date().toISOString() };
      tables.trainings.push(row);
      log('trainings', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.allow_training (LU7): the GM allows it; the cost leaves the purse on a purse.remove line of its own
    // (its own request id, "Training for level N"), the weeks start on the campaign clock, the request is answered Yes.
    allow_training: ({ training, seen_version }, tag) => {
      const found = tables.trainings.find((t) => t.id === training);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      if (found.state !== 'asked' && !found.undone) return copy(found);
      if (found.undone) return raised('That training was undone.');
      const asked = tables.requests.find((r) => r.id === found.request_id);
      if (!asked || asked.undone || asked.status !== 'waiting') return raised('That request was already answered.');
      if (isStale(found, seen_version)) return staleResult;
      const cost = (found.cost ?? {}) as Record<string, number>;
      if (Object.keys(cost).length > 0) {
        const p = purseOf(found.campaign_id, found.actor_id, null);
        if (!p) return raised('That character has no purse.');
        const next = changedCoins(p, cost, -1);
        if ('refusal' in next) return next.refusal;
        writePurse(p, next.coins, { type: 'purse.remove', level: 'simple', requestId: crypto.randomUUID() }, `Training for level ${String(found.level)}`);
      }
      const clock = Number(tables.campaign_clocks.find((c) => c.campaign_id === found.campaign_id)?.seconds ?? 0);
      const was = structuredClone(found);
      Object.assign(found, { state: 'allowed', started_clock: clock, version: Number(found.version) + 1 });
      log('trainings', was, structuredClone(found), tag);
      const before = structuredClone(asked);
      Object.assign(asked, { status: 'answered', answer: { kind: 'yesNo', yes: true, turns: 0, note: '' }, answered_at: new Date().toISOString(), version: Number(asked.version) + 1 });
      log('requests', before, structuredClone(asked), tag);
      return copy(found);
    },
    // Like public.not_yet_training (LU7): the GM says Not yet; the request is answered No; the training stays asked.
    not_yet_training: ({ training, note, seen_version }, tag) => {
      const found = tables.trainings.find((t) => t.id === training);
      if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
      const asked = tables.requests.find((r) => r.id === found.request_id);
      if (found.state !== 'asked' || !asked || asked.undone || asked.status !== 'waiting') return raised('That request was already answered.');
      if (isStale(found, seen_version)) return staleResult;
      const before = structuredClone(asked);
      Object.assign(asked, { status: 'answered', answer: { kind: 'yesNo', yes: false, turns: 0, note: typeof note === 'string' ? note.trim() : '' }, answered_at: new Date().toISOString(), version: Number(asked.version) + 1 });
      log('requests', before, structuredClone(asked), tag);
      return copy(asked);
    },
    // Like public.shown_mentors (LU7b): a member reads the shown mentors' words, never who each is.
    shown_mentors: ({ campaign }) => ({
      data: tables.mentors
        .filter((m) => m.campaign_id === campaign && m.shown === true && m.undone !== true && isMemberOf(campaign))
        .map(({ id, name, classes, level, trains_to, place, shown }) => ({ id, name, classes, level, trains_to: trains_to ?? null, place, shown })),
      error: null,
    }),
    // Like public.show_mentor and public.mark_mentor (LU7, lu-16, lu-19): the GM's mentor for a person, made if new
    // (with its words), then shown or marked. A repeat changes nothing.
    show_mentor: (args, tag) => mentorOn(args, tag, { shown: true }),
    mark_mentor: (args, tag) => mentorOn(args, tag, { marked: true }),
    // Like public.hide_mentor and public.unmark_mentor: the GM takes the show or the mark off (a mark off hides a person
    // the GM marked too; a pack's mentor shown from the pack stays shown).
    hide_mentor: (args, tag) => mentorOff(args, tag, { shown: false }),
    unmark_mentor: (args, tag) => {
      const found = tables.mentors.find((r) => r.id === args.mentor);
      return mentorOff(args, tag, { marked: false, shown: found?.shown === true && found.from_pack === true });
    },
    // Like public.give_xp (LU2; xp.give to characters, lu-29): each character's XP raised class by class at once, with no
    // gate (private.add_class_xp); checked whole first. A repeat of the call changes nothing and gives back every character it names.
    // mirrors: public.give_xp from 20270102002260_db_2185_characters_in_one_order.sql
    give_xp: ({ campaign, gives }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const each = Array.isArray(gives) ? (gives as Row[]) : [];
      if (each.length === 0) return raised('Choose who gets the XP.');
      if (requestTargets('actors', tag).length > 0) return { data: each.map((give) => give.actor), error: null };
      for (const give of each) {
        const actor = tables.actors.find((a) => a.id === give.actor && a.campaign_id === campaign);
        if (!actor || actor.approval !== 'approved' || actor.status === 'archived') return raised("That character isn't in play in this campaign.");
        const gains = Array.isArray(give.gains) ? give.gains : [];
        if (gains.length > (Array.isArray(actor.classes) ? actor.classes.length : 0)) return raised("That's more XP lines than the character has classes.");
        if (gains.some((g) => typeof g !== 'number' || !Number.isInteger(g) || g < 0)) return raised('XP is a whole number, 0 or more.');
      }
      const raisedIds: unknown[] = [];
      for (const give of each) {
        const actor = tables.actors.find((a) => a.id === give.actor)!;
        const classes = structuredClone(actor.classes as Row[]);
        (give.gains as number[]).forEach((g, i) => {
          if (g > 0) classes[i] = { ...classes[i], xp: Math.floor(Number(classes[i]!.xp ?? 0)) + g };
        });
        if (JSON.stringify(classes) !== JSON.stringify(actor.classes)) {
          const was = structuredClone(actor);
          actor.classes = classes;
          log('actors', was, structuredClone(actor), tag);
        }
        raisedIds.push(actor.id);
      }
      return { data: raisedIds, error: null };
    },
    // Like public.answer_encounter (EN2, …_en2_encounter_answers.sql): one record a step answered in a run, refused for
    // a card undone or dismissed, an answer that isn't the step's, or a step already answered in that run.
    answer_encounter: ({ encounter, run, kind, answer, other_name, distance, unit }, tag) => {
      const made = madeBy('encounter_answers', tag);
      if (made) return copy(tables.encounter_answers.find((a) => a.id === made.target_id));
      const card = tables.waiting_encounters.find((w) => w.id === encounter);
      if (!card || !isGmOf(card.campaign_id)) return refused("You don't have permission to do that.");
      if (card.undone) return raised('That encounter was undone.');
      if (card.state === 'dismissed') return raised('That encounter was dismissed.');
      if (!['surprise', 'distance', 'initiative', 'reaction'].includes(String(kind))) return raised("That isn't a step of an encounter.");
      if (!Number.isInteger(run) || Number(run) < 1 || Number(run) > 1000) return raised("That isn't a run of this encounter.");
      const named = trimmed(other_name);
      if (!named) return raised('Name the other side first.');
      const said = trimmed(answer) || null;
      if (kind === 'distance') {
        if (!Number.isInteger(distance) || Number(distance) < 0) return raised('The distance is a whole number, 0 or more.');
        if (!trimmed(unit)) return raised("Give the distance's unit.");
      } else if ((kind === 'surprise' && !['party', 'others', 'both', 'neither'].includes(String(said))) || (kind === 'initiative' && !['party', 'others', 'tie'].includes(String(said))) || (kind === 'reaction' && !said)) {
        return raised("That isn't an answer to that step.");
      }
      if (tables.encounter_answers.some((a) => a.encounter_id === card.id && a.run === run && a.kind === kind && !a.undone)) return raised('That step was answered. Undo it first.');
      const row: Row = {
        id: newId('answer'),
        campaign_id: card.campaign_id,
        encounter_id: card.id,
        run,
        kind,
        answer: kind === 'distance' ? null : said,
        other_name: otherSideForPlayers(tables, card, named, plainText),
        distance: kind === 'distance' ? distance : null,
        unit: kind === 'distance' ? trimmed(unit) : null,
        group_number: partySplit(card.campaign_id) ? Number(card.group_number ?? /@group(\d+)$/.exec(String(tables.check_results.find((r) => r.id === card.check_result_id)?.check_key ?? ''))?.[1] ?? 1) : null,
        undone: false,
        version: 1,
        created_by: me(),
        created_at: new Date().toISOString(),
      };
      tables.encounter_answers.push(row);
      log('encounter_answers', null, structuredClone(row), tag);
      return copy(row);
    },
    start_encounter: ({ encounter, seen_version }, tag) => settleEncounter(encounter, 'started', seen_version, tag),
    dismiss_encounter: ({ encounter, seen_version }, tag) => settleEncounter(encounter, 'dismissed', seen_version, tag),
    read_table_by_hand: ({ campaign, table_id, roll, row_text }, tag) => {
      const made = madeBy('table_reads', tag);
      if (made) return copy(tables.table_reads.find((r) => r.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!campaignTable(campaign, table_id)) return plain("That table isn't in your setting rules.");
      if (!trimmed(roll) || !trimmed(row_text)) return plain('Tap the row the dice showed.');
      const row: Row = {
        id: newId('read'),
        campaign_id: campaign,
        expedition_id: tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)?.id ?? null,
        table_id: String(table_id).trim(),
        roll: trimmed(roll),
        row_text: trimmed(row_text),
        at_seconds: clockNow(campaign),
        created_by: me(),
        undone: false,
        version: 1,
      };
      tables.table_reads.push(row);
      log('table_reads', null, structuredClone(row), tag);
      return copy(row);
    },
    // Move on (December step 4, piece c), like …_scene_2692_one_group_moves.sql: one group (group 1 when none is said) goes to the place
    // and the clock moves on, under one request: Where now?'s move, the move's record, Advance by…'s clock (lights,
    // rest answers, status timers) and the shows a return visit brings back. A repeat gives back what the first made.
    move_between_places: ({ campaign, place, turns, by_seconds, way_by, way_name, seen_version, rest, mode_id, open_route, open_label, group_no }, tag) => {
      const group = Number(group_no ?? 1);
      const clockRow = () => tables.campaign_clocks.find((c) => c.campaign_id === campaign);
      const answer = (visit: Row | undefined, back: number): Result => ({ data: { visit: visit ? { ...visit } : null, clock: clockRow() ? { ...clockRow() } : null, back_shown: back }, error: null });
      const made = madeBy('group_places', tag);
      if (made) return answer(tables.group_places.find((g) => g.id === made.target_id), tables.piece_shows.filter((s) => s.group_place_id === made.target_id && s.shown === true && !s.undone).length);
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      withGroupRows();
      const n = Number(turns);
      const by = Number(by_seconds);
      if (!Number.isInteger(n) || n < 1 || n > 1000) return plain('A move takes a whole number of turns, from 1 to 1000.');
      if (!Number.isInteger(by) || by < 1) return plain('Move the clock on by a whole amount above 0.');
      // Like the database: the seconds are the turns at the campaign's turn length (settings, time.turnMinutes; 10 without one).
      const turnMinutes = ((tables.campaigns.find((c) => c.id === campaign)?.settings as { time?: { turnMinutes?: unknown } } | undefined)?.time ?? {}).turnMinutes;
      const turnSeconds = (typeof turnMinutes === 'number' && Number.isInteger(turnMinutes) && turnMinutes > 0 ? turnMinutes : 10) * 60;
      if (by !== n * turnSeconds) return plain(`That time doesn't match the turns: a turn is ${turnSeconds / 60} minutes in this campaign.`);
      const wayBy = typeof way_by === 'string' ? way_by.trim() : '';
      const wayName = typeof way_name === 'string' ? way_name.trim() : '';
      if (wayBy.length > 60) return plain("A way's id is at most 60 characters.");
      if (wayName.length > 200) return plain("A way's name is at most 200 characters.");
      const found = placeInCampaign(campaign, place);
      if (!found) return plain("That place isn't in this campaign.");
      const expedition = tables.expeditions.find((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone);
      if (!expedition) return plain('Start an expedition first.');
      if (!tables.party_groups.some((g) => g.campaign_id === campaign && g.number === group)) return plain("That group isn't there any more.");
      // The database undoes the whole request when the clock refuses; the stand-in can't, so it checks the clock first.
      const clock = clockRow();
      if (!clock) return refused("You don't have permission to do that.");
      if (isStale(clock, seen_version)) return staleResult;
      const was = tables.group_places.find((g) => g.expedition_id === expedition.id && g.group_number === group && !g.moved_on && !g.undone);
      const visit = putGroupAt(campaign, expedition.id, group, found.id, tag);
      const record: Row = { id: newId('place-move'), campaign_id: campaign, expedition_id: expedition.id, group_number: group, group_place_id: visit.id, from_group_place_id: was?.id ?? null, way_by: wayBy || null, way_name: wayName || null, turns: n, seconds: by, undone: false, created_by: me(), created_at: new Date().toISOString() };
      tables.place_moves.push(record);
      log('place_moves', null, structuredClone(record), tag);
      const moved = moveClock(campaign, seen_version, tag, (seconds) => seconds + by, rest ?? null);
      if (moved.error) return moved;
      const back = groupRpcs.back_at_place!({ visit: visit.id }, tag);
      // A crossing (EB7, …_eb7_804_method_change.sql): the method changes in the same request, after the clock.
      if (typeof mode_id === 'string' && mode_id.trim()) {
        const changed = expeditionRpcsRest.change_expedition_method!({ expedition: expedition.id, mode_id }, tag);
        if (changed.error) return changed;
      }
      // A lock's Yes (EB8, …_eb8_805_way_states.sql, private.open_locked_way): the way stays open, in the same request.
      const lockRoute = typeof open_route === 'string' ? open_route.trim() : '';
      if (lockRoute) {
        const pack = String(found.pack_id ?? '');
        const whole = routeWholeOf(pack, lockRoute);
        if (!pack || !whole) return plain("That isn't a way of this adventure.");
        if (!isPlainObject(whole.locked)) return plain('That way has no lock.');
        if (!doorsOfLevels.wayStateKept(campaign, pack, lockRoute, 'open')) {
          addWayState(campaign, pack, lockRoute, 'open', open_label, tag);
        }
      }
      return answer(visit, Number(back.data ?? 0));
    },
    // Like public.party_moves (…_dec_4c_move_between_places.sql): the moves the reader may know of, each by its clock
    // change's id, with its turns and the names of the place arrived at and the place left as the reader may have
    // them: the GM their own names; a player the players' name once a piece of the place was shown to their group.
    party_moves: ({ campaign }) => {
      withGroupRows();
      const gm = isGmOf(campaign);
      const nameForMe = (visitId: unknown): string | null => {
        const placeId = tables.group_places.find((g) => g.id === visitId)?.place_id;
        const place = tables.places.find((p) => p.id === placeId && p.campaign_id === campaign && !p.undone);
        if (!place) return null;
        if (gm) return String(place.name);
        const shown = tables.group_places.some(
          (g) =>
            g.campaign_id === campaign && g.place_id === place.id && !g.undone && inMyGroup(campaign, Number(g.group_number)) &&
            tables.expeditions.some((x) => x.id === g.expedition_id && !x.undone) &&
            visitShown(g.id),
        );
        return shown ? plainText(String(place.players_name || place.name)) : null;
      };
      const rows = tables.place_moves
        .filter((m) => m.campaign_id === campaign && (gm || inMyGroup(campaign, Number(m.group_number))))
        .flatMap((m) => {
          const made = tables.events.find((e) => e.target_table === 'place_moves' && e.target_id === m.id && e.before === null && e.request_id && !e.reverts_event_id);
          const clock = made && tables.events.find((e) => e.request_id === made.request_id && e.target_table === 'campaign_clocks' && e.type === 'place.moveOn' && !e.reverts_event_id);
          return clock ? [{ clock_event_id: clock.id, turns: m.turns, to_name: nameForMe(m.group_place_id), from_name: nameForMe(m.from_group_place_id) }] : [];
        });
      return { data: rows.reverse(), error: null };
    },
    // mirrors: public.advance_clock from 20270102001990_town_middle_repairs.sql
    advance_clock: ({ campaign, by_seconds, seen_version, rest: sent, days }, tag) => {
      // private.leave_out_stayers.
      const going = (sent as Row | null | undefined)?.actors;
      const rest = Array.isArray(going) ? { ...(sent as Row), actors: going.filter((id) => !staysBehind(tables, id)) } : sent;
      const by = Number(by_seconds);
      if (!Number.isInteger(by) || by < 1) return plain('Move the clock on by a whole amount above 0.');
      // Like the database (20261112100000_fix_travel_day_with_clock.sql): the travel days are checked before anything
      // is written (there, a bad one rolls the whole move back), and started after the clock has moved.
      const bad = badTravelDays(days);
      if (bad) return bad;
      const moved = moveClock(campaign, seen_version, tag, (seconds) => seconds + by, rest ?? null);
      if (moved.error) return moved;
      startTravelDays(campaign, days, tag);
      return moved;
    },
    set_clock: ({ campaign, to_seconds, seen_version }, tag) => {
      const to = Number(to_seconds);
      if (!Number.isInteger(to) || to < 0) return plain("The time can't be before the clock started.");
      return moveClock(campaign, seen_version, tag, () => to);
    },
    start_session: ({ campaign }, tag) => {
      const made = madeBy('sessions', tag);
      if (made) return copy(tables.sessions.find((s) => s.id === made.target_id));
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const mine = tables.sessions.filter((s) => s.campaign_id === campaign && !s.undone);
      if (mine.some((s) => s.ended_at === null)) return plain('A session is already running.');
      const row: Row = {
        id: newId('session'),
        campaign_id: campaign,
        // The latest session's number plus 1 (FX2-14, B10), as the database's private.session_rules.
        number: (latestSession(mine) ? Number(latestSession(mine)!.number) : 0) + 1,
        started_at: new Date().toISOString(),
        ended_at: null,
        started_by: me(),
        ended_by: null,
        undone: false,
        version: 1,
      };
      tables.sessions.push(row);
      log('sessions', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like the database (M5 calendar follow-ups): "Not now" on "Which season?", kept with the campaign.
    season_not_now: ({ campaign }, tag) => {
      const row = tables.campaigns.find((c) => c.id === campaign);
      if (!row || !isGmOf(campaign)) return refused("You don't have permission to do that.");
      changeRow('campaigns', row, { season_not_now_at: new Date().toISOString() }, tag);
      return { data: row.season_not_now_at, error: null };
    },
    // Like the database (FX2-14, #755): the running session's number, else the latest's; the same number changes nothing.
    set_session_number: ({ campaign, new_number }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const to = Number(new_number);
      if (!Number.isInteger(to) || to < 1) return plain('A session number is a whole number, 1 or more.');
      const mine = tables.sessions.filter((s) => s.campaign_id === campaign && !s.undone);
      const row = mine.find((s) => s.ended_at === null) ?? latestSession(mine);
      if (!row) return plain('No session has started yet.');
      if (Number(row.number) !== to) changeRow('sessions', row, { number: to }, tag);
      return copy(row);
    },
    end_session: ({ session, seen_version }, tag) => {
      const row = tables.sessions.find((s) => s.id === session);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That session was undone.');
      if (row.ended_at !== null) return repeated(tag, row.id) ? copy(row) : plain('That session has already ended.');
      if (isStale(row, seen_version)) return staleResult;
      changeRow('sessions', row, { ended_at: new Date().toISOString(), ended_by: me() }, tag);
      return copy(row);
    },
    start_expedition: ({ campaign, mode_id, place_name, who }, tag) => beginExpedition(campaign, mode_id, place_name, null, who, tag),
    // Start at a place picked by id (M8b slice 0).
    start_expedition_at: ({ campaign, mode_id, place, who }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!place) return plain("That place isn't in this campaign.");
      return beginExpedition(campaign, mode_id, null, place, who, tag);
    },
  };
  /** The newest session by its start (the last made, on a tie), as the database orders them. */
  function latestSession(rows: Row[]): Row | undefined {
    return rows.reduce<Row | undefined>((best, r) => (!best || String(r.started_at) >= String(best.started_at) ? r : best), undefined);
  }
  /** The start's own line of where it goes: the GM's alone. */
  function keepStart(campaign: unknown, trip: Row, name: string, tag: Tag): void {
    const place: Row = { id: newId('place'), campaign_id: campaign, expedition_id: trip.id, name, mode: trip.mode, undone: false, created_by: me(), created_at: new Date(Date.now() + nextId).toISOString() };
    tables.expedition_places.push(place);
    log('expedition_places', null, structuredClone(place), tag);
  }
  // mirrors: private.travelling_groups from 20270102001780_town_2251_end_expedition_at.sql
  function travellingGroups(campaign: unknown): number[] {
    const party = activeIn(campaign).filter((a) => (a.kind ?? 'pc') === 'pc');
    return [...new Set(party.length > 0 ? party.filter((a) => !staysBehind(tables, a.id)).map((a) => groupNumberOf(a.id)) : [1])].sort((a, b) => a - b);
  }
  // mirrors: private.begin_expedition from 20270102001950_town_2272_leave.sql
  function beginExpedition(campaign: unknown, mode_id: unknown, place_name: unknown, placeId: unknown, who: unknown, tag: Tag): Result {
    {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('expeditions', tag);
      if (made) {
        const first = tables.expeditions.find((x) => x.id === made.target_id && x.campaign_id === campaign);
        return first ? copy(first) : refused("You don't have permission to do that.");
      }
      const going = Array.isArray(who) ? who : null;
      if (going?.length === 0) return raised('Pick who goes first.');
      if (tables.expeditions.some((x) => x.campaign_id === campaign && x.ended_at === null && !x.undone)) return plain('An expedition is already under way. End it first.');
      const picked = placeId ? placeInCampaign(campaign, placeId) : undefined;
      if (placeId && !picked) return plain("That place isn't in this campaign.");
      if (picked) place_name = String(picked.name);
      const row: Row = {
        id: newId('expedition'),
        campaign_id: campaign,
        session_id: tables.sessions.find((s) => s.campaign_id === campaign && s.ended_at === null && !s.undone)?.id ?? null,
        mode: String(mode_id).trim(),
        started_at: Number(tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0),
        ended_at: null,
        created_at: new Date().toISOString(),
        who_went: tables.actors
          .filter((a) => a.campaign_id === campaign && a.kind === 'pc' && a.approval === 'approved' && (a.status ?? 'active') === 'active' && (!going || going.includes(a.id)))
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
          .map((a) => a.id),
        summary: null,
        safe_paths: false,
        ended_safe: null,
        started_by: me(),
        undone: false,
        version: 1,
      };
      if (typeof place_name === 'string' && place_name.trim().length > 200) return plain("A place's name is at most 200 characters.");
      const cannotStay = going && inTowns.stayInTowns(campaign, going, tag);
      if (cannotStay) return cannotStay;
      leaving.leave(campaign, going, row.id, tag);
      tables.expeditions.push(row);
      log('expeditions', null, structuredClone(row), tag);
      // No answer, and no called rest, outlives its expedition (#1517, #1662).
      // mirrors: private.clear_rest_answers from 20261226021553_m6_1662_group_rest.sql
      for (const r of tables.character_rests) {
        if (r.campaign_id === campaign && [r.chosen_at, r.pushing_at, r.called_at, r.called_by].some((v) => v !== null)) {
          changeRow('character_rests', r, { chosen_at: null, pushing_at: null, called_at: null, called_by: null }, tag);
        }
      }
      // Like the database (M5 step 10, DG1): the optional place, the GM's alone.
      if (typeof place_name === 'string' && place_name.trim()) {
        keepStart(campaign, row, place_name.trim(), tag);
        // Like the database (M5 step 11): the place is named for the campaign, and each group is there, hidden; with a
        // list of who goes, each group that one of them is in.
        const known = picked ?? namePlace(campaign, place_name.trim(), tag);
        const party = activeIn(campaign).filter((a) => (a.kind ?? 'pc') === 'pc');
        const groups = going ? party.filter((a) => !staysBehind(tables, a.id)).map((a) => groupNumberOf(a.id)) : [1, ...tables.party_group_members.filter((m) => m.campaign_id === campaign).map((m) => Number(m.group_number))];
        for (const group of [...new Set(groups)].sort((a, b) => a - b)) putGroupAt(campaign, row.id, group, known.id, tag);
      }
      setCampaignMode(campaign, 'adventure', tag);
      return copy(row);
    }
  }
  const expeditionRpcsRest: Record<string, (args: Row, tag: Tag) => Result> = {
    end_expedition: ({ expedition, seen_version }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That expedition was undone.');
      if (row.ended_at !== null) return repeated(tag, row.id) ? copy(row) : plain('That expedition has already ended.');
      if (isStale(row, seen_version)) return staleResult;
      const now = Math.max(Number(row.started_at), Number(tables.campaign_clocks.find((c) => c.campaign_id === row.campaign_id)?.seconds ?? 0));
      changeRow('expeditions', row, { ended_at: now, summary: { seconds: now - Number(row.started_at) } }, tag);
      endSuggestions(row.campaign_id, null, 'tripEnded', tag);
      switchAtTripEnd(tables, row, changeSwitch(tag));
      // M5b step 6a (dt-2): the campaign stays in Adventure; Start downtime is its own tap.
      return copy(row);
    },
    // Fast travel (#2255), held to the database by knownRoad.scenario.ts: the party is at no place while the clock moves.
    // mirrors: public.fast_travel from 20270102001920_town_2255_known_road.sql
    fast_travel: ({ campaign, mode_id, place, travel_seconds, who }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (madeBy('expeditions', tag)) return beginExpedition(campaign, mode_id, null, null, who, tag);
      const by = travel_seconds === null || travel_seconds === undefined ? -1 : Number(travel_seconds);
      if (by < 0) return raised("The travel time can't be below 0.");
      const there = placeInCampaign(campaign, place);
      if (!there) return raised("That place isn't in this campaign.");
      return allOrNothing(() => {
        const started = beginExpedition(campaign, mode_id, null, null, who, tag);
        if (started.error) return started;
        const trip = started.data as Row;
        keepStart(campaign, trip, String(there.name), tag);
        if (by > 0) {
          const moved = moveClock(campaign, null, tag, (seconds) => seconds + by);
          if (moved.error) return moved;
        }
        for (const group of travellingGroups(campaign)) putGroupAt(campaign, trip.id, group, there.id, tag);
        return started;
      });
    },
    // End expedition at a town (#2251), held to the database by endExpeditionAt.scenario.ts.
    // mirrors: public.end_expedition_at from 20270102001780_town_2251_end_expedition_at.sql
    end_expedition_at: ({ expedition, place, place_name, transit_seconds, seen_version }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      if (row.undone) return raised('That expedition was undone.');
      if (row.ended_at !== null) return repeated(tag, row.id) ? copy(row) : raised('That expedition has already ended.');
      const transit = Number(transit_seconds ?? 0);
      if (transit < 0) return raised("The transit time can't be below 0.");
      const typed = typeof place_name === 'string' ? place_name.trim() : '';
      if (!place && !typed) return raised('Pick where the party is.');
      const picked = place ? placeInCampaign(row.campaign_id, place) : undefined;
      if (place && !picked) return raised("That place isn't in this campaign.");
      if (!place && typed.length > 200) return raised("A place's name is at most 200 characters.");
      return allOrNothing(() => {
        const there = picked ?? namePlace(row.campaign_id, typed, tag, {});
        if (transit > 0) {
          const moved = moveClock(row.campaign_id, null, tag, (seconds) => seconds + transit);
          if (moved.error) return moved;
        }
        for (const group of travellingGroups(row.campaign_id)) {
          const here = tables.group_places.find((g) => g.expedition_id === row.id && g.group_number === group && !g.moved_on && !g.undone);
          if (!here || here.place_id !== there.id) putGroupAt(row.campaign_id, row.id, group, there.id, tag);
        }
        return expeditionRpcsRest.end_expedition!({ expedition, seen_version }, tag);
      });
    },
    // Like the database (…_m5b_6a_time_in_town.sql): a full rest for every character in play, then Downtime.
    start_downtime: ({ campaign, refills }, tag) => {
      const found = tables.campaigns.find((c) => c.id === campaign);
      if (!found || !isGmOf(campaign)) return refused("You don't have permission to do that.");
      if ((found.mode ?? 'downtime') === 'downtime') return repeated(tag, found.id) ? { data: 'downtime', error: null } : plain('Downtime has already started.');
      if (tripOf(campaign)) return plain('End the expedition first.');
      for (const [who, names] of Object.entries((refills ?? {}) as Record<string, unknown>)) {
        const actor = tables.actors.find((a) => a.id === who && a.campaign_id === campaign);
        if (!actor || (actor.kind ?? 'pc') !== 'pc' || (actor.approval ?? 'approved') !== 'approved' || (actor.status ?? 'active') !== 'active' || !Array.isArray(names)) continue;
        const play = tables.character_play.find((p) => p.actor_id === who);
        const spent = (play?.uses_spent ?? {}) as Record<string, number>;
        const named = names.map(String);
        if (!play || !named.some((n) => n in spent)) continue;
        changeRow('character_play', play, { uses_spent: Object.fromEntries(Object.entries(spent).filter(([name]) => !named.includes(name))) }, tag);
      }
      setCampaignMode(campaign, 'downtime', tag);
      return { data: 'downtime', error: null };
    },
    end_downtime: ({ campaign }, tag) => {
      const found = tables.campaigns.find((c) => c.id === campaign);
      if (!found || !isGmOf(campaign)) return refused("You don't have permission to do that.");
      if ((found.mode ?? 'downtime') !== 'downtime') return repeated(tag, found.id) ? { data: found.mode, error: null } : plain("The campaign isn't in downtime.");
      setCampaignMode(campaign, 'adventure', tag);
      return { data: 'adventure', error: null };
    },
    // Use safe paths (sq-2; …_m5b_safe_paths_logged.sql): the GM's, on an expedition under way; once.
    use_safe_paths: ({ expedition }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That expedition was undone.');
      if (row.ended_at !== null) return plain('That expedition has ended.');
      if (row.safe_paths === true) return copy(row);
      changeRow('expeditions', row, { safe_paths: true }, tag);
      return copy(row);
    },
    // The method by hand or at a crossing (EB7; …_eb7_804_method_change.sql): the GM's, on an expedition under way; the
    // same method changes nothing; the step count starts from the clock now.
    change_expedition_method: ({ expedition, mode_id }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That expedition was undone.');
      if (row.ended_at !== null && row.ended_at !== undefined) return plain('That expedition has ended.');
      const picked = typeof mode_id === 'string' ? mode_id.trim() : '';
      if (picked.length < 1 || picked.length > 200) return plain('Pick an exploration method.');
      if (row.mode === picked) return copy(row);
      const now = Number(tables.campaign_clocks.find((c) => c.campaign_id === row.campaign_id)?.seconds ?? row.started_at ?? 0);
      changeRow('expeditions', row, { mode: picked, steps_from: Math.max(now, Number(row.started_at ?? 0)) }, tag);
      return copy(row);
    },
    // In a safe place? (m8b-0 delivery 5; …_m8b_0_safe_place_answer.sql): the GM's, on an ended expedition; changeable.
    answer_safe_place: ({ expedition, safe }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That expedition was undone.');
      if (row.ended_at === null || row.ended_at === undefined) return plain('End the expedition first.');
      if (typeof safe !== 'boolean') return plain('Answer Yes or No.');
      if (row.ended_safe === safe) return copy(row);
      changeRow('expeditions', row, { ended_safe: safe }, tag);
      return copy(row);
    },
    full_rest: ({ expedition, refills }, tag) => {
      const row = tables.expeditions.find((x) => x.id === expedition);
      if (!row || !isGmOf(row.campaign_id)) return refused("You don't have permission to do that.");
      if (row.undone) return plain('That expedition was undone.');
      if (row.ended_at === null) return plain('End the expedition first.');
      if ((row.summary as Row | null)?.fullRest === true) return repeated(tag, row.id) ? copy(row) : plain('The party has had its full rest.');
      for (const [who, names] of Object.entries((refills ?? {}) as Record<string, unknown>)) {
        if (!(row.who_went as string[]).includes(who) || !Array.isArray(names)) continue;
        const play = tables.character_play.find((p) => p.actor_id === who);
        const spent = (play?.uses_spent ?? {}) as Record<string, number>;
        const named = names.map(String);
        if (!play || !named.some((n) => n in spent)) continue;
        changeRow('character_play', play, { uses_spent: Object.fromEntries(Object.entries(spent).filter(([name]) => !named.includes(name))) }, tag);
      }
      changeRow('expeditions', row, { summary: { ...((row.summary as Row | null) ?? {}), fullRest: true } }, tag);
      return copy(row);
    },
  };
  // One map, as before: the expedition functions after Start sit with the clock's.
  Object.assign(clockRpcs, expeditionRpcsRest);

  // Activities (M5b step 3) and camp (M5b step 4), like supabase/migrations/…_m5b_3_activities.sql,
  // …_m5b_3_undo_named.sql, …_m5b_3_known_places_campaign.sql, …_m5b_4_camp.sql, …_m5b_4_camp_night.sql and its fixes
  // (…171000 to …173000). Every call checks first and writes after, so a refusal changes nothing (the database rolls back).
  const stamp = () => new Date(Date.now() + nextId).toISOString();
  const clip = (value: unknown, most: number): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null);
  const forbidden = () => refused("You don't have permission to do that.");
  // mirrors: private.actor_in_group from 20270102001990_town_middle_repairs.sql
  const groupMemberOf = (campaign: unknown, group: number, actor: unknown) => {
    withGroupRows();
    const who = tables.actors.find((a) => a.id === actor && a.campaign_id === campaign);
    return !!who && ['pc', 'hireling'].includes(String(who.kind ?? 'pc')) && (who.approval ?? 'approved') === 'approved' && (who.status ?? 'active') === 'active' && groupNumberOf(who.id) === group && !staysBehind(tables, who.id);
  };
  // The camp this request may write to (private.camp_for_me): open, of the expedition under way, the caller's.
  const campForMe = (camp: unknown): Row | Result => {
    const found = tables.camps.find((c) => c.id === camp && !c.undone);
    if (!found || !(isGmOf(found.campaign_id) || playsInGroup(found.campaign_id, Number(found.group_number)))) return forbidden();
    if (found.expedition_id !== tripOf(found.campaign_id)?.id || (found.applied_at !== null && found.applied_at !== undefined)) return plain('That camp is over.');
    return found;
  };
  const isResult = (value: Row | Result): value is Result => 'error' in value && 'data' in value;
  // private.camp_actor: a character the caller may act for, active in the camp's group.
  const campActor = (cmp: Row, actor: unknown): Result | null => {
    if (!mayPlayActor(cmp.campaign_id, actor)) return forbidden();
    if (!groupMemberOf(cmp.campaign_id, Number(cmp.group_number), actor)) return plain('Only someone in the camp can do that.');
    return null;
  };
  // private.use_up_line, checked first (null: fine) and then done: the line goes with the last (the log keeps a copy).
  const upMessage = (who: unknown, lineId: unknown, howMany: unknown): string | null => {
    const got = tables.inventory_lines.find((l) => l.id === lineId);
    if (!got || got.actor_id !== who || (got.approval ?? 'approved') !== 'approved') return "That isn't in their pack.";
    if (typeof howMany !== 'number' || !Number.isInteger(howMany) || howMany < 1 || howMany > Number(got.qty)) return `How many must be a whole number from 1 to ${String(got.qty)}.`;
    return null;
  };
  const takeUp = (lineId: unknown, howMany: number, tag: Tag): Row => {
    const got = tables.inventory_lines.find((l) => l.id === lineId)!;
    const was = structuredClone(got);
    if (howMany === Number(got.qty)) {
      tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== got.id);
      log('inventory_lines', structuredClone(got), null, tag);
    } else {
      changeRow('inventory_lines', got, { qty: Number(got.qty) - howMany }, tag);
    }
    return was;
  };
  const campEntry = (cmp: Row, kind: string, actor: unknown, fields: Row, tag: Tag): Row => {
    const entry: Row = {
      id: newId('camp-entry'), camp_id: cmp.id, campaign_id: cmp.campaign_id, group_number: cmp.group_number, kind, actor_id: actor, qty: 0, seconds: 0,
      at: clockNow(cmp.campaign_id), line_id: null, food_name: null, food_kind: null, from_pot: false, outcome: null, detail: [], created_by: me(),
      undone: false, version: 1, created_at: stamp(), updated_at: stamp(), ...fields,
    };
    tables.camp_entries.push(entry);
    log('camp_entries', null, structuredClone(entry), tag);
    return entry;
  };
  const sumOf = (cmp: Row, kind: string) => tables.camp_entries.filter((e) => e.camp_id === cmp.id && e.kind === kind && !e.undone).reduce((sum, e) => sum + Number(e.qty), 0);
  const potMeals = (cmp: Row) => tables.camp_entries.filter((e) => e.camp_id === cmp.id && e.kind === 'meal' && e.from_pot === true && !e.undone).length;
  const enteredBy = (table: 'camp_entries' | 'activity_runs' | 'camps', tag: Tag, may: (row: Row) => boolean): Result | null => {
    const made = madeBy(table, tag);
    return made ? givenAgain(tables[table].find((r) => r.id === made.target_id), may) : null;
  };
  // mirrors: private.camp_entry_again from 20270102000900_db_2487_repeated_request_check.sql
  const campEntryAgain = (tag: Tag) =>
    enteredBy('camp_entries', tag, (e) => isGmOf(e.campaign_id) || (inMyGroup(e.campaign_id, Number(e.group_number)) && mayPlayActor(e.campaign_id, e.actor_id)));
  /** The campaign's rules sets as private.campaign_rules_sets orders them, the top one last (option choices aren't applied here). `kept` false: less what a pack keeps for the GM. */
  const rulesSetsOf = (campaign: unknown, kept = true): Row[] => {
    const homebrew = (cp: Row) => (tables.packs.find((p) => p.id === cp.pack_id)?.kind === 'homebrew' ? 1 : 0);
    return tables.campaign_packs
      .filter((link) => link.campaign_id === campaign)
      .sort((x, y) => homebrew(x) - homebrew(y) || Number(x.priority ?? 0) - Number(y.priority ?? 0))
      .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet'))
      .map((e) => ({ ...((e.data ?? {}) as Row), ...((kept ? (tables.library_entry_secrets.find((x) => x.id === e.id)?.data ?? {}) : {}) as Row) }));
  };
  // Like private.activity_who (ac-1): the activity's `who` in the highest rules set with a readable mode (as
  // campaign_rules_sets orders them: the homebrew on top, then priority; a pack's secret half merged in; option choices
  // aren't applied here); not found: 'one'.
  const activityWho = (campaign: unknown, activityId: unknown): string => {
    const sets = rulesSetsOf(campaign);
    const modesOf = (set: Row) => {
      const exploration = set.exploration as Row | undefined;
      return Array.isArray(exploration?.modes) ? (exploration.modes as Row[]) : [];
    };
    // Like private.mode_readable: an id, and a step with a whole value and a unit.
    const readable = (m: Row) => {
      const step = m.step as Row | undefined;
      return typeof m.id === 'string' && m.id !== '' && Number.isInteger(step?.value) && Number(step?.value) > 0 && typeof step?.unit === 'string' && step.unit !== '';
    };
    const chosen = [...sets].reverse().find((set) => modesOf(set).some(readable));
    const found = (chosen ? modesOf(chosen) : []).flatMap((m) => (Array.isArray(m.activities) ? (m.activities as Row[]) : [])).filter((x) => x.id === activityId);
    return found.length > 0 && found.every((x) => x.who === 'several' || x.who === 'party') ? String(found[0]!.who) : 'one';
  };
  // Like private.actor_is_mine (ac-1): a character or hireling the caller's user owns.
  const actorIsMine = (id: unknown) => tables.actors.some((x) => x.id === id && x.owner_type === 'user' && x.owner_user_id === me());
  const waysOnTheMap = mapWays(tables, {
    shownMaps: (campaign, asPlayer) => (groupRpcs.map_for_players!({ campaign, as_player: asPlayer }, null).data ?? []) as Row[],
    waysOn: (campaign, asPlayer) => (campRpcs.campaign_ways_on!({ campaign, as_player: asPlayer }, null).data ?? []) as Row[],
    currentVisit,
    entryNow,
    placeShown,
  });
  const campRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    // activity.apply: the cost off today's budget and the yield into the finder's pack, in one request.
    // mirrors: public.apply_activity from 20270102002220_scene_2685_watchers.sql
    apply_activity: (a, tag) => {
      const done = enteredBy('activity_runs', tag, (r) =>
        isGmOf(r.campaign_id) ||
        (playsInGroup(r.campaign_id, Number(r.group_number)) &&
          (activityWho(r.campaign_id, r.activity_id) !== 'one' || [...(r.actor_ids as unknown[]), ...(r.finder_id ? [r.finder_id] : [])].every(actorIsMine))));
      if (done) return done;
      const campaign = a.campaign;
      const group = Number(a.group_no);
      if (!(isGmOf(campaign) || playsInGroup(campaign, group))) return forbidden();
      const trip = tripOf(campaign);
      if (!trip) return plain('Start an expedition first.');
      const actors = Array.isArray(a.actors) ? (a.actors as unknown[]) : [];
      if (actors.length === 0) return plain("Pick who's acting.");
      if (!actors.every((who) => groupMemberOf(campaign, group, who))) return plain('Everyone acting must be in the group.');
      // ac-1: in an activity one character does, a player names only their own characters and hirelings.
      if (!isGmOf(campaign) && activityWho(campaign, a.activity_id) === 'one' && ![...actors, ...(a.finder ? [a.finder] : [])].every(actorIsMine)) return forbidden();
      if (!['worked', 'failed', 'done'].includes(String(a.outcome))) return plain('Say how it went.');
      const spend = a.spend;
      if (typeof spend !== 'number' || !Number.isInteger(spend) || spend < 0 || spend > 100000) return plain('A whole number of points, 0 or more, is needed.');
      const qty = a.yield_qty === undefined || a.yield_qty === null ? 0 : Number(a.yield_qty);
      if (!Number.isInteger(qty) || qty < 0 || qty > 100000) return plain('How many must be a whole number, 0 or more.');
      if (qty > 0) {
        if (!a.finder || !actors.includes(a.finder)) return plain('The finder must be one of those acting.');
        if (!a.yield_entry || typeof a.yield_name !== 'string' || !a.yield_name.trim()) return plain("That item isn't in the setting rules.");
        // #1588: an entry that is gone has no face to name the find by, only the device's word for it.
        if (!tables.library_entries.some((e) => e.id === a.yield_entry)) return plain("That item isn't in the setting rules.");
      }
      const travel = spend > 0 ? travelRowOf(campaign, group) : undefined;
      if (spend > 0 && !travel) return plain('Start the day first.');
      const lineId = qty > 0 ? `line-${crypto.randomUUID()}` : null;
      // #1588: the find first, named as the pack shows it (its face while unidentified); the run takes that name.
      const line = lineId
        ? copyItemDetails(
            {
              id: lineId, campaign_id: campaign, location_id: null, actor_id: a.finder, library_entry_id: a.yield_entry, name: String(a.yield_name).trim().slice(0, 200),
              category: typeof a.yield_category === 'string' ? a.yield_category : '', weight_coin: a.yield_weight ?? null, slots: a.yield_slots ?? null,
              stack: Math.max(1, Number(a.yield_stack ?? 1)), container_line_id: null, equipped: false, cost: '', notes: '', item_data: {},
              source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0,
              spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, qty, how_got: 'found',
              created_at: stamp(), version: 1,
            },
            tables,
          )
        : null;
      if (lineId && !line) return plain("That item isn't in this campaign's setting rules.");
      if (line) {
        Object.assign(line, storedLine(line, null));
        tables.inventory_lines.push(line);
        log('inventory_lines', null, structuredClone(line), tag);
      }
      const run: Row = {
        id: newId('activity-run'), campaign_id: campaign, expedition_id: trip.id, group_number: group, travel_group_id: travel?.id ?? null, day: travel?.day ?? null,
        activity_id: String(a.activity_id).trim().slice(0, 200), activity_name: String(a.activity_name).trim().slice(0, 200), actor_ids: [...actors],
        rolls: Array.isArray(a.rolls) ? a.rolls : [], outcome: a.outcome, spent: spend, finder_id: lineId ? a.finder : null, yield_line_id: lineId,
        yield_name: line ? line.name : null, yield_qty: lineId ? qty : 0, created_by: me(), undone: false, version: 1,
        created_at: stamp(), updated_at: stamp(),
      };
      tables.activity_runs.push(run);
      log('activity_runs', null, structuredClone(run), tag);
      if (travel) changeRow('travel_groups', travel, { spent: Math.min(100000, Number(travel.spent) + spend) }, tag);
      return copy(run);
    },
    // activity.undo: the yield out (while untouched), the points back, the run marked undone; each linked to its change.
    undo_activity: ({ run_id }, tag) => {
      const run = tables.activity_runs.find((r) => r.id === run_id);
      if (!run || !(isGmOf(run.campaign_id) || (isMemberOf(run.campaign_id) && run.created_by === me() && !onlyWatches(run.campaign_id)))) return forbidden();
      if (run.undone) return plain('That was already undone.');
      const madeEvent = tables.events.filter((e) => e.target_table === 'activity_runs' && e.target_id === run.id && e.before === null).sort((x, y) => Number(x.seq) - Number(y.seq))[0];
      const request = madeEvent?.request_id ?? null;
      const author = madeEvent?.actor_user_id ?? null;
      const line = run.yield_line_id ? tables.inventory_lines.find((l) => l.id === run.yield_line_id) : undefined;
      // The line as the activity made it, in every column, with no later change that stands, no light on it and nothing inside it (yu-1; 20261226000510_audit_60e_find_touched.sql).
      const asMade = tables.events.find((e) => e.target_table === 'inventory_lines' && e.target_id === run.yield_line_id && e.before === null && (e.request_id ?? null) === request)?.after as Row | undefined;
      const touched = (l: Row) =>
        (asMade ? Object.keys(asMade).some((k) => k !== 'updated_at' && k !== 'version' && JSON.stringify(l[k]) !== JSON.stringify(asMade[k])) : Number(l.version ?? 1) > 1) ||
        tables.character_lights.some((light) => light.line_id === l.id) ||
        tables.events.some(
          (e) =>
            ['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === l.id && (e.request_id ?? null) !== request && !e.reverts_event_id &&
            !tables.events.some((u) => u.reverts_event_id === e.id && !tables.events.some((uu) => uu.reverts_event_id === u.id)),
        ) ||
        tables.inventory_lines.some((inside) => inside.container_line_id === l.id);
      if (run.yield_line_id && (!line || line.actor_id !== run.finder_id || Number(line.qty) !== Number(run.yield_qty) || line.container_line_id || touched(line))) {
        return plain(`That's changed since: the ${String(run.yield_name)} was used or moved. Undo the later change first.`);
      }
      const travel = Number(run.spent) > 0 && run.travel_group_id ? tables.travel_groups.find((t) => t.id === run.travel_group_id) : undefined;
      if (Number(run.spent) > 0 && run.travel_group_id && (!travel || travel.undone || travel.day !== run.day)) return plain('A new day has started: that can\'t be undone now.');
      const linked = (table: string, id: unknown, byAuthor: boolean) =>
        tables.events
          .filter((e) => e.target_table === table && e.target_id === id && (table !== 'inventory_lines' || e.before === null) &&(e.request_id ?? null) === request && (!byAuthor || (e.actor_user_id ?? null) === author))
          .sort((x, y) => (table === 'inventory_lines' ? Number(x.seq) - Number(y.seq) : Number(y.seq) - Number(x.seq)))[0] ?? madeEvent;
      if (line) {
        const gone = structuredClone(line);
        tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== line.id);
        log('inventory_lines', gone, null, tag, linked('inventory_lines', line.id, false));
      }
      if (travel) {
        const was = structuredClone(travel);
        Object.assign(travel, { spent: Math.max(0, Number(travel.spent) - Number(run.spent)), version: Number(travel.version) + 1 });
        log('travel_groups', was, structuredClone(travel), tag, linked('travel_groups', travel.id, true));
      }
      const was = structuredClone(run);
      Object.assign(run, { undone: true, version: Number(run.version) + 1 });
      log('activity_runs', was, structuredClone(run), tag, madeEvent);
      return copy(run);
    },
    // camp.open: one camp per group per evening; the same evening again gives back the one open.
    // mirrors: public.open_camp from 20270102002220_scene_2685_watchers.sql
    open_camp: (a, tag) => {
      const done = enteredBy('camps', tag, ofItsGroup);
      if (done) return done;
      const group = Number(a.group_no);
      if (!(isGmOf(a.campaign) || playsInGroup(a.campaign, group))) return forbidden();
      const trip = tripOf(a.campaign);
      if (!trip) return plain('Start an expedition first.');
      if (typeof a.day !== 'number' || a.day < 0) return plain('Which day is it?');
      withGroupRows();
      const open = tables.camps.find((c) => c.expedition_id === trip.id && c.group_number === group && c.day === a.day && !c.undone);
      if (open) return copy(open);
      // The GM alone is refused beside an open night: a player's refusal would tell of it (20261227000035_scene_n10_no_camp_beside_night.sql).
      if (((groupRpcs.group_nights_now!({ campaign: a.campaign }, null).data ?? []) as Row[]).some((n) => Number(n.group_number) === group)) return plain('The party rests until morning. End the night, or put it away.');
      const row: Row = {
        id: newId('camp'), campaign_id: a.campaign, expedition_id: trip.id, group_number: group, day: a.day, quick: a.quick === true, fire_type_id: clip(a.fire_type_id, 200),
        fire_name: clip(a.fire_name, 200), fuel_item: clip(a.fuel_item, 200), applied_at: null, created_by: me(), undone: false, version: 1, created_at: stamp(), updated_at: stamp(),
      };
      tables.camps.push(row);
      log('camps', null, structuredClone(row), tag);
      return copy(row);
    },
    // camp.fuel: bundles of firewood off a line in a character's pack onto the fire.
    // mirrors: public.add_camp_fuel from 20270102000900_db_2487_repeated_request_check.sql
    add_camp_fuel: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.actor);
      if (refusal) return refusal;
      if (cmp.fuel_item === null || cmp.fuel_item === undefined) return plain('This camp has no campfire.');
      const each = a.seconds_each;
      if (typeof each !== 'number' || each < 0 || each > 100000000) return plain('How long a bundle burns must be a whole number of seconds.');
      const wood = tables.inventory_lines.find((l) => l.id === a.line);
      if (!wood || wood.source_entry_id !== cmp.fuel_item) return plain("That isn't firewood.");
      const why = upMessage(a.actor, a.line, a.qty);
      if (why) return plain(why);
      const qty = Number(a.qty);
      const used = takeUp(a.line, qty, tag);
      return copy(campEntry(cmp, 'fuel', a.actor, { qty, seconds: qty * each, line_id: used.id, food_name: String(used.name).slice(0, 200) }, tag));
    },
    // camp.cook: the cook's ingredients become portions in the pot.
    // mirrors: public.cook_at_camp from 20270102000900_db_2487_repeated_request_check.sql
    cook_at_camp: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.cook);
      if (refusal) return refusal;
      const portions = a.portions;
      if (typeof portions !== 'number' || !Number.isInteger(portions) || portions < 0 || portions > 1000) return plain('How many portions must be a whole number, 0 or more.');
      if (!Array.isArray(a.ingredients) || a.ingredients.length === 0) return plain('Pick what to cook.');
      const items = a.ingredients as Row[];
      for (const item of items) {
        const why = upMessage(a.cook, item.line, item.qty);
        if (why) return plain(why);
      }
      const said = items.map((item) => {
        const used = takeUp(item.line, Number(item.qty), tag);
        return { line: used.id, name: used.name, qty: Number(item.qty) };
      });
      return copy(campEntry(cmp, 'cook', a.cook, { qty: portions, detail: said }, tag));
    },
    // camp.talk: campfire talk worked or it didn't.
    // mirrors: public.camp_talk from 20270102000900_db_2487_repeated_request_check.sql
    camp_talk: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.actor);
      if (refusal) return refusal;
      if (a.outcome !== 'worked' && a.outcome !== 'failed') return plain('Say how it went.');
      return copy(campEntry(cmp, 'talk', a.actor, { outcome: a.outcome }, tag));
    },
    // camp.eat: a portion from the pot, or one of a food line in their own pack; once each per camp.
    // mirrors: public.eat_at_camp from 20270102000900_db_2487_repeated_request_check.sql
    eat_at_camp: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.actor);
      if (refusal) return refusal;
      if (tables.camp_entries.some((e) => e.camp_id === cmp.id && e.kind === 'meal' && e.actor_id === a.actor && !e.undone)) return plain('They have eaten already.');
      const pot = a.from_pot === true;
      let fields: Row;
      if (pot) {
        if (sumOf(cmp, 'cook') <= potMeals(cmp)) return plain('The pot is empty.');
        fields = { qty: 1, from_pot: true, food_kind: 'cooked' };
      } else {
        if (!a.line) return plain('Pick what they eat.');
        const why = upMessage(a.actor, a.line, 1);
        if (why) return plain(why);
        const food = takeUp(a.line, 1, tag);
        const kind = (food.item_data as Row | null)?.food;
        fields = { qty: 1, line_id: food.id, food_name: String(food.name).slice(0, 200), food_kind: kind === 'cooked' || kind === 'fresh' || kind === 'preserved' ? kind : null };
      }
      return copy(campEntry(cmp, 'meal', a.actor, fields, tag));
    },
    // camp.watches: the group's watch order, 1 to 3 of the group's characters a watch, each once (the newest stands).
    // mirrors: public.set_camp_watches from 20270102000900_db_2487_repeated_request_check.sql
    set_camp_watches: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.actor);
      if (refusal) return refusal;
      if (!Array.isArray(a.watches) || a.watches.length > 24) return plain('The watches must be a list.');
      const seen: unknown[] = [];
      for (const one of a.watches as unknown[]) {
        if (!Array.isArray(one) || one.length < 1 || one.length > 3) return plain('Each watch holds 1 to 3 characters.');
        for (const who of one) {
          if (!groupMemberOf(cmp.campaign_id, Number(cmp.group_number), who) || seen.includes(who)) return plain("Each watch is the group's own characters, each once.");
          seen.push(who);
        }
      }
      return copy(campEntry(cmp, 'watches', a.actor, { detail: structuredClone(a.watches) }, tag));
    },
    // camp.sleep: one character's sleep; only the GM sets the difficulty (a permission refusal, …173000).
    // mirrors: public.camp_sleep from 20270102000900_db_2487_repeated_request_check.sql
    camp_sleep: (a, tag) => {
      const done = campEntryAgain(tag);
      if (done) return done;
      const cmp = campForMe(a.camp);
      if (isResult(cmp)) return cmp;
      const refusal = campActor(cmp, a.actor);
      if (refusal) return refusal;
      const difficulty = clip(a.difficulty, 200);
      if (difficulty && !isGmOf(cmp.campaign_id)) return refused('Only the GM changes how hard sleep is.');
      const outcome = a.outcome === undefined ? null : a.outcome;
      if (outcome !== null && outcome !== 'good' && outcome !== 'bad') return plain('Say how they slept.');
      if (!difficulty && outcome === null) return plain('Say how they slept.');
      const roll = clip(a.roll, 40);
      return copy(campEntry(cmp, 'sleep', a.actor, { outcome, detail: [{ ...(difficulty ? { difficulty } : {}), ...(roll ? { roll } : {}) }] }, tag));
    },
    // encounter.watch: Which watch? on a night hit's waiting card, the GM's.
    set_encounter_watch: ({ encounter, watch, seen_version }, tag) => {
      const row = tables.waiting_encounters.find((w) => w.id === encounter && w.state === 'waiting' && !w.undone);
      if (!row || !isGmOf(row.campaign_id)) return forbidden();
      if (isStale(row, seen_version)) return staleResult;
      changeRow('waiting_encounters', row, { watch: typeof watch === 'string' ? watch.trim().slice(0, 200) || null : null }, tag);
      return copy(row);
    },
    // Like public.campaign_ways_on (mc-28, …_dec_hd2_ways_on_read.sql): for each group the reader is in (the GM:
    // every group), the routes leaving its current place when that place came from a pack still attached. Never a
    // hidden route (anything but a plain false or absent `hidden`, read on the whole entry); the far end's place and
    // players' name only once something of it has been shown to the group, else null; no pack ids. And no row at all
    // for a group until something of the place it is at now has been shown to it (mc-28b), on any visit (mc-28c). Shown: as
    // private.place_shown says, a row of the book's text or an old piece (the final review of the Scene, N7).
    // Since sf-9 (…_sf_9_ways_on_number_elsewhere.sql; sf-19): `to_number`, the far place's map number (its location's
    // `key`, when text), only for a place explored or whose container (`parentId`) the group knows: one of its visits
    // stood at that container or inside it, at any depth, shown or not; with no container, at a place that has none
    // either. Else `elsewhere` is true and no number is sent. And `to_area_name` (#122's ⚑ 1), only when not elsewhere:
    // the players' name of that container, the `players_name` of the campaign's place made from it, else the pack's
    // `playerView.name` when text; never the container's own name, and null when it was given neither.
    // Since the review of #122: the container is named only when it is an Area (its `type`, as every reader reads it,
    // trimmed and read by its pack's format version, is an Area: a version 1 to 3 pack's `site`, a version 4 pack's
    // `area`; p2p-1, lb-18; …_place_words_357_stored_types.sql) or the group has itself explored it (something of it
    // shown): a visit alone names an Area only, never a Location.
    // A far place whose `parentId` the pack files among its GM-only fields leads elsewhere unless explored, and has no
    // number either way; a visited place that hides its own does not count as standing in no Area. A players' name
    // that is only blanks is no name.
    // Each of the campaign's places is matched by the id its entry has now (…_renamed_place_reads_465.sql), and so are the
    // ids a route names (…_renamed_route_ends_465.sql).
    // `to_number` is the GM's own, null for a player and where the GM reads as one (sfm-3, #2045).
    // mirrors: public.campaign_ways_on from 20270102000005_speed_2310_players_scene_plans.sql
    campaign_ways_on: ({ campaign, as_player }) => {
      if (!isMemberOf(campaign)) return { data: [], error: null };
      withGroupRows();
      const gm = isGmOf(campaign);
      const plainFalse = (value: unknown) => value === undefined || value === false;
      const rows: Row[] = [];
      for (const g of tables.party_groups) {
        const group = Number(g.number);
        if (g.campaign_id !== campaign || !(gm || inMyGroup(campaign, group))) continue;
        const visit = tables.group_places
          .filter((v) => v.campaign_id === campaign && Number(v.group_number) === group && !v.undone && !v.moved_on)
          .filter((v) => tables.expeditions.some((x) => x.id === v.expedition_id && x.ended_at === null && !x.undone))
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        const here = visit && tables.places.find((p) => p.id === visit.place_id && !p.undone && p.pack_entry_id);
        if (!here || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === here.pack_id)) continue;
        // Whether something of a place is shown to this group, as the place's card decides it: a row of the book's text too.
        const shownToGroup = (placeId: unknown) => placeShown(campaign, group, placeId);
        // mc-28b and mc-28c (2026-11-12): no ways at all for a group until something of the place it is at now has
        // been shown to it, on this visit or an earlier one.
        if (!shownToGroup(here.id)) continue;
        // #2086 (…_ways_2086_switched_off.sql): a place that is itself off in the campaign keeps all its ways.
        const hereEntry = locationNow(tables, here.pack_id, here.pack_entry_id);
        const hereOff = !!hereEntry && !entryInPlay(tables, campaign, hereEntry);
        for (const r of tables.library_entries) {
          if (r.pack_id !== here.pack_id || r.kind !== 'route') continue;
          const whole = { ...((r.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === r.id)?.data ?? {}) as Row) };
          // EB8 (…_eb8_805_way_states.sql; elb-7 A): a route with `onlyAfter` (an object) waits for the GM to open it in
          // this campaign; once opened it is sent even when `hidden` (#805's ⚑ 1, ruled A, …_elb_805_reveal_on_open.sql).
          const waits = isPlainObject(whole.onlyAfter);
          const opened = waits && doorsOfLevels.wayStateKept(campaign, here.pack_id, r.pack_entry_id, 'opened');
          // DT3 (…_dt_a_944_dungeon_turn.sql, way.reveal): a hidden route the GM has shown in this campaign is sent too.
          const revealed = doorsOfLevels.wayShown(campaign, here.pack_id, r.pack_entry_id);
          // Hidden as the doors of a level read it (…_ways_2025_one_hidden_rule.sql, …_doors_1955_updates_and_own_states.sql).
          if (doorsOfLevels.wayHidden(here.pack_id, r.pack_entry_id) && !opened && !revealed) continue;
          const end = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
          const isHere = (named: unknown) => end(named) === here.pack_entry_id || end(named) === entryNow(here.pack_id, here.pack_entry_id);
          const leaves = isHere(whole.from);
          if (!leaves && !(isHere(whole.to) && plainFalse(whole.oneWay))) continue;
          // #311 (…_sf_311_ways_on_opens_after.sql; F5, ruled A): a route whose `opensAfter` names a place is sent only
          // once any group of the campaign has stood there (visit and expedition not undone), as openRoutes decides.
          const opensAfter = end(whole.opensAfter);
          if (
            opensAfter &&
            !tables.group_places.some(
              (v) =>
                v.campaign_id === campaign && !v.undone &&
                tables.expeditions.some((x) => x.id === v.expedition_id && !x.undone) &&
                tables.places.some((q) => q.id === v.place_id && q.pack_id === here.pack_id && entryNow(q.pack_id, q.pack_entry_id) === entryNow(here.pack_id, opensAfter)),
            )
          )
            continue;
          // A closed `onlyAfter` way is never sent (above, `waits`).
          if (waits && !opened) continue;
          const farEntry = String(entryNow(here.pack_id, leaves ? end(whole.to) : end(whole.from)));
          const madeFrom = (entryId: string) => tables.places.filter((p) => p.campaign_id === campaign && p.pack_id === here.pack_id && p.pack_entry_id && entryNow(p.pack_id, p.pack_entry_id) === entryId && !p.undone);
          // FX3-2 (…_fx3_932_ways_on_left_landing.sql, narrowed to the group as the spec says, FX3 review Important 3):
          // no way back to a landing place. The far end is its Area's arrival place (the nearest Area up its chain, the
          // far end included, each entry read whole) and this group has a visit there, not undone, moved on: not sent.
          const packVersion = Number(tables.packs.find((p) => p.id === here.pack_id)?.format_version ?? 1);
          const wholeEntry = (e: Row) => ({ ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets.find((x) => x.id === e.id)?.data ?? {}) as Row) });
          const farArea = fakeChain(here.pack_id, farEntry).map(wholeEntry).find((d) => typeof d.type === 'string' && placeTypeOf(d.type.trim(), packVersion) === 'area');
          const leftByGroup = madeFrom(farEntry).some((p) =>
            tables.group_places.some((v) => v.campaign_id === campaign && v.place_id === p.id && Number(v.group_number) === group && !v.undone && v.moved_on === true),
          );
          if (farArea && end(farArea.arrivalId) === farEntry && leftByGroup) continue;
          // #2086: neither a way that is off nor one to a place that is off; to a place the campaign has already, a way
          // whose part alone is off stays.
          const had = madeFrom(farEntry).length > 0;
          // sf-9, sf-19: the far place as the pack has it, read here and never sent as written.
          const farLocation = tables.library_entries.find((e) => e.pack_id === here.pack_id && e.kind === 'location' && e.pack_entry_id === farEntry);
          if (!hereOff && !(entryInPlay(tables, campaign, r, had) && (had || !farLocation || entryInPlay(tables, campaign, farLocation)))) continue;
          const far = byOwnId(madeFrom(farEntry).filter((p) => shownToGroup(p.id)), farEntry);
          // mc-28a: how the way is travelled and how long it takes, the four fields alone, and the mode its time is for
          // (#1661). The route's reader also keeps a way's `icon` (pf-25), which the database does not send.
          // From the part players may read: a `travel` kept for the GM is not sent (#2025).
          const ways = routeWays(((r.data ?? {}) as Row).travel).map(({ by, name, value, unit, mode }) => ({ by, name, value, unit, ...(mode ? { mode } : {}) }));
          const containerOf = (entry: Row) => end((entry.data as Row | undefined)?.parentId);
          // Whether the pack hides where an entry sits: its GM-only part holds `parentId`.
          const hidesContainer = (entry: Row | undefined) => !!entry && 'parentId' in ((tables.library_entry_secrets.find((x) => x.id === entry.id)?.data ?? {}) as Row);
          const farHidden = hidesContainer(farLocation);
          const farContainer = farLocation && !farHidden ? containerOf(farLocation) : '';
          const beenAt = (placeId: unknown) =>
            tables.group_places.some(
              (v) => v.campaign_id === campaign && v.place_id === placeId && Number(v.group_number) === group && !v.undone && tables.expeditions.some((x) => x.id === v.expedition_id && !x.undone),
            );
          const known =
            !!far ||
            (!!farLocation &&
              !farHidden &&
              tables.places.some(
                (q) =>
                  q.campaign_id === campaign && q.pack_id === here.pack_id && q.pack_entry_id && !q.undone && beenAt(q.id) &&
                  fakeChain(q.pack_id, q.pack_entry_id).some((c, depth) =>
                    farContainer === '' ? depth === 0 && containerOf(c) === '' && !hidesContainer(c) : farContainer === c.pack_entry_id || farContainer === containerOf(c),
                  ),
              ));
          const farKey = (farLocation?.data as Row | undefined)?.key;
          const number = known && !farHidden && typeof farKey === 'string' ? farKey.trim().slice(0, 200) || null : null;
          // #122's ⚑ 1: the Area's players' name, only one given for players, only when the way does not lead elsewhere,
          // and only for an Area or a place the group has itself explored.
          const areaPlaces = madeFrom(farContainer);
          const areaPlace = byOwnId(areaPlaces, farContainer);
          const areaEntry = tables.library_entries.find((e) => e.pack_id === here.pack_id && e.kind === 'location' && e.pack_entry_id === farContainer);
          const packAreaName = areaEntry && !namedInDoubt(campaign, here.pack_id, areaEntry.pack_entry_id) && ((areaEntry.data as Row | undefined)?.playerView as Row | undefined)?.name;
          const areaType = (areaEntry?.data as Row | undefined)?.type;
          // An Area by its pack's format version (lb-18, E-D8; …_place_words_357_stored_types.sql): `site` before 4, `area` in 4.
          const areaPackVersion = Number(tables.packs.find((p) => p.id === here.pack_id)?.format_version ?? 1);
          const nameable = (typeof areaType === 'string' && placeTypeOf(areaType.trim(), areaPackVersion) === 'area') || areaPlaces.some((a) => shownToGroup(a.id));
          const areaName =
            known && farContainer !== '' && nameable
              ? plainText((typeof areaPlace?.players_name === 'string' && areaPlace.players_name.trim()) || (typeof packAreaName === 'string' && packAreaName.trim().slice(0, 200)) || '') || null
              : null;
          rows.push({ group_number: group, route_id: r.id, to_place_id: far?.id ?? null, to_name: far ? plainText(String(far.players_name || far.name)) : null, ways, to_number: gm && !as_player ? number : null, elsewhere: !known, to_area_name: areaName });
        }
      }
      rows.sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(a.route_id).localeCompare(String(b.route_id)));
      return { data: rows, error: null };
    },
    // Where a player's ways lead on their map (#2390): src/testing/fakeDb/mapWays.ts.
    map_ways_for_players: (args) => ({ data: waysOnTheMap(args), error: null }),
    // What the players know: the places shown to the reader's groups across the campaign, the current expedition's first.
    // mirrors: public.known_places_campaign from 20270102000005_speed_2310_players_scene_plans.sql
    known_places_campaign: ({ campaign, as_player }) => {
      const rows: Row[] = [];
      const readsGroup = (group: number) =>
        as_player == null ? inMyGroup(campaign, group) : groupsRead(campaign, as_player).includes(group);
      for (const gp of tables.group_places) {
        if (gp.campaign_id !== campaign || gp.undone || !readsGroup(Number(gp.group_number))) continue;
        const x = tables.expeditions.find((e) => e.id === gp.expedition_id && !e.undone);
        const place = tables.places.find((p) => p.id === gp.place_id && !p.undone);
        if (!x || !place) continue;
        for (const s of tables.piece_shows) {
          const pc = s.group_place_id === gp.id && s.shown === true && !s.undone ? tables.place_pieces.find((p) => p.id === s.piece_id && !p.undone) : undefined;
          if (!pc || !readable(gp, pc)) continue;
          rows.push({
            expedition_id: x.id, current: x.ended_at === null, expedition_started: x.started_at, visit_id: gp.id, group_number: gp.group_number, place_id: place.id, place_name: plainText(String(place.players_name || place.name)),
            visited_at: gp.created_at, piece_id: pc.id, kind: toldPieceKind(pc.kind), body: plainText(String(pc.body)), lead: pc.lead == null ? null : plainText(String(pc.lead)), _x: x.created_at, _s: s.shown_at, _sid: s.id,
          });
        }
      }
      const by = (k: string, r: Row) => String(r[k] ?? '');
      rows.sort(
        (p, q) =>
          Number(q.current) - Number(p.current) || by('_x', q).localeCompare(by('_x', p)) || by('visited_at', p).localeCompare(by('visited_at', q)) || by('visit_id', p).localeCompare(by('visit_id', q)) ||
          by('_s', p).localeCompare(by('_s', q)) || by('_sid', p).localeCompare(by('_sid', q)),
      );
      return { data: rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith('_')))), error: null };
    },
  };
  // Like the database (supabase/migrations/…_dec_6b_purse_commands.sql): the purse commands. Who is asking is checked
  // first (refused as "not allowed", so a refusal never says what an unreadable purse holds); a purse never goes below
  // zero ("<Name> has <n> <coin>.", code GR422, with its detail); the same request sent again changes nothing.
  const purseOf = (campaign: unknown, actor: unknown, location: unknown): Row | undefined => {
    if ((actor ? 1 : 0) + (location ? 1 : 0) !== 1) return undefined;
    // The database makes a purse with its character: one is there for a coin command that no read came before.
    withPurseRows();
    return tables.purses.find((p) => p.campaign_id === campaign && (actor ? p.actor_id === actor : p.location_id === location));
  };
  const actorOfPurse = (p: Row) => (p.actor_id ? tables.actors.find((a) => a.id === p.actor_id) : undefined);
  // An archived character's purse follows its pack: only the GM changes it (the lead, 2026-11-13).
  const ownsPurse = (p: Row) => !!p.actor_id && isMemberOf(p.campaign_id) && purseOwner(p) === me() && actorOfPurse(p)?.status !== 'archived' && actorOfPurse(p)?.approval === 'approved';
  const othersDraft = (p: Row) => {
    const actor = actorOfPurse(p);
    return !!actor && actor.approval === 'draft' && actor.owner_user_id !== me();
  };
  const mayReceiveCoin = (p: Row) => {
    if (p.location_id) return true;
    const actor = actorOfPurse(p);
    return actor?.approval === 'approved' && (actor.status !== 'archived' || isGmOf(p.campaign_id));
  };
  const isAmount = (coins: unknown): coins is Record<string, number> =>
    !!coins && typeof coins === 'object' && !Array.isArray(coins) && Object.keys(coins).length > 0 &&
    Object.entries(coins as Row).every(([key, n]) => key.length > 0 && key.length <= 40 && key.trim() === key && Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 999_999_999);
  /** The purse's coin after the change, or the refusal; checks every coin before changing any. */
  const changedCoins = (p: Row, coins: Record<string, number>, sign: 1 | -1): { coins: Row } | { refusal: Result } => {
    const held = { ...((p.coins ?? {}) as Record<string, number>) };
    const dead = sign === 1 ? deadReceiver(tables.actors, p.actor_id) : null;
    if (dead) return { refusal: dead };
    const name = String(actorOfPurse(p)?.name ?? (p.location_id ? 'The stash' : 'That purse'));
    for (const key of Object.keys(coins).sort()) {
      const has = Number(held[key] ?? 0);
      const left = has + sign * coins[key]!;
      if (left < 0) {
        return { refusal: { data: null, error: { message: `${name} has ${has} ${key}.`, code: 'GR422', details: JSON.stringify({ name, coin: key, has }) } as never } };
      }
      if (left > 999_999_999) {
        return { refusal: { data: null, error: { message: `${name} can't hold more than 999,999,999 ${key}.`, code: 'GR423', details: JSON.stringify({ name, coin: key, most: 999_999_999 }) } as never } };
      }
      if (left === 0) delete held[key];
      else held[key] = left;
    }
    return { coins: held };
  };
  /** Like private.coin_counterpart: a move's line keeps the other side ("with:<character id>" or "with:stash"). */
  const movePurse = (p: Row, coins: Row, tag: Tag, other: Row) => writePurse(p, coins, tag, `with:${String(other.actor_id ?? 'stash')}`);
  /** Writes a purse and its line, the line named by the function and carrying the function's own words (never the header's). */
  const writePurse = (p: Row, coins: Row, tag: Tag, whatFor: string | null, reverting?: Row) => {
    const was = structuredClone(p);
    p.coins = coins;
    p.version = Number(p.version ?? 1) + 1;
    log('purses', was, structuredClone(p), tag ? { ...tag, whatFor } : null, reverting);
  };
  const coinAtStart = startingCoin<Tag>({
    events: () => tables.events,
    purseOf: (campaign, actor) => purseOf(campaign, actor, null),
    rulesSets: rulesSetsOf,
    changed: changedCoins,
    write: (purse, coins, tag, reverting) => writePurse(purse, coins, tag, null, reverting),
  });
  /** Like private.may_read_purse: the stash, any member; a character's, its owner, and the GM (not another's draft). */
  const mayReadPurseRow = (p: Row) => {
    if (!p.actor_id) return isMemberOf(p.campaign_id);
    if (isGmOf(p.campaign_id) && !othersDraft(p)) return true;
    return isMemberOf(p.campaign_id) && purseOwner(p) === me();
  };
  /** Like private.begin_coin_action: the request must carry its id; the line is named by the function, not the header. */
  const coinAction = (tag: Tag, command: string): { tag: Tag } | { refusal: Result } =>
    tag?.requestId ? { tag: { ...tag, type: command } } : { refusal: plain('That change needs its request id. Try again from the app.') };
  /** Like private.campaign_coin_keys (K16b): the coins of the top rules set that names any (valueInBase a whole 1 or more). */
  const coinKeysOf = (campaign: unknown): string[] => {
    const sets = tables.campaign_packs
      .filter((cp) => cp.campaign_id === campaign)
      .sort((a, b) => Number(a.priority ?? 0) - Number(b.priority ?? 0))
      .flatMap((cp) => tables.library_entries.filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet').map((e) => ({ ...((e.data ?? {}) as Row), ...((tables.library_entry_secrets.find((s) => s.id === e.id)?.data ?? {}) as Row) })));
    for (const rules of [...sets].reverse()) {
      const keys = (Array.isArray(rules.currency) ? (rules.currency as Row[]) : [])
        .filter((c) => c && typeof c.key === 'string' && c.key.length >= 1 && c.key.length <= 40 && c.key === c.key.trim() && Number.isInteger(c.valueInBase) && Number(c.valueInBase) >= 1)
        .map((c) => String(c.key));
      if (keys.length > 0) return [...new Set(keys)];
    }
    return [];
  };
  /**
   * Like public.give_find (K16b, pk-12; …_dec_6_k16b_send_find.sql): the GM sends things and coin to a character or the
   * stash in one request, every line `find.give` with one ids-only reason; the shape checked first; the purse's line
   * read by its readers alone. A row may be counted, and an animal given things (M5 of the Scene build, #1659).
   */
  // mirrors: public.give_find from 20270102001570_items_2285_found_look.sql
  const giveFind = (args: Row, header: Tag): Result => {
    // Like the database: every character's and the stash's purse is there (the stand-in makes them on first read).
    withPurseRows();
    const campaign = args.campaign;
    if (!me() || !isGmOf(campaign)) return refused("You don't have permission to do that.");
    const to = (args.to_actor ?? null) as string | null;
    const stash = to ? null : tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash');
    if (to && !tables.actors.some((a) => a.id === to && a.campaign_id === campaign && ['pc', 'hireling', 'animal'].includes(String(a.kind ?? 'pc')) && a.approval === 'approved')) return refused("You don't have permission to do that.");
    if (!to && !stash) return plain('This campaign has no party stash.');
    if (!tables.places.some((p) => p.id === args.place && p.campaign_id === campaign && !p.undone)) return plain("That place isn't in this campaign.");
    const things = (args.things ?? []) as Row[];
    const rows = (args.rows ?? []) as unknown[];
    if (!Array.isArray(things) || things.length > 100) return plain('Send at most 100 things, as a list.');
    const coins = (args.coins ?? {}) as Row;
    if (typeof coins !== 'object' || Array.isArray(coins)) return plain('Say the coin as whole numbers, 0 or more.');
    const keys = coinKeysOf(campaign);
    const wanted: Record<string, number> = {};
    for (const [key, n] of Object.entries(coins)) {
      if (!keys.includes(key)) return plain(`${key} isn't a coin of this setting.`);
      if (!Number.isInteger(n) || Number(n) < 0 || Number(n) > 999_999_999) return plain('Say how many: a whole number, 0 or more.');
      if (Number(n) > 0) wanted[key] = Number(n);
    }
    // A hoard's row keys, or a person's held keys (dec5-gaps E; mirrors 20261128160000_dec5_e_held_send.sql).
    const counted = Array.isArray(rows) ? rows.filter((r): r is Row => !!r && typeof r === 'object') : [];
    if (!Array.isArray(rows) || (counted.length === 0 && rows.length > 25) || rows.some((r) => !counted.includes(r as Row) && !isRowKey(r))) return plain('Send at most 25 rows of a hoard at once.');
    if (rows.length > 100) return plain('Send at most 100 things, as a list.');
    if (!counted.every((r) => isRowUnits(r, keys)) || new Set(counted.map((r) => `${String(r.key)} ${String(r.coin)}`)).size < counted.length) return plain('How many must be a whole number, 1 or more.');
    const units = counted as unknown as Asked[];
    const wholeRows = rows.filter((r): r is string => typeof r === 'string');
    const rowKeys = [...new Set(rows.map((r) => (typeof r === 'string' ? r : String((r as Row).key))))];
    for (const t of things) {
      const qty = t?.qty;
      if (!Number.isInteger(qty) || Number(qty) < 1 || Number(qty) > 100000) return plain('How many must be a whole number, 1 or more.');
      if (typeof t.libraryEntryId === 'string') {
        const entry = tables.library_entries.find((e) => e.id === t.libraryEntryId && e.kind === 'item');
        if (!entry || !tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === entry.pack_id)) return plain("That item isn't in this campaign's setting rules.");
      }
      if (t.name === undefined && typeof t.libraryEntryId === 'string') continue;
      if (typeof t.name !== 'string' || t.name.trim().length < 1 || t.name.trim().length > 200) return plain('A thing needs its words or its item.');
    }
    if (things.length === 0 && Object.keys(wanted).length === 0) return plain('Choose something to send.');
    if (Object.keys(wanted).length > 0 && tables.actors.some((a) => a.id === to && a.kind === 'animal')) return plain("An animal can't carry coin. Give it to someone else.");
    const action = coinAction(header, 'find.give');
    if ('refusal' in action) return action.refusal;
    const already = tables.events.filter((e) => e.request_id === action.tag?.requestId && e.type === 'find.give' && e.actor_user_id === me()).sort((x, y) => Number(x.seq) - Number(y.seq))[0];
    if (already) return { data: already.id, error: null };
    const tooFew = unitsRefusal(tables, campaign, args.place, units, wholeRows);
    if (tooFew) return plain(tooFew);
    // Like the database (rp-4): the party's lines name who it went to, never the place or the rows; the GM's line does.
    const coin = Object.keys(wanted).length > 0 ? { coin: true } : {};
    const reason = JSON.stringify({ find: { to, ...coin } });
    const gmFind = { to, placeId: args.place, ...coin };
    const named = JSON.stringify({ find: { ...gmFind, ...(rowKeys.length > 0 ? { rows: rowKeys } : {}) } });
    const gmReason = units.length > 0 && named.length > 500 ? JSON.stringify({ find: gmFind }) : named;
    if (gmReason.length > 500) return plain('Send at most 25 rows of a hoard at once.');
    const tag = action.tag ? { ...action.tag, whatFor: reason } : null;
    // Every check first, as the database does (its refusal rolls the request back): the purse and its new coin.
    const p = Object.keys(wanted).length > 0 ? purseOf(campaign, to, stash?.id ?? null) : null;
    if (Object.keys(wanted).length > 0 && !p) return refused("You don't have permission to do that.");
    const dead = deadReceiver(tables.actors, to);
    if (dead) return dead;
    const next = p ? changedCoins(p, wanted, 1) : null;
    if (next && 'refusal' in next) return next.refusal;
    const learned: string[] = [];
    // Which magic item each thing is (#2113); none said by an app from before.
    const items: Row[] | null = things.some((t) => 'from' in t) ? [] : null;
    for (const t of things) {
      const entry = typeof t.libraryEntryId === 'string' ? tables.library_entries.find((e) => e.id === t.libraryEntryId) : undefined;
      // private.copy_item_details, then private.keep_book_name: the name the send gives, without the item's own counting
      // words; one that starts unidentified takes the place's words as its look, where they tell nothing (#2285).
      const made = copyItemDetails(
        {
          id: newId('find-line'), campaign_id: campaign, location_id: stash?.id ?? null, actor_id: to, library_entry_id: entry?.id ?? null,
          name: String(t.name ?? '').trim(), category: '', weight_coin: null, slots: null, stack: 1, container_line_id: null, equipped: false, cost: '', notes: '',
          item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0,
          spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, qty: Number(t.qty), how_got: 'found',
          created_at: new Date().toISOString(), version: 1,
        },
        tables,
      )!;
      const facts = Object.fromEntries(Object.entries(made.item_data as Row).filter(([key]) => key !== 'unitName' && key !== 'pluralName'));
      const line: Row = entry && typeof t.name === 'string' && made.identified !== false && t.name.trim() !== made.name ? { ...made, name: t.name.trim(), item_data: facts } : entry ? underFoundLook(tables, campaign, args.place, t, made, rowKeys) : made;
      Object.assign(line, storedLine(line, null));
      tables.inventory_lines.push(line);
      log('inventory_lines', null, structuredClone(line), tag);
      if (typeof line.source_entry_id === 'string' && learnItem(campaign, line.source_entry_id)) learned.push(line.source_entry_id);
      items?.push(...writeDownSent(tables, campaign, args.place, t, line, rowKeys, () => newId('magic-item')));
    }
    if (p && next && !('refusal' in next)) writePurse(p, next.coins, action.tag, reason);
    // The GM's line, with the items the send taught the party (for the Undo).
    nextSeq();
    tables.events.push({
      id: `event-${seq}`, seq, campaign_id: campaign, type: 'find.give', level: 'simple', actor_user_id: me(), target_table: 'places', target_id: args.place,
      before: null, after: { learned, ...(units.length > 0 ? { rows: rowKeys, units: structuredClone(units) } : {}), ...(items ? { items } : {}) }, fiat: false, reason: gmReason, reverts_event_id: null, audience: 'gm', owner_user_id: null, reveal_at: 'now',
      // Later than every pack's last save, even one of the same moment.
      request_id: action.tag?.requestId ?? null, created_at: new Date(Math.max(Date.now(), ...tables.packs.map((p) => (Date.parse(String(p.updated_at)) || 0) + 1))).toISOString(),
    });
    tieSentMagic(tables, tables.events.at(-1)!);
    const first = tables.events.filter((e) => e.request_id === action.tag?.requestId && e.type === 'find.give').sort((x, y) => Number(x.seq) - Number(y.seq))[0];
    return { data: first?.id ?? null, error: null };
  };
  const asOwnFind = (own: boolean, run: () => Result): Result => {
    ownFind = own;
    try {
      return run();
    } finally {
      ownFind = false;
    }
  };
  /** Like public.undo_find (K16b): the GM's Undo of a send, whole, only while nothing it made has changed since. */
  const undoFind = (args: Row, header: Tag): Result => {
    withPurseRows();
    const picked = tables.events.find((e) => e.id === args.event_id);
    if (!picked || !isGmOf(picked.campaign_id)) return refused("You don't have permission to do that.");
    if (picked.type !== 'find.give' || !picked.request_id || picked.reverts_event_id) return plain("That can't be undone.");
    const action = coinAction(header, 'find.undo');
    if ('refusal' in action) return action.refusal;
    const sent = tables.events.filter((e) => e.campaign_id === picked.campaign_id && e.request_id === picked.request_id).sort((x, y) => Number(x.seq) - Number(y.seq));
    if (tables.events.some((r) => r.reverts_event_id && sent.some((e) => e.id === r.reverts_event_id))) return plain('That was already undone.');
    const made = sent.filter((e) => e.type === 'find.give' && e.target_table === 'inventory_lines' && e.before === null);
    for (const change of made) {
      const line = tables.inventory_lines.find((l) => l.id === change.target_id);
      const later = tables.events.some(
        (e) => e.campaign_id === picked.campaign_id && ['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === change.target_id && Number(e.seq) > Number(change.seq) && e.request_id !== picked.request_id,
      );
      const holds = tables.inventory_lines.some((l) => l.container_line_id === change.target_id);
      if (!line || later || holds) return plain("That's changed since. Undo the later change first.");
    }
    const coinLine = sent.find((e) => e.type === 'find.give' && e.target_table === 'purses');
    const added: Record<string, number> = {};
    let purse: Row | undefined;
    if (coinLine) {
      const was = ((coinLine.before as Row | null)?.coins ?? {}) as Record<string, number>;
      const now = ((coinLine.after as Row | null)?.coins ?? {}) as Record<string, number>;
      for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
        const n = Number(now[key] ?? 0) - Number(was[key] ?? 0);
        if (n > 0) added[key] = n;
      }
      purse = tables.purses.find((p) => p.id === coinLine.target_id);
      const held = (purse?.coins ?? {}) as Record<string, number>;
      if (!purse || Object.entries(added).some(([key, n]) => Number(held[key] ?? 0) < n)) return plain("That's changed since. Undo the later change first.");
    }
    // Every check first, as the database does: the coin's return too, before any line is removed.
    const back = purse && coinLine && Object.keys(added).length > 0 ? changedCoins(purse, added, -1) : null;
    if (back && 'refusal' in back) return back.refusal;
    for (const change of made) {
      const line = tables.inventory_lines.find((l) => l.id === change.target_id)!;
      tables.inventory_lines = tables.inventory_lines.filter((l) => l.id !== line.id);
      log('inventory_lines', structuredClone(line), null, action.tag, change);
    }
    // Like the database (K16b): an item the send taught the party is unknown again once no line holds it; a known item
    // removed still moves the seen stamp (…_st2_1199_known_items_read.sql), so every device reads its packs again.
    const gmLine = sent.find((e) => e.type === 'find.give' && e.target_table === 'places');
    const learned = ((gmLine?.after as Row | null)?.learned ?? []) as string[];
    for (const item of learned) {
      if (tables.inventory_lines.some((l) => l.campaign_id === picked.campaign_id && l.source_entry_id === item)) continue;
      const before = tables.known_items.length;
      tables.known_items = tables.known_items.filter((k) => !(k.campaign_id === picked.campaign_id && k.item_id === item));
      if (tables.known_items.length < before) {
        const revs = revsOf(picked.campaign_id);
        revs.seen_rev = Number(revs.seen_rev ?? 0) + 1;
      }
    }
    if (purse && coinLine && back) {
      const next = back;
      const was = structuredClone(purse);
      purse.coins = next.coins;
      purse.version = Number(purse.version ?? 1) + 1;
      log('purses', was, structuredClone(purse), action.tag, coinLine);
    }
    return { data: null, error: null };
  };
  // The GM's mentor list (LU7's mentor functions, LU10): a person (a pack's, or a character of the campaign) and words.
  const mentorOn = ({ campaign, mentor }: Row, tag: Tag, patch: Row): Result => {
    if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
    const m = (mentor ?? {}) as Row;
    const same = (r: Row) => r.campaign_id === campaign && !r.undone && (r.actor_id ?? null) === (m.actorId ?? null) && (r.pack_id ?? null) === (m.packId ?? null) && (r.entry_id ?? null) === (m.entryId ?? null);
    const standing = tables.mentors.find(same);
    const sent = typeof m.name === 'string' ? m.name.trim() : '';
    const name = m.packId ? mentorName(tables, m.packId, m.entryId, sent, patch.shown === true || standing?.shown === true, plainText) : sent;
    if (name === null && sent) return raised("The pack keeps this person's name from players.");
    if (standing) {
      if (Object.entries(patch).every(([k, v]) => standing[k] === v) && (!name || standing.name === name)) return copy(standing);
      const was = structuredClone(standing);
      Object.assign(standing, patch, (patch.shown === true || patch.marked === true) && name ? { name } : {}, { version: Number(standing.version) + 1 });
      log('mentors', was, structuredClone(standing), tag);
      return copy(standing);
    }
    if (!name) return raised("Say the mentor's name, in 200 characters or fewer.");
    const row: Row = {
      // Like the database: only a pack's mentor the GM shows joins the list as the pack's (`from_pack`); one marked first does not.
      id: newId('mentor'), campaign_id: campaign, pack_id: m.packId ?? null, entry_id: m.entryId ?? null, actor_id: m.actorId ?? null, from_pack: !!m.packId && patch.shown === true, marked: false, shown: false,
      name, classes: m.classes ?? 'any', level: m.level ?? 1, trains_to: m.trainsTo ?? null, place: m.place ?? '', undone: false, version: 1, created_by: me(), created_at: new Date().toISOString(), ...patch,
    };
    tables.mentors.push(row);
    log('mentors', null, structuredClone(row), tag);
    return copy(row);
  };
  const mentorOff = ({ mentor, seen_version }: Row, tag: Tag, patch: Row): Result => {
    const found = tables.mentors.find((r) => r.id === mentor);
    if (!found || !isGmOf(found.campaign_id)) return refused("You don't have permission to do that.");
    if (isStale(found, seen_version)) return staleResult;
    if (Object.entries(patch).every(([k, v]) => found[k] === v)) return copy(found);
    const was = structuredClone(found);
    Object.assign(found, patch, { version: Number(found.version) + 1 });
    log('mentors', was, structuredClone(found), tag);
    return copy(found);
  };
  // Like private.close_added_note (#1825): the mark of a player's note, up to the newest line at most `through`; none
  // when nothing in the note is that old.
  const closeAddedNote = ({ campaign, player, through }: Row, tag: Tag): Row | null => {
    const newest = playerAdds(tables, campaign, player, putAwayUpTo(tables, campaign, player), Number(through ?? 0)).at(-1);
    if (!newest) return null;
    const row: Row = { id: newId('added-note-mark'), campaign_id: campaign, player_user_id: player, through_seq: newest.seq, undone: false, created_at: rowMoment(seq), updated_at: rowMoment(seq) };
    tables.added_note_marks.push(row);
    log('added_note_marks', null, structuredClone(row), tag);
    return row;
  };
  const purseRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    added_notes: ({ campaign }) => ({
      data: isGmOf(campaign) ? addedNotes(tables, campaign, tables.members.filter((m) => m.campaign_id === campaign && m.base_role !== 'gm').map((m) => m.user_id)) : [],
      error: null,
    }),
    put_added_away: (args, tag) => {
      if (!args.player || !isGmOf(args.campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('added_note_marks', tag)?.target_id;
      const kept = (made ? null : closeAddedNote(args, tag)) ?? markThatStands(tables, args.campaign, args.player, made);
      return kept ? copy(kept) : plain('There is no note to put away.');
    },
    take_back_added: (args, header) => {
      if (!args.player || !isGmOf(args.campaign)) return refused("You don't have permission to do that.");
      const made = madeBy('added_note_marks', header);
      if (made) return { data: takeBackAnswer(tables, tables.added_note_marks.find((m) => m.id === made.target_id)!), error: null };
      const action = coinAction(header, 'added.takeBack');
      if ('refusal' in action) return action.refusal;
      const since = putAwayUpTo(tables, args.campaign, args.player);
      const mark = closeAddedNote(args, action.tag);
      if (!mark) return plain('That note is already put away.');
      const { points, purses, lines } = takenBack(tables, playerAdds(tables, args.campaign, args.player, since, Number(mark.through_seq)));
      for (const { hero, moved } of points) movedPoints.putPointsBack(hero, moved, action.tag);
      for (const { purse, back, added } of purses) {
        const next = changedCoins(purse, back, -1);
        if ('coins' in next) writePurse(purse, next.coins, action.tag, JSON.stringify({ added }));
      }
      for (const { line, n, added, of } of lines) {
        const tag = action.tag ? { ...action.tag, whatFor: JSON.stringify({ added, of }) } : null;
        if (n < Number(line.qty)) countOn(line, Number(line.qty) - n, tag);
        else {
          const was = structuredClone(line);
          tables.inventory_lines.splice(tables.inventory_lines.indexOf(line), 1);
          tables.inventory_line_secrets = tables.inventory_line_secrets.filter((s) => s.id !== line.id);
          for (const inside of tables.inventory_lines) if (inside.container_line_id === line.id) inside.container_line_id = null;
          log('inventory_lines', was, null, tag);
        }
      }
      return { data: takeBackAnswer(tables, mark), error: null };
    },
    give_find: giveFind,
    // mirrors: public.give_find_in_encounter from 20270102002060_town_2278_who_is_in_it.sql
    give_find_in_encounter: ({ encounter, ...sent }, tag) => {
      const card = tables.waiting_encounters.find((w) => w.id === encounter && w.campaign_id === sent.campaign);
      if (!card || !isGmOf(card.campaign_id)) return refused("You don't have permission to do that.");
      return asOwnFind(Array.isArray(card.who) && !!sent.to_actor, () => giveFind(sent, tag));
    },
    // mirrors: public.undo_find from 20270102002060_town_2278_who_is_in_it.sql
    undo_find: (args, tag) => {
      const picked = tables.events.find((e) => e.id === args.event_id);
      const own = tables.events.some((e) => !!picked?.request_id && e.request_id === picked.request_id && e.type === 'find.give' && e.target_table === 'inventory_lines' && e.before === null && e.audience !== 'all');
      return asOwnFind(own, () => undoFind(args, tag));
    },
    // Like public.destroy_treasure (M5 of the Scene build): the GM marks units of a thing at a place as gone.
    // mirrors: public.destroy_treasure from 20261226021544_m5_1659_part_of_a_stack.sql
    destroy_treasure: ({ campaign, the_place, the_key, how_many, of_all, thing_name }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!tables.places.some((p) => p.id === the_place && p.campaign_id === campaign && !p.undone)) return plain("That place isn't in this campaign.");
      if (!Number.isInteger(how_many) || !Number.isInteger(of_all) || Number(how_many) < 1 || Number(how_many) > Number(of_all)) return plain('How many must be a whole number, 1 or more.');
      const asked = { key: the_key, qty: how_many, of: of_all };
      if (!isRowUnits(asked, [])) return plain('Only a thing found here can be destroyed.');
      const name = typeof thing_name === 'string' ? thing_name.trim() : '';
      if (name.length < 1 || name.length > 200) return plain('A thing needs its words or its item.');
      const made = madeBy('place_units_gone', tag);
      if (made) return copy(tables.place_units_gone.find((g) => g.id === made.target_id));
      const tooFew = unitsRefusal(tables, campaign, the_place, [asked], []);
      if (tooFew) return plain(tooFew);
      const at = new Date().toISOString();
      const row: Row = { id: newId('units-gone'), campaign_id: campaign, place_id: the_place, row_key: the_key, coin: null, qty: how_many, name, given_to: null, undone: false, created_at: at, updated_at: at };
      tables.place_units_gone.push(row);
      log('place_units_gone', null, structuredClone(row), tag);
      return copy(row);
    },
    // Like public.give_treasure_outside (#1732): the GM gives units of a treasure to someone outside the party.
    // mirrors: public.give_treasure_outside from 20261226021546_give_1732_outside_the_party.sql
    give_treasure_outside: ({ campaign, the_place, to_whom, units, thing_name }, tag) => {
      if (!isGmOf(campaign)) return refused("You don't have permission to do that.");
      if (!tables.places.some((p) => p.id === the_place && p.campaign_id === campaign && !p.undone)) return plain("That place isn't in this campaign.");
      const who = typeof to_whom === 'string' ? to_whom.trim() : '';
      if (!who) return plain('Say who or what it goes to.');
      if ([...who].length > 100) return plain('A name is at most 100 characters.');
      const name = typeof thing_name === 'string' ? thing_name.trim() : '';
      if (name.length < 1 || name.length > 200) return plain('A thing needs its words or its item.');
      if (!Array.isArray(units) || units.length === 0) return plain('Choose something to send.');
      if (units.length > 100) return plain('Send at most 100 things, as a list.');
      const coinKeys = coinKeysOf(campaign);
      const asked = units.filter((u): u is Asked => isRowUnits(u, coinKeys));
      if (asked.length < units.length || new Set(asked.map((u) => `${u.key} ${u.coin ?? ''}`)).size < asked.length) return plain('How many must be a whole number, 1 or more.');
      const made = madeBy('place_units_gone', tag);
      if (made) return copy(tables.place_units_gone.find((g) => g.id === made.target_id));
      const tooFew = unitsRefusal(tables, campaign, the_place, asked, []);
      if (tooFew) return plain(tooFew);
      const at = new Date().toISOString();
      const rows = asked.map((u): Row => ({ id: newId('units-gone'), campaign_id: campaign, place_id: the_place, row_key: u.key, coin: u.coin ?? null, qty: u.qty, name, given_to: who, undone: false, created_at: at, updated_at: at }));
      for (const row of rows) {
        tables.place_units_gone.push(row);
        log('place_units_gone', null, structuredClone(row), tag);
      }
      return copy(rows[0]);
    },
    purse_add: (args, header) => {
      const p = purseOf(args.campaign, args.actor, args.location);
      // mirrors: public.purse_add from 20261230000160_pack_1870_dead_purse_says_why.sql
      const mayAdd = !!p && (isGmOf(p.campaign_id) ? !othersDraft(p) : ownsPurse(p) && (actorOfPurse(p)?.kind ?? 'pc') === 'pc');
      if (!p || !mayAdd) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'purse.add');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, p.id)) return { data: null, error: null };
      if (!isAmount(args.coins)) return plain('Say how many: a whole number, 1 or more.');
      const next = changedCoins(p, args.coins, 1);
      if ('refusal' in next) return next.refusal;
      writePurse(p, next.coins, action.tag, null);
      return { data: null, error: null };
    },
    purse_remove: (args, header) => {
      const p = purseOf(args.campaign, args.actor, args.location);
      if (!p || !isGmOf(p.campaign_id) || othersDraft(p)) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'purse.remove');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, p.id)) return { data: null, error: null };
      if (!isAmount(args.coins)) return plain('Say how many: a whole number, 1 or more.');
      const next = changedCoins(p, args.coins, -1);
      if ('refusal' in next) return next.refusal;
      writePurse(p, next.coins, action.tag, null);
      return { data: null, error: null };
    },
    purse_spend: (args, header) => {
      const p = purseOf(args.campaign, args.actor, null);
      if (!p || !ownsPurse(p)) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'purse.spend');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, p.id)) return { data: null, error: null };
      if (!isAmount(args.coins)) return plain('Say how many: a whole number, 1 or more.');
      const next = changedCoins(p, args.coins, -1);
      if ('refusal' in next) return next.refusal;
      // The words come from the function's argument, never from the request's header.
      writePurse(p, next.coins, action.tag, typeof args.what_for === 'string' ? args.what_for.trim().slice(0, 500) || null : null);
      return { data: null, error: null };
    },
    purse_give: (args, header) => {
      const from = purseOf(args.campaign, args.from_actor, null);
      const to = purseOf(args.campaign, args.to_actor, args.to_location);
      if (!from || !to || from === to || !(ownsPurse(from) || (isGmOf(args.campaign) && !othersDraft(from))) || !mayReceiveCoin(to)) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'purse.give');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, from.id) || repeated(action.tag, to.id)) return { data: null, error: null };
      if (!isAmount(args.coins)) return plain('Say how many: a whole number, 1 or more.');
      const out = changedCoins(from, args.coins, -1);
      if ('refusal' in out) return out.refusal;
      const into = changedCoins(to, args.coins, 1);
      if ('refusal' in into) {
        // Like the database (the lead, 2026-11-13): to a giver who can't read the receiver's purse, nothing of it. That the
        // receiver is dead, everyone may read (KM2, #1870).
        return mayReadPurseRow(to) || deadReceiver(tables.actors, to.actor_id) ? into.refusal : { data: null, error: { message: "That give didn't go through. Nothing changed.", code: 'GR424' } as never };
      }
      movePurse(from, out.coins, action.tag, to);
      movePurse(to, into.coins, action.tag, from);
      return { data: null, error: null };
    },
    purse_take: (args, header) => {
      const from = purseOf(args.campaign, args.from_actor, args.from_location);
      const to = purseOf(args.campaign, args.to_actor, null);
      const allowed =
        !!from && !!to && from !== to && mayReceiveCoin(to) &&
        ((isGmOf(args.campaign) && !othersDraft(from)) || (ownsPurse(to) && !!from.location_id));
      if (!allowed) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'purse.take');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, from.id) || repeated(action.tag, to.id)) return { data: null, error: null };
      if (!isAmount(args.coins)) return plain('Say how many: a whole number, 1 or more.');
      const out = changedCoins(from, args.coins, -1);
      if ('refusal' in out) return out.refusal;
      const into = changedCoins(to, args.coins, 1);
      if ('refusal' in into) return into.refusal;
      movePurse(from, out.coins, action.tag, to);
      movePurse(to, into.coins, action.tag, from);
      return { data: null, error: null };
    },
    // Like public.divide_stash (MG-1; KM2, #1870): the GM or any member divides the stash
    // among approved, unarchived, living characters (each once): each coin divided and rounded down, the rest left; each thing
    // named goes loose to one of them. All checked first, so a refusal changes nothing. Answers the stash's purse.
    divide_stash: (args, header) => {
      const pot = purseOf(args.campaign, null, args.stash);
      const isStash = tables.locations.some((l) => l.id === args.stash && l.campaign_id === args.campaign && l.kind === 'stash');
      if (!pot || !isStash || !(isGmOf(args.campaign) || isMemberOf(args.campaign))) return refused("You don't have permission to do that.");
      const sharers = Array.isArray(args.sharers) ? (args.sharers as string[]) : [];
      if (sharers.length === 0) return plain('Choose who shares.');
      const deadSharer = sharers.map((id) => deadReceiver(tables.actors, id)).find((no) => no);
      const openPc = (id: string) => tables.actors.some((a) => a.id === id && a.campaign_id === args.campaign && a.kind === 'pc' && a.approval === 'approved' && a.status !== 'archived');
      if (new Set(sharers).size !== sharers.length || !sharers.every(openPc)) return refused("You don't have permission to do that.");
      if (deadSharer) return deadSharer;
      const things = Array.isArray(args.things) ? (args.things as Row[]) : [];
      if (new Set(things.map((t) => t.line)).size !== things.length) return plain("That can't be divided.");
      if (things.some((t) => !sharers.includes(String(t.to)))) return refused("You don't have permission to do that.");
      const receivers = sharers.map((id) => purseOf(args.campaign, id, null));
      if (receivers.some((p) => !p)) return refused("You don't have permission to do that.");
      const action = coinAction(header, 'stash.divide');
      if ('refusal' in action) return action.refusal;
      if (repeated(action.tag, pot.id) || things.some((t) => repeated(action.tag, t.line))) return { data: pot.id, error: null };
      const coinList = (coins: unknown) => JSON.stringify(Object.entries((coins ?? {}) as Row).sort(([a], [b]) => a.localeCompare(b)));
      if (args.seen_coins != null && coinList(pot.coins) !== coinList(args.seen_coins)) return staleResult;
      const lines = things.map((t) => tables.inventory_lines.find((l) => l.id === t.line && l.campaign_id === args.campaign && l.location_id === args.stash));
      if (lines.some((l) => !l)) return staleResult;
      const held = (pot.coins ?? {}) as Record<string, number>;
      const share = Object.fromEntries(Object.entries(held).filter(([, n]) => n >= sharers.length).map(([k, n]) => [k, Math.floor(n / sharers.length)]));
      if (Object.keys(share).length > 0) {
        const out = changedCoins(pot, Object.fromEntries(Object.entries(share).map(([k, n]) => [k, n * sharers.length])), -1);
        if ('refusal' in out) return out.refusal;
        const into = receivers.map((p) => changedCoins(p!, share, 1));
        const over = into.find((r) => 'refusal' in r);
        if (over && 'refusal' in over) return over.refusal;
        writePurse(pot, out.coins, action.tag, null);
        receivers.forEach((p, i) => writePurse(p!, (into[i] as { coins: Row }).coins, action.tag, 'with:stash'));
      }
      things.forEach((t, i) => changeRow('inventory_lines', lines[i]!, { actor_id: t.to, location_id: null, container_line_id: null, equipped: false }, action.tag));
      return { data: pot.id, error: null };
    },
  };
  const rpcs: Record<string, (args: Row, tag?: Tag) => Result> = {
    ...companyRpcs,
    ...ruleRpcs,
    // Like the database (ruled 2026-10-29, A4): the GM gets every exception as stored; a player only those for entries of
    // the pack a player may read, by the entry's own name, empty for an item that starts unidentified (the stand-in
    // doesn't model which items and patches a player may read).
    // mirrors: public.campaign_exceptions from 20261226021540_fix_2103_link_marks_for_players.sql
    campaign_exceptions: ({ campaign }) => {
      if (!isMemberOf(campaign)) return { data: [], error: null };
      withSecretsRows();
      const gm = isGmOf(campaign);
      const unidentified = unidentifiedCategories(tables, campaign);
      const forPlayers = (row: Row): Row => {
        const pack = tables.campaign_packs.find((cp) => cp.id === row.id)?.pack_id;
        return Object.fromEntries(
          Object.keys((row.overrides ?? {}) as Row).flatMap((key) => {
            const at = key.indexOf(':');
            const entry = tables.library_entries.find((e) => e.pack_id === pack && e.kind === key.slice(0, at) && e.pack_entry_id === key.slice(at + 1));
            const data = (entry?.data ?? {}) as Row;
            if (!entry || !playerFacingEntry(entry.kind as EntryKind, data)) return [];
            const whole = { ...data, ...((tables.library_entry_secrets.find((x) => x.id === entry.id)?.data ?? {}) as Row) };
            return [[key, entry.kind === 'item' && startsUnidentified(whole, unidentified) ? '' : playerLinkText(String(entry.name), [])]];
          }),
        );
      };
      return {
        data: tables.campaign_pack_secrets.filter((row) => row.campaign_id === campaign).map((row) => ({ id: row.id, overrides: gm ? row.overrides : forPlayers(row) })),
        error: null,
      };
    },
    // Like public.campaign_library (hd-2, …_dec_hd2_ways_on_read.sql): the entries of the campaign's packs as the
    // reader may see them in THIS campaign: the GM all of them; another member the player-facing ones (a patch's
    // items judged by this campaign's packs alone) and the tables a pack opens; nobody else anything. The readable
    // part only. (The fake doesn't model which items a campaign has opened: a member reads every item of its packs.)
    // A player's rows follow the rule for link marks (#2103) and keep the book's style marks (#2505).
    // A patch on a category of items comes with the ids it may be read for (#461, patchesByItem).
    // mirrors: private.library_read from 20270102002130_patches_1788_left_over.sql
    campaign_library: ({ campaign, packs, after_id, page_size }) => {
      if (!isMemberOf(campaign)) return { data: [], error: null };
      const gm = isGmOf(campaign);
      // closeItemsUntilKnown: a player reads an item only once the party has held it (ST2, #1199).
      const itemOpen = (id: unknown) => !closedItemCampaigns.has(String(campaign)) || tables.known_items.some((k) => k.campaign_id === campaign && k.item_id === id);
      const closed = (e: Row) => !gm && e.kind === 'item' && !itemOpen(e.pack_entry_id);
      const byItem = gm ? () => undefined : patchesByItem(tables, campaign, itemOpen);
      // The row as the reader gets it: its own data, unless a player reads one with a mark.
      const asRead = (e: Row): Row => {
        if (gm || !(holdsMark(e.data) || holdsMark(e.name))) return e;
        const open = linksOpenToPlayers(tables, campaign, linkTargets(JSON.stringify(e.data)), itemOpen, unidentifiedCategories(tables, campaign));
        // An unidentified item's face (data made by libraryFaces, not the row's own) is plain words, as the database gives it.
        // (A patch's data may be a copy too, with the ids of patchesByItem; it keeps the book's marks.)
        const face = e.kind !== 'patch' && !tables.library_entries.some((own) => own.id === e.id && own.data === e.data);
        return { ...e, name: playerLinkText(String(e.name), []), data: face ? playerLinkMarks(e.data, []) : playerMarkedData(e.data, open) };
      };
      const attached = tables.campaign_packs
        .filter((cp) => cp.campaign_id === campaign && (!Array.isArray(packs) || packs.includes(cp.pack_id)))
        .map((cp) => cp.pack_id);
      const faceOf = gm ? (e: Row) => ({ name: e.name, data: e.data }) : libraryFaces(tables, campaign);
      return {
        data: tables.library_entries
          .filter(
            (e) =>
              attached.includes(e.pack_id) &&
              !closed(e) &&
              byItem(e) !== null &&
              (gm ||
                playerFacingIn(tables, e, (c) => c === campaign) ||
                // rm-3 (…_dec_12e_rumours_gm_only.sql): never a rumours table, whatever its pack says.
                (e.kind === 'table' && (e.data as Row | undefined)?.gmOnly === false && !rumoursTable((e.data ?? {}) as Record<string, unknown>)) ||
                // LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
                (e.kind === 'gmReferencePanel' && panelOpenToPlayers(e.data))),
          )
          // A player reads an item that starts unidentified as its face (#2139). Any other is the row's own data, not a copy,
          // as a read of the table gives it here (tests change an entry in place).
          // With whether it is kept, marked removed (#316; spec review, finding 9).
          .map((e) => ({ id: e.id, pack_id: e.pack_id, kind: e.kind, pack_entry_id: e.pack_entry_id, ...faceOf(e), ...(byItem(e) ? { data: byItem(e) } : {}), removed: e.removed === true }))
          // A page by key: in id order, after `after_id`, at most `page_size` (1 to 1000).
          .sort((x, y) => (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0))
          .filter((e) => typeof after_id !== 'string' || String(e.id) > after_id)
          .slice(0, Math.min(Math.max(typeof page_size === 'number' ? page_size : 1000, 1), 1000))
          .map(asRead),
        error: null,
      };
    },
    // Like the database (M5 calendar follow-ups): members read the calendars' readable part, its words plain (#2103), with
    // whether the GM's exception prefers each one.
    // mirrors: public.campaign_calendars from 20261226021540_fix_2103_link_marks_for_players.sql
    campaign_calendars: ({ campaign }) => {
      if (!isMemberOf(campaign)) return { data: [], error: null };
      withSecretsRows();
      const links = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign);
      return {
        data: links.flatMap((cp) =>
          tables.library_entries
            .filter((e) => e.pack_id === cp.pack_id && e.kind === 'calendar')
            .map((e) => {
              const key = `calendar:${String(e.pack_entry_id)}`;
              const secret = tables.campaign_pack_secrets.find((s) => s.id === cp.id);
              return {
                id: e.id,
                pack_id: e.pack_id,
                pack_entry_id: e.pack_entry_id,
                name: playerLinkText(String(e.name), []),
                data: playerLinkMarks(structuredClone(e.data), []),
                preferred: key in ((cp.overrides ?? {}) as Row) || key in ((secret?.overrides ?? {}) as Row),
              };
            }),
        ),
        error: null,
      };
    },
    // mirrors: public.create_campaign from 20261226010140_db_1092_hold_request.sql
    create_campaign: ({ campaign_name }, tag) => {
      const name = String(campaign_name).trim();
      const user = me();
      if (!user) return { data: null, error: { message: 'Sign in first.', code: '42501' } };
      // The same request sent again gives back the campaign it made (#1607). The stand-in logs no line for a new
      // campaign, so it keeps the request itself.
      const request = tag?.requestId && tag.part !== undefined ? `${user}:${tag.requestId}:${tag.part}` : null;
      const made = request ? campaignRequests.get(request) : undefined;
      if (made) return { data: made, error: null };
      if (!name) return { data: null, error: { message: 'Give the campaign a name.' } };
      const id = addCampaign(name, user);
      if (request) campaignRequests.set(request, id);
      return { data: id, error: null };
    },
    peek_invite: ({ invite_code }) => {
      const user = me();
      if (!user) return { data: null, error: { message: 'Sign in first.', code: '42501' } };
      const invite = findInvite(String(invite_code), user);
      if (!invite) return { data: [], error: null };
      const campaign = tables.campaigns.find((c) => c.id === invite.campaign_id);
      const gm = tables.members.find((m) => m.campaign_id === invite.campaign_id && m.base_role === 'gm');
      const gmProfile = tables.profiles.find((p) => p.id === gm?.user_id);
      const alreadyMember = tables.members.some((m) => m.campaign_id === invite.campaign_id && m.user_id === user);
      return {
        data: [
          {
            campaign_id: invite.campaign_id,
            campaign_name: campaign?.name,
            gm_name: gmProfile?.display_name ?? 'your GM',
            already_member: alreadyMember,
          },
        ],
        error: null,
      };
    },
    redeem_invite: ({ invite_code }) => {
      const user = me();
      if (!user) return { data: null, error: { message: 'Sign in first.', code: '42501' } };
      const invite = findInvite(String(invite_code), user);
      // Like the database: null, not a refusal, so the failed try stays counted.
      if (!invite) return { data: null, error: null };
      const campaignId = String(invite.campaign_id);
      // Like the database: nobody joins a retired campaign.
      if (tables.campaigns.some((c) => c.id === campaignId && c.retired_at)) return { data: null, error: { message: RETIRED } };
      if (!tables.members.some((m) => m.campaign_id === campaignId && m.user_id === user)) {
        // The invite still waits (#2378): the next player joins with the same code.
        addMember(campaignId, user, 'player');
      }
      return { data: campaignId, error: null };
    },
  };

  // Like public.join_added_line and public.move_into_stack (Q2, sw-1 to sw-9): a stackable thing joins a same-name stack
  // in the same place, counted in one step; null when nothing joined (the command then goes on as before).
  const stackName = (name: unknown) => playerLinkText(String(name ?? ''), []).trim().toLowerCase().replace(/\s+/g, ' ');
  const sameStackName = (a: unknown, b: unknown) => {
    const [x, y] = [stackName(a), stackName(b)];
    const ies = (one: string, other: string) => /[^aeiou]y$/.test(one) && `${one.slice(0, -1)}ies` === other;
    return x !== '' && (x === y || `${x}s` === y || `${y}s` === x || `${x}es` === y || `${y}es` === x || ies(x, y) || ies(y, x));
  };
  const stackJoinable = (l: Row, moving = false) =>
    l.approval === 'approved' &&
    (moving || !l.equipped) &&
    !l.given_to &&
    !l.charges_hidden &&
    (l.charges_left ?? null) === null &&
    Number(l.charges_used ?? 0) === 0 &&
    !(l.item_data && typeof l.item_data === 'object' && 'charges' in (l.item_data as Row)) &&
    !l.needs_fuel &&
    (l.fuel_left_seconds ?? null) === null &&
    marksOn(l).length === 0 &&
    // mirrors: private.stack_joinable from 20270102001850_town_2265_left_items.sql
    !leftItems.cameBack(l) &&
    !tables.character_lights.some((c) => c.line_id === l.id && ((c.lit_at ?? null) !== null || (c.left_seconds ?? null) !== null));
  const mayChangeCarrierOf = (campaign: unknown, actor: unknown, location: unknown) =>
    isGmOf(campaign) ||
    (isMemberOf(campaign) &&
      (tables.locations.some((l) => l.id === location && l.campaign_id === campaign) ||
        tables.actors.some((a) => a.id === actor && a.campaign_id === campaign && a.owner_user_id === me() && a.status !== 'archived')));
  const mayReceiveAt = (campaign: unknown, actor: unknown, location: unknown) =>
    isMemberOf(campaign) &&
    (tables.locations.some((l) => l.id === location && l.campaign_id === campaign) ||
      tables.actors.some((a) => a.id === actor && a.campaign_id === campaign && (isGmOf(campaign) || ((a.approval ?? 'approved') === 'approved' && a.status !== 'archived'))));
  const joinDone = (tag: Tag): { done: boolean; line: unknown } => {
    if (!tag?.requestId) return { done: false, line: null };
    const earlier = tables.events.filter((e) => e.request_id === tag.requestId && e.actor_user_id === me() && !writtenHere(e));
    const joined = earlier.find((e) => e.target_table === 'inventory_lines' && isJoin(String(e.type), { before: e.before, after: e.after }, undoListsNow()));
    return { done: earlier.length > 0, line: joined?.target_id ?? null };
  };
  const stackAt = (campaign: unknown, actor: unknown, location: unknown, container: unknown, name: unknown, inNumbers: boolean, not: unknown = null) =>
    tables.inventory_lines.find(
      (l) =>
        l.campaign_id === campaign &&
        (l.actor_id ?? null) === (actor ?? null) &&
        (l.location_id ?? null) === (location ?? null) &&
        (l.container_line_id ?? null) === (container ?? null) &&
        l.id !== not &&
        sameStackName(l.name, name) &&
        // Only things carried in numbers (sw-10): several to a slot, or a bundle's units.
        (Number(l.stack) > 1 || Number(l.per_units ?? 1) > 1) &&
        inNumbers &&
        stackJoinable(l) &&
        (actor === null || actor === undefined || tables.actors.some((a) => a.id === actor && (a.approval ?? 'approved') === 'approved')),
    );
  const countOn = (line: Row, qty: number, tag: Parameters<EventLog>[3]) => {
    const was = structuredClone(line);
    line.qty = qty;
    line.version = Number(line.version ?? 1) + 1;
    line.updated_at = new Date(Date.now() + nextId).toISOString();
    log('inventory_lines', was, structuredClone(line), tag);
  };
  const joinRpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    join_added_line: (args, tag) => {
      const done = joinDone(tag);
      if (done.done) return { data: done.line, error: null };
      const howMany = Number(args.how_many);
      const howGot = typeof args.how_got === 'string' ? args.how_got : 'found';
      if (!['bought', 'found', 'given'].includes(howGot) || (howGot === 'given' && !isGmOf(args.campaign))) return { data: null, error: null };
      if (!Number.isInteger(howMany) || howMany < 1 || !args.entry || tables.inventory_lines.some((l) => l.id === args.made_id)) return { data: null, error: null };
      if (!mayChangeCarrierOf(args.campaign, args.actor, args.location)) return { data: null, error: null };
      const entry = tables.library_entries.find((e) => e.id === args.entry);
      const data = (entry?.data ?? {}) as Row;
      const used = !!entry && tables.campaign_packs.some((cp) => cp.campaign_id === args.campaign && cp.pack_id === entry.pack_id);
      if (!entry || entry.kind !== 'item' || !used || 'charges' in data) return { data: null, error: null };
      const bundled = typeof data.bundle === 'number' && data.bundle > 1;
      const name = bundled && typeof data.unitName === 'string' && data.unitName.trim() ? data.unitName : entry.name;
      const stack = typeof data.stack === 'number' && Number.isInteger(data.stack) ? data.stack : 1;
      const target = stackAt(args.campaign, args.actor ?? null, args.location ?? null, args.container ?? null, name, stack > 1 || bundled);
      if (!target) return { data: null, error: null };
      // How it was got stays on the add's own line (its reason), never on the stack.
      const words = (v: unknown, most: number) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
      const reason = JSON.stringify({ join: { howGot, cost: howGot === 'bought' ? words(args.cost, 100) : '', note: words(args.note, 300) } });
      countOn(target, Number(target.qty) + howMany, tag ? { ...tag, whatFor: reason } : tag);
      return { data: target.id, error: null };
    },
    move_into_stack: (args, tag) => {
      const done = joinDone(tag);
      if (done.done) return { data: done.line, error: null };
      const source = tables.inventory_lines.find((l) => l.id === args.line);
      const howMany = Number(args.how_many);
      if (!source || !Number.isInteger(howMany) || howMany < 1 || howMany > Number(source.qty)) return { data: null, error: null };
      if (args.seen_version !== undefined && args.seen_version !== null && args.seen_version !== source.version) return { data: null, error: null };
      if (!mayChangeCarrierOf(source.campaign_id, source.actor_id, source.location_id) || !mayReceiveAt(source.campaign_id, args.to_actor, args.to_location)) return { data: null, error: null };
      if ((!source.library_entry_id && !source.source_pack_id) || !stackJoinable(source, true) || tables.inventory_lines.some((l) => l.container_line_id === source.id)) {
        return { data: null, error: null };
      }
      const inNumbers = Number(source.stack) > 1 || Number(source.per_units ?? 1) > 1;
      const target = stackAt(source.campaign_id, args.to_actor ?? null, args.to_location ?? null, args.to_container ?? null, source.name, inNumbers, source.id);
      if (!target) return { data: null, error: null };
      if (howMany < Number(source.qty)) countOn(source, Number(source.qty) - howMany, tag);
      countOn(target, Number(target.qty) + howMany, tag);
      moveCounted(source.id, target.id, howMany);
      if (howMany === Number(source.qty)) {
        const was = structuredClone(source);
        tables.inventory_lines.splice(tables.inventory_lines.indexOf(source), 1);
        log('inventory_lines', was, null, tag);
      }
      return { data: target.id, error: null };
    },
  };

  // Like split_inventory_line: the rest stays, and the copy keeps everything the line says, in one step.
  async function splitLine(lineId: string, howMany: number, tag: string | null, seenVersion?: number): Promise<Result> {
    const tagged = (table: keyof FakeWorld['tables']) => {
      const query = db.from(table);
      if (tag) query.headers.set('x-grimoire-command', tag);
      return query;
    };
    const found = (await tagged('inventory_lines').select('*').eq('id', lineId)) as Result;
    const source = (Array.isArray(found.data) ? found.data[0] : null) as Row | null | undefined;
    if (!source) return { data: null, error: { message: "That item isn't there any more." } };
    if (seenVersion !== undefined && source.version !== seenVersion) return { data: null, error: { message: STALE, code: STALE_CODE } };
    const qty = Number(source.qty);
    if (!Number.isInteger(howMany) || howMany < 1 || howMany >= qty) return { data: null, error: { message: `How many must be a whole number from 1 to ${qty - 1}.` } };
    const left = (await tagged('inventory_lines').update({ qty: qty - howMany }).eq('id', lineId).select('id')) as Result;
    if (left.error) return left;
    // Like grimoire.splitting in the database: the part split off keeps the stack's approval (ruled 2026-10-29).
    splittingLine = source;
    const made = (await tagged('inventory_lines')
      .insert({
        campaign_id: source.campaign_id,
        actor_id: source.actor_id,
        location_id: source.location_id,
        library_entry_id: null,
        name: source.name,
        category: source.category,
        weight_coin: source.weight_coin,
        slots: source.slots,
        stack: source.stack,
        per_units: source.per_units,
        qty: howMany,
        how_got: source.how_got === 'given' && !isGmOf(source.campaign_id) ? 'found' : source.how_got,
        cost: source.cost,
        notes: source.notes,
        item_data: source.item_data,
        source_pack_id: source.source_pack_id,
        source_entry_id: source.source_entry_id,
        identified: source.identified,
        appears_as: source.appears_as,
        noticed: source.noticed,
        revealed_fields: structuredClone(source.revealed_fields),
        charges_hidden: source.charges_hidden,
        conditions: structuredClone(marksOn(source)),
        // Its face and what is told of it (#2285); a line seeded without them has none.
        ...Object.fromEntries(['identified', 'appears_as', 'noticed', 'revealed_fields'].flatMap((key) => (source[key] === undefined ? [] : [[key, structuredClone(source[key])]]))),
      })
      .select('id')) as Result;
    splittingLine = null;
    if (made.error) return made;
    const row = (Array.isArray(made.data) ? made.data[0] : made.data) as Row;
    moveCounted(lineId, row.id, howMany);
    tieMagicSplit(tables, lineId, row.id);
    return { data: row.id, error: null };
  }

  // A death (KM2, #1870): src/testing/fakeDb/characterDies.ts.
  const death = characterDeath<Tag>(tables, {
    isGm: isGmOf,
    repeated,
    purseOf,
    begin: (tag) => coinAction(tag, 'character.die'),
    douse: (actor, tag) => void lightRpcs.douse_light!({ actor }, tag),
    changed: changedCoins,
    said: (tag, words) => (tag ? { ...tag, whatFor: words } : tag),
    log,
    newLineId: () => `line-${crypto.randomUUID()}`,
    retired: { data: null, error: { message: RETIRED } },
  });

  // A player's removal (#2453): src/testing/fakeDb/removePlayer.ts.
  const removal = playerRemoval<Tag>(tables, {
    me,
    isGm: isGmOf,
    madeBefore: (tag) => madeBy('removed_players', tag)?.target_id,
    newId: () => newId('removed-player'),
    log,
    endSwitch: (actor, tag) => endSwitchOfCharacter(tables, actor, changeSwitch(tag)),
    switchBack: (was, row) => switchGivenBack(tables, was, row),
    rowOf: (line) => tables[line.target_table as (typeof LOGGED)[number]].find((r) => (r.id ?? r.actor_id) === line.target_id),
    retired: { data: null, error: { message: RETIRED } },
  });

  // Conditions on things (KM1, #1869): src/testing/fakeDb/thingMarks.ts.
  const marks = thingMarks<Tag>(tables, {
    isGm: isGmOf,
    mayChangeCarrier: mayChangeCarrierOf,
    written: (tag) => (tag?.requestId ? tables.events.filter((e) => e.request_id === tag.requestId && e.actor_user_id === me()) : []),
    split: splitLine,
    joinable: stackJoinable,
    sameName: sameStackName,
    moveCounted,
    log: (before, after, tag, reverting) => log('inventory_lines', before, after, tag, reverting),
    stale: { data: null, error: { message: STALE, code: STALE_CODE } },
  });

  // Like public.move_line (SB-6b, #888): a move in one call, run as the mover. A same-name stack takes it (move_into_stack);
  // else part of a stack is split off (splitLine) and the copy handed over, or the whole line is; the access rules judge
  // the hand-over as an update. Answers the line moved (or the stack joined) as the mover reads it; no row when nothing
  // matched a whole line, a refusal when the part split off could not be handed over.
  async function moveLine(args: Row, tag: string | null): Promise<Result> {
    const tagged = (table: keyof FakeWorld['tables']) => {
      const query = db.from(table);
      if (tag) query.headers.set('x-grimoire-command', tag);
      return query;
    };
    const joined = joinRpcs.move_into_stack!(args, readTag(new Headers(tag ? { 'x-grimoire-command': tag } : {})));
    if (joined.error) return joined;
    if (typeof joined.data === 'string') return (await tagged('inventory_lines').select('*').eq('id', joined.data)) as Result;
    const whole = args.whole === true;
    const seenVersion = args.seen_version === undefined || args.seen_version === null ? undefined : Number(args.seen_version);
    let moving = String(args.line);
    if (!whole) {
      const made = await splitLine(moving, Number(args.how_many), tag, seenVersion);
      if (made.error) return made;
      moving = String(made.data);
    }
    const patch = {
      actor_id: args.to_actor ?? null,
      location_id: args.to_location ?? null,
      container_line_id: args.to_container ?? null,
      equipped: false,
      ...(whole && seenVersion !== undefined ? { version: seenVersion } : {}),
    };
    const moved = (await tagged('inventory_lines').update(patch).eq('id', moving).select('*')) as Result;
    if (moved.error) return moved;
    const rows = Array.isArray(moved.data) ? moved.data : [];
    if (rows.length === 0 && !whole) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
    return { data: rows, error: null };
  }

  // Like cast_spell (dec-8 piece A): one casting of a ready spell spent (1) or given back (-1), never more than the
  // times it is ready nor below 0; the owner of an approved character or the GM (private.may_play). With `reversed`
  // (MP-1): only the entries memorised the reversed way count, under "~<level>:<spell>"; the level 0 book path is the
  // normal way only.
  // With `targets` or a concentration spell it puts statuses on people too (#1002; fakeDb/castStatuses.ts).
  // With `reversed_at_cast` (#2386) the cast's own line, and no other, keeps "way:reversed" as its reason.
  // mirrors: public.cast_spell from 20270102000130_magic_2386_log_cast_way.sql
  const castStatuses = castStatusesIn({ tables, log, changeRow, newId, clockNow, endAtDawn: (row) => endAtDawn(tables, row), together: inTowns.together });
  const owedPicks = pickOwedIn({ tables, me, isMember: isMemberOf, repeated, log });
  const copies = copySpellIn({ tables, log, newId, mayPlay: mayPlayActor, requestTargets, entryInPlay: castStatuses.entryInPlay, listWithBookInHand: books.listWithBookInHand });
  const movedPoints = movePointsIn({
    actors: () => tables.actors,
    me,
    repeated,
    changeActor: (row, patch, tag) => void changeRow('actors', row, patch, tag),
    classNow: (campaign, ref) => copies.entryNow(campaign, 'class', ref, ['skills']),
    rulesSets: rulesSetsOf,
  });
  async function castSpellRpc(args: Row, tag: string | null): Promise<Result> {
    const spell = String(args.spell ?? '');
    const level = Number(args.spell_level);
    const change = Number(args.change);
    if (!spell || spell.length > 200) return { data: null, error: { message: 'Which spell?' } };
    if (!Number.isInteger(level) || level < 0 || level > 99) return { data: null, error: { message: 'Which spell level?' } };
    if (change !== 1 && change !== -1) return { data: null, error: { message: 'A spell is cast, or given back, one at a time.' } };
    // An always-ready glimmer's uses a day (MG3, SB-5): passed by the app, taken only at level 0, 1 to 99.
    const uses = args.uses_per_day === undefined || args.uses_per_day === null ? null : Number(args.uses_per_day);
    if (uses !== null && (!Number.isInteger(uses) || uses < 1 || uses > 99)) return { data: null, error: { message: 'Uses a day must be a whole number from 1 to 99.' } };
    // A cast that starts a light (MG6, …_magic_loop_cast_light.sql): the light type and length passed with the cast.
    const lightType = args.light_type === undefined || args.light_type === null ? null : String(args.light_type).trim();
    if (lightType !== null && (!lightType || lightType.length > 200 || !String(args.light_name ?? '').trim() || String(args.light_name).trim().length > 200)) return { data: null, error: { message: 'Which light?' } };
    const burn = args.burn_seconds === undefined || args.burn_seconds === null ? null : Number(args.burn_seconds);
    const warn = args.warn_seconds === undefined || args.warn_seconds === null ? null : Number(args.warn_seconds);
    if ((burn !== null && burn < 1) || (warn !== null && warn < 0)) return { data: null, error: { message: 'A light burns for a whole amount of time above 0.' } };
    // Whom it goes on and how long (#1002).
    const people = Array.isArray(args.targets) ? args.targets : [];
    if (people.length > 0 && change === -1) return plain('Who a spell goes on is said when it is cast.');
    if (new Set(people).size > 50) return plain('Who is it on?');
    const timer = args.timer_seconds === undefined || args.timer_seconds === null ? null : Number(args.timer_seconds);
    if (timer !== null && (timer < 1 || timer > 3153600000)) return plain('A timer runs for a whole amount of time above 0.');
    if (String(args.timer_unit ?? '').trim().length > 40) return plain("A timer's unit is a word of up to 40 characters.");
    const figures = args.length_figures;
    if (figures !== undefined && figures !== null) {
      if (!isObject(figures) || Object.entries(figures).some(([k, v]) => !['level', 'spellLevel', 'roll'].includes(k) || typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 9999)) return plain("The length's figures are whole numbers from 1 to 9999.");
      if (Object.keys(figures).length > 0 && timer === null) return plain('Only a timed status keeps the figures of its length.');
    }
    const actor = tables.actors.find((a) => a.id === args.actor);
    const member = !!actor && tables.members.some((m) => m.campaign_id === actor.campaign_id && m.user_id === me());
    if (!actor || (actor.approval ?? 'approved') !== 'approved' || !(isGmOf(actor.campaign_id) || (member && actor.owner_user_id === me()))) return refused("You don't have permission to do that.");
    const found = tables.character_play.find((p) => p.actor_id === actor.id);
    // A repeat of the call changes nothing and gives back the castings as they are.
    const castTag = readTag(new Headers(tag ? { 'x-grimoire-command': tag } : {}));
    if (requestTargets('character_play', castTag).length > 0 || requestTargets('character_statuses', castTag).length > 0) return { data: { ...((found?.spells_cast as Row | undefined) ?? {}) }, error: null };
    const reversed = args.reversed === true;
    const key = `${reversed ? '~' : ''}${level}:${spell}`;
    if (change === -1 && castStatuses.stillOn(actor, key)) return plain('That spell put a status on someone. Take the cast back in the Log.');
    const ready = Array.isArray(found?.prepared) ? (found.prepared as { spell?: unknown; level?: unknown; reversed?: unknown }[]) : [];
    let times = ready.filter((p) => p.spell === spell && p.level === level && (p.reversed === true) === reversed).length;
    // A level-0 spell in the book but not ready is an always-ready glimmer (SB-1): counted up to its uses a day, or,
    // with none, up to 999 and never refused (the count is kept so the cast is logged; the screen shows none).
    const minor = times === 0 && level === 0 && !reversed && Array.isArray(actor.spell_book) && (actor.spell_book as unknown[]).includes(spell);
    // Not ready, above level 0: a power picked from a list, up to the limit its pack gives (#1002). The device's is not read.
    const power = times === 0 && level > 0 && !reversed ? castStatuses.powerOf(actor, spell, level) : { isPower: false, perDay: null };
    const atWill = minor || power.isPower;
    const limit = power.isPower ? power.perDay : uses;
    if (uses !== null && level !== 0 && !power.isPower) return plain('Only a level 0 spell has uses a day.');
    if (atWill) times = limit ?? 999;
    if (times === 0) return { data: null, error: { message: "That spell isn't ready." } };
    const spent = { ...((found?.spells_cast as Record<string, number> | undefined) ?? {}) };
    const now = atWill && limit === null ? Math.min(Math.min(spent[key] ?? 0, times) + change, 999) : Math.min(spent[key] ?? 0, times) + change;
    if (now > times) return { data: null, error: { message: 'Every casting of that spell is spent.' } };
    if (now < 0) return { data: null, error: { message: "That spell hasn't been cast." } };
    const effect = change === 1 ? castStatuses.plan(args, actor) : { write: null };
    if ('refusal' in effect) return raised(effect.refusal);
    if (now === 0) delete spent[key];
    else spent[key] = now;
    // Like the database (…_magic_loop_cast_undo.sql): a character with no play row gets one apart from the cast, on
    // a line of its own (no command, no request), so the cast's own lines are changes only and the log can undo it.
    if (!found) {
      const made = (await db.from('character_play').upsert({ actor_id: actor.id, campaign_id: actor.campaign_id, spells_cast: {} }).select('actor_id')) as Result;
      if (made.error) return made;
    }
    const play = tables.character_play.find((p) => p.actor_id === actor.id)!;
    // Like the trigger refuse_when_retired: the row is changed directly here, past the stand-in's own rule for it.
    if (tables.campaigns.some((c) => c.id === actor.campaign_id && c.retired_at)) return { data: null, error: { message: RETIRED } };
    changeRow('character_play', play, { spells_cast: spent }, castTag && change === 1 && args.reversed_at_cast === true && !reversed ? { ...castTag, whatFor: 'way:reversed' } : castTag);
    castLight(actor.id, spell, change, lightType === null ? null : { type: lightType, name: String(args.light_name).trim(), burn, warn }, castTag);
    effect.write?.(castTag);
    return { data: spent, error: null };
  }

  // Like the database's cast_spell (MG6): a cast with a light puts the light lit before out, its time kept on its line,
  // and lights the spell's, with no line; its Undo, while the light is still that spell's, gives the one before back,
  // relit from now with the time it had left.
  function castLight(actorId: unknown, spell: string, change: number, light: { type: string; name: string; burn: number | null; warn: number | null } | null, tag: ReturnType<typeof readTag>) {
    const row = lightOf(actorId);
    if (!row) return;
    const now = clockNow(row.campaign_id);
    if (change === 1 && light) {
      const kept = row.lit_at !== null ? (row.burn_seconds === null ? null : Math.max(1, Number(row.lit_at) + Number(row.burn_seconds) - now)) : (row.left_seconds as number | null);
      const line = row.line_id ? tables.inventory_lines.find((l) => l.id === row.line_id) : undefined;
      if (line && typeof kept === 'number' && line.fuel_left_seconds !== kept) changeRow('inventory_lines', line, { fuel_left_seconds: kept }, tag);
      const was = Object.fromEntries(Object.entries(row).filter(([key]) => !['id', 'actor_id', 'campaign_id', 'version', 'before_cast'].includes(key)));
      const older = row.before_cast;
      const snapshot = { ...was, kept, before_cast: older && typeof older === 'object' ? { ...(older as Row), before_cast: null } : null };
      changeRow('character_lights', row, {
        line_id: null, spell_id: spell, type_id: light.type, name: light.name, lit_at: now, burn_seconds: light.burn, full_seconds: light.burn,
        warn_seconds: light.warn, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, before_cast: snapshot,
      }, tag);
      return;
    }
    const back = row.before_cast as Row | null | undefined;
    if (change !== -1 || row.spell_id !== spell || row.line_id !== null || !back) return;
    const given = lightGivenBack(row, back);
    changeRow('character_lights', row, given, tag);
    const line = given.line_id ? tables.inventory_lines.find((l) => l.id === given.line_id) : undefined;
    if (line && typeof line.fuel_left_seconds === 'number') changeRow('inventory_lines', line, { fuel_left_seconds: null }, tag);
  }

  // Like the database's private.light_given_back (…_magic_loop_cast_undo.sql): the light a cast put out, as the cast's
  // Undo gives it back (the toast's and the log's alike): relit from now with the time it had left at the cast; or,
  // when its line is no longer the character's (handed on, not approved, none left), no light at all.
  // mirrors: private.light_given_back from 20261206130000_magic_loop_cast_undo.sql
  function lightGivenBack(row: Row, back: Row): Row {
    const lineId = (back.line_id ?? null) as string | null;
    const carried = lineId === null || tables.inventory_lines.some((l) => l.id === lineId && l.actor_id === row.actor_id && (l.approval ?? 'approved') === 'approved' && Number(l.qty) >= 1);
    if (!carried) {
      return { line_id: null, spell_id: null, type_id: null, name: '', lit_at: null, burn_seconds: null, full_seconds: null, warn_seconds: null, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: null, before_cast: null };
    }
    const lit = back.lit_at !== null && back.lit_at !== undefined;
    return {
      line_id: lineId, spell_id: back.spell_id ?? null, type_id: back.type_id ?? null, name: back.name ?? '',
      lit_at: lit ? clockNow(row.campaign_id) : null, burn_seconds: lit ? (back.kept ?? null) : (back.burn_seconds ?? null), full_seconds: back.full_seconds ?? null,
      warn_seconds: back.warn_seconds ?? null, left_seconds: lit ? null : (back.left_seconds ?? null), consumed: back.consumed === true,
      fuel_item: back.fuel_item ?? null, keep_lit: back.keep_lit === true, out_at: back.out_at ?? null,
      before_cast: back.before_cast && typeof back.before_cast === 'object' ? back.before_cast : null,
    };
  }

  // Like set_spells (dec-8 piece A): the GM alone sets what is ready, chosen and cast.
  async function setSpellsRpc(args: Row, tag: string | null): Promise<Result> {
    const actor = tables.actors.find((a) => a.id === args.actor);
    if (!actor || !isGmOf(actor.campaign_id)) return refused("Only the GM can change someone's spells this way.");
    const given = args.new_cast as Record<string, unknown> | null | undefined;
    if (given && Object.values(given).some((n) => !Number.isInteger(n) || (n as number) < 0 || (n as number) > 999)) {
      return { data: null, error: { message: 'A count of casts must be a whole number, 0 or more.' } };
    }
    // Casts kept: given, or today's; trimmed to the new ready set.
    const ready = Array.isArray(args.new_ready) ? (args.new_ready as { spell?: unknown; level?: unknown; reversed?: unknown }[]) : [];
    const source = (given ?? tables.character_play.find((p) => p.actor_id === actor.id)?.spells_cast ?? {}) as Record<string, number>;
    const kept = Object.fromEntries(
      Object.entries(source).flatMap(([key, n]) => {
        // Matched by way (MP-1): a "~" key to the entries memorised the reversed way.
        const most = Math.min(n, ready.filter((r) => `${r.reversed === true ? '~' : ''}${String(r.level)}:${String(r.spell)}` === key).length);
        return most > 0 ? [[key, most]] : [];
      }),
    );
    const query = db.from('character_play');
    if (tag) query.headers.set('x-grimoire-command', tag);
    const saved = (await query
      .upsert({ actor_id: actor.id, campaign_id: actor.campaign_id, prepared: args.new_ready, chosen: args.new_chosen ?? null, spells_cast: kept, rested_once: true })
      .select('actor_id')) as Result;
    return saved.error ? saved : { data: null, error: null };
  }

  // Like use_ability: only this ability's count changes (0 removes it), through the character_play rules.
  async function markAbilityUse(args: Row, tag: string | null): Promise<Result> {
    const ability = String(args.ability ?? '');
    const spent = Number(args.spent);
    if (!ability || ability.length > 200) return { data: null, error: { message: 'Which ability?' } };
    if (!Number.isInteger(spent) || spent < 0) return { data: null, error: { message: 'Uses spent must be a whole number, 0 or more.' } };
    const actor = tables.actors.find((a) => a.id === args.actor);
    if (!actor) return refused("You don't have permission to do that.");
    const found = tables.character_play.find((p) => p.actor_id === actor.id);
    const next: Record<string, number> = { ...((found?.uses_spent as Record<string, number> | undefined) ?? {}), [ability]: spent };
    if (spent === 0) delete next[ability];
    const query = db.from('character_play');
    if (tag) query.headers.set('x-grimoire-command', tag);
    const saved = (await query.upsert({ actor_id: actor.id, campaign_id: actor.campaign_id, uses_spent: next }).select('uses_spent')) as Result;
    if (saved.error) return saved;
    return { data: next, error: null };
  }

  // Like public.scene_for_players (perf P1; …_perf_723_scene_read_no_pictures.sql): the players' Scene in one read,
  // each part exactly what this fake's own player function sends (no second copy of their rules), the scene's pictures
  // left out (pa-9), and the refusal as one plain marker (⚑ 6). The fake keeps no tick table: its tick is the count of
  // the campaign's log lines.
  const sceneForPlayers = async ({ campaign, as_player }: Row): Promise<Result> => {
    const mine = tables.members.find((m) => m.campaign_id === campaign && m.user_id === me());
    const reader = as_player === me() ? null : ((as_player as string | undefined) ?? null);
    if (!mine || (reader !== null && (mine.base_role !== 'gm' || !tables.members.some((m) => m.campaign_id === campaign && m.user_id === reader)))) return { data: { refused: true }, error: null };
    const args: Row = reader === null ? { campaign } : { campaign, as_player: reader };
    const parts: Row = {};
    // Perf P3c (…_perf_733_player_reader_parts.sql): the town's shown pieces beside the town.
    for (const part of ['groups_meeting', 'scene_pieces', 'known_places_campaign', 'scene_town', 'scene_town_here', 'scene_town_pieces', 'place_rules_for_players', 'place_card_for_players', 'knowledge_for_players', 'map_for_players', 'campaign_ways_on', 'encounter_check_for_players', 'group_exploration', 'visited_place_names', 'scene_place_rows', 'revealed_words']) {
      const { data, error } = (await db.rpc(part, part === 'revealed_words' ? { campaign } : args)) as Result;
      if (error) return { data: null, error };
      parts[part] = data ?? [];
    }
    // The town (#2247): the GM who names nobody reads as themselves.
    Object.assign(parts, inTowns.townParts(campaign, reader ?? String(me())));
    // Perf P3a (…_perf_726_scene_time_parts.sql): the time part's own reads, as this fake answers each (its read rules
    // included), to someone reading as themselves only.
    if (reader === null) {
      const read = async (query: PromiseLike<unknown>) => {
        const { data, error } = (await query) as Result;
        if (error) throw error;
        return data;
      };
      try {
        const id = String(campaign);
        const open = (await read(db.from('expeditions').select('*').eq('campaign_id', id).is('ended_at', null).eq('undone', false).maybeSingle())) as Row | null;
        const latest = (await read(db.from('sessions').select('started_at, number').eq('campaign_id', id).eq('undone', false).order('started_at', { ascending: false }).limit(1))) as Row[];
        const lastTrip = (await read(db.from('expeditions').select('mode').eq('campaign_id', id).eq('undone', false).order('created_at', { ascending: false }).limit(1))) as Row[];
        parts.scene_time = {
          clock: await read(db.from('campaign_clocks').select('*').eq('campaign_id', id).maybeSingle()),
          session: await read(db.from('sessions').select('*').eq('campaign_id', id).is('ended_at', null).eq('undone', false).maybeSingle()),
          expedition: open,
          latest_session: latest[0] ?? null,
          last_expedition: lastTrip[0] ?? null,
        };
        const trip = open ? String(open.id) : '';
        parts.reminders = await read(db.from('reminders').select('*').eq('campaign_id', id).eq('undone', false).order('created_at', { ascending: true }));
        parts.character_lights = await read(db.from('character_lights').select('*').eq('campaign_id', id));
        parts.actor_names = await read(db.from('actors').select('id, name').eq('campaign_id', id));
        parts.party_group_members = await read(db.from('party_group_members').select('actor_id, group_number').eq('campaign_id', id));
        parts.marchers = await read(
          db
            .from('actors')
            .select('id, campaign_id, name, kind, owner_user_id, approval, status, level, hp_current, hp_max, classes, portrait_asset_id, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at')
            .eq('campaign_id', id)
            .in('kind', ['pc', 'hireling'])
            .eq('approval', 'approved'),
        );
        parts.character_rests = await read(db.from('character_rests').select('*').eq('campaign_id', id));
        const camps = (await read(db.from('camps').select('*').eq('campaign_id', id).eq('expedition_id', trip).eq('undone', false))) as Row[];
        parts.camps = camps;
        parts.camp_entries = camps.length ? await read(db.from('camp_entries').select('*').in('camp_id', camps.map((c) => String(c.id))).eq('undone', false).order('created_at')) : [];
        parts.travel_groups = await read(db.from('travel_groups').select('*').eq('campaign_id', id).eq('expedition_id', trip).eq('undone', false));
        parts.group_lost = await read(db.from('group_lost').select('*').eq('campaign_id', id).eq('expedition_id', trip).eq('undone', false).is('found_day', null));
        parts.weather_rolls = weatherSteps.inScene((await read(db.from('weather_rolls').select('*').eq('campaign_id', id).eq('undone', false))) as Row[], tables.expeditions.find((x) => x.id === trip) ?? null);
        parts.carrier_loads = await read(db.from('carrier_loads').select('actor_id, tier').eq('campaign_id', id));
        parts.character_statuses = await read(db.from('character_statuses').select('*').eq('campaign_id', id).is('ended_at', null).eq('undone', false).order('created_at', { ascending: true }));
        parts.hook_sends = await read(db.from('hook_sends').select('id, campaign_id, actor_id, player_user_id, body, pays, kind, created_at').eq('campaign_id', id).eq('undone', false));
        parts.calls_seen = await read(db.from('calls_seen').select('send_id, seen_at').eq('campaign_id', id).eq('player_user_id', me()));
        // The caught player's alerts (#1697).
        parts.trap_alerts = await read((async () => db.rpc('trap_alerts_for_me', { campaign }))());
        // Perf P3b (…_perf_727_shared_reader_parts.sql): the readers every tab of a player mounts, as this fake answers
        // each read (its read rules included).
        // The newest 500 messages, and with 500 of them the unread ones from before (…_audit_17_newest_messages.sql).
        const messagesRead = () =>
          db
            .from('messages')
            .select('id, campaign_id, actor_id, player_user_id, from_gm, sender_user_id, body, attachment_name, attachment_type, attachment_size, disappears, read_at, created_at')
            .eq('campaign_id', id)
            .eq('undone', false);
        const newest = (await read(messagesRead().order('created_at', { ascending: false }).limit(500))) as Row[];
        const unread: Row[] = [];
        for (const fromGm of newest.length === 500 ? [true, false] : []) {
          unread.push(...((await read(messagesRead().is('read_at', null).eq('from_gm', fromGm).order('created_at', { ascending: false }).limit(500))) as Row[]));
        }
        parts.messages = [...newest, ...unread.filter((m) => !newest.some((n) => n.id === m.id))].sort((a, b) => (String(a.created_at) < String(b.created_at) ? -1 : 1));
        // Only the columns the real part sends (private.scene_part_actors): a stand-in row is whole, whatever is selected,
        // so a reader that wants one more column (the portrait) would pass here and fail on the real database.
        const actorColumns = ['id', 'campaign_id', 'name', 'kind', 'owner_type', 'owner_user_id', 'approval', 'status'];
        const actorRows = (await read(db.from('actors').select(actorColumns.join(', ')).eq('campaign_id', id).order('name'))) as Row[];
        parts.actors = actorRows.map((row) => Object.fromEntries(actorColumns.map((column) => [column, row[column]])));
        parts.character_play = await read(db.from('character_play').select('actor_id, pins, prepared, uses_spent, ac_override, form_id, chosen, spells_cast, rested_once').eq('campaign_id', id));
        const lines = (await read(db.from('inventory_lines').select('*').eq('campaign_id', id).order('created_at'))) as Row[];
        parts.inventory_lines = lines;
        parts.stashes = await read(db.from('locations').select('id, name').eq('campaign_id', id).eq('kind', 'stash'));
        const truths = lines.some((l) => typeof (l.item_data as Row | null | undefined)?.truthPiece === 'string') ? ((await db.rpc('item_truths', { campaign: id })) as Result) : null;
        if (truths?.error) throw truths.error;
        parts.item_truths = truths?.data ?? [];
        const shownRows = (await db.rpc('magic_rows_shown', { campaign: id })) as Result;
        if (shownRows.error) throw shownRows.error;
        parts.magic_rows_shown = shownRows.data ?? [];
        parts.finds_seen = await read(db.from('finds_seen').select('actor_id, seen_at').eq('campaign_id', id));
        parts.members = await read(db.from('members').select('user_id, base_role').eq('campaign_id', id).order('user_id'));
        parts.purses = await read(db.from('purses').select('id, actor_id').eq('campaign_id', id));
        // Perf P3c (…_perf_733_player_reader_parts.sql): the requests (the newest 200) and the marching orders.
        parts.requests = orders.inScene((await read(
          db
            .from('requests')
            .select('id, campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, cost_text, prompt, entry, status, answer_kind, answer, answered_at, reply, created_at, version')
            .eq('campaign_id', id)
            .eq('undone', false)
            .order('created_at', { ascending: false })
            .limit(200),
        )) as Row[], isGmOf(id));
        parts.marching_orders = await read(db.from('marching_orders').select('*').eq('campaign_id', id).order('group_number'));
        // Perf P3d (…_perf_738_host_parts.sql): the Player screen's host (the reader's own characters, their active one
        // and alignments, the campaign's fields and companies) and the status book's casters (the characters in play).
        const own = (await read(
          db
            .from('actors')
            .select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, hp_current, hp_max, backstory, review_note, review_sections, fields, portrait_asset_id, company_id, created_at, classes, race_ref, creation, edited_fields, spell_book, weapon_skills, expertise, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at, spell_books(id, name, state, spells, place), spell_failures(spell, again_at_level)')
            .eq('campaign_id', id)
            .eq('kind', 'pc')
            .eq('owner_user_id', String(me()))
            .order('created_at'),
        )) as Row[];
        parts.my_characters = own;
        // mirrors: private.scene_part_my_member from 20270102002220_scene_2685_watchers.sql
        parts.my_member = ((await read(db.from('members').select('active_actor_id').eq('campaign_id', id).eq('user_id', String(me())))) as Row[]).map((m) => ({ ...m, watches: watchOf(tables, id, me())?.group ?? null }));
        parts.my_alignments = own.length === 0 ? [] : await read(db.from('character_alignments').select('actor_id, alignment').in('actor_id', own.map((a) => String(a.id))));
        parts.field_definitions = await read(db.from('field_definitions').select('id, campaign_id, key, label, type, choices, field_group, sort_order, show_on_card, hidden, created_at, fill, required, from_list').eq('campaign_id', id).eq('applies_to', 'pc'));
        parts.companies = await read(db.from('companies').select('id, name').eq('campaign_id', id));
        parts.party = await read(
          db.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, classes, race_ref, hp_current, hp_max').eq('campaign_id', id).eq('kind', 'pc').eq('approval', 'approved').eq('status', 'active').order('created_at'),
        );
      } catch (error) {
        return { data: null, error: error as Result['error'] };
      }
    }
    const row = tables.campaigns.find((c) => c.id === campaign);
    return {
      data: {
        role: mine.base_role,
        as_player: reader,
        tick: tables.events.filter((e) => e.campaign_id === campaign).length,
        campaign: {
          mode: row?.mode ?? null,
          adventure_mode: row?.adventure_mode ?? null,
          active_night: row?.active_night ?? false,
          out_day: row?.out_day ?? false,
          season_not_now_at: row?.season_not_now_at ?? null,
          name: row?.name ?? '',
          sigil_asset_id: row?.sigil_asset_id ?? null,
        },
        parts,
      },
      error: null,
    };
  };

  // Like public.scene_now_for_players and public.scene_ways_for_players (#2318, #2336): the same answer less nine parts,
  // and three of those nine. The stand-in keeps no kinds of a change: the two numbers are its tick, so the whole read follows.
  // mirrors: public.scene_now_for_players from 20270102001750_town_2247_players_read.sql
  // mirrors: public.scene_ways_for_players from 20270102001750_town_2247_players_read.sql
  const smallScene = async ({ campaign }: Row, ways: boolean): Promise<Result> => {
    const whole = await sceneForPlayers({ campaign });
    const { role, tick, campaign: about, parts, refused: no } = (whole.data ?? {}) as { role: string; tick: number; campaign: Row; parts: Row; refused?: boolean };
    if (whole.error || no) return whole;
    const some = Object.fromEntries(Object.entries(parts).filter(([part]) => (ways ? MOVED_PARTS : LEFT_OUT_PARTS).includes(part) === ways));
    return { data: { role, tick, rest_at: tick, place_at: tick, ...(ways ? {} : { campaign: about }), parts: some }, error: null };
  };

  // Like public.scene_for_gm (ST3a, #1200; …_st3a_1200_scene_for_gm.sql): the GM's Scene in one read, under his own
  // rights, refused to anyone but the campaign's GM. The parts the client reads so far (the band and the clock): the
  // time part, as the players' read sends it, and the clock-moved facts (play.ts's CLOCK_MOVES). The tick is the count
  // of the campaign's log lines, as the players' read's.
  // scene_for_gm's parts for the card, the checks and the encounter (ST3b, #1202; …_st3a_1200_scene_for_gm.sql): the
  // newest expedition's visits and their places, the switches, the requests (newest 200), the pins now, the cards
  // waiting on the open expedition with their hits and places, the reveals that stand, and the dismissals undone.
  const gmCardParts = (campaign: unknown): Row => {
    const mine = <T extends Row>(rows: T[]) => rows.filter((r) => r.campaign_id === campaign);
    const newest = mine(tables.expeditions as Row[])
      .filter((e) => !e.undone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const open = mine(tables.expeditions as Row[]).find((e) => !e.undone && e.ended_at == null);
    const visits = mine(tables.group_places as Row[])
      .filter((g) => newest && g.expedition_id === newest.id && !g.undone && !g.moved_on)
      .sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(b.created_at).localeCompare(String(a.created_at)));
    const waiting = mine(tables.waiting_encounters as Row[])
      .filter((w) => ((open && w.expedition_id === open.id) || Array.isArray(w.who)) && w.state === 'waiting' && !w.undone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const placeIds = new Set(visits.map((g) => g.place_id));
    const visitIds = new Set(visits.map((g) => g.id));
    const metIds = new Set(waiting.filter((w) => w.check_result_id == null).map((w) => w.place_id));
    const hitIds = new Set(waiting.map((w) => w.check_result_id));
    return structuredClone({
      group_places: visits,
      places_here: mine(tables.places as Row[]).filter((p) => placeIds.has(p.id)),
      // The words and the eyes of those places (#2300; …_scene_2300_gm_place_parts.sql).
      place_notes: mine(tables.place_notes as Row[]).filter((n) => placeIds.has(n.id)),
      place_pieces: mine(tables.place_pieces as Row[])
        .filter((p) => !p.undone && placeIds.has(p.place_id))
        .sort((a, b) => Number(a.position) - Number(b.position) || String(a.created_at).localeCompare(String(b.created_at))),
      piece_shows: mine(tables.piece_shows as Row[]).filter((s) => !s.undone && visitIds.has(s.group_place_id)),
      rule_switches: mine(tables.place_rule_switches as Row[])
        .filter((w) => !w.undone)
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .map((w) => ({ pack_id: w.pack_id, entry_id: w.entry_id, rule_id: w.rule_id, which: w.which, value: w.value })),
      requests: orders.inScene(mine(tables.requests as Row[]), true)
        .filter((r) => !r.undone)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, 200),
      table_pins: pinsNow(campaign),
      waiting_encounters: waiting.map(cardInScene),
      encounter_hits: (tables.check_results as Row[]).filter((h) => !h.undone && hitIds.has(h.id)),
      met_places: (tables.places as Row[]).filter((p) => metIds.has(p.id)).map((p) => ({ id: p.id, name: p.name, pack_key: p.pack_key })),
      check_reveals: mine(tables.check_reveals as Row[])
        .filter((r) => !r.taken_back)
        .sort((a, b) => String(b.shown_at).localeCompare(String(a.shown_at))),
      undone_dismissals: mine(tables.check_dismissals as Row[])
        .filter((d) => d.undone)
        .map((d) => d.id),
    });
  };

  // scene_for_gm's parts for the place, the travel, the rest and the camp (ST3c, #1203; …_st3a_1200_scene_for_gm.sql):
  // the parts both Scenes read, as this fake's players' read sends them to the GM reading as himself (the SQL reuses
  // the players' part functions), and the GM's own: the secret timers, where expeditions started (the open one's, the
  // newest fifty), the newest eight places, the way states, the lines that recharge, the members with their names, the
  // actors' classes, and who went on the newest expedition.
  const gmPlaceParts = async (campaign: unknown): Promise<Row> => {
    const shared = (await sceneForPlayers({ campaign })) as Result;
    const sent = ((shared.data as Row | null)?.parts ?? {}) as Row;
    const out: Row = {};
    for (const part of ['reminders', 'character_lights', 'actor_names', 'party_group_members', 'marchers', 'character_rests', 'camps', 'camp_entries', 'travel_groups', 'group_lost', 'weather_rolls', 'carrier_loads', 'character_statuses', 'party']) out[part] = sent[part] ?? [];
    const mine = <T extends Row>(rows: T[]) => rows.filter((r) => r.campaign_id === campaign);
    const newest = mine(tables.expeditions as Row[])
      .filter((e) => !e.undone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const open = mine(tables.expeditions as Row[]).find((e) => !e.undone && e.ended_at == null);
    const starts = mine(tables.expedition_places as Row[])
      .filter((x) => !x.undone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const start = open ? starts.find((x) => x.expedition_id === open.id) : undefined;
    const went = new Set(((newest?.who_went as string[] | undefined) ?? []).map(String));
    return structuredClone({
      ...out,
      status_secrets: mine(tables.status_secrets as Row[]),
      expedition_places: starts.slice(0, 50).map((x) => ({ expedition_id: x.expedition_id, name: x.name, mode: x.mode, created_at: x.created_at })),
      start_place: start ? { name: start.name, mode: start.mode } : null,
      recent_places: mine(tables.places as Row[])
        .filter((p) => !p.undone)
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .slice(0, 8),
      way_states: mine(tables.way_states as Row[])
        .filter((w) => !w.undone)
        .map((w) => ({ pack_id: w.pack_id, route_entry_id: w.route_entry_id, state: w.state })),
      trap_states: trapStatesPart(tables, campaign),
      recharging: rechargingLines(campaign),
      weather_people: mine(tables.members as Row[]).map((m) => ({ user_id: m.user_id, base_role: m.base_role, display_name: (tables.profiles as Row[]).find((p) => p.id === m.user_id)?.display_name ?? null })),
      actor_classes: mine(tables.actors as Row[]).map((a) => ({ id: a.id, classes: a.classes })),
      who_went: mine(tables.actors as Row[]).filter((a) => went.has(String(a.id))),
    });
  };

  const sceneForGm = async ({ campaign }: Row): Promise<Result> => {
    if (!tables.members.some((m) => m.campaign_id === campaign && m.user_id === me() && m.base_role === 'gm')) return { data: { refused: true }, error: null };
    const read = async (query: PromiseLike<unknown>) => {
      const { data, error } = (await query) as Result;
      if (error) throw error;
      return data;
    };
    try {
      const id = String(campaign);
      const latest = (await read(db.from('sessions').select('started_at, number').eq('campaign_id', id).eq('undone', false).order('started_at', { ascending: false }).limit(1))) as Row[];
      const lastTrip = (await read(db.from('expeditions').select('mode').eq('campaign_id', id).eq('undone', false).order('created_at', { ascending: false }).limit(1))) as Row[];
      const moves = ['time.advance', 'time.advanceBy', 'time.partOfDay', 'time.downtime', 'time.set', 'place.moveOn', 'night.end'];
      const reverted = new Set(tables.events.map((e) => e.reverts_event_id).filter((r) => r));
      const row = tables.campaigns.find((c) => c.id === campaign);
      return {
        data: {
          role: 'gm',
          tick: tables.events.filter((e) => e.campaign_id === campaign).length,
          campaign: { mode: row?.mode ?? null, adventure_mode: row?.adventure_mode ?? null, active_night: row?.active_night ?? false, out_day: row?.out_day ?? false, season_not_now_at: row?.season_not_now_at ?? null },
          parts: {
            scene_time: {
              clock: await read(db.from('campaign_clocks').select('*').eq('campaign_id', id).maybeSingle()),
              session: await read(db.from('sessions').select('*').eq('campaign_id', id).is('ended_at', null).eq('undone', false).maybeSingle()),
              expedition: await read(db.from('expeditions').select('*').eq('campaign_id', id).is('ended_at', null).eq('undone', false).maybeSingle()),
              latest_session: latest[0] ?? null,
              last_expedition: lastTrip[0] ?? null,
            },
            clock_moves: {
              expedition: tables.expeditions.some((e) => e.campaign_id === campaign && !e.undone),
              move: tables.events.some((e) => e.campaign_id === campaign && moves.includes(String(e.type)) && !reverted.has(e.id)),
            },
            // The card, the checks and the encounter (ST3b, #1202), as the SQL's parts send them.
            ...gmCardParts(campaign),
            group_exploration: ((await db.rpc('group_exploration', { campaign: id })) as Result).data,
            groups_meeting: ((await db.rpc('groups_meeting', { campaign: id })) as Result).data,
            // The place, the travel, the rest and the camp (ST3c, #1203), as the SQL's parts send them.
            ...(await gmPlaceParts(campaign)),
            // The page of a town (#2246).
            // mirrors: private.gm_scene_part_town from 20270102002010_town_2277_encounter_checks.sql
            // mirrors: private.gm_scene_town_here from 20270102001910_town_2246_gm_page.sql
            town: {
              where: ((await db.rpc('town_whereabouts', { campaign: id })) as Result).data,
              here: tables.party_groups.flatMap((g) => {
                const town = g.campaign_id === campaign ? names.townOfGroup(campaign, Number(g.number)) : undefined;
                return town ? [{ group_number: g.number, town_id: town.id }] : [];
              }),
              shops: [],
              orders: [],
              rooms: [],
              arrival: arrivals.gmPart(campaign),
              encounters: gmTownEncounters(tables.check_results, campaign),
            },
          },
        },
        error: null,
      };
    } catch (error) {
      return { data: null, error: error as Result['error'] };
    }
  };

  // Like public.player_tab_for_players (perf P4; …_perf_728_player_tab_parts.sql): what only the Player tab reads, in
  // one read, each part as this fake answers the tab's own read (its read rules included), refused as the Scene's read
  // is. Someone named (the GM's view as a player) gets no part (⚑ 17).
  const playerTabForPlayers = async ({ campaign, as_player }: Row): Promise<Result> => {
    const mine = tables.members.find((m) => m.campaign_id === campaign && m.user_id === me());
    const reader = as_player === me() ? null : ((as_player as string | undefined) ?? null);
    if (!mine || (reader !== null && (mine.base_role !== 'gm' || !tables.members.some((m) => m.campaign_id === campaign && m.user_id === reader)))) return { data: { refused: true }, error: null };
    const parts: Row = {};
    if (reader === null) {
      const read = async (query: PromiseLike<unknown>) => {
        const { data, error } = (await query) as Result;
        if (error) throw error;
        return (data ?? []) as Row[];
      };
      try {
        const id = String(campaign);
        const own = await read(
          db
            .from('actors')
            .select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, hp_current, hp_max, backstory, notes, fields, portrait_asset_id, company_id, classes, race_ref, creation, weapon_skills, expertise, spell_book, edited_fields, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at, spell_books(id, name, state, spells, place), spell_failures(spell, again_at_level)')
            .eq('campaign_id', id)
            .eq('kind', 'pc')
            .eq('owner_user_id', String(me()))
            .order('name'),
        );
        const ownIds = own.map((a) => String(a.id));
        parts.sheets = own;
        parts.alignments = ownIds.length === 0 ? [] : await read(db.from('character_alignments').select('actor_id, alignment').in('actor_id', ownIds));
        parts.field_definitions = await read(db.from('field_definitions').select('id, campaign_id, key, label, type, choices, field_group, sort_order, show_on_card, hidden, created_at, fill, required, from_list').eq('campaign_id', id).eq('applies_to', 'pc'));
        parts.companies = await read(db.from('companies').select('id, name').eq('campaign_id', id));
        const changes: Row[] = [];
        for (const actor of ownIds) {
          changes.push(...(await read(db.from('sheet_changes').select('id, campaign_id, actor_id, requester_id, field, label, from_value, to_value, status, reason, answered_at, created_at, version').eq('campaign_id', id).eq('undone', false).eq('actor_id', actor).order('created_at', { ascending: false }).limit(100))));
        }
        parts.sheet_changes = changes;
        parts.treasure_switches = await read(db.from('actors').select('id, carrying_treasure').eq('campaign_id', id));
      } catch (error) {
        return { data: null, error: error as Result['error'] };
      }
    }
    return { data: { role: mine.base_role, as_player: reader, tick: tables.events.filter((e) => e.campaign_id === campaign).length, parts }, error: null };
  };

  // Like public.pack_for_players (perf P5; …_perf_729_pack_tab_parts.sql): what only the Pack tab reads, in one read,
  // each part as this fake answers the tab's own read (its read rules included), refused as the Player tab's read is.
  // Someone named (the GM's view as a player) gets no part (⚑ 17).
  const packForPlayers = async ({ campaign, as_player }: Row): Promise<Result> => {
    const mine = tables.members.find((m) => m.campaign_id === campaign && m.user_id === me());
    const reader = as_player === me() ? null : ((as_player as string | undefined) ?? null);
    if (!mine || (reader !== null && (mine.base_role !== 'gm' || !tables.members.some((m) => m.campaign_id === campaign && m.user_id === reader)))) return { data: { refused: true }, error: null };
    const parts: Row = {};
    if (reader === null) {
      const read = async (query: PromiseLike<unknown>) => {
        const { data, error } = (await query) as Result;
        if (error) throw error;
        return (data ?? []) as Row[];
      };
      try {
        const id = String(campaign);
        parts.treasure_switches = await read(db.from('actors').select('id, carrying_treasure').eq('campaign_id', id));
        parts.purses = await read(db.from('purses').select('id, actor_id, location_id, coins').eq('campaign_id', id));
      } catch (error) {
        return { data: null, error: error as Result['error'] };
      }
    }
    return { data: { role: mine.base_role, as_player: reader, tick: tables.events.filter((e) => e.campaign_id === campaign).length, parts }, error: null };
  };

  // Like public.log_names (perf P3e; …_perf_739_log_names.sql): the log's names in one read, each key the read
  // loadLogNames made on its own before, as this fake answers that read (its read rules included). The gone item lines
  // come a page at a time here (this fake's reads stop at 1,000 rows, as a table read does), all of them, oldest first.
  const logNames = async ({ campaign }: Row): Promise<Result> => {
    const id = String(campaign);
    const read = async (query: PromiseLike<unknown>) => {
      const { data, error } = (await query) as Result;
      if (error) throw error;
      return (data ?? []) as Row[];
    };
    try {
      const moves = (await db.rpc('party_moves', { campaign: id })) as Result;
      if (moves.error) throw moves.error;
      const gone: Row[] = [];
      for (let from = 0; ; from += MAX_ROWS) {
        const page = await read(db.from('events').select('target_id, before, seq').eq('campaign_id', id).eq('target_table', 'inventory_lines').is('after', null).order('seq', { ascending: true }).range(from, from + MAX_ROWS - 1));
        gone.push(...page);
        if (page.length < MAX_ROWS) break;
      }
      const parts: Row = {
        members: await read(db.from('members').select('user_id, base_role, profiles!members_user_id_fkey(display_name)').eq('campaign_id', id)),
        removed_players: await read(db.from('removed_players').select('user_id, name').eq('campaign_id', id).eq('undone', false)),
        actors: await read(db.from('actors').select('id, name').eq('campaign_id', id)),
        companies: await read(db.from('companies').select('id, name').eq('campaign_id', id)),
        field_definitions: await read(db.from('field_definitions').select('id, label').eq('campaign_id', id)),
        campaign_packs: await read(db.from('campaign_packs').select('id, pack_name').eq('campaign_id', id)),
        inventory_lines: await read(db.from('inventory_lines').select('id, name, category, item_data, stack, qty, actor_id, location_id, container_line_id').eq('campaign_id', id)),
        locations: await read(db.from('locations').select('id, name, kind').eq('campaign_id', id)),
        character_lights: await read(db.from('character_lights').select('id, actor_id, name').eq('campaign_id', id)),
        character_statuses: await read(db.from('character_statuses').select('id, actor_id, name, levels, level').eq('campaign_id', id)),
        // KG-2: a secret status's truth, for the GM's lines (a player reads none of these rows).
        status_truths: await read(db.from('status_hidden_parts').select('id, name, levels').eq('campaign_id', id)),
        character_rests: await read(db.from('character_rests').select('id, actor_id').eq('campaign_id', id)),
        places: await read(db.from('places').select('id, name').eq('campaign_id', id)),
        group_places: await read(db.from('group_places').select('id, place_id').eq('campaign_id', id)),
        gm_messages: await read(db.from('gm_messages').select('id, body').eq('campaign_id', id)),
        place_pieces: await read(db.from('place_pieces').select('id, body').eq('campaign_id', id)),
        piece_shows: await read(db.from('piece_shows').select('id, piece_id, group_number').eq('campaign_id', id)),
        safe_ends: await read(db.from('expeditions').select('id').eq('campaign_id', id).eq('ended_safe', true)),
        sheet_changes: await read(db.from('sheet_changes').select('id, actor_id, label, to_value').eq('campaign_id', id)),
        purses: await read(db.from('purses').select('id, actor_id').eq('campaign_id', id)),
        party_moves: moves.data ?? [],
        gone_lines: gone,
        expedition_events: await read(db.from('events').select('reverts_event_id').eq('campaign_id', id).eq('target_table', 'expeditions')),
      };
      return { data: parts, error: null };
    } catch (error) {
      return { data: null, error: error as Result['error'] };
    }
  };

  // Who reads a campaign file, its row and its link (src/testing/fakeDb/assets.ts): the reader as this stand-in knows them.
  // A place's picture: while the place is shown to the reader's group, or while it is a place in town's shown picture.
  const assetReader = (): AssetReader => ({
    me: me(),
    isGm: isGmOf,
    isMember: isMemberOf,
    groupCopyMine: (asset) =>
      tables.level_grid_views.some((v) => v.asset_id === asset.id && !v.undone && inMyGroup(v.campaign_id, Number(v.group_number)) && tables.level_grids.some((g) => g.id === v.grid_id && !g.replaced && !g.undone && !doorsOfLevels.unsafe(g))),
    placePictureShown: (asset) =>
      shownPlacePictures(asset.campaign_id).some((p) => p.assetId === asset.id) ||
      townPartsFor(asset.campaign_id, null).some((t) => t.piece.kind === 'picture' && t.piece.asset_id === asset.id),
    titleIsTold: (asset) => titles.titleIsTold(asset),
  });

  // Like the read rules on the bucket campaign-files: the asset's own (private.can_read_file, src/testing/fakeDb/assets.ts),
  // a picture shown to the reader's group (private.can_read_shown_picture, M3 of the Scene build), or the art of a town
  // they arrived in (private.can_read_arrival_picture, #2252); its file kept.
  const mayReadFile = (path: string): boolean => {
    const asset = assetAt(path);
    return !!asset && files.has(path) && (mayReadAsset(asset, assetReader()) || pictureShownIn(tables, asset.id, inMyGroup) || arrivals.showsCopy(asset.id, me(), isMemberOf));
  };

  // A read of one table, as the database's read rules let the signed-in person make it. The fake's own reads (a read
  // function made of others) call it directly, so a test watching `db.from` sees only the requests the app sends.
  const fromTable = (table: keyof FakeWorld['tables']) => {
    if (table === 'campaign_pack_secrets') withSecretsRows();
    if (table === 'character_lights') withLightRows();
    if (table === 'purses') withPurseRows();
    if (table === 'carrier_loads') withLoadWords(tables as unknown as Record<string, Row[]>);
    if (table === 'marching_orders') withMarchingRows();
    if (table === 'party_groups' || table === 'party_group_members') withGroupRows();
    if (table === 'character_rests') withRestRows();
    // Characters a test put straight in: their books, as the migration makes them (#996).
    if (table === 'actors' || table === 'spell_books') for (const actor of tables.actors) books.settleQuietly(actor.id);
    const query = new Query(tables, table, me, newInvite, log, splitHidden, (asset) => mayReadAssetRow(asset, assetReader()), storedLine);
    const failing = failingTables.get(table);
    return failing === undefined ? query : query.failing({ message: failing });
  };

  // Like public.campaign_rules (SB-2, #880; …_sb2_880_campaign_rules.sql): the setting rules in one read, each part as
  // this fake answers the read it replaces (its read rules included): the packs as linked with their pack, the GM's
  // exceptions, the seen stamp, the entries of every pack the device does not hold under the same stamps (all pages),
  // the hidden parts of those entries this person may read, and the calendars. Made of the fake's own reads, not of
  // `db.rpc` and `db.from`, so a test watching those sees the one request the app sends.
  // mirrors: public.campaign_rules from 20261226021540_fix_2103_link_marks_for_players.sql
  const campaignRules = async ({ campaign, held, known }: Row): Promise<Result> => {
    const read = async (query: PromiseLike<unknown>) => {
      const { data, error } = (await query) as Result;
      if (error) throw error;
      return (data ?? []) as Row[];
    };
    const called = (answer: Result) => {
      if (answer.error) throw answer.error;
      return (answer.data ?? []) as Row[];
    };
    try {
      const id = String(campaign);
      const links = await read(
        fromTable('campaign_packs').select('id, campaign_id, pack_id, option_choices, priority, packs(name, version, kind, campaign_id, extra_meta, content_rev, format_version)').eq('campaign_id', id),
      );
      const revs = (await read(fromTable('campaign_rules_revs').select('seen_rev, known_rev').eq('campaign_id', id)))[0];
      const seenRev = Number(revs?.seen_rev ?? 0);
      const knownRev = Number(revs?.known_rev ?? 0);
      const holds = (Array.isArray(held) ? held : []) as Row[];
      const sent = links
        .filter((link) => !holds.some((h) => h.pack === link.pack_id && h.content_rev === ((link.packs as Row | null)?.content_rev ?? 0) && h.seen_rev === seenRev))
        .map((link) => String(link.pack_id));
      const entries: Row[] = [];
      for (let after: string | null = null; sent.length > 0; ) {
        const page = called(rpcs.campaign_library!({ campaign: id, packs: sent, page_size: 1000, ...(after ? { after_id: after } : {}) }));
        entries.push(...page);
        if (page.length < 1000) break;
        after = String(page[page.length - 1]!.id);
      }
      // ST2, #1199: from the packs not sent, each item made known since the device's stamp, each patch naming one and each
      // entry whose link mark names one, as campaign_library lets this person read them.
      const told: Row[] = [];
      if (typeof known === 'number' && known < knownRev) {
        const newItems = tables.known_items.filter((k) => k.campaign_id === id && Number(k.known_rev ?? 0) > known).map((k) => String(k.item_id));
        const unsent = links.map((link) => String(link.pack_id)).filter((pack) => !sent.includes(pack));
        for (let after: string | null = null; newItems.length > 0 && unsent.length > 0; ) {
          const page = called(rpcs.campaign_library!({ campaign: id, packs: unsent, page_size: 1000, ...(after ? { after_id: after } : {}) }));
          told.push(
            ...page.filter(
              (e) =>
                (e.kind === 'item' && newItems.includes(String(e.pack_entry_id))) ||
                (e.kind === 'patch' && patchItemIds((e.data ?? {}) as Row).some((item) => newItems.includes(item))) ||
                // #2103: an entry whose mark names one was sent with its label until now.
                linkTargets(JSON.stringify(e.data ?? {})).some((target) => newItems.some((item) => target === `item:${item}`)),
            ),
          );
          if (page.length < 1000) break;
          after = String(page[page.length - 1]!.id);
        }
      }
      const ids = [...entries, ...told].map((e) => String(e.id));
      const secrets: Row[] = [];
      for (let from = 0; ids.length > 0; from += MAX_ROWS) {
        const page = await read(fromTable('library_entry_secrets').select('id, data').in('id', ids).order('id').range(from, from + MAX_ROWS - 1));
        secrets.push(...page);
        if (page.length < MAX_ROWS) break;
      }
      return {
        data: {
          links,
          exceptions: called(rpcs.campaign_exceptions!({ campaign: id })),
          seen_rev: seenRev,
          sent,
          entries,
          secrets,
          calendars: called(rpcs.campaign_calendars!({ campaign: id })),
          known_rev: knownRev,
          known: told,
        },
        error: null,
      };
    } catch (error) {
      return { data: null, error: error as Result['error'] };
    }
  };

  const db = {
    auth: {
      onAuthStateChange(callback: (event: string, value: typeof session) => void) {
        listeners.add(callback);
        queueMicrotask(() => callback('INITIAL_SESSION', session));
        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
      },
      async getUser() {
        return { data: { user: session?.user ?? null }, error: null };
      },
      async signInWithOtp({ email }: { email: string }) {
        codesSentTo.push(email);
        return { data: {}, error: null };
      },
      async verifyOtp({ email, token }: { email: string; token: string }) {
        if (token !== FAKE_EMAIL_CODE) return { data: {}, error: { code: 'otp_expired', message: 'Token has expired or is invalid' } };
        setSession(people.get(email) ?? addPerson(email), 'SIGNED_IN');
        return { data: {}, error: null };
      },
      async getSession() {
        return { data: { session }, error: null };
      },
      async signOut(options?: { scope?: string }) {
        signOutCalls.push(options ?? {});
        setSession(null, 'SIGNED_OUT');
        return { error: null };
      },
    },
    from: fromTable,
    channel: () => {
      const watcher: Watcher = { campaignId: '', onNew: () => {}, me: me(), ticks: false, log: false, timer: false };
      const channel = {
        on(_kind: string, options: { filter?: string; table?: string }, onNew: (payload?: { new: Row }) => void) {
          watcher.campaignId = options.filter?.replace('campaign_id=eq.', '') ?? '';
          watcher.ticks = options.table === 'campaign_ticks';
          watcher.log = options.table === 'events';
          watcher.timer = options.table === 'campaign_timers';
          if (options.table === 'group_place_signals') watcher.onSignal = () => onNew();
          watcher.onNew = onNew;
          return channel;
        },
        subscribe(onStatus?: (status: string) => void) {
          watchers.add(watcher);
          queueMicrotask(() => onStatus?.('SUBSCRIBED'));
          return channel;
        },
        watcher,
      };
      return channel;
    },
    removeChannel: async (channel: { watcher: unknown }) => {
      watchers.delete(channel.watcher as never);
      return 'ok';
    },
    rpc: (name: string, args: Row) => {
      let tag: string | null = null;
      let signal: AbortSignal | null = null;
      const call = {
        setHeader(_name: string, value: string) {
          tag = value;
          return call;
        },
        /** As postgrest's: a call whose signal is aborted is never sent (taggedDb, a tap shown at once). */
        abortSignal(given: AbortSignal) {
          signal = given;
          return call;
        },
        then<A, B = never>(onDone?: (value: Result) => A, onFail?: (reason: unknown) => B) {
          const run = () => {
            if (signal?.aborted) return ABORTED;
            const headers = new Headers(tag ? { 'x-grimoire-command': tag } : {});
            if (name === 'undo_request' || name === 'undo_request_said') return endingGroups(() => undo(String(args.event_id), readTag(headers)), readTag(headers), String(args.event_id));
            if (name === 'import_pack') return importPack(args);
            if (name === 'scene_for_players') return sceneForPlayers(args);
            if (name === 'scene_now_for_players') return smallScene(args, false);
            if (name === 'scene_ways_for_players') return smallScene(args, true);
            if (name === 'scene_for_gm') return sceneForGm(args);
            if (name === 'player_tab_for_players') return playerTabForPlayers(args);
            if (name === 'pack_for_players') return packForPlayers(args);
            if (name === 'campaign_rules') return campaignRules(args);
            if (name === 'log_names') return logNames(args);
            if (name === 'split_inventory_line') return splitLine(String(args.line), Number(args.how_many), tag, args.seen_version as number | undefined);
            if (name === 'move_line') return moveLine(args, tag);
            if (name === 'mark_condition') return marks.markCondition(args, readTag(headers), tag);
            if (name === 'end_condition') return marks.endCondition(args, readTag(headers));
            if (name === 'use_ability') return markAbilityUse(args, tag);
            if (name === 'cast_spell') return castSpellRpc(args, tag);
            if (name === 'set_spells') return setSpellsRpc(args, tag);
            if (name in clockRpcs) return clockRpcs[name]!(args, readTag(headers));
            if (name in lightRpcs) return lightRpcs[name]!(args, readTag(headers));
            if (name in k22Rpcs) return k22Rpcs[name]!(args, readTag(headers));
            if (name in joinRpcs) return joinRpcs[name]!(args, readTag(headers));
            if (name in weatherRpcs) return weatherRpcs[name]!(args, readTag(headers));
            if (name in marchingRpcs) return marchingRpcs[name]!(args, readTag(headers));
            if (name === 'choose_party_group' || name === 'join_party_groups') return endingGroups(() => groupRpcs[name]!(args, readTag(headers)), readTag(headers));
            if (name in groupRpcs) return groupRpcs[name]!(args, readTag(headers));
            if (name in campRpcs) return campRpcs[name]!(args, readTag(headers));
            if (name in statusRpcs) return statusRpcs[name]!(args, readTag(headers));
            if (name in books.functions) return books.functions[name as keyof typeof books.functions](args, readTag(headers));
            if (name === 'pick_owed') return owedPicks.pick_owed(args, readTag(headers));
            if (name === 'copy_spell') return copies.copy_spell(args, readTag(headers));
            if (name === 'move_skill_points') return movedPoints.move_skill_points(args, readTag(headers));
            if (name in purseRpcs) return purseRpcs[name]!(args, readTag(headers));
            return rpcs[name]?.(args, readTag(headers)) ?? { data: null, error: { message: `No fake for ${name}` } };
          };
          return Promise.resolve().then(run).then(onDone, onFail);
        },
      };
      return call;
    },
    storage: {
      // Like the buckets' rules: campaign-files follow the assets table; message-files (M5b g4) follow the message
      // (the GM who sent it uploads once; its two parties read while the message is readable; 10 MB a file).
      from: (bucket?: string) => ({
        // A pack's pictures (B14), like the bucket's rules: <pack id>/<map id>, written by the pack's owner; read by the
        // owner and by the GM of a campaign that uses the pack; a player reads a printed sheet's pages only (PRS3).
        async list(folder: string, options?: { search?: string }) {
          if (bucket === 'campaign-files') {
            const inFolder = [...files.keys()].filter((key) => key.startsWith(`${folder}/`) && mayReadFile(key));
            return { data: inFolder.map((key) => ({ name: key.slice(folder.length + 1), updated_at: stampOf(key) })), error: null };
          }
          const prefix = `pack-files/${folder}/`;
          const reader = { me: me(), isGm: isGmOf, isMember: isMemberOf };
          const names = bucket !== 'pack-files' ? [] : [...files.keys()].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)).filter((name) => mayReadPackFile(tables, folder, name, reader));
          return { data: names.filter((name) => name.includes(options?.search ?? '')).map((name) => ({ name, updated_at: stampOf(prefix + name) })), error: null };
        },
        async download(path: string, options?: { cacheNonce?: string }) {
          if (bucket === 'campaign-files') return mayReadFile(path) ? { data: files.get(path)!, error: null } : { data: null, error: { message: 'Object not found' } };
          const { folder, name } = splitPackPicturePath(path);
          const listed = await this.list(folder);
          const blob = listed.data.some((file) => file.name === name) ? files.get(`pack-files/${path}`) : undefined;
          if (!blob) return { data: null, error: { message: 'Object not found' } };
          const address = `${path}?cacheNonce=${options?.cacheNonce ?? ''}`;
          const served = packReads.get(address) ?? blob;
          packReads.set(address, served);
          return { data: served, error: null };
        },
        async upload(path: string, blob: Blob, options?: { metadata?: Row }) {
          // The buckets take four types of picture (#441, #454).
          const wrongType = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(blob.type) ? null : { message: `mime type ${blob.type} is not supported`, statusCode: '415' };
          if (bucket === 'pack-files') {
            const pack = tables.packs.find((p) => p.id === path.split('/')[0]);
            if (!pack || pack.owner_user_id !== me() || path.split('/').length !== 2) return { data: null, error: { message: 'new row violates row-level security policy', statusCode: '403' } };
            if (wrongType) return { data: null, error: wrongType };
            files.set(`pack-files/${path}`, blob);
            stampFile(`pack-files/${path}`, blob);
            fileTypes.set(path, options?.metadata?.imageType);
            return { data: { path }, error: null };
          }
          if (bucket === 'message-files') {
            const message = tables.messages.find((m) => `${String(m.campaign_id)}/${String(m.id)}` === path);
            const may = !!message && message.from_gm === true && message.sender_user_id === me() && isGmOf(message.campaign_id) && message.attachment_name !== null && !message.undone;
            if (!may) return { data: null, error: { message: 'new row violates row-level security policy' } };
            if (blob.size > 10 * 1024 * 1024) return { data: null, error: { message: 'The object exceeded the maximum allowed size' } };
            if (wrongType) return { data: null, error: wrongType };
            if (files.has(`message-files/${path}`)) return { data: null, error: { message: 'The resource already exists' } };
            files.set(`message-files/${path}`, blob);
            return { data: { path }, error: null };
          }
          if (!mayWrite(path)) return { data: null, error: { message: 'new row violates row-level security policy', statusCode: '403' } };
          files.set(path, blob);
          return { data: { path }, error: null };
        },
        async remove(paths: string[]) {
          const removed = paths.filter((path) => mayWrite(path) && files.delete(path));
          return { data: removed.map((name) => ({ name })), error: null };
        },
        async createSignedUrls(paths: string[]) {
          if (bucket === 'message-files') {
            const visible = (path: string) => {
              const m = tables.messages.find((row) => `${String(row.campaign_id)}/${String(row.id)}` === path);
              if (!m || m.undone || !files.has(`message-files/${path}`) || !isMemberOf(m.campaign_id)) return false;
              if (!(isGmOf(m.campaign_id) || m.player_user_id === me())) return false;
              const recipientIsMe = m.from_gm ? m.player_user_id === me() : isGmOf(m.campaign_id);
              return !(m.disappears && m.read_at !== null && recipientIsMe);
            };
            return {
              data: paths.map((path) => (visible(path) ? { path, signedUrl: `https://files.example/message-files/${path}?signed`, error: null } : { path, signedUrl: '', error: 'Object not found' })),
              error: null,
            };
          }
          if (bucket === 'pack-files') {
            const kept = await Promise.all(paths.map(async (path) => (await this.list(splitPackPicturePath(path).folder)).data.some((file) => file.name === splitPackPicturePath(path).name)));
            return { data: paths.map((path, i) => (kept[i] ? { path, signedUrl: `https://files.example/pack-files/${path}?signed`, error: null } : { path, signedUrl: '', error: 'Object not found' })), error: null };
          }
          return {
            data: paths.map((path) => {
              return mayReadFile(path)
                ? { path, signedUrl: `https://files.example/${path}?signed`, error: null }
                : { path, signedUrl: '', error: 'Object not found' };
            }),
            error: null,
          };
        },
      }),
    },
  };

  return {
    db: db as unknown as Db,
    tables,
    files,
    codesSentTo,
    addPerson,
    addCampaign,
    addMember,
    addCharacter,
    addInvite,
    signInAs: (userId) => {
      session = { user: { id: userId } };
    },
    signOutCalls,
    emitAuthEvent: (event, userId) => {
      for (const listener of listeners) listener(event, userId ? { user: { id: userId } } : null);
    },
    loseStoredSession: () => {
      session = null;
    },
    failTable: (table, message) => {
      if (message === null) failingTables.delete(table);
      else failingTables.set(table, message);
    },
    closeItemsUntilKnown: (campaignId) => {
      closedItemCampaigns.add(campaignId);
    },
  };
}

let createdOrder = 0;

/**
 * A rules set's sections players never read (07 GM-only sections): private.overrides_for_players. Its GM reference is
 * read panel by panel (LR-10, G-247): players get the panels not marked `"gmOnly": true`.
 */
const RULES_SET_SECRET_SECTIONS = ['monsters', 'magicItems', 'procedures'];

/**
 * A rules set's optional rules' overrides as players read them (private.overrides_for_players, newest in
 * …_lr10_1054_open_panels.sql): each override loses the GM-only sections and its GM-only panels, those marked `"gmOnly": true` in
 * the rules set or in the override, and those the rules set's own `gmOnly` list names (#742), keeping magicItems.charges
 * and the players' special seasons. Null when the rules set has no overrides.
 */
function overridesForPlayers(data: Row, seasonsForPlayers: (seasons: unknown) => unknown): Row | null {
  const byOption = data.byOption;
  if (!byOption || typeof byOption !== 'object' || Array.isArray(byOption)) return null;
  const isMarked = (value: unknown) => value !== null && typeof value === 'object' && (value as Row).gmOnly === true;
  const names = [
    ...RULES_SET_SECRET_SECTIONS,
    ...Object.entries(data).filter(([, value]) => isMarked(value)).map(([key]) => key),
    ...(Array.isArray(data.gmOnly) ? (data.gmOnly as unknown[]).map(String) : []),
  ];
  return Object.fromEntries(
    Object.entries(byOption as Row).map(([spec, override]) => {
      if (!override || typeof override !== 'object' || Array.isArray(override)) return [spec, override];
      const out = Object.fromEntries(Object.entries(override as Row).filter(([key, value]) => key !== 'gmReference' && !names.includes(key) && !isMarked(value)));
      // An override's GM reference: its open panels, none when the rules set's gmOnly list names it (LR-10).
      const panels = names.includes('gmReference') ? null : gmReferenceForPlayers((override as Row).gmReference);
      if (panels && panels.length > 0) out.gmReference = panels;
      const charges = ((override as Row).magicItems as Row | undefined)?.charges;
      if (charges && typeof charges === 'object' && !Array.isArray(charges)) out.magicItems = { charges };
      if (Array.isArray(out.specialSeasons)) out.specialSeasons = seasonsForPlayers(out.specialSeasons);
      if (checksLeak(out.betweenAdventures)) out.betweenAdventures = betweenAdventuresForPlayers(out.betweenAdventures);
      return [spec, out];
    }),
  );
}

// mirrors: private.patch_ids from 20261213030000_kpg_old_id_blanks.sql
/** Like private.patch_ids (…_kpg_old_id_blanks.sql) with its kind, as …_st2_1199_known_items_read.sql reads it: the item ids a patch of items names, trimmed. */
function patchItemIds(data: Row): string[] {
  const match = data.match as Row | undefined;
  if (match?.kind !== 'item' || !Array.isArray(match.ids)) return [];
  return match.ids.filter((id): id is string => typeof id === 'string').map((id) => id.trim()).filter((id) => id !== '');
}

/** Like the database's stamp trigger (private.stamp_row): a character's row gets a new time at every change, to the microsecond. */
let stamps = 0;
const newStamp = () => new Date().toISOString().replace('Z', `${String(stamps++ % 1000).padStart(3, '0')}+00:00`);

function characterDefaults(): Row {
  return {
    updated_at: newStamp(),
    status: 'active',
    fields: {},
    portrait_asset_id: null,
    level: 1,
    review_note: '',
    hp_max: null,
    hp_current: null,
    classes: [],
    race_ref: null,
    creation: {},
    weapon_skills: [],
    backstory: '',
    notes: '',
    created_at: new Date(Date.UTC(2026, 9, 19) + createdOrder++).toISOString(),
  };
}

// Eight characters from the same alphabet as real codes, different for every invite.
function fakeCode(n: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code = alphabet.charAt(n % 32) + code;
    n = Math.floor(n / 32);
  }
  return code;
}

// Just enough of Supabase's query builder: select, update, eq, in, single, maybeSingle.
/** The stack a split is taking part of, while its new part is inserted (grimoire.splitting in the database). */
let splittingLine: Row | null = null;

class Query implements PromiseLike<Result> {
  private filters: ((row: Row) => boolean)[] = [];
  private limitTo: number | null = null;
  private offset = 0;
  private columns = '*';
  private patch: Row | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';

  constructor(
    private tables: FakeWorld['tables'],
    private table: keyof FakeWorld['tables'],
    private me: () => string | null,
    private newInvite: (row: Row) => Row,
    private log: EventLog,
    private splitHidden: (entry: Row, dataChanged: boolean) => void,
    private mayReadAsset: (asset: Row) => boolean,
    private storedLine: (row: Row, was: Row | null) => Row,
  ) {}

  /** Set by taggedDb (src/core/eventTags.ts): the command's name and log level. */
  headers = new Headers();
  /** As PostgREST: the first `.order()` sorts, each later one breaks the ties left by those before it. */
  private orderBy: { column: string; ascending: boolean }[] = [];

  is(column: string, value: null) {
    this.filters.push((row) => (row[column] ?? null) === value);
    return this;
  }
  lt(column: string, value: number) {
    this.filters.push((row) => Number(row[column]) < value);
    return this;
  }
  order(column: string, options: { ascending?: boolean } = {}) {
    this.orderBy.push({ column, ascending: options.ascending ?? true });
    return this;
  }

  private inserted: Row[] | null = null;
  private failure: Result['error'] = null;
  /** Set by taggedDb for a tap shown at once: aborted, the request is never sent (postgrest's `.abortSignal`). */
  private signal: AbortSignal | null = null;
  abortSignal(signal: AbortSignal) {
    this.signal = signal;
    return this;
  }
  /** The request fails with this error, read or write, changing nothing (FakeWorld.failTable). */
  failing(error: NonNullable<Result['error']>) {
    return this.failWith(error);
  }
  /** The write fails with this database error (a duplicate key, say), changing nothing. */
  private failWith(error: NonNullable<Result['error']>) {
    this.failure = error;
    return this;
  }
  private duplicate = false;
  private deleting = false;

  delete() {
    this.deleting = true;
    return this;
  }

  /** Insert, or change the row with the same key (id, or actor_id for a carrier's load). */
  upsert(rows: Row | Row[]) {
    const list = Array.isArray(rows) ? rows : [rows];
    const key = this.table === 'carrier_loads' || this.table === 'character_layouts' || this.table === 'character_play' ? 'actor_id' : 'id';
    const existing = this.tables[this.table].find((row) => row[key] === list[0]![key]);
    if (!existing) return this.insert(list);
    this.patch = list[0]!;
    this.filters.push((row) => row[key] === list[0]![key]);
    return this;
  }

  insert(rows: Row | Row[]) {
    const list = Array.isArray(rows) ? rows : [rows];
    if (this.table === 'invites') this.inserted = list.map((row) => this.newInvite(row));
    else if (this.table === 'actors') {
      this.inserted = list.map((row) => ({ id: `actor-${crypto.randomUUID()}`, ...characterDefaults(), ...row }));
    } else if (this.table === 'notes') {
      this.inserted = list.map((row) => {
        const entry = this.tables.events.find((e) => e.id === row.annotates_event_id);
        const now = new Date().toISOString();
        return {
          id: `note-${crypto.randomUUID()}`,
          about_actor_id: null,
          annotates_event_id: null,
          ...row,
          created_by: this.me(),
          created_at: now,
          updated_at: now,
          audience: entry ? entry.audience : 'all',
          reveal_at: entry ? (entry.reveal_at ?? 'now') : 'now',
          owner_user_id: entry ? (entry.owner_user_id ?? null) : null,
          // Like the database (fm-1): a note on a group's line is read by that line's readers.
          group_user_ids: entry?.audience === 'group' ? (entry.group_user_ids ?? []) : null,
        };
      });
    } else if (this.table === 'campaign_packs') {
      // Like the database: the link keeps the pack's name, taken from the pack.
      this.inserted = list.map((row) => ({
        id: `campaign-pack-${crypto.randomUUID()}`,
        option_choices: {},
        priority: 0,
        overrides: {},
        ...row,
        pack_name: this.tables.packs.find((pack) => pack.id === row.pack_id)?.name ?? '',
      }));
      for (const row of this.inserted) {
        // Your own packs; a campaign's homebrew only in that campaign.
        const pack = this.tables.packs.find((p) => p.id === row.pack_id);
        const own = !!pack && pack.owner_user_id === this.me() && (!pack.campaign_id || pack.campaign_id === row.campaign_id);
        if (!own) this.inserted = [];
        if (this.tables.campaign_packs.some((x) => x.campaign_id === row.campaign_id && x.pack_id === row.pack_id)) {
          this.duplicate = true;
        }
      }
    } else if (this.table === 'library_entries') {
      // Like the access rules: entries go only into your own packs.
      this.inserted = list.map((row) => ({ id: `entry-${crypto.randomUUID()}`, data: {}, ...row }));
      for (const row of this.inserted) {
        if (!this.tables.packs.some((pack) => pack.id === row.pack_id && pack.owner_user_id === this.me())) this.inserted = [];
      }
    } else if (this.table === 'packs') {
      // Like the access rules: your own packs; a campaign's homebrew pack only by its GM, one per campaign.
      this.inserted = list.map((row) => ({
        id: `pack-${crypto.randomUUID()}`,
        version: '',
        kind: 'setting',
        format_version: 1,
        source: '',
        notes: '',
        campaign_id: null,
        updated_at: new Date().toISOString(),
        ...row,
      }));
      for (const row of this.inserted) {
        if (row.owner_user_id !== this.me()) this.inserted = [];
        else if (row.campaign_id && (row.kind !== 'homebrew' || !this.isGm(row.campaign_id))) this.inserted = [];
        else if (row.campaign_id && this.tables.packs.some((x) => x.campaign_id === row.campaign_id)) this.duplicate = true;
      }
    } else if (this.table === 'inventory_lines') {
      const copied = list.map((row) => this.copyItem({
        id: `line-${crypto.randomUUID()}`,
        location_id: null,
        actor_id: null,
        library_entry_id: null,
        category: '',
        weight_coin: null,
        slots: null,
        stack: 1,
        qty: 1,
        container_line_id: null,
        equipped: false,
        cost: '',
        notes: '',
        item_data: {},
        source_pack_id: null,
        source_entry_id: null,
        charges_left: null,
        charges_hidden: false,
        charges_used: 0,
        spent_shown: false,
        last_roll: null,
        pinned: false,
        at_hand_hidden: false,
        approval: 'approved',
        per_units: 1,
        conditions: [],
        created_at: new Date(Date.UTC(2026, 9, 23) + createdOrder++).toISOString(),
        ...row,
        // Like the database: a new line starts at version 1 (M5 step 4).
        version: 1,
      }));
      // Like private.guard_conditions (KM1): only a split carries a line's conditions on.
      if (!splittingLine && list.some((row) => writesMarks(row, null))) return this.failWith({ message: "You don't have permission to do that.", code: '42501' });
      // And (#2229) the modifiers in its item data become its conditions.
      const wrong = copied.map((row) => row && modifiersMoved(this.tables, row, { splitting: !!splittingLine })).find((words) => words);
      if (wrong) return this.failWith({ message: wrong });
      // Like private.no_things_for_the_dead (KM2, #1870).
      const dead = splittingLine ? null : list.map((row) => deadReceiver(this.tables.actors, row.actor_id)).find((no) => no);
      if (dead) return this.failWith(dead.error!);
      // Like the database: a line's id is its own; the same add sent twice makes one line (a duplicate key).
      if (copied.some((row) => row && this.tables.inventory_lines.some((l) => l.id === row.id))) {
        return this.failWith({ message: 'duplicate key value violates unique constraint "inventory_lines_pkey"', code: '23505' });
      }
      // Like the database: "given" is the GM's alone; a player's one-off counts at once (#1825).
      // mirrors: private.guard_lines_from_players from 20261229000060_plt10_1825_players_add_coin_and_items.sql
      for (const row of copied) {
        if (!row || this.isGm(row.campaign_id)) continue;
        if (row.how_got === 'given') row.campaign_id = null;
        if (splittingLine) row.approval = splittingLine.approval;
        else if (!row.library_entry_id && !row.source_pack_id) row.approval = 'approved';
      }
      this.inserted = copied.every((row): row is Row => row !== null && row.campaign_id !== null && this.mayChangeCarrier(row)) ? copied : [];
    } else if (this.table === 'inventory_line_secrets') {
      // Like the access rules: the GM's alone.
      this.inserted = list.map((row) => ({ charges_total: null, spent: false, ...row }));
    } else if (this.table === 'rolls') {
      // Like the access rules: members enter their own; GM-only rolls only the GM.
      this.inserted = list.map((row) => ({ id: `roll-${crypto.randomUUID()}`, method: 'manual', entered_by: this.me(), gm_only: false, ...row }));
      if (!this.inserted.every((row) => this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && !row.gm_only))) this.inserted = [];
    } else if (this.table === 'character_layouts') {
      // Like the access rules: the owner or the GM.
      this.inserted = list.map((row) => ({ sections: [], ...row }));
      if (!this.inserted.every((row) => this.mayArrange(row))) this.inserted = [];
    } else if (this.table === 'character_play') {
      // Like the access rules: the owner or the GM, for an approved character.
      // A row made from now on starts not rested (rested_once's default, fsr-4).
      this.inserted = list.map((row) => ({ prepared: [], uses_spent: {}, spells_cast: {}, ac_override: null, form_id: null, form_name: null, pins: [], rested_once: false, ...row }));
      if (!this.inserted.every((row) => this.mayPlay(row))) this.inserted = [];
    } else if (this.table === 'carrier_loads') {
      this.inserted = list.map((row) => ({ updated_at: new Date().toISOString(), ...row }));
      if (!this.inserted.every((row) => this.mayChangeCarrier({ ...row, location_id: null }))) this.inserted = [];
    } else if (this.table === 'companies') {
      this.inserted = list.map((row) => ({ id: `company-${crypto.randomUUID()}`, ...row }));
    } else if (this.table === 'assets') {
      this.inserted = list.map((row) => ({ id: `asset-${crypto.randomUUID()}`, uploaded_by: this.me(), visibility: 'gm', ...row }));
    } else if (this.table === 'field_definitions') {
      // Like the database's defaults, and its rule that two fields can't share a key in a campaign.
      this.inserted = list.map((row) => ({
        id: `field-${crypto.randomUUID()}`,
        applies_to: 'pc',
        choices: [],
        field_group: '',
        sort_order: 0,
        show_on_card: false,
        hidden: false,
        created_at: new Date(Date.UTC(2026, 9, 19) + createdOrder++).toISOString(),
        ...row,
      }));
    } else if (this.table === 'purses' || this.table === 'finds_seen' || this.table === 'calls_seen' || this.table === 'check_reveals') {
      // Like the database: the purse row is made with its character or stash, and a seen mark by mark_finds_seen
      // (K20), never by a device (refused in runQuery).
      this.inserted = [];
    } else throw new Error(`The fake database doesn't insert into ${this.table}`);
    return this;
  }
  gt(column: string, value: string) {
    this.filters.push((row) => String(row[column]) > value);
    return this;
  }

  gte(column: string, value: string | number) {
    this.filters.push((row) => (typeof value === 'number' ? Number(row[column]) >= value : String(row[column]) >= value));
    return this;
  }

  select(columns = '*') {
    this.columns = columns;
    return this;
  }
  update(patch: Row) {
    this.patch = patch;
    return this;
  }
  /** A column, or one key of a JSON column as PostgREST's `column->>key` reads it. */
  eq(column: string, value: unknown) {
    const [json, key] = column.split('->>');
    const read = (row: Row) => (row[json!] as Row | null)?.[key!] ?? null;
    this.filters.push((row) => (key === undefined ? row[column] === value : read(row) !== null && String(read(row)) === value));
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }
  /** As PostgREST's `or`, for the forms the app sends: `column.is.null` and `column.eq.value`, comma-separated. */
  or(filters: string) {
    const tests = filters.split(',').map((part) => {
      const [column, op, ...rest] = part.split('.');
      const value = rest.join('.');
      if (op === 'is' && value === 'null') return (row: Row) => (row[column!] ?? null) === null;
      if (op === 'eq') return (row: Row) => String(row[column!]) === value;
      throw new Error(`The stand-in's or() doesn't know "${part}".`);
    });
    this.filters.push((row) => tests.some((test) => test(row)));
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }
  limit(count: number) {
    this.limitTo = count;
    return this;
  }
  range(from: number, to: number) {
    this.offset = from;
    this.limitTo = to - from + 1;
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybe';
    return this;
  }

  then<A = Result, B = never>(onDone?: ((value: Result) => A | PromiseLike<A>) | null, onFail?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(onDone, onFail);
  }

  /** Like private.prepare_note and the trigger check_note_line (#1585): a note goes only on a line of its campaign that its writer reads. */
  private mayNoteLine(note: Row): boolean {
    if (note.annotates_event_id == null) return true;
    const line = this.tables.events.find((e) => e.id === note.annotates_event_id);
    return !!line && line.campaign_id === note.campaign_id && eventReadable(this.tables, line, this.me());
  }

  /** Like the database's split_alignment trigger: the field "alignment" moves into character_alignments. */
  private splitAlignment(row: Row): void {
    const fields = row.fields;
    if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !('alignment' in fields)) return;
    const { alignment, ...rest } = fields as Record<string, unknown>;
    row.fields = rest;
    const value = typeof alignment === 'string' ? alignment.trim().slice(0, 80) : alignment === null || alignment === undefined ? '' : String(alignment);
    const kept = this.tables.character_alignments.filter((a) => a.actor_id !== row.id);
    if (value === '') {
      this.tables.character_alignments = kept;
      return;
    }
    const was = this.tables.character_alignments.find((a) => a.actor_id === row.id);
    const owner = row.owner_type === 'user' ? (row.owner_user_id ?? null) : null;
    if (was && was.alignment === value && was.owner_user_id === owner) return;
    const now = new Date().toISOString();
    this.tables.character_alignments = [...kept, { actor_id: row.id, campaign_id: row.campaign_id, owner_user_id: owner, alignment: value, created_at: was?.created_at ?? now, updated_at: now }];
  }

  /**
   * Like private.alignment_visible_to_all: the top attached rules set that says alignmentVisibility, one an option
   * switches off left out (#1994); "all" when none does.
   */
  private alignmentVisibleToAll(campaignId: unknown): boolean {
    const inForce = setsInForce(this.tables, campaignId);
    const links = this.tables.campaign_packs.filter((cp) => cp.campaign_id === campaignId);
    const saying = links.flatMap((cp) => {
      const pack = this.tables.packs.find((p) => p.id === cp.pack_id);
      return this.tables.library_entries
        .filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet' && inForce.some((s) => s.packId === e.pack_id && s.packEntryId === String(e.pack_entry_id)) && e.data && typeof e.data === 'object' && 'alignmentVisibility' in (e.data as Row))
        .map((e) => ({ homebrew: pack?.kind === 'homebrew' ? 1 : 0, priority: Number(cp.priority ?? 0), value: (e.data as Row).alignmentVisibility }));
    });
    saying.sort((a, b) => b.homebrew - a.homebrew || b.priority - a.priority);
    return saying[0]?.value !== 'owner';
  }

  /** Like private.may_read_alignment: the owner, the GM (not another's draft), or any member when the setting says all. */
  private mayReadAlignment(row: Row): boolean {
    const actor = this.tables.actors.find((a) => a.id === row.actor_id);
    if (row.owner_user_id !== null && row.owner_user_id === this.me() && this.isMember(row.campaign_id)) return true;
    if (this.isGm(row.campaign_id)) return !actor || actor.approval !== 'draft' || actor.owner_user_id === this.me();
    return this.isMember(row.campaign_id) && this.alignmentVisibleToAll(row.campaign_id) && actor?.approval === 'approved';
  }

  /**
   * Like private.may_read_purse: the stash's coin, any member; a character's purse, its owner (a hireling's employer)
   * and the GM (not another's draft), Down and dead too (#1871).
   */
  private mayReadPurse(row: Row): boolean {
    if (row.actor_id === null || row.actor_id === undefined) return row.location_id !== null && row.location_id !== undefined && this.isMember(row.campaign_id);
    const actor = this.tables.actors.find((a) => a.id === row.actor_id && a.campaign_id === row.campaign_id);
    if (this.isGm(row.campaign_id) && !(actor?.approval === 'draft' && actor.owner_user_id !== this.me())) return true;
    if (!this.isMember(row.campaign_id) || !actor) return false;
    return (actor.owner_type ?? 'user') === 'user' && actor.owner_user_id === this.me();
  }

  private isMember(campaignId: unknown): boolean {
    return this.tables.members.some((m) => m.campaign_id === campaignId && m.user_id === this.me());
  }

  private isGm(campaignId: unknown): boolean {
    return this.tables.members.some((m) => m.campaign_id === campaignId && m.user_id === this.me() && m.base_role === 'gm');
  }

  /** Like the access rules: a character's screen is arranged by its owner or the GM. */
  private mayArrange(row: Row): boolean {
    if (this.isGm(row.campaign_id)) return true;
    const actor = this.tables.actors.find((a) => a.id === row.actor_id);
    return !!actor && actor.owner_user_id === this.me() && this.isMember(row.campaign_id);
  }

  /** Like the access rules: what a character has prepared and spent is changed by its owner or the GM, once approved. */
  private mayPlay(row: Row): boolean {
    const actor = this.tables.actors.find((a) => a.id === row.actor_id);
    return !!actor && actor.approval === 'approved' && this.mayArrange(row);
  }

  /** Like the access rules: the GM; any member for the stash; a player for their own character still in play. */
  private mayChangeCarrier(line: Row): boolean {
    if (this.isGm(line.campaign_id)) return true;
    if (!this.isMember(line.campaign_id)) return false;
    if (line.location_id) return this.tables.locations.some((l) => l.id === line.location_id && l.campaign_id === line.campaign_id);
    const actor = this.tables.actors.find((a) => a.id === line.actor_id);
    return !!actor && actor.owner_user_id === this.me() && actor.status !== 'archived';
  }

  /** Like the database (private.copy_item_details): the part src/testing/fakeDb/inventory.ts. */
  private copyItem(line: Row): Row | null {
    const copied = copyItemDetails(line, this.tables);
    return copied && this.storedLine(copied, null);
  }

  /** Runs the query; a write is followed by an event for each changed row, like the database's trigger. */
  private run(): Result {
    if (this.signal?.aborted) return ABORTED;
    if (this.failure) return { data: null, error: this.failure };
    const writing = this.inserted !== null || this.patch !== null || this.deleting;
    const before = writing ? snapshotLogged(this.tables) : null;
    const result = this.runQuery();
    if (before && !result.error) {
      const after = snapshotLogged(this.tables);
      const tag = readTag(this.headers);
      for (const table of LOGGED) {
        const was = before.get(table)!;
        const now = after.get(table)!;
        for (const [key, row] of now) if (JSON.stringify(was.get(key)) !== JSON.stringify(row)) this.log(table, was.get(key) ?? null, row, tag);
        for (const [key, row] of was) if (!now.has(key)) this.log(table, row, null, tag);
      }
    }
    return result;
  }

  private runQuery(): Result {
    // Like the database (December step 6a): nobody writes a purse from a device; the commands' functions do (piece b).
    if (this.table === 'purses' && (this.inserted || this.patch || this.deleting)) {
      return { data: null, error: { message: 'permission denied for table purses', code: '42501' } };
    }
    // Like the database (K20): a seen mark has no write grant; only mark_finds_seen writes it.
    // A reveal's words (sf-7a) likewise: only show_check_words and take_back_check_words write it.
    // So do where a send was given, a player's marks and their Notes (M7 of the Scene build), and the units destroyed (M5).
    // So do who gave a hook, and its end (#1728).
    // And a magic item's record and its rows (M2 of the Scene build).
    // And a picture shown, or put away (M3 of the Scene build).
    if ((PICTURE_TABLES.includes(this.table) || SENT_HOOK_TABLES.includes(this.table) || MAGIC_TABLES.includes(this.table) || this.table === 'place_units_gone' || this.table === 'added_note_marks' || this.table === 'finds_seen' || this.table === 'calls_seen' || this.table === 'check_reveals' || this.table === 'trap_answer_rows' || TRAP_TABLES.includes(this.table) || OWN_ROW_TABLES.includes(this.table) || SCENE_VOTE_TABLES.includes(this.table) || this.table === 'campaign_timers' || SCENE_SUGGESTION_TABLES.includes(this.table) || DUNGEON_DOOR_TABLES.includes(this.table)) && (this.inserted || this.patch || this.deleting)) {
      return { data: null, error: { message: `permission denied for table ${this.table}`, code: '42501' } };
    }
    // Like the database (#996): the books and the failed spells are written by the database's functions alone.
    if ((this.table === 'spell_books' || this.table === 'spell_failures' || this.table === 'spell_risks') && (this.inserted || this.patch || this.deleting)) {
      return { data: null, error: { message: `permission denied for table ${this.table}`, code: '42501' } };
    }
    if (this.inserted && this.duplicate) {
      return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
    }
    if (this.inserted && (this.table === 'campaign_packs' || this.table === 'packs' || this.table === 'library_entries' || this.table === 'inventory_lines' || this.table === 'carrier_loads' || this.table === 'rolls' || this.table === 'character_layouts' || this.table === 'character_play') && this.inserted.length === 0) {
      return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
    }
    // Like the database: nothing in a retired campaign changes, except its GM bringing it back.
    const retired = (campaignId: unknown) => this.tables.campaigns.some((c) => c.id === campaignId && c.retired_at);
    // A library entry belongs to the campaign whose homebrew holds it (library packs belong to none).
    const campaignOf = (row: Row) =>
      this.table === 'campaigns'
        ? row.id
        : this.table === 'library_entries'
          ? (this.tables.packs.find((p) => p.id === row.pack_id)?.campaign_id ?? null)
          : row.campaign_id;
    if (this.inserted?.some((row) => retired(campaignOf(row)))) return { data: null, error: { message: RETIRED } };
    if (this.patch || this.deleting) {
      const touched = this.tables[this.table].filter((row) => this.filters.every((keep) => keep(row)));
      const bringingBack = this.table === 'campaigns' && Object.keys(this.patch ?? {}).join() === 'retired_at' && this.patch?.retired_at === null;
      if (!bringingBack && touched.some((row) => retired(campaignOf(row)))) {
        return { data: null, error: { message: RETIRED } };
      }
      // Like the policy "assets: a players' copy is changed by the database alone" (#1925): such a row is not found, and
      // no row becomes one.
      if (this.table === 'assets' && this.patch) {
        this.filters.push((row) => row.kind !== 'mapView');
        if (this.patch.kind === 'mapView' && touched.some((row) => row.kind !== 'mapView')) return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      }
      // Like the database: an entry stays in its pack and kind; the GM's exceptions never go where players read
      // (ruled 2026-10-29, A4: all of them live in campaign_pack_secrets).
      const patch = this.patch ?? {};
      const moving = this.table === 'library_entries' && touched.some((row) => ['pack_id', 'kind'].some((key) => key in patch && patch[key] !== row[key]));
      const exposing = this.table === 'campaign_packs' && 'overrides' in patch && Object.keys(patch.overrides as Row).length > 0;
      if (moving || exposing) return { data: null, error: { message: 'new row violates check constraint', code: '23514' } };
    }
    if (this.inserted) {
      // Like the database: a player's new character follows the campaign's settings (ruled 2026-10-25): within the
      // level limit, and approved at once when approval is off.
      const joined = new Set<Row>();
      if (this.table === 'actors') {
        for (const row of this.inserted) {
          if (this.isGm(row.campaign_id) || row.owner_type !== 'user' || row.kind !== 'pc') continue;
          const settings = this.tables.campaigns.find((c) => c.id === row.campaign_id)?.settings;
          const lowest = partyLowest(this.tables.actors.filter((a) => a.campaign_id === row.campaign_id) as never);
          const max = startLevelLimit(startLevelOf(settings), lowest, startLevelFixedOf(settings));
          if (max !== null && Number(row.level) > max) {
            return { data: null, error: { message: `New characters here start at level ${max} or lower.`, code: '42501' } };
          }
          // A draft (ruled 2026-10-26) never joins at once: sending it does.
          if (row.approval === 'draft') continue;
          // Asking for an approved character that wouldn't join at once is refused, never quietly sent to the GM.
          if (joinsAtOnce(settings, Number(row.level), lowest)) {
            row.approval = 'approved';
            joined.add(row);
          } else if (row.approval === 'approved') {
            return { data: null, error: { message: 'Only the GM can approve characters.', code: '42501' } };
          }
        }
      }
      // Like the policy "assets: a players' copy starts the GM's" (#1925).
      if (this.table === 'assets' && this.inserted.some((row) => row.kind === 'mapView' && row.visibility !== 'gm')) {
        return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      }
      // Like the access rules: only the campaign's GM makes invites and fields; players make their own characters, pending.
      const allowed = (row: Row) =>
        this.isGm(row.campaign_id) ||
        // Like the access rules: members write notes (on an entry only if they can see it: mayNoteLine, above).
        (this.table === 'notes' && this.isMember(row.campaign_id)) ||
        (this.table === 'assets' && row.kind === 'portrait' && this.isMember(row.campaign_id)) ||
        (this.table === 'actors' && row.owner_user_id === this.me() && (row.approval === 'pending' || row.approval === 'draft' || joined.has(row))) ||
        // Entries were already checked against their pack's owner, and lines against their carrier (insert).
        this.table === 'library_entries' ||
        this.table === 'inventory_lines' ||
        this.table === 'carrier_loads' ||
        this.table === 'rolls' ||
        this.table === 'character_layouts' ||
        this.table === 'character_play';
      if (this.table === 'notes' && !this.inserted.every((row) => this.mayNoteLine(row))) {
        return { data: null, error: { message: "That log entry isn't in this campaign.", code: '42501' } };
      }
      if (!this.inserted.every(allowed)) {
        return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      }
      // Like the database (#1605): a value over its size limit is refused, in a new row or a changed one.
      const tooLarge = overSize(this.table, this.inserted);
      if (tooLarge) return { data: null, error: tooLarge };
      if (this.table === 'library_entries') for (const row of this.inserted) this.splitHidden(row, false);
      this.tables[this.table].push(...this.inserted);
      if (this.table === 'actors') for (const row of this.inserted) this.splitAlignment(row);
      // Like the database: a character approved on creation becomes its player's active one if they have none.
      for (const row of joined) {
        const member = this.tables.members.find((m) => m.campaign_id === row.campaign_id && m.user_id === row.owner_user_id);
        if (member && !member.active_actor_id) member.active_actor_id = row.id;
      }
      // Like the database: each link gets its GM-only part.
      if (this.table === 'campaign_packs') {
        for (const row of this.inserted) this.tables.campaign_pack_secrets.push({ id: row.id, campaign_id: row.campaign_id, overrides: {} });
      }
      const made = this.inserted.map((row) => ({ ...row }));
      // Like Supabase: .single() hands back the one row itself, not a list.
      if (this.mode !== 'many') return { data: made[0] ?? null, error: null };
      return { data: made, error: null };
    }
    let rows = this.tables[this.table].filter((row) => this.filters.every((keep) => keep(row)));
    // Like the policy "assets: read by visibility" (src/testing/fakeDb/assets.ts).
    if (this.table === 'assets') rows = rows.filter((asset) => this.mayReadAsset(asset));
    // Like the access rule: a note is read by its readers who also read the line it is on (noteReadable).
    if (this.table === 'notes') rows = rows.filter((note) => noteReadable(this.tables, note, this.me()));
    // Like the access rules: packs and their entries are their owner's only.
    const usedIn = (packId: unknown, gmOnly: boolean) =>
      this.tables.campaign_packs.some((cp) => cp.pack_id === packId && (gmOnly ? this.isGm(cp.campaign_id) : this.isMember(cp.campaign_id)));
    if (this.table === 'packs') rows = rows.filter((pack) => pack.owner_user_id === this.me() || usedIn(pack.id, false));
    if (this.table === 'library_entries') {
      // Like the access rule (#2103): an entry with a link mark reaches a member only through campaign_library and campaign_rules.
      const usedPlain = (entry: Row) => usedIn(entry.pack_id, false) && !holdsMark(entry.data) && !holdsMark(entry.name);
      rows = rows.filter(
        (entry) =>
          this.tables.packs.some((pack) => pack.id === entry.pack_id && pack.owner_user_id === this.me()) ||
          usedIn(entry.pack_id, true) ||
          // Like the access rule (fresh-session review of 2026-11-04; look-back review of #437): a patch on a GM-only
          // kind, on an item the reader can't read or on a field its target keeps GM-only is the GM's alone.
          (usedPlain(entry) && playerFacingIn(this.tables, entry, (c) => this.isMember(c))) ||
          // Like the access rule (fs-1, 2026-11-02): a table the pack marks `gmOnly: false` is every member's.
          // Never a rumours table, whatever its pack says (rm-3, …_dec_12e_rumours_gm_only.sql).
          (usedPlain(entry) && entry.kind === 'table' && (entry.data as Row | undefined)?.gmOnly === false && !rumoursTable((entry.data ?? {}) as Record<string, unknown>)) ||
          // Like the access rule (LR-10, G-247): a GM reference panel not marked "gmOnly": true is every member's.
          (usedPlain(entry) && entry.kind === 'gmReferencePanel' && panelOpenToPlayers(entry.data)),
      );
      // Like the access rules: only the pack's owner changes or deletes its entries.
      if (this.patch || this.deleting) rows = rows.filter((entry) => this.tables.packs.some((pack) => pack.id === entry.pack_id && pack.owner_user_id === this.me()));
    }
    // Like the access rules: nobody else sees a draft, not even the GM (ruled 2026-10-26).
    if (this.table === 'actors') rows = rows.filter((row) => row.approval !== 'draft' || row.owner_user_id === this.me());
    // Like the access rule "actors: read approved or own": a waiting or sent-back character is its player's and the GM's.
    if (this.table === 'actors') rows = rows.filter((row) => (row.approval ?? 'approved') === 'approved' || row.owner_user_id === this.me() || this.isGm(row.campaign_id));
    // Like the access rule (M5b step 0c): an alignment is read by its owner, the GM, or everyone when the setting says all.
    if (this.table === 'character_alignments') rows = rows.filter((row) => this.mayReadAlignment(row));
    // Like the access rule (December step 6a): a purse is read by its owner and the GM, a Down or
    // dead character's too (#1871); the stash's by every member.
    if (this.table === 'purses') rows = rows.filter((row) => this.mayReadPurse(row));
    // Like the access rules: lines are seen like their carrier; changed or removed by who may change it.
    if (this.table === 'inventory_lines') {
      rows = rows.filter((line) => {
        if (this.isGm(line.campaign_id)) return true;
        if (!this.isMember(line.campaign_id)) return false;
        const actor = this.tables.actors.find((a) => a.id === line.actor_id);
        return line.location_id !== null || (!!actor && (actor.approval === 'approved' || actor.owner_user_id === this.me()));
      });
      if (this.patch || this.deleting) rows = rows.filter((line) => this.mayChangeCarrier(line));
      if (this.deleting) {
        const gone = new Set(rows.map((row) => row.id));
        this.tables.inventory_lines = this.tables.inventory_lines.filter((row) => !gone.has(row.id));
        // Like the database: the line's GM-only row goes with it, and what was inside stays, loose.
        this.tables.inventory_line_secrets = this.tables.inventory_line_secrets.filter((row) => !gone.has(row.id));
        for (const line of this.tables.inventory_lines) if (gone.has(line.container_line_id)) line.container_line_id = null;
        return { data: rows.map((row) => ({ ...row })), error: null };
      }
    }
    if (this.table === 'locations') rows = rows.filter((place) => this.isMember(place.campaign_id));
    // Like the access rule (lu-1): every member reads party XP; it changes only through its functions.
    // The XP of a fight in a town: by the players of those in it (#2278).
    if (this.table === 'party_xp_lines') rows = rows.filter((row) => this.isMember(row.campaign_id) && (this.isGm(row.campaign_id) || (readersOfPartyXp(this.tables, row)?.includes(String(this.me())) ?? true)));
    // Like the access rules (LU7): a given level and a training are read by the GM and the character's owner.
    if (this.table === 'given_levels' || this.table === 'trainings' || this.table === 'level_ups' || this.table === 'earlier_rolls') {
      rows = rows.filter((row) => {
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && actor?.owner_type === 'user' && actor.owner_user_id === this.me());
      });
    }
    // Like the access rules (#996; hard rule 5): the GM and the character's player, and never a row marked undone.
    if (this.table === 'spell_books' || this.table === 'spell_failures') rows = rows.filter((row) => bookRowReadable(this.tables, row, this.me()));
    if (this.table === 'spell_risks') rows = rows.filter((row) => bookRowReadable(this.tables, row, this.me()) && riskStands(this.tables, row));
    // Like the access rule (LU7b; hard rule 5): the mentors are the GM's; a member reads those shown through shown_mentors.
    if (this.table === 'mentors') rows = rows.filter((row) => this.isGm(row.campaign_id));
    if (this.table === 'party_xp_counts') rows = rows.filter((row) => this.isMember(row.campaign_id));
    // Like the access rule (LU2): the GM reads every share-out record; a member, those of the characters they own.
    if (this.table === 'xp_shares') {
      rows = rows.filter((row) => {
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && actor?.owner_type === 'user' && actor.owner_user_id === this.me());
      });
    }
    if (this.table === 'inventory_line_secrets') rows = rows.filter((row) => this.isGm(row.campaign_id));
    if (this.table === 'character_layouts' && this.patch) rows = rows.filter((row) => this.mayArrange(row));
    if (this.table === 'character_play' && this.patch) rows = rows.filter((row) => this.mayPlay(row));
    // Like the access rules (M5 step 7): a light is read like its character; changed through the functions only.
    if (this.table === 'character_lights') {
      rows = rows.filter((row) => {
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && !!actor && (actor.approval === 'approved' || actor.owner_user_id === this.me()));
      });
      if (this.patch) rows = rows.filter((row) => this.mayPlay(row));
    }
    // Like the access rules (M5 step 9): statuses and rests are read like their character; secret timers by the GM.
    if (this.table === 'character_statuses' || this.table === 'character_rests') {
      rows = rows.filter((row) => {
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && !!actor && (actor.approval === 'approved' || actor.owner_user_id === this.me()));
      });
      if (this.patch) rows = rows.filter((row) => this.mayPlay(row));
    }
    // Like the access rules (M5 step 11; M5b g2): the GM reads every place, piece and group row; a player their own
    // group's row only; places, pieces and the GM's notes never leave the GM (players read shown pieces through
    // scene_pieces).
    if (MAGIC_TABLES.includes(this.table) || this.table === 'picture_shows' || this.table === 'place_pieces' || this.table === 'piece_shows' || this.table === 'town_piece_shows' || this.table === 'place_row_shows' || this.table === 'place_rows_ahead' || this.table === 'place_units_gone' || this.table === 'place_rule_switches' || this.table === 'exploration_choices' || this.table === 'knowledge_shares') rows = rows.filter((row) => this.isGm(row.campaign_id));
    if (this.table === 'places' || this.table === 'group_places' || this.table === 'place_notes') {
      const mine = (row: Row, group: unknown) => playsIn(this.tables, row.campaign_id, Number(group), this.me()) || watchOf(this.tables, row.campaign_id, this.me())?.group === Number(group);
      rows = rows.filter((row) => {
        if (this.isGm(row.campaign_id)) return true;
        if (this.table === 'place_notes' || this.table === 'places' || this.patch || !this.isMember(row.campaign_id)) return false;
        if (this.table === 'group_places') return mine(row, row.group_number);
        return this.tables.group_places.some((g) => g.place_id === row.id && g.shown === true && !g.undone && !g.moved_on && mine(row, g.group_number));
      });
    }
    if (this.table === 'status_secrets' || this.table === 'status_hidden_parts' || this.table === 'travel_group_secrets' || this.table === 'expedition_places' || this.table === 'table_pins' || this.table === 'table_reads' || this.table === 'waiting_encounters' || this.table === 'check_dismissals' || this.table === 'way_states' || this.table === 'encounter_answers' || this.table === 'place_moves' || this.table === 'level_grids' || this.table === 'grid_moves' || this.table === 'grid_reveals' || this.table === 'level_grid_views' || this.table === 'group_plans' || this.table === 'group_nights' || this.table === 'rule_hits' || this.table === 'turn_states' || this.table === 'way_reveals' || this.table === 'door_states' || DUNGEON_DOOR_TABLES.includes(this.table)) rows = rows.filter((row) => this.isGm(row.campaign_id));
    // Like the access rules (M5b step 1): the GM reads all travel and Lost rows; a player their own group's travel, and
    // its Lost only while the campaign's Getting lost is Open.
    if (this.table === 'travel_groups' || this.table === 'group_lost') {
      rows = rows.filter((row) => {
        if (this.isGm(row.campaign_id)) return true;
        if (this.patch || !this.isMember(row.campaign_id)) return false;
        const mine = playsIn(this.tables, row.campaign_id, Number(row.group_number), this.me()) || watchOf(this.tables, row.campaign_id, this.me())?.group === Number(row.group_number);
        if (this.table === 'travel_groups') return mine;
        const settings = this.tables.campaigns.find((c) => c.id === row.campaign_id)?.settings as { gettingLost?: unknown } | undefined;
        return mine && settings?.gettingLost === 'open';
      });
    }
    // Like the access rules (M5b steps 3 and 4): the GM reads every camp, camp step and activity run; a player their
    // own group's; nothing is written through the table (the functions do it).
    if (this.table === 'camps' || this.table === 'camp_entries' || this.table === 'activity_runs') {
      rows = rows.filter((row) => {
        if (this.isGm(row.campaign_id)) return true;
        if (this.patch || this.deleting || !this.isMember(row.campaign_id)) return false;
        return playsIn(this.tables, row.campaign_id, Number(row.group_number), this.me()) || watchOf(this.tables, row.campaign_id, this.me())?.group === Number(row.group_number);
      });
    }
    // Like the access rules (M5 step 12): the GM reads every request; a player their own, and the party's.
    if (this.table === 'requests') {
      rows = rows.filter((row) => (isTownRequest(row.kind) ? !this.patch && (this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && townRequestReadable(this.tables.actors, row, this.me()))) : this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && (row.requester_id === this.me() || (row.requester_id === null && row.direction === 'gmAsks')))));
    }
    // Like the access rules (m5b sheet changes): the GM reads every change; a player their own.
    if (this.table === 'sheet_changes') {
      rows = rows.filter((row) => this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && row.requester_id === this.me()));
    }
    // Like the access rules (K20, pk-13): the GM and the character's player read a seen mark; nobody writes one through
    // the table (mark_finds_seen does it).
    if (this.table === 'finds_seen') {
      rows = rows.filter((row) => {
        if (this.patch || this.deleting) return false;
        if (this.isGm(row.campaign_id)) return true;
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isMember(row.campaign_id) && actor?.owner_type === 'user' && actor.owner_user_id === this.me();
      });
    }
    // Like the access rules (P7, p7-1, p7-2): the GM reads every call's seen mark; a player their own, never another's.
    if (this.table === 'calls_seen') {
      rows = rows.filter((row) => !this.patch && !this.deleting && (this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && row.player_user_id === this.me())));
    }
    if (this.table === 'campaign_timers') rows = rows.filter((row) => this.isMember(row.campaign_id));
    if (SCENE_VOTE_TABLES.includes(this.table)) rows = rows.filter((row) => sceneVoteReadable(this.tables, this.table, row, this.me(), this.isGm(row.campaign_id)));
    if (SCENE_SUGGESTION_TABLES.includes(this.table)) rows = rows.filter((row) => sceneSuggestionReadable(this.tables, this.table, row, this.me(), this.isGm(row.campaign_id)));
    if (this.table === 'character_settlements') rows = rows.filter((row) => !this.patch && !this.deleting && settlementReadable(this.tables.actors, row, this.me(), this.isGm(row.campaign_id), this.isMember(row.campaign_id)));
    if (this.table === 'town_room_shares') rows = rows.filter((row) => !this.patch && !this.deleting && shareReadable(this.tables as unknown as Record<string, Row[]>, row, this.me(), this.isGm(row.campaign_id), this.isMember(row.campaign_id)));
    if (this.table === 'town_rooms' || this.table === 'town_nights' || this.table === 'lifestyle_picks' || this.table === 'lifestyle_days' || this.table === 'town_rests' || this.table === 'town_rest_gains' || this.table === 'town_leavings' || this.table === 'town_deposits' || this.table === 'town_coin_asks') rows = rows.filter((row) => !this.patch && !this.deleting && roomReadable(this.tables.actors, row, this.me(), this.isGm(row.campaign_id), this.isMember(row.campaign_id)));
    if (this.table === 'town_left_items' || this.table === 'town_left_answers') rows = [];
    // Like the access rules (#2453): the members read who was removed; nobody writes it.
    if (this.table === 'removed_players') rows = rows.filter((row) => !this.patch && !this.deleting && this.isMember(row.campaign_id));
    if (this.table === 'character_switches') rows = rows.filter((row) => !this.patch && !this.deleting && characterSwitchReadable(this.tables, row, this.me()));
    if (OWN_ROW_TABLES.includes(this.table) || this.table === 'picture_put_aways') rows = rows.filter((row) => ownRowReadable(this.table, row, this.me(), this.isGm(row.campaign_id), this.isMember(row.campaign_id)));
    if (this.table === 'added_note_marks') rows = rows.filter((row) => this.isGm(row.campaign_id));
    // Like the access rules (W12, 20261115110000_dec_3_w12_shop_stock.sql): the GM reads every line (fix-856-1,
    // 20261118090000_fix_856_1_shop_stock_gm_read.sql: only the GM); a player none, and can't call the stock reader either (#2001); nothing is written through the table (the functions do it; an undo puts back).
    if (this.table === 'shop_stock') {
      rows = rows.filter((row) => {
        if (this.patch || this.deleting) return false;
        return this.isGm(row.campaign_id);
      });
    }
    // Like the access rules (#2257): only the GM reads what they set in a town's shop, and nothing is written through the table.
    if (this.table === 'town_shop_marks') rows = rows.filter((row) => !this.patch && !this.deleting && this.isGm(row.campaign_id));
    // Like the access rules (dec-12 B): the GM reads every send; a player a live send to the party, or to a character
    // whose player they were when it was sent; nothing is written through the table (send_hook does it).
    if (this.table === 'hook_sends') {
      rows = rows.filter((row) => {
        if (this.isGm(row.campaign_id)) return true;
        if (this.patch || this.deleting || !this.isMember(row.campaign_id) || row.undone) return false;
        return row.actor_id === null || row.player_user_id === this.me();
      });
    }
    // Who gave a hook and its end (#1728) are read by whoever reads the send.
    if (SENT_HOOK_TABLES.includes(this.table)) {
      const reads = (send: Row) => this.isMember(send.campaign_id) && !send.undone && (send.actor_id === null || send.player_user_id === this.me());
      rows = rows.filter((row) => sentHookRowReadable(row, this.isGm(row.campaign_id), reads, this.tables.hook_sends));
    }
    // Like the access rules (M5b g4): a message reaches its two parties only (the GM and the character's player), and
    // a disappearing one leaves its recipient once they've closed it.
    if (this.table === 'messages') {
      rows = rows.filter((row) => {
        if (!this.isMember(row.campaign_id) || !(this.isGm(row.campaign_id) || row.player_user_id === this.me())) return false;
        const recipientIsMe = row.from_gm ? row.player_user_id === this.me() : this.isGm(row.campaign_id);
        return !(row.disappears && row.read_at !== null && recipientIsMe);
      });
    }
    if (this.table === 'carrier_loads') {
      rows = rows.filter((row) => {
        const actor = this.tables.actors.find((a) => a.id === row.actor_id);
        return this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && !!actor && (actor.approval === 'approved' || actor.owner_user_id === this.me()));
      });
      if (this.patch) rows = rows.filter((row) => this.mayChangeCarrier({ ...row, location_id: null }));
    }
    if (this.deleting && this.table === 'library_entries') {
      const gone = new Set(rows.map((row) => row.id));
      for (const row of rows) keepTrueCategory(this.tables, row);
      this.tables.library_entries = this.tables.library_entries.filter((row) => !gone.has(row.id));
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.table === 'campaign_packs') {
      rows = rows.filter((cp) => this.isMember(cp.campaign_id));
      if (this.patch || this.deleting) rows = rows.filter((cp) => this.isGm(cp.campaign_id));
    }
    // Like the access rules: an entry's hidden fields are for the pack's owner and the GM of a campaign using it.
    if (this.table === 'library_entry_secrets') {
      rows = rows.filter((row) => this.tables.packs.some((pack) => pack.id === row.pack_id && pack.owner_user_id === this.me()) || usedIn(row.pack_id, true));
    }
    // Like the access rules: only the GM reads or changes a link's GM-only part.
    if (this.table === 'campaign_pack_secrets') rows = rows.filter((row) => this.isGm(row.campaign_id));
    if (this.deleting && this.table === 'packs') {
      // Like the access rules: only the owner deletes; its entries and campaign links go with it. A campaign's
      // homebrew goes only with its campaign.
      if (rows.some((pack) => pack.campaign_id)) return { data: null, error: { message: "A campaign's homebrew goes only with its campaign.", code: '42501' } };
      rows = rows.filter((pack) => pack.owner_user_id === this.me());
      const gone = new Set(rows.map((row) => row.id));
      const links = new Set(this.tables.campaign_packs.filter((row) => gone.has(row.pack_id)).map((row) => row.id));
      this.tables.packs = this.tables.packs.filter((row) => !gone.has(row.id));
      for (const row of this.tables.library_entries) if (gone.has(row.pack_id)) keepTrueCategory(this.tables, row);
      this.tables.library_entries = this.tables.library_entries.filter((row) => !gone.has(row.pack_id));
      this.tables.campaign_packs = this.tables.campaign_packs.filter((row) => !gone.has(row.pack_id));
      this.tables.campaign_pack_secrets = this.tables.campaign_pack_secrets.filter((row) => !links.has(row.id));
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.deleting && this.table === 'campaign_packs') {
      const gone = new Set(rows.map((row) => row.id));
      this.tables.campaign_packs = this.tables.campaign_packs.filter((row) => !gone.has(row.id));
      this.tables.campaign_pack_secrets = this.tables.campaign_pack_secrets.filter((row) => !gone.has(row.id));
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.table === 'events') rows = rows.filter((event) => eventReadable(this.tables, event, this.me()));
    // Like the access rules (M5 step 6): members read the public reminders and the revealed check results only, never a trap's answer whose
    // trap the GM has not shown them (#1193, #1668), and never which row an answer is about.
    if (this.table === 'trap_answer_rows') rows = rows.filter((row) => this.isGm(row.campaign_id));
    // Like the access rules (M12 of the Scene build): a trap's changes, its springs and the alerts are the GM's tables.
    if (TRAP_TABLES.includes(this.table)) rows = rows.filter((row) => this.isGm(row.campaign_id));
    if (this.table === 'reminders') rows = rows.filter((row) => this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && row.is_public === true && !row.undone));
    if (this.table === 'check_results') rows = rows.filter((row) => this.isGm(row.campaign_id) || (this.isMember(row.campaign_id) && row.revealed === true && !row.undone && !hiddenTrap(this.tables, row, this.me()) && !resultUntold(this.tables, row, this.me())));
    // Like the access rules (sf-7a): the GM alone reads a reveal's row (it names the hit); players' words come from revealed_words.
    if (this.table === 'check_reveals') rows = rows.filter((row) => this.isGm(row.campaign_id));
    // Like the access rules (M5b): every member reads today's weather.
    if (this.table === 'weather_rolls') rows = rows.filter((row) => this.isMember(row.campaign_id));
    // Like the access rules (M5 step 8): members read the marching order; changes go through its functions only.
    if (this.table === 'marching_orders') rows = rows.filter((row) => this.isMember(row.campaign_id) && !this.patch);
    // Like the access rules (M5 step 8, DG14): members read the groups; changes go through their functions only.
    if (this.table === 'party_groups' || this.table === 'party_group_members') rows = rows.filter((row) => this.isMember(row.campaign_id) && !this.patch);
    if (this.orderBy.length > 0) {
      const compare = (a: Row, b: Row, column: string) =>
        typeof a[column] === 'number' ? Number(a[column]) - Number(b[column]) : String(a[column]).localeCompare(String(b[column]));
      const orderBy = this.orderBy;
      rows = [...rows].sort((a, b) => {
        for (const { column, ascending } of orderBy) {
          const by = compare(a, b, column) * (ascending ? 1 : -1);
          if (by !== 0) return by;
        }
        return 0;
      });
    }
    // Like the access rules: only the GM reads or changes invites.
    if (this.table === 'invites') rows = rows.filter((row) => this.isGm(row.campaign_id));
    // Like the access rules: only the GM changes fields, and deletes only ones no character has a value for.
    if (this.table === 'field_definitions' && (this.patch || this.deleting)) {
      rows = rows.filter((row) => this.isGm(row.campaign_id));
    }
    if (this.deleting && this.table === 'assets') {
      rows = rows.filter((row) => this.isGm(row.campaign_id) || (row.kind === 'portrait' && row.uploaded_by === this.me()));
      const gone = new Set(rows.map((row) => row.id));
      this.tables.assets = this.tables.assets.filter((row) => !gone.has(row.id));
      for (const actor of this.tables.actors) if (gone.has(actor.portrait_asset_id)) actor.portrait_asset_id = null;
      for (const campaign of this.tables.campaigns) if (gone.has(campaign.sigil_asset_id)) campaign.sigil_asset_id = null;
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.deleting && this.table === 'companies') {
      // Like the access rules: the GM deletes a company only while no character is in it.
      rows = rows.filter((row) => this.isGm(row.campaign_id) && !this.tables.actors.some((a) => a.company_id === row.id));
      const gone = new Set(rows.map((row) => row.id));
      this.tables.companies = this.tables.companies.filter((row) => !gone.has(row.id));
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.deleting && this.table === 'field_definitions') {
      rows = rows.filter(
        (row) =>
          !this.tables.actors.some(
            (a) => a.campaign_id === row.campaign_id && Object.hasOwn((a.fields as object) ?? {}, String(row.key)),
          ),
      );
      const gone = new Set(rows.map((row) => row.id));
      this.tables.field_definitions = this.tables.field_definitions.filter((row) => !gone.has(row.id));
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.deleting) {
      if (this.table !== 'actors') throw new Error(`The fake database doesn't delete from ${this.table}`);
      // Like the access rules: never-approved or archived characters, by their owner or the GM.
      rows = rows.filter(
        (row) =>
          (row.approval !== 'approved' || row.status === 'archived') &&
          (this.isGm(row.campaign_id) || row.owner_user_id === this.me()),
      );
      const gone = new Set(rows.map((row) => row.id));
      this.tables.actors = this.tables.actors.filter((row) => !gone.has(row.id));
      // Like the database: its books and failed spells go with it.
      this.tables.spell_books = this.tables.spell_books.filter((row) => !gone.has(row.actor_id));
      this.tables.spell_failures = this.tables.spell_failures.filter((row) => !gone.has(row.actor_id));
      this.tables.spell_risks = this.tables.spell_risks.filter((row) => !gone.has(row.actor_id));
      for (const member of this.tables.members) if (gone.has(member.active_actor_id)) member.active_actor_id = null;
      return { data: rows.map((row) => ({ ...row })), error: null };
    }
    if (this.patch) {
      const patch = this.patch;
      const tooLarge = overSize(this.table, rows.map((row) => ({ ...row, ...patch })));
      if (tooLarge) return { data: null, error: tooLarge };
      // Like the database (M5 step 4): a change made from an old copy of a line is refused; a real change raises the version.
      if (this.table === 'inventory_lines' && 'version' in this.patch) {
        const seen = this.patch.version;
        if (rows.some((row) => row.version !== seen)) return { data: null, error: { message: STALE, code: STALE_CODE } };
      }
      // Like private.guard_conditions (KM1): a device never writes a line's conditions itself.
      if (this.table === 'inventory_lines' && rows.some((row) => writesMarks(patch, row))) return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
      // Like private.no_things_for_the_dead (KM2, #1870).
      if (this.table === 'inventory_lines') {
        const more = (row: Row) => Number(patch.qty ?? row.qty) > Number(row.qty);
        const comes = rows.filter((row) => (patch.actor_id !== undefined && row.actor_id !== patch.actor_id) || more(row));
        const dead = comes.map((row) => deadReceiver(this.tables.actors, patch.actor_id === undefined ? row.actor_id : patch.actor_id)).find((no) => no);
        if (dead) return dead;
      }
      // Like the database (M5 small fixes): magic armour's base is one of its own choices, picked once by a player.
      if (this.table === 'inventory_lines' && 'base_armour_id' in this.patch) {
        const picked = this.patch.base_armour_id;
        for (const row of rows) {
          const armour = (row.item_data as { armour?: { baseArmour?: { choose?: unknown } } } | null)?.armour;
          const choose = Array.isArray(armour?.baseArmour?.choose) ? armour.baseArmour.choose : [];
          if (picked !== null && !choose.includes(picked)) return { data: null, error: { message: "That isn't one of this armour's bases." } };
          if (!this.isGm(row.campaign_id) && row.base_armour_id && picked !== row.base_armour_id) {
            return { data: null, error: { message: "Only the GM changes the base armour once it's chosen.", code: '42501' } };
          }
        }
      }
      if (this.table === 'inventory_lines') {
        const change = { ...this.patch };
        delete change.version;
        this.patch = change;
        for (const row of rows) row.version = Number(row.version ?? 1) + 1;
      }
      if (this.table === 'inventory_line_secrets') rows = rows.filter((row) => this.isGm(row.campaign_id));
      // Like the database: only your own profile, and saving your name marks it as chosen.
      if (this.table === 'profiles') rows = rows.filter((row) => row.id === this.me());
      // Like the access rules: only the GM edits the campaign and its companies.
      if (this.table === 'campaigns') rows = rows.filter((row) => this.isGm(row.id));
      if (this.table === 'companies') rows = rows.filter((row) => this.isGm(row.campaign_id));
      // Like the access rules: your own notes, or any as GM; only the text changes.
      if (this.table === 'notes') {
        rows = rows.filter((row) => this.isGm(row.campaign_id) || row.created_by === this.me());
        for (const row of rows) row.updated_at = new Date(Date.now() + 1).toISOString();
      }
      // Like the database (…_m5_places_messages.sql: check_copy_version, place_note_rules): a change to a place's notes
      // from an old copy is refused; one that is taken raises their version and dates them.
      if (this.table === 'place_notes') {
        const seen = this.patch.version;
        if (rows.some((row) => row.version !== seen)) return { data: null, error: { message: STALE, code: STALE_CODE } };
        this.patch = { ...this.patch, version: Number(seen) + 1, updated_at: new Date(Date.now() + 1).toISOString() };
      }
      // Like the database (follow-up C, cf-7; 04): a player changes a character's class or race only before approval.
      if (this.table === 'actors' && ('classes' in this.patch || 'race_ref' in this.patch)) {
        const patch = this.patch;
        const moved = (row: Row) => ('classes' in patch && JSON.stringify(patch.classes) !== JSON.stringify(row.classes)) || ('race_ref' in patch && patch.race_ref !== row.race_ref);
        if (rows.some((row) => moved(row) && !this.isGm(row.campaign_id) && row.approval === 'approved')) {
          return { data: null, error: { message: "Only the GM can change an approved character's class or race.", code: '42501' } };
        }
      }
      // Like the database (private.guard_expertise): after approval the owner only adds points; a move is a command of its own.
      if (this.table === 'actors' && 'expertise' in this.patch) {
        const points = this.patch.expertise;
        if (readTag(this.headers)?.type === 'character.movePoints') return { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
        if (rows.some((row) => !this.isGm(row.campaign_id) && takesPointsBack(row, points))) return { data: null, error: { message: 'Only the GM can move expertise points once the character is approved.', code: '42501' } };
      }
      // Like the database: an archived character keeps its company.
      if (this.table === 'actors' && 'company_id' in this.patch) {
        const patch = this.patch;
        rows = rows.filter((row) => row.status !== 'archived' || row.company_id === patch.company_id);
      }
      // Like the database (…_dec_give_character_reassign.sql): only the GM changes an owner, and only to a player of
      // the campaign or to the GM himself.
      const reassigning = this.table === 'actors' && ('owner_type' in this.patch || 'owner_user_id' in this.patch);
      if (reassigning) {
        const patch = this.patch;
        for (const row of rows) {
          const toPlayer = this.tables.members.some((m) => m.campaign_id === row.campaign_id && m.user_id === patch.owner_user_id && m.base_role === 'player');
          if (!this.isGm(row.campaign_id) || (patch.owner_type === 'user' ? !toPlayer : patch.owner_type !== 'gm')) {
            return { data: null, error: { message: 'A character can only be given to a player of this campaign.', code: '42501' } };
          }
        }
      }
      // Like the database (…_dec_7_5m_2_place_map.sql, private.check_place_map): a place's map is a map of its campaign.
      if (this.table === 'places' && this.patch.map_asset_id) {
        const asset = this.patch.map_asset_id;
        if (rows.some((row) => row.map_asset_id !== asset && !this.tables.assets.some((a) => a.id === asset && a.kind === 'map' && a.campaign_id === row.campaign_id))) {
          return { data: null, error: { message: "That picture can't be this place's map.", code: '42501' } };
        }
      }
      // Like the database (PM4, private.guard_member_update): on an expedition a player's own switch is the GM's to allow.
      if (this.table === 'members' && 'active_actor_id' in this.patch) {
        for (const row of rows) {
          const refusal = this.patch.active_actor_id === row.active_actor_id ? null : switchRefusedOnTrip(this.tables, row, this.me());
          if (refusal) return { data: null, error: refusal };
        }
      }
      for (const row of rows) {
        const wasApproved = row.approval === 'approved';
        const was = { approval: row.approval, review_note: row.review_note };
        const handedOn = this.table === 'inventory_lines' && (('actor_id' in this.patch && this.patch.actor_id !== row.actor_id) || ('location_id' in this.patch && this.patch.location_id !== row.location_id));
        const sending = this.table === 'actors' && row.approval === 'draft' && this.patch.approval === 'pending';
        const wasRow = { ...row };
        if (this.table === 'library_entries' && 'data' in this.patch) keepTrueCategory(this.tables, row, this.patch.data);
        Object.assign(row, this.patch, this.table === 'actors' ? { updated_at: newStamp() } : {});
        if (this.table === 'inventory_lines') Object.assign(row, this.storedLine(row, wasRow));
        // Like the database: a draft sent joins at once when the campaign says so (ruled 2026-10-26).
        if (sending) {
          const settings = this.tables.campaigns.find((c) => c.id === row.campaign_id)?.settings;
          const lowest = partyLowest(this.tables.actors.filter((a) => a.campaign_id === row.campaign_id) as never);
          if (joinsAtOnce(settings, Number(row.level), lowest)) row.approval = 'approved';
        }
        if (this.table === 'actors') clearSendBackNote(was, row);
        if (this.table === 'library_entries' && 'data' in this.patch) this.splitHidden(row, true);
        if (this.table === 'actors' && 'fields' in this.patch) this.splitAlignment(row);
        // Like the database: hidden charges are spent when the uses reach the GM's total; used again with none
        // left, the holder is shown it's spent (note_fizzle).
        if (this.table === 'inventory_lines' && 'charges_used' in this.patch && row.charges_hidden) {
          const secret = this.tables.inventory_line_secrets.find((x) => x.id === row.id);
          if (secret?.spent) row.spent_shown = true;
          if (secret && !secret.spent && secret.charges_total !== null && Number(row.charges_used) >= Number(secret.charges_total)) secret.spent = true;
        }
        // Like the database: a pin goes away when its item is handed on, only when its holder or place really changes
        // (private.unpin_when_handed_on, 20261109130000_m5b_weapon_mode_characters_only.sql: `is distinct from`).
        // mirrors: private.unpin_when_handed_on from 20261109130000_m5b_weapon_mode_characters_only.sql
        if (handedOn) {
          row.pinned = false;
          row.at_hand_hidden = false;
        }
        // Like the database: a container that changes hands takes what's in it along.
        if (this.table === 'inventory_lines' && ('actor_id' in this.patch || 'location_id' in this.patch)) {
          for (const inner of this.tables.inventory_lines) {
            if (inner.container_line_id === row.id) Object.assign(inner, { actor_id: row.actor_id, location_id: row.location_id });
          }
        }
        if (this.table === 'profiles') row.named_at ??= new Date().toISOString();
        // Like the database: archiving the active character leaves its player with none.
        if (this.table === 'actors' && row.status === 'archived') {
          for (const member of this.tables.members) if (member.active_actor_id === row.id) member.active_actor_id = null;
        }
        // Like the database: a character given on leaves play for whoever had it, is in play for a new player who has
        // none, and its alignment's owner follows it.
        if (reassigning) {
          const owner = row.owner_type === 'user' ? row.owner_user_id : null;
          for (const member of this.tables.members) {
            if (member.active_actor_id === row.id && member.user_id !== owner) member.active_actor_id = null;
          }
          const member = owner ? this.tables.members.find((m) => m.campaign_id === row.campaign_id && m.user_id === owner) : undefined;
          if (member && !member.active_actor_id && row.approval === 'approved' && (row.kind ?? 'pc') === 'pc' && row.status !== 'archived') {
            member.active_actor_id = row.id;
          }
          for (const a of this.tables.character_alignments) if (a.actor_id === row.id) a.owner_user_id = owner;
        }
        // Like the database (PM4): a request to play a character that can't be played any more ends. Logged with the write.
        if (this.table === 'actors') endSwitchOfCharacter(this.tables, row, (_table, changed, patch) => Object.assign(changed, patch, { version: Number(changed.version) + 1 }));
        // Like the database: a player's first approved character becomes their active one.
        if (this.table === 'actors' && !wasApproved && row.approval === 'approved' && row.owner_user_id) {
          const member = this.tables.members.find(
            (m) => m.campaign_id === row.campaign_id && m.user_id === row.owner_user_id,
          );
          if (member && !member.active_actor_id) member.active_actor_id = row.id;
        }
      }
    }
    // Like PostgREST: "guide:data->creationGuide" reads one key of a JSON column under a name of its own.
    const jsonColumns = [...this.columns.matchAll(/(\w+):(\w+)->(\w+)/g)].map(([, alias, column, key]) => ({ alias: alias!, column: column!, key: key! }));
    const shaped = rows.map((row) => {
      const copy: Row = { ...row };
      for (const { alias, column, key } of jsonColumns) {
        const json = row[column];
        copy[alias] = json && typeof json === 'object' && !Array.isArray(json) ? ((json as Row)[key] ?? null) : null;
      }
      if (this.columns.includes('packs(')) {
        const pack = this.tables.packs.find((p) => p.id === row.pack_id);
        copy.packs = pack ? { name: pack.name, version: pack.version, kind: pack.kind, campaign_id: pack.campaign_id ?? null, extra_meta: pack.extra_meta ?? {}, content_rev: pack.content_rev ?? 0, format_version: pack.format_version ?? 1 } : null;
      }
      if (this.columns.includes('party_xp_counts(')) {
        copy.party_xp_counts = this.tables.party_xp_counts.filter((c) => c.xp_line_id === row.id).map(({ line_id, units }) => ({ line_id, units }));
      }
      if (this.columns.includes('spell_books(')) Object.assign(copy, bookParts(this.tables, row, this.me()));
      if (this.columns.includes('campaigns(')) {
        const campaign = this.tables.campaigns.find((c) => c.id === row.campaign_id);
        copy.campaigns = campaign
          ? { name: campaign.name, sigil_asset_id: campaign.sigil_asset_id ?? null, retired_at: campaign.retired_at ?? null }
          : null;
      }
      if (this.columns.includes('profiles!members_user_id_fkey(display_name)')) {
        const profile = this.tables.profiles.find((p) => p.id === row.user_id);
        copy.profiles = profile ? { display_name: profile.display_name } : null;
      }
      return copy;
    });
    if (this.mode === 'single') {
      return shaped.length === 1 ? { data: shaped[0], error: null } : { data: null, error: { message: 'Expected one row' } };
    }
    if (this.mode === 'maybe') return { data: shaped[0] ?? null, error: null };
    // Like the database (supabase/config.toml, max_rows): one read sends at most 1,000 rows, so a long read is paged.
    return { data: shaped.slice(this.offset, this.offset + Math.min(this.limitTo ?? MAX_ROWS, MAX_ROWS)), error: null };
  }
}

// The tables the database logs (members have no id in the stand-in, so they're keyed by campaign and person).
const LOGGED = [
  'campaigns', 'members', 'invites', 'companies', 'field_definitions', 'assets', 'actors', 'notes', 'campaign_packs', 'library_entries', 'campaign_pack_secrets',
  'inventory_lines', 'inventory_line_secrets', 'carrier_loads', 'character_layouts', 'character_play', 'campaign_clocks', 'sessions', 'expeditions',
  'reminders', 'check_results', 'character_lights', 'marching_orders', 'party_group_members', 'weather_rolls', 'character_statuses', 'status_secrets', 'status_hidden_parts', 'character_rests',
  'expedition_places', 'places', 'place_notes', 'group_places', 'place_pieces', 'piece_shows', 'town_piece_shows', 'place_row_shows', 'place_rows_ahead', 'place_units_gone', 'magic_row_shows', 'picture_shows', 'picture_put_aways', 'added_note_marks', 'place_rule_switches', 'exploration_choices', 'knowledge_shares', 'requests', 'sheet_changes', 'table_pins', 'table_reads', 'messages', 'character_alignments', 'waiting_encounters', 'check_dismissals', 'way_states', 'encounter_answers',
  'turn_actions', 'turn_states', 'way_reveals', 'door_states', 'group_sights',
  'level_grids', 'grid_moves', 'grid_reveals', 'level_grid_views', 'group_plans', 'group_nights', 'rule_hits', 'trap_changes', 'trap_spring_lines',
  'travel_groups', 'travel_group_secrets', 'group_lost', 'camps', 'camp_entries', 'activity_runs', 'sheet_changes', 'hook_sends', 'hook_send_ends', 'player_marks', 'player_notes', 'scene_votes', 'campaign_timers', 'scene_suggestions', 'scene_suggestions_put_away', 'character_switches', 'removed_players', 'character_settlements', 'place_moves', 'purses',
  'finds_seen', 'calls_seen', 'shop_stock', 'town_shop_marks', 'town_arrivals', 'town_rooms', 'town_nights', 'lifestyle_picks', 'lifestyle_days', 'town_rests', 'town_rest_gains', 'town_leavings', 'town_deposits', 'town_coin_asks', 'town_left_items', 'town_left_answers', 'town_room_shares', 'party_xp_lines', 'xp_shares', 'given_levels',
  // LU10 (#832): the trainings and the GM's mentor list (LU7's tables), so their changes are logged and undone here too.
  'trainings', 'mentors',
  // LU12a (#1329), LU12b (#834): the level-up record, so level.confirm's Undo marks it undone here too.
  'level_ups',
  // #2569: the rolls made later for a level taken before.
  'earlier_rolls',
  'patron_standings',
  'spell_books', 'spell_failures', 'spell_risks',
] as const;

type EventLog = (
  table: (typeof LOGGED)[number],
  before: Row | null,
  after: Row | null,
  tag: { type: string; level: string; requestId: string; fiat?: boolean; reason?: string | null; whatFor?: string | null } | null,
  reverting?: Row,
) => void;

function snapshotLogged(tables: FakeWorld['tables']) {
  return new Map(
    LOGGED.map((table) => [
      table,
      new Map(tables[table].map((row) => [String(row.id ?? row.actor_id ?? `${String(row.campaign_id)}/${String(row.user_id)}`), structuredClone(row)])),
    ]),
  );
}

/** The command's tag from the request header, decoded like the database does. */
function readTag(headers: Headers): { type: string; level: string; requestId: string; part?: number; fiat?: boolean; reason?: string | null } | null {
  const value = headers.get('x-grimoire-command');
  if (!value) return null;
  try {
    const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { type: string; level: string; requestId: string; part?: number; fiat?: boolean; reason?: string | null; whatFor?: unknown };
    // Like the database: a purse line's own words come from the function, never from the header (dec-6b review).
    delete parsed.whatFor;
    return parsed;
  } catch {
    return null;
  }
}
