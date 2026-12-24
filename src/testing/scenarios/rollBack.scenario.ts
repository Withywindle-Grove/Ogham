// Roll back, and the clock going back (docs/specs/scene-build.md, SB10; #1682; rows 25a and 86 of the audit of December
// 2026). Whole moves of the clock go back, newest first, each with everything it did; what people did in that time stays.
// The first scenario is the audit's: a torch, or a timed status, begun after a move keeps no time that never passed.
// Every name is invented.
import { expect } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { groupEntries, undoTarget } from '../../core/events.ts';
import { undoChange } from '../../core/undo.ts';
import { castSpell } from '../../modules/characters/magicState.ts';
import { useAbility } from '../../modules/characters/playState.ts';
import { timeUnits } from '../../modules/expedition/clock.ts';
import { lightLight, type LightOption } from '../../modules/expedition/lightPlay.ts';
import { advanceTimeBy, latestClockMove, loadScene, nextPartOfDay } from '../../modules/expedition/play.ts';
import { answerRest, restArg, type RestApply } from '../../modules/expedition/restFlow.ts';
import { loadClockMoves, rollBack, rollBackPlan } from '../../modules/expedition/rollBack.ts';
import { addStatus } from '../../modules/expedition/statusPlay.ts';
import { answerRequest, sendRequest, toRequest } from '../../modules/requests/requests.ts';
import { atTheTable, HOUR, later, lieDown, morning, NIGHT, readClock, registry, SORE, split } from './groupNights.scenario.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';

const MIGRATION = 'supabase/migrations/20261226010111_scene_1682_clock_went_back.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const TURN = units.turn!;
const LAMP = { spell: 'mire-lamp-7q', level: 1 };

type Table = Awaited<ReturnType<typeof atTheTable>>;
const targetOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
const refOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user' as const, ownerUserId: c.ownerId, approval: 'approved' as const, archived: false });
const turnsNow = async (ctx: ScenarioContext, t: Table) => (await readClock(ctx, t)).seconds / TURN;
const by = async (ctx: ScenarioContext, t: Table, turns: number) => ctx.as('gm', advanceTimeBy, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: turns * TURN });

/** Roll back as the Scene does it: the words it refuses with, or what came of it. */
const back = (ctx: ScenarioContext, t: Table, value: number, unit = 'turn') =>
  ctx.read('gm', async (db, user) => {
    const moves = await loadClockMoves(db, t.campaign.id, value * units[unit]!);
    const plan = rollBackPlan(moves!, { value, unit, units });
    if ('refused' in plan) return plan.refused;
    const expeditionId = (await loadScene(db, t.campaign.id))!.expedition?.id ?? null;
    return rollBack({ moves: plan.moves, db, campaignId: t.campaign.id, userId: user.id, expeditionId, split: false, run: ({ input }) => runCommand(registry, db, user, undoChange, input) });
  });
/** One move's Undo by the log's door: its newest line of the clock, an Undo's line too (that Undo undone). */
const undoFromLog = async (ctx: ScenarioContext, t: Table) => {
  const entry = groupEntries((await logRead(ctx, 'gm', t.campaign.id)).events).find((e) => e.main.targetTable === 'campaign_clocks')!;
  await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await ctx.read('gm', (db) => undoTarget(db, t.campaign.id, entry)) });
};
/** One move's Undo by the toast's door. */
const undoFromToast = async (ctx: ScenarioContext, t: Table) => {
  const eventId = await ctx.read('gm', (db, user) => latestClockMove(db, t.campaign.id, user.id));
  await ctx.undo('gm', { campaignId: t.campaign.id, eventId: String(eventId) });
};

/** A torch in this character's pack, and the tap that lights it: it burns 6 turns and is used up. */
async function torch(ctx: ScenarioContext, c: CharacterHandle) {
  const { id } = await ctx.build.item(c, { name: 'Rushlight', category: 'light' });
  const [line] = await ctx.stored('inventory_lines', { id });
  const option: LightOption = {
    line: { id, name: 'Rushlight', qty: 1, version: Number(line!.version), needsFuel: false, fuelLeftSeconds: null },
    type: { id: 'rushlight', name: 'Rushlight', seconds: 6 * TURN, warnSeconds: TURN, consumed: true, fuel: null },
    unit: { name: 'turn', seconds: TURN },
    radius: null,
  };
  return { id, light: () => ctx.as('gm', lightLight, { character: targetOf(c), light: null, option }) };
}
const litAt = async (ctx: ScenarioContext, c: CharacterHandle) => {
  const [row] = await ctx.stored('character_lights', { actor_id: c.id });
  return row?.lit_at == null ? null : Number(row.lit_at) / TURN;
};
const statusOf = async (ctx: ScenarioContext, c: CharacterHandle, name: string) => (await ctx.stored('character_statuses', { actor_id: c.id, name })).find((s) => !s.undone)!;

export const scenarios: Scenario[] = [
  {
    says: "the Undo of a move of the clock leaves no light and no timed status with time from the future, the GM's secret time too: begun after the move, they start again at the clock, whole, from the toast, the log and roll back alike",
    mirrors: mirrors('private.clock_went_back and private.undo_put_back'),
    async run(ctx) {
      const doors = [undoFromToast, undoFromLog, (c: ScenarioContext, t: Table) => back(c, t, 6)];
      // The secret time ends at numbers nothing else holds: before the Undo, and after it.
      const SECRET = 1171;
      const secretEnds = [String(7 * TURN + SECRET), String(TURN + SECRET), 'status_secrets'];
      for (const [door, takeBack] of doors.entries()) {
        const where = `door ${door} (${ctx.side})`;
        const t = await atTheTable(ctx);
        // Moss's rushlight burns since the first turn: it is no newer than the clock, so nothing of it changes.
        const old = await torch(ctx, t.moss);
        await old.light();
        await by(ctx, t, 1);
        await by(ctx, t, 6);
        const status = (c: CharacterHandle, name: string, secret: boolean) =>
          ctx.as('gm', addStatus, { target: { campaignId: t.campaign.id, characters: [targetOf(c)], secret }, status: { name, condition: null, timer: { seconds: secret ? SECRET : 2 * TURN, unit: 'turn' }, secret } });
        const fresh = await torch(ctx, t.wren);
        await fresh.light();
        await status(t.ash, 'Glow of the fen', false);
        await status(t.ash, 'Reed dream', true);
        expect(await litAt(ctx, t.wren), where).toBe(7);
        expect(await litAt(ctx, t.moss), `burnt out on the way, ${where}`).toBeNull();

        await takeBack(ctx, t);
        expect(await turnsNow(ctx, t), where).toBe(1);
        expect(await litAt(ctx, t.wren), `lit now, whole, ${where}`).toBe(1);
        expect(await litAt(ctx, t.moss), `as it burned, ${where}`).toBe(0);
        expect(Number((await statusOf(ctx, t.ash, 'Glow of the fen')).ends_at) / TURN, `its whole time from now, ${where}`).toBe(3);
        const secret = await statusOf(ctx, t.ash, 'Reed dream');
        const kept = (await ctx.stored('status_secrets', { id: String(secret.id) }))[0]!;
        expect([Number(kept.ends_at), secret.ends_at], `the GM's secret time too, ${where}`).toEqual([TURN + SECRET, null]);
        const reads = async (who: Who) =>
          readText(
            await ctx.read(who, async (db) => ({
              events: (await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
              statuses: (await db.from('character_statuses').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
              times: (await db.from('status_secrets').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
            })),
          ) + (await logRead(ctx, who, t.campaign.id)).all;
        expect(leaksIn(await reads('gm'), secretEnds), where).toEqual(secretEnds);
        for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await reads(who), secretEnds), `${who} reads none of it, ${where}`).toEqual([]);

        // The time comes round again: each ends when its own time is up, not 6 turns late.
        await by(ctx, t, 2);
        expect([(await statusOf(ctx, t.ash, 'Glow of the fen')).end_reason, (await statusOf(ctx, t.ash, 'Reed dream')).end_reason], where).toEqual(['timer', 'timer']);
        expect(await litAt(ctx, t.wren), where).toBe(1);
        await by(ctx, t, 4);
        expect(await litAt(ctx, t.wren), `burnt out at 7, ${where}`).toBeNull();
        expect(await ctx.stored('inventory_lines', { id: fresh.id }), where).toEqual([]);
      }
    },
  },
  {
    says: "the Undo of a move, undone itself, gives the light and the status the time they had, and roll back takes that move again, once",
    mirrors: mirrors('private.undo_put_back'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await by(ctx, t, 1);
      await by(ctx, t, 6);
      const fresh = await torch(ctx, t.wren);
      await fresh.light();
      await undoFromLog(ctx, t);
      expect([await turnsNow(ctx, t), await litAt(ctx, t.wren)], ctx.side).toEqual([1, 1]);
      await undoFromLog(ctx, t);
      expect([await turnsNow(ctx, t), await litAt(ctx, t.wren)], `moved on again (${ctx.side})`).toEqual([7, 7]);
      expect(await back(ctx, t, 1), ctx.side).toBe('The last move was 6 turns. Roll back 6 turns or more.');
      expect(await back(ctx, t, 6), ctx.side).toEqual({ seconds: 6 * TURN, stopped: null });
      expect([await turnsNow(ctx, t), await litAt(ctx, t.wren)], ctx.side).toEqual([1, 1]);
      expect(await back(ctx, t, 1), ctx.side).toEqual({ seconds: TURN, stopped: null });
      expect(await back(ctx, t, 1), ctx.side).toBe('There is no move of the clock to roll back.');
    },
  },
  {
    says: 'roll back takes whole moves, newest first: a time inside a move changes nothing and says why, the other order gives the other answer, and what people did in that time stays',
    mirrors: mirrors('private.undo_put_back'),
    async run(ctx) {
      // The same two moves in both orders: 6 turns goes back only where the newest one is 6 turns.
      const t = await atTheTable(ctx);
      await by(ctx, t, 6);
      await by(ctx, t, 1);
      expect(await back(ctx, t, 6), ctx.side).toBe('That ends inside a move of 6 turns. Roll back 1 turn, or 7 turns or more.');
      expect(await turnsNow(ctx, t), `nothing changed (${ctx.side})`).toBe(7);
      expect(await back(ctx, t, 1), ctx.side).toEqual({ seconds: TURN, stopped: null });
      expect(await turnsNow(ctx, t), ctx.side).toBe(6);

      const other = await atTheTable(ctx);
      await by(ctx, other, 1);
      await by(ctx, other, 6);
      expect(await back(ctx, other, 1), ctx.side).toBe('The last move was 6 turns. Roll back 6 turns or more.');
      expect(await turnsNow(ctx, other), `nothing changed (${ctx.side})`).toBe(7);
      expect(await back(ctx, other, 6), ctx.side).toEqual({ seconds: HOUR, stopped: null });
      expect(await turnsNow(ctx, other), ctx.side).toBe(1);

      // What people did since stays; two moves are two Undos, each its own line.
      await by(ctx, other, 2);
      await ctx.as('playerA', useAbility, { character: refOf(other.wren), ability: 'Bird friend', spent: 1, of: 1 });
      const undos = async () => (await ctx.stored('events', { campaign_id: other.campaign.id, type: 'event.undo', target_table: 'campaign_clocks' })).length;
      const before = await undos();
      expect(await back(ctx, other, 3), ctx.side).toEqual({ seconds: 3 * TURN, stopped: null });
      expect([await turnsNow(ctx, other), (await undos()) - before], ctx.side).toEqual([0, 2]);
      expect((await ctx.stored('character_play', { actor_id: other.wren.id }))[0]?.uses_spent, ctx.side).toEqual({ 'Bird friend': 1 });
      expect(await back(ctx, other, 1), ctx.side).toBe('There is no move of the clock to roll back.');
    },
  },
  {
    says: 'roll back stops at a move that cannot be undone, and says how far it went and why: the newer moves are back, that one and the older stay',
    mirrors: mirrors('private.undo_put_back'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const wren = { character: refOf(t.wren), spell: LAMP.spell, level: 1 };
      await by(ctx, t, 1);
      const night = await lieDown(ctx, t);
      await morning(ctx, t, night, [{ characterId: t.wren.id, well: true, spells: { ready: [LAMP] } }]);
      const dawn = TURN + NIGHT;
      await ctx.as('playerA', castSpell, wren);
      await later(ctx, t, TURN);
      await by(ctx, t, 2);
      const reason = 'A spell of the new day is cast already';

      // 3 turns stand after the night: they go, the night does not, nor the turn before it.
      const all = (dawn + 3 * TURN) / TURN;
      expect(await back(ctx, t, all), ctx.side).toEqual({ seconds: 3 * TURN, stopped: expect.stringContaining(reason) as string });
      expect((await readClock(ctx, t)).seconds, `as the night left it (${ctx.side})`).toBe(dawn);
      // The night is the newest now, so nothing goes back.
      expect(await back(ctx, t, NIGHT / TURN), ctx.side).toEqual({ seconds: 0, stopped: expect.stringContaining(reason) as string });
      expect((await readClock(ctx, t)).seconds, ctx.side).toBe(dawn);
      // The cast taken back, the night and the turn before it go.
      await ctx.undo('playerA', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'character_play', id: t.wren.id }, 'character.castSpell') });
      expect(await back(ctx, t, dawn / TURN), ctx.side).toEqual({ seconds: dawn, stopped: null });
      expect((await readClock(ctx, t)).seconds, ctx.side).toBe(0);
    },
  },
  {
    says: "an answer that took time is a move of the clock: roll back puts it back with the answer, and the player's ask waits again",
    mirrors: mirrors('private.undo_put_back'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await by(ctx, t, 1);
      const ask = await ctx.as('playerA', sendRequest, { character: targetOf(t.wren), kind: 'describe', text: 'Wren pries the sluice open.' });
      const request = toRequest((await ctx.stored('requests', { id: ask.id }))[0]!);
      await ctx.as('gm', answerRequest, { request, answer: { kind: 'yesNo', yes: true, turns: 2, note: '' }, costSeconds: 2 * TURN });
      expect(await turnsNow(ctx, t), ctx.side).toBe(3);
      expect(await back(ctx, t, 1), ctx.side).toBe('The last move was 2 turns. Roll back 2 turns or more.');
      expect(await back(ctx, t, 3), ctx.side).toEqual({ seconds: 3 * TURN, stopped: null });
      expect(await turnsNow(ctx, t), ctx.side).toBe(0);
      expect((await ctx.stored('requests', { id: ask.id })).map((r) => [r.status, r.answer, r.undone]), ctx.side).toEqual([['waiting', null, false]]);
    },
  },
  {
    says: 'the mornings of two groups that slept at once go back as one night, though only the first moved the clock',
    mirrors: mirrors('private.undo_put_back'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const other = await split(ctx, t);
      await by(ctx, t, 1);
      const first = await lieDown(ctx, t);
      const second = await lieDown(ctx, t, { group: other });
      await morning(ctx, t, first);
      await morning(ctx, t, second, [{ characterId: t.ash.id, well: false, conditions: [SORE] }]);
      expect((await readClock(ctx, t)).seconds, `one night long (${ctx.side})`).toBe(TURN + NIGHT);
      expect(await back(ctx, t, NIGHT / HOUR, 'hour'), ctx.side).toEqual({ seconds: NIGHT, stopped: null });
      expect((await readClock(ctx, t)).seconds, ctx.side).toBe(TURN);
      expect((await ctx.stored('character_statuses', { actor_id: t.ash.id })).filter((s) => !s.undone), `the second group's morning too (${ctx.side})`).toEqual([]);
      const rests = await ctx.stored('character_rests', { campaign_id: t.campaign.id });
      expect(rests.map((r) => r.rested_at), ctx.side).toEqual(rests.map(() => null));
    },
  },
  {
    says: 'the Undo of Next part of day puts back the last torch, which burnt out in it, and takes back the condition of a rest pushed off',
    mirrors: { rule: `public.undoable_makings and public.undoable_deletions (time.partOfDay) in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const t = await atTheTable(ctx);
      const last = await torch(ctx, t.wren);
      await last.light();
      await ctx.as('playerB', answerRest, { target: { campaignId: t.campaign.id, characters: [targetOf(t.ash)] }, answer: 'push' });
      const rest = restArg({ actors: [t.ash.id], condition: { ...SORE, name: 'Weary' } } as RestApply);
      await ctx.as('gm', nextPartOfDay, { campaignId: t.campaign.id, clock: await readClock(ctx, t), seconds: units.partOfDay!, rest: rest as never });
      expect(await ctx.stored('inventory_lines', { id: last.id }), `used up (${ctx.side})`).toEqual([]);
      expect(await statusOf(ctx, t.ash, 'Weary'), ctx.side).toBeDefined();
      expect(await back(ctx, t, 8, 'hour'), ctx.side).toEqual({ seconds: 8 * HOUR, stopped: null });
      expect(await turnsNow(ctx, t), ctx.side).toBe(0);
      expect(await litAt(ctx, t.wren), `lit as before (${ctx.side})`).toBe(0);
      expect((await ctx.stored('inventory_lines', { id: last.id })).map((l) => [l.name, l.qty]), ctx.side).toEqual([['Rushlight', 1]]);
      expect(await statusOf(ctx, t.ash, 'Weary'), ctx.side).toBeUndefined();
    },
  },
];
