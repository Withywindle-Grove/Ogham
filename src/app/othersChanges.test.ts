// Which lines of the log a player's Player, Pack and Magic tabs may read later (#2328). Purpose, in plain words:
//   1. Another player's hit points, bonus hit points, wield, use of one of a stack, mode, pins, ready spells, uses and
//      casts may wait.
//   2. The same change waits for nobody whose own character it is, in the Party Stash, or on a character or thing the
//      reader's last answer does not hold (it may have been hidden).
//   3. Hit points that reach 0 or less, or leave it, and any of a character with none set, are read at once.
//   4. A row that is new or gone, any other column beside the allowed ones, any other table, any command not listed
//      (a typed count is not), a line with no command or no values, and an Undo are read at once.
// Invented names only.
import { describe, expect, it } from 'vitest';
import type { LoggedChange } from '../core/events.ts';
import { othersMayWait } from './othersChanges.ts';

const carrier = (actorId: string | null, ownerUserId: string | null) => ({ actorId, ownerUserId });
const SCENE = {
  shared: {
    inventory: {
      lines: [
        { id: 'her-spear', actorId: 'moss' },
        { id: 'my-knife', actorId: 'wren' },
        { id: 'stash-rope', actorId: null },
      ],
    },
    carriers: [carrier('moss', 'ada'), carrier('wren', 'sam'), carrier('hired-hand', 'sam'), carrier('ferryman', null), carrier(null, null)],
    host: { characters: [{ id: 'wren' }] },
  },
};
const mayWait = (line: LoggedChange, scene: unknown = SCENE) => othersMayWait('sam')(line, scene);

const line = (type: string, targetTable: string, targetId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null): LoggedChange => ({ type, targetTable, targetId, before, after, requestId: 'r' });
const hp = (before: number | null, after: number | null, who = 'moss') => line('character.setHp', 'actors', who, { hp_current: before }, { hp_current: after });
const wield = (what = 'her-spear') => line('inventory.equip', 'inventory_lines', what, { equipped: false }, { equipped: true });

describe('a change of another character that may be read later (#2328)', () => {
  // Purpose 1.
  it.each([
    ['hit points', hp(7, 5)],
    ['hit points with the bonus gone', line('character.setHp', 'actors', 'moss', { hp_current: 7, bonus_hp: 3, bonus_hp_source: {}, bonus_hp_until_rest: true, bonus_hp_ends_at: 60 }, { hp_current: 5, bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null })],
    ['bonus hit points', line('character.grantBonusHp', 'actors', 'moss', { bonus_hp: null }, { bonus_hp: 4 })],
    ['a wield', wield()],
    ['one of a stack used', line('item.use', 'inventory_lines', 'her-spear', { qty: 4 }, { qty: 3 })],
    ['a mode', line('item.setMode', 'inventory_lines', 'her-spear', { mode_id: null }, { mode_id: 'thrown' })],
    ['a pin', line('inventory.pin', 'inventory_lines', 'her-spear', { pinned: false }, { pinned: true })],
    ['hidden from At hand', line('inventory.atHand', 'inventory_lines', 'her-spear', { at_hand_hidden: false }, { at_hand_hidden: true })],
    ['ready spells', line('character.prepare', 'character_play', 'moss', { prepared: [] }, { prepared: ['mire-lamp'] })],
    ['a use', line('character.useAbility', 'character_play', 'moss', { uses_spent: {} }, { uses_spent: { Quell: 1 } })],
    ['a cast', line('character.castSpell', 'character_play', 'moss', { spells_cast: {} }, { spells_cast: { '1:mire-lamp': 1 } })],
  ])('%s', (_what, change) => {
    expect(mayWait(change)).toBe(true);
  });
});

describe('a change that is read at once (#2328)', () => {
  // Purpose 2.
  it.each([
    ["the reader's own hit points", hp(7, 5, 'wren')],
    ["the reader's hired hand's", hp(7, 5, 'hired-hand')],
    ["the GM's person's", hp(7, 5, 'ferryman')],
    ['a character not in the last answer', hp(7, 5, 'stranger')],
    ["the reader's own wield", wield('my-knife')],
    ['a thing in the Party Stash', line('inventory.setQty', 'inventory_lines', 'stash-rope', { qty: 2 }, { qty: 1 })],
    ['a thing not in the last answer', wield('unseen')],
  ])('%s', (_what, change) => {
    expect(mayWait(change)).toBe(false);
  });

  // Purpose 3.
  it.each([
    [5, 0],
    [5, -2],
    [0, 3],
    [-1, 1],
    [null, 5],
    [5, null],
  ])('hit points from %s to %s', (before, after) => {
    expect(mayWait(hp(before, after))).toBe(false);
  });

  // Purpose 4.
  it.each([
    ['a new thing', line('inventory.setQty', 'inventory_lines', 'her-spear', null, { qty: 1 })],
    ["a typed count (Party XP counts everyone's treasure)", line('inventory.setQty', 'inventory_lines', 'her-spear', { qty: 4 }, { qty: 9 })],
    ['a line with no values', line('inventory.equip', 'inventory_lines', 'her-spear', {}, {})],
    ['a thing gone', line('item.use', 'inventory_lines', 'her-spear', { qty: 1 }, null)],
    ['a wield that also takes it out of a bag', line('inventory.equip', 'inventory_lines', 'her-spear', { equipped: false, container_line_id: 'bag' }, { equipped: true, container_line_id: null })],
    ['a gift', line('inventory.giveAway', 'inventory_lines', 'her-spear', { actor_id: 'moss' }, { actor_id: 'wren' })],
    ['hit points with a level', line('character.setHp', 'actors', 'moss', { hp_current: 7, level: 1 }, { hp_current: 5, level: 2 })],
    ['a status', line('character.castSpell', 'character_statuses', 'moss', {}, {})],
    ['hit points by a command not listed', { ...hp(7, 5), type: 'fight.hit' }],
    ['hit points with no command', { ...hp(7, 5), type: undefined }],
    ['an Undo', { ...hp(7, 5), reverts: true }],
  ])('%s', (_what, change) => {
    expect(mayWait(change)).toBe(false);
  });

  // Purpose 2: nothing was read yet.
  it('anything, before the Scene has been read', () => {
    expect(mayWait(hp(7, 5), null)).toBe(false);
    expect(mayWait(hp(7, 5), { shared: null })).toBe(false);
  });
});
