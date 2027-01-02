// Describing an entry in plain words for the setting-rules browser. Invented content only.
import { describe, expect, it } from 'vitest';
import { BOOKKEEPING_KEYS, STAT_BLOCK_BEHAVIOUR_KEYS, describeEntry, hasFormula, sourceLine } from './describe.ts';
import type { PackEntry } from './packFile.ts';
import { layOutStatBlock } from './statBlockLayout.ts';

const names: Record<string, string> = { 'lantern-warden': 'Lantern Warden', 'warden-xp': 'Warden XP', torch: 'Torch', glimmer: 'Glimmer' };
const nameOf = (id: string) => names[id];
const entry = (kind: PackEntry['kind'], data: Record<string, unknown>): PackEntry => ({
  kind,
  packEntryId: String(data.id),
  name: String(data.name ?? data.id),
  data,
});

describe('describing an entry', () => {
  // Purpose: the rules browser shows no raw list of a class's or a kindred's attacks of the body (#2601): the ability's own
  // words say them.
  it('leaves out the attacks of the body, of the entry and of its abilities', () => {
    const attacks = [{ id: 'stone-fists', name: 'Stone fists', damage: '1d3', kind: 'melee' }];
    for (const kind of ['class', 'race'] as const) {
      const described = JSON.stringify(describeEntry(entry(kind, { id: 'bog-folk', name: 'Bog folk', attacks, abilities: [{ name: 'Hands of stone', note: 'Hard as river stone.', attacks }] }), nameOf));
      expect(described).toContain('Hard as river stone.');
      expect(described).not.toMatch(/stone-fists|Stone fists|1d3/);
    }
  });

  it('a class reads as plain labelled lines, with ids shown as names and notes kept apart', () => {
    const described = describeEntry(
      entry('class', { id: 'lantern-warden', name: 'Lantern Warden', xpTableId: 'warden-xp', hitDie: 'd8', fields: { 'Prime stat': 'WIS' }, notes: 'Keeps the lamps lit.' }),
      nameOf,
    );
    expect(described.notes).toEqual(['Keeps the lamps lit.']);
    expect(described.lines).toEqual([
      { label: 'XP table', value: 'Warden XP' },
      { label: 'Hit die', value: 'd8' },
      { label: 'Prime stat', value: 'WIS' },
    ]);
  });

  // Purpose: a trait list's entry reads in the rules browser as before when its pack gives it a spread (#1830).
  it("a trait list never lists its entries' spreads as fields", () => {
    const list = (more: object) => describeEntry(entry('traitList', { id: 'trades', name: 'Trades', entries: [{ id: 'eeler', name: 'Eeler', notes: 'Knows every weir.', ...more }] }), nameOf);
    const described = list({ spread: { blocks: [{ p: 'Eelers mend their own nets.' }] } });
    expect(described).toEqual(list({}));
    expect(JSON.stringify(described)).toContain('Knows every weir.');
  });

  // Purpose: a class's, a kindred's or a patron's spread and after-level text (FX2-10, B12; #1830) are its pages, never
  // listed as fields in the rules browser or today's class pop-up; the entry's other fields still read as before.
  it('a class, a kindred and a patron never list their spread or after-level text as fields', () => {
    const spreadFields = { spread: { blocks: [{ p: 'A lantern warden tends the lamps.' }] }, afterLevel: [{ level: 5, text: 'The warden lights a lamp with a word.' }] };
    for (const kind of ['class', 'race', 'patron'] as const) {
      const described = describeEntry(entry(kind, { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd8', ...spreadFields }), nameOf);
      expect(described.lines).toEqual([{ label: 'Hit die', value: 'd8' }]);
      expect(JSON.stringify(described)).not.toContain('lamps');
    }
  });

  it('an item shows its value as money, leaves out empty parts, and says yes or no', () => {
    const described = describeEntry(
      entry('item', { id: 'rope', name: 'Rope', category: 'gear', weightCoin: 50, value: { gp: 1 }, container: null, lightTypeId: null, notes: '', cursed: false }),
      nameOf,
    );
    expect(described.notes).toEqual([]);
    expect(described.lines).toEqual([
      { label: 'Category', value: 'Gear' },
      { label: 'Weight (coins)', value: '50' },
      { label: 'Value', value: '1 gp' },
      { label: 'Cursed', value: 'No' },
    ]);
  });

  // Purpose (#571): a value or a cost of 1,000 or more has a comma between its thousands, in each coin; an amount that is
  // not whole stays as written.
  it('a price of 1,000 or more has its comma', () => {
    const linesOf = (data: Record<string, unknown>) => describeEntry(entry('item', { id: 'lantern-barge', name: 'Lantern barge', ...data }), nameOf).lines;
    expect(linesOf({ value: { heron: 12500, bit: 5 } })).toEqual([{ label: 'Value', value: '12,500 heron, 5 bit' }]);
    expect(linesOf({ value: { heron: 1250.5 } })).toEqual([{ label: 'Value', value: '1250.5 heron' }]);
    expect(linesOf({ costGp: 12500 })).toEqual([{ label: 'Cost (gp)', value: '12,500' }]);
  });

  // Purpose: a stat block's details list its abilities by name and its free-form fields as written; its tags print no
  // row (of-7, 2026-11-20).
  it('a stat block lists its abilities by name, and its free-form fields as they were written', () => {
    const described = describeEntry(
      entry('statBlock', { id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', fields: { AC: '6', Move: '60 ft' }, abilities: [{ name: 'Still water', note: 'Hides well.' }], tags: ['swamp', 'river'] }),
      nameOf,
    );
    expect(described.lines).toEqual([
      { label: 'Hit points', value: '3d8' },
      { label: 'AC', value: '6' },
      { label: 'Move', value: '60 ft' },
      { label: 'Abilities', lines: [{ label: 'Still water', value: 'Hides well.' }] },
    ]);
  });

  it('formulas and durations read as text (working them out comes later)', () => {
    const described = describeEntry(
      entry('spell', { id: 'glimmer', name: 'Glimmer', lists: { 'lantern-warden': 1 }, range: '30 ft', duration: { formula: '2 + level', unit: 'turn' } }),
      nameOf,
    );
    expect(described.lines).toEqual([
      { label: 'Lists', value: 'Lantern Warden 1' },
      { label: 'Range', value: '30 ft' },
      { label: 'Duration', value: '2 + level turns' },
    ]);
    expect(describeEntry(entry('lightType', { id: 'torch', name: 'Torch', duration: 6, unit: 'turn' }), nameOf).lines[0]).toEqual({ label: 'Duration', value: '6' });
    expect(describeEntry(entry('spell', { id: 'x', duration: { value: 1, unit: 'round' } }), nameOf).lines).toEqual([{ label: 'Duration', value: '1 round' }]);
  });

  it('lists of rows get readable labels: by level, by range, or by chance', () => {
    expect(describeEntry(entry('xpTable', { id: 'warden-xp', levels: [{ level: 2, xp: 2000 }] }), nameOf).lines).toEqual([
      { label: 'Levels', lines: [{ label: 'Level 2', value: 'XP 2000' }] },
    ]);
    expect(describeEntry(entry('table', { id: 't', die: 'd6', rows: [{ min: 1, max: 2, result: 'Surprised' }, { min: 3, max: 3, result: 'Calm' }] }), nameOf).lines).toEqual([
      { label: 'Die', value: 'd6' },
      { label: 'Rows', lines: [{ label: '1–2', value: 'Surprised' }, { label: '3', value: 'Calm' }] },
    ]);
    expect(describeEntry(entry('treasureType', { id: 'tt', entries: [{ chance: 40, amount: '2d6 coins' }] }), nameOf).lines).toEqual([
      { label: 'Entries', lines: [{ label: '40%', value: '2d6 coins' }] },
    ]);
  });

  it('players don’t see the fields marked GM-only; the GM sees which they are', () => {
    const cursed = entry('item', { id: 'ring', name: 'Ring', category: 'ring', cursed: true, gmOnly: ['cursed'], fields: { Glow: 'faint' } });
    expect(describeEntry(cursed, nameOf).lines).toEqual([
      { label: 'Category', value: 'Ring' },
      { label: 'Glow', value: 'faint' },
    ]);
    expect(describeEntry(cursed, nameOf, { gm: true }).lines).toEqual([
      { label: 'Category', value: 'Ring' },
      { label: 'Cursed', value: 'Yes' },
      { label: 'Hidden from players', value: 'Cursed' },
      { label: 'Glow', value: 'faint' },
    ]);
  });

  it('a row with a level and a note reads as a sentence', () => {
    const described = describeEntry(entry('class', { id: 'c', abilities: [{ name: 'Lamp lore', fromLevel: 3, notes: 'Knows how long a flame burns.' }] }), nameOf);
    expect(described.lines).toEqual([{ label: 'Abilities', lines: [{ label: 'Lamp lore', value: 'From level 3. Knows how long a flame burns.' }] }]);
  });

  it('at a level, formulas show their worked value beside them; without one, just the formula', () => {
    const glimmer = entry('spell', { id: 'glimmer', duration: { formula: '2 + level', unit: 'turn' }, damage: { formula: 'level d6' }, bonus: { formula: 'level / 2' } });
    expect(describeEntry(glimmer, nameOf, { level: 3 }).lines).toEqual([
      { label: 'Duration', value: '2 + level turns → 5 turns' },
      { label: 'Damage', value: 'level d6 → 3d6' },
      { label: 'Bonus', value: 'level / 2 → 1 (rounded down)' },
    ]);
    expect(describeEntry(entry('spell', { id: 'x', duration: { formula: 'level - 2', unit: 'round' } }), nameOf, { level: 3 }).lines).toEqual([
      { label: 'Duration', value: 'level - 2 rounds → 1 round' },
    ]);
    expect(describeEntry(entry('spell', { id: 'x', duration: { formula: 'level + strength', unit: 'turn' } }), nameOf, { level: 3 }).lines).toEqual([
      { label: 'Duration', value: 'level + strength turns' },
    ]);
  });

  it('knows whether an entry has formulas (so the level picker shows only then)', () => {
    expect(hasFormula(entry('spell', { id: 'x', duration: { formula: '2 + level', unit: 'turn' } }))).toBe(true);
    expect(hasFormula(entry('class', { id: 'c', progression: [{ level: 2, saves: { a: { formula: '10 - level' } } }] }))).toBe(true);
    expect(hasFormula(entry('item', { id: 'rope', weightCoin: 50 }))).toBe(false);
  });

  it('deeply nested values still show, flattened to text', () => {
    const described = describeEntry(entry('class', { id: 'c', a: { b: { c: { d: { e: 'deep' } } } } }), nameOf);
    expect(JSON.stringify(described.lines)).toContain('deep');
  });
});

describe("the app's own bookkeeping never prints (test feedback 2026-11-19, A4)", () => {
  const bookkeeping = { pinnedFrom: 'fen-rules', convertedFrom: 'old-fen-rules', sameAs: 'reed-lamp', imageId: 'fen-lamp-picture', turnAs: 3 };
  const lamp = entry('item', { id: 'lantern', name: 'Fen lantern', category: 'light', weightCoin: 30, ...bookkeeping });

  // Purpose: an item pinned from another pack shows no "Pinned from" row in its pop-up, for a player or the GM.
  it('an item carrying pinnedFrom shows no "Pinned from" row, for a player or the GM', () => {
    for (const gm of [false, true]) {
      const labels = describeEntry(lamp, nameOf, { gm }).lines.map((l) => l.label);
      expect(labels).not.toContain('Pinned from');
      expect(labels).toEqual(['Category', 'Weight (coins)']);
    }
  });

  // Purpose: each bookkeeping key on its own, on any kind of entry, prints no row of the entry's details.
  it.each(BOOKKEEPING_KEYS)('%s prints no row on an item, a class or a stat block', (key) => {
    for (const kind of ['item', 'class', 'statBlock'] as const) {
      expect(describeEntry(entry(kind, { id: 'x', name: 'Fen thing', [key]: 'fen-rules' }), nameOf, { gm: true }).lines).toEqual([]);
    }
  });

  // Purpose: the stat block hides the same list, so the two never drift apart.
  it("the stat block's leftover lines hide every key on the shared list", () => {
    const shown = layOutStatBlock({ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', ...bookkeeping, group: 'Reed folk' }, null);
    expect(shown.rest.map((l) => l.label)).toEqual(['Group']);
  });

  // Purpose: the list names the keys the plan calls the app's own, starting with sn-1b's pinnedFrom, with of-7's tags
  // and baseId, B15's truthPiece (an item line's pointer to its truth's piece), fxl-5's part and replaces (ids), PF6's
  // imageAlt and imageTitle (a named picture's words, kept by the import), bookPictures, those of a place's text, #2242's
  // innList (which inn's list an item is on), and startsUnidentified, a switch for the app (#2359).
  it('the shared list holds pinnedFrom, convertedFrom, sameAs, startsUnidentified, imageId, imageAlt, imageTitle, bookPictures, innList, turnAs, tags, baseId, truthPiece, part and replaces', () => {
    expect([...BOOKKEEPING_KEYS].sort()).toEqual(['baseId', 'bookPictures', 'convertedFrom', 'imageAlt', 'imageId', 'imageTitle', 'innList', 'part','pinnedFrom', 'replaces', 'sameAs', 'startsUnidentified', 'tags', 'truthPiece', 'turnAs']);
  });
});

describe("a magic item's details (#2359)", () => {
  const ring = (properties: unknown[], more: Record<string, unknown> = {}) => describeEntry(entry('item', { id: 'ring', appearsAs: 'Bronze ring', startsUnidentified: true, properties, ...more }), nameOf, { gm: true }).lines;
  const CARRIED = { name: 'While carried', note: 'The wearer breathes under water.' };

  // Purpose: the words players see are under "Appearance", and the app's switch prints no row.
  it('heads what players see "Appearance", and says nothing of starting unidentified', () => {
    expect(ring([])).toEqual([{ label: 'Appearance', value: 'Bronze ring' }]);
  });

  // Purpose: the name of the only property is a second heading, so its words stand beside "Properties" alone.
  it('leaves out the name of the only property', () => {
    expect(ring([CARRIED])).toContainEqual({ label: 'Properties', value: 'The wearer breathes under water.' });
  });

  // Purpose: a name tells two properties apart, so both stay; a property that is only a name still shows it.
  it('keeps the names of two properties, and of one with no words', () => {
    const two = JSON.stringify(ring([CARRIED, { name: 'Once a day', note: 'It calls a fog.' }]));
    for (const word of ['While carried', 'Once a day', 'It calls a fog.']) expect(two).toContain(word);
    expect(JSON.stringify(ring([{ name: 'Waterproof' }]))).toContain('Waterproof');
  });
});

describe("an entry's details: no ids, and an item's Slot and Category in words (fxl-5; fixes loop FX3, #657)", () => {
  const ids = { part: 'rz-arms-and-armour', replaces: ['rz-reed-hook', 'reed-hook-2'] };

  // Purpose: `part` and `replaces` give no row on an item, a stat block, a table and a class, for a player or the GM.
  it('part and replaces give no line on an item, a stat block, a table and a class', () => {
    for (const kind of ['item', 'statBlock', 'table', 'class'] as const) {
      for (const gm of [false, true]) {
        const labels = describeEntry(entry(kind, { id: 'x', name: 'Reed cutter', ...ids, weightCoin: 30 }), nameOf, { gm }).lines.map((l) => l.label);
        expect(labels).toEqual(['Weight (coins)']);
      }
    }
  });

  // Purpose: the keys are hidden at the entry's own level only: a nested row named `part` still shows.
  it('a nested part is untouched', () => {
    const lines = describeEntry(entry('class', { id: 'x', abilities: [{ name: 'Lamp lore', part: 'the second half' }] }), nameOf).lines;
    expect(lines).toEqual([{ label: 'Abilities', lines: [{ label: 'Lamp lore', value: 'Part the second half' }] }]);
  });

  // Purpose: an item's Slot reads the app's own word with a capital, and a word outside the four with a capital first letter.
  it('Slot reads Armour, Shield, Hand and Worn, and an unknown word with a capital', () => {
    const slot = (word: string) => describeEntry(entry('item', { id: 'x', slot: word }), nameOf).lines;
    expect(['armour', 'shield', 'hand', 'worn', 'ring finger'].map((word) => slot(word)[0]!.value)).toEqual(['Armour', 'Shield', 'Hand', 'Worn', 'Ring finger']);
    expect(slot('hand')).toEqual([{ label: 'Slot', value: 'Hand' }]);
  });

  // Purpose: Category reads the caller's word for it (the category's `singular`, else its `name`), else the stored word
  // tidied; with no reader given, the stored word tidied.
  it('Category reads the word it is given, else the stored word tidied ("magic-misc" to "Magic misc")', () => {
    const item = (category: string) => entry('item', { id: 'x', category });
    const given = (category: string) => (category === 'weapon' ? 'Weapon' : category === 'magic-misc' ? 'Wondrous item' : undefined);
    expect(describeEntry(item('weapon'), nameOf, { categoryWord: given }).lines).toEqual([{ label: 'Category', value: 'Weapon' }]);
    expect(describeEntry(item('magic-misc'), nameOf, { categoryWord: given }).lines).toEqual([{ label: 'Category', value: 'Wondrous item' }]);
    expect(describeEntry(item('reed_craft'), nameOf, { categoryWord: given }).lines).toEqual([{ label: 'Category', value: 'Reed craft' }]);
    expect(describeEntry(item('magic-misc'), nameOf).lines).toEqual([{ label: 'Category', value: 'Magic misc' }]);
    expect(describeEntry(item('magic-misc'), nameOf, { categoryWord: () => '' }).lines).toEqual([{ label: 'Category', value: 'Magic misc' }]);
  });

  // Purpose: a stored category that is also another entry's id reads as the category, never as that entry's name.
  it('a category never reads as the name of an entry with the same id', () => {
    expect(describeEntry(entry('item', { id: 'x', category: 'torch' }), nameOf).lines).toEqual([{ label: 'Category', value: 'Torch' }]);
    expect(describeEntry(entry('item', { id: 'x', category: 'lantern-warden' }), nameOf).lines).toEqual([{ label: 'Category', value: 'Lantern warden' }]);
  });

  // Purpose: other lower-case stored words are left as they are (◈), and a slot or category on another kind of entry too.
  it("every other row is as before: an armour's type, and a class's own category or slot", () => {
    expect(describeEntry(entry('item', { id: 'x', armourType: 'padded' }), nameOf).lines).toEqual([{ label: 'Armour type', value: 'padded' }]);
    expect(describeEntry(entry('class', { id: 'x', category: 'fen-folk', slot: 'hand' }), nameOf).lines).toEqual([
      { label: 'Category', value: 'fen-folk' },
      { label: 'Slot', value: 'hand' },
    ]);
  });
});

describe("an entry's details without internal keys (of-7, ruled 2026-11-20)", () => {
  // Purpose: a magic variant's tags and its baseId print no row, for a player or the GM; its other lines still show.
  it('an item with tags and a baseId shows no "Tags" or "Base" row', () => {
    const blade = entry('item', { id: 'glow-hook', name: 'Glow hook', category: 'weapon', weightCoin: 60, tags: ['Melee', 'Fen'], baseId: 'hookstaff' });
    for (const gm of [false, true]) {
      const labels = describeEntry(blade, nameOf, { gm }).lines.map((l) => l.label);
      expect(labels).toEqual(['Category', 'Weight (coins)']);
    }
  });

  // Purpose: a stat block's behaviour fields (profile, nudges, triggers, actionMenu, tables) print no row in its
  // details, even for the GM; its other fields still show.
  it("a stat block's behaviour fields print no row, even for the GM", () => {
    const lurker = entry('statBlock', {
      id: 'bog-lurker',
      name: 'Bog lurker',
      group: 'Reed folk',
      profile: { wants: 'Warm feet', voice: 'A wet hiss' },
      nudges: [{ text: 'It circles the lamp.', when: 'start' }],
      triggers: [{ when: 'belowHalf', text: 'It flees into the reeds.' }],
      actionMenu: { pick: 1, options: ['grab', 'drag'] },
      tables: { tactics: 'lurker-tactics', other: [] },
    });
    expect(describeEntry(lurker, nameOf, { gm: true }).lines.map((l) => l.label)).toEqual(['Group']);
    expect([...STAT_BLOCK_BEHAVIOUR_KEYS].sort()).toEqual(['actionMenu', 'nudges', 'profile', 'tables', 'triggers']);
  });

  // Purpose: only a stat block hides them: a kindred's own creation tables still show as a row.
  it("another kind's tables still show", () => {
    const kin = entry('race', { id: 'reed-kin', name: 'Reed kin', tables: ['reed-kin-names'] });
    expect(describeEntry(kin, nameOf).lines.map((l) => l.label)).toEqual(['Tables']);
  });

  // Purpose: the GM still reads the "Hidden from players" row; a player doesn't.
  it('keeps the GM\'s "Hidden from players" row', () => {
    const hook = entry('item', { id: 'grim-hook', name: 'Grim hook', tags: ['Melee'], cursed: true, gmOnly: ['cursed'] });
    expect(describeEntry(hook, nameOf, { gm: true }).lines).toContainEqual({ label: 'Hidden from players', value: 'Cursed' });
    expect(describeEntry(hook, nameOf).lines.map((l) => l.label)).not.toContain('Hidden from players');
  });
});

describe('the page reference at the foot of a rules popup (2026-10-23)', () => {
  const nameOf = (id: string) => ({ 'lantern-warden': 'Lantern Warden', 'reed-witch': 'Reed Witch' })[id];

  it('reads "From your setting: <short name>, <page>", and nothing without a source', () => {
    expect(sourceLine('Book p. 196', 'River', nameOf)).toBe('From your setting: River, Book p. 196');
    expect(sourceLine(undefined, 'River', nameOf)).toBeNull();
    expect(sourceLine('  ', 'River', nameOf)).toBeNull();
  });

  it('a source keyed by class shows the character’s class, or else all of them', () => {
    const pages = { 'lantern-warden': 'p. 12', 'reed-witch': 'p. 30' };
    expect(sourceLine(pages, 'River', nameOf, 'reed-witch')).toBe('From your setting: River, p. 30');
    expect(sourceLine(pages, 'River', nameOf)).toBe('From your setting: River, Lantern Warden p. 12; Reed Witch p. 30');
  });

  it('is left out of the entry’s own lines', () => {
    expect(describeEntry({ kind: 'item', packEntryId: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', source: 'Book p. 9', weightCoin: 5 } }, () => undefined).lines.map((l) => l.label)).not.toContain('Source');
  });
});
