// Messages between the GM and a player for the layout checks (#2507), invented: `&messages=thread`, four with one
// character (the pictures of 2026-12-29); `picture`, one with a picture and one that disappears, both from the GM;
// `many`, 999 unread of a long name (the app reads and counts the newest 500); `failed`, the messages cannot be read; `two`, the player has two characters in play.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Wilhelmina Thistledown-Ashgrove of the Lantern Wardens beyond the Drowned Causeway';

export function addMessages(world: FakeWorld, flag: string, { campaign, gm, sam, wren }: { campaign: string; gm: string; sam: string; wren: string }) {
  if (flag === 'failed') return world.failTable('messages', 'Failed to fetch');
  if (flag === 'two') {
    world.addCharacter(campaign, 'Tamsin', { ownerId: sam });
    return;
  }
  const add = (n: number, fromGm: boolean, body: string, more: Record<string, unknown> = {}) => {
    const at = new Date();
    at.setHours(1, 0, n, 0);
    world.tables.messages.push({
      id: `message-layout-${n}`, campaign_id: campaign, actor_id: wren, player_user_id: sam, from_gm: fromGm, sender_user_id: fromGm ? gm : sam, body,
      attachment_name: null, attachment_type: null, attachment_size: null, disappears: false, read_at: at.toISOString(), undone: false, created_at: at.toISOString(), ...more,
    });
  };
  if (flag === 'many') {
    world.tables.actors.find((a) => a.id === wren)!.name = LONG;
    for (let n = 1; n < 1000; n++) add(n, false, n === 999 ? `${LONG} owes the ferryman 999 herons.` : `Heron ${n}.`, { read_at: null });
    return;
  }
  add(1, true, 'You know the ferryman’s ring. Your aunt wore one like it, the year the marsh took her boat.');
  add(2, false, 'Does he see that I know it?');
  if (flag === 'picture') {
    add(3, true, 'The mark on his ring.', { attachment_name: 'the-ferrymans-ring-drawn-by-lantern-light.png', attachment_type: 'image/png', attachment_size: 1200 });
    world.files.set(`message-files/${campaign}/message-layout-3`, new Blob(['ring']));
    add(4, true, 'He turns his hand over, and looks at the water.', { disappears: true, read_at: null });
    return;
  }
  add(3, true, 'He turns his hand over, and looks at the water.', { disappears: true, read_at: null });
  add(4, false, 'I ask him who sold it to him. I do not tell the others yet.', { read_at: null });
}
