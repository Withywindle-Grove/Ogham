// The device copy's format number and the shapes it stands for (#1987; docs/specs/device-copy.md). A slice whose reader
// gives a `kept` is stored as the database sent it and made again by today's code; one without is stored finished, so
// a copy from an older app is shown as that app made it. Purposes, in plain words:
//   1. The number stands beside the shape of every slice stored finished: a changed shape fails here until COPY_FORMAT
//      is raised (which clears each device's copy once) and the shape below is brought up to date with it.
//   2. The GM's Scene is stored as sent: made again from the copy it is the same Scene, and an answer from before a
//      light had its later fields still draws.
// Invented names only.
import { describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { lightItemTitle } from '../modules/expedition/lightPlay.ts';
import { readGmClock } from '../modules/expedition/play.ts';
import { readSceneForGm } from '../modules/expedition/sceneForGm.ts';
import { readTurnActions } from '../modules/expedition/turnActions.ts';
import { readPackForPlayers } from '../modules/inventory/packForPlayers.ts';
import { COPY_FORMAT } from './storeCopyDexie.ts';

/** A database that gives every read this answer. */
function answering(data: unknown): Db {
  const query: Record<string, unknown> = { then: (done: (answer: unknown) => unknown) => Promise.resolve({ data, error: null }).then(done) };
  for (const step of ['select', 'eq', 'is', 'order', 'maybeSingle']) query[step] = () => query;
  return { from: () => query, rpc: async () => ({ data, error: null }) } as unknown as Db;
}

/** A value's shape: its fields, a map's and a list's first value, down to the plain values. */
function shapeOf(value: unknown): unknown {
  if (value instanceof Map) return { map: shapeOf([...value.values()][0]) };
  if (Array.isArray(value)) return [shapeOf(value[0])];
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => [key, shapeOf(v)]));
  return typeof value;
}

const valueOf = async (read: Promise<{ value: unknown; kept?: unknown } | 'refused' | null>) => {
  const answer = await read;
  if (!answer || answer === 'refused') throw new Error('The read gave no value.');
  expect(answer.kept).toBeUndefined();
  return answer.value;
};

describe("the device copy's format number", () => {
  // Purpose 1.
  it('stands beside the shape of every slice stored finished: raise COPY_FORMAT when one changes', async () => {
    const pack = { role: 'player', tick: 3, parts: { treasure_switches: [{ id: 'wren', carrying_treasure: true }], purses: [{ actor_id: 'wren', location_id: null, coins: { heron: 4 } }, { actor_id: null, location_id: 'stash', coins: { heron: 9 } }] } };
    const clock = { id: 'clock', campaign_id: 'camp-reed', seconds: 600, version: 2 };
    const line = { id: 'turn', actor_id: 'wren', group_number: 1, clock_seconds: 600, place_id: 'jetty', action_id: 'other', action_name: 'Something else', words: 'Listens', closed: null, undone: false, created_by: 'kit' };
    const shapes = {
      pack_for_players: shapeOf(await valueOf(readPackForPlayers(answering(pack), 'camp-reed'))),
      gm_clock: shapeOf(await valueOf(readGmClock(answering(clock), 'camp-reed'))),
      turn_actions: shapeOf(await valueOf(readTurnActions(answering([line]), 'camp-reed'))),
    };
    expect({ COPY_FORMAT, shapes }, 'A slice stored finished has a new shape: raise COPY_FORMAT (storeCopyDexie.ts), then bring this shape up to date.').toEqual({
      COPY_FORMAT: 2,
      shapes: {
        pack_for_players: { purses: { map: { heron: 'number' } }, role: 'string', stashCoins: { map: { heron: 'number' } }, treasure: { map: 'boolean' } },
        gm_clock: { clock: { campaignId: 'string', id: 'string', seconds: 'number', version: 'number' } },
        turn_actions: [{ actionId: 'string', actionName: 'string', actorId: 'string', clockSeconds: 'number', group: 'number', id: 'string', placeId: 'string', setBy: 'string', words: 'string' }],
      },
    });
  });

  // Purpose 2.
  it("keeps the GM's Scene as sent, and makes it again from an answer without a light's later fields", async () => {
    const answer = {
      tick: 7,
      campaign: { id: 'camp-reed', mode: 'adventure' },
      parts: {
        scene_time: { clock: { id: 'clock', campaign_id: 'camp-reed', seconds: 3000, version: 1 } },
        actor_names: [{ id: 'wren', name: 'Wren' }],
        character_lights: [{ actor_id: 'wren', campaign_id: 'camp-reed', name: 'Torch', type_id: 'torch', lit_at: 0, burn_seconds: 3600 }],
      },
    };
    const read = await readSceneForGm(answering(answer), 'camp-reed');
    if (!read || read === 'refused') throw new Error('The read gave no value.');
    // As IndexedDB keeps it: a copy of plain values.
    const kept = structuredClone(read.kept);
    expect(kept).toEqual(answer);
    const again = readSceneForGm.fromKept(kept);
    expect(again).toEqual(read.value);
    const light = again!.place.time!.lights[0]!;
    expect(lightItemTitle(light.who, light.lightName, 'next', light.spell)).toBe('Torch: Wren’s goes out next turn');
    expect(readSceneForGm.fromKept(null)).toBeNull();
  });
});
