// What a night does to an effect, as the pack says it (#2462; docs/specs/big-test-repairs.md, BT11; Francis, 2026-12-29):
// it ends, it stays, or the book leaves it open and the GM is asked; and an effect "until dawn" ends at dawn, slept or
// not. One list of cases for a status, bonus hit points and the condition of pressing on, for a good and a bad sleeper.
// Each length goes the app's own way, from the pack's words to the database. Invented names.
import { expect } from 'vitest';
import { updateCampaign } from '../../core/campaignCommands.ts';
import { castSpell, setSpells } from '../../modules/characters/magicState.ts';
import { tempHpAtLevel } from '../../modules/characters/countsLine.ts';
import { bonusHpNow, grantBonusHp } from '../../modules/characters/hp.ts';
import { nextDawn, plainHours } from '../../modules/expedition/dawns.ts';
import type { NightResult } from '../../modules/expedition/groupNights.ts';
import { nightEffects, type NightEffect } from '../../modules/expedition/nightEffects.ts';
import { nightEndOf } from '../../modules/expedition/nightLength.ts';
import { nightResults } from '../../modules/expedition/nightRules.ts';
import { advanceTime, campaignUnits } from '../../modules/expedition/play.ts';
import { answerRest, restArg, restToApply, type RestFlow } from '../../modules/expedition/restFlow.ts';
import { addStatus, lengthPlan, loadStatuses, readCondition } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { NEXT_DAWN_CASES, nextDawnSettings } from '../nextDawnCases.ts';
import { castPack } from './castPack.ts';
import { atTheTable, HOUR, lieDown, morning, readClock, refOf, targetOf, undoFromLog } from './groupNights.scenario.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';

const MIGRATION = 'supabase/migrations/20270102001000_scene_2462_ends_or_stays.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const WORDS = 'The sight stays [[mark:b|until the traveler rests]].';
/** Each length as a pack writes it. */
const LENGTHS = {
  ends: { value: 1, unit: 'rest', night: 'ends', text: 'A night’s sleep washes it off.' },
  stays: { value: 1, unit: 'rest', night: 'stays', text: 'No sleep takes it away.' },
  open: { value: 1, unit: 'rest', text: WORDS },
  dawn: { value: 1, unit: 'dawn' },
} as const;
type Length = keyof typeof LENGTHS;
const conditionData = (length: Length) => ({ id: `marsh-${length}-7q`, name: `Marsh ${length}`, notes: 'Wet feet.', duration: LENGTHS[length] });
const SECRET_WORDS = 'until the drowned bell is rung, 3x9';
const LURES = [
  { id: 'lure-dawn-7q', name: 'Fen lure', appearsAs: 'Restless', duration: LENGTHS.dawn, gmOnly: ['name', 'duration'] },
  { id: 'lure-bell-7q', name: 'Bell lure', appearsAs: 'Listening', duration: { value: 1, unit: 'rest', night: 'stays', text: SECRET_WORDS }, gmOnly: ['name', 'duration'] },
];
const WEARY = { id: 'weary-2462', name: 'Weary', stacks: true };

/** A setting that heals a good sleeper, so that everyone has a circle. */
const RULE = { modeId: 'fen-crawl', text: null, source: null, heal: 1, conditions: [], spellsAfterBad: false, spellRisk: null, rolls: false };

async function atTheMarsh(ctx: ScenarioContext) {
  const t = await atTheTable(ctx);
  const conditions = [...(Object.keys(LENGTHS) as Length[]).map(conditionData), ...LURES, WEARY];
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'dawn-marsh', name: 'Dawn marsh', version: '1.0.0', kind: 'adventure' }, conditions }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: t.campaign.id, packId });
  return { ...t, packId };
}
type Table = Awaited<ReturnType<typeof atTheMarsh>>;

const units = campaignUnits(null, []);
const now = async (ctx: ScenarioContext, t: Table) => (await readClock(ctx, t)).seconds;
const goTo = async (ctx: ScenarioContext, t: Table, seconds: number) => ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: seconds - (await now(ctx, t)) });

/** + Status's own way: the condition's length sets the timer or the mark. */
async function putOn(ctx: ScenarioContext, c: CharacterHandle, data: { id: string; name: string }) {
  const condition = readCondition(data.id, data)!;
  const plan = lengthPlan(condition, units);
  if (plan.kind !== 'set') throw new Error(`${data.name} is asked for its length`);
  const [status] = await ctx.as('gm', addStatus, { target: { campaignId: c.campaignId, characters: [targetOf(c)], secret: false }, status: { name: data.name, condition, timer: plan.timer, untilRest: plan.untilRest, secret: false } });
  return status!;
}

/** The trait's own way (BonusHpTake.tsx). */
async function take(ctx: ScenarioContext, t: Table, c: CharacterHandle, length: Length) {
  const at = tempHpAtLevel({ formula: 'level', duration: LENGTHS[length] }, 3)!;
  const ends = at.marks?.untilDawn ? { atClock: nextDawn(await now(ctx, t), plainHours(units), units) } : at.duration === 'until rest' ? ('rest' as const) : null;
  await ctx.as('gm', grantBonusHp, { character: refOf(c), amount: 3, source: { id: `gift-${length}`, name: `Gift ${length}`, ...at.marks }, ends });
}

/** Next turn with the group's rest open and unanswered: they press on, and the pack's condition goes on. */
async function pressOn(ctx: ScenarioContext, t: Table, c: CharacterHandle, length: Length) {
  const flow = { open: true, members: [c.id] } as unknown as RestFlow;
  const rest = restToApply([flow], readCondition(WEARY.id, WEARY), null, nightEndOf(LENGTHS[length]).night === 'stays');
  await ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: 600, rest: restArg(rest!) as never });
}

const BOOK = (length: Length) => ({ conditions: [...(Object.keys(LENGTHS) as Length[]).map(conditionData), WEARY].map((c) => readCondition(c.id, c)!), spells: [], pressingOn: nightEndOf(LENGTHS[length]) });
const actorOf = async (ctx: ScenarioContext, c: CharacterHandle) => (await ctx.stored('actors', { id: c.id }))[0] as unknown as Parameters<typeof bonusHpNow>[0];
/** What the morning asks of this character, as the GM's page reads it. */
const asked = async (ctx: ScenarioContext, t: Table, c: CharacterHandle, length: Length): Promise<NightEffect[]> => {
  const statuses = (await ctx.read('gm', (db) => loadStatuses(db, t.campaign.id)))!;
  return nightEffects([{ id: c.id, bonusHp: await actorOf(ctx, c) }], statuses, await now(ctx, t), BOOK(length));
};
/** Whether the character still has anything on. */
const on = async (ctx: ScenarioContext, t: Table, c: CharacterHandle) =>
  (await ctx.stored('character_statuses', { actor_id: c.id })).some((s) => !s.undone && s.ended_at === null) || bonusHpNow(await actorOf(ctx, c), await now(ctx, t)) !== null;

const KINDS = {
  status: (ctx: ScenarioContext, _t: Table, c: CharacterHandle, length: Length) => putOn(ctx, c, conditionData(length)),
  'bonus hit points': take,
  'the condition of pressing on': pressOn,
} as const;

/** The end time of each running status, by its name; a secret one's from the GM's table. */
const endTimes = async (ctx: ScenarioContext, t: Table) => {
  const secrets = new Map((await ctx.stored('status_secrets', { campaign_id: t.campaign.id })).map((x) => [x.id, x.ends_at]));
  return Object.fromEntries((await ctx.stored('character_statuses', { campaign_id: t.campaign.id })).filter((s) => !s.undone && s.ended_at === null).map((s) => [String(s.name), Number(s.secret ? secrets.get(s.id) : s.ends_at)]));
};

export const scenarios: Scenario[] = [
  ...(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind): Scenario => ({
    says: `${kind}: a night ends it or leaves it on as the pack says, for a good and a bad sleeper alike; only an open end is asked, of a bad sleeper, with the book's words; one Undo puts it back`,
    mirrors: mirrors('private.apply_rest_flow and private.status_until_dawn'),
    async run(ctx) {
      const lengths = (Object.keys(LENGTHS) as Length[]).filter((length) => kind !== 'the condition of pressing on' || length !== 'dawn');
      for (const length of lengths) {
        for (const [sleeps, answer] of [['well', null], ['badly', 'ends'], ['badly', 'stays']] as const) {
          const where = `${length}, slept ${sleeps}, answered ${answer} (${ctx.side})`;
          const t = await atTheMarsh(ctx);
          await KINDS[kind](ctx, t, t.ash, length);
          const rows = await asked(ctx, t, t.ash, length);
          expect(rows.map((r) => r.words), where).toEqual(length === 'open' ? [WORDS] : []);
          const night = await lieDown(ctx, t);
          const stays = new Set(answer === 'stays' ? rows.map((r) => r.id) : []);
          const results: NightResult[] = nightResults([{ id: t.ash.id, slots: [], powers: [], play: { prepared: [], chosen: null, spellsCast: {}, usesSpent: {} } }], new Set(sleeps === 'well' ? [t.ash.id] : []), RULE, rows, stays);
          await morning(ctx, t, night, results);
          expect(await on(ctx, t, t.ash), where).toBe(length === 'stays' || (length === 'open' && sleeps === 'badly' && answer === 'stays'));
          await undoFromLog(ctx, 'gm', t);
          expect(await on(ctx, t, t.ash), `undone, ${where}`).toBe(true);
          expect(await asked(ctx, t, t.ash, length), `asked again, ${where}`).toEqual(rows);
        }
      }
    },
  })),
  {
    says: "a shorter rest leaves on what the pack says stays, and ends the rest",
    mirrors: mirrors('private.apply_rest_flow'),
    async run(ctx) {
      for (const length of ['stays', 'ends', 'open'] as const) {
        const t = await atTheMarsh(ctx);
        await putOn(ctx, t.ash, conditionData(length));
        await take(ctx, t, t.wren, length);
        await pressOn(ctx, t, t.moss, length);
        const who = [t.ash, t.wren, t.moss];
        await ctx.as('gm', answerRest, { target: { campaignId: t.campaign.id, characters: who.map(targetOf) }, answer: 'rest' });
        const rest = restToApply([{ open: true, members: who.map((c) => c.id) } as unknown as RestFlow], null);
        await ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: 600, rest: restArg(rest!) as never });
        for (const c of who) expect(await on(ctx, t, c), `${length}, ${c.name} (${ctx.side})`).toBe(length === 'stays');
      }
    },
  },
  {
    says: 'an effect until dawn ends at the next dawn, at the same second as the app works it out, whatever length the device sent; one Undo of the move past it brings it back',
    mirrors: mirrors('private.next_dawn and private.status_until_dawn'),
    async run(ctx) {
      for (const c of NEXT_DAWN_CASES) {
        const where = `${c.name} (${ctx.side})`;
        const t = await atTheMarsh(ctx);
        if (c.dayHours || c.dawn) await ctx.as('gm', updateCampaign, { campaignId: t.campaign.id, settings: nextDawnSettings(c) });
        if (c.at > 0) await goTo(ctx, t, c.at * HOUR);
        const status = await putOn(ctx, t.ash, conditionData('dawn'));
        expect([status.endsAt! / HOUR, status.totalSeconds! / HOUR, status.unit], where).toEqual([c.ends, c.ends - c.at, 'dawn']);
        await goTo(ctx, t, c.ends * HOUR - 1);
        expect(await on(ctx, t, t.ash), `a second before, ${where}`).toBe(true);
        await goTo(ctx, t, c.ends * HOUR + 600);
        const [ended] = await ctx.stored('character_statuses', { actor_id: t.ash.id });
        expect([Number(ended!.ended_at) / HOUR, ended!.end_reason], where).toEqual([c.ends, 'timer']);
        await undoFromLog(ctx, 'gm', t);
        expect(await endTimes(ctx, t), `undone, ${where}`).toEqual({ 'Marsh dawn': c.ends * HOUR });
      }
    },
  },
  {
    says: "the clock put back before an effect until dawn began gives it the dawn that comes next, the GM's secret one too; that Undo, undone itself, puts back the end it had",
    mirrors: mirrors('private.status_until_dawn (with private.clock_went_back)'),
    async run(ctx) {
      const t = await atTheMarsh(ctx);
      await goTo(ctx, t, 2 * HOUR);
      await goTo(ctx, t, 8 * HOUR);
      await putOn(ctx, t.ash, conditionData('dawn'));
      await putOn(ctx, t.wren, LURES[0]!);
      const both = (hour: number) => ({ 'Marsh dawn': hour * HOUR, Restless: hour * HOUR });
      expect(await endTimes(ctx, t), ctx.side).toEqual(both(30));
      // The two effects stay on, so the clock's own move is undone, not the log's newest line.
      const clock = (await ctx.stored('campaign_clocks', { campaign_id: t.campaign.id }))[0]!;
      const undoMove = async () => {
        const { events } = await logRead(ctx, 'gm', t.campaign.id);
        await ctx.undo('gm', { campaignId: t.campaign.id, eventId: events.find((e) => e.targetTable === 'campaign_clocks' && e.targetId === clock.id)!.id });
      };
      await undoMove();
      expect([await now(ctx, t), await endTimes(ctx, t)], ctx.side).toEqual([2 * HOUR, both(6)]);
      await undoMove();
      expect([await now(ctx, t), await endTimes(ctx, t)], `undone again (${ctx.side})`).toEqual([8 * HOUR, both(30)]);
    },
  },
  {
    says: "a secret length until dawn, and one that a night leaves on, with the book's words, are on no player's device, and neither is its end",
    mirrors: mirrors('private.status_until_dawn on public.status_secrets'),
    async run(ctx) {
      const t = await atTheMarsh(ctx);
      await goTo(ctx, t, 1171);
      for (const lure of LURES) await putOn(ctx, t.ash, lure);
      const secrets = [String(6 * HOUR), String(6 * HOUR - 1171), '"unit":"dawn"', SECRET_WORDS, '"night"'];
      const reads = async (who: Who) =>
        readText(
          await ctx.read(who, async (db) => ({
            statuses: (await db.from('character_statuses').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
            times: (await db.from('status_secrets').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
            hidden: (await db.from('status_hidden_parts').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
            events: (await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
            pack: await readEntries(db, { packIds: [t.packId], entryIds: LURES.map((l) => l.id), hidden: true }),
          })),
        ) + (await logRead(ctx, who, t.campaign.id)).all;
      expect(await endTimes(ctx, t), ctx.side).toMatchObject({ Restless: 6 * HOUR });
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await reads(who), secrets), `${who} (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a player's cast until dawn ends at the next dawn, and the same cast again before it ends at that same dawn, its time counted from the second cast",
    mirrors: mirrors('private.status_until_dawn (with private.cast_statuses)'),
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', level: 1, classes: [{ classRef: 'mere-walker', level: 1, xp: 0 }] });
      const packId = await ctx.as('gm', importPack, { pack: castPack() });
      await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
      const t = { campaign } as Table;
      await ctx.as('gm', setSpells, { character: refOf(wren), ready: [1, 2].map(() => ({ spell: 'fen-ward', level: 1 })), spellsCast: {} });
      const cast = () => ctx.as('playerA', castSpell, { character: refOf(wren), spell: 'fen-ward', level: 1, effect: { targets: [wren.id], conditionId: 'reed-warded', length: { timer: { seconds: units.day!, unit: 'dawn' }, untilRest: false, figures: null }, cumulative: false, concentration: false } });
      await cast();
      expect(Object.values(await endTimes(ctx, t)), ctx.side).toEqual([6 * HOUR]);
      await goTo(ctx, t, 5 * HOUR);
      await cast();
      expect(Object.values(await endTimes(ctx, t)), `renewed (${ctx.side})`).toEqual([6 * HOUR]);
      expect((await ctx.stored('character_statuses', { actor_id: wren.id })).filter((s) => s.ended_at === null).map((s) => Number(s.total_seconds)), ctx.side).toEqual([HOUR]);
      await goTo(ctx, t, 6 * HOUR);
      expect(await endTimes(ctx, t), ctx.side).toEqual({});
    },
  },
];
