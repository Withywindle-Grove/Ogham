// The trap card's rules (DT5 of docs/specs/dungeon-turn.md; #951; stories 43 to 47). Seam 1, pure. Invented hazards,
// rooms and people (hard rule 2).
// What it checks, in plain words:
//   * only a hazard the pack gives a chance asks, and only while it is not found (its look shown) nor answered on this
//     visit;
//   * the card's words: "<name> in <key>", "Springs on 1–3 on d8", and on whom, the front of the marching order;
//   * the front row is read from the group's marching order as it shows (who has left is dropped, newcomers at the back).
import { describe, expect, it } from 'vitest';
import type { PackHazard } from './hazards.ts';
import { frontOf, TRAP_WORDS, trapKey, trapsToAsk } from './traps.ts';

const hazard = (over: Partial<PackHazard> = {}): PackHazard => ({
  name: 'The sinking flagstone',
  appearance: 'One flagstone sits low',
  trigger: 'Stepped on',
  effect: 'Mud floods in',
  chance: { die: 'd8', on: [1, 2, 3] },
  on: 'first',
  source: null,
  ...over,
});

describe('which traps ask on entering', () => {
  // Purpose (stories 43, 44): a hazard with a chance asks, with its title, its chance words and on whom; one with no
  // chance never asks.
  it('asks for a hazard with a chance, never for one without', () => {
    const asks = trapsToAsk({
      visitId: 'visit-1',
      key: '3',
      hazards: [hazard(), hazard({ name: 'A draught of bad air', chance: null, appearance: null })],
      found: new Set(),
      answered: new Set(),
    });
    expect(asks).toEqual([
      {
        checkKey: 'trap:visit-1:hazard-0',
        hazardKey: 'hazard-0',
        name: 'The sinking flagstone',
        title: 'The sinking flagstone in 3',
        chance: '1–3 on d8',
        die: 'd8',
        onFirst: true,
        trigger: 'Stepped on',
        effect: 'Mud floods in',
        source: null,
      },
    ]);
  });

  // Purpose (story 47): a trap found and shown to the players (its eye open) asks no more.
  it('asks nothing for a trap already shown', () => {
    expect(trapsToAsk({ visitId: 'visit-1', key: '3', hazards: [hazard()], found: new Set(['hazard-0']), answered: new Set() })).toEqual([]);
  });

  // Purpose (story 45): a trap answered Sprung or Not sprung on this visit asks no more on it; a new visit asks again.
  it('asks once per visit', () => {
    const answered = new Set([trapKey('visit-1', 'hazard-0')]);
    expect(trapsToAsk({ visitId: 'visit-1', key: '3', hazards: [hazard()], found: new Set(), answered })).toEqual([]);
    expect(trapsToAsk({ visitId: 'visit-2', key: '3', hazards: [hazard()], found: new Set(), answered })).toHaveLength(1);
  });

  // Purpose: a place with no key is named alone, and a hazard with no `on` says on no one.
  it('names a place with no key, and a trap on no one', () => {
    const [ask] = trapsToAsk({ visitId: 'v', key: null, hazards: [hazard({ on: null, chance: { die: null, on: [1] } })], found: new Set(), answered: new Set() });
    expect(ask!.title).toBe('The sinking flagstone');
    expect(ask!.chance).toBe('1');
    expect(ask!.die).toBeNull();
    expect(ask!.onFirst).toBe(false);
  });
});

describe('the front of the marching order', () => {
  // Purpose (story 44): the front row of the group's order, as the order shows it; with no order, whoever is first by
  // the party's own order.
  it('reads the front row, dropping who has left', () => {
    expect(frontOf([['gone', 'wenna'], ['orrin']], ['wenna', 'orrin'])).toEqual(['wenna']);
    expect(frontOf([['wenna', 'orrin'], ['pell']], ['wenna', 'orrin', 'pell'])).toEqual(['wenna', 'orrin']);
    expect(frontOf([], ['pell', 'wenna'])).toEqual(['pell']);
    expect(frontOf([], [])).toEqual([]);
  });
});

describe('the card’s words', () => {
  // Purpose (82-8): the counter, the chance line and the on-whom line as the frame writes them, with commas only.
  it('says who entered, the chance and on whom', () => {
    expect(TRAP_WORDS.entered(null, '3. Chapel')).toBe('The party entered 3. Chapel');
    expect(TRAP_WORDS.entered('Group 2', '3. Chapel')).toBe('Group 2 entered 3. Chapel');
    expect(TRAP_WORDS.springs('1–3 on d8')).toBe('Springs on 1–3 on d8');
    expect(TRAP_WORDS.on(['Wenna'])).toBe('On whoever walks first: Wenna (front).');
    expect(TRAP_WORDS.on(['Wenna', 'Orrin'])).toBe('On whoever walks first: Wenna and Orrin (front).');
    expect(TRAP_WORDS.on([])).toBe('On whoever walks first.');
    expect(TRAP_WORDS.words('The pit')).toBe('The pit’s words');
  });
});
