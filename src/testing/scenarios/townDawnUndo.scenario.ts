// The clock goes back over a dawn (#2271; docs/specs/town.md, TWN11): one Undo, or "Set the time", takes back what each
// later dawn and dusk did, and passing it again takes it again, never twice. Every way that the clock moves is here. The
// world: dawns.ts. Every name is invented.
import { expect } from 'vitest';
import { endNight, loadGroupNights, startNight } from '../../modules/expedition/groupNights.ts';
import { advanceTime, endExpeditionAt, loadScene, nextPartOfDay, passDowntime, setTime, startDowntime } from '../../modules/expedition/play.ts';
import { addCoin, spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf } from './buying.ts';
import { atNoon, clockOf, clockTo, dawn, DAY, dusk, HOUR, nightsOf, NOON, notices, paidDue, standing, undoClock, undoPay } from './dawns.ts';
import { ask, innFor, type Inns, shareWith, taken } from './inns.ts';
import { leaveWithout } from './inTown.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2271 (…_town_2271_dawn.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2271-dawn.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const ATTIC = { heron: 3 };
const tripOf = async (ctx: ScenarioContext, m: Inns) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!.expedition!;

export const scenarios: Scenario[] = [
  {
    says: 'one Undo of a step over many dawns and dusks puts back every coin, the room that was lost, its share and the notice; the same step again takes the same again, and every row stays',
    mirrors: mirrors('private.take_back_town_nights'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { crown: 1, heron: 1 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
      const before = await standing(ctx, m, room);
      for (const time of [1, 2]) {
        await clockTo(ctx, m, dawn(6));
        expect(await standing(ctx, m, room), `${time} (${ctx.side})`).toEqual([{ heron: 2 }, 4, 'unpaid', dusk(4)]);
        expect(await undoClock(ctx, m), `${time} (${ctx.side})`).toBeNull();
        expect(await standing(ctx, m, room), `${time} (${ctx.side})`).toEqual(before);
        expect(await nightsOf(ctx, m), `${time} (${ctx.side})`).toEqual([]);
        expect((await innFor(ctx, m))!.mine, `${time} (${ctx.side})`).toMatchObject({ id: room, sharerIds: [m.h.ash.id] });
        expect(await notices(ctx, 'gm', m), ctx.side).toEqual([]);
      }
      // Four nights, a dusk and the line of the one who shares, two times.
      expect((await ctx.stored('town_nights', { room_id: room })).length, ctx.side).toBe(12);
      await clockTo(ctx, m, dawn(4));
      expect((await notices(ctx, 'playerA', m)).length, `due (${ctx.side})`).toBe(1);
      expect(await undoClock(ctx, m), ctx.side).toBeNull();
      expect(await notices(ctx, 'playerA', m), ctx.side).toEqual([]);
    },
  },
  {
    says: 'each way that the clock moves passes the dawn once, and its own Undo takes it back once: Next turn, a part of the day, downtime, Set the time, the end of a night, and the end of an expedition',
    mirrors: mirrors('private.town_dawn'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 9 } });
      const campaignId = m.h.campaign.id;
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      const before = await standing(ctx, m, room);
      const passed = [{ heron: 6 }, 1, null, null];
      const both = async (type: string, move: () => Promise<unknown>) => {
        await move();
        expect(await standing(ctx, m, room), `${type} (${ctx.side})`).toEqual(passed);
        expect(await undoClock(ctx, m, type), `${type} (${ctx.side})`).toBeNull();
        expect(await standing(ctx, m, room), `${type}, undone (${ctx.side})`).toEqual(before);
      };
      const by = async (seconds: number) => ({ campaignId, clock: await clockOf(ctx, m), seconds });
      await both('time.advance', async () => ctx.as('gm', advanceTime, await by(DAY)));
      await both('time.partOfDay', async () => ctx.as('gm', nextPartOfDay, await by(DAY)));
      await both('time.set', async () => ctx.as('gm', setTime, { campaignId, clock: await clockOf(ctx, m), to: NOON + DAY }));

      // Wren stays in the town while the others are out.
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      await both('night.end',async () => {
        await ctx.as('gm', startNight, { campaignId, group: 1, endsAt: NOON + 20 * HOUR });
        const [night] = [...(await ctx.read('gm', (db) => loadGroupNights(db, campaignId)))!.values()];
        await ctx.as('gm', endNight, { campaignId, nightId: night!.id, clock: await clockOf(ctx, m), results: [], nextDue: null });
      });
      await both('expedition.endAt', async () => ctx.as('gm', endExpeditionAt, { campaignId, expedition: await tripOf(ctx, m), placeId: m.market.id, transitSeconds: DAY }));
      await ctx.as('gm', endExpeditionAt, { campaignId, expedition: await tripOf(ctx, m), placeId: m.market.id, transitSeconds: 0 });
      await ctx.as('gm', startDowntime, { campaignId, refills: {} });
      await both('time.downtime', async () => ctx.as('gm', passDowntime, await by(DAY)));
    },
  },
  {
    says: '"Set the time" back takes back each later dawn and dusk, also when the coins changed since, and passing them again takes them again; its own Undo goes forward again and takes them once more',
    mirrors: mirrors('private.take_back_town_nights, private.dawn_lodging'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { crown: 1 } });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(2));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 4 }, 2, null, null]);
      await clockTo(ctx, m, NOON + HOUR);
      expect(await standing(ctx, m, room), `the same coins (${ctx.side})`).toEqual([{ crown: 1 }, 0, null, null]);
      expect(await undoClock(ctx, m, 'time.set'), ctx.side).toBeNull();
      expect(await standing(ctx, m, room), `forward by Undo (${ctx.side})`).toEqual([{ heron: 4 }, 2, null, null]);

      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 2 } });
      await clockTo(ctx, m, dawn(1));
      expect(await standing(ctx, m, room), `the price back, on what is left (${ctx.side})`).toEqual([{ heron: 5 }, 1, null, null]);
      await clockTo(ctx, m, dusk(3));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 2 }, 3, 'unpaid', dusk(3)]);
      // A night that was paid late goes back with its coins too.
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 2 }, 3, null, null]);
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 1 } });
      await paidDue(ctx, 'playerA', m, ATTIC);
      await clockTo(ctx, m, dawn(3) - 1);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 3 }, 2, null, null]);
      await clockTo(ctx, m, dawn(3));
      expect(await standing(ctx, m, room), ctx.side).toEqual([{}, 3, null, null]);
      expect((await nightsOf(ctx, m)).length, ctx.side).toBe(3);
    },
  },
  {
    says: "the clock's Undo is refused whole while the purse changed since the dawn, while a night was paid late since, or while another room was taken since, in the words of any Undo; once that is undone it goes through",
    mirrors: mirrors('private.take_back_town_nights'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 8 } });
      const campaignId = m.h.campaign.id;
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1));
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 1 } });
      expect(await undoClock(ctx, m), ctx.side).toBe(CHANGED);
      expect([await standing(ctx, m, room), (await clockOf(ctx, m)).seconds], ctx.side).toEqual([[{ heron: 4 }, 1, null, null], dawn(1)]);
      const spent = (await ctx.stored('events', { campaign_id: campaignId, type: 'purse.spend' }))[0]!;
      await ctx.undo('playerA', { campaignId, eventId: String(spent.id) });
      expect(await undoClock(ctx, m), ctx.side).toBeNull();
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 8 }, 0, null, null]);

      await clockTo(ctx, m, dawn(3));
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 5 } });
      const night = await paidDue(ctx, 'playerA', m, ATTIC);
      expect(await undoClock(ctx, m), `paid since (${ctx.side})`).toBe(CHANGED);
      expect(await undoPay(ctx, 'playerA', m, night), ctx.side).toBeNull();
      expect((await notices(ctx, 'playerA', m)).length, `due again (${ctx.side})`).toBe(1);
      await clockTo(ctx, m, dusk(3));
      const bed = await taken(ctx, 'playerA', await ask(ctx, m, 'Reed bed'), { pay: 'afterwards' });
      expect(await undoClock(ctx, m), `another room since (${ctx.side})`).toBe(CHANGED);
      expect((await standing(ctx, m, room))[2], ctx.side).toBe('unpaid');
      await ctx.undo('playerA', { campaignId, eventId: String((await ctx.stored('events', { campaign_id: campaignId, target_id: bed }))[0]!.id) });
      expect(await undoClock(ctx, m), ctx.side).toBeNull();
      expect((await standing(ctx, m, room)).slice(1), ctx.side).toEqual([3, null, null]);
    },
  },
  {
    says: 'the Undo of a night paid late opens it again before its dusk, for its player and for the GM, and is refused after that dusk; a line that a dawn wrote is not undone by itself',
    mirrors: mirrors('private.town_night_rules'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: { heron: 2 } });
      const campaignId = m.h.campaign.id;
      const room = await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      await clockTo(ctx, m, dawn(1));
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 5 } });
      for (const who of ['playerA', 'gm'] as const) {
        const night = await paidDue(ctx, who, m, ATTIC);
        expect(await undoPay(ctx, who, m, night), `${who} (${ctx.side})`).toBeNull();
        expect([(await standing(ctx, m, room))[0], (await notices(ctx, 'playerA', m)).length], `${who} (${ctx.side})`).toEqual([{ heron: 7 }, 1]);
      }
      const night = await paidDue(ctx, 'playerA', m, ATTIC);
      await clockTo(ctx, m, dusk(1));
      for (const who of ['playerA', 'gm'] as const) expect(await undoPay(ctx, who, m, night), `${who} (${ctx.side})`).toBe(CHANGED);
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 4 }, 1, null, null]);
      await clockTo(ctx, m, dawn(2));
      const lines = await ctx.stored('events', { campaign_id: campaignId, type: 'lodging.night' });
      for (const line of lines.filter((e) => Number(e.seq) > Number(lines[0]!.seq))) expect(await ctx.undo('gm', { campaignId, eventId: String(line.id) }).then(() => 'undone', () => 'refused'), `${String(line.target_table)} (${ctx.side})`).toBe('refused');
      expect(await standing(ctx, m, room), ctx.side).toEqual([{ heron: 1 }, 2, null, null]);
    },
  },
];
