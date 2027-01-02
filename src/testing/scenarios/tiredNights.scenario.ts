// Tiredness after a bad night (#2425; docs/specs/big-test-repairs.md, BT11; tsr-29). What a bad night put on ends at that
// character's next good night only where the pack's condition says `untilGoodRest`; what the GM put on by hand stays.
// For who slept badly the GM says which effects "until rest" stay on. The first scenario holds the leak too: another
// player reads nothing of who slept badly or whose tiredness ended. The rest of a night is groupNights.scenario.ts's.
// The pack is imported by the GM through the app. Invented names.
import { expect } from 'vitest';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import type { GroupNight, NightResult } from '../../modules/expedition/groupNights.ts';
import { advanceTime } from '../../modules/expedition/play.ts';
import { answerRest, restArg, type RestApply } from '../../modules/expedition/restFlow.ts';
import { addStatus, loadStatuses, readCondition, removeStatus } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { atTheTable, HOUR, lieDown, morning, readClock, registry, targetOf, undoFromLog, undoFromToast } from './groupNights.scenario.ts';

const MIGRATION = 'supabase/migrations/20270102000940_scene_2425_until_good_rest.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Each shape a pack writes: it adds up, with and without a most; it does not; it has levels; its name is the GM's. */
const WEARY = { id: 'weary-7q', name: 'Weary', notes: 'Slow and sore.', stacks: true, untilGoodRest: true };
const SPENT = { id: 'spent-7q', name: 'Spent', stacks: true, maxStacks: 3, untilGoodRest: true };
/** Its notes say the end (#2813): it ends all the same. */
const FOOTSORE = { id: 'footsore-7q', name: 'Footsore', notes: 'Slow. Sleep ends it.', untilGoodRest: true, notesSayEnd: true };
const CHILLED = { id: 'chilled-7q', name: 'Chilled', levels: [{ id: 'cool', name: 'Cool' }, { id: 'cold', name: 'Cold' }, { id: 'frozen', name: 'Frozen' }], untilGoodRest: true };
const DREAMS = { id: 'heron-dreams-7q', name: 'Heron dreams', appearsAs: 'Pale', gmOnly: ['name'], untilGoodRest: true };
/** The pack does not say when it ends. */
const GLUM = { id: 'glum-7q', name: 'Glum', stacks: true };
const ALL = [WEARY, SPENT, FOOTSORE, CHILLED, DREAMS, GLUM];

async function atTheFen(ctx: ScenarioContext) {
  const t = await atTheTable(ctx);
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'tired-fen', name: 'Tired fen', version: '1.0.0', kind: 'adventure' }, conditions: ALL }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId });
  return t;
}
type Table = Awaited<ReturnType<typeof atTheFen>>;

const conditionOf = (c: (typeof ALL)[number]) => readCondition(c.id, c)!;
/** Slept badly, with these of the pack's conditions put on, as the app's morning sends them. */
const badly = (c: CharacterHandle, conditions: (typeof ALL)[number][], more: Partial<NightResult> = {}): NightResult => ({
  characterId: c.id, well: false,
  ...(conditions.length > 0 ? { conditions: conditions.map(conditionOf).map(({ name, id, icon, stacks, levels, note }) => ({ name, conditionId: id, icon, stacks, levels, note })) } : {}),
  ...more,
});
const well = (c: CharacterHandle): NightResult => ({ characterId: c.id, well: true });
const sleep = async (ctx: ScenarioContext, t: Table, results: NightResult[]): Promise<GroupNight> => {
  const night = await lieDown(ctx, t);
  await morning(ctx, t, night, results);
  return night;
};
/** Put on by the GM's hand. */
const byHand = (ctx: ScenarioContext, c: CharacterHandle, condition: (typeof ALL)[number]) =>
  ctx.as('gm', addStatus, { target: { campaignId: c.campaignId, characters: [targetOf(c)], secret: false }, status: { name: condition.name, condition: conditionOf(condition), timer: null, secret: false } });
const untilRest = (ctx: ScenarioContext, c: CharacterHandle, name: string) =>
  ctx.as('gm', addStatus, { target: { campaignId: c.campaignId, characters: [targetOf(c)], secret: false }, status: { name, condition: null, timer: null, untilRest: true, secret: false } });
/** What runs on a character: each name, with its count, and its level from 0. */
const has = async (ctx: ScenarioContext, c: CharacterHandle) =>
  (await ctx.stored('character_statuses', { actor_id: c.id })).filter((s) => !s.undone && s.ended_at === null).map((s) => `${String(s.name)} ${s.level === null ? String(s.stacks) : `at ${String(s.level)}`}`).sort();
/** Every status and all bonus hit points of the campaign, as they are kept: what an Undo must put back whole. */
const kept = async (ctx: ScenarioContext, t: Table) => {
  const campaign = { campaign_id: t.campaign.id };
  const statuses = (await ctx.stored('character_statuses', campaign)).filter((s) => !s.undone).map(({ id, name, stacks, level, ended_at, end_reason }) => ({ id: String(id), name, stacks, level, ended_at, end_reason }));
  const bonus = (await ctx.stored('actors', campaign)).map((a) => ({ id: String(a.id), bonus: a.bonus_hp ?? null, source: a.bonus_hp_source ?? null, rest: a.bonus_hp_until_rest ?? false }));
  const by = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  return { clock: (await readClock(ctx, t)).seconds, statuses: statuses.sort(by), bonus: bonus.sort(by) };
};
/** The newest line of the log, in words, as this person's device reads it. */
const newestWords = async (ctx: ScenarioContext, who: Who, t: Table) => {
  const { events } = await logRead(ctx, who, t.campaign.id);
  return ctx.read(who, async (db, user) => describeEntry(groupEntries(events)[0]!, await loadLogNames(db, t.campaign.id, user.id), registry));
};

export const scenarios: Scenario[] = [
  {
    says: "bad nights add up and the next good night ends them, only where the pack says so; one Undo, by each door, takes that night back; and no other player reads who slept badly",
    mirrors: mirrors('public.end_night and private.night_marks'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      const bad = badly(t.ash, [WEARY, FOOTSORE, GLUM]);
      await sleep(ctx, t, [well(t.wren), bad]);
      await sleep(ctx, t, [well(t.wren), bad]);
      expect(await has(ctx, t.ash), `two bad nights (${ctx.side})`).toEqual(['Footsore 1', 'Glum 2', 'Weary 2']);
      expect(await has(ctx, t.wren), `a good sleeper (${ctx.side})`).toEqual([]);

      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      const after = async () => {
        await morning(ctx, t, night, [well(t.ash)]);
        expect(await has(ctx, t.ash), `the good night (${ctx.side})`).toEqual(['Glum 2']);
        const ended = (await ctx.stored('character_statuses', { actor_id: t.ash.id })).filter((s) => !s.undone && s.ended_at !== null);
        expect(ended.map((s) => [s.end_reason, s.ended_at]), ctx.side).toEqual(Array(2).fill(['rested', (await readClock(ctx, t)).seconds]));
      };
      await after();
      // Two put on in one night have no order between them.
      const words = /^The party slept\. Ash of the Reedmouth: (Footsore ended, Weary ended|Weary ended, Footsore ended)\.$/;
      for (const who of ['gm', 'playerB'] as Who[]) expect(await newestWords(ctx, who, t), `${who} (${ctx.side})`).toMatch(words);
      expect(await newestWords(ctx, 'playerA', t), ctx.side).toBe('The party slept.');
      // No line of the three nights is another player's to read, and the call is not a player's.
      const told = async (who: Who) => readText(await ctx.read(who, async (db) => (await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? []));
      expect(await told('playerB'), `its own player (${ctx.side})`).toContain('night.slept');
      for (const mark of ['night.slept', WEARY.id, FOOTSORE.id, GLUM.id, 'slept badly', '"well"']) expect(await told('playerA'), `${mark} (${ctx.side})`).not.toContain(mark);
      await undoFromToast(ctx, t, night);
      expect(await kept(ctx, t), `the toast's Undo (${ctx.side})`).toEqual(before);
      await after();
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `the log's Undo (${ctx.side})`).toEqual(before);
      await after();

      // The pack does not say when it ends, so the GM takes it off.
      const statuses = (await ctx.read('gm', (db) => loadStatuses(db, t.campaign.id)))!;
      await ctx.as('gm', removeStatus, { character: targetOf(t.ash), status: statuses.find((s) => s.name === GLUM.name)! });
      expect(await has(ctx, t.ash), `off by hand (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a good night takes off what the bad nights put on and leaves the GM's own marks on the same condition, for one that adds up, one with levels and one that does neither",
    mirrors: mirrors('private.night_marks'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      // By hand alone: never touched.
      for (const c of [WEARY, FOOTSORE, CHILLED]) await byHand(ctx, t.wren, c);
      // By hand and then by nights: the nights' marks go. Footsore was on already, so the night put none on.
      for (const c of [SPENT, FOOTSORE, CHILLED]) await byHand(ctx, t.ash, c);
      const bad = badly(t.ash, [SPENT, FOOTSORE, CHILLED]);
      await sleep(ctx, t, [bad]);
      const again = await sleep(ctx, t, [bad]);
      expect(await has(ctx, t.ash), `one by hand, two nights (${ctx.side})`).toEqual(['Chilled at 2', 'Footsore 1', 'Spent 3']);
      // A bad night undone leaves no mark.
      await undoFromToast(ctx, t, again);
      expect(await has(ctx, t.ash), `the second undone (${ctx.side})`).toEqual(['Chilled at 1', 'Footsore 1', 'Spent 2']);

      const before = await kept(ctx, t);
      // That night is open again: Ash sleeps well through it after all.
      const good = [well(t.wren), well(t.ash)];
      await morning(ctx, t, again, good);
      expect(await has(ctx, t.wren), `by hand alone (${ctx.side})`).toEqual(['Chilled at 0', 'Footsore 1', 'Weary 1']);
      expect(await has(ctx, t.ash), `the GM's marks stay (${ctx.side})`).toEqual(['Chilled at 0', 'Footsore 1', 'Spent 1']);
      expect(await newestWords(ctx, 'gm', t), `nothing ended (${ctx.side})`).toBe('The party slept.');
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `one Undo (${ctx.side})`).toEqual(before);

      // Two good nights take the marks once.
      await morning(ctx, t, again, good);
      await sleep(ctx, t, [well(t.ash)]);
      expect(await has(ctx, t.ash), `a second good night (${ctx.side})`).toEqual(['Chilled at 0', 'Footsore 1', 'Spent 1']);
    },
  },
  {
    says: "a condition whose name is the GM's alone ends at a good night too, and its player reads no more than the name shown",
    mirrors: mirrors('public.end_night (the condition read from private.condition_whole_in)'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      await sleep(ctx, t, [badly(t.ash, [DREAMS])]);
      expect(await has(ctx, t.ash), ctx.side).toEqual(['Pale 1']);
      await sleep(ctx, t, [well(t.ash)]);
      expect(await has(ctx, t.ash), ctx.side).toEqual([]);
      const words = await newestWords(ctx, 'playerB', t);
      expect(words, ctx.side).toBe('The party slept. Ash of the Reedmouth: Pale ended.');
    },
  },
  {
    says: 'after a night, what the GM said stays on for a bad sleeper stays, status and bonus hit points alike; the rest of theirs ends, and a good sleeper’s ends; one Undo puts all of it back',
    mirrors: mirrors('private.apply_rest_flow and private.night_result_ok'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      const granted = (amount: number) => ({ bonus_hp: amount, bonus_hp_source: { name: 'Lamp blessing' }, bonus_hp_until_rest: true });
      const [reed, pike] = [
        await ctx.build.character(t.campaign, { owner: 'gm', name: 'Reed', ...granted(3) }),
        await ctx.build.character(t.campaign, { owner: 'gm', name: 'Pike', ...granted(2) }),
      ];
      const [sight] = await untilRest(ctx, t.ash, 'Heron sight');
      await untilRest(ctx, t.ash, 'Marsh luck');
      await untilRest(ctx, t.wren, 'Reed song');
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      await morning(ctx, t, night, [badly(t.ash, [], { stays: [sight!.id] }), badly(reed, [], { bonusStays: true }), badly(pike, [WEARY]), well(t.wren)]);
      expect(await has(ctx, t.ash), `one stays, one ends (${ctx.side})`).toEqual(['Heron sight 1']);
      expect(await has(ctx, t.wren), `a good sleeper's (${ctx.side})`).toEqual([]);
      const bonus = new Map((await kept(ctx, t)).bonus.map((b) => [b.id, b.bonus]));
      expect([bonus.get(reed.id), bonus.get(pike.id)], `bonus hit points (${ctx.side})`).toEqual([3, null]);
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `one Undo (${ctx.side})`).toEqual(before);
    },
  },
  {
    says: "the way of exploring's own rest ends every effect until rest as before, asks nothing, and ends no bad night's condition",
    mirrors: mirrors('private.apply_rest_flow (`stays` is read in a night alone)'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      await sleep(ctx, t, [badly(t.ash, [WEARY])]);
      const [sight] = await untilRest(ctx, t.ash, 'Heron sight');
      await ctx.as('playerB', answerRest, { target: { campaignId: t.campaign.id, characters: [targetOf(t.ash)] }, answer: 'rest' });
      const rest = { ...(restArg({ actors: [t.ash.id], condition: null } as unknown as RestApply) as object), stays: [sight!.id] };
      await ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: HOUR, rest: rest as never });
      expect(await has(ctx, t.ash), ctx.side).toEqual(['Weary 1']);
    },
  },
  {
    says: 'a night that names what stays on for a good sleeper, or names it in another shape, is refused whole',
    mirrors: mirrors('private.night_result_ok'),
    async run(ctx) {
      const t = await atTheFen(ctx);
      const [sight] = await untilRest(ctx, t.ash, 'Heron sight');
      const night = await lieDown(ctx, t);
      const id = sight!.id;
      const seen = (await readClock(ctx, t)).version;
      const shapes = [{ well: true, stays: [id] }, { well: true, bonusStays: true }, { well: false, stays: [] }, { well: false, stays: id }, { well: false, stays: [7] }, { well: false, bonusStays: false }];
      for (const shape of shapes) {
        const { error } = await ctx.read('gm', async (db) => db.rpc('end_night', { campaign: t.campaign.id, night: night.id, seen_version: seen, results: [{ actor: t.ash.id, ...shape }] as never }));
        expect(error?.message, `${JSON.stringify(Object.keys(shape))} (${ctx.side})`).toBe("That night can't be read.");
      }
      expect(await has(ctx, t.ash), ctx.side).toEqual(['Heron sight 1']);
      expect((await readClock(ctx, t)).seconds, ctx.side).toBe(0);
    },
  },
];
