// What the Freeform page asks for, in groups (#2403; crs-11), and the mark of a character typed there. Names invented.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import { freeformGroups, isFigureBox, madeFreeform, type FreeformBox, type FreeformGroup } from './freeform.ts';
import { patronNeeded } from './patrons.ts';

const field = (key: string, group: string, type: FieldDefinition['type'] = 'text', more: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: key, campaignId: 'c', key, label: key, type, choices: [], group, order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: null, ...more,
});
const ALL = { kindred: true, class: true, hp: true };
const groupsOf = (fields: FieldDefinition[], asks = ALL, abilities = ['Grit', 'Wit']) => freeformGroups({ fields, abilities, asks });

/** A group as one line: its name, then its boxes; "+" first when it stands beside the one before. */
const boxName = (box: FreeformBox) => (box.ask === 'field' ? box.field.key : box.ask);
const say = (group: FreeformGroup) => `${group.beside ? '+ ' : ''}${group.name}: ${group.boxes.map(boxName).join(' ')}`;

describe('the groups of the Freeform page', () => {
  // Purpose: the groups come in the order of the sheet layout, the hit points and the level right after the scores, who
  // they are first and the backstory last.
  it('follows the layout, the level after the scores', () => {
    const fields = [field('omen', 'Signs'), field('grit', 'Scores', 'number'), field('wit', 'Scores', 'number'), field('aim', 'Who'), field('oath', 'Who')];
    expect(groupsOf(fields).map(say)).toEqual([': name kindred class', '+ : portrait', 'Signs: omen', 'Scores: grit wit', '+ : hp level', 'Who: aim oath', ': backstory']);
  });

  // Purpose: a group whose fields don't stand together in the layout is still one tile, in the place of its first field.
  it('keeps the fields of one group in one tile', () => {
    expect(groupsOf([field('a', 'Fen'), field('b', 'Road'), field('c', 'Fen')]).map(say).slice(3, -1)).toEqual(['Fen: a c', 'Road: b']);
  });

  // Purpose: a group of one field is a tile of its own, never folded into its neighbour.
  it('makes a tile of a group of one', () => {
    expect(groupsOf([field('a', 'Fen'), field('b', 'Road'), field('c', 'Road')]).map(say)).toContain('Fen: a');
  });

  // Purpose: a field with no group is asked, in a tile without a name that all such fields share.
  it('gives the fields with no group one tile without a name', () => {
    expect(groupsOf([field('a', ''), field('b', 'Road'), field('c', '')]).map(say).slice(3, -1)).toEqual([': a c', 'Road: b']);
  });

  // Purpose: a layout with no groups at all gives one tile of fields, and the level stands before it when no field holds a score.
  it('makes one tile of a layout with no groups', () => {
    expect(groupsOf([field('a', ''), field('b', '')], ALL, []).map(say)).toEqual([': name kindred class', '+ : portrait', ': hp level', ': a b', ': backstory']);
  });

  // Purpose: with no pack and no fields the page asks a name, a portrait, a level and a backstory, and nothing empty.
  it('asks four things with no pack', () => {
    expect(groupsOf([], { kindred: false, class: false, hp: false }, []).map(say)).toEqual([': name', '+ : portrait', ': level', ': backstory']);
  });

  // Purpose: a field the GM has hidden is not asked, and leaves no empty tile.
  it('leaves out a hidden field and its group', () => {
    expect(groupsOf([field('a', 'Fen', 'text', { hidden: true }), field('b', 'Road')]).map(say).slice(3, -1)).toEqual(['Road: b']);
  });

  // Purpose: two short tiles of figures share a row on a tablet; a tile with a line to write on, one of four figures, or
  // a third short one keeps its own row.
  it('puts only two short tiles of figures side by side', () => {
    const figures = (group: string, count: number) => Array.from({ length: count }, (_, i) => field(`${group}${i}`, group, 'number'));
    const beside = (fields: FieldDefinition[]) => groupsOf(fields).slice(2, -1).map((g) => g.beside);
    // The level's tile comes first here: it pairs with the first short group, and the next two pair with each other.
    expect(beside([...figures('a', 2), ...figures('b', 3), ...figures('c', 1)])).toEqual([false, true, false, true]);
    expect(beside(figures('a', 4))).toEqual([false, false]);
    expect(beside([field('words', 'a')])).toEqual([false, false]);
  });

  // Purpose: a number, the hit points, the level and a speed (words, as "90 (30)") are boxes; words, a list and a Yes/No are lines.
  it('knows a figure from a line', () => {
    const is = (type: FieldDefinition['type'], fill: string | null = null) => isFigureBox({ ask: 'field', field: field('x', '', type, { fill }) });
    expect([is('number'), is('text', 'movement'), isFigureBox({ ask: 'hp' }), isFigureBox({ ask: 'level' })]).toEqual([true, true, true, true]);
    expect([is('text'), is('longtext'), is('list'), is('checkbox'), isFigureBox({ ask: 'name' })]).toEqual([false, false, false, false, false]);
  });
});

describe('a character typed on the Freeform page', () => {
  // Purpose: only the mark itself counts; a guided character's record and no record don't read as Freeform.
  it('is known by its mark', () => {
    expect(madeFreeform({ freeform: true })).toBe(true);
    for (const other of [null, undefined, 'freeform', [], {}, { method: 'players-choose' }, { freeform: 'yes' }]) expect(madeFreeform(other)).toBe(false);
  });

  // Purpose: its class may ask for a patron, but Freeform checks no requirement, so nothing holds it back for one.
  it('is never held back for a patron', () => {
    const lamp = { packEntryId: 'the-drowned-lamp', name: 'The Drowned Lamp', packId: 'pack-fen', data: { followers: { classes: ['reed-witch'] } } };
    expect(patronNeeded([lamp], 'reed-witch', {})).toBe(true);
    expect(patronNeeded([lamp], 'reed-witch', { freeform: true })).toBe(false);
  });
});
