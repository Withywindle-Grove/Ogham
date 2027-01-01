// The GM's Scene with scene-build's messy data (docs/specs/scene-build.md, "Testing": the caller "Bartholomew
// Underhill", the weather "Freezing fog", session 12, turn 148, day 999), for the layout page's `&scene=messy`
// (tests/layout/gmScenePage.spec.ts). Invented names only.
import type { FakeWorld } from './fakeDb.ts';

const TURN = 600;
const DAY = 86_400;

/**
 * Call it once the expedition has started. In a mode that goes by the turn the clock stands at turn 148; by the day, at
 * day 999, where `rules` (the setting's) gain a weather table and today's weather is in.
 */
export function messyScene(world: FakeWorld, campaign: string, expedition: string, caller: string, rules: Record<string, unknown> | null) {
  world.tables.actors.find((a) => a.id === caller)!.name = 'Bartholomew Underhill';
  for (const session of world.tables.sessions) if (session.campaign_id === campaign) session.number = 12;
  const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  clock.seconds = Number(clock.seconds) + (rules ? 998 * DAY : 147 * TURN);
  if (!rules) return;
  rules.weather = { tables: { any: 'fen-sky' } };
  world.tables.weather_rolls.push({
    id: 'weather-messy', campaign_id: campaign, expedition_id: expedition, period: 998, starts_at: Number(clock.seconds), table_id: 'fen-sky', roll: '6', result: 'Freezing fog', tags: ['fog'],
    entered_by: null, entered_at: '2026-12-22T09:00:00Z', corrected_by: null, undone: false, version: 1,
  });
}
