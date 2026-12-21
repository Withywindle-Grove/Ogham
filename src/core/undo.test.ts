// Which log lines offer Undo (ruled 2026-10-25): changes, plus the deletions with a copy kept (drops and gifts
// outside the party), where a line made and removed at once (part of a stack given away) doesn't block it.
import { describe, expect, it } from 'vitest';
import type { UndoKinds } from './commands.ts';
import { mayUndo, undoOffered } from './undo.ts';

const change = (targetId: string) => ({ targetId, before: { qty: 6 }, after: { qty: 4 } });
const made = (targetId: string) => ({ targetId, before: null, after: { qty: 2 } });
const removed = (targetId: string) => ({ targetId, before: { qty: 2 }, after: null });

// The undo lists these cases read, as the registry answers them (LW5): only the names the cases below name.
const kinds: UndoKinds = {
  makings: ['expedition.start', 'level.confirm', 'session.start'],
  deletions: ['inventory.decline', 'inventory.giveAway', 'inventory.remove'],
  split: 'inventory.move',
};

describe('mayUndo', () => {
  it('a change can be undone; making something or deleting it, in general, cannot', () => {
    expect(mayUndo('inventory.equip', [change('a')], kinds)).toBe(true);
    expect(mayUndo('inventory.add', [made('a')], kinds)).toBe(false);
    expect(mayUndo('notes.delete', [removed('a')], kinds)).toBe(false);
  });

  it("an Update's log line offers no Undo of its own, the places it refreshed included (#382): the toast's Undo is the Update's", () => {
    expect(mayUndo('library.update', [change('place'), made('link')], kinds)).toBe(false);
  });

  it('a drop, a whole gift outside the party and a declined one-off can be undone', () => {
    expect(mayUndo('inventory.remove', [removed('a')], kinds)).toBe(true);
    expect(mayUndo('inventory.decline', [removed('a')], kinds)).toBe(true);
    expect(mayUndo('inventory.giveAway', [change('a'), removed('a')], kinds)).toBe(true);
  });

  it('part of a stack given away (split off, then removed) can be undone; a line made and kept cannot', () => {
    expect(mayUndo('inventory.giveAway', [change('a'), made('b'), removed('b')], kinds)).toBe(true);
    expect(mayUndo('inventory.giveAway', [change('a'), made('b')], kinds)).toBe(false);
  });

  it('part of a stack moved (split off and handed on) can be undone (ruled 2026-10-26); other makings cannot', () => {
    expect(mayUndo('inventory.move', [change('a'), made('b'), change('b')], kinds)).toBe(true);
    expect(mayUndo('inventory.add', [made('b')], kinds)).toBe(false);
  });

  // Purpose (LU12a, #1329; deletion exception 5, Francis 17 Dec 2026): a level's log line, which changes the character
  // and makes the record and the garb's lines, offers Undo (the database takes the garb out while untouched).
  it("a level taken with its garb can be undone (private.undo_body's level.confirm branch)", () => {
    expect(mayUndo('level.confirm', [change('wren'), made('record'), made('garb-line')], kinds)).toBe(true);
  });

  it('starting a session or an expedition can be undone (the record is marked undone, M5 step 5); deleting one cannot', () => {
    expect(mayUndo('session.start', [made('s')], kinds)).toBe(true);
    expect(mayUndo('expedition.start', [made('x'), change('campaign')], kinds)).toBe(true);
    expect(mayUndo('expedition.start', [removed('x')], kinds)).toBe(false);
    expect(mayUndo('session.end', [made('s')], kinds)).toBe(false);
  });

  // Purpose (LW5, #1520): mayUndo reads the lists it is given, not core's: a kind only those lists name is undoable,
  // and a kind core's lists name but those lists leave out is not.
  it('reads the undo lists it is given', () => {
    const lantern: UndoKinds = { makings: ['test.lightLantern'], deletions: ['test.snuffLantern'], split: null };
    expect(mayUndo('test.lightLantern', [made('l')], lantern)).toBe(true);
    expect(mayUndo('test.snuffLantern', [removed('l')], lantern)).toBe(true);
    expect(mayUndo('session.start', [made('s')], lantern)).toBe(false);
    expect(mayUndo('inventory.move', [change('a'), made('b'), change('b')], lantern)).toBe(false);
  });

  // Purpose (LW5, #1520): left out, the lists are core's own (until LW12), so a two-part call reads core's names only:
  // every module's names left core's lists for their definitions (the split at LW8, #1523; the requests' at LW11,
  // #1526), so a request sent or a split read with core's lists alone is not undoable.
  it('reads core’s own lists when given none, which name nothing now', () => {
    expect(mayUndo('request.send', [made('s')])).toBe(false);
    expect(mayUndo('inventory.move', [change('a'), made('b'), change('b')])).toBe(false);
    expect(mayUndo('test.lightLantern', [made('l')])).toBe(false);
  });
});

// Purpose (Francis, 2026-11-24, "yes to both questions", #77's ⚑ 4): a log line the database wrote with no person on
// it (the link it empties when an account is deleted) offers no Undo, not even to the GM; a person's line still offers
// it to the GM and to that person, and to no other player.
describe('undoOffered', () => {
  it('a line with no person on it offers no Undo; a person\'s line offers it to the GM and to them', () => {
    expect(undoOffered(null, { gm: true, userId: 'user-gm' })).toBe(false);
    expect(undoOffered(null, { gm: false, userId: 'user-wren' })).toBe(false);
    expect(undoOffered('user-wren', { gm: true, userId: 'user-gm' })).toBe(true);
    expect(undoOffered('user-wren', { gm: false, userId: 'user-wren' })).toBe(true);
    expect(undoOffered('user-wren', { gm: false, userId: 'user-ash' })).toBe(false);
  });
});
