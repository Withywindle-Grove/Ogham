// The GM's timer on a player's open Scene (#1687; migration …_m9_1687_timer_live.sql): the live message a device gets of
// `campaign_timers`, heard as the app hears it. A local stack or the TEST project; invented names.
//   Purpose:
//   1. A change of the timer reaches a player, and the message holds numbers and times alone: no word, no vote and no
//      person. Hard rule 5: a column added to the table later fails here until someone has looked at it.
//   2. Someone outside the campaign hears no change.
//   3. A pause of a vote, of any group's, sends no change of the timer, not even the first one in a campaign that never
//      had a timer: a player's device reads nothing for it.
//   4. A deleted row's message, which goes past the read rule, holds the row's id alone.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { goOnTimer, pauseTimer, startTimer, stopTimer } from '../../src/modules/expedition/timers.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
interface Heard {
  eventType: string;
  new: Row;
  old: Row;
}

let world: World;
let c = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function byGm<I, T, O>(command: Command<I, T, O>, input: I) {
  const user = await loadCurrentUser(asDb(world.gm));
  expect(await runCommand(registry, asDb(world.gm), user!, command, input)).toMatchObject({ ok: true });
}
const mark = async (minutes: number) => must(await world.admin.from('campaign_timers').update({ minutes }).eq('campaign_id', c).select('id'));
const SLOW = { timeout: 40_000, interval: 500 };

/** What this person's device is sent of the timer's row, from the moment it is sent anything. */
async function listen(person: Person, filter = true): Promise<{ heard: Heard[]; stop: () => Promise<unknown> }> {
  const heard: Heard[] = [];
  const channel = person.db
    .channel(`timer-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_timers', ...(filter ? { filter: `campaign_id=eq.${c}` } : {}) }, (payload) => heard.push(payload as unknown as Heard));
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') resolve();
      else if (status !== 'CLOSED') reject(error ?? new Error(status));
    });
  });
  return { heard, stop: () => person.db.removeChannel(channel) };
}

/** A channel says it is in a moment before its changes are sent: small changes until this one hears them. */
async function listening(person: Person, filter = true) {
  const ear = await listen(person, filter);
  let minutes = 10;
  await vi.waitFor(async () => {
    minutes = minutes === 10 ? 11 : 10;
    await mark(minutes);
    expect(ear.heard.length).toBeGreaterThan(0);
  }, SLOW);
  return ear;
}
/** The change that says all before it has come. */
async function settled(heard: Heard[], minutes: number) {
  await mark(minutes);
  await vi.waitFor(() => expect(heard.at(-1)?.new.minutes).toBe(minutes), SLOW);
}

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
}, 120_000);

beforeEach(async () => {
  for (const table of ['scene_votes', 'campaign_timers']) must(await world.admin.from(table).delete().eq('campaign_id', c).select('id'));
  must(await world.admin.from('campaign_timers').insert({ campaign_id: c }).select('id'));
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the live message of the GM's timer", () => {
  it('reaches a player with numbers and times alone, and nobody outside the campaign', async () => {
    const player = await listening(world.playerA);
    const outsider = await listen(world.outsider);
    try {
      await byGm(startTimer, { campaignId: c, minutes: 5 });
      await byGm(pauseTimer, { campaignId: c, vote: null });
      await byGm(goOnTimer, { campaignId: c, vote: null });
      await byGm(stopTimer, { campaignId: c });
      await settled(player.heard, 21);
      const states = player.heard.map(({ new: row }) => (row.paused_seconds !== null ? 'paused' : row.ends_at !== null ? 'running' : 'none'));
      expect(states.join(' ')).toMatch(/running paused running none none$/);
      for (const { new: row } of player.heard) {
        expect(Object.keys(row).sort()).toEqual(['campaign_id', 'created_at', 'ends_at', 'id', 'minutes', 'paused_seconds', 'updated_at', 'vote_minutes']);
      }
      expect(outsider.heard).toEqual([]);
    } finally {
      await Promise.all([player.stop(), outsider.stop()]);
    }
  }, 90_000);

  it("says nothing at a pause of a vote, whichever group's", async () => {
    const votes = must(
      await world.admin
        .from('scene_votes')
        .insert([1, 2].map((group_number) => ({ campaign_id: c, called_by: world.playerB.id, group_number, ends_at: new Date(Date.now() + 180_000).toISOString() })))
        .select('id'),
    ) as { id: string }[];
    const { heard, stop } = await listening(world.playerA);
    try {
      await settled(heard, 21);
      // A campaign that never had a timer has no row: the first pause makes it. The app hears changes alone.
      must(await world.admin.from('campaign_timers').delete().eq('campaign_id', c).select('id'));
      const before = heard.length;
      for (const { id } of votes) {
        await byGm(pauseTimer, { campaignId: c, vote: { id, campaignId: c } });
        await byGm(goOnTimer, { campaignId: c, vote: { id, campaignId: c } });
      }
      await settled(heard, 22);
      const changes = heard.slice(before).filter((change) => change.eventType === 'UPDATE');
      expect(changes.length, 'the last small change alone').toBe(1);
    } finally {
      await stop();
    }
  }, 90_000);

  it("holds a deleted row's id alone, for a device that listens to every campaign too", async () => {
    const { heard, stop } = await listening(world.playerA, false);
    try {
      const [gone] = must(await world.admin.from('campaign_timers').delete().eq('campaign_id', c).select('id')) as { id: string }[];
      await vi.waitFor(() => expect(heard.at(-1)?.eventType).toBe('DELETE'), SLOW);
      expect(heard.at(-1)).toMatchObject({ new: {}, old: { id: gone!.id } });
      expect(Object.keys(heard.at(-1)!.old)).toEqual(['id']);
    } finally {
      await stop();
    }
  }, 90_000);
});
