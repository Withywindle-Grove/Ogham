// Ticket #471 (spec supplement-import, sitting C): with no choice stored for the weather's optional rule, the database
// uses the option's own default, as the app does (supabase/migrations/20261203200000_weather_default_471.sql). TEST
// project only (CI: a local Supabase); invented content. The setting's day weather runs only with "lamp-oil:on"; a player
// can enter the weather only where the database reads that choice. Each case also reads the app's own answer.
//   Purpose:
//   * a campaign with nothing stored gets the option's default, the same as the app: on by default, off by default;
//   * a stored choice wins over the default, also one stored under an old id the option replaces;
//   * an option with no default stays off, as before, even with "on" as its first choice; so does one that extends another.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { choicesInPlay, loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { optionOn } from '../../src/modules/expedition/modes.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const packs = { on: '', off: '', none: '', extending: '' };
const NOT_ROLLED = "The weather isn't rolled on this expedition.";
const SPEC = 'lamp-oil:on';

async function makePack(name: string, option: { default?: string; extends?: string }): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  must(
    await world.admin
      .from('library_entries')
      .insert([
        { pack_id: id, kind: 'rulesSet', pack_entry_id: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', name: 'Fen oil', weather: { tables: { any: 'fen-sky' }, onlyWithOption: SPEC } } },
        { pack_id: id, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } },
        {
          pack_id: id,
          kind: 'option',
          pack_entry_id: 'lamp-oil',
          name: 'Lamp oil',
          data: { id: 'lamp-oil', name: 'Lamp oil', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], replaces: ['lantern-oil'], ...option },
        },
      ])
      .select('id'),
  );
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  packs.on = await makePack('Fen oil, on by default', { default: 'on' });
  packs.off = await makePack('Fen oil, off by default', { default: 'off' });
  packs.none = await makePack('Fen oil, no default', {});
  packs.extending = await makePack('Fen oil, a zine’s', { default: 'on', extends: 'reed-oil' });
}, 300_000);

afterAll(async () => {
  for (const id of Object.values(packs)) if (id) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/**
 * A fresh campaign on the pack with these stored choices, players rolling the weather, a Wilderness trip at 0: what
 * player A's try at the first weather gives (its start, or the refusal), and whether the app has the weather on.
 */
async function enter(packId: string, choices: Record<string, string>): Promise<{ database: number | string; appOn: boolean }> {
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
  const setting = await loadCampaignSetting(world.gm.db as unknown as Db, world.gm.id, campaignId);
  const db = world.playerA.db as unknown as Db;
  const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, enterWeather, { campaignId, expeditionId, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '2', rolledBy: 'players' as const });
  return { database: done.ok ? done.value.startsAt : done.message, appOn: optionOn(SPEC, choicesInPlay(setting!)) };
}
const ON = { database: 0, appOn: true };
const OFF = { database: NOT_ROLLED, appOn: false };

describe("the weather's optional rule with nothing stored uses the option's default (#471)", () => {
  it("nothing stored, on by default: the weather is rolled, as in the app", async () => {
    expect(await enter(packs.on, {})).toEqual(ON);
  });

  it('nothing stored, off by default: no weather, as in the app', async () => {
    expect(await enter(packs.off, {})).toEqual(OFF);
  });

  it('a stored choice wins over the default, both ways', async () => {
    expect(await enter(packs.on, { 'lamp-oil': 'off' })).toEqual(OFF);
    expect(await enter(packs.off, { 'lamp-oil': 'on' })).toEqual(ON);
  });

  it('a choice stored under an old id wins over the default too', async () => {
    expect(await enter(packs.on, { 'lantern-oil': 'off' })).toEqual(OFF);
  });

  it('an option with no default stays off, as before, and so does one that extends another', async () => {
    expect(await enter(packs.none, {})).toEqual(OFF);
    expect(await enter(packs.extending, {})).toEqual(OFF);
  });
});
