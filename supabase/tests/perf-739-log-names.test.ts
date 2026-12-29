// The log's names in one read (Perf P3e, #739; docs/specs/performance-store.md, The store (the border; pa-9's outside
// list) and What counts; rulings pa-5, pa-6, pa-9; hard rule 5). Tested on what the DATABASE sends, never on what a
// screen draws. TEST project or CI's local database; invented names and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash, a company), one character field, a place
// with a piece (the GM's alone), a stash, an item line on each character, and one more of Wren's that player A drops
// (so the log keeps its copy as a gone line). What it checks:
//   * public.log_names gives the GM and each player, part by part, exactly what the 21 reads loadLogNames made before
//     gave that person (each read as it made it, under the reader's own read rules);
//   * a place and its piece, the GM's alone, are in the GM's names and never in a player's (hard rule 5);
//   * loadLogNames, on this database, names what the separate reads named: the people, the GM, the characters, the
//     company, the field, the stash and the dropped item (from the log's copy).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { loadLogNames } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { removeItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let vaultId = '';
let pieceId = '';
let stashId = '';
let droppedId = '';
let fieldId = '';

const VAULT = 'The Drowned Vault';
const PIECE = 'Eels behind the grate.';
const STASH = 'Under the ferry steps';
const DROPPED = 'Cracked reed lamp';

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

type Rows = Record<string, unknown>[];
/** The parts, each named as the answer names it, and the key each is compared on (rows with no order of their own). */
const KEYS: Record<string, string> = {
  members: 'user_id', removed_players: 'user_id', actors: 'id', companies: 'id', field_definitions: 'id', campaign_packs: 'id', inventory_lines: 'id',
  locations: 'id', character_lights: 'id', character_statuses: 'id', status_truths: 'id', character_rests: 'id', places: 'id', group_places: 'id',
  gm_messages: 'id', place_pieces: 'id', piece_shows: 'id', safe_ends: 'id', sheet_changes: 'id', purses: 'id',
  party_moves: 'clock_event_id', expedition_events: 'reverts_event_id',
};
/** Rows in a stable order (by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key: string) => [...((rows ?? []) as Rows)].sort((a, b) => String(a[key]).localeCompare(String(b[key])));

/** What the 21 reads loadLogNames made before #739 give this person, one read each, as it made them. */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  const c = campaignId;
  const read = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as Rows;
  };
  const reads: Record<string, Rows> = {
    members: await read(db.from('members').select('user_id, base_role, profiles!members_user_id_fkey(display_name)').eq('campaign_id', c)),
    // Those the GM removed, by the name of that day (#2453).
    removed_players: await read(db.from('removed_players').select('user_id, name').eq('campaign_id', c).eq('undone', false)),
    actors: await read(db.from('actors').select('id, name').eq('campaign_id', c)),
    companies: await read(db.from('companies').select('id, name').eq('campaign_id', c)),
    field_definitions: await read(db.from('field_definitions').select('id, label').eq('campaign_id', c)),
    campaign_packs: await read(db.from('campaign_packs').select('id, pack_name').eq('campaign_id', c)),
    inventory_lines: await read(db.from('inventory_lines').select('id, name, category, item_data, stack, qty, actor_id, location_id, container_line_id').eq('campaign_id', c)),
    locations: await read(db.from('locations').select('id, name, kind').eq('campaign_id', c)),
    character_lights: await read(db.from('character_lights').select('id, actor_id, name').eq('campaign_id', c)),
    character_statuses: await read(db.from('character_statuses').select('id, actor_id, name, levels, level').eq('campaign_id', c)),
    // KG-2 (#968): the truth of a status from a secret condition, under its table's own rule (the GM's alone).
    status_truths: await read(db.from('status_hidden_parts').select('id, name, levels').eq('campaign_id', c)),
    character_rests: await read(db.from('character_rests').select('id, actor_id').eq('campaign_id', c)),
    places: await read(db.from('places').select('id, name').eq('campaign_id', c)),
    group_places: await read(db.from('group_places').select('id, place_id').eq('campaign_id', c)),
    gm_messages: await read(db.from('gm_messages').select('id, body').eq('campaign_id', c)),
    place_pieces: await read(db.from('place_pieces').select('id, body').eq('campaign_id', c)),
    piece_shows: await read(db.from('piece_shows').select('id, piece_id, group_number').eq('campaign_id', c)),
    safe_ends: await read(db.from('expeditions').select('id').eq('campaign_id', c).eq('ended_safe', true)),
    sheet_changes: await read(db.from('sheet_changes').select('id, actor_id, label, to_value').eq('campaign_id', c)),
    purses: await read(db.from('purses').select('id, actor_id').eq('campaign_id', c)),
    party_moves: await read(db.rpc('party_moves', { campaign: c })),
    expedition_events: await read(db.from('events').select('reverts_event_id').eq('campaign_id', c).eq('target_table', 'expeditions')),
  };
  return {
    ...Object.fromEntries(Object.entries(reads).map(([name, rows]) => [name, sorted(rows, KEYS[name]!)])),
    // Oldest first, as the page-at-a-time read gave them: a later copy of a line wins, so the order is compared too.
    gone_lines: await read(db.from('events').select('target_id, before, seq').eq('campaign_id', c).eq('target_table', 'inventory_lines').is('after', null).order('seq', { ascending: true })),
  };
}

/** The one read's answer, the parts with no order of their own in the same stable order. */
async function oneRead(person: Person): Promise<Record<string, unknown>> {
  const answer = must(await person.db.rpc('log_names', { campaign: campaignId })) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(answer).map(([name, rows]) => [name, KEYS[name] ? sorted(rows, KEYS[name]) : rows]));
}

const idsOf = (rows: unknown) => ((rows ?? []) as Rows).map((row) => String(row.id));

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  fieldId = must(await world.admin.from('field_definitions').insert({ campaign_id: campaignId, key: 'muscle', label: 'Muscle', type: 'number', sort_order: 1 }).select('id').single()).id as string;
  vaultId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: VAULT }).select('id').single()).id as string;
  pieceId = must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: vaultId, kind: 'description', body: PIECE }).select('id').single()).id as string;
  // The campaign's one stash (each campaign has it from the start), named here.
  stashId = must(await world.admin.from('locations').update({ name: STASH }).eq('campaign_id', campaignId).eq('kind', 'stash').select('id').single()).id as string;
  const line = (actorId: string, name: string) => ({ campaign_id: campaignId, actor_id: actorId, name, category: 'gear', stack: 1, qty: 1, how_got: 'found' });
  const made = must(await world.admin.from('inventory_lines').insert([line(world.wrenId, 'Coil of rope'), line(world.ashId, 'Eel spear'), line(world.wrenId, DROPPED)]).select('id, name')) as { id: string; name: string }[];
  droppedId = made.find((row) => row.name === DROPPED)!.id;
  // Player A drops the lamp: the line is gone, and the log keeps its copy.
  const user = (await loadCurrentUser(asDb(world.playerA))) as CurrentUser;
  const carrier: CarrierRef = { campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false };
  const dropped = await runCommand(registry, asDb(world.playerA), user, removeItem, { line: { id: droppedId, carrier }, qty: 1, of: 1 });
  if (!dropped.ok) throw new Error(dropped.message);
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the log's names in one read (P3e)", () => {
  // Purpose: the GM and each player get from the one read, part by part, exactly what the 21 reads gave them.
  it("gives the GM and each player, part by part, exactly today's reads", async () => {
    for (const person of [world.gm, world.playerA, world.playerB]) {
      expect(await oneRead(person)).toEqual(await todaysReads(person));
    }
    // The fixture's rows do reach someone, so the equality above compares real rows.
    const gm = await oneRead(world.gm);
    for (const name of ['members', 'actors', 'companies', 'field_definitions', 'inventory_lines', 'locations', 'places', 'place_pieces', 'gone_lines']) {
      expect([name, ((gm[name] ?? []) as Rows).length > 0]).toEqual([name, true]);
    }
  });

  // Purpose (hard rule 5): a place and its piece, the GM's alone, are in the GM's names and never in a player's.
  it("gives the GM the hidden place and its piece, and never a player", async () => {
    const gm = await oneRead(world.gm);
    expect(idsOf(gm.places)).toContain(vaultId);
    expect(idsOf(gm.place_pieces)).toContain(pieceId);
    for (const player of [world.playerA, world.playerB]) {
      const theirs = await oneRead(player);
      expect(idsOf(theirs.places)).not.toContain(vaultId);
      expect(idsOf(theirs.place_pieces)).not.toContain(pieceId);
      expect(JSON.stringify(theirs)).not.toContain(VAULT);
      expect(JSON.stringify(theirs)).not.toContain(PIECE);
    }
    const names = await loadLogNames(asDb(world.playerA), campaignId, world.playerA.id);
    expect(names.placeNames?.has(vaultId)).toBe(false);
    expect(names.pieces?.has(pieceId)).toBe(false);
  });

  // Purpose: loadLogNames names, from the one read, the people, the GM, the characters, the company, the field, the
  // stash and the dropped item from the log's copy, for the GM and a player alike.
  it('names what the log names, for the GM and a player', async () => {
    for (const person of [world.gm, world.playerA]) {
      const names = await loadLogNames(asDb(person), campaignId, person.id);
      expect([...(names.gms ?? [])]).toEqual([world.gm.id]);
      expect(names.people.has(world.playerB.id)).toBe(true);
      expect(names.characters.get(world.wrenId)).toBe('Wren of the Lantern Wardens');
      expect(names.characters.get(world.ashId)).toBe('Ash the Reed Cutter');
      expect(names.companies?.get(world.companyId)).toBe('The Sluice Gate Company');
      expect(names.fields?.get(fieldId)).toBe('Muscle');
      expect(names.stashIds?.has(stashId)).toBe(true);
      expect(names.items?.get(droppedId)).toBe(DROPPED);
    }
  });
});
