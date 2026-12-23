// #1994: a rules set an optional rule switches off supplies nothing in the database, as in the app (#936, #1971)
// (supabase/migrations/20261226000000_fix_1994_rules_set_option_off.sql). TEST project or a local stack; invented content.
//   Purpose: with its option off, a rules set gives no load level, no hidden charges, no category word, no Down mark, no
//   level gate, no open alignments and no score, and is not among the campaign's rules sets; with it on, it gives them all.
//   The option's default counts when no choice is stored, the older `onlyWithOption` and a list of options are read too,
//   and an option that names none switches nothing off. A set whose option the database can't tell stays in force, but for
//   its level gates, which then hold nothing (a level the app offers is never refused), and the alignments, which it does
//   not open over a lower pack that keeps them to their owners (hard rule 5). The app and the database then say the same: the charges on what a player adds, the level gate and the Down
//   mark, with the option off and on.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { forgetCampaignSetting, loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import type { Db } from '../../src/core/supabase.ts';
import { downAtOf } from '../../src/modules/characters/hp.ts';
import { levelGatesOf } from '../../src/modules/library/levelUpRules.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let lower = '';
let upper = '';

const makePack = async (name: string, priority: number) => {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, created_by: world.gm.id, option_choices: {}, priority }).select('id'));
  return id;
};
const entry = async (pack: string, kind: string, id: string, data: Record<string, unknown>) =>
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind, pack_entry_id: id, name: id, data: { id, ...data } }).select('id'));
const levels = (label: string) => ({ coin: { maxLoadCoin: 600, tiers: [{ label, max: 600, movement: '30 ft' }] } });

/** The upper pack's rules set, gated as given, under these stored choices. */
async function gate(gated: Record<string, unknown>, choices: Record<string, string> = {}) {
  must(await world.admin.from('library_entries').delete().eq('pack_id', upper).eq('kind', 'rulesSet').select('id'));
  await entry(upper, 'rulesSet', 'moss-rules', {
    ...gated,
    encumbrance: levels('Mossbound'),
    magicItems: { charges: { hidden: true, wand: '1d4' } },
    itemCategories: [{ id: 'wand', name: 'Wands', singular: 'Moss rod' }],
    death: { at: -5 },
    levelUp: { gates: [{ kind: 'time' }] },
    alignmentVisibility: 'all',
    abilities: ['MOSS'],
  });
  must(await world.admin.from('campaign_packs').update({ option_choices: choices }).eq('campaign_id', world.campaignId).eq('pack_id', upper).select('id'));
}

/** What the database reads for the campaign now. */
function read(): Record<string, unknown> {
  const c = `'${world.campaignId}'::uuid`;
  const out = runSql(
    sqlTarget(),
    `select jsonb_build_object(
       'sets', (select jsonb_agg(s -> 'id') from jsonb_array_elements(private.campaign_rules_sets(${c})) s where s ->> 'id' in ('fen-rules', 'moss-rules')),
       'level', private.campaign_encumbrance(${c}) #>> '{coin,tiers,0,label}',
       'hidden', private.charges_hidden_for(${c}, 'wand', '{}'::jsonb),
       'word', private.category_singular(${c}, 'wand'),
       'down', private.down_at(${c}),
       'alignments', private.alignment_visible_to_all(${c}),
       'scores', private.score_keys(${c}) && array['MOSS'],
       'levels', (select private.level_needs_met(a, 0, 2) from public.actors a where a.id = '${world.wrenId}')) as found`,
  );
  return (JSON.parse(out) as { found: Record<string, unknown> }[])[0]!.found;
}
/**
 * `levels`: whether Wren may take a level now, in an adventure (the upper pack's gate asks for downtime). `alignments`:
 * whether every member reads a character's alignment (the lower pack keeps it to its owner). `scores`: whether the upper
 * pack's own score is one a player can't change alone.
 */
const OFF = { sets: ['fen-rules'], level: 'Fenbound', hidden: false, word: 'Wand of the fen', down: null, alignments: false, scores: false, levels: true };
const ON = { sets: ['fen-rules', 'moss-rules'], level: 'Mossbound', hidden: true, word: 'Moss rod', down: -5, alignments: true, scores: true, levels: false };
/** An option the database can't tell: the set stays, but its level gates hold nothing and it opens no alignment. */
const UNSURE = { ...ON, levels: true, alignments: false };

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', world.campaignId).select('id'));
  lower = await makePack('Fen sample', 901);
  upper = await makePack('Moss sample', 902);
  await entry(lower, 'rulesSet', 'fen-rules', { encumbrance: levels('Fenbound'), itemCategories: [{ id: 'wand', name: 'Wands', singular: 'Wand of the fen' }], alignmentVisibility: 'owner', abilities: ['FEN'] });
  const choices = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
  await entry(upper, 'option', 'moss', { default: 'off', choices });
  await entry(upper, 'option', 'reeds', { default: 'on', choices });
  await entry(upper, 'option', 'twin', { default: 'off', choices });
  await entry(lower, 'option', 'twin', { default: 'off', choices });
  await entry(upper, 'option', 'moss-more', { default: 'off', choices, requires: { moss: 'on' } });
}, 300_000);

afterAll(async () => {
  for (const id of [lower, upper]) if (id) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

describe("a rules set's own option", () => {
  it('off, stored or by default: the set gives nothing, and the lower pack’s rules count', async () => {
    await gate({ option: 'moss' }, { moss: 'off' });
    expect(read()).toEqual(OFF);
    await gate({ option: 'moss=on' });
    expect(read()).toEqual(OFF);
  });

  it('on, stored or by default: the set gives its rules', async () => {
    await gate({ option: 'moss' }, { moss: 'on' });
    expect(read()).toEqual(ON);
    await gate({ option: 'reeds' });
    expect(read()).toEqual(ON);
  });

  it('reads the older `onlyWithOption`, and a list of options (any of them)', async () => {
    await gate({ onlyWithOption: 'moss' });
    expect(read()).toEqual(OFF);
    await gate({ option: ['moss', 'reeds=off'] });
    expect(read()).toEqual(OFF);
    await gate({ option: ['moss', 'reeds'] });
    expect(read()).toEqual(ON);
  });

  it('keeps a set whose option names none, as the app reads it', async () => {
    for (const option of [undefined, ' ', ',', '=on', ':moss', [','], 7, null]) {
      await gate({ option });
      expect(read(), JSON.stringify(option)).toEqual(ON);
      forgetCampaignSetting();
      const setting = await loadCampaignSetting(world.gm.db as unknown as Db, world.gm.id, world.campaignId);
      expect(setting!.charges.hidden, JSON.stringify(option)).toBe(true);
    }
    // A piece that names none counts for nothing beside one that does.
    await gate({ option: ',moss' });
    expect(read()).toEqual(OFF);
  });

  it('keeps a set whose option it can’t tell: an add-on’s, another pack’s, or an id two packs have', async () => {
    await gate({ option: 'moss-more' });
    expect(read()).toEqual(UNSURE);
    await gate({ option: 'fen-pack:moss=on' });
    expect(read()).toEqual(UNSURE);
    await gate({ option: 'twin' });
    expect(read()).toEqual(UNSURE);
  });
});

describe('the database and the app', () => {
  it('say the same of a level gate and the Down mark', async () => {
    for (const choice of ['off', 'on']) {
      await gate({ option: 'moss' }, { moss: choice });
      forgetCampaignSetting();
      const setting = (await loadCampaignSetting(world.gm.db as unknown as Db, world.gm.id, world.campaignId))!;
      const app = { down: downAtOf(setting.rulesSets), levels: levelGatesOf(setting.rulesSets).gates.length === 0 };
      const { down, levels: free } = read();
      expect({ down, levels: free }, choice).toEqual(app);
      expect(app, choice).toEqual(choice === 'on' ? { down: -5, levels: false } : { down: null, levels: true });
    }
  });

  it('say the same of the charges on what a player adds', async () => {
    for (const choice of ['off', 'on']) {
      await gate({ option: 'moss' }, { moss: choice });
      const line = must(
        await world.playerA.db.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Murky wand', category: 'wand', weight_coin: 1, qty: 1, how_got: 'found' }).select('charges_hidden').single(),
      );
      forgetCampaignSetting();
      const setting = await loadCampaignSetting(world.gm.db as unknown as Db, world.gm.id, world.campaignId);
      expect([line.charges_hidden, setting!.charges.hidden], choice).toEqual([choice === 'on', choice === 'on']);
    }
  });
});
