// SB-3d (#1347): the Down mark read from each rules set's `death` part only
// (supabase/migrations/20261217170000_sb3d_1347_down_mark_death_only.sql). TEST project or a local stack; invented
// names, coins and rules.
//   Purpose: the mark at which the database holds a character Down (private.is_down_or_dead; read here by itself since
//   #1871, when no purse opens at it any more) is the same as before the cut, on the rules-set shapes the cut could get
//   wrong:
//   1. an optional rule's choice moves the mark, whether stored or the option's default;
//      a choice the optional rules do not name leaves the set's own mark, and two options can both apply;
//   2. a rules set's hidden part replaces its `death`, and its optional rules, whole, never key by key;
//   3. an optional rule whose value is not an object leaves no mark; optional rules that are not an object count for
//      nothing; a rules set that is not an object can't be stored;
//   4. a later rules set's mark wins over an earlier one's; a later set with no mark, or a mark that is not a whole
//      number, leaves the earlier one; a later set's optional rule can give the mark; homebrew wins over a pack of a
//      higher priority, and of two packs of one priority the lower pack id wins.
//   The behaviour is unchanged by the migration (these pass before and after it); they would fail if the cut dropped a
//   part the mark can come from.
//   Purpose (#1355): private.down_at copies the joins and the order of private.campaign_rules_sets, so on every shape
//   here its mark is also compared with the last mark in that function's own answer: the two can't drift apart unseen.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const packs: string[] = [];

type RulesSet = { data: Record<string, unknown>; hidden?: Record<string, unknown>; kind?: 'homebrew'; priority?: number; packId?: string; entryId?: string };

/** Attaches one invented pack per rules set, in order (each later one at a higher priority, unless it names its own);
 *  the first pack also holds the options `lamp` and `reed`, off by default. Detaches the earlier ones first. */
async function setRules(sets: RulesSet[], choices: Record<string, string> = {}) {
  for (const id of packs.splice(0)) {
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', id).select('id'));
    must(await world.admin.from('packs').delete().eq('id', id).select('id').single());
  }
  for (const [i, set] of sets.entries()) {
    const pack = must(await world.admin.from('packs').insert({ id: set.packId ?? crypto.randomUUID(), owner_user_id: world.gm.id, name: `Fen sample ${i + 1}`, version: '0.1', kind: set.kind ?? 'setting' }).select('id').single());
    const packId = pack.id as string;
    packs.push(packId);
    if (i === 0) {
      const option = (id: string, name: string) => ({ pack_id: packId, kind: 'option', pack_entry_id: id, name, data: { default: 'off' } });
      must(await world.admin.from('library_entries').insert([option('lamp', 'Lamp oil'), option('reed', 'Reed boats')]).select('id'));
    }
    const entry = must(await world.admin.from('library_entries').insert({ id: set.entryId ?? crypto.randomUUID(), pack_id: packId, kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: set.data }).select('id').single());
    if (set.hidden) must(await world.admin.from('library_entry_secrets').upsert({ id: entry.id, pack_id: packId, data: set.hidden }).select('id'));
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, created_by: world.gm.id, option_choices: choices, priority: set.priority ?? i + 1 }).select('id'));
  }
}

/**
 * What the database answers with Ash at this HP and Wren one above it (one question, as each costs a second): whether it
 * holds each Down, private.down_at's mark, and the last whole-number mark among the rules sets private.campaign_rules_sets
 * gives.
 */
async function marksWith(hp: number) {
  for (const [id, hp_current] of [[world.ashId, hp], [world.wrenId, hp + 1]] as const) {
    must(await world.admin.from('actors').update({ hp_current }).eq('id', id).select('id').single());
  }
  const [read] = JSON.parse(
    runSql(
      sqlTarget(),
      `select private.is_down_or_dead('${world.ashId}') as ash, private.is_down_or_dead('${world.wrenId}') as wren,
        private.down_at('${world.campaignId}') as mark, private.campaign_rules_sets('${world.campaignId}') as sets`,
    ),
  ) as { ash: boolean; wren: boolean; mark: number | null; sets: { death?: { at?: unknown } | number }[] }[];
  const { sets, ...answers } = read!;
  const marks = sets.map((set) => (typeof set.death === 'object' ? set.death.at : undefined));
  return { ...answers, bySets: marks.filter((at): at is number => Number.isInteger(at)).at(-1) ?? null };
}
/** The mark: Ash is Down at it, Wren is not one above it; and the campaign's rules sets give the same. */
async function expectMark(mark: number) {
  expect(await marksWith(mark)).toEqual({ ash: true, wren: false, mark, bySets: mark });
}
async function expectNoMark() {
  expect(await marksWith(-9)).toEqual({ ash: false, wren: false, mark: null, bySets: null });
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  try {
    await setRules([]);
  } finally {
    await tearDownWorld(world);
  }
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
  it("a choice the optional rules do not name leaves the set's own mark", async () => {
    await setRules([{ data: lamp }], { lamp: 'dim' });
    await expectMark(0);
  });
  it('two options that apply both count: one gives the mark, the other a different part of `death`', async () => {
    const byOption = { 'lamp=on': { death: { at: -3 } }, 'reed=on': { death: { word: 'Sunk' } } };
    await setRules([{ data: { death: { at: 0 }, byOption } }], { lamp: 'on', reed: 'on' });
    await expectMark(-3);
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=on': { death: { word: 'Sunk' } }, 'reed=on': { death: { at: -4 } } } } }], { lamp: 'on', reed: 'on' });
    await expectMark(-4);
  });
});

describe('2. the hidden part', () => {
  it("replaces the rules set's death part whole", async () => {
    await setRules([{ data: { death: { at: 0 }, lore: 'Reeds hide the ford.' }, hidden: { death: { at: -4 } } }]);
    await expectMark(-4);
  });
  it('a hidden death part with no mark leaves none: the open mark is not kept under it', async () => {
    await setRules([{ data: { death: { at: 0 } }, hidden: { death: { word: 'Sunk' } } }]);
    await expectNoMark();
  });
  it('replaces its optional rules whole', async () => {
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=off': { death: { at: 3 } } } }, hidden: { byOption: { 'lamp=off': { death: { at: -6 } } } } }]);
    await expectMark(-6);
  });
  it('hidden optional rules that name one choice alone drop the open rule for the other', async () => {
    await setRules([{ data: { death: { at: 0 }, byOption: { 'lamp=off': { death: { at: 3 } } } }, hidden: { byOption: { 'lamp=on': { death: { at: -6 } } } } }]);
    await expectMark(0);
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
  it.each([
    ['a number', 7],
    ['a list', [{ death: { at: 3 } }]],
    ['a text', 'lamp=off'],
    ['nothing', null],
  ])("optional rules that are %s leave the set's own mark", async (_what, byOption) => {
    await setRules([{ data: { death: { at: -1 }, byOption } }]);
    await expectMark(-1);
  });
  it('a rules set that is not an object is refused, in its open part and in its hidden part', async () => {
    await setRules([{ data: { death: { at: -1 } } }]);
    const at = { pack_id: packs[0]!, kind: 'rulesSet', pack_entry_id: 'fen-list', name: 'Fen list' };
    // 22023, not the column's own check (23514): a trigger reads the data as an object first, and fails on a list.
    expect((await world.admin.from('library_entries').insert({ ...at, data: [{ death: { at: 3 } }] })).error?.code).toBe('22023');
    const entry = must(await world.admin.from('library_entries').select('id').eq('pack_id', packs[0]!).eq('kind', 'rulesSet').single());
    expect((await world.admin.from('library_entry_secrets').upsert({ id: entry.id, pack_id: packs[0]!, data: [{ death: { at: 3 } }] })).error?.code).toBe('23514');
    await expectMark(-1);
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
  it('homebrew wins over a pack of a higher priority', async () => {
    await setRules([{ data: { death: { at: -2 } }, kind: 'homebrew', priority: 1 }, { data: { death: { at: 4 } }, priority: 9 }]);
    await expectMark(-2);
  });
  it('of two packs of one priority the lower pack id wins, in whichever order they came', async () => {
    // The lower pack also holds the lower entry id: by the entry's id alone, the next rule, the other pack would win.
    const [lowPack, highPack] = [crypto.randomUUID(), crypto.randomUUID()].sort();
    const [lowEntry, highEntry] = [crypto.randomUUID(), crypto.randomUUID()].sort();
    const low = { data: { death: { at: -2 } }, priority: 5, packId: lowPack, entryId: lowEntry };
    const high = { data: { death: { at: 4 } }, priority: 5, packId: highPack, entryId: highEntry };
    await setRules([low, high]);
    await expectMark(-2);
    await setRules([high, low]);
    await expectMark(-2);
  });
});
