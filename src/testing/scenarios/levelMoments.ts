// The story of levelTownCases.ts (#2683), played with the app's own commands: the scenario townLevel.scenario.ts and the
// database's own test (supabase/tests/town-2683-dawn-and-stayed.test.ts) look at each moment of it.
import { startDowntime } from '../../modules/expedition/play.ts';
import { LEVEL_MOMENTS } from '../levelTownCases.ts';
import { moveOn } from './heron.ts';
import { endTrip, leaveWithout } from './inTown.ts';
import { clockTo, outOfDowntime } from './returns.ts';
import type { ScenarioContext } from './scenario.ts';
import { inTheMarket, type Market } from './stiltMarket.ts';

const HOUR = 3600;
type Moment = (typeof LEVEL_MOMENTS)[number];

/** Plays the story; `look` is called at each moment, in the table's order. */
export async function playLevelMoments(ctx: ScenarioContext, look: (m: Market, moment: Moment) => Promise<void>): Promise<void> {
  const m = await inTheMarket(ctx);
  await outOfDowntime(ctx, m);
  const steps: (() => Promise<unknown>)[] = [
    () => clockTo(ctx, m, 1 * HOUR),
    () => clockTo(ctx, m, 7 * HOUR),
    () => moveOn(ctx, m.h, m.hut, 1),
    async () => {
      await clockTo(ctx, m, 9 * HOUR);
      await moveOn(ctx, m.h, m.market, 1);
    },
    async () => {
      await endTrip(ctx, m);
      await clockTo(ctx, m, 29 * HOUR);
    },
    () => clockTo(ctx, m, 31 * HOUR),
    () => clockTo(ctx, m, 29 * HOUR),
    async () => {
      await clockTo(ctx, m, 31 * HOUR);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
    },
    () => endTrip(ctx, m),
    () => ctx.as('gm', startDowntime, { campaignId: m.h.campaign.id, refills: {} }),
  ];
  if (steps.length !== LEVEL_MOMENTS.length) throw new Error('The story and its table differ in length');
  for (const [i, step] of steps.entries()) {
    await step();
    await look(m, LEVEL_MOMENTS[i]!);
  }
}
