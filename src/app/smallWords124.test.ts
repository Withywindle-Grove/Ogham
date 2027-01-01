// Page 124's table of words (#2657; 124-7, clw-11) and the usual figures of a class that is a kindred (#2654, point 2;
// 124-6, clw-10). Invented names only (hard rule 2). In plain words:
//   1. Two traits of one kindred stand in one line by a semicolon, and a line typed on the sheet keeps each trait whole.
//   2. Creation names the attack "Attack" where a higher armour class is better.
//   3. A class that is its kindred is named once.
//   4. The line at the scores follows the option to roll high.
//   5. Give a level says who has not taken the level given before.
//   6. A class that replaces its kindred's traits keeps the kindred's usual age, height and weight; a book with no figures asks for none.
import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { kindredAndClassNamed, kindredAndClassWords } from '../modules/characters/kindredAndClass.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { detailsStepExists, growthsInWords, growthsTyped, NO_TABLES, physicalOf } from '../modules/characters/kindredTables.ts';
import { savesLine, scoresLine, scoresShortLine } from '../modules/library/rolls.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { attackNamed } from './attackNamed.ts';
import { notTakenWords } from './giveXp.ts';
import { reviewDetails } from './reviewDetails.ts';
import { loadGivenLevels, type ShareFolk } from './shareXp.ts';

describe('the traits of one kindred', () => {
  const MOSS = 'Moss on the brow.';
  const REEDS = 'Reeds in the hair, green; and damp.';

  // Purpose: no full stop before the mark between two; one trait alone keeps its table's words.
  it('stand in one line by a semicolon', () => {
    expect(growthsInWords([MOSS, 'Reeds in the hair.'])).toBe('Moss on the brow; Reeds in the hair');
    expect(growthsInWords([MOSS])).toBe(MOSS);
  });

  // Purpose: an edit beside a trait leaves that trait as its table has it, also one with a comma or a semicolon in it.
  it('stay whole when the line is edited', () => {
    const line = growthsInWords([MOSS, REEDS]);
    expect(growthsTyped(line, [MOSS, REEDS])).toEqual([MOSS, REEDS]);
    expect(growthsTyped(`${line}; A tail of mist`, [MOSS, REEDS])).toEqual([MOSS, REEDS, 'A tail of mist']);
    expect(growthsTyped(`Moss on the chin; ${REEDS}`, [MOSS, REEDS])).toEqual(['Moss on the chin', REEDS]);
    expect(growthsTyped('', [MOSS, REEDS])).toEqual([]);
  });

  // Purpose: a trait that begins another's words is not found inside it, and the same trait twice stays twice.
  it('are matched whole, never inside another', () => {
    expect(growthsTyped('Moss on the brow and chin; Moss on the brow', ['Moss on the brow', 'Moss on the brow and chin'])).toEqual(['Moss on the brow and chin', 'Moss on the brow']);
    expect(growthsTyped('Moss on the brow; Moss on the brow; Mist', [MOSS, MOSS])).toEqual([MOSS, MOSS, 'Mist']);
  });
});

describe('the attack’s name in creation', () => {
  const field = { key: 'hit', label: 'THAC0', fill: 'attack' } as FieldDefinition;
  const other = { key: 'oath', label: 'Oath', fill: null } as FieldDefinition;
  const setting = (style?: string) => ({ all: [], rulesSets: style ? [{ attack: { style } }] : [], packs: [], ruleGroups: [], choices: {} }) as unknown as CampaignSetting;
  const names = (style?: string) => attackNamed(setting(style), [field, other]).map((f) => f.label);

  // Purpose: the descending word goes only where a higher armour class is better; every other field keeps its name.
  it('is Attack with ascending armour class alone', () => {
    expect(names('ascending')).toEqual(['Attack', 'Oath']);
    expect(names('descending')).toEqual(['THAC0', 'Oath']);
    expect(names()).toEqual(['THAC0', 'Oath']);
  });
});

describe('a class that is its kindred', () => {
  // Purpose: the kindred's name once, also when the pack marks the class in brackets; two names stay two, and so does a
  // class that only shares the kindred's first words and is not its kindred-class.
  it('is named once', () => {
    expect(kindredAndClassWords('Stone kin', 'Stone kin (kindred-class)', true)).toBe('Stone kin');
    expect(kindredAndClassWords('Stone kin', 'Stone kin (of the deep)')).toBe('Stone kin Stone kin (of the deep)');
    expect(kindredAndClassWords('Stone kin', 'Reed witch (elder)', true)).toBe('Stone kin Reed witch (elder)');
    expect(kindredAndClassNamed({ name: 'Stone kin' }, { name: 'Stone kin (kindred-class)' }, (e) => (e.name === 'Stone kin' ? ' (from Fen rules)' : ''), true)).toBe('Stone kin (from Fen rules)');
  });

  // Purpose: the GM's card names it once too.
  it('is named once on the approval card', () => {
    const all = [
      { kind: 'class', packEntryId: 'kin-class', name: 'Stone kin (kindred-class)', data: { race: 'kin' } },
      { kind: 'class', packEntryId: 'witch', name: 'Reed witch', data: {} },
      { kind: 'race', packEntryId: 'kin', name: 'Stone kin', data: {} },
    ];
    const kinds = (classRef: string) => reviewDetails({ all, rulesSets: [] } as unknown as CampaignSetting, { id: 'a', classRef, raceRef: 'kin', creation: {} }, []).kinds;
    expect(kinds('kin-class')).toEqual(['Stone kin']);
    expect(kinds('witch')).toEqual(['Reed witch', 'Stone kin']);
  });
});

describe('the line at the scores', () => {
  const low = { rolls: { save: { die: 'd20', pass: 'atOrOver' }, abilityCheck: { die: 'd20', pass: 'atOrUnder' } } };
  const high = { rolls: { abilityCheck: { die: 'd20', pass: 'addModifier' } } };

  // Purpose: the option's rule stands over the usual one, on the sheet and on the Player tab; the saves' line stays.
  it('follows the option to roll high', () => {
    expect(scoresLine([low, high])).toEqual({ die: 'd20', sides: 20, words: 'Roll d20 and add the modifier for your score. Your GM says the number to reach.' });
    expect(scoresShortLine([low, high])).toBe('d20 and the modifier, your GM says the number');
    expect(scoresLine([low])?.words).toBe('Roll d20: your score or lower succeeds.');
    expect(savesLine([low, high])?.words).toBe("Roll d20: your save's number or higher succeeds.");
  });

  // Purpose: a save marked so has no line: the words are for a score alone.
  it('is for a score alone', () => {
    expect(savesLine([{ rolls: { save: { die: 'd20', pass: 'addModifier' } } }])).toBeNull();
  });
});

describe('a level given and not taken', () => {
  const who = (id: string, name: string, level: number) => ({ id, name, level }) as ShareFolk;
  const odo = who('o', 'Odo', 3);
  const wren = who('w', 'Wren', 3);
  const pip = who('p', 'Pip', 1);

  // Purpose: the GM reads whose level waits, one sentence for each level; a level taken since is no stop.
  it('names who it waits for', () => {
    expect(notTakenWords([odo, wren], new Map([['o', [4]]]))).toBe('Odo has not taken level 4 yet.');
    expect(notTakenWords([odo, wren], new Map([['o', [4]], ['w', [4]]]))).toBe('Odo and Wren have not taken level 4 yet.');
    expect(notTakenWords([odo, pip], new Map([['o', [4]], ['p', [2]]]))).toBe('Pip has not taken level 2 yet. Odo has not taken level 4 yet.');
    expect(notTakenWords([odo, wren], new Map([['o', [3]]]))).toBe('');
  });

  // Purpose: only the levels that stand are read (not taken back), and an unread answer is null, never "none".
  it('reads the levels that stand, or nothing at all', async () => {
    const answer = (result: unknown) => {
      const query = { select: () => query, eq: vi.fn(() => query), then: (done: (r: unknown) => void) => done(result) };
      return { db: { from: () => query } as unknown as Db, eq: query.eq };
    };
    const read = answer({ data: [{ actor_id: 'o', level: 3 }, { actor_id: 'o', level: 4 }], error: null });
    expect(await loadGivenLevels(read.db, 'camp')).toEqual(new Map([['o', [3, 4]]]));
    expect(read.eq.mock.calls).toEqual([['campaign_id', 'camp'], ['class_index', 0], ['undone', false]]);
    expect(await loadGivenLevels(answer({ data: null, error: { message: 'no' } }).db, 'camp')).toBeNull();
  });
});

describe('the usual age, height and weight of a class that is a kindred (124-6)', () => {
  const usual = { age: { base: 40, dice: '2d6', unit: 'years' }, height: { base: 48, dice: '2d4', unit: 'in' }, weight: { base: 120, dice: '4d10', unit: 'lb' } };
  const kin = (data: Record<string, unknown>) => ({ packEntryId: 'kin', name: 'Stone kin', data: { id: 'kin', abilities: [{ name: 'Slow' }], ...data } });
  const klass = { data: { id: 'kin-class', race: 'kin' } };

  // Purpose: the class takes the kindred's place, and the Details step still starts at the kindred's usual figures.
  it('are the kindred’s', () => {
    const played = raceAsPlayed(kin({ usual }), klass)!;
    expect(played.data).not.toHaveProperty('abilities');
    expect(physicalOf(played)).toEqual(physicalOf(kin({ usual })));
    expect(physicalOf(played).map((p) => [p.key, p.usual?.start])).toEqual([['age', 47], ['height', 53], ['weight', 140]]);
  });

  // Purpose: a book that asks for none of them gets no tile and no step.
  it('are not asked for where the book gives none', () => {
    const played = raceAsPlayed(kin({}), klass)!;
    expect(physicalOf(played)).toEqual([]);
    expect(detailsStepExists(played, NO_TABLES)).toBe(false);
  });
});
