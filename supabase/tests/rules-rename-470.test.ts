// Ticket #470 (spec supplement-import, sitting C): the database reads a campaign's rules sets with the rule choices made,
// through a rename (supabase/migrations/20261203190000_rules_rename_470.sql). TEST project only (CI: a local Supabase);
// invented content. The pack's rules set has no weather but with "lamp-oil=on" (its `byOption`), so a player can enter the
// weather only where the database reads that choice; the option lamp-oil replaces lantern-oil, then rush-oil.
//   Purpose:
//   * a choice saved under an old id still counts after the rename;
//   * a choice under the option's own id wins over one under an old id, and the first old id listed over the next;
//   * an old id that is still one of the pack's options, or that two of them claim, is no rename: its choice doesn't move.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const packs = { renamed: '', stillThere: '', claimedTwice: '' };
const NOT_ROLLED = "The weather isn't rolled on this expedition.";

async function makePack(name: string, others: { id: string; replaces?: string[] }[]): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  const option = (o: { id: string; replaces?: string[] }) => ({
    pack_id: id,
    kind: 'option',
    pack_entry_id: o.id,
    name: o.id,
    data: { name: o.id, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], default: 'off', ...o },
  });
  must(
    await world.admin
      .from('library_entries')
      .insert([
        { pack_id: id, kind: 'rulesSet', pack_entry_id: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', name: 'Fen oil', byOption: { 'lamp-oil=on': { weather: { tables: { any: 'fen-sky' } } } } } },
        { pack_id: id, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } },
        ...[{ id: 'lamp-oil', replaces: ['lantern-oil', 'rush-oil'] }, ...others].map(option),
      ])
      .select('id'),
  );
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  packs.renamed = await makePack('Fen oil', []);
  packs.stillThere = await makePack('Fen oil, the old rule kept', [{ id: 'lantern-oil' }]);
  packs.claimedTwice = await makePack('Fen oil, claimed twice', [{ id: 'candle-oil', replaces: ['lantern-oil'] }]);
}, 300_000);

afterAll(async () => {
  for (const id of Object.values(packs)) if (id) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** Player A's try at the first weather of a fresh Wilderness trip, the campaign's choices stored so: its start, or the refusal. */
async function enter(packId: string, choices: Record<string, string>): Promise<number | string> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Lamp Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players' } }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: choices, priority: 1 }).select());
  const expeditionId = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
  const db = world.playerA.db as unknown as Db;
  const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, enterWeather, { campaignId, expeditionId, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '2', rolledBy: 'players' as const });
  return done.ok ? done.value.startsAt : done.message;
}

describe("the database's rules sets read a rule choice through a rename (#470)", () => {
  it('a choice saved under an old id still counts after the rename', async () => {
    expect(await enter(packs.renamed, { 'lantern-oil': 'on' })).toBe(0);
    expect(await enter(packs.renamed, { 'lantern-oil': 'off' })).toBe(NOT_ROLLED);
  });

  it("a choice under the option's own id wins over one under an old id", async () => {
    expect(await enter(packs.renamed, { 'lamp-oil': 'on', 'lantern-oil': 'off' })).toBe(0);
    expect(await enter(packs.renamed, { 'lamp-oil': 'off', 'lantern-oil': 'on' })).toBe(NOT_ROLLED);
  });

  it('of two old ids, the first listed wins', async () => {
    expect(await enter(packs.renamed, { 'lantern-oil': 'on', 'rush-oil': 'off' })).toBe(0);
    expect(await enter(packs.renamed, { 'lantern-oil': 'off', 'rush-oil': 'on' })).toBe(NOT_ROLLED);
  });

  it("an old id that is still one of the pack's options is no rename", async () => {
    expect(await enter(packs.stillThere, { 'lantern-oil': 'on' })).toBe(NOT_ROLLED);
  });

  it('an old id two options claim is no rename for either', async () => {
    expect(await enter(packs.claimedTwice, { 'lantern-oil': 'on' })).toBe(NOT_ROLLED);
  });
});
