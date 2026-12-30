// The newest messages reach the screen in a long campaign (ticket #2004; migration
// …_audit_17_newest_messages.sql). A local database; invented words. What it checks, in plain words:
//   * past 500 messages, a player's one Scene read holds the newest 500, oldest first, and any older unread one; the
//     oldest read ones are left out;
//   * the Messages screen's own read (loadMessages) gives the same messages in the same order, to the player and to the GM;
//   * another player's messages never come, however many there are.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadMessages } from '../../src/modules/messages/messages.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let ashId = '';

const at = (n: number) => new Date(Date.UTC(2026, 10, 1, 10, 0, n)).toISOString();

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  // The world's own messages, if it has any, are not this file's.
  await world.admin.from('messages').delete().eq('campaign_id', campaignId);
  const ash = must(await world.admin.from('actors').select('id').eq('campaign_id', campaignId).eq('owner_user_id', world.playerB.id).eq('kind', 'pc').limit(1))[0]!;
  ashId = ash.id as string;
  const row = (n: number, to: 'wren' | 'ash' = 'wren') => ({
    campaign_id: campaignId,
    actor_id: to === 'wren' ? world.wrenId : ashId,
    player_user_id: to === 'wren' ? world.playerA.id : world.playerB.id,
    from_gm: true,
    sender_user_id: world.gm.id,
    body: `${to} ${n}`,
    disappears: false,
    created_at: at(n),
  });
  // Wren: 503 messages, numbers 2 and 503 unread. Ash: one, unread, newer than them all.
  must(await world.admin.from('messages').insert([...Array.from({ length: 503 }, (_, i) => row(i + 1)), row(900, 'ash')]).select('id'));
  // A new message is always unread (the database's rule), so the read ones are marked after.
  must(await world.admin.from('messages').update({ read_at: at(1000) }).eq('campaign_id', campaignId).not('body', 'in', '("wren 2","wren 503","ash 900")').select('id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const sceneBodies = async (person: Person) => {
  const answer = must(await person.db.rpc('scene_for_players', { campaign: campaignId })) as { parts: { messages: { body: string }[] } };
  return answer.parts.messages.map((m) => m.body);
};
const readBodies = async (person: Person) => (await loadMessages(person.db as unknown as Db, campaignId))!.map((m) => m.body);
const wren = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `wren ${from + i}`);

describe('past 500 messages (#2004)', () => {
  // Purpose: the player's Scene read holds the newest 500, oldest first, with the older unread one before them, and
  // nothing of the other player's; the other player's read holds their own alone.
  it('the Scene read holds the newest ones and an older unread one', async () => {
    expect(await sceneBodies(world.playerA)).toEqual(['wren 2', ...wren(4, 503)]);
    expect(await sceneBodies(world.playerB)).toEqual(['ash 900']);
  });

  // Purpose: the Messages screen's read gives the player the same messages in the same order; the GM, who reads both
  // threads, gets the newest 500 of the two and the older unread one.
  it('the Messages screen reads the same', async () => {
    expect(await readBodies(world.playerA)).toEqual(['wren 2', ...wren(4, 503)]);
    expect(await readBodies(world.gm)).toEqual(['wren 2', ...wren(5, 503), 'ash 900']);
  });
});
