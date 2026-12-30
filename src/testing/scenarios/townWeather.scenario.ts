// The day's weather in a town with no expedition (#2421; docs/specs/town.md; twn-59, twn-73): one day, one weather, from
// dawn to dawn, whether it was entered in the town or on the road. The count of the days has its own table of cases,
// src/testing/weatherDayCases.ts; two entries at one moment are in supabase/tests/town-2421-weather.test.ts. The world:
// stiltMarket.ts, with a setting that has weather. Every name is invented.
import { expect } from 'vitest';
import { updateCampaign } from '../../core/campaignCommands.ts';
import { timeUnits } from '../../modules/expedition/clock.ts';
import { dayFromDawn, plainHours } from '../../modules/expedition/dawns.ts';
import { advanceTimeBy, loadScene, setTime, startExpedition } from '../../modules/expedition/play.ts';
import { enterWeather, loadWeather, loadWeatherDie, type WeatherRoll } from '../../modules/expedition/weatherPlay.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { endTrip, leaveWith } from './inTown.ts';
import { atTheHeron } from './heron.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { Row } from './sceneBuilder.ts';
import { inTheMarket, type Market } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001500_town_2421_weather.sql`, test: 'supabase/tests/town-scenarios.test.ts (this scenario); supabase/tests/town-2421-weather.test.ts' });
const HOUR = 3600;
const NOT_DUE = "That isn't the weather that's due. Enter today's.";
const FIRST = "Someone entered the weather first. It's on the card now.";
const NO_WAY = 'The weather is entered while an expedition is under way.';
const EVERYONE = ['gm', 'playerA', 'playerB'] as const;

const SKY: Row = {
  id: 'fen-sky', name: 'Fen sky', die: 'd6', uses: ['world.weather'],
  rows: [{ roll: '1-2', result: 'Drizzle', tags: ['wet'] }, { roll: '3-4', result: 'Low mist' }, { roll: '5', result: 'Clear and cold' }, { roll: '6', result: 'Hail like thumbs' }],
};
/** The rows that nobody rolled here: no player's device may hold one. */
const UNROLLED = ['Hail like thumbs', 'Clear and cold'];
const RULES: Row = { id: 'fen-rules', name: 'Fen rules', weather: { tables: { any: 'fen-sky' }, tags: { wet: { name: 'Wet' } } } };
const withSky = { rulesSets: [RULES], tables: [SKY] };

/** The party on its expedition in the market town, at noon of the first day. */
async function onTheRoad(ctx: ScenarioContext, more: Row = withSky): Promise<Market> {
  const m = await inTheMarket(ctx, { more });
  await clockTo(ctx, m, 12);
  return m;
}
/** The same, its expedition ended there. */
async function inTheTown(ctx: ScenarioContext, more: Row = withSky): Promise<Market> {
  const m = await onTheRoad(ctx, more);
  await endTrip(ctx, m);
  return m;
}
const sceneOf = async (ctx: ScenarioContext, m: Market) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!;
async function clockTo(ctx: ScenarioContext, m: Market, hour: number): Promise<void> {
  const clock = (await sceneOf(ctx, m)).clock!;
  const campaignId = m.h.campaign.id;
  if (hour * HOUR > clock.seconds) await ctx.as('gm', advanceTimeBy, { campaignId, clock, seconds: hour * HOUR - clock.seconds });
  else await ctx.as('gm', setTime, { campaignId, clock, to: hour * HOUR });
}
/** The hour of noon on a day of the clock, counted from 0: n + 1 dawns have passed by then. */
const noon = (day: number) => day * 24 + 12;

const entry = (m: Market, roll: string, period: number, expeditionId: string | null = null, rolledBy: 'players' | 'gm' = 'players') =>
  ({ campaignId: m.h.campaign.id, expeditionId, period, startsAt: 0, tableId: 'fen-sky', roll, rolledBy });
const enter = (ctx: ScenarioContext, who: Who, m: Market, roll: string, period: number, trip: string | null = null) => ctx.as(who, enterWeather, entry(m, roll, period, trip));
/** Why an entry is not taken; null: it was. */
const refused = async (ctx: ScenarioContext, who: Who, m: Market, roll: string, period: number, trip: string | null = null, rolledBy: 'players' | 'gm' = 'players'): Promise<string | null> => {
  const done = await ctx.read(who, (db) => enterWeather.run(db, { id: ctx.who(who).userId } as never, entry(m, roll, period, trip, rolledBy)));
  return done.ok ? null : done.message;
};
/** The weather of the day that the clock is in, as this person's device reads it: null when it is due. */
async function today(ctx: ScenarioContext, who: Who, m: Market): Promise<WeatherRoll | null> {
  const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
  const { from, until } = dayFromDawn((await sceneOf(ctx, m)).clock!.seconds, plainHours(units), units);
  const found = await ctx.read(who, (db) => loadWeather(db, m.h.campaign.id, { from, endsAt: until }));
  if (found === undefined) throw new Error(`The weather could not be read (${ctx.side})`);
  return found;
}
/** Its words, the same for everyone. */
const words = async (ctx: ScenarioContext, m: Market) => {
  const all: (string | null)[] = [];
  for (const who of EVERYONE) all.push((await today(ctx, who, m))?.result ?? null);
  expect(new Set(all).size, `everyone reads one weather (${ctx.side})`).toBe(1);
  return all[0];
};
const onlyOne = async (ctx: ScenarioContext, m: Market) => (await ctx.stored('weather_rolls', { campaign_id: m.h.campaign.id })).filter((w) => !w.undone).length;

export const scenarios: Scenario[] = [
  {
    says: "in a town with no expedition a day's weather is due once: a player there enters it, everyone reads it, a second is refused, and the next dawn asks again",
    mirrors: mirrors('private.weather_now and private.weather_roll_rules'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      expect(await words(ctx, m), ctx.side).toBeNull();
      const made = await enter(ctx, 'playerA', m, '1', 1);
      expect([made.expeditionId, made.period, made.startsAt, made.result, made.tags], ctx.side).toEqual([null, 1, 6 * HOUR, 'Drizzle', ['wet']]);
      for (const who of ['playerB', 'gm'] as const) expect(await refused(ctx, who, m, '3', 1), `${who} (${ctx.side})`).toBe(FIRST);
      expect(await words(ctx, m), ctx.side).toBe('Drizzle');
      await clockTo(ctx, m, 29);
      expect(await words(ctx, m), `before dawn (${ctx.side})`).toBe('Drizzle');
      await clockTo(ctx, m, 30);
      expect(await words(ctx, m), `at dawn (${ctx.side})`).toBeNull();
      expect(await refused(ctx, 'playerB', m, '3', 1), `yesterday's (${ctx.side})`).toBe(NOT_DUE);
      expect(await refused(ctx, 'gm', m, '3', 3), `tomorrow's (${ctx.side})`).toBe(NOT_DUE);
      await enter(ctx, 'playerB', m, '3', 2);
      expect(await words(ctx, m), ctx.side).toBe('Low mist');
    },
  },
  {
    says: "an expedition that ends in the town, or starts from it, keeps the day's weather, and its next day has its own",
    mirrors: mirrors('private.weather_now and private.weather_roll_rules'),
    async run(ctx) {
      const m = await onTheRoad(ctx);
      const first = (await sceneOf(ctx, m)).expedition!;
      // It left at the clock's start, so noon is its second step.
      await enter(ctx, 'playerA', m, '1', 1, first.id);
      await endTrip(ctx, m);
      expect(await words(ctx, m), `ended (${ctx.side})`).toBe('Drizzle');
      expect(await refused(ctx, 'gm', m, '3', 1), `in the town (${ctx.side})`).toBe(FIRST);
      await clockTo(ctx, m, noon(1));
      await enter(ctx, 'playerB', m, '3', 2);
      await leaveWith(ctx, m, [m.h.wren, m.h.ash], m.hut);
      const second = (await sceneOf(ctx, m)).expedition!;
      expect(await words(ctx, m), `started (${ctx.side})`).toBe('Low mist');
      expect(await refused(ctx, 'gm', m, '1', 0, second.id), `on the road (${ctx.side})`).toBe(FIRST);
      await clockTo(ctx, m, noon(2));
      expect(await words(ctx, m), `the next day (${ctx.side})`).toBeNull();
      expect((await enter(ctx, 'playerA', m, '1', 1, second.id)).startsAt, ctx.side).toBe(54 * HOUR);
      // The day that ended on the first expedition is read as before.
      await clockTo(ctx, m, 12);
      expect((await today(ctx, 'playerB', m))?.expeditionId, ctx.side).toBe(first.id);
    },
  },
  {
    says: 'a party that is split, some in the town and some on the road, reads one weather, and it is entered on the road alone',
    mirrors: mirrors('private.weather_roll_rules'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      await leaveWith(ctx, m, [m.h.ash], m.hut);
      const trip = (await sceneOf(ctx, m)).expedition!;
      for (const who of ['playerA', 'gm'] as const) expect(await refused(ctx, who, m, '1', 1), `${who} (${ctx.side})`).toBe(NOT_DUE);
      await enter(ctx, 'playerB', m, '1', 0, trip.id);
      expect(await words(ctx, m), ctx.side).toBe('Drizzle');
      expect(await onlyOne(ctx, m), ctx.side).toBe(1);
    },
  },
  {
    says: 'while a part of the party is in a dungeon, where no weather is rolled, the town still has its own, and it is entered there',
    mirrors: mirrors('private.weather_roll_rules'),
    async run(ctx) {
      const cave = { id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, checks: [], procedure: [], weather: false };
      const walk = { id: 'wilderness', name: 'Wilderness', step: { value: 1, unit: 'day' }, checks: [], procedure: [] };
      const m = await inTheTown(ctx, { rulesSets: [{ ...RULES, exploration: { modes: [walk, cave] } }], tables: [SKY] });
      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'dungeon', placeId: m.hut.id, who: [m.h.ash.id] });
      const trip = (await sceneOf(ctx, m)).expedition!;
      expect(trip.endedAt ?? null, ctx.side).toBeNull();
      await enter(ctx, 'playerA', m, '1', 1);
      expect(await words(ctx, m), ctx.side).toBe('Drizzle');
    },
  },
  {
    says: "the clock put back over a dawn, by Undo or by the GM's own time, finds the earlier day's weather, and forward again the later day's",
    mirrors: mirrors('private.weather_now'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      const campaignId = m.h.campaign.id;
      await enter(ctx, 'playerA', m, '1', 1);
      await clockTo(ctx, m, noon(1));
      expect(await words(ctx, m), ctx.side).toBeNull();
      const { id } = (await sceneOf(ctx, m)).clock!;
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'campaign_clocks', id }, 'time.advanceBy') });
      expect(await words(ctx, m), `undone (${ctx.side})`).toBe('Drizzle');
      await clockTo(ctx, m, noon(1));
      await enter(ctx, 'playerB', m, '3', 2);
      await clockTo(ctx, m, 13);
      expect(await words(ctx, m), `set back (${ctx.side})`).toBe('Drizzle');
      expect(await refused(ctx, 'gm', m, '3', 1), ctx.side).toBe(FIRST);
      await clockTo(ctx, m, noon(1));
      expect(await words(ctx, m), `forward again (${ctx.side})`).toBe('Low mist');
    },
  },
  {
    says: 'the one who entered it undoes it, and does not enter that day again; another player does',
    mirrors: mirrors('private.weather_roll_rules'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      const campaignId = m.h.campaign.id;
      const made = await enter(ctx, 'playerA', m, '1', 1);
      await ctx.undo('playerA', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'weather_rolls', id: made.id }, 'weather.enter') });
      expect(await words(ctx, m), ctx.side).toBeNull();
      expect(await refused(ctx, 'playerA', m, '3', 1), ctx.side).toBe('You undid the weather for this step. The GM enters it now.');
      await enter(ctx, 'playerB', m, '3', 1);
      expect(await words(ctx, m), ctx.side).toBe('Low mist');
    },
  },
  {
    says: 'who may enter it: a player with a character in a town, and the GM; no player with none there, and no player where the GM rolls it',
    mirrors: mirrors('private.weather_roll_rules'),
    async run(ctx) {
      // No town at all: the campaign's pack is there and nobody has arrived.
      const h = await atTheHeron(ctx, undefined, withSky);
      const nowhere = { h } as Market;
      expect(await refused(ctx, 'playerA', nowhere, '1', 0), ctx.side).toBe(NO_WAY);
      expect(await refused(ctx, 'gm', nowhere, '1', 0), ctx.side).toBeNull();
      const m = await inTheTown(ctx);
      await ctx.as('gm', updateCampaign, { campaignId: m.h.campaign.id, settings: { weatherRolledBy: 'gm' } });
      expect(await refused(ctx, 'playerA', m, '1', 1, null, 'gm'), ctx.side).toBe("You don't have permission to do that.");
      expect(await refused(ctx, 'gm', m, '1', 1, null, 'gm'), ctx.side).toBeNull();
    },
  },
  {
    says: 'a campaign whose rules have no weather has none in a town, for the GM and a player alike; one with a dungeon’s weather alone has none there either',
    mirrors: mirrors('private.weather_now'),
    async run(ctx) {
      const dungeon = { id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, checks: [], procedure: [], weather: { tables: { any: 'fen-sky' } } };
      for (const rules of [{ id: 'fen-rules', name: 'Fen rules' }, { id: 'fen-rules', name: 'Fen rules', exploration: { modes: [dungeon] } }]) {
        const m = await inTheTown(ctx, { rulesSets: [rules], tables: [SKY] });
        for (const who of ['gm', 'playerA'] as const) expect(await refused(ctx, who, m, '1', 1), `${who} (${ctx.side})`).toBe("The weather isn't rolled in a town here.");
        expect(await words(ctx, m), ctx.side).toBeNull();
      }
    },
  },
  {
    says: "the GM's and the players' Scene hold the town's weather, the small first read too; a player reads the result and its tags, and no other row of the weather table",
    mirrors: mirrors('private.scene_part_weather_rolls'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      const campaign = m.h.campaign.id;
      await enter(ctx, 'playerA', m, '1', 1);
      for (const [who, name] of [['playerA', 'scene_now_for_players'], ['playerB', 'scene_for_players'], ['gm', 'scene_for_gm']] as const) {
        const read = await ctx.read(who, async (db) => (await db.rpc(name as 'scene_for_players', { campaign })).data);
        const parts = (read as unknown as { parts: { weather_rolls: Row[] } }).parts;
        expect(parts.weather_rolls.map((w) => [w.expedition_id, w.result, w.tags]), `${name} (${ctx.side})`).toEqual([[null, 'Drizzle', ['wet']]]);
        if (who !== 'gm') expect(leaksIn(readText(read), UNROLLED), `${name} (${ctx.side})`).toEqual([]);
      }
      const tableFor = (who: Who) => ctx.read(who, async (db) => readText(await readEntries(db, { packIds: [m.h.packId], kinds: ['table'], hidden: true })));
      expect(leaksIn(await tableFor('gm'), UNROLLED), `the GM's table (${ctx.side})`).toEqual(UNROLLED);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(leaksIn(readText(await logRead(ctx, who, campaign)), UNROLLED), `the log (${ctx.side})`).toEqual([]);
        expect(leaksIn(await tableFor(who), UNROLLED), `${who}'s tables (${ctx.side})`).toEqual([]);
        expect(await ctx.read(who, (db) => loadWeatherDie(db, campaign, 'fen-sky')), ctx.side).toBe('d6');
      }
    },
  },
  {
    says: "the hour of dawn changed after a day's weather is in: the next day still gets a weather of its own",
    mirrors: mirrors('private.weather_roll_rules'),
    async run(ctx) {
      const m = await inTheTown(ctx);
      const campaignId = m.h.campaign.id;
      const trip = await ctx.as('gm', startExpedition, { campaignId, mode: 'wilderness' });
      await enter(ctx, 'playerA', m, '1', 0, trip.id);
      // Dawn at one in the afternoon: noon is now the day that began with the clock, and one o'clock the next.
      await ctx.as('gm', updateCampaign, { campaignId, settings: { dawnAndDusk: { dawn: 13 * HOUR, dusk: 20 * HOUR } } });
      await clockTo(ctx, m, 14);
      const next = await enter(ctx, 'playerB', m, '3', 1, trip.id);
      expect([next.startsAt, next.result], ctx.side).toEqual([13 * HOUR, 'Low mist']);
      // The start of the expedition now lies past the changed dawn: its number is taken, and the day's weather still goes in.
      await ctx.as('gm', updateCampaign, { campaignId, settings: { dawnAndDusk: { dawn: 11 * HOUR, dusk: 20 * HOUR } } });
      await clockTo(ctx, m, 36);
      const third = await enter(ctx, 'gm', m, '1', 1, trip.id);
      expect([third.period, third.startsAt], ctx.side).toEqual([2, 35 * HOUR]);
    },
  },
];
