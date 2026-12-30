// A class with a literacy of its own (#2594): the figures the sheet, Edit and creation share, read over an invented
// setting. Purposes, in plain words:
//   1. A class that cannot read at level 1 shows its own literacy there, whatever the score, also over the word that
//      creation had saved; from the next level the score decides.
//   2. A literacy typed by hand stays: one with its mark, and an older one without a mark that no rule gives.
//   3. The Breakdown says that the class gives it, and from the next level that the score does.
//   4. Another class's literacy is read as before; a hidden field keeps the GM's own value.
//   5. Edit shows the same word as the sheet, and does not hold a word nobody typed.
//   6. Creation's fill for the field is the class's own at the level, then the score's.
//   7. A class whose literacy has no last level never reads by its score.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { handEditMarks, handMarks } from '../modules/characters/movement.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { characterFigures, settingFills } from './fromSetting.ts';
import { sheetDetailRows } from './sheetDetails.ts';

const FILL = 'abilityModifiers.WIT.literacy';
const rules = {
  id: 'fen-rules',
  abilities: [{ key: 'WIT', name: 'Wits' }],
  abilityModifiers: {
    WIT: [
      { range: '3-7', literacy: 'Cannot read' },
      { range: '8-18', literacy: 'Reads and writes' },
    ],
  },
};
const hook = { id: 'fen-scores', kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers', target: 'abilityModifiers' };
const mireReaver = { id: 'mire-reaver', name: 'Mire Reaver', literacy: { value: 'Cannot read', toLevel: 1 } };
const warden = { id: 'lantern-warden', name: 'Lantern Warden' };
const neverReads = { id: 'mud-hermit', name: 'Mud Hermit', literacy: { value: 'Cannot read' } };
const setting = settingOfEntries([entryOf('rulesSet', rules), entryOf('hook', hook), ...[mireReaver, warden, neverReads].map((c) => entryOf('class', c))]);
const field: FieldDefinition = { id: 'f', campaignId: 'c', key: 'reading', label: 'Literacy', type: 'text', choices: [], group: 'Details', order: 0, showOnCard: false, hidden: false, fill: FILL, required: false, from: null };

const who = (over: { level?: number; WIT?: number; saved?: string; edited?: string[]; classRef?: string } = {}) => ({
  level: over.level ?? 1,
  fields: { WIT: over.WIT ?? 14, ...(over.saved === undefined ? {} : { reading: over.saved }) },
  creation: null,
  classRef: over.classRef ?? 'mire-reaver',
  raceRef: null,
  editedFields: over.edited ?? [],
});
const reads = (over: Parameters<typeof who>[0] = {}, def = field) => characterFigures(setting, who(over), [def]).values.reading;

describe('a class’s own literacy on the sheet (#2594)', () => {
  // Purpose 1.
  it('stands over a high score at its level, saved by creation or not, and gives way to the score after it', () => {
    expect(reads()).toBe('Cannot read');
    expect(reads({ saved: 'Reads and writes' })).toBe('Cannot read');
    expect(reads({ level: 2, saved: 'Cannot read' })).toBe('Reads and writes');
    // A low score reads the same at both levels.
    expect(reads({ WIT: 5 })).toBe('Cannot read');
    expect(reads({ level: 2, WIT: 5 })).toBe('Cannot read');
  });

  // Purpose 2.
  it('leaves a word typed by hand, marked or in words no rule gives', () => {
    expect(reads({ saved: 'Reads and writes', edited: ['reading'] })).toBe('Reads and writes');
    expect(reads({ level: 2, saved: 'Cannot read', edited: ['reading'] })).toBe('Cannot read');
    expect(reads({ saved: 'Knows her own name' })).toBe('Knows her own name');
    // Emptied by hand, the rules fill it again.
    expect(reads({ saved: '', edited: ['reading'] })).toBe('Cannot read');
  });

  // Purpose 2: Edit on the sheet and creation both mark a typed literacy.
  it('marks a literacy typed on the sheet or at creation', () => {
    expect(handEditMarks(FILL, false)).toEqual({ save: true, undo: false });
    expect(handMarks([field], [], { reading: 'Reads and writes' }, { reading: 'Cannot read' })).toEqual(['reading']);
    expect(handMarks([field], [], { reading: 'Cannot read' }, { reading: 'Cannot read' })).toEqual([]);
  });

  // Purpose 3.
  it('says in the Breakdown whose it is', () => {
    expect(characterFigures(setting, who(), [field]).explain(FILL)).toEqual(['Cannot read: Mire Reaver’s own at level 1.']);
    expect(characterFigures(setting, who({ level: 2 }), [field]).explain(FILL)).toEqual(['From Wits 14: Reads and writes.']);
  });

  // Purpose 4.
  it('changes nothing for another class or a hidden field', () => {
    expect(reads({ classRef: 'lantern-warden', saved: 'Cannot read' })).toBe('Cannot read');
    expect(reads({ classRef: 'lantern-warden', saved: 'Reads and writes' })).toBe('Reads and writes');
    expect(reads({ saved: 'Reads and writes' }, { ...field, hidden: true })).toBe('Reads and writes');
  });

  // Purpose 5.
  it('shows the same word in Edit, with nothing typed in its box', () => {
    const row = (over: Parameters<typeof who>[0]) => {
      const character = { id: 'a', name: 'Wren', backstory: '', ...who(over) } as unknown as SheetCharacter;
      return sheetDetailRows({ character, fieldDefs: [field], setting, worn: [], acOverride: null, seesHidden: false, speedLoad: null }, null).find((r) => r.id === 'reading');
    };
    expect(row({ saved: 'Reads and writes' })).toMatchObject({ value: 'Cannot read', typed: '' });
    expect(row({ level: 2, saved: 'Cannot read' })).toMatchObject({ value: 'Reads and writes', typed: '' });
    expect(row({ saved: 'Reads and writes', edited: ['reading'] })).toMatchObject({ value: 'Reads and writes', typed: 'Reads and writes' });
  });

  // Purposes 6 and 7.
  it('fills the field with the class’s own, then the score’s, or the class’s for good', () => {
    const fill = (classRef: string, level: number) => settingFills(setting, { level, scores: { WIT: 14 }, classRef, raceRef: null }, [field]).filled[FILL];
    expect(fill('mire-reaver', 1)).toBe('Cannot read');
    expect(fill('mire-reaver', 2)).toBe('Reads and writes');
    expect(fill('mud-hermit', 9)).toBe('Cannot read');
    // Another class: read from the score's row, as before.
    expect(fill('lantern-warden', 1)).toBeUndefined();
  });
});
