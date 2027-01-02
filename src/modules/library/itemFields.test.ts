// The item fields reader (FX2-8, #749; fx2-6, fx2-7, B21, B22): one case a kind, an unidentified line, and the
// qualities' words. Invented content only.
import { describe, expect, it } from 'vitest';
import { itemFields, offeredQualities, qualityLine } from './itemFields.ts';

/** A setting's rules sets, lowest first: the fen rules, then a homebrew pack over them. */
const fenRules = {
  id: 'fen-rules',
  currency: [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 1 }],
  encumbrance: { treasureWeights: { jewellery: null } },
  itemCategories: [
    { id: 'light', name: 'Lights', singular: 'Light' },
    { id: 'jewellery', name: 'Jewellery' },
  ],
  itemQualities: [
    { name: 'Missile', text: 'Thrown or shot; uses sling stones.' },
    { name: 'blunt', text: 'Strikes without an edge.' },
    { name: 'Floats', text: 'Worn in water, it keeps its wearer up.' },
  ],
};
const homebrew = { id: 'reed-homebrew', itemQualities: [{ name: 'Blunt', text: 'Makes no sound.' }] };
const rulesSets = [fenRules, homebrew];

/** Every label the reader gives, in its order: no raw field may be among them. */
const labels = (f: ReturnType<typeof itemFields>) => [...f.lines, ...f.qualities, ...(f.ammunition ? [f.ammunition] : []), ...f.figures].map((l) => l.label);
const RAW = ['Category', 'Slot', 'Blurb', 'Weapon tags', 'Weight (coins)', 'Slots', 'Hands', 'Qualities', 'Value' /* on a non-treasure */];

describe('the qualities of a made thing (#2229)', () => {
  // Purpose: a person's own quality says its own words after the setting's, also where the setting has the same name.
  it('a person’s own say their own words', () => {
    const data = { category: 'weapon', weapon: { damage: '1d6', qualities: ['Blunt'] }, ownQualities: [{ name: 'Eel bane', words: 'Eels flee.' }, { name: 'Blunt', words: 'Mine.' }, { name: ' ', words: 'No name.' }, 'Odd'] };
    expect(itemFields({ name: 'Eel hook', data }, { rulesSets }).qualities).toEqual([
      { label: 'Blunt', value: 'Makes no sound.' },
      { label: 'Eel bane', value: 'Eels flee.' },
      { label: 'Blunt', value: 'Mine.' },
    ]);
  });

  // Purpose: the form offers each quality the setting names once, by name, with the highest rules set's words.
  it('the setting’s are offered once each, by name', () => {
    expect(offeredQualities(rulesSets)).toEqual([
      { name: 'Blunt', text: 'Makes no sound.' },
      { name: 'Floats', text: 'Worn in water, it keeps its wearer up.' },
      { name: 'Missile', text: 'Thrown or shot; uses sling stones.' },
    ]);
    expect(offeredQualities([{}, { itemQualities: 'none' }])).toEqual([]);
  });
});

describe('the item fields reader', () => {
  // Purpose: a player opening a weapon reads its description, Weapon and Damage, every quality written out, the
  // ammunition's count, then Cost and Weight and the source; never Category, Slot, Blurb or Weapon tags.
  it('reads a weapon: Weapon, Damage, each quality in full, the ammunition, Cost and Weight', () => {
    const sling = {
      name: 'Reed sling',
      data: {
        category: 'weapon',
        slot: 'hand',
        blurb: 'A cord of twisted reed.',
        description: 'A cord of twisted reed and a leather cup.',
        weapon: { damage: '1d3', qualities: ['Missile (30/60/90)', 'Blunt'] },
        weaponTags: ['Missile', 'blunt'],
        value: { heron: 3 },
        weightCoin: 15,
        source: 'p. 58',
      },
    };
    const f = itemFields(sling, { rulesSets, ammunition: '12 sling stones' });
    expect(f.kind).toBe('weapon');
    expect(f.paragraphs).toEqual(['A cord of twisted reed and a leather cup.']);
    expect(f.lines).toEqual([
      { label: 'Weapon', value: 'Reed sling' },
      { label: 'Damage', value: '1d3' },
    ]);
    expect(f.qualities).toEqual([
      { label: 'Missile', value: '30/60/90. Thrown or shot; uses sling stones.' },
      // The highest rules set that names a quality gives its words (B22), matched without regard to case.
      { label: 'Blunt', value: 'Makes no sound.' },
    ]);
    expect(f.ammunition).toEqual({ label: 'Ammunition', value: '12 sling stones' });
    expect(f.figures).toEqual([
      { label: 'Cost', value: '3 herons' },
      { label: 'Weight', value: '15 coins' },
    ]);
    expect(f.source).toBe('p. 58');
    for (const raw of RAW) expect(labels(f)).not.toContain(raw);
  });

  // Purpose (#2448): "none" says what a suit carries as, so the sheet shows the type it is worn as, never "None".
  it('reads a suit that carries as no armour by the type it is worn as', () => {
    const coat = { name: 'Gossamer coat', data: { category: 'armour', slot: 'armour', armourType: 'reed', armour: { aac: 13, type: 'none' } } };
    expect(itemFields(coat, { rulesSets }).lines[0]).toEqual({ label: 'Armour', value: 'Reed' });
  });

  // Purpose (#2448): a suit that is not identified shows its own category, as a plain suit does; another kind of word would
  // tell that it is magic.
  it('reads a suit that is not identified by its own category', () => {
    const coat = { name: 'Gossamer coat', data: { category: 'armour', slot: 'armour', armourType: 'reed', armour: { aac: 13, type: 'light' } } };
    expect(itemFields(coat, { rulesSets, unidentified: true }).lines[0]).toEqual({ label: 'Armour', value: 'Light' });
  });

  // Purpose (#2448): a +1 suit that is as heavy as its plain suit, while it is not identified, shows the plain suit's lines;
  // so does one whose base was picked.
  it('reads a +1 suit that is not identified with the same lines as its plain suit', () => {
    const suit = (armourType: string, extra: Record<string, unknown> = {}) => ({ name: 'Eel mail', data: { category: 'armour', slot: 'armour', armourType, armour: { aac: 15, type: 'heavy', ...extra } } });
    const plain = itemFields(suit('mail'), { rulesSets });
    expect(plain.lines[0]).toEqual({ label: 'Armour', value: 'Heavy' });
    expect(itemFields(suit('mail', { magicBonus: 1 }), { rulesSets, unidentified: true })).toEqual(plain);
    expect(itemFields(suit('chosen', { magicBonus: 1 }), { rulesSets, unidentified: true })).toEqual(plain);
  });

  // Purpose: armour reads its type and its armour class, and its qualities in full; a quality no rules set names shows its name alone.
  it('reads armour: Armour (its type), Armour class, its qualities, a quality with no words by name alone', () => {
    const coat = { name: 'Reed-plate coat', data: { category: 'armour', slot: 'armour', armourType: 'reed', armour: { aac: 13, ac: 6, type: 'light' }, qualities: ['Floats', 'Rustles'], value: { heron: 30 }, weightCoin: 150 } };
    const f = itemFields(coat, { rulesSets });
    expect(f.kind).toBe('armour');
    expect(f.lines).toEqual([
      { label: 'Armour', value: 'Light' },
      { label: 'Armour class', value: '13' },
    ]);
    expect(f.qualities).toEqual([{ label: 'Floats', value: 'Worn in water, it keeps its wearer up.' }, { label: 'Rustles' }]);
    expect(f.figures.map((l) => l.label)).toEqual(['Cost', 'Weight']);
    // A setting whose armour class runs down reads `ac`.
    expect(itemFields(coat, { rulesSets: [{ ...fenRules, attack: { style: 'descending' } }] }).lines[1]).toEqual({ label: 'Armour class', value: '6' });
  });

  // Purpose (#2036): where the setting names both ways, an armour reads its class in the style the campaign chose; a style
  // the setting itself states wins over the choice.
  it('reads the armour class in the style the campaign chose', () => {
    const coat = { name: 'Reed-plate coat', data: { category: 'armour', armour: { aac: 13, ac: 6, type: 'light' } } };
    const both = [{ ...fenRules, attack: { unarmouredAC: { ascending: 10, descending: 9 } } }];
    const read = (acStyle: string | null, sets: Record<string, unknown>[] = both) => itemFields(coat, { rulesSets: sets, acStyle }).lines[1]!.value;
    expect([read('descending-sum'), read('ascending'), read(null)]).toEqual(['6', '13', '13']);
    expect(read('descending', [{ ...fenRules, attack: { style: 'ascending' } }])).toBe('13');
  });

  // Purpose: gear reads its category's word and the figures the pack gives it ("Burns"), with no description falling back to the blurb, then the notes (B21).
  it('reads gear: Gear (its category), its figures, the blurb then the notes as the description', () => {
    const lantern = { name: 'Storm lantern', data: { category: 'light', blurb: 'Shuttered on three sides.', notes: 'Keeps its flame in fen wind.', fields: { Burns: '4 turns a refill of oil' }, lightTypeId: 'lantern', value: { heron: 10 }, weightCoin: 30 } };
    const f = itemFields(lantern, { rulesSets });
    expect(f.kind).toBe('gear');
    expect(f.paragraphs).toEqual(['Shuttered on three sides.', 'Keeps its flame in fen wind.']);
    expect(f.lines).toEqual([
      { label: 'Gear', value: 'Light' },
      { label: 'Burns', value: '4 turns a refill of oil' },
    ]);
    expect(f.qualities).toEqual([]);
    expect(f.ammunition).toBeNull();
  });

  // Purpose: treasure reads Treasure (its category's word) and Value in place of Cost.
  it('reads treasure: Treasure (its category), Value and Weight', () => {
    const brooch = { name: 'Silver heron brooch', data: { category: 'jewellery', description: 'A heron in flight.', value: { heron: 40 }, weightCoin: 1 } };
    const f = itemFields(brooch, { rulesSets });
    expect(f.kind).toBe('treasure');
    expect(f.lines).toEqual([{ label: 'Treasure', value: 'Jewellery' }]);
    expect(f.figures).toEqual([
      { label: 'Value', value: '40 herons' },
      { label: 'Weight', value: '1 coin' },
    ]);
  });

  // Purpose: a made thing's value (MG-2, B2: kept apart as `madeValue`, so no total counts it) reads "Value" on its sheet, a weapon's too.
  it('reads a made thing’s value as Value, whatever its kind', () => {
    const whistle = { name: 'Bone whistle', data: { category: 'weapon', weapon: { damage: '1d2' }, madeValue: { heron: 2 }, weightCoin: 1 } };
    expect(itemFields(whistle, { rulesSets }).figures).toEqual([
      { label: 'Value', value: '2 herons' },
      { label: 'Weight', value: '1 coin' },
    ]);
  });

  // Purpose: armour keeps one bonus row, named "Armour bonus" (F-038), whether the bonus is its block's magic bonus, its own words, or both.
  it('gives armour one "Armour bonus" row, never a bare "Bonus"', () => {
    const labelsOf = (data: Record<string, unknown>) => itemFields({ name: 'Reed mail', data: { category: 'armour', slot: 'armour', ...data } }).lines.filter((l) => /bonus/i.test(l.label));
    expect(labelsOf({ armour: { aac: 13, magicBonus: 1 } })).toEqual([{ label: 'Armour bonus', value: '+1' }]);
    expect(labelsOf({ armour: { aac: 13 }, bonus: '+1 vs bog lurkers' })).toEqual([{ label: 'Armour bonus', value: '+1 vs bog lurkers' }]);
    expect(labelsOf({ armour: { aac: 13, magicBonus: 2 }, bonus: 2 })).toEqual([{ label: 'Armour bonus', value: '+2' }]);
  });

  // Purpose: an unidentified weapon's face tells no more than its copy holds: no bonus until it is told, and no figure the copy lacks.
  it('tells an unidentified line nothing it does not hold, and its bonus only once told', () => {
    const face = { name: 'Old bronze sword', data: { category: 'weapon', weapon: { damage: '1d8', magicBonus: 1 }, looks: 'Green with age.' } };
    const f = itemFields(face, { rulesSets, unidentified: true });
    expect(f.lines).toEqual([
      { label: 'Weapon', value: 'Old bronze sword' },
      { label: 'Damage', value: '1d8' },
    ]);
    expect(f.figures).toEqual([]);
    expect(f.paragraphs).toEqual([]);
    expect(itemFields(face, { rulesSets, unidentified: true, told: ['bonus'] }).lines).toContainEqual({ label: 'Bonus', value: '+1' });
    // A bonus in words on the item ("+1 to saves") shows once told, and not before.
    const ring = { name: 'Bronze ring', data: { category: 'ring', bonus: '+1 to saves', gmOnly: ['bonus'] } };
    expect(itemFields(ring, { unidentified: true }).lines).not.toContainEqual({ label: 'Bonus', value: '+1 to saves' });
    expect(itemFields(ring, { unidentified: true, told: ['bonus'] }).lines).toContainEqual({ label: 'Bonus', value: '+1 to saves' });
    // A field the pack keeps from the holder stays off.
    expect(itemFields({ name: 'Ring', data: { category: 'ring', fields: { Glows: 'near water' }, gmOnly: ['Glows'] } }).lines).toEqual([{ label: 'Gear', value: 'Ring' }]);
  });

  // Purpose: a gear category whose word is "Gear" itself earns no "Gear Gear" line.
  it('gives no Gear line that only repeats the kind', () => {
    expect(itemFields({ name: 'Coil of rope', data: { category: 'gear', weightCoin: 50 } }).lines).toEqual([]);
  });

  // Purpose: the caller's own price and weight (a shop's price, the Pack's weight in the campaign's mode) win over the item's.
  it('takes the caller own price and weight', () => {
    const f = itemFields({ name: 'Rope', data: { category: 'gear', value: { heron: 1 }, weightCoin: 50, slots: 1 } }, { rulesSets, cost: '3 herons', weight: '1 slot' });
    expect(f.figures).toEqual([
      { label: 'Cost', value: '3 herons' },
      { label: 'Weight', value: '1 slot' },
    ]);
  });
});

describe('a quality line', () => {
  // Purpose: a quality is matched by its name in any case, a quality with figures by its first word, and the line says the figures.
  it('matches a name in any case, and a quality with figures by its first word', () => {
    expect(qualityLine('BLUNT', [fenRules])).toEqual({ label: 'BLUNT', value: 'Strikes without an edge.' });
    expect(qualityLine('Missile 5-20/21-40', [fenRules])).toEqual({ label: 'Missile', value: '5-20/21-40. Thrown or shot; uses sling stones.' });
    expect(qualityLine('Missile (30/60/90)', [])).toEqual({ label: 'Missile (30/60/90)' });
    expect(qualityLine('Hooked', rulesSets)).toEqual({ label: 'Hooked' });
  });
});
