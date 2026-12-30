// #1994: a rules set an optional rule switches off supplies nothing in the database, as in the app (#936, #1971)
// (supabase/migrations/20261226000000_fix_1994_rules_set_option_off.sql). TEST project or a local stack; invented content.
//   Purpose: with its option off, a rules set gives no load level, no hidden charges, no category word, no Down mark, no
//   level gate, no open alignments and no score, and is not among the campaign's rules sets; with it on, it gives them all.
//   The option's default counts when no choice is stored, the older `onlyWithOption` and a list of options are read too,
//   and an option that names none switches nothing off. A set whose option the database can't tell stays in force, but for
//   its level gates, which then hold nothing (a level the app offers is never refused), the alignments, which it does
//   not open over a lower pack that keeps them to their owners (hard rule 5), and the scores, which it does not take the
//   place of. The app and the database then say the same: the charges on what a player adds, the level gate and the Down
//   mark, with the option off and on.
//   Purpose (review of #1995, finding 1): whether the setting hides charges is read with each rules set's own optional
//   rules, wherever the set writes them, as the app reads it; and what the database can't tell (a set or a choice it
//   can't tell of, a patch, the GM's choice between two sets) never shows charges that the setting hides.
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

/** The lower pack's rules set. */
const LOWER = { encumbrance: levels('Fenbound'), itemCategories: [{ id: 'wand', name: 'Wands', singular: 'Wand of the fen' }], alignmentVisibility: 'owner', abilities: ['FEN'] };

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
       'lowerScores', private.score_keys(${c}) && array['FEN'],
       'levels', (select private.level_needs_met(a, 0, 2) from public.actors a where a.id = '${world.wrenId}')) as found`,
  );
  return (JSON.parse(out) as { found: Record<string, unknown> }[])[0]!.found;
}
/**
 * `levels`: whether Wren may take a level now, in an adventure (the upper pack's gate asks for downtime). `alignments`:
 * whether every member reads a character's alignment (the lower pack keeps it to its owner). `scores`: whether the upper
 * pack's own score is one a player can't change alone. `lowerScores`: whether the lower pack's is.
 */
const OFF = { sets: ['fen-rules'], level: 'Fenbound', hidden: false, word: 'Wand of the fen', down: null, alignments: false, scores: false, lowerScores: true, levels: true };
const ON = { sets: ['fen-rules', 'moss-rules'], level: 'Mossbound', hidden: true, word: 'Moss rod', down: -5, alignments: true, scores: true, lowerScores: false, levels: false };
/** An option the database can't tell: the set stays, but its level gates hold nothing, it opens no alignment, and the lower pack's scores count too. */
const UNSURE = { ...ON, levels: true, alignments: false, lowerScores: true };

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', world.campaignId).select('id'));
  // An adventure is an expedition under way, as the app reads it (#2683).
  must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'wilderness' }).select('id'));
  lower = await makePack('Fen sample', 901);
  upper = await makePack('Moss sample', 902);
  await entry(lower, 'rulesSet', 'fen-rules', LOWER);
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

describe('whether the setting hides charges', () => {
  type Data = Record<string, unknown>;
  const says = (hidden: unknown): Data => ({ magicItems: { charges: { hidden } } });
  /**
   * The database's answer and the app's, with these rules sets, choices and patches; `lowerCopy` is the lower pack's own
   * copy of the upper set, `chosen` when the GM chose that one.
   */
  async function hides(upperSet: Data, { lowerSet = {}, lowerCopy, chosen = false, choices = {}, patches = [] }: { lowerSet?: Data; lowerCopy?: Data; chosen?: boolean; choices?: Record<string, string>; patches?: Data[] } = {}) {
    const { admin, gm, campaignId } = world;
    const overrides = chosen ? { 'rulesSet:moss-rules': 'chosen' } : {};
    must(await admin.from('library_entries').delete().in('pack_id', [upper, lower]).in('kind', ['rulesSet', 'patch']).select('id'));
    await entry(lower, 'rulesSet', 'fen-rules', lowerSet);
    if (lowerCopy) await entry(lower, 'rulesSet', 'moss-rules', lowerCopy);
    await entry(upper, 'rulesSet', 'moss-rules', upperSet);
    for (const [i, patch] of patches.entries()) await entry(upper, 'patch', `moss-patch-${i}`, patch);
    must(await admin.from('campaign_packs').update({ option_choices: choices }).eq('campaign_id', campaignId).eq('pack_id', upper).select('id'));
    // The choice of the case before goes first: an empty `overrides` leaves the kept one as it is.
    must(await admin.from('campaign_pack_secrets').update({ overrides: {} }).eq('campaign_id', campaignId).select('id'));
    must(await admin.from('campaign_packs').update({ overrides }).eq('campaign_id', campaignId).eq('pack_id', lower).select('id'));
    const out = runSql(sqlTarget(), `select private.charges_hidden_for('${campaignId}'::uuid, 'wand', '{"charges": {}}'::jsonb) as found`);
    forgetCampaignSetting();
    const app = (await loadCampaignSetting(gm.db as unknown as Db, gm.id, campaignId))!.charges.hidden;
    return { database: (JSON.parse(out) as { found: boolean }[])[0]!.found, app };
  }
  const both = (hidden: boolean) => ({ database: hidden, app: hidden });

  it('reads a set’s own optional rules, wherever they stand, as the app does', async () => {
    const written: Record<string, (choice: string, hidden: boolean, base: boolean) => Data> = {
      'on the set': (choice, hidden, base) => ({ ...says(base), byOption: { [choice]: says(hidden) } }),
      'on magicItems': (choice, hidden, base) => ({ magicItems: { charges: { hidden: base }, byOption: { [choice]: { charges: { hidden } } } } }),
      'on charges': (choice, hidden, base) => ({ magicItems: { charges: { hidden: base, byOption: { [choice]: { hidden } } } } }),
      'on hidden itself': (choice, hidden, base) => says({ default: base, byOption: { [choice]: hidden } }),
    };
    for (const [where, set] of Object.entries(written)) {
      for (const hidden of [true, false]) {
        expect(await hides(set('moss=on', hidden, !hidden), { choices: { moss: 'on' } }), `${where}, on: ${hidden}`).toEqual(both(hidden));
        expect(await hides(set('moss=on', hidden, !hidden), { choices: { moss: 'off' } }), `${where}, off: ${hidden}`).toEqual(both(!hidden));
      }
    }
    // A set that says nothing leaves it to the one below; with no word at all, charges are shown.
    expect(await hides({}, { lowerSet: says(true) })).toEqual(both(true));
    expect(await hides({})).toEqual(both(false));
    expect(await hides(says(false), { lowerSet: says(true) })).toEqual(both(false));
  }, 120_000);

  it('never calls them shown where it can’t tell: a set, a choice, two choices at once', async () => {
    const lowerSet = says(true);
    // The upper set may be off, and the lower one hides them.
    expect(await hides({ ...says(false), option: 'moss-more' }, { lowerSet })).toEqual(both(true));
    expect(await hides({ ...says(false), option: 'fen-pack:moss=on' }, { lowerSet })).toEqual(both(true));
    expect((await hides({ ...says(false), byOption: { 'moss-more=on': says(true) } })).database).toBe(true);
    expect((await hides({ ...says(false), byOption: { 'moss=on': says(true), 'reeds=on': says(false) } }, { choices: { moss: 'on' } })).database).toBe(true);
    // A pack's part that may not be allowed; a choice stored for an option that is gone.
    expect((await hides({ ...says(false), part: 'moss-part' }, { lowerSet })).database).toBe(true);
    expect((await hides({ ...says(false), byOption: { 'gone=on': says(true) } }, { choices: { gone: 'on' } })).database).toBe(true);
    // An optional rule that takes the word away, at each step, leaves it to the lower set.
    for (const magicItems of [null, { charges: null }, { charges: { hidden: null } }]) {
      expect(await hides({ ...says(false), byOption: { 'moss=on': { magicItems } } }, { lowerSet, choices: { moss: 'on' } }), JSON.stringify(magicItems)).toEqual(both(true));
    }
    // Forms that say nothing in the app: a lone default, and a key with no choice.
    expect(await hides(says({ default: false }), { lowerSet })).toEqual(both(true));
    expect((await hides({ ...says(true), byOption: { moss: says(false) } }, { choices: { moss: 'on' } })).database).toBe(true);
    // Nobody hides them: they are shown all the same.
    expect(await hides({ ...says(false), option: 'moss-more' })).toEqual(both(false));
  }, 120_000);

  it('never calls them shown past a patch that hides them, or takes a set away, nor past the GM’s choice between two sets', async () => {
    const patch = (more: Data): Data => ({ byOption: 'moss=on', match: { kind: 'rulesSet' }, ...more });
    const on = { choices: { moss: 'on' } };
    expect(await hides(says(false), { ...on, patches: [patch({ change: { 'magicItems.charges.hidden': true } })] })).toEqual(both(true));
    expect(await hides(says(false), { ...on, patches: [patch({ change: { ' magicItems . charges': { hidden: true } } })] })).toMatchObject({ database: true });
    expect(await hides(says(false), { ...on, lowerSet: says(true), patches: [patch({ match: { kind: 'rulesSet', ids: ['moss-rules'] }, option: null })] })).toEqual(both(true));
    // Its option off, or another part of the set changed: nothing of it counts.
    const off = { choices: { moss: 'off' } };
    expect(await hides(says(false), { ...off, patches: [patch({ change: { 'magicItems.charges.hidden': true } })] })).toEqual(both(false));
    expect(await hides(says(false), { ...on, patches: [patch({ change: { 'magicItems.charges.wand': '1d3' } }), patch({ change: { 'death.at': -3 } })] })).toMatchObject({ database: false });
    // Both packs hold one set: the higher one's counts, until the GM chooses the lower one's.
    expect(await hides(says(false), { lowerCopy: says(true) })).toEqual(both(false));
    expect(await hides(says(false), { lowerCopy: says(true), chosen: true })).toEqual(both(true));
    // The higher copy says nothing: the lower copy doesn't speak for it, and another set of the lower pack hides them.
    expect(await hides({}, { lowerCopy: says(true) })).toEqual(both(false));
    expect(await hides({}, { lowerCopy: says(false), lowerSet: says(true) })).toEqual(both(true));
    // The higher copy is off, and two sets of the lower pack disagree: in doubt.
    expect((await hides({ option: 'moss=on' }, { lowerCopy: says(false), lowerSet: says(true), choices: { moss: 'off' } })).database).toBe(true);
    // A patch that takes the whole block away says nothing of it: in doubt.
    expect((await hides(says(false), { ...on, lowerSet: says(true), patches: [patch({ change: { 'magicItems.charges': false } })] })).database).toBe(true);
  }, 120_000);

  it('leaves out a set its pack no longer has', async () => {
    await hides(says(false), { lowerSet: says(true) });
    must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', upper).eq('kind', 'rulesSet').select('id'));
    const out = runSql(sqlTarget(), `select private.charges_hidden_for('${world.campaignId}'::uuid, 'wand', '{"charges": {}}'::jsonb) as found`);
    expect((JSON.parse(out) as { found: boolean }[])[0]!.found).toBe(true);
  });
});

describe('the database and the app', () => {
  // The rules sets of the tests above are gone: the lower pack's own again.
  beforeAll(async () => {
    must(await world.admin.from('library_entries').delete().in('pack_id', [upper, lower]).in('kind', ['rulesSet', 'patch']).select('id'));
    await entry(lower, 'rulesSet', 'fen-rules', LOWER);
  });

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
