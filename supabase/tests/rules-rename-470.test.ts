// Tickets #470 and #482 (spec supplement-import, sitting C): the database reads a campaign's rules sets and its load
// tiers with the rule choices made, through a rename (supabase/migrations/20261203190000_rules_rename_470.sql,
// 20261203210000_rules_rename_470_trimmed.sql, 20261203233000_load_rename_482.sql,
// 20261204030000_load_tier_default_529.sql). TEST project only (CI: a local Supabase); invented content. The pack's rules
// set says, by "lamp-oil" (its `byOption`):
//   on: weather every two days, load tier Lit; off: weather every day, load tier Doused; low, the default, so also what
//   no choice reads: no weather, load tier Dim.
//   Purpose: the database reads a choice under a renamed option exactly as the app does, case by case from one table
//   (src/testing/renamedChoiceCases.ts): old ids trimmed, only valid ids, and no refused rename:
//   * in the weather a player may enter (#470);
//   * in a character's load tier, the app's own tier asked too (#482).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { RENAMED_CHOICE_CASES } from '../../src/testing/renamedChoiceCases.ts';
import { loadRules, loadTiers } from './loadTiers.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const packs: string[] = [];
const DAY = 24 * 60 * 60;
/** What the database says by the choice read, the trip a day old: the weather due (its start, or the refusal) and the load tier. */
const SAYS = {
  on: { weather: 0, tier: 'Lit' },
  off: { weather: "That isn't the weather that's due. Enter today's.", tier: 'Doused' },
  none: { weather: "The weather isn't rolled on this expedition.", tier: 'Dim' },
};
const rulesFor = (days: number, label: string) => ({ weather: { tables: { any: 'fen-sky' }, rollEvery: { value: days, unit: 'day' } }, ...loadRules(label) });

async function makePack(options: { id: string; replaces?: unknown }[]): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen oil' }).select('id').single()).id as string;
  packs.push(id);
  const option = (o: { id: string; replaces?: unknown }) => ({
    pack_id: id,
    kind: 'option',
    pack_entry_id: o.id,
    name: o.id,
    data: { name: o.id, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }], default: 'low', ...o },
  });
  must(
    await world.admin
      .from('library_entries')
      .insert([
        { pack_id: id, kind: 'rulesSet', pack_entry_id: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', name: 'Fen oil', ...loadRules('Plain'), byOption: { 'lamp-oil=on': rulesFor(2, 'Lit'), 'lamp-oil=off': rulesFor(1, 'Doused'), 'lamp-oil=low': loadRules('Dim') } } },
        { pack_id: id, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } },
        ...options.map(option),
      ])
      .select('id'),
  );
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of packs) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** A fresh campaign on the pack, its choices stored so. */
async function campaignOn(packId: string, choices: Record<string, string>): Promise<string> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Lamp Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players', encumbrance: { mode: 'coin' } } }).select('id').single()).id as string;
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
  return campaignId;
}

/** Player A's try at the first weather of a Wilderness trip a day old: its start, or the refusal. */
async function enter(campaignId: string): Promise<number | string> {
  const expeditionId = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
  expect((await world.gm.db.rpc('set_clock', { campaign: campaignId, to_seconds: DAY })).error).toBeNull();
  const db = world.playerA.db as unknown as Db;
  const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, enterWeather, { campaignId, expeditionId, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '2', rolledBy: 'players' as const });
  return done.ok ? done.value.startsAt : done.message;
}

describe('the database reads a rule choice through a rename', () => {
  it.each(RENAMED_CHOICE_CASES)('$name', async ({ replaces, others = [], choices, reads }) => {
    const campaignId = await campaignOn(await makePack([{ id: 'lamp-oil', replaces }, ...others]), choices);
    const { weather, tier } = SAYS[reads ?? 'none'];
    expect({ weather: await enter(campaignId), load: await loadTiers(world, campaignId) }).toEqual({ weather, load: { database: tier, app: tier } });
  });
});
