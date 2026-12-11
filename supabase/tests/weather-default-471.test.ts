// Tickets #471, #486 and #529: with no choice stored for an optional rule, the database uses
// the option's own default, as the app does (supabase/migrations/20261203200000_weather_default_471.sql,
// 20261203230000_by_option_default_486.sql, 20261204030000_load_tier_default_529.sql). TEST project only (CI: a local
// Supabase); invented content. The setting's day weather runs only with "lamp-oil" on; a player can enter the weather only
// where the database reads that choice.
//   Purpose: the database reads an option's default exactly as the app does, case by case from one table
//   (src/testing/optionDefaultCases.ts), each case asking the app too:
//   * where the weather itself names the option it needs (#471);
//   * where the option switches the weather on in the rules set, through its `byOption` (#486);
//   * in a character's load tier, where the option changes the load tiers (#529).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { choicesInPlay, type CampaignSetting } from '../../src/modules/library/settingInPlay.ts';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { optionOn } from '../../src/modules/expedition/modes.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { OPTION_DEFAULT_CASES, type OptionDefaultCase } from '../../src/testing/optionDefaultCases.ts';
import { loadRules, loadTiers } from './loadTiers.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const made: string[] = [];
const NOT_ROLLED = "The weather isn't rolled on this expedition.";
const SPEC = 'lamp-oil:on';
const weather = { tables: { any: 'fen-sky' } };

/** The two ways a setting's weather hangs on the option: the rules set's fields, and whether the app has the weather on. */
const WAYS: { way: string; rules: Record<string, unknown>; appOn: (setting: CampaignSetting) => boolean }[] = [
  { way: 'the weather names the option (#471)', rules: { weather: { ...weather, onlyWithOption: SPEC } }, appOn: (setting) => optionOn(SPEC, choicesInPlay(setting)) },
  { way: "the rules set's byOption switches the weather on (#486)", rules: { byOption: { 'lamp-oil=on': { weather } } }, appOn: (setting) => setting.rulesSets.some((r) => r.weather !== undefined) },
];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of made) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** The case's packs, the entry ids of their options in the case's order, one of them with the rules set. */
async function makePacks(packs: OptionDefaultCase['packs'], rulesIn: number, rules: Record<string, unknown>): Promise<string[]> {
  const entryIds = packs.map(() => crypto.randomUUID() as string).sort();
  const ids: string[] = [];
  for (const [i, { option }] of packs.entries()) {
    const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: `Fen oil ${i + 1}` }).select('id').single()).id as string;
    made.push(id);
    ids.push(id);
    const entries = [
      ...(i === rulesIn
        ? [
            { id: crypto.randomUUID() as string, pack_id: id, kind: 'rulesSet', pack_entry_id: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', name: 'Fen oil', ...rules } },
            { id: crypto.randomUUID() as string, pack_id: id, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } },
          ]
        : []),
      ...(option
        ? [
            {
              id: entryIds[i]!,
              pack_id: id,
              kind: 'option',
              pack_entry_id: 'lamp-oil',
              name: 'Lamp oil',
              data: { id: 'lamp-oil', name: 'Lamp oil', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], replaces: ['lantern-oil'], ...option },
            },
          ]
        : []),
    ];
    if (entries.length > 0) must(await world.admin.from('library_entries').insert(entries).select('id'));
  }
  return ids;
}

/** A fresh campaign on the case's packs with their stored choices, players rolling the weather, loads weighed in coins. */
async function campaignOn({ packs, rulesIn = 0 }: OptionDefaultCase, rules: Record<string, unknown>): Promise<string> {
  const ids = await makePacks(packs, rulesIn, rules);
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
  must(await world.admin.from('campaign_packs').insert(packs.map((p, i) => ({ campaign_id: campaignId, pack_id: ids[i]!, option_choices: p.choices ?? {}, priority: i + 1 }))).select());
  return campaignId;
}

/**
 * On a Wilderness trip at 0: what player A's try at the first weather gives (its start, or the refusal), and whether the
 * app has the weather on.
 */
async function enter(c: OptionDefaultCase, { rules, appOn }: (typeof WAYS)[number]): Promise<{ database: number | string; appOn: boolean }> {
  const campaignId = await campaignOn(c, rules);
  const expeditionId = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'wilderness' }).select('id').single()).id as string;
  const setting = await loadCampaignSetting(world.gm.db as unknown as Db, world.gm.id, campaignId);
  const db = world.playerA.db as unknown as Db;
  const done = await runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, enterWeather, { campaignId, expeditionId, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '2', rolledBy: 'players' as const });
  return { database: done.ok ? done.value.startsAt : done.message, appOn: appOn(setting!) };
}

describe.each(WAYS)("an optional rule with nothing stored uses the option's default: $way", (way) => {
  it.each(OPTION_DEFAULT_CASES)('$name', async (c) => {
    expect(await enter(c, way)).toEqual(c.on ? { database: 0, appOn: true } : { database: NOT_ROLLED, appOn: false });
  });
});

describe("an optional rule with nothing stored uses the option's default: the load tiers (#529)", () => {
  it.each(OPTION_DEFAULT_CASES)('$name', async (c) => {
    const tier = c.on ? 'Lit' : 'Plain';
    expect(await loadTiers(world, await campaignOn(c, { ...loadRules('Plain'), byOption: { 'lamp-oil=on': loadRules('Lit') } }))).toEqual({ database: tier, app: tier });
  });
});
