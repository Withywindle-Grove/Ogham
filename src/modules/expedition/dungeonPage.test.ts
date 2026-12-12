// The words of the GM's place page in a dungeon (DT6, #952; frame 82-1). In plain words:
//   * "From the book" reads the place's read-aloud words, and nothing where the place has none;
//   * the encounter check tile says how often and on which turn it next falls due, with its chance in the app's words
//     (so the die's glyph can stand before it), a comma where the frame draws a middle dot;
//   * a place's own "none" reads "None here"; a check raised on each move names no turn;
//   * Start encounter names a room's one creature, and stays plain where there are several.
import { describe, expect, it } from 'vitest';
import type { Check, Mode } from './modes.ts';
import { checkTileWords, meetWords, nextCheckStep, readAloudOf } from './dungeonPage.ts';

const units = { round: 10, turn: 600, hour: 3600, day: 86400, week: 604800 };
const delve = { id: 'delve', name: 'Dungeon', step: { value: 1, unit: 'turn' } } as Mode;
const every2: Pick<Check, 'every'> = { every: { value: 2, unit: 'turn' } };

describe('the place page in a dungeon', () => {
  it('reads the read-aloud words, trimmed, and nothing where the place has none', () => {
    expect(readAloudOf({ playerView: { text: '  Water drips from the vault.  ' } })).toBe('Water drips from the vault.');
    expect(readAloudOf({ playerView: { text: '   ' } })).toBeNull();
    expect(readAloudOf({ playerView: {} })).toBeNull();
    expect(readAloudOf({})).toBeNull();
    expect(readAloudOf(null)).toBeNull();
  });

  it('gives the turn a check next falls due on, from the expedition’s start', () => {
    // Turn 14 (13 turns in): every 2 turns falls on turns 1, 3, … 15.
    expect(nextCheckStep(every2, delve, { startedAt: 0 }, 600 * 13, units)).toBe('turn 15');
    // On turn 15 itself the check has run: next on turn 17.
    expect(nextCheckStep(every2, delve, { startedAt: 0 }, 600 * 14, units)).toBe('turn 17');
    // A check with no `every` falls each turn.
    expect(nextCheckStep({ every: null }, delve, { startedAt: 0 }, 600 * 13, units)).toBe('turn 15');
    // A mode counted in parts of the day has no count.
    expect(nextCheckStep(every2, { ...delve, step: { value: 1, unit: 'partOfDay' } } as Mode, { startedAt: 0 }, 0, units)).toBeNull();
  });

  it('says how often, the next turn and the chance on the tile', () => {
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: { die: 'd8', on: [1] } }, 'turn 16')).toEqual({ figure: 'Every 2 turns', line: 'Next on turn 16, 1 on d8' });
    expect(checkTileWords({ every: null, chance: { die: 'd6', on: [1, 2] } }, 'turn 3')).toEqual({ figure: 'Every turn', line: 'Next on turn 3, 1–2 on d6' });
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: null, byTerrain: true }, null)).toEqual({ figure: 'Every 2 turns', line: 'by terrain' });
    expect(checkTileWords({ every: { value: 2, unit: 'turn' }, chance: null }, null)).toEqual({ figure: 'Every 2 turns', line: null });
  });

  it('reads a place’s own "none" as None here, and names no turn for a check raised on each move', () => {
    expect(checkTileWords({ every: null, chance: null, none: true }, 'turn 16')).toEqual({ figure: 'None here', line: null });
    expect(checkTileWords({ every: null, chance: { die: 'd6', on: [1] }, eachMove: true }, 'turn 16')).toEqual({ figure: 'On every move', line: '1 on d6' });
    expect(checkTileWords(null, 'turn 16')).toBeNull();
  });

  it('names a room’s one creature on Start encounter, with its count', () => {
    expect(meetWords([{ name: 'Bog lurker', count: null }])).toBe('Start encounter: Bog lurker');
    expect(meetWords([{ name: 'Bog lurker', count: '3' }])).toBe('Start encounter: Bog lurker ×3');
    expect(meetWords([{ name: 'Bog lurker', count: '2d4' }])).toBe('Start encounter: Bog lurker, 2d4');
    expect(meetWords([{ name: 'Bog lurker', count: null }, { name: 'Mud crab', count: null }])).toBe('Start encounter');
  });
});
