// Ticket #470 (spec supplement-import, sitting C): the database reads a campaign's rules sets with the rule choices made,
// through a rename (supabase/migrations/20261203190000_rules_rename_470.sql, 20261203210000_rules_rename_470_trimmed.sql).
// TEST project only (CI: a local Supabase); invented content. The pack's rules set has no weather but with "lamp-oil=on"
// (its `byOption`), so a player can enter the weather only where the database reads that choice.
//   Purpose: the database reads a choice under a renamed option exactly as the app does, case by case from one table
//   (src/testing/renamedChoiceCases.ts): old ids trimmed, only valid ids, and no refused rename.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { RENAMED_CHOICE_CASES } from '../../src/testing/renamedChoiceCases.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const packs: string[] = [];
const NOT_ROLLED = "The weather isn't rolled on this expedition.";

async function makePack(options: { id: string; replaces?: unknown }[]): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen oil' }).select('id').single()).id as string;
  packs.push(id);
  const option = (o: { id: string; replaces?: unknown }) => ({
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
  it.each(RENAMED_CHOICE_CASES)('$name', async ({ replaces, others = [], choices, reads }) => {
    const packId = await makePack([{ id: 'lamp-oil', replaces }, ...others]);
    expect(await enter(packId, choices)).toBe(reads === 'on' ? 0 : NOT_ROLLED);
  });
});
