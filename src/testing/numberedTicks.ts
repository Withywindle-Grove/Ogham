// Ticks as the database sends them, for tests that count the campaign store's reads (#736, #809, #810). The stand-in
// database's ticks carry no number, so every tick reads again. Here each carries the campaign's tick number (the
// stand-in's count of the campaign's log lines, as its read functions answer with), so a tick an answer already covers
// reads nothing, as on the real database. Call it before the screen opens; it lasts as long as the world. It mirrors
// what the database tests check: each change moves the campaign's tick on
// (`supabase/tests/perf-723-campaign-ticks.test.ts`), and a read function's answer carries the tick it was read at
// (`supabase/tests/perf-723-scene-for-players.test.ts`).
import type { FakeWorld } from './fakeDb.ts';

type Channel = { on: (kind: string, options: { table?: string }, told: (payload?: unknown) => void) => Channel };

/** Numbers each `campaign_ticks` tick of `campaignId` in `world` with the campaign's count of log lines. */
export function numberedTicks(world: FakeWorld, campaignId: string): void {
  // The stand-in's `Db` type hides `channel`'s builder behind Supabase's own generic types; only `channel` and `on` are
  // wrapped here, so the narrow shape above is all this needs.
  const live = world.db as unknown as { channel: (name: string) => Channel };
  const channel = live.channel.bind(live);
  live.channel = (name: string) => {
    const made = channel(name);
    const on = made.on.bind(made);
    made.on = (kind, options, told) =>
      on(kind, options, options.table !== 'campaign_ticks' ? told : () => told({ new: { campaign_id: campaignId, user_id: null, tick: world.tables.events.filter((e) => e.campaign_id === campaignId).length } }));
    return made;
  };
}
