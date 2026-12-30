// A group's open night and the morning that ends it (M13 of the Scene build, #1804; docs/specs/scene-build.md, SB26; hard
// rule 5). The first scenario is the leak: an open night is the GM's alone, and what a character got is its player's and
// the GM's. The second is the trap: nobody answered, and one Undo puts everything back by both doors. Then: what a night
// gives, the Undo refused, and which night stands. A morning beside other things: groupMornings.scenario.ts. Invented names.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, undoTarget, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { latestChange, undoChange } from '../../core/undo.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { castSpell, setSpells } from '../../modules/characters/magicState.ts';
import { useAbility } from '../../modules/characters/playState.ts';
import { openCamp } from '../../modules/expedition/campPlay.ts';
import { undoClockMove } from '../../modules/expedition/clockUndo.ts';
import { breakNight, endNight, loadGroupNights, putNightAway, startNight, type GroupNight, type NightResult } from '../../modules/expedition/groupNights.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { advanceTime, endExpedition, loadScene, setTime, startExpedition } from '../../modules/expedition/play.ts';
import { answerRest, restArg, type NextDue, type RestApply } from '../../modules/expedition/restFlow.ts';
import { addStatus } from '../../modules/expedition/statusPlay.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021555_m13_1804_group_nights.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m13-1804-group-nights.test.ts' });
const registry = createAppRegistry();

const HOUR = 3600;
const NIGHT = 9 * HOUR;
const REFUSED = "You don't have permission to do that.";
/** A spell, an ability and a status only a night's result names here. */
const LAMP = { spell: 'mire-lamp-7q', level: 1 };
const VEIL = { spell: 'reed-veil-3x', level: 1 };
const BIRD = 'Bird friend';
const SORE = { name: 'Sore-boned', conditionId: null, icon: null, stacks: false, levels: null, note: 'Slow until the next good night.' };

const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: c.ownerId ? 'user' : 'gm', ownerUserId: c.ownerId, approval: 'approved', archived: false });
const targetOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
  /** The GM's own. */
  moss: CharacterHandle;
}

/** Wren (Player A's, the caller), Ash (Player B's) and Moss (the GM's), on an expedition unless `out` is false. */
async function atTheTable(ctx: ScenarioContext, { out = true } = {}): Promise<Table> {
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ mode: 'adventure', settings: { caller: callerId } });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens', hp_current: 3 });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth', hp_current: 2 });
  const moss = await ctx.build.character(campaign, { owner: 'gm', name: 'Moss, who carries the lamp', kind: 'hireling' });
  if (out) await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'dungeon' });
  return { campaign, wren, ash, moss };
}

const clockOf = async (db: Db, t: Table) => (await loadScene(db, t.campaign.id))!.clock!;
const readClock = (ctx: ScenarioContext, t: Table) => ctx.read('gm', (db) => clockOf(db, t));
const nights = async (ctx: ScenarioContext, t: Table, who: Who = 'gm') => [...((await ctx.read(who, (db) => loadGroupNights(db, t.campaign.id))) ?? new Map<number, GroupNight>()).values()];
/** The open nights, short: each group, its hours and whether it is broken. */
const open = async (ctx: ScenarioContext, t: Table) => (await nights(ctx, t)).map((n) => [n.group, n.beganAt, n.endsAt, n.broken]);
/** The group lies down now, for nine hours unless said. */
const lieDown = async (ctx: ScenarioContext, t: Table, { group = 1, hours = 9 } = {}) =>
  ctx.as('gm', startNight, { campaignId: t.campaign.id, group, endsAt: (await readClock(ctx, t)).seconds + hours * HOUR });
/** Morning. `nextDue`, as a way of exploring that goes by turns names it, starts the countdown to the next rest again. */
const morning = async (ctx: ScenarioContext, t: Table, night: GroupNight, results: NightResult[] = [], nextDue: NextDue | null = null) =>
  ctx.as('gm', endNight, { campaignId: t.campaign.id, nightId: night.id, clock: await readClock(ctx, t), results, nextDue });
const later = async (ctx: ScenarioContext, t: Table, seconds: number) => ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds });
const split = async (ctx: ScenarioContext, t: Table) => (await ctx.as('gm', chooseGroup, { character: targetOf(t.ash), group: null })) as number;

/** Everything a night may change, as it is kept: what an Undo must put back whole. */
async function kept(ctx: ScenarioContext, t: Table) {
  const campaign = { campaign_id: t.campaign.id };
  const rests = (await ctx.stored('character_rests', campaign)).map(({ actor_id, chosen_at, rested_at, pushing_at, pushed_on_at, period_from, called_at, next_due }) => ({ actor_id, chosen_at, rested_at, pushing_at, pushed_on_at, period_from, called_at, next_due: next_due ?? null }));
  const statuses = (await ctx.stored('character_statuses', campaign)).filter((s) => !s.undone).map(({ id, name, source, stacks, ended_at, end_reason }) => ({ id, name, source, stacks, ended_at, end_reason }));
  const actors = (await ctx.stored('actors', campaign)).map(({ id, hp_current }) => ({ id, hp_current }));
  const play = [];
  for (const c of [t.wren, t.ash, t.moss]) {
    const [row] = await ctx.stored('character_play', { actor_id: c.id });
    // A row the database made empty for the night stays, and says nothing.
    play.push([c.name, row?.prepared ?? [], row?.chosen ?? null, row?.spells_cast ?? {}, row?.uses_spent ?? {}, row?.rested_once ?? false]);
  }
  const by = (key: string) => (a: Record<string, unknown>, b: Record<string, unknown>) => String(a[key]).localeCompare(String(b[key]));
  return { clock: (await readClock(ctx, t)).seconds, rests: rests.sort(by('actor_id')), statuses: statuses.sort(by('id')), actors: actors.sort(by('id')), play, nights: await open(ctx, t) };
}
const restOf = async (ctx: ScenarioContext, t: Table, c: CharacterHandle) => (await ctx.stored('character_rests', { campaign_id: t.campaign.id, actor_id: c.id }))[0]!;
const running = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('character_statuses', { actor_id: c.id })).filter((s) => !s.undone && s.ended_at === null).map((s) => s.name).sort();

/** Undo by the log's door: the newest line, sent as the log sends it (the town's own line sends the clock's move). */
const undoFromLog = async (ctx: ScenarioContext, who: Who, t: Table) => {
  const entry = groupEntries((await logRead(ctx, who, t.campaign.id)).events)[0]!;
  await ctx.undo(who, { campaignId: t.campaign.id, eventId: await ctx.read(who, (db) => undoTarget(db, t.campaign.id, entry)) });
};
/** Undo by the toast's door: the row the command says it wrote. */
const undoFromToast = async (ctx: ScenarioContext, t: Table, night: GroupNight, type = 'night.end') => {
  const eventId = await ctx.read('gm', (db, user) => latestChange(db, t.campaign.id, type, user.id, { table: 'group_nights', id: night.id }));
  await ctx.undo('gm', { campaignId: t.campaign.id, eventId: String(eventId) });
};
/** Undo by the Scene's own Undo, as Roll back takes each move. */
const rollBack = (ctx: ScenarioContext, t: Table) =>
  ctx.read('gm', async (db, user) =>
    undoClockMove({
      db, campaignId: t.campaign.id, userId: user.id, expeditionId: (await loadScene(db, t.campaign.id))!.expedition!.id, split: false,
      run: ({ input }) => runCommand(registry, db, user, undoChange, input),
    }),
  );
/** The newest line of the log, in words, as this person reads it. */
const newestWords = async (ctx: ScenarioContext, who: Who, t: Table) => {
  const { events } = await logRead(ctx, who, t.campaign.id);
  const names = { me: null, people: new Map(), characters: new Map([t.wren, t.ash, t.moss].map((c) => [c.id, c.name])), locations: new Map() } as unknown as LogNames;
  return describeEntry(groupEntries(events)[0]!, names, registry);
};

export const scenarios: Scenario[] = [
  {
    says: "an open night is the GM's alone, and who slept well or badly is its player's and the GM's: no table, read, event, log line or refusal tells another player",
    mirrors: mirrors('the policies of public.group_nights, private.standing_night, public.group_nights_now and private.log_audience'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const other = await split(ctx, t);
      // A player's own tries at each call, in the database's words: with no night, then with one, then with it over.
      const tries = (who: Who, night: string) =>
        ctx.read(who, async (db) => {
          const one = { campaign: campaignId, night };
          const answers = [
            await db.rpc('start_night', { campaign: campaignId, party_group: 1, ends_at: NIGHT }), await db.rpc('break_night', one), await db.rpc('put_night_away', one),
            await db.rpc('end_night', { ...one, seen_version: 1, results: [] }),
          ];
          return answers.map(({ error }) => `${error?.code} ${error?.message}`);
        });
      const readers: Who[] = ['playerA', 'playerB', 'outsider'];
      const everything = async (who: Who) =>
        readText(
          await ctx.read(who, async (db) => ({
            table: (await db.from('group_nights').select('*').eq('campaign_id', campaignId)).data ?? [],
            now: (await db.rpc('group_nights_now', { campaign: campaignId })).data ?? [],
            events: (await db.from('events').select('*').eq('campaign_id', campaignId)).data ?? [],
          })),
        ) + (await logRead(ctx, who, campaignId)).all;

      // While it is open. Its end is a number nothing else holds.
      const night = await ctx.as('gm', startNight, { campaignId, group: 1, endsAt: 32417 });
      await ctx.as('gm', breakNight, { campaignId, nightId: night.id });
      const secrets = [night.id, '32417', 'group_nights', 'night.start', 'night.break'];
      expect(leaksIn(await everything('gm'), secrets), `the GM's own reads hold each (${ctx.side})`).toEqual(secrets);
      for (const who of readers) {
        expect(leaksIn(await everything(who), secrets), `${who} reads none (${ctx.side})`).toEqual([]);
        expect(await nights(ctx, t, who), `${who} is told of no night (${ctx.side})`).toEqual([]);
        const denied = Array(4).fill(`42501 ${REFUSED}`);
        expect(await tries(who, night.id), `${who} is refused, a night there (${ctx.side})`).toEqual(denied);
        expect(await tries(who, crypto.randomUUID()), `${who} is refused in the same words, no such night (${ctx.side})`).toEqual(denied);
        await ctx.refused(who, startNight, { campaignId, group: 1, endsAt: NIGHT });
        await ctx.refused(who, breakNight, { campaignId, nightId: night.id });
        await ctx.refused(who, putNightAway, { campaignId, nightId: night.id });
        await ctx.refused(who, endNight, { campaignId, nightId: night.id, clock: await readClock(ctx, t), results: [] });
      }
      await ctx.as('gm', putNightAway, { campaignId, nightId: night.id });
      await undoFromToast(ctx, t, night, 'night.putAway');

      // Both in one group, and the morning: Wren slept well, Ash badly. Taken back and done again, for the Undo's lines.
      await ctx.as('gm', chooseGroup, { character: targetOf(t.ash), group: 1 });
      const results: NightResult[] = [
        { characterId: t.wren.id, well: true, spells: { ready: [LAMP] }, heal: 1 },
        { characterId: t.ash.id, well: false, conditions: [SORE] },
      ];
      await morning(ctx, t, night, results);
      await undoFromToast(ctx, t, night);
      await morning(ctx, t, night, results);
      expect(other).toBeGreaterThan(1);

      const gone = [night.id, 'group_nights', 'night.start', 'night.break', 'night.putAway', '"well"', 'broken'];
      const wrens = [LAMP.spell, 'hp_current'];
      const ashs = [SORE.name];
      const kinds = ['night.start', 'night.break', 'night.putAway', 'night.end', 'night.rested', 'night.slept', 'event.undo'];
      const eventsOf = (who: Who) => ctx.read(who, async (db) => readText((await db.from('events').select('*').eq('campaign_id', campaignId).in('type', kinds)).data));
      expect(leaksIn(await eventsOf('gm'), [...wrens, ...ashs]), `the GM reads every result (${ctx.side})`).toEqual([...wrens, ...ashs]);
      expect(leaksIn(await eventsOf('playerA'), [...wrens, ...ashs]), `Wren's player reads Wren's (${ctx.side})`).toEqual(wrens);
      expect(leaksIn(await eventsOf('playerB'), [...wrens, ...ashs]), `Ash's player reads Ash's (${ctx.side})`).toEqual(ashs);
      expect(leaksIn(await eventsOf('outsider'), [...wrens, ...ashs]), `the outsider reads none (${ctx.side})`).toEqual([]);
      for (const who of readers) expect(leaksIn(await everything(who), gone), `${who} reads nothing of the night itself (${ctx.side})`).toEqual([]);

      expect(await newestWords(ctx, 'gm', t)).toBe(`The party rested until morning. ${t.ash.name}: ${SORE.name}. ${t.wren.name}: spells ready, 1 HP back.`);
      expect(await newestWords(ctx, 'playerA', t)).toBe(`The party rested until morning. ${t.wren.name}: spells ready, 1 HP back.`);
      expect(await newestWords(ctx, 'playerB', t)).toBe(`The party rested until morning. ${t.ash.name}: ${SORE.name}.`);
    },
  },
  {
    says: 'nobody answered, and the night ends: everyone in the group has rested with no push-on, and one Undo puts everything back, from the toast, the log and roll back alike',
    mirrors: mirrors('public.end_night and private.apply_rest_flow'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      // One who said Push on, one still under an earlier push-on's condition, one with a status until rest, one timed.
      await ctx.as('playerB', answerRest, { target: { campaignId: t.campaign.id, characters: [targetOf(t.ash)] }, answer: 'push' });
      const rest = restArg({ actors: [t.ash.id], condition: { ...SORE, name: 'Weary' } } as RestApply);
      await ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: HOUR, rest: rest as never });
      expect(await running(ctx, t.ash), `pushed on (${ctx.side})`).toEqual(['Weary']);
      await ctx.as('playerA', answerRest, { target: { campaignId: t.campaign.id, characters: [targetOf(t.wren)] }, answer: 'push' });
      const at = { campaignId: t.campaign.id, characters: [targetOf(t.wren)], secret: false };
      await ctx.as('gm', addStatus, { target: { ...at, characters: [targetOf(t.moss)] }, status: { name: 'Marsh song', condition: null, timer: null, untilRest: true, secret: false } });
      await ctx.as('gm', addStatus, { target: at, status: { name: 'Glow of the fen', condition: null, timer: { seconds: 2 * HOUR, unit: 'hour' }, secret: false } });
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      expect(before.nights).toEqual([[1, HOUR, HOUR + NIGHT, false]]);

      const after = async () => {
        await morning(ctx, t, night, [], { at: HOUR + NIGHT + 3000, unit: 'turn', number: 66 });
        const now = await kept(ctx, t);
        expect(now.clock, `the night's end (${ctx.side})`).toBe(HOUR + NIGHT);
        expect(now.nights, `no night is open (${ctx.side})`).toEqual([]);
        for (const c of [t.wren, t.ash, t.moss]) {
          expect(await restOf(ctx, t, c), `${c.name} has rested, from the night's end (${ctx.side})`).toMatchObject({ rested_at: HOUR + NIGHT, period_from: HOUR + NIGHT, chosen_at: null, pushing_at: null, pushed_on_at: null });
          expect(await running(ctx, c), `nothing runs on (${ctx.side})`).toEqual([]);
        }
        expect(now.statuses.filter((s) => s.end_reason === 'timer').map((s) => [s.name, s.ended_at]), `on the way (${ctx.side})`).toEqual([['Glow of the fen', 3 * HOUR]]);
      };
      await after();
      await undoFromToast(ctx, t, night);
      expect(await kept(ctx, t), `the toast's Undo (${ctx.side})`).toEqual(before);
      await after();
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `the log's Undo (${ctx.side})`).toEqual(before);
      await after();
      expect((await rollBack(ctx, t)).result, `one move (${ctx.side})`).toBe('undone');
      expect(await kept(ctx, t), `roll back (${ctx.side})`).toEqual(before);
      // The next move back is the hour before the night: the night was one.
      expect((await rollBack(ctx, t)).result).toBe('undone');
      expect((await readClock(ctx, t)).seconds).toBe(0);
    },
  },
  {
    says: 'a night gives each character what was sent, once, in one change with one Undo: spells ready with no casts, uses back, healing up to the most, and a condition that this rest does not end',
    mirrors: mirrors('public.end_night'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await ctx.as('gm', setSpells, { character: refOf(t.wren), ready: [LAMP, LAMP], chosen: [VEIL] });
      await ctx.as('playerA', castSpell, { character: refOf(t.wren), spell: LAMP.spell, level: 1 });
      await ctx.as('playerA', useAbility, { character: refOf(t.wren), ability: BIRD, spent: 1, of: 1 });
      await ctx.as('playerA', useAbility, { character: refOf(t.wren), ability: 'Lantern ward', spent: 2, of: 2 });
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      await morning(ctx, t, night, [
        { characterId: t.wren.id, well: true, spells: { ready: [VEIL] }, uses: [BIRD], heal: 1 },
        // Never played with spells yet; spells come back for one who slept badly too, and the choice is kept.
        { characterId: t.ash.id, well: false, spells: { ready: [LAMP], chosen: [VEIL] }, conditions: [SORE, { ...SORE, name: 'Cold feet' }] },
        { characterId: t.moss.id, well: true, heal: 40 },
      ]);
      const now = await kept(ctx, t);
      expect(now.play, ctx.side).toEqual([
        [t.wren.name, [VEIL], null, {}, { 'Lantern ward': 2 }, true],
        [t.ash.name, [LAMP], [VEIL], {}, {}, true],
        [t.moss.name, [], null, {}, {}, false],
      ]);
      const hp = Object.fromEntries(now.actors.map((a) => [a.id, a.hp_current]));
      expect([hp[t.wren.id], hp[t.ash.id], hp[t.moss.id]], `1 back, none, at the most already (${ctx.side})`).toEqual([4, 2, 6]);
      expect(await running(ctx, t.ash), ctx.side).toEqual(['Cold feet', SORE.name]);
      expect((await ctx.stored('character_statuses', { actor_id: t.ash.id })).map((s) => s.source), `none reads as a push-on (${ctx.side})`).toEqual(['typed', 'typed']);
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `one Undo (${ctx.side})`).toEqual(before);
    },
  },
  {
    says: 'healing stops at the most, never lowers one who is above it, is whole where there is no most, and gives nothing where no hit points are kept',
    mirrors: mirrors('public.end_night (splitHpChange, src/modules/characters/hp.ts)'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const cases: { hp_current: number | null; hp_max: number | null; to: number | null }[] = [
        { hp_current: 4, hp_max: 6, to: 6 }, { hp_current: 9, hp_max: 6, to: 9 }, { hp_current: 4, hp_max: null, to: 9 }, { hp_current: null, hp_max: 6, to: null }, { hp_current: -2, hp_max: 6, to: 3 },
      ];
      const made: CharacterHandle[] = [];
      for (const [i, { hp_current, hp_max }] of cases.entries()) made.push(await ctx.build.character(t.campaign, { owner: 'gm', name: `Reedling ${i}`, hp_current, hp_max }));
      await morning(ctx, t, await lieDown(ctx, t), made.map((c) => ({ characterId: c.id, well: true, heal: 5 })));
      const now = Object.fromEntries((await kept(ctx, t)).actors.map((a) => [a.id, a.hp_current]));
      expect(made.map((c) => now[c.id]), ctx.side).toEqual(cases.map((c) => c.to));
    },
  },
  {
    says: "the Undo of a night is refused with its reason once a spell of the new day is cast, also where nothing was cast before the night, and goes through once that cast is taken back",
    mirrors: mirrors('private.undo_check_night'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const wrens = { character: refOf(t.wren), spell: VEIL.spell, level: 1 };
      for (const castBefore of [false, true]) {
        await ctx.as('gm', setSpells, { character: refOf(t.wren), ready: [LAMP], chosen: null, spellsCast: castBefore ? { [`1:${LAMP.spell}`]: 1 } : {} });
        const night = await lieDown(ctx, t);
        const before = await kept(ctx, t);
        await morning(ctx, t, night, [{ characterId: t.wren.id, well: true, spells: { ready: [VEIL] } }]);
        await ctx.as('playerA', castSpell, wrens);
        const cast = await kept(ctx, t);
        const reason = 'A spell of the new day is cast already';
        await expect(undoFromToast(ctx, t, night), `cast before: ${castBefore} (${ctx.side})`).rejects.toThrow(reason);
        const back = await rollBack(ctx, t);
        expect(back.words, `roll back says why (${ctx.side})`).toContain(reason);
        expect(await kept(ctx, t), `nothing changed (${ctx.side})`).toEqual(cast);
        const [clock] = await ctx.stored('campaign_clocks', { campaign_id: t.campaign.id });
        const casts = (await ctx.stored('events', { campaign_id: t.campaign.id, type: 'character.castSpell' })).sort((a, b) => Number(b.seq) - Number(a.seq));
        await ctx.undo('playerA', { campaignId: t.campaign.id, eventId: String(casts[0]?.id) });
        await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'campaign_clocks', id: String(clock?.id) }, 'night.end') });
        expect(await kept(ctx, t), `cast before: ${castBefore} (${ctx.side})`).toEqual(before);
        await ctx.as('gm', putNightAway, { campaignId: t.campaign.id, nightId: night.id });
      }
    },
  },
  {
    says: 'start, broken and put away move no clock, each has its Undo, and a group has one open night: none without an expedition, none beside an open camp, none beside another',
    mirrors: mirrors('public.start_night, private.change_night and private.group_night_rules'),
    async run(ctx) {
      const t = await atTheTable(ctx, { out: false });
      const campaignId = t.campaign.id;
      const start = (endsAt = NIGHT, group = 1) => ctx.as('gm', startNight, { campaignId, group, endsAt });
      await expect(start(), `no expedition (${ctx.side})`).rejects.toThrow('Start an expedition first.');
      const trip = await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      for (const endsAt of [0, -5, 604801]) await expect(start(endsAt), `ends at ${endsAt} (${ctx.side})`).rejects.toThrow('A night ends after it begins');
      await expect(start(NIGHT, 7), `nobody there (${ctx.side})`).rejects.toThrow("That group isn't there any more.");
      await ctx.as('gm', openCamp, { target: { campaignId, group: 1, mine: false }, day: 1 });
      await expect(start(), `an open camp (${ctx.side})`).rejects.toThrow('The party has made camp.');
      await undoFromLog(ctx, 'gm', t);

      const night = await start();
      await expect(start(), `a second night (${ctx.side})`).rejects.toThrow('The party rests until morning already.');
      const one = { campaignId, nightId: night.id };
      await ctx.as('gm', breakNight, one);
      const lines = (await ctx.stored('events', { campaign_id: campaignId, type: 'night.break' })).length;
      await ctx.as('gm', breakNight, one);
      expect((await ctx.stored('events', { campaign_id: campaignId, type: 'night.break' })).length, `broken already (${ctx.side})`).toBe(lines);
      expect(await open(ctx, t)).toEqual([[1, 0, NIGHT, true]]);
      await undoFromLog(ctx, 'gm', t);
      expect(await open(ctx, t), `broken, then not (${ctx.side})`).toEqual([[1, 0, NIGHT, false]]);

      await ctx.as('gm', putNightAway, one);
      expect(await open(ctx, t)).toEqual([]);
      await expect(ctx.as('gm', breakNight, one), `put away (${ctx.side})`).rejects.toThrow('That night is over.');
      await expect(morning(ctx, t, night), `put away (${ctx.side})`).rejects.toThrow('That night is over.');
      await undoFromLog(ctx, 'gm', t);
      expect(await open(ctx, t), `put away, then not (${ctx.side})`).toEqual([[1, 0, NIGHT, false]]);

      // Put away, and another started since: the first can't come back beside it.
      await ctx.as('gm', putNightAway, one);
      const second = await start(NIGHT + HOUR);
      await expect(undoFromToast(ctx, t, night, 'night.putAway'), `another open (${ctx.side})`).rejects.toThrow("That's changed since. Undo the later change first.");
      await undoFromToast(ctx, t, second, 'night.start');
      expect(await open(ctx, t), `the start undone (${ctx.side})`).toEqual([]);
      await undoFromToast(ctx, t, night, 'night.putAway');
      expect(await open(ctx, t)).toEqual([[1, 0, NIGHT, false]]);
      expect((await readClock(ctx, t)).seconds, `no clock moved (${ctx.side})`).toBe(0);

      // Left open at the expedition's end: no night of the next one.
      await ctx.as('gm', endExpedition, { campaignId, expedition: trip });
      expect(await open(ctx, t), `the expedition is over (${ctx.side})`).toEqual([]);
      await ctx.as('gm', startExpedition, { campaignId, mode: 'dungeon' });
      expect(await open(ctx, t), `another expedition (${ctx.side})`).toEqual([]);
      await start();
    },
  },
  {
    says: "a clock put back before a night's start takes that night away for good, and the Undo of that change gives it back",
    mirrors: mirrors('private.night_rewound and private.standing_night'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      await later(ctx, t, HOUR);
      const night = await lieDown(ctx, t);
      const set = async (to: number) => ctx.as('gm', setTime, { campaignId, clock: await readClock(ctx, t), to });
      await set(2 * HOUR);
      expect(await open(ctx, t), `time on, the night open (${ctx.side})`).toEqual([[1, HOUR, HOUR + NIGHT, false]]);
      await set(0);
      expect(await open(ctx, t), `before its start (${ctx.side})`).toEqual([]);
      await undoFromLog(ctx, 'gm', t);
      expect(await open(ctx, t), `that change undone (${ctx.side})`).toEqual([[1, HOUR, HOUR + NIGHT, false]]);
      await set(0);
      await later(ctx, t, 5 * HOUR);
      expect(await open(ctx, t), `the time comes round, the night does not (${ctx.side})`).toEqual([]);
      await expect(morning(ctx, t, night), ctx.side).rejects.toThrow('That night is over.');
      await lieDown(ctx, t);
      expect(await open(ctx, t)).toEqual([[1, 5 * HOUR, 5 * HOUR + NIGHT, false]]);
    },
  },
];

// The table and its doors, for the mornings beside what else is under way (groupMornings.scenario.ts).
export { atTheTable, clockOf, HOUR, kept, later, lieDown, mirrors, morning, newestWords, NIGHT, open, readClock, refOf, registry, restOf, rollBack, running, SORE, split, targetOf, undoFromLog, undoFromToast };
