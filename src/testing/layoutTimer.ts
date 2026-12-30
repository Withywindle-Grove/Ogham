// The GM's timer on the layout page (scene-build SB19; #1687; page 97, 97-G49 to 97-G52, 97-P26, 97-P27, 97-P30), a
// timer of 5 minutes:
//   &timer=running   4:12 left;
//   &timer=paused    held by the GM, 1:40 left;
//   &timer=last      19 seconds left;
//   &timer=up        its time is up;
//   &timer=refused   4:12 left, and the database refuses a pause.
import type { FakeWorld } from './fakeDb.ts';

const LEFT: Record<string, number> = { running: 252, paused: 100, last: 19, up: 0, refused: 252 };

export function addTimer(world: FakeWorld, campaign: string, flag: string): void {
  const left = LEFT[flag];
  if (left === undefined) return;
  const at = new Date().toISOString();
  const paused = flag === 'paused';
  world.tables.campaign_timers.push({
    id: 'layout-timer', campaign_id: campaign, minutes: 5, ends_at: paused ? null : new Date(Date.now() + left * 1000).toISOString(), paused_seconds: paused ? left : null, vote_minutes: 3, created_at: at, updated_at: at,
  });
  if (flag !== 'refused') return;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => {
    if (name !== 'pause_timer') return rpc(name, args);
    const answer = Promise.resolve({ data: null, error: { message: 'No timer is running.', code: 'P0001' } });
    return Object.assign(answer, { setHeader: () => answer });
  };
}
