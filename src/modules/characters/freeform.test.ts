// What the Freeform page asks for, in groups (#2403; crs-11), and the mark of a character typed there. Names invented.
import { describe, expect, it } from 'vitest';
import { boxesInForce, readPrintedSheet } from '../library/printedSheet.ts';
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

describe("the groups of the Freeform page from the setting's printed sheet (#2485)", () => {
  type RawBox = { box: [number, number, number, number]; page?: number } & Record<string, unknown>;
  const sheetOf = (boxes: RawBox[], loadBy: 'coin' | 'slot' = 'coin') =>
    boxesInForce(readPrintedSheet({ printed: { pages: [{ imageId: 'front' }, { imageId: 'back' }], boxes: boxes.map((b) => ({ page: 1, ...b })) } })!, loadBy, (option) => option === 'fen-ward=on');
  const on = (boxes: RawBox[], fields: FieldDefinition[], asks = ALL) => freeformGroups({ fields, abilities: ['Grit', 'Wit'], asks, sheet: sheetOf(boxes) }).map(say);
  /** A line over the sheet's width, and a small box for a number. */
  const line = (top: number, show: string, left = 1000): RawBox => ({ box: [left, top, 2500, 170], show });
  const small = (left: number, top: number, show: string): RawBox => ({ box: [left, top, 300, 300], show });
  const number = (key: string, fill: string | null = null) => field(key, 'Fight', 'number', { fill });

  // Purpose: the tiles stand in the order of the sheet's places, whatever the order of the boxes and of the fields: who they
  // are first, the scores in one tile, the hit points with the level, two tiles of one row side by side.
  it('follows the places on the sheet', () => {
    const fields = [number('attack', 'attack'), number('wit'), field('oath', 'Who'), number('grit'), number('ac', 'ac')];
    const boxes = [small(2000, 3000, 'attack'), small(1500, 3010, 'ac'), small(600, 2990, 'hp'), small(600, 2000, 'scores.Grit'), small(1200, 2000, 'scores.Wit'), line(1600, 'oath'), line(1400, 'class'), line(1200, 'race'), line(1000, 'name'), small(600, 4000, 'level')];
    expect(on(boxes, fields)).toEqual([': name kindred class oath', '+ : portrait', ': grit wit', ': hp level', '+ : ac attack', ': backstory']);
  });

  // Purpose: two boxes of words side by side on the sheet are two tiles side by side, and those under them go on in the
  // same two tiles.
  it('puts two boxes side by side beside each other', () => {
    const fields = ['tongues', 'omen', 'home', 'kin'].map((key) => field(key, 'Who'));
    const boxes = [line(1000, 'name'), small(600, 2000, 'level'), line(3000, 'tongues', 300), line(3000, 'omen', 3100), line(3200, 'home', 300), line(3200, 'kin', 3100)];
    expect(on(boxes, fields, { kindred: false, class: false, hp: false })).toEqual([': name', '+ : portrait', ': level', ': tongues home', '+ : omen kin', ': backstory']);
  });

  // Purpose: a field that the sheet has no box for is asked last, under its own heading, before the backstory; a box for a
  // thing the page does not ask, a box with a mark, and a box that the campaign does not use give nothing.
  it('keeps a field with no box for the end, and leaves out a box it does not ask for', () => {
    const fields = [field('motto', 'Who'), number('ward')];
    const boxes: RawBox[] = [line(1000, 'name'), small(600, 2000, 'level'), small(900, 2000, 'xp'), { box: [600, 2600, 90, 90], mark: 'X' }, { ...small(600, 3000, 'ward'), option: 'fen-ward=off' }];
    const groups = freeformGroups({ fields, abilities: [], asks: { kindred: false, class: false, hp: false }, sheet: sheetOf(boxes) });
    expect(groups.map(say)).toEqual([': name', '+ : portrait', ': level', ': motto ward', ': backstory']);
    expect(groups.map((g) => g.offSheet ?? false)).toEqual([false, false, false, true, false]);
  });

  // Purpose: each shape that packs write is read: `show` as a word, a path, a list and absent; `size` a decimal or absent;
  // `loadBy` a word or a list; an option's choice.
  it('reads each shape of a box', () => {
    const fields = [number('grit'), number('mire', 'saves.mire'), number('ward', 'saveModifiers.ward'), field('languages', 'Who'), field('letters', 'Who', 'text', { fill: 'abilityModifiers.Wit.literacy' }), number('hark', 'skills.hark'), number('creep', 'skills.creep'), field('pace', 'Fight', 'text', { fill: 'movement' })];
    const boxes: RawBox[] = [
      { ...line(1000, 'name'), size: 11.5 },
      small(600, 2000, 'scores.Grit'),
      { ...small(1100, 2000, 'saves.mire'), option: 'fen-ward=on' },
      { ...small(2600, 2000, 'movement.round'), loadBy: 'coin' },
      { ...small(3000, 2000, 'movement.round'), loadBy: ['slot', 'none'] },
      { box: [600, 3000, 2400, 600], show: [{ show: 'skills', label: 'Knacks.', except: ['creep'] }, { show: 'traits' }], lines: 'many' },
      { box: [3100, 3000, 2400, 600], show: 'languages', lines: 'many' },
    ];
    expect(on(boxes, fields, { kindred: false, class: false, hp: false })).toEqual([': name', '+ : portrait', ': grit', ': level', '+ : mire ward pace', ': hark', '+ : languages letters', ': creep', ': backstory']);
  });

  // Purpose: the character's own boxes are asked also when the sheet has no place for them, and never under "Not on the sheet".
  it('asks the name, the kindred, the class and the hit points with no box for them', () => {
    expect(on([line(1000, 'class'), small(600, 2000, 'scores.Grit')], [number('grit')])).toEqual([': name kindred class', '+ : portrait', ': grit', ': hp level', ': backstory']);
    expect(on([], [number('grit')])).toEqual([': name kindred class', '+ : portrait', ': hp level', ': grit', ': backstory']);
  });

  // Purpose: nothing is asked twice or lost: a sheet that has a box twice, on two pages, gives one.
  it('asks each thing once', () => {
    const fields = [number('grit'), field('oath', 'Who')];
    const boxes = [line(1000, 'name'), line(1200, 'oath'), small(600, 2000, 'scores.Grit'), { ...line(1000, 'name'), page: 2 }, { ...line(1200, 'oath'), page: 2 }, { ...small(600, 2000, 'scores.Grit'), page: 2 }, small(900, 3000, 'hp'), small(1300, 3000, 'hpMax')];
    const all = freeformGroups({ fields, abilities: [], asks: ALL, sheet: sheetOf(boxes) }).flatMap((g) => g.boxes.map(boxName));
    expect([...all].sort()).toEqual([...new Set(all)].sort());
    expect(new Set(all)).toEqual(new Set(['name', 'kindred', 'class', 'portrait', 'hp', 'level', 'backstory', 'grit', 'oath']));
  });

  // Purpose: a setting with no printed sheet keeps the groups of its layout, with nothing "not on the sheet".
  it('keeps the groups of the layout with no printed sheet', () => {
    const fields = [field('omen', 'Signs'), number('grit')];
    const groups = freeformGroups({ fields, abilities: [], asks: ALL, sheet: null });
    expect(groups).toEqual(freeformGroups({ fields, abilities: [], asks: ALL }));
    expect(groups.some((g) => g.offSheet)).toBe(false);
  });
});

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
