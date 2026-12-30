// SB-3d (#1347): the Down mark read from each rules set's `death` part only
// (supabase/migrations/20261217170000_sb3d_1347_down_mark_death_only.sql). TEST project or a local stack; invented
// names, coins and rules.
//   Purpose: the mark at which the database holds a character Down (private.is_down_or_dead; read here by itself since
//   #1871, when no purse opens at it any more) is the same as before the cut, on the rules-set shapes the cut could get
//   wrong:
//   1. an optional rule's choice moves the mark, whether stored or the option's default;
//   2. a rules set's hidden part replaces its `death` whole;
//   3. an optional rule whose value is not an object leaves no mark;
//   4. a later rules set's mark wins over an earlier one's; a later set with no mark, or a mark that is not a whole
//      number, leaves the earlier one; a later set's optional rule can give the mark.
//   The behaviour is unchanged by the migration (these pass before and after it); they would fail if the cut dropped a
//   part the mark can come from.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const packs: string[] = [];

type RulesSet = { data: Record<string, unknown>; hidden?: Record<string, unknown> };

/** Attaches one invented pack per rules set, in order (each later one at a higher priority); the first pack also holds
 *  the option `lamp`, off by default. Detaches the earlier ones first. */
async function setRules(sets: RulesSet[], choices: Record<string, string> = {}) {
  for (const id of packs.splice(0)) {
    await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', id);
    await world.admin.from('packs').delete().eq('id', id);
  }
  for (const [i, set] of sets.entries()) {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: `Fen sample ${i + 1}`, version: '0.1', kind: 'setting' }).select('id').single());
    const packId = pack.id as string;
    packs.push(packId);
    if (i === 0) must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'option', pack_entry_id: 'lamp', name: 'Lamp oil', data: { default: 'off' } }).select('id'));
    const entry = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: set.data }).select('id').single());
    if (set.hidden) must(await world.admin.from('library_entry_secrets').upsert({ id: entry.id, pack_id: packId, data: set.hidden }).select('id'));
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, created_by: world.gm.id, option_choices: choices, priority: i + 1 }).select('id'));
  }
}

/** Whether the database holds Ash Down with this HP: only at or under the Down mark. */
async function downAt(hp: number): Promise<boolean> {
  must(await world.admin.from('actors').update({ hp_current: hp }).eq('id', world.ashId).select('id'));
  return (JSON.parse(runSql(sqlTarget(), `select private.is_down_or_dead('${world.ashId}') as down`)) as { down: boolean }[])[0]!.down;
}
/** The mark: Down at it, not Down one above it. */
async function expectMark(mark: number) {
  expect(await downAt(mark)).toBe(true);
  expect(await downAt(mark + 1)).toBe(false);
}
async function expectNoMark() {
  expect(await downAt(-9)).toBe(false);
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await setRules([]);
  await tearDownWorld(world);
}, 60_000);

const lamp = { death: { at: 0 }, coins: { gp: 1 }, byOption: { 'lamp=on': { death: { at: -3 }, coins: { gp: 2 } }, 'lamp=off': { death: { at: 5 } } } };

describe('1. an optional rule moves the mark', () => {
  it("the option's default gives its mark", async () => {
    await setRules([{ data: lamp }]);
    await expectMark(5);
  });
  it('a stored choice gives its mark', async () => {
    await setRules([{ data: lamp }], { lamp: 'on' });
    await expectMark(-3);
  });
});

describe('2. the hidden part', () => {
  it("replaces the rules set's death part whole", async () => {
    await setRules([{ data: { death: { at: 0 }, lore: 'Reeds hide the ford.' }, hidden: { death: { at: -4 } } }]);
    await expectMark(-4);
  });
  it('replaces its optional rules whole', async () => {
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=off': { death: { at: 3 } } } }, hidden: { byOption: { 'lamp=off': { death: { at: -6 } } } } }]);
    await expectMark(-6);
  });
});

describe('3. an optional rule that is not an object', () => {
  it('leaves no mark', async () => {
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=off': 7 } } }]);
    await expectNoMark();
  });
  it('nor does a death part that is not an object', async () => {
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=off': { death: 3 } } } }]);
    await expectNoMark();
  });
});

describe('4. two rules sets', () => {
  it("the later set's mark wins", async () => {
    await setRules([{ data: { death: { at: 0 } } }, { data: { death: { at: -2 } } }]);
    await expectMark(-2);
  });
  it('a later set with no mark, or a mark that is not a whole number, leaves the earlier one', async () => {
    await setRules([{ data: { death: { at: -2 } } }, { data: { coins: { gp: 1 } } }]);
    await expectMark(-2);
    await setRules([{ data: { death: { at: -2 } } }, { data: { death: { at: 'low' } } }]);
    await expectMark(-2);
    await setRules([{ data: { death: { at: -2 } } }, { data: { death: { at: 1.5 } } }]);
    await expectMark(-2);
  });
  it("a later set's optional rule gives the mark", async () => {
    await setRules([{ data: { death: { at: 0 } } }, { data: { byOption: { 'lamp=off': { death: { at: -7 } } } } }]);
    await expectMark(-7);
  });
});
