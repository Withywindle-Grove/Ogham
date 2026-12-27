// A line of the log and the tick of the same change reach a device with the same time (#2328): that is how a player's
// device knows that every change it heard is explained, so what the GM hides (a tick with no line) is never held back
// (src/core/heardChanges.ts). What a device is sent, live, on a local stack or the TEST project; invented names.
//   Purpose:
//   1. A player changes their hit points by the app's command: another player's device is sent the tick and the line,
//      both with the same time, and the line holds the columns, the target and the request the app's rule reads.
//   2. A change with no line for that device (the GM's secret about a character) sends a tick with a time that no line
//      has.
//   3. By the app's own rule, the first is explained and the two together are not.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { othersMayWait } from '../../src/app/othersChanges.ts';
import { runCommand }from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { HeardChanges } from '../../src/core/heardChanges.ts';
import type { Db } from '../../src/core/supabase.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

type Row = Record<string, unknown>;
const SLOW = { timeout: 40_000, interval: 300 };
let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a change's tick and its line, on another player's device", () => {
  it('carry the same time, and a hidden change a time no line has', async () => {
    const c = world.campaignId;
    const ticks: { tick: number; at: string }[] = [];
    const lines: { row: Row; at: string }[] = [];
    const channel = world.playerB.db.channel(`times-${crypto.randomUUID()}`);
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_ticks', filter: `campaign_id=eq.${c}` }, (payload) => ticks.push({ tick: Number((payload.new as Row).tick), at: payload.commit_timestamp }));
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter: `campaign_id=eq.${c}` }, (payload) => lines.push({ row: payload.new as Row, at: payload.commit_timestamp }));
    await new Promise<void>((resolve, reject) => {
      channel.subscribe((status, error) => {
        if (status === 'SUBSCRIBED') resolve();
        else if (status !== 'CLOSED') reject(error ?? new Error(status));
      });
    });
    try {
      // A channel says it is in a moment before its changes are sent: small changes until one is heard on both.
      await vi.waitFor(async () => {
        must(await world.admin.from('companies').insert({ campaign_id: c, name: `The Reed Lantern ${crypto.randomUUID().slice(0, 4)}` }).select('id'));
        expect(ticks.length).toBeGreaterThan(0);
        expect(lines.length).toBeGreaterThan(0);
      }, SLOW);
      const lastTick = async () => Number((must(await world.admin.from('campaign_ticks').select('tick').eq('campaign_id', c).is('user_id', null).single()) as Row).tick);
      const start = await lastTick();
      await vi.waitFor(() => expect(ticks.some(({ tick }) => tick === start)).toBe(true), SLOW);

      // Purpose 1.
      const db = world.playerA.db as unknown as Db;
      const actor = must(await world.admin.from('actors').select('id, hp_current').eq('campaign_id', c).eq('owner_user_id', world.playerA.id).eq('approval', 'approved').limit(1).single()) as { id: string; hp_current: number };
      const changed = await runCommand(createAppRegistry(), db, (await loadCurrentUser(db))!, setHp, { character: { id: actor.id, campaignId: c, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false }, hpCurrent: actor.hp_current - 1 });
      expect(changed).toMatchObject({ ok: true });
      await vi.waitFor(() => {
        expect(ticks.some(({ tick }) => tick === start + 1)).toBe(true);
        expect(lines.some(({ row }) => row.type === 'character.setHp')).toBe(true);
      }, SLOW);
      const tick = ticks.find((t) => t.tick === start + 1)!;
      const line = lines.find(({ row }) => row.type === 'character.setHp')!;
      expect(line.at).toBe(tick.at);
      expect(tick.at).toBeTruthy();
      expect(line.row).toMatchObject({ target_table: 'actors', target_id: actor.id, request_id: expect.any(String) as string });
      // No other column: one more would be read at once.
      expect(line.row.before).toEqual({ hp_current: actor.hp_current });
      expect(line.row.after).toEqual({ hp_current: actor.hp_current - 1 });
      // The app's own rule, on the row as it was sent, for the other player and for its owner.
      const scene = { shared: { inventory: null, carriers: [{ actorId: actor.id, ownerUserId: world.playerA.id }], host: { characters: [] } } };
      const change = { targetTable: 'actors', targetId: actor.id, type: String(line.row.type), before: line.row.before as Row, after: line.row.after as Row };
      expect(othersMayWait(world.playerB.id)(change, scene)).toBe(true);
      expect(othersMayWait(world.playerA.id)(change, scene)).toBe(false);

      // Purpose 2.
      must(await world.admin.from('actor_secrets').upsert({ actor_id: actor.id, gm_notes: 'Owes the ferryman a favour.' } as never, { onConflict: 'actor_id' }).select());
      await vi.waitFor(() => expect(ticks.some((t) => t.tick === start + 2)).toBe(true), SLOW);
      await new Promise((done) => setTimeout(done, 1500));
      const hidden = ticks.find((t) => t.tick === start + 2)!;
      expect(lines.some(({ at }) => at === hidden.at)).toBe(false);

      // Purpose 3.
      const heard = new HeardChanges();
      for (const t of ticks) heard.tick(t.tick, t.at);
      for (const l of lines) heard.line({ id: String(l.row.id), requestId: l.row.request_id as string, committedAt: l.at });
      expect(heard.explained(start, start + 1, () => true)).toBe(true);
      expect(heard.explained(start, start + 2, () => true)).toBe(false);
    } finally {
      await world.playerB.db.removeChannel(channel);
    }
  }, 180_000);
});
