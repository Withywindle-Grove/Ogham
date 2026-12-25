// What the trap's screens say (scene-build SB24; #1697). Invented names. A space that never breaks is written "~" here.
import { describe, expect, it } from 'vitest';
import { TEST_UNITS } from '../testing/travel.ts';
import { alertWords, applyCountWords, applyWords, effectWords, sprungWords } from './trapWords.ts';

const TURNS = { seconds: 1800, unit: 'turn' };
const shown = (words: string) => words.replaceAll('\u00a0', '~');

describe('the button of "Who is caught?"', () => {
  // Purpose (97-G75; reading 3): it names up to three people, counts from four, and says when no one is caught.
  it('names up to three, counts from four', () => {
    expect(applyWords([])).toBe('No one is caught');
    expect(applyWords(['Ash'])).toBe('Apply to Ash');
    expect(applyWords(['Ash', 'Wren'])).toBe('Apply to Ash and Wren');
    expect(applyWords(['Ash', 'Wren', 'Tam'])).toBe('Apply to Ash, Wren and Tam');
    expect(applyWords(['Ash', 'Wren', 'Tam', 'Mutt'])).toBe('Apply to 4 people');
  });

  // Purpose (97-H31): where the names don't fit on its line it counts, one long name too.
  it('counts where the names do not fit', () => {
    expect([applyCountWords([]), applyCountWords(['Ash']), applyCountWords(['Ash', 'Wren'])]).toEqual(['No one is caught', 'Apply to 1 person', 'Apply to 2 people']);
  });

  // Purpose: the toast after it says who the trap caught, or that it caught no one.
  it('is followed by who was caught', () => {
    expect(sprungWords('Loose planks', ['Ash', 'Wren'])).toBe('Loose planks caught Ash and Wren.');
    expect(sprungWords('Loose planks', ['Ash', 'Wren', 'Tam', 'Mutt'])).toBe('Loose planks caught 4 people.');
    expect(sprungWords('Loose planks', [])).toBe('Loose planks was sprung. It caught no one.');
  });
});

describe('an effect’s tag', () => {
  // Purpose (97-G75): the effect with its time; one until rest says so, and one with no time is its name alone.
  it('says the effect and its time', () => {
    const tag = (timer: typeof TURNS | null, untilRest = false) => shown(effectWords('On fire', { timer, untilRest }, TEST_UNITS));
    expect([tag(TURNS), tag({ seconds: 600, unit: 'turn' }), tag(null, true), tag(null)]).toEqual(['On fire, 3~turns', 'On fire, 1~turn', 'On fire, until rest', 'On fire']);
  });
});

describe('the alert’s second line', () => {
  const fire = { name: 'On fire', stacks: 1, time: TURNS };
  const line = (...from: Parameters<typeof alertWords> extends [infer A, ...unknown[]] ? [A, string?] : never) => shown(alertWords(from[0], TEST_UNITS, from[1]));

  // Purpose (97-P36, 97-Q17): the damage, then each effect with its time, a number never parted from its unit; with no
  // damage only the effects, with no effect only the damage, and with neither no line at all.
  it('says the damage and the effects, and nothing where there are none', () => {
    expect(line({ damage: 4, effects: [fire] })).toBe('4~damage taken. On fire for 3~turns.');
    expect(line({ damage: 0, effects: [fire] })).toBe('On fire for 3~turns.');
    expect(line({ damage: 4, effects: [] })).toBe('4~damage taken.');
    expect(line({ damage: 0, effects: [] })).toBe('');
  });

  // Purpose: a status with a hidden time comes with none, so the line gives none; a stack is counted; the GM's own words
  // end as a sentence, once.
  it('says a stack, no time where none came, and the GM’s own words as a sentence', () => {
    expect(line({ damage: 0, effects: [{ name: 'Weary', stacks: 2, time: null }, { words: 'Save vs poison' }, { words: 'Your lamp is out!' }] })).toBe('Weary ×2. Save vs poison. Your lamp is out!');
  });

  // Purpose (reading 9): it begins with the character's name for a player with two, and says none where none is known.
  it('begins with whose it is, where a name is given', () => {
    expect(line({ damage: 4, effects: [] }, 'Wren')).toBe('Wren: 4~damage taken.');
    expect(line({ damage: 0, effects: [] }, 'Wren')).toBe('Wren.');
    expect(line({ damage: 4, effects: [] }, undefined)).toBe('4~damage taken.');
  });
});
