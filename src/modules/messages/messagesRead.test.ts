// Which messages a read brings, against the stand-in database (#2004; the real one: supabase/tests/audit-17-newest-messages.test.ts).
//   * up to 500 messages, all of them, oldest first;
//   * past 500, the newest 500, oldest first: the newest is there, the oldest read one is not;
//   * an unread message older than those 500 comes too, first in order, and counts;
//   * the reader's own unopened ones never crowd it out;
//   * the player's one Scene read brings the same messages.
import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadMessages, MESSAGES_READ, unreadCount } from './messages.ts';

const at = (n: number) => new Date(Date.UTC(2026, 10, 1, 10, 0, n)).toISOString();

/** A campaign with `count` messages between the GM and one player, all read but those named; the newest is `message-<count>`. */
function setup(count: number, unread: number[] = [], fromPlayer: (n: number) => boolean = () => false) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Lantern Warrens', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  // Stored out of order, so the order comes from the read.
  for (let n = count; n >= 1; n--) {
    fake.tables.messages.push({
      id: `message-${n}`, campaign_id: camp, actor_id: wren, player_user_id: playerId, from_gm: !fromPlayer(n), sender_user_id: fromPlayer(n) ? playerId : gmId, body: `Word ${n}`,
      attachment_name: null, attachment_type: null, attachment_size: null, disappears: false, read_at: unread.includes(n) ? null : at(n + 1), undone: false, created_at: at(n),
    });
  }
  fake.signInAs(playerId);
  const player: CurrentUser = { id: playerId, roles: { [camp]: 'player' } };
  const read = async () => (await loadMessages(fake.db as unknown as Db, camp))!;
  const scene = async () => {
    const { data } = await fake.db.rpc('scene_for_players', { campaign: camp });
    return ((data as { parts: { messages: { id: string }[] } }).parts.messages ?? []).map((m) => m.id);
  };
  return { player, read, scene };
}
const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `message-${from + i}`);

describe('the messages a read brings (#2004)', () => {
  // Purpose: with no more messages than one read brings, all come, oldest first.
  it('brings them all, oldest first, up to 500', async () => {
    const w = setup(MESSAGES_READ);
    expect((await w.read()).map((m) => m.id)).toEqual(ids(1, 500));
    expect(await w.scene()).toEqual(ids(1, 500));
  });

  // Purpose: with 501, the newest is there and counts, and the oldest is not; still oldest first.
  it('brings the newest 500 past that, oldest first', async () => {
    const w = setup(501, [501]);
    const read = await w.read();
    expect(read.map((m) => m.id)).toEqual(ids(2, 501));
    expect(unreadCount(read, w.player)).toBe(1);
    expect(await w.scene()).toEqual(ids(2, 501));
  });

  // Purpose: an unread message from before the newest 500 still comes, in its place, and still counts; one inside them
  // comes once.
  it('brings an older unread one too', async () => {
    const w = setup(503, [2, 400]);
    const read = await w.read();
    expect(read.map((m) => m.id)).toEqual(['message-2', ...ids(4, 503)]);
    expect(unreadCount(read, w.player)).toBe(2);
    expect(await w.scene()).toEqual(['message-2', ...ids(4, 503)]);
  });

  // Purpose: a person's own messages the other side has not opened never crowd out an older one they have not read.
  it("brings an older unread one past 500 unread ones of the reader's own", async () => {
    const w = setup(1001, Array.from({ length: 501 }, (_, i) => i + 1),(n) => n > 1 && n <= 501);
    const read = await w.read();
    expect(read.map((m) => m.id)).toEqual(ids(1, 1001));
    expect(unreadCount(read, w.player)).toBe(1);
    expect(await w.scene()).toEqual(ids(1, 1001));
  });
});
