// The P1 test character's `timed` head (pp-16, #629; frames 64-C1, C2, C4, C5, C7 of
// docs/design/mockups/december/64-player-pack-loop-sitting-a.html): three conditions with a length of their own, and
// three statuses from them: "1 turn left" of five (a roll of 5), "2 days left" of four (by the caster's level, 4) and
// until the next rest. With `as=gm`, + Status offers the conditions, Mire-sleep asking the caster's level (64-C4).
// The ends (pp-16, #630; frames 64-C3, C6): `window.__timedEnds('one' | 'several')`, the GM's clock moving on a turn
// while the page is open (layoutHarness.tsx sets it up).
// Every name and number is invented (hard rule 2). Read by src/testing/layoutP1Character.ts and layoutHarness.tsx.
import type { FakeWorld } from './fakeDb.ts';

const TURN = 600;
const DAY = 24 * 3600;
/** The P1 campaign's clock (two turns in, as layoutP1Character.ts sets it). */
const NOW = 2 * TURN;

/** The three conditions, added to the P1 pack for the timed head only. */
export const TIMED_CONDITIONS = [
  { id: 'reed-sneeze', name: 'Reed-pollen sneeze', icon: 'drop', tone: 'harm', notes: 'Can’t keep quiet.', duration: { roll: '1d6', unit: 'turn' } },
  { id: 'mire-sleep', name: 'Mire-sleep', icon: 'bed', tone: 'harm', notes: 'Drowsy and slow: −1 to hit, and you wake last.', duration: { formula: 'level', unit: 'day' } },
  { id: 'lamp-dazzle', name: 'Lamp-dazzle', icon: 'eye-half', tone: 'harm', notes: 'Spots before the eyes.', duration: { value: 1, unit: 'rest' } },
  // The ask's messy data: a long name, a level and then a roll (no status on: it shows only in + Status).
  { id: 'long-sleep', name: 'The long-drowned lantern-bearer’s mire-sleep of the Seventh Sluice', icon: 'bed', tone: 'harm', notes: 'Sleeps where they stand.', duration: { formula: 'level d4', unit: 'turn' } },
];

/** Puts the three statuses on, through the P1 file's own `status` maker (its id, condition, name and extra columns). */
export function addTimedStatuses(status: (id: string, conditionId: string, name: string, extra: Record<string, unknown>) => unknown): void {
  status('status-p1-sneeze', 'reed-sneeze', 'Reed-pollen sneeze', { ends_at: NOW + TURN, total_seconds: 5 * TURN, unit: 'turn', length_figures: { roll: 5 } });
  status('status-p1-mire', 'mire-sleep', 'Mire-sleep', { ends_at: NOW + 2 * DAY, total_seconds: 4 * DAY, unit: 'day', length_figures: { level: 4 } });
  status('status-p1-dazzle', 'lamp-dazzle', 'Lamp-dazzle', { until_rest: true });
}

/**
 * 64-C3, C6: `window.__timedEnds('one')` moves the GM's clock on one turn, as his Advance by… does, so Reed-pollen
 * sneeze runs out (the database ends it with the move); `'several'` first brings Mire-sleep's end into that turn too,
 * so two end in one move. The storm lantern keeps 3 of its turns, so no burnout toast comes with it. `back` signs the
 * page's own person in again.
 */
export function exposeTimedEnds(world: FakeWorld, gm: string, back: () => void): void {
  (window as unknown as { __timedEnds: (which: 'one' | 'several') => Promise<string> }).__timedEnds = async (which) => {
    const [{ runCommand }, { createAppRegistry }, { advanceTimeBy }] = await Promise.all([
      import('../core/commands.ts'),
      import('../app/commandRegistry.ts'),
      import('../modules/expedition/play.ts'),
    ]);
    const mire = world.tables.character_statuses.find((s) => s.id === 'status-p1-mire')!;
    if (which === 'several') mire.ends_at = NOW + TURN;
    const campaignId = String(mire.campaign_id);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaignId)!;
    world.signInAs(gm);
    const moved = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaignId]: 'gm' } }, advanceTimeBy, {
      campaignId,
      clock: { id: String(clock.id), campaignId, seconds: Number(clock.seconds), version: Number(clock.version) },
      seconds: TURN,
    });
    back();
    return moved.ok ? 'ok' : moved.message;
  };
}

/**
 * The P1 heads `one` (one status, Lantern-blessed) and `twolong` (two with long names), #878, fix round 4b: an upright
 * tablet's head draws bare circles at every count.
 */
export function addFewStatuses(head: 'one' | 'twolong', status: (id: string, conditionId: string, name: string, extra: Record<string, unknown>) => unknown): void {
  if (head === 'one') {
    status('status-p1-blessed', 'lantern-blessed', 'Lantern-blessed', {});
    return;
  }
  status('status-p1-song', 'heartened', 'Heartened by the long beacon song', { ends_at: 999 * TURN, total_seconds: 999 * TURN, unit: 'turn' });
  status('status-p1-mist', 'mist-dazed', 'Mist-dazed by the drowned lantern lights of the causeway', { ends_at: 4 * TURN, total_seconds: 5 * TURN, unit: 'turn' });
}
