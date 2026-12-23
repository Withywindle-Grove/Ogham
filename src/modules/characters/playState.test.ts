import { describe, expect, it } from 'vitest';
import { abilityUsesLine, itemPowerUsesWords, itemPowersOf } from './itemPowers.ts';
import { limitedAbilities, powersWithUses, preparedByLevel, preparedProblem, readPlay, slotsOf, spellLine, spellListOf, traitsWithUsesOf } from './playState.ts';

// Invented content only (hard rule 2).
describe('what a character has prepared and spent (Player screen redesign, ruled 2026-10-26)', () => {
  // Nothing stored also says there is no row yet (`noRow`), so a first Use or pin keeps its toast (review of #1337).
  it('reads the stored row, dropping anything malformed; nothing stored reads as empty, with no row', () => {
    expect(readPlay(null)).toEqual({ pins: [], prepared: [], usesSpent: {}, acOverride: null, formId: null, chosen: null, spellsCast: {}, restedOnce: false, noRow: true });
    expect(
      readPlay({
        prepared: [{ spell: 'glimmer', level: 1 }, { spell: 3, level: 1 }, { spell: 'mist', level: 1.5 }],
        uses_spent: { 'Ember ward': 2, Broken: 'x', Zero: 0 },
        ac_override: 7,
        form_id: 'dusk-phase',
      }),
    ).toEqual({ pins: [], prepared: [{ spell: 'glimmer', level: 1 }], usesSpent: { 'Ember ward': 2 }, acOverride: 7, formId: 'dusk-phase', chosen: null, spellsCast: {}, restedOnce: true });
    // The class form (eq-8): blank or odd reads as not switched.
    expect(readPlay({ form_id: ' ' }).formId).toBeNull();
    expect(readPlay({ form_id: 4 }).formId).toBeNull();
    // An AC set by hand that isn't a whole number reads as not set.
    expect(readPlay({ ac_override: 7.5 }).acOverride).toBeNull();
    expect(readPlay({ ac_override: -3 }).acOverride).toBe(-3);
    // Rested once (fsr-4): only a row that says false, or no row at all, reads as not rested; a row read without the
    // column counts as rested, as every row made before it did (fsr-13).
    expect(readPlay({ rested_once: false }).restedOnce).toBe(false);
    expect(readPlay({ rested_once: true }).restedOnce).toBe(true);
    expect(readPlay({}).restedOnce).toBe(true);
  });

  it('slots come from the class progression; the class list by spell level', () => {
    expect(slotsOf({ spellSlots: [2, 1, 0] })).toEqual([2, 1, 0]);
    expect(slotsOf({})).toEqual([]);
    const lists = [{ packEntryId: 'warden-list', data: { levels: [{ level: 1, spells: ['glimmer', 'mist'] }, { level: 2, spells: ['beacon'] }] } }];
    expect(spellListOf({ spellcasting: { listId: 'warden-list' } }, lists)).toEqual(
      new Map([
        [1, ['glimmer', 'mist']],
        [2, ['beacon']],
      ]),
    );
    expect(spellListOf({}, lists).size).toBe(0);
  });

  it('prepared spells must fit the slots, a spell prepared twice taking two', () => {
    expect(preparedProblem([{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }], [2])).toBeNull();
    expect(preparedProblem([{ spell: 'glimmer', level: 1 }, { spell: 'mist', level: 1 }], [1])).toBe('Level 1 has 1 slot; take one off first.');
    expect(preparedProblem([{ spell: 'beacon', level: 2 }], [2])).toBe('There are no level 2 slots yet.');
  });

  it("a spell's line: name, duration worked out at this level, range", () => {
    expect(spellLine('Glimmer', { duration: { formula: '2 + level', unit: 'turn' }, range: '30 ft' }, 3)).toBe('Glimmer, 5 turns, 30 ft');
    expect(spellLine('Mist', { duration: { formula: '1', unit: 'round' } }, 3)).toBe('Mist, 1 round');
    expect(spellLine('Beacon', { duration: 'Until dawn', range: 'Touch' }, 1)).toBe('Beacon, Until dawn, Touch');
    expect(spellLine('Hush', {}, 1)).toBe('Hush');
  });

  it('prepared spells by level, highest first', () => {
    expect(preparedByLevel([{ spell: 'glimmer', level: 1 }, { spell: 'beacon', level: 2 }, { spell: 'mist', level: 1 }])).toEqual([
      { level: 2, spells: ['beacon'] },
      { level: 1, spells: ['glimmer', 'mist'] },
    ]);
  });

  it('limited-use powers: the class and race abilities that give uses, from their level', () => {
    const klass = {
      abilities: [
        { name: 'Ember ward', uses: 2, refill: 'day', note: 'Keeps a flame alight in the rain.' },
        { name: 'Lantern lore', note: 'No uses: always on.' },
        { name: 'Beacon call', fromLevel: 5, uses: 1 },
        { name: 'Long watch', uses: { byLevel: [{ level: 1, count: 1 }, { level: 3, count: 2 }], per: 'rest' } },
      ],
    };
    const race = { abilities: [{ name: 'Reed step', uses: { count: 1, per: 'adventure' } }] };
    expect(limitedAbilities(klass, race, 3)).toEqual([
      { name: 'Ember ward', uses: 2, refill: 'day', note: 'Keeps a flame alight in the rain.', from: 'class' },
      { name: 'Long watch', uses: 2, refill: 'rest', note: '', from: 'class' },
      { name: 'Reed step', uses: 1, refill: 'adventure', note: '', from: 'race' },
    ]);
    expect(limitedAbilities(null, null, 3)).toEqual([]);
  });

  // Purpose: a power keeps its note's blocks for its pop-up (72-B2), its words on one line for its row, and the page
  // the pack names: its own, else its class's or kindred's.
  it('limited-use powers keep a note’s blocks and the page it is from', () => {
    const note = { blocks: [{ p: 'Raise the light.' }, { h: 'What answers' }] };
    const klass = { source: 'p. 20', abilities: [{ name: 'Quell the drowned', uses: 3, note, source: 'p. 22' }, { name: 'Ember ward', uses: 1, note: 'Plain words.' }] };
    const [quell, ward] = limitedAbilities(klass, null, 1);
    expect(quell!.noteBlocks?.blocks.map((b) => b.kind)).toEqual(['p', 'h']);
    expect(quell!.note).toMatch(/^Raise the light\./);
    expect(quell!.page).toBe('p. 22');
    expect(ward).not.toHaveProperty('noteBlocks');
    expect(ward!.page).toBe('p. 20');
  });
});

describe('the Traits rows with uses (dec-13 C12; the automatic review of #1021)', () => {
  // Invented names (hard rule 2).
  const klass = { abilities: [{ name: 'Steady flame', uses: 1, per: 'day' }, { name: 'Late lamp', uses: 2, per: 'day', fromLevel: 5 }] };
  const rows = traitsWithUsesOf(klass, null, 3, powersWithUses([{ name: 'Reed whistle', note: '', uses: { count: 2, per: 'rest' } }, { name: 'Bog sense', note: '' }]));

  // Purpose: the picked entries' powers with uses read as Traits rows (from "trait"); one without uses is no row.
  it('reads the picked powers with uses as Traits rows', () => {
    expect(rows.map((a) => [a.name, a.from])).toEqual([
      ['Steady flame', 'class'],
      ['Reed whistle', 'trait'],
    ]);
  });
});

// Spec setting-format A-D12, ticket #365: a spell list naming a spell's old id (the spell's `replaces`) lists the
// renamed spell, resolved through `resolveReplaced` after the list's own lookup fails. Invented: "old-hush" is now "song-04".
describe('a spell list naming an old id', () => {
  // Purpose: Prepare's class list gives the renamed spell's id, so the spell is found and chosen by it.
  it('lists the renamed spell', () => {
    const lists = [{ packEntryId: 'warden-list', data: { levels: [{ level: 1, spells: ['glimmer', 'old-hush'] }] } }];
    const spells = [
      { kind: 'spell', packEntryId: 'glimmer', name: 'Glimmer', data: {} },
      { kind: 'spell', packEntryId: 'song-04', name: 'Hush', data: { replaces: ['old-hush'] } },
    ];
    expect(spellListOf({ spellcasting: { listId: 'warden-list' } }, lists, spells).get(1)).toEqual(['glimmer', 'song-04']);
    expect(spellListOf({ spellcasting: { listId: 'warden-list' } }, lists).get(1)).toEqual(['glimmer', 'old-hush']);
  });
});

// Invented content only (hard rule 2).
describe("an item's powers with uses (RC-10, #988; 07 items[].abilities {name, note, uses})", () => {
  const blade = { name: 'Thornhilt blade', details: { abilities: [{ name: 'Bolster courage', note: 'Casts Unmake fear', uses: { count: 1, per: 'day' } }] } };

  it('reads each carried item’s abilities with uses as powers, keyed "<item>: <power>", as a class ability is read', () => {
    expect(itemPowersOf([blade], 1)).toEqual([{ name: 'Thornhilt blade: Bolster courage', uses: 1, refill: 'day', note: 'Casts Unmake fear', from: 'item' }]);
  });

  it('reads uses by level at the holder’s level, and leaves out an ability with no uses, no name, or not yet reached', () => {
    const horn = {
      name: 'Bone horn',
      details: {
        abilities: [
          { name: 'Call the geese', note: '', uses: { byLevel: [{ level: 1, count: 1 }, { level: 4, count: 2 }], per: 'rest' } },
          { name: 'Hum', note: 'No uses' },
          { note: 'No name', uses: { count: 1, per: 'day' } },
        ],
      },
    };
    expect(itemPowersOf([horn], 5).map((p) => [p.name, p.uses, p.refill])).toEqual([['Bone horn: Call the geese', 2, 'rest']]);
    expect(itemPowersOf([horn], 2).map((p) => p.uses)).toEqual([1]);
  });

  it('shows a power once when two lines of the same item are carried, and nothing for an item with no abilities', () => {
    expect(itemPowersOf([blade, blade, { name: 'Rope', details: {} }], 1)).toHaveLength(1);
    expect(itemPowersOf([], 1)).toEqual([]);
  });

  // Purpose: the words a screen reader hears for a pinned item power's uses (lsc-6: on screen they are embers) say what
  // is left, "today" for a day's uses, when they come back otherwise.
  it('says what is left in the heard words: today for a day’s uses, when they come back otherwise', () => {
    expect(itemPowerUsesWords({ uses: 1, refill: 'day' }, 0)).toBe('1 of 1 left today');
    expect(itemPowerUsesWords({ uses: 1, refill: 'day' }, 1)).toBe('None of 1 left today');
    expect(itemPowerUsesWords({ uses: 3, refill: 'rest' }, 1)).toBe('2 of 3 left, back each rest');
    expect(itemPowerUsesWords({ uses: 2, refill: '' }, 0)).toBe('2 of 2 left');
  });

  // Purpose: the Uses line of an ability's pop-up (72-B2) says what is left as the frame writes it, and who says when
  // the uses come back where the pack doesn't.
  it('writes an ability’s Uses line: what is left, and who gives them back where the pack doesn’t say', () => {
    expect(abilityUsesLine({ uses: 3, refill: 'day' }, 2)).toBe('1 of 3 left today');
    expect(abilityUsesLine({ uses: 3, refill: 'day' }, 3)).toBe('None of 3 left today');
    expect(abilityUsesLine({ uses: 999, refill: 'rest' }, 998)).toBe('1 of 999 left, back each rest');
    expect(abilityUsesLine({ uses: 2, refill: ' ' }, 0)).toBe('2 of 2 left. Your GM says when they come back.');
  });
});
