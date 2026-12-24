// The fact list (K22b; ruling k22-4, picks 6 and 9). Invented items: Wren's Bronze ring, the Hooded lantern, an Ash wand.
import { describe, expect, it } from 'vitest';
import { hiddenFacts, isMagicItem, revealRows, type LineFacts } from './hiddenFacts.ts';

const RING = {
  category: 'ring',
  slot: 'worn',
  appearsAs: 'Bronze ring',
  bonus: '+1 to saves',
  cursed: true,
  notes: 'The drowned want it back.',
  gmOnly: ['bonus', 'cursed', 'notes'],
};
const LAMP = {
  category: 'magic-light',
  bonus: '+1 to saves against fear',
  properties: [
    { name: 'Burns without oil' },
    { name: 'Shows what lies under water', note: 'within ten paces' },
    { name: 'The drowned can see its bearer' },
  ],
  cursed: true,
  charges: { initial: '2d6' },
  fields: { 'Maker’s mark': 'Three waves under a bell', Glass: 'Sea-green' },
  gmOnly: ['bonus', 'cursed', 'fields.Maker’s mark'],
};
const face = (over: Partial<LineFacts> = {}): LineFacts => ({ identified: false, revealedFields: [], details: { slot: 'worn' }, chargesHidden: false, category: 'ring', ...over });

describe('the facts still hidden on an item', () => {
  // Purpose: the untold ring lists "That it's magic", "Its true name", "Its bonus" and "That it's cursed", in that
  // order, and its GM notes are never a fact.
  it('lists the ring’s four facts in order, and never its GM notes', () => {
    const facts = hiddenFacts(face(), RING, 'Ring of the Drowned Bell');
    expect(facts.map((f) => f.label)).toEqual(['That it’s magic', 'Its true name', 'Its bonus', 'That it’s cursed']);
    expect(facts.map((f) => f.id)).toEqual(['magic', 'name', 'bonus', 'cursed']);
    expect(facts[1]!.detail).toBe('Ring of the Drowned Bell');
    expect(facts[2]!.detail).toBe('+1 to saves');
    expect(JSON.stringify(facts)).not.toContain('drowned want');
  });

  // Purpose: the lantern gives nine rows: one per power, its hidden charges, and its labelled hidden field under its own
  // label (a field the setting leaves visible is no fact).
  it('lists the lantern’s nine facts: one per power, and the labelled field under its own label', () => {
    const facts = hiddenFacts(face({ chargesHidden: true, category: 'magic-light', details: { fields: { Glass: 'Sea-green' } } }), LAMP, 'The Old Lantern');
    expect(facts.map((f) => f.label)).toEqual([
      'That it’s magic',
      'Its true name',
      'Its bonus',
      'A power',
      'A power',
      'A power',
      'That it’s cursed',
      'Its charges',
      'Maker’s mark',
    ]);
    expect(facts.map((f) => f.id).slice(3, 6)).toEqual(['power:0', 'power:1', 'power:2']);
    expect(facts[4]!.detail).toBe('Shows what lies under water: within ten paces');
    expect(facts[8]).toEqual({ id: 'fields.Maker’s mark', label: 'Maker’s mark', detail: 'Three waves under a bell' });
  });

  // Purpose: a gmOnly bonus and a weapon's magic bonus are one fact, "Its bonus", not two.
  it('merges a gmOnly bonus and a weapon’s magic bonus into one "Its bonus"', () => {
    const blade = { category: 'weapon', bonus: '+1, +3 against bog lurkers', weapon: { damage: '1d8', magicBonus: 1, bonusVs: [{ against: 'bog lurkers', bonus: 3 }] }, gmOnly: ['bonus'] };
    const facts = hiddenFacts(face({ category: 'weapon', details: { weapon: { damage: '1d8' } } }), blade, 'Fenblade');
    expect(facts.filter((f) => f.label === 'Its bonus')).toEqual([{ id: 'bonus', label: 'Its bonus', detail: '+1, +3 against bog lurkers' }]);
  });

  // Purpose: a plain wand whose setting hides its charges lists "Its charges" alone, with no "That it's magic" (⚑ 6:
  // only a magic category, or an item with a bonus or powers, is magic).
  it('gives a plain wand with hidden charges "Its charges" alone', () => {
    const wand = { category: 'wand', charges: { initial: '1d6' } };
    expect(hiddenFacts({ identified: true, revealedFields: [], details: { charges: { initial: '1d6' } }, chargesHidden: true, category: 'wand' }, wand, 'Ash wand')).toEqual([
      { id: 'charges', label: 'Its charges', detail: '' },
    ]);
  });

  // Purpose: a hidden count whose line names a unit is listed in it, "Its portions" (G-233, page 49 frame 49-3).
  it('names the unit of a hidden count, "Its portions"', () => {
    const rum = { charges: { initial: 3, unit: 'portion' } };
    expect(hiddenFacts({ identified: true, revealedFields: [], details: rum, chargesHidden: true, category: 'gear' }, rum, 'Rum bottle')).toEqual([
      { id: 'charges', label: 'Its portions', detail: '' },
    ]);
  });

  // Purpose: a fact told is no longer listed: the curse on the line, "magic" in what was told, the name once identified.
  it('leaves out what was told', () => {
    const told = face({ details: { slot: 'worn', cursed: true }, revealedFields: ['magic', 'cursed'] });
    expect(hiddenFacts(told, RING, 'Ring of the Drowned Bell').map((f) => f.id)).toEqual(['name', 'bonus']);
    const named = face({ identified: true, details: { slot: 'worn', cursed: true, bonus: '+1 to saves' }, revealedFields: ['magic', 'name', 'cursed', 'bonus'] });
    expect(hiddenFacts(named, RING, 'Ring of the Drowned Bell')).toEqual([]);
  });

  // Purpose (B6, MG-1c): once the GM shuts only the spark while the true name stays told, "That it's magic" is hidden
  // again, so its eye can tell it; an item never hidden (identified, its name never told) has no spark to tell, even
  // with a fact told on it.
  it('lists the spark again once it is shut while the true name stays told, and never on an item never hidden', () => {
    const shut = face({ identified: true, details: { slot: 'worn', cursed: true, bonus: '+1 to saves' }, revealedFields: ['name', 'cursed', 'bonus'] });
    expect(hiddenFacts(shut, RING, 'Ring of the Drowned Bell').map((f) => [f.id, f.label])).toEqual([['magic', 'That it’s magic']]);
    const neverHidden = face({ identified: true, details: { slot: 'worn', cursed: true }, revealedFields: ['cursed'] });
    expect(hiddenFacts(neverHidden, RING, 'Ring of the Drowned Bell').map((f) => f.id)).toEqual(['bonus']);
  });

  // Purpose (review of #40, finding 4): a visible field that carries a fact in words (a Bonus or a Curse field) is that
  // fact while the line lacks it, as the database's twin reads it; a field that carries none (Glass) is no fact.
  it('counts a Bonus or Curse field the line lacks as its fact, and makes the item magic', () => {
    const glass = { category: 'ring', fields: { Bonus: '+2 to saves', Curse: 'Brittle', Glass: 'Sea-green' } };
    expect(hiddenFacts(face({ details: { fields: { Glass: 'Sea-green' } } }), glass).map((f) => [f.id, f.detail])).toEqual([
      ['magic', ''],
      ['name', ''],
      ['bonus', '+2 to saves'],
      ['cursed', ''],
    ]);
    const told = face({ details: { fields: { Glass: 'Sea-green', Bonus: '+2 to saves' } }, revealedFields: ['magic', 'bonus'] });
    expect(hiddenFacts(told, glass).map((f) => f.id)).toEqual(['name', 'cursed']);
  });

  // Purpose (RC-10, #988): each of an item's abilities with uses is its own fact, "ability:<n>", listed after the powers
  // and before the curse, as the database's twin lists them; one held whole on the line is told, one held in part is not.
  it('lists each ability after the powers, and leaves out one the line holds whole', () => {
    const horn = {
      category: 'magic-misc',
      properties: [{ name: 'Hums near still water' }],
      abilities: [
        { name: 'Call the mist', note: 'a fog bank, thirty paces', uses: { count: 1, per: 'day' } },
        { name: 'Still the reeds', uses: { count: 2, per: 'day' } },
      ],
      cursed: true,
    };
    const facts = hiddenFacts(face({ category: 'magic-misc', details: {} }), horn, 'Horn of the Fen Warden');
    expect(facts.map((f) => f.id)).toEqual(['magic', 'name', 'power:0', 'ability:0', 'ability:1', 'cursed']);
    expect(facts[3]).toEqual({ id: 'ability:0', label: 'A power', detail: 'Call the mist: a fog bank, thirty paces' });
    expect(facts[4]!.detail).toBe('Still the reeds');
    const second = { name: 'Still the reeds', uses: { per: 'day', count: 2 } };
    const told = face({ category: 'magic-misc', details: { abilities: [second, { name: 'Call the mist' }] }, revealedFields: ['magic', 'ability:1'] });
    expect(hiddenFacts(told, horn).map((f) => f.id)).toEqual(['name', 'power:0', 'ability:0', 'cursed']);
  });

  // Purpose (Francis's ⚑ on #988, 2026-12-13): an item whose only magic is its abilities, in a plain category, is magic,
  // so its untold face lists "That it's magic" first; an empty list of abilities makes nothing magic.
  it('counts an item with abilities as magic, in a plain category too', () => {
    const horn = { category: 'horn', abilities: [{ name: 'Call the mist', uses: { count: 1, per: 'day' } }] };
    expect(isMagicItem(horn, 'horn')).toBe(true);
    expect(isMagicItem({ category: 'horn', abilities: [] }, 'horn')).toBe(false);
    expect(isMagicItem({ category: 'horn' }, 'horn')).toBe(false);
    expect(hiddenFacts(face({ category: 'horn', details: {} }), horn).map((f) => f.id)).toEqual(['magic', 'name', 'ability:0']);
  });

  // Purpose (MG-4 ⚑ 1, #1034): a hidden magic item's line carries its category's face ("ring" for "magic-ring"), and the
  // item is still magic by its entry's own category, so "That it's magic" stays a hidden fact of it.
  it('counts an item as magic by its entry’s category when the line carries the face’s', () => {
    const band = { category: 'magic-ring', appearsAs: 'Tarnished band' };
    expect(isMagicItem(band, 'ring')).toBe(true);
    expect(isMagicItem({ category: 'ring' }, 'ring')).toBe(false);
    expect(hiddenFacts(face({ category: 'ring', details: {} }), band).map((f) => f.id)).toEqual(['magic', 'name']);
  });

  // Purpose (review of PR 1060, second delta, finding 1): a category with "magic" as any of its words, not only the first
  // ("misc-magic"), makes an item magic, as the spark and private.is_magic read it; a word that only holds "magic" does not.
  it('counts "magic" as any word of the category, as the spark reads it', () => {
    expect(isMagicItem({ category: 'misc-magic' }, 'misc')).toBe(true);
    expect(isMagicItem({ category: 'misc' }, 'misc-magic')).toBe(true);
    expect(isMagicItem({ category: 'wand-magic-staff' }, 'wand-staff')).toBe(true);
    expect(isMagicItem({ category: 'magical-junk' }, 'magical-junk')).toBe(false);
    expect(isMagicItem({ category: 'junk-magicks' }, 'junk-magicks')).toBe(false);
  });

  // Purpose (#1066 fix-forward; the twin of mg1-divide-hide's Hide 4h): with the true name told, the spark shut and one
  // of two abilities untold, the facts still hidden are the spark, then that ability, in the database's order.
  it('lists the shut spark, then the untold ability, when both rules apply', () => {
    const wheel = { name: 'Turn the wheel', uses: { count: 1, per: 'day' } };
    const hush = { name: 'Hush the race', uses: { count: 2, per: 'day' } };
    const whistle = { category: 'ring', appearsAs: 'Bone whistle', abilities: [wheel, hush] };
    const shut = face({ identified: true, details: { abilities: [hush] }, revealedFields: ['name', 'ability:1'] });
    expect(hiddenFacts(shut, whistle, 'Whistle of the mill race').map((f) => f.id)).toEqual(['magic', 'ability:0']);
  });

  // Purpose: with its entry gone, only the line’s own hidden charges can be told.
  it('with the entry gone, lists only the line’s hidden charges', () => {
    expect(hiddenFacts({ identified: true, revealedFields: [], details: {}, chargesHidden: true, category: 'wand' }, null).map((f) => f.id)).toEqual(['charges']);
  });
});

describe('the GM’s eye rows (MG-5, #1035; 85-F2)', () => {
  const rowsOf = (line: LineFacts, whole: Record<string, unknown> | null, name = '') => revealRows(line, whole, name).map((r) => [r.fact.id, r.shown]);

  // Purpose: on the untold ring every fact is a row with its eye shut, in the fact list's order.
  it('gives every fact of the untold ring a shut eye, in order', () => {
    expect(rowsOf(face(), RING, 'Ring of the Drowned Bell')).toEqual([
      ['magic', false],
      ['name', false],
      ['bonus', false],
      ['cursed', false],
    ]);
  });

  // Purpose: a fact on `revealedFields` keeps its row, its eye open and in its own place; the rest stay shut.
  it('opens the eye of each told fact, in its own place in the list', () => {
    const told = face({ details: { slot: 'worn', cursed: true }, revealedFields: ['magic', 'cursed'] });
    expect(rowsOf(told, RING, 'Ring of the Drowned Bell')).toEqual([
      ['magic', true],
      ['name', false],
      ['bonus', false],
      ['cursed', true],
    ]);
  });

  // Purpose: with everything told every eye is open, and the true name's row still says the name.
  it('opens every eye once everything is told, the name row keeping the true name', () => {
    const all = face({ identified: true, details: { slot: 'worn', cursed: true, bonus: '+1 to saves' }, revealedFields: ['magic', 'name', 'bonus', 'cursed'] });
    const rows = revealRows(all, RING, 'Ring of the Drowned Bell');
    expect(rows.map((r) => [r.fact.id, r.shown])).toEqual([
      ['magic', true],
      ['name', true],
      ['bonus', true],
      ['cursed', true],
    ]);
    expect(rows[1]!.fact.detail).toBe('Ring of the Drowned Bell');
    expect(rows[2]!.fact.detail).toBe('+1 to saves');
  });

  // Purpose (B5, B6): the spark shut while the true name stays told is a shut eye before the name's open one.
  it('shows the shut spark beside the told name', () => {
    const shut = face({ identified: true, details: { slot: 'worn', cursed: true, bonus: '+1 to saves' }, revealedFields: ['name', 'bonus', 'cursed'] });
    expect(rowsOf(shut, RING, 'Ring of the Drowned Bell')).toEqual([
      ['magic', false],
      ['name', true],
      ['bonus', true],
      ['cursed', true],
    ]);
  });

  // Purpose: an item known by name from the start has no spark row and no name row, told facts or not.
  it('gives an item never hidden no spark row and no name row', () => {
    const known = face({ identified: true });
    expect(rowsOf(known, RING)).toEqual([['bonus', false], ['cursed', false]]);
    const told = face({ identified: true, details: { slot: 'worn', bonus: '+1 to saves' }, revealedFields: ['bonus'] });
    expect(rowsOf(told, RING)).toEqual([['bonus', true], ['cursed', false]]);
  });

  // Purpose: a told count and a told ability keep their rows with the eye open (RC-10a; the count no longer hidden).
  it('keeps a told count and a told ability as open eyes', () => {
    const horn = { category: 'magic-misc', abilities: [{ name: 'Call the mist' }, { name: 'Still the reeds' }] };
    const line = face({ identified: true, category: 'magic-misc', chargesHidden: false, details: { abilities: [{ name: 'Still the reeds' }] }, revealedFields: ['magic', 'name', 'ability:1', 'charges'] });
    expect(rowsOf(line, horn, 'Horn of the Fen Warden')).toEqual([
      ['magic', true],
      ['name', true],
      ['ability:0', false],
      ['ability:1', true],
      ['charges', true],
    ]);
  });

  // Purpose: the line holds a link mark as its label (#2157), so a told fact is found by its plain words, and a hidden one
  // that reads otherwise stays hidden.
  it('finds a told power, ability and field whose words hold a link mark in the setting', () => {
    const MONK = '[[npc:false-abbot|the monk]]';
    const horn = {
      category: 'magic-misc',
      properties: [`Burns for ${MONK}`, `Fears ${MONK}`],
      abilities: [{ name: `Call ${MONK}` }],
      fields: { [`Sworn to ${MONK}`]: 'yes' },
      gmOnly: [`fields.Sworn to ${MONK}`],
    };
    const line = face({
      identified: true,
      category: 'magic-misc',
      details: { properties: ['Burns for the monk'], abilities: [{ name: 'Call the monk' }], fields: { 'Sworn to the monk': 'yes' } },
      revealedFields: ['magic', 'name', 'power:0', 'ability:0', 'fields.Sworn to the monk'],
    });
    expect(rowsOf(line, horn, 'Horn of the Fen Warden')).toEqual([
      ['magic', true],
      ['name', true],
      ['power:0', true],
      ['power:1', false],
      ['ability:0', true],
      [`fields.Sworn to ${MONK}`, true],
    ]);
  });

  // Purpose: with nothing hidden and nothing told there are no rows (the sheet then shows none).
  it('gives a plain item no rows', () => {
    expect(revealRows(face({ identified: true }), { category: 'gear' })).toEqual([]);
  });
});
