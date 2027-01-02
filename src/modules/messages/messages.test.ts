// Messaging (M5b g4), pure:
//   a row becomes a message (its picture, if any, as one object);
//   the unread count counts only what was sent to this person and not read yet (the GM's own messages never count
//   for the GM, a player's own never for the player);
//   opening a thread marks the plain unread ones read, never a disappearing one (that waits for Close);
//   the GM's list has one thread per character in play, the newest-written first, then by name;
//   the list's line is the text's first words, or the picture's name.
import { describe, expect, it } from 'vitest';
import { createRegistry, type CurrentUser } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { bySam, event, gmReads, playerReads } from '../../testing/logRecordParts.ts';
import { registerMessages } from './index.ts';
import { messageLine, threadsByCharacter, toMarkRead, toMessage, unreadCount, type Message } from './messages.ts';

const gm: CurrentUser = { id: 'u-gm', roles: { c: 'gm' } };
const tam: CurrentUser = { id: 'u-tam', roles: { c: 'player' } };

const msg = (id: string, over: Partial<Message> = {}): Message => ({
  id,
  campaignId: 'c',
  actorId: 'wren',
  playerUserId: 'u-tam',
  fromGm: true,
  senderUserId: 'u-gm',
  body: `Text ${id}`,
  attachment: null,
  disappears: false,
  readAt: null,
  sentAt: `2026-11-01T10:00:0${id.length}Z`,
  ...over,
});

describe('messages', () => {
  it('a row becomes a message, its picture as one object or null', () => {
    const row = { id: 'm', campaign_id: 'c', actor_id: 'wren', player_user_id: 'u-tam', from_gm: true, sender_user_id: 'u-gm', body: 'Look up.', disappears: true, read_at: null, created_at: 't' };
    expect(toMessage(row)).toMatchObject({ id: 'm', fromGm: true, body: 'Look up.', disappears: true, readAt: null, attachment: null });
    expect(toMessage({ ...row, attachment_name: 'ledger.jpg', attachment_type: 'image/jpeg', attachment_size: 1200 }).attachment).toEqual({ name: 'ledger.jpg', type: 'image/jpeg', size: 1200 });
  });

  it('the unread count is what was sent to me and not read: the GM counts players’ messages, a player the GM’s', () => {
    const messages = [msg('a'), msg('bb', { readAt: 't' }), msg('ccc', { fromGm: false, senderUserId: 'u-tam' }), msg('dddd', { fromGm: false, senderUserId: 'u-tam', readAt: 't' })];
    expect(unreadCount(messages, tam)).toBe(1);
    expect(unreadCount(messages, gm)).toBe(1);
    expect(unreadCount(messages, { id: 'u-sol', roles: { c: 'player' } })).toBe(0);
  });

  it('opening the thread marks the plain unread ones read, never a disappearing one', () => {
    const messages = [msg('a'), msg('bb', { disappears: true }), msg('ccc', { readAt: 't' }), msg('dddd', { fromGm: false })];
    expect(toMarkRead(messages, tam)).toEqual(['a']);
    expect(toMarkRead(messages, gm)).toEqual(['dddd']);
  });

  it('the GM’s list has one thread per character, the newest-written first, then by name, each with its unread count', () => {
    const characters = [
      { id: 'wren', name: 'Wren', ownerUserId: 'u-tam' },
      { id: 'oswy', name: 'Oswy', ownerUserId: 'u-lea' },
      { id: 'haeth', name: 'Brother Haeth', ownerUserId: 'u-sol' },
    ];
    const messages = [msg('a'), msg('bb', { actorId: 'oswy', playerUserId: 'u-lea', fromGm: false, senderUserId: 'u-lea' }), msg('ccc', { fromGm: false, senderUserId: 'u-tam' })];
    const threads = threadsByCharacter(messages, characters, gm);
    expect(threads.map((t) => [t.character.name, t.messages.length, t.unread, t.latest?.id ?? null])).toEqual([
      ['Wren', 2, 1, 'ccc'],
      ['Oswy', 1, 1, 'bb'],
      ['Brother Haeth', 0, 0, null],
    ]);
  });

  it('the line is the text’s first words, or the picture’s name', () => {
    expect(messageLine(msg('a', { body: 'You alone notice the lectern has been moved.' }), 20)).toBe('You alone notice th…');
    expect(messageLine(msg('a', { body: '', attachment: { name: 'Torn page', type: 'image/png', size: 9 } }))).toBe('📎 Torn page');
  });
});

// The messages module's log lines (spec log-words-trial, LW3; arch1-6): message.send, message.read and the older
// message.close read word for word as describeEntry's cases did, now through the module's registration.
describe('the messages module’s log lines', () => {
  const registry = createRegistry();
  registerMessages(registry);
  const say = (names: LogNames, ...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);
  const withMessages: LogNames = { ...playerReads, messages: new Map([['msg-1', 'Bring the lantern.']]) };
  const written = (id: string, after: Record<string, unknown>, more: Partial<LogEvent> = {}) => event('message.send', 'messages', id, null, after, more);

  // Purpose: the moved Send test from src/core/events.test.ts, checking the same things through the module.
  it("the GM's Send line keeps the text and says who and how; a player's line is the short one", () => {
    const sent = (burn: boolean) => event('message.send', 'gm_messages', 'msg-1', null, { body: 'Bring the lantern.', everyone: true, burn, keep: false });
    expect(say(withMessages, sent(true))).toBe('Priya sent everyone (burn after reading): “Bring the lantern.”');
    expect(say(withMessages, sent(false))).toBe('Priya sent everyone: “Bring the lantern.”');
    const mine = event('message.send', 'message_recipients', 'rec-1', null, { message_id: 'msg-1', user_id: 'user-sam' });
    expect(say(withMessages, mine)).toBe('The GM sent you a message: “Bring the lantern.”');
  });

  // Purpose (#1103): a message that ends in a full stop gets no second one, also with a space after it; one that ends
  // in anything else, or is followed by a picture, keeps the line's own.
  it('one full stop after a message', () => {
    const wrote = (body: string, more: Record<string, unknown> = {}) => say(gmReads, written('m-1', { from_gm: true, actor_id: 'actor-wren', body, disappears: false, ...more }));
    expect(wrote('Meet me at the mill.')).toBe('You wrote to Wren: “Meet me at the mill.”');
    expect(wrote('Meet me at the mill. ')).toBe('You wrote to Wren: “Meet me at the mill. ”');
    expect(wrote('Meet me at the mill')).toBe('You wrote to Wren: “Meet me at the mill”.');
    expect(wrote('Meet me at the mill.', { attachment_name: 'Map' })).toBe('You wrote to Wren: “Meet me at the mill.” and a picture (Map).');
  });

  // Purpose: a player's message names the GM as whom it went to.
  it('a player’s line to the GM', () => {
    expect(say(gmReads, written('m-1', { from_gm: false, actor_id: 'actor-wren', body: 'Is the mill safe?', disappears: false }, bySam))).toBe('Sam wrote to the GM: “Is the mill safe?”.');
  });

  // Purpose: the GM's line names every character written to, says when it disappears, and names a picture.
  it('the GM’s line to named characters, disappearing, with a picture', () => {
    const to = (id: string, actor: string) => written(id, { from_gm: true, actor_id: actor, body: 'Look up.', disappears: true, attachment_name: 'Torn page' });
    expect(say(gmReads, to('m-1', 'actor-wren'), to('m-2', 'actor-moss'))).toBe('You wrote to Wren, Moss (disappears once read): “Look up.” and a picture (Torn page).');
    expect(say(playerReads, written('m-3', { from_gm: true, actor_id: 'actor-gone', body: '', disappears: false, attachment_name: 'Map' }))).toBe('Priya wrote to a character: a picture (Map).');
  });

  // Purpose: a send to some characters counts them, and says when it is kept in Handouts.
  it('the GM’s send to a count of characters, kept in Handouts', () => {
    const sent = event('message.send', 'gm_messages', 'msg-2', null, { body: 'Dawn.', everyone: false, burn: false, keep: true });
    const recipient = (id: string) => event('message.send', 'message_recipients', id, null, { message_id: 'msg-2', user_id: 'user-sam' });
    expect(say(gmReads, sent, recipient('r-1'))).toBe('You sent 1 character (kept in Handouts): “Dawn.”');
    expect(say(gmReads, sent, recipient('r-1'), recipient('r-2'))).toBe('You sent 2 characters (kept in Handouts): “Dawn.”');
  });

  // Purpose: the reader's own line leaves out a text it does not know.
  it('the reader’s own line without a text it knows', () => {
    expect(say(playerReads, event('message.send', 'message_recipients', 'rec-9', null, { message_id: 'msg-9', user_id: 'user-sam' }))).toBe('The GM sent you a message.');
  });

  // Purpose: reading, and the older closing kind no command writes now, keep their short lines.
  it('reading a message, and closing one (an older kind)', () => {
    expect(say(gmReads, event('message.read', 'messages', 'm-1', { read_at: null }, { read_at: 't' }, bySam))).toBe('Sam read a message.');
    expect(say(gmReads, event('message.close', 'message_recipients', 'r-1', { closed_at: null }, { closed_at: 't' }, bySam))).toBe('Sam read a message from the GM.');
    expect(registry.has('message.close')).toBe(false);
  });
});
