// The pack checker's notes on a choice at set levels that is asked or kept wrongly (#2610; scripts/pack-trait-asks.mjs).
// Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { levelUpNotes } from './pack-level-up.mjs';
import { traitAskNotes, traitAskStackNotes } from './pack-trait-asks.mjs';
import { notAskedAtCreation, traitListsOf } from '../src/modules/characters/traitLists.ts';

const KNACKS = { id: 'mire-knacks', name: 'Mire knacks', atLevels: [3, 6], forClasses: ['lantern-warden'] };
const layout = (...fields) => [{ id: 'fen-sheet', fields }];
const field = (extra = {}) => ({ key: 'knacks', label: 'Knacks', type: 'list', from: 'mire-knacks', ...extra });
/** A pack of the stack, as the checker hands it on. */
const pack = (id, file, requires) => ({ name: `The ${id} pack`, entries: [], file: { meta: { id, ...(requires ? { requires: [{ packId: requires }] } : {}) }, ...file } });

const marked = (list, why) =>
  `fieldTemplates: "fen-sheet": field "Knacks" has atCreation: false, and its trait list "${list}" has atLevels: ${why}. Take atCreation out: the levels already hide the step below the first one.`;
/** A list field: creation asks its list by the levels, mark or not. */
const markIdle = () => marked('mire-knacks', 'the mark does nothing, since creation asks the list at those levels all the same');
/** A `{race}` field: creation keeps to the mark. */
const neverAsked = (list) => marked(list, 'creation never asks the list, not even for a character made at a later level');
const notKept = (where) =>
  `traitLists: "mire-knacks" has atLevels, and no sheet field of this ${where} takes it: creation doesn't ask it, and a pick at level-up doesn't reach the sheet. Add a list field with from: "mire-knacks" to the sheet layout (fieldTemplates).`;

describe('a choice at set levels, in one file (#2610)', () => {
  // Purpose: a list with atLevels and a plain field that takes it is right, and so is atCreation: false on a list
  // without levels (an affiliation that comes from play).
  it('says nothing of a list with its field, nor of atCreation: false on a list without levels', () => {
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field()) })).toEqual([]);
    expect(traitAskNotes({ traitLists: [{ id: 'mire-knacks' }], fieldTemplates: layout(field({ atCreation: false })) })).toEqual([]);
    expect(traitAskNotes({ traitLists: [{ id: 'mire-knacks' }] })).toEqual([]);
    expect(traitAskNotes(undefined)).toEqual([]);
  });

  // Purpose: the first mistake, named with the list and the field, and what to do: the mark does nothing on a list field,
  // since creation asks such a list by its levels.
  it('names a field with atCreation: false on a list with atLevels', () => {
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field({ atCreation: false })) })).toEqual([markIdle()]);
  });

  // Purpose: the note says what the app does: creation asks a list field with the mark, and not a {race} field with it.
  it('says of each kind of field what creation does with the mark', () => {
    const omens = { ...KNACKS, id: 'omens-reedfolk' };
    const lists = traitListsOf([KNACKS, omens].map((data) => ({ kind: 'traitList', packEntryId: data.id, name: data.name, data: { ...data, entries: [{ id: 'one', name: 'One' }] } })));
    const skipped = notAskedAtCreation([{ kind: 'fieldTemplate', data: { fields: [field({ atCreation: false }), field({ key: 'omens', from: 'omens-{race}', atCreation: false })] } }], lists);
    expect([skipped.has('knacks'), skipped.has('omens')]).toEqual([false, true]);
  });

  // Purpose: the second mistake, among the level-up notes that pack:check prints.
  it('names a list with atLevels that no field takes', () => {
    const file = { traitLists: [KNACKS], fieldTemplates: layout(field({ from: 'other-knacks' }), { key: 'hp', label: 'HP' }) };
    expect(traitAskNotes(file)).toEqual([notKept('pack')]);
    expect(levelUpNotes(file)).toEqual([notKept('pack')]);
  });

  // Purpose: a per-kindred `from` takes each list its pattern fits, and only those.
  it('counts a {race} field as one that takes the list', () => {
    const omens = { ...KNACKS, id: 'omens-reedfolk' };
    expect(traitAskNotes({ traitLists: [omens], fieldTemplates: layout(field({ from: 'omens-{race}' })) })).toEqual([]);
    expect(traitAskNotes({ traitLists: [omens], fieldTemplates: layout(field({ from: 'omens-{race}', atCreation: false })) })).toEqual([neverAsked('omens-reedfolk')]);
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field({ from: 'omens-{race}' })) })).toEqual([notKept('pack')]);
  });

  // Purpose: the app reads a plain `from` on a list field only, and a {race} one on a list or text field: a field of
  // another type takes nothing.
  it('does not count a field of a type the app takes no list on', () => {
    const omens = { ...KNACKS, id: 'omens-reedfolk' };
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field({ type: 'text' })) })).toEqual([notKept('pack')]);
    expect(traitAskNotes({ traitLists: [omens], fieldTemplates: layout(field({ type: 'text', from: 'omens-{race}' })) })).toEqual([]);
    expect(traitAskNotes({ traitLists: [omens], fieldTemplates: layout(field({ type: 'number', from: 'omens-{race}' })) })).toHaveLength(1);
    // The type is read in any case, and a missing one as text.
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field({ type: 'List' })) })).toEqual([]);
    expect(traitAskNotes({ traitLists: [omens], fieldTemplates: layout(field({ type: undefined, from: 'omens-{race}' })) })).toEqual([]);
  });

  // Purpose: creation asks the list through a second field without the flag: no pick is lost, so no note.
  it('says nothing of atCreation: false while another field asks the list', () => {
    expect(traitAskNotes({ traitLists: [KNACKS], fieldTemplates: layout(field({ atCreation: false }), field({ key: 'more', label: 'More' })) })).toEqual([]);
  });

  // Purpose: a field may name the list by an id the list replaces, as the app finds it.
  it('counts a field that names the list by its old id', () => {
    expect(traitAskNotes({ traitLists: [{ ...KNACKS, replaces: ['bog-knacks'] }], fieldTemplates: layout(field({ from: 'bog-knacks' })) })).toEqual([]);
  });
});

describe('a choice at set levels, across a stack (#2610)', () => {
  // Purpose: a pack that stands on another may have its field in the pack below: alone it is never told off, and in the
  // stack it is only when no pack has the field.
  it('checks a missing field of a pack that requires another on the stack only', () => {
    const above = pack('mire', { traitLists: [KNACKS] }, 'fen');
    expect(traitAskNotes(above.file)).toEqual([]);
    expect(traitAskStackNotes([pack('fen', { fieldTemplates: layout(field()) }), above])).toEqual([]);
    expect(traitAskStackNotes([pack('fen', {}), above])).toEqual([`The mire pack, ${notKept('stack')}`]);
  });

  // Purpose: a field in one pack with the mark on another pack's list is found on the stack, once.
  it('names a field of another pack with atCreation: false', () => {
    const above = pack('mire', { traitLists: [KNACKS] }, 'fen');
    expect(traitAskStackNotes([pack('fen', { fieldTemplates: layout(field({ atCreation: false })) }), above])).toEqual([`The fen pack, ${markIdle()}`]);
  });

  // Purpose: an old id that a list of the stack still has is that list's: the field below is not the new list's.
  it('gives a field to the list that has the id now, not to one that replaces it', () => {
    const above = pack('mire', { traitLists: [{ ...KNACKS, replaces: ['bog-knacks'] }] }, 'fen');
    const below = pack('fen', { traitLists: [{ id: 'bog-knacks' }], fieldTemplates: layout(field({ from: 'bog-knacks', atCreation: false })) });
    expect(traitAskStackNotes([below, above])).toEqual([`The mire pack, ${notKept('stack')}`]);
  });

  // Purpose: what the file's own check has said is not said again.
  it('leaves out what one file alone says', () => {
    const both = [pack('fen', { traitLists: [KNACKS], fieldTemplates: layout(field({ atCreation: false })) }), pack('bog', { traitLists: [{ ...KNACKS, id: 'bog-knacks' }] })];
    expect(both.map((p) => traitAskNotes(p.file).length)).toEqual([1, 1]);
    expect(traitAskStackNotes(both)).toEqual([]);
  });
});
