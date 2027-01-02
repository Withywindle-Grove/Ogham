// The campaign log's counts by table: which tables a log line must be about to move each count (`CampaignLog` keeps them;
// campaignLog.tsx's hooks read them). Moved out of campaignLog.tsx, which was over 400 lines (cs-10).
import type { LoggedChange } from '../core/events.ts';
import { isOwnRequest } from '../core/ownWrites.ts';

// Party XP's lines change only by a log line about them (the level-up loop, LU3 fix, #826): an xp.* command, a treasure
// counted at a settlement, an Undo of one. The Player tab reads them again only then (`usePartyXpVersion`), not on
// every log line, so a tap there stays within its read target (scripts/perf-count.mjs).
const PARTY_XP_TABLES = new Set(['party_xp_lines']);
// The rows the level notice's gate reads (LU9; review of #1049, nit 3): a character's given levels, trainings and level
// records, the mentors, the requests a training is asked in, and the campaign's mode and clock (an expedition or a
// session starting or ending moves the mode). The notice reads again only after one of these (`useLevelVersion`).
const LEVEL_TABLES = ['given_levels', 'trainings', 'level_ups', 'earlier_rolls', 'mentors', 'requests', 'campaigns', 'campaign_clocks', 'expeditions', 'sessions'];
// Counts of their own, each going up once after a burst of log lines about its tables: a part that reads by one reads
// nothing for any other line. `levelScene`: the level's tile on the Scene, which leaves the clock's own moves out, so
// Next turn reads nothing for it. `notices`: a player's put-away marks, and the hooks and rumours sent (#1689).
// `votes`: a vote called, ended or undone (#1686), or held by the GM, whose own line that is (#1687); a ballot has no
// line, so none is heard. `timer`: the GM's timer (#1687). `bookRow`: what the eyes of a place's book text read
// (#1671): a row shown or hidden, or readied at a place read ahead (#2388), an Undo of either, and a character moved to another group (the group's record is
// carried or put aside). `magicRow`: a magic item's row shown or hidden, or an Undo of it (#1674); the GM's log alone
// has these lines. `pictures`: a creature's or a person's picture shown to a group (#1673): the GM's show, hide or
// Undo; a player's put away; and for players, who get no line of a show, their group's own signal, which Next turn
// never moves. `nights`: a group's night (#1805). `checks`: a check's result, recorded, changed or undone (#2793). `spellRisk`: why a caster's spells may fail, which ends with the expedition (#2426). `traps`: a trap changed, or that undone (#1697). `bookPictures`: the eyes of a place's own pictures
// (#2043), the GM's. `added`: a note on what a player added put away or taken back (#1843); what adds to one, by `addsHeard`. `switches`: a request to switch
// characters, sent, answered or ended (#1847). `leftItems`: an item left at a service of a town, its days, its answer or its end (#2265). `shopAsks`: what a player asks at a town's shop, answered or ended (#2261 to #2263), and for a service (#2680). `rests`: a character's rest in a town, what its nights gave, and the hour of dawn (#2273, #2274). `doors`: what a dungeon's doors are worked out from (#1961). `storedCoins`: coins stored in a town, and a request for them (#2268). `innWaits`: a night or a day of living that is due, and a room left behind (#2271, #2272, #2275): what makes, answers or ends one. The GM's Scene (#2304):
// `campaign`: the campaign's own row, its name and settings; `marching`: a marching order; `gridMoves`: the marker's
// moves on a dungeon's map; `calls`: the hooks and rumours of the packs, and what was sent of them; `people`: the players,
// their invites and characters, and what waits on a sheet (`peopleHeard` hears the rows that hold more than that). Every change of these rows writes its line (private.log_change), and the GM reads each.
export const TABLE_VERSIONS = {
  xp: PARTY_XP_TABLES,
  level: new Set(LEVEL_TABLES),
  levelScene: new Set(LEVEL_TABLES.filter((table) => table !== 'campaign_clocks')),
  notices: new Set(['player_marks', 'hook_sends', 'calls_seen', 'hook_send_ends']),
  votes: new Set(['scene_votes', 'campaign_timers']),
  timer: new Set(['campaign_timers']),
  bookRow: new Set(['place_row_shows', 'place_rows_ahead', 'party_group_members']),
  bookPictures: new Set(['picture_shows', 'party_group_members']),
  magicRow: new Set(['magic_row_shows']),
  pictures: new Set(['picture_shows', 'picture_put_aways', 'party_group_members', 'group_place_signals']),
  suggestions: new Set(['scene_suggestions', 'scene_suggestions_put_away']),
  nights: new Set(['group_nights']),
  checks: new Set(['check_results']),
  spellRisk: new Set(['spell_risks', 'expeditions']),
  traps: new Set(['trap_changes']),
  added: new Set(['added_note_marks']),
  switches: new Set(['character_switches']),
  leftItems: new Set(['town_left_items', 'town_left_answers']),
  shopAsks: new Set(['requests']),
  rests: new Set(['town_rests', 'town_rest_gains', 'campaigns']),
  campaign: new Set(['campaigns']),
  marching: new Set(['marching_orders']),
  gridMoves: new Set(['grid_moves']),
  calls: new Set(['hook_sends', 'campaign_packs', 'campaign_pack_secrets', 'packs', 'library_entries', 'library_entry_secrets']),
  people: new Set(['members', 'invites', 'character_alignments', 'field_definitions', 'sheet_changes']),
  storedCoins: new Set(['town_deposits', 'town_coin_asks']),
  innWaits: new Set(['town_nights', 'town_rooms', 'town_leavings', 'lifestyle_days', 'expeditions', 'character_settlements']),
  doors: new Set(['campaign_packs', 'packs', 'library_entries', 'library_entry_secrets', 'level_grids', 'way_reveals']),
} as const;

// What the GM's note on what a player added is worked out from (private.player_adds). By the command and not the table:
// a character's row changes with every hit point.
// A move too: what was made on a character not approved yet is in the note once it is moved off it.
const ADDS = new Set(['inventory.add', 'inventory.move', 'purse.add', 'character.movePoints']);
const ADDED_TO = new Set(['inventory_lines', 'purses', 'actors']);
/** Whether a line can change that note: an add, a move, or an Undo in a table that holds one. */
export const addsHeard = (event: LoggedChange | undefined): boolean => (event?.reverts ? ADDED_TO.has(event.targetTable ?? '') : ADDS.has(event?.type ?? ''));

// What the GM's Players page reads of a character's row (`loadPlayers`, `loadGmCharacters`), and of its play: the spells
// prepared. A lost hit point changes neither.
const PEOPLE_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  actors: ['name', 'approval', 'status', 'kind', 'owner_type', 'owner_user_id', 'level', 'hp_max', 'backstory', 'fields', 'portrait_asset_id', 'company_id', 'classes', 'race_ref', 'creation', 'edited_fields', 'review_sections', 'weapon_skills'],
  character_play: ['prepared'],
};
/** Whether a line on a character's row, or on its play, can change the GM's Players page (#2342). */
export function peopleHeard(event: LoggedChange | undefined): boolean {
  const columns = PEOPLE_COLUMNS[event?.targetTable ?? ''];
  if (!columns) return false;
  return !event?.before || !event.after || columns.some((column) => column in event.after!);
}

// The counts that a command of this device raises as it answers, before its lines come: what the GM just changed shows
// at once. A command that does not say which row it wrote raises all but `campaign` (#2304).
const AT_ONCE: readonly (keyof TableVersions)[] = ['campaign', 'calls', 'people'];
/**
 * `answered`: the counts to raise for a command's answer. `heard`: whether its line `requestId` finds the count raised
 * already. Never for a command that failed or had no answer (`forgetOwnRequest`): the page read before its change was
 * in, so a line that still comes counts as anyone's.
 */
export function ownCounts() {
  const raised = new Map<string, readonly string[]>();
  return {
    answered(requestId: string | undefined, table: string | undefined): readonly (keyof TableVersions)[] {
      const names = AT_ONCE.filter((name) => (table === undefined ? name !== 'campaign' : (TABLE_VERSIONS[name] as ReadonlySet<string>).has(table) || (name === 'people' && table === 'actors')));
      if (requestId) raised.set(requestId, names);
      if (raised.size > 50) raised.delete(raised.keys().next().value!);
      return names;
    },
    heard: (requestId: string | undefined, name: string): boolean => isOwnRequest(requestId) && (raised.get(requestId ?? '')?.includes(name) ?? false),
  };
}

// What the GM's list of ways on is worked out from (`loadMoveOn`, moveOnWays.ts; #2314): where the groups stand, the
// ways' and doors' states, the rules switched, who is in which group, and the packs.
const TRAVEL_TABLES = new Set(['group_places', 'places', 'expeditions', 'way_states', 'way_reveals', 'door_states', 'place_rule_switches', 'party_group_members', 'campaign_packs', 'campaign_pack_secrets', 'packs', 'library_entries', 'library_entry_secrets']);
/**
 * Whether a line can change that list; `keys`: whether the list names a lock's key and who carries it. A character's
 * row counts when it is new, or when its name or whether it is in play changed, never for its hit points. A line that
 * names no table, or none (lines may have been missed), can.
 */
export function changesTravel(event: LoggedChange | null, keys: boolean): boolean {
  const table = event?.targetTable;
  if (!table || TRAVEL_TABLES.has(table)) return true;
  if (table === 'inventory_lines') return keys;
  if (table !== 'actors') return false;
  return !event.before || !event.after || ['name', 'approval', 'status', 'kind'].some((column) => column in event.after!);
}

export type TableVersions = Record<keyof typeof TABLE_VERSIONS, number>;
/** What the GM's page reads by its count alone, at no other line (#2304, #2342): raised once more when the channels are in again after a return. */
export const BY_COUNT_ALONE: readonly (keyof TableVersions)[] = ['campaign', 'marching', 'gridMoves', 'calls', 'people'];
export const TABLE_VERSION_NAMES = Object.keys(TABLE_VERSIONS) as (keyof TableVersions)[];

/** Every count, each as `of` gives it. */
const each = (of: (name: keyof TableVersions) => number) => Object.fromEntries(TABLE_VERSION_NAMES.map((name) => [name, of(name)])) as TableVersions;
/** These counts up by one. */
export const someUp = (v: TableVersions, names: readonly (keyof TableVersions)[]): TableVersions => ({ ...v, ...Object.fromEntries(names.map((name) => [name, v[name] + 1])) });
export const FIRST_VERSIONS = each(() => 0);
/** Every count up by one: on coming back to the page, any of them may have moved. */
export const allUp = (v: TableVersions): TableVersions => each((name) => v[name] + 1);
