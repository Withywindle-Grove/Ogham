// The worlds the map of a step's effects is recorded in (#1637, SA1 of docs/specs/scene-advance.md), on the stand-in
// database: a table of two characters with one invented setting whose five ways of exploring hold what the thirteen
// kinds of step need, and an invented adventure whose hall leads four ways. Invented names only (hard rule 2).
import fenTrek from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CurrentUser } from '../core/commands.ts';
import type { FakeWorld } from './fakeDb.ts';

const AT = '2026-12-22T00:00:00Z';
export const TURN = 600;
export const HOUR = 3600;
export const DAY = 24 * HOUR;

export interface StepTable {
  gm: string;
  campaign: string;
  wren: string;
  ash: string;
  user: CurrentUser;
  /** The campaign's clock, in seconds. */
  clock: () => number;
  /** The live travel days, "group: day". */
  travelDays: () => string[];
  /** The place group 1 is at. */
  here: () => string | undefined;
}

const check = (id: string, name: string, every: { value: number; unit: string }) => ({
  procedure: [{ id, name, icon: 'monster', kind: 'check', checkId: id }],
  checks: [{ id, name, every, chance: { die: 'd6', on: [1] } }],
});

/**
 * Creeping (turns; Lurkers every 2), Shore walk (4-hour steps), Market town (parts of the day), Wading (days, a sky by
 * season) and Drifting (a step in a unit the app can't read).
 */
const MODES = [
  { id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, forArea: 'dungeon', movement: {}, ...check('lurk', 'Lurkers', { value: 2, unit: 'turn' }) },
  { id: 'shore', name: 'Shore walk', step: { value: 4, unit: 'hour' }, forArea: 'pointToPoint', movement: {}, procedure: [], checks: [] },
  { id: 'town', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, ...check('bells', 'Bell thieves', { value: 1, unit: 'day' }) },
  { id: 'wade', name: 'Wading', step: { value: 1, unit: 'day' }, checks: [], procedure: [{ id: 'sky', name: 'Sky', icon: 'weather', kind: 'roll', tableBySeason: { spring: 'spring-sky', summer: 'summer-sky' } }] },
  { id: 'drift', name: 'Drifting', step: { value: 1, unit: 'tide' }, procedure: [], checks: [] },
];

function pack(world: FakeWorld, table: Pick<StepTable, 'gm' | 'campaign'>, id: string, name: string, kind: string) {
  world.tables.packs.push({ id, owner_user_id: table.gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: AT, extra_meta: {} });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: table.campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  return (entryKind: string, entryId: string, entryName: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${entryKind}-${entryId}`, pack_id: id, kind: entryKind, pack_entry_id: entryId, name: entryName, data: { id: entryId, name: entryName, ...data } });
}

/** The table: the GM, and Sam's two characters, both travelling light. `split`: Ash is in Group 2. */
export function stepTable(world: FakeWorld, { split = false }: { split?: boolean } = {}): StepTable {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = { encumbrance: { mode: 'coin' } };
  for (const actor of [wren, ash]) world.tables.carrier_loads.push({ actor_id: actor, campaign_id: campaign, tier: 'Light', load: 0, version: 1 });
  if (split) {
    world.tables.party_groups.push({ id: 'group-1', campaign_id: campaign, number: 1 }, { id: 'group-2', campaign_id: campaign, number: 2 });
    world.tables.party_group_members.push({ id: 'member-wren', actor_id: wren, campaign_id: campaign, group_number: 1, version: 1 }, { id: 'member-ash', actor_id: ash, campaign_id: campaign, group_number: 2, version: 1 });
  }
  return {
    gm,
    campaign,
    wren,
    ash,
    user: { id: gm, roles: { [campaign]: 'gm' } },
    clock: () => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds),
    travelDays: () => world.tables.travel_groups.filter((t) => !t.undone).map((t) => `${String(t.group_number)}: ${String(t.day)}`).sort(),
    here: () => world.tables.group_places.find((g) => g.campaign_id === campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id as string | undefined,
  };
}

/** The Fen Rules: `MODES`, treasure worth XP, and a calendar whose start is unknown (so a season's roll asks first). */
export function fenRules(world: FakeWorld, table: StepTable): void {
  const entry = pack(world, table, 'pack-fen', 'Fen Rules', 'setting');
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    seasons: [{ id: 'spring', name: 'Spring' }, { id: 'summer', name: 'Summer' }],
    currency: [{ key: 'gp', label: 'Gold', valueInBase: 1 }],
    xp: { treasure: { perGp: 1 } },
    encumbrance: { mode: 'coin', treasureWeights: { treasure: 1 } },
    exploration: { modes: MODES },
  });
  entry('table', 'spring-sky', 'Spring sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] });
  entry('table', 'summer-sky', 'Summer sky', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Haze' }] });
  entry('calendar', 'reckoning', 'Reckoning of the river towns', { months: [{ name: 'Thawmonth', days: 28, season: 'spring' }, { name: 'Highsun', days: 31, season: 'summer' }] });
}

/** The fixture's Fen trek: days on foot, weather, camp with a night check (Prowlers). */
export function fenTrekRules(world: FakeWorld, table: StepTable): void {
  const entry = pack(world, table, 'pack-trek', 'Fen sample', 'setting');
  const lists = JSON.parse(fenTrek) as Record<string, { id: string; name?: string }[]>;
  for (const [list, kind] of [['rulesSets', 'rulesSet'], ['items', 'item'], ['lightTypes', 'lightType'], ['tables', 'table']] as const) {
    for (const data of lists[list] ?? []) entry(kind, data.id, data.name ?? data.id, data);
  }
}

/** A session running and an expedition under way in this way of exploring; gives back the expedition's id. */
export async function underWay(world: FakeWorld, table: StepTable, mode: string): Promise<string> {
  world.signInAs(table.gm);
  await world.db.rpc('start_session', { campaign: table.campaign });
  const started = await world.db.rpc('start_expedition', { campaign: table.campaign, mode_id: mode });
  if (started.error) throw new Error(started.error.message);
  return String(world.tables.expeditions.find((x) => x.campaign_id === table.campaign)!.id);
}

/** The groups' first travel day, as the travel card starts it (12 leagues on foot). */
export async function firstDay(world: FakeWorld, table: StepTable, groups: number[]): Promise<void> {
  for (const group_no of groups) {
    const { error } = await world.db.rpc('start_travel_day', { campaign: table.campaign, group_no, day: 0, total: 12, pace: 'foot' });
    if (error) throw new Error(error.message);
  }
}

/**
 * The Drowned Mill (Creeping): the party in 1. The Mill Hall. From it: 2. The Reed Gallery (1 turn; not made in the
 * campaign yet), 3. The Eel Market (1 turn; a settlement), 4. The Vault (1 turn; the vault door is locked) and, on the
 * Shingle Beach (Shore walk), 5. The Landing (2 turns).
 */
export function drownedMill(world: FakeWorld, table: StepTable, expedition: string): void {
  const entry = pack(world, table, 'pack-mill', 'The Drowned Mill', 'adventure');
  entry('location', 'mill', 'The Drowned Mill', { type: 'area', mode: 'dungeon' });
  entry('location', 'beach', 'The Shingle Beach', { type: 'area', mode: 'pointToPoint', arrivalId: 'landing' });
  const rooms = [['hall', '1', 'The Mill Hall', 'mill'], ['gallery', '2', 'The Reed Gallery', 'mill'], ['market', '3', 'The Eel Market', 'mill'], ['vault', '4', 'The Vault', 'mill'], ['landing', '5', 'The Landing', 'beach']] as const;
  for (const [id, key, name, parentId] of rooms) entry('location', id, name, { type: 'location', key, parentId, ...(id === 'market' ? { settlement: { size: 'Hamlet', population: 40 } } : {}) });
  const way = (to: string, value: number, more: Record<string, unknown> = {}) => entry('route', `hall-${to}`, `hall-${to}`, { from: 'hall', to, travel: [{ by: 'walk', name: 'Walk', value, unit: 'turn' }], ...more });
  way('gallery', 1);
  way('market', 1);
  way('vault', 1, { barrier: { name: 'The vault door', extraTurns: 0 }, locked: { note: 'Swollen shut.' } });
  way('landing', 2);
  for (const [id, key, name, parentId] of rooms.filter(([room]) => room !== 'gallery')) {
    world.tables.places.push({
      id: `place-${id}`, campaign_id: table.campaign, name, description: '', version: 1, undone: false, created_by: table.gm, pack_id: 'pack-mill', pack_entry_id: id, pack_type: null, pack_parent_id: parentId, pack_key: key,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, settlement: id === 'market' ? { size: 'Hamlet', population: 40 } : null, created_at: AT, updated_at: AT,
    });
  }
  world.tables.group_places.push({ id: 'visit-hall', campaign_id: table.campaign, expedition_id: expedition, group_number: 1, place_id: 'place-hall', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
}

/** A silver chalice worth 50 gold in Wren's pack: treasure that counts once for XP at a settlement. */
export function chalice(world: FakeWorld, table: StepTable): void {
  world.tables.inventory_lines.push({
    id: 'line-chalice', campaign_id: table.campaign, actor_id: table.wren, location_id: null, library_entry_id: null, name: 'Silver chalice', category: 'treasure', weight_coin: 10, slots: null, stack: null, qty: 1,
    container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: { value: { gp: 50 } }, source_pack_id: null, source_entry_id: null,
    charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1,
    base_armour_id: null, needs_fuel: false, fuel_left_seconds: null, mode_id: null, identified: true, appears_as: '', noticed: '', revealed_fields: [], created_at: AT,
  });
}
