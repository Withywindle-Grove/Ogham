// The stand-in database hides a told ability again as the database does (#1066 fix-forward;
// supabase/migrations/20261217040000_pack10b_1066_hidden_facts_both_rules.sql; hard rule 5). The real rule is proved on
// the database (supabase/tests/mg1-divide-hide.test.ts, Hide 4f and 4g). Invented names only: Wren carries a Bone horn
// not yet known for what it is, with two abilities.
//   1. Hiding "ability:0", with both told, takes that one ability, and only it, off the line.
//   2. Hiding "everything" leaves no ability on the line.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand } from '../core/commands.ts';
import { tellItem, untellItem } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

const GEESE = { name: 'Call the geese', note: 'Three geese come', uses: { count: 2, per: 'rest' } };
const HUSH = { name: 'Hush the reeds', note: 'The reeds fall still', uses: { count: 1, per: 'day' } };
const registry = createAppRegistry();

let world: FakeWorld;
let gm = '';
let campaign = '';
let wren = '';

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', {});
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({ id: 'entry-horn-07', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'horn-07', name: 'Bone horn', data: { id: 'horn-07', name: 'Bone horn', category: 'gear', startsUnidentified: true, abilities: [GEESE, HUSH] } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.inventory_lines.push({
    id: 'line-horn', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-horn-07', name: 'Bone horn', category: 'gear', weight_coin: 10, slots: null, stack: 1, qty: 1,
    container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: 'pack-fen', source_entry_id: 'horn-07',
    charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved',
    per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', revealed_fields: [], identified: false,
  });
  world.signInAs(gm);
});

const horn = () => world.tables.inventory_lines.find((l) => l.id === 'line-horn')!;
const line = () => ({ id: 'line-horn', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: null, archived: false } });
const asGm = <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, command, input);

describe('the stand-in hides a told ability again (#1066)', () => {
  it.fails('hiding "ability:0", with both told, takes that one alone off the line', async () => {
    expect((await asGm(tellItem, { line: line(), fact: ['ability:0', 'ability:1'] })).ok).toBe(true);
    expect((horn().item_data as { abilities?: unknown }).abilities).toEqual([GEESE, HUSH]);
    expect((await asGm(untellItem, { line: line(), fact: 'ability:0' })).ok).toBe(true);
    expect((horn().item_data as { abilities?: unknown }).abilities).toEqual([HUSH]);
    expect(horn().revealed_fields).toEqual(['magic', 'ability:1']);
  });

  it.fails('hiding "everything" leaves no ability on the line', async () => {
    expect((await asGm(tellItem, { line: line(), fact: 'everything' })).ok).toBe(true);
    expect((await asGm(untellItem, { line: line(), fact: 'everything' })).ok).toBe(true);
    expect(horn().item_data).not.toHaveProperty('abilities');
    expect(horn().revealed_fields).toEqual([]);
  });
});
