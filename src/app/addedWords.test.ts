// The words of the GM's note on what a player added, and of its Undo (PLT10, #1843; 99-G3, 99-H1). Invented names. In plain words:
//   * the line reads as the approved frame's, whoever's things it holds, and twenty quick adds of one thing are a name and a count;
//   * an item's name is written as in a sentence, and one that is a name of its own is left as it is;
//   * a long list ends in a count; a thing on another carrier says where; moved points name the class's own skill;
//   * the Undo says what came back, what was spent and what is gone.
import { describe, expect, it } from 'vitest';
import type { Player } from '../core/gmCampaign.ts';
import type { AddedKind, AddedNote, AddedThing } from '../modules/inventory/addedNotes.ts';
import { addedIcon, addedWords, itemWords, takenBackWords, type AddedNames } from './addedWords.ts';

const hero = (id: string, name: string, active = false) => ({ id, name, active, classRef: id === 'brannoch' ? 'reed-warden' : null }) as Player['characters'][number];
const NAMES: AddedNames = {
  players: [
    { userId: 'sam', name: 'Sam', joinedAt: '', characters: [hero('pim', 'Pim'), hero('brannoch', 'Brannoch', true)] },
    { userId: 'jo', name: 'Jo', joinedAt: '', characters: [] },
  ],
  setting: {
    rulesSets: [{ currency: [{ key: 'sp', label: 'silver', valueInBase: 10 }, { key: 'cp', label: 'copper', valueInBase: 1 }], skills: [{ id: 'HW', name: 'Hush walk' }] }],
    all: [{ kind: 'class', packEntryId: 'reed-warden', name: 'Reed warden', data: { skills: { names: { WL: 'Wick lore', SB: 'Soft boots' } } } }] as unknown as NonNullable<AddedNames['setting']>['all'],
  },
};
const thing = (kind: AddedKind, what: string, qty = 1, on: Partial<AddedThing> = {}): AddedThing => ({ kind, what, qty, actorId: 'brannoch', locationId: null, ...on });
const note = (...things: AddedThing[]): AddedNote => ({ playerUserId: 'sam', through: 9, things });
const says = (...things: AddedThing[]) => addedWords(note(...things), NAMES);

describe("the note's line", () => {
  // Purpose: the approved frame's own sentence, and the count of quick adds (#1883).
  it('reads as the frame does, and counts quick adds of one thing', () => {
    expect(says(thing('coin', 'sp', 30), thing('item', 'Rope'))).toBe('Brannoch added 30 silver and a rope.');
    expect(says(thing('item', 'Reed arrow', 20))).toBe('Brannoch added reed arrow ×20.');
    expect(says(thing('coin', 'sp', 1200))).toBe('Brannoch added 1,200 silver.');
  });

  // Purpose: an article only where it reads right, and no name of a person or a book put in small letters.
  it.each([
    ['Eelskin bag', 'an eelskin bag'],
    ['Looking glass', 'a looking glass'],
    ['Iron spikes', 'iron spikes'],
    ['Bag for a lamp and its wicks', 'a bag for a lamp and its wicks'],
    ['Oath of the Reeds', 'Oath of the Reeds'],
    ['Wren’s map', 'Wren’s map'],
    ['10-foot pole', '10-foot pole'],
  ])('writes %s as "%s"', (name, words) => {
    expect(itemWords(name, 1)).toBe(words);
  });

  // Purpose: the tile stays short, and never swaps one name for "1 more things".
  it('names five things, then counts the rest', () => {
    const things = ['Rope', 'Torch', 'Bell', 'Net', 'Hook', 'Pole', 'Lamp'].map((name) => thing('item', name));
    expect(says(...things.slice(0, 6))).toBe('Brannoch added a rope, a torch, a bell, a net, a hook and a pole.');
    expect(says(...things)).toBe('Brannoch added a rope, a torch, a bell, a net, a hook and 2 more things.');
  });

  // Purpose: the character the things are on gives the name; what is elsewhere says where; a player with none is named.
  it('names whose it is, and says where a thing is that is not theirs', () => {
    expect(says(thing('item', 'Rope', 1, { actorId: 'pim' }))).toBe('Pim added a rope.');
    expect(says(thing('item', 'Rope'), thing('item', 'Net', 1, { actorId: 'pim' }))).toBe('Pim added a rope (Brannoch) and a net.');
    expect(says(thing('item', 'Rope', 1, { actorId: null, locationId: 'stash' }))).toBe('Brannoch added a rope (Party Stash).');
    expect(addedWords({ ...note(thing('item', 'Rope', 1, { actorId: null, locationId: 'stash' })), playerUserId: 'jo' }, NAMES)).toBe('Jo added a rope (Party Stash).');
    expect(addedWords({ ...note(thing('item', 'Rope')), playerUserId: 'gone' }, NAMES)).toBe('A player added a rope.');
  });

  // Purpose (PLT11): moved points in the same form, by the class's own name for the skill, else the setting's, else its code.
  it('says which way skill points moved', () => {
    expect(says(thing('points', 'SB', -1), thing('points', 'WL', 1))).toBe('Brannoch moved skill points: Soft boots −1, Wick lore +1.');
    expect(says(thing('coin', 'sp', 3), thing('points', 'HW', 2), thing('points', 'ZZ', -2))).toBe('Brannoch added 3 silver and moved skill points: Hush walk +2, ZZ −2.');
  });

  it('has a mark for coin, for items alone and for points alone', () => {
    expect([[thing('item', 'Rope'), thing('coin', 'sp')], [thing('points', 'WL'), thing('item', 'Rope')], [thing('points', 'WL')]].map((things) => addedIcon({ things }))).toEqual(['two-coins', 'knapsack', 'scroll-quill']);
  });
});

describe("the Undo's words", () => {
  const undone = (...taken: [AddedKind, string, number, number][]) => takenBackWords(taken.map(([kind, what, added, back]) => ({ kind, what, added, back })), note(), NAMES);

  // Purpose (spec, PLT10): what is left came back, and what was spent is said, in the spec's own sentence.
  it('says what came back and what was spent', () => {
    expect(undone(['coin', 'sp', 30, 20])).toBe('20 of 30 silver came back. Brannoch spent 10.');
    expect(undone(['coin', 'sp', 30, 30], ['item', 'Rope', 1, 1])).toBe('30 silver and a rope came back.');
    expect(undone(['coin', 'sp', 30, 0])).toBe('Nothing came back. Brannoch spent 30 silver.');
    expect(undone(['coin', 'sp', 30, 20], ['coin', 'cp', 5, 0])).toBe('20 of 30 silver came back. Brannoch spent 10 silver and 5 copper.');
  });

  it('says which items are gone', () => {
    expect(undone(['item', 'Rope', 1, 0], ['item', 'Reed arrow', 20, 12])).toBe('12 of reed arrow ×20 came back. Not there any more: a rope and reed arrow ×8.');
    expect(undone(['item', 'Rope', 1, 1])).toBe('A rope came back.');
  });

  // Purpose: a character's points go back together or not at all, and the GM is told which.
  it('says whether the skill points went back', () => {
    expect(undone(['points', 'SB', -1, -1], ['points', 'WL', 1, 1])).toBe('The skill points are back where they were.');
    expect(undone(['points', 'SB', -1, 0], ['points', 'WL', 1, 0])).toBe('The skill points could not go back.');
    expect(undone(['points', 'SB', -1, -1], ['points', 'WL', 1, 0])).toBe('Some skill points could not go back.');
  });
});
