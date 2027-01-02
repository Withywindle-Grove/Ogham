// A class with powers and no spell slots (powers.ts; specs/magic-tab.md, MGT6, #1998; mgt-66). Invented names only (hard
// rule 2): the Marsh keeper picks from the Moss knacks; the Reed charmer has minor spells only.
import { describe, expect, it } from 'vitest';
import { isMinorCaster, isPowersClass } from '../library/minorCaster.ts';
import { holdsRunes, powersGroupOf, powersOf, spentPowers, type PowersFrom } from './powers.ts';

const known = { listLevel: 1, memorise: 'all', byLevel: [{ level: 2, count: 2 }, { level: 5, count: 3 }] };
const klass = (casting: Record<string, unknown> = {}, progression: Record<string, unknown>[] = [{ level: 1, spellSlots: [] }]) => ({ id: 'marsh-keeper', spellcasting: { listId: 'moss-knacks', known, ...casting }, progression });

const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: id, name, data: { id, name, ...data } });
const ALL = [
  entry('spellList', 'moss-knacks', 'Moss knacks', { levels: [{ level: 1, spells: ['call-the-eels', 'read-the-mud', 'reed-breath', 'tide-call', 'heron-stance'] }, { level: 2, spells: ['deep-root'] }] }),
  entry('spell', 'call-the-eels', 'Call the eels', { usage: { times: 2, per: 'day' } }),
  entry('spell', 'read-the-mud', 'Read the mud', {}),
  entry('spell', 'reed-breath', 'Reed breath', { usage: { times: 1, per: 'rest' } }),
  entry('spell', 'tide-call', 'Tide call', { usage: { times: 1, per: 'week' } }),
  entry('spell', 'heron-stance', 'Heron stance', { usage: { per: 'day', byLevel: [{ level: 3, times: 1 }, { level: 6, times: 3 }] } }),
  entry('spell', 'deep-root', 'Deep root', {}),
];
const from = (level = 2, over: Partial<PowersFrom> = {}): PowersFrom => ({ klass: klass(), classRef: 'marsh-keeper', level, choices: {}, all: ALL, ...over });

describe('a class with powers and no slots', () => {
  // Purpose (pp-13 beside mgt-66): a list of the class's own makes the picks powers; with only `known.listId` they are
  // minor spells, and with slots at any level the class is a caster. Never two of the three.
  it('told from a caster of minor spells only, and from a caster with slots', () => {
    const charmer = { spellcasting: { known: { ...known, listId: 'reed-charms' } } };
    const caster = klass({}, [{ level: 1, spellSlots: [] }, { level: 4, spellSlots: [1] }]);
    const none = klass({ known: undefined });
    expect([klass(), charmer, caster, none, null].map((k) => [isPowersClass(k), isMinorCaster(k)])).toEqual([[true, false], [false, true], [false, false], [false, false], [false, false]]);
    expect(powersGroupOf(charmer, 9, {})).toBeNull();
    expect(powersGroupOf(caster, 9, {})).toBeNull();
    expect(powersGroupOf(null, 9, {})).toBeNull();
  });

  // Purpose: the powers are there from the level of the first pick, or from the class's own `fromLevel` where that is later.
  it('from the level of its first power', () => {
    expect([1, 2, 5].map((level) => powersGroupOf(klass(), level, {})?.size ?? null)).toEqual([null, 2, 3]);
    expect([2, 3].map((level) => powersGroupOf(klass({ fromLevel: 3 }), level, {})?.size ?? null)).toEqual([null, 2]);
  });

  // Purpose (#2332): a class that gets its first power at creation (rolled, given or picked there) has powers from level
  // 1, though its picks start at level 2. An empty `firstSpells` gives none, and the class's `fromLevel` still holds.
  it('from creation, where the class gets its first power there', () => {
    const at1 = (firstSpells: unknown, casting: Record<string, unknown> = {}) => powersGroupOf(klass({ firstSpells, ...casting }), 1, {});
    for (const first of [{ rollTable: 'first-knack' }, { rollTable: ['first-knack'] }, { given: ['call-the-eels'] }, { choose: 1 }]) expect(at1(first), JSON.stringify(first)).toMatchObject({ level: 1, ready: 'always' });
    for (const none of [undefined, {}, { given: [], note: 'None yet.' }, { choose: 0 }, { choose: 0.5 }, { rollTable: [] }]) expect(at1(none), JSON.stringify(none)).toBeNull();
    expect(at1({ rollTable: 'first-knack' }, { fromLevel: 2 })).toBeNull();
  });

  // Purpose: picks that are prepared each day (`memorise` a number) are ready spells, not powers.
  it('not where the picks are prepared each day', () => {
    expect(powersGroupOf(klass({ known: { ...known, memorise: 2 } }), 2, {})).toBeNull();
  });
});

describe('the powers a character holds', () => {
  // Purpose: only picks of the class's list at its level show, each with the power's own limit, else the class's uses a
  // day; with neither a power has no limit.
  it('its picks from the list, each with its limit', () => {
    const daily = powersOf(from(2, { klass: klass({ known: { ...known, usesPerDay: 3 } }) }), ['call-the-eels', 'read-the-mud'])!;
    expect([...daily.limits!.values()]).toEqual([{ times: 2, per: 'day' }, { times: 3, per: 'day' }]);
    const held = powersOf(from(), ['call-the-eels', 'read-the-mud', 'reed-breath', 'deep-root', 'gone'])!;
    expect(held.book).toEqual(['call-the-eels', 'read-the-mud', 'reed-breath']);
    expect([...held.limits!]).toEqual([['call-the-eels', { times: 2, per: 'day' }], ['read-the-mud', null], ['reed-breath', { times: 1, per: 'rest' }]]);
    expect(powersOf(from(1), ['call-the-eels'])).toBeNull();
  });

  // Purpose (#2520, #2661): a power with its limit in words alone is held from the start with no limit, also where the class
  // gives uses a day, and a rest gives nothing back; the words are read for the class where the pack writes them by class.
  it('its limit in the book’s words, beside the count', () => {
    const all = [...ALL.filter((e) => !['read-the-mud', 'tide-call'].includes(e.packEntryId)), entry('spell', 'read-the-mud', 'Read the mud', { usage: { text: 'Once per track.' } }), entry('spell', 'tide-call', 'Tide call', { usage: { 'marsh-keeper': { times: 1, per: 'week', text: 'Once at each new moon' }, other: { text: 'Never' } } })];
    const held = powersOf(from(2, { all }), ['read-the-mud', 'tide-call', 'call-the-eels'])!;
    expect([...held.limitWords!]).toEqual([['read-the-mud', 'Once per track'], ['tide-call', 'Once at each new moon'], ['call-the-eels', '']]);
    expect([...held.limits!.values()]).toEqual([null, { times: 1, per: 'week' }, { times: 2, per: 'day' }]);
    const daily = from(2, { all, klass: klass({ known: { ...known, usesPerDay: 3 } }) });
    const mud = powersOf(daily, ['read-the-mud'])!;
    expect([mud.limits!.get('read-the-mud'), mud.limitWords!.get('read-the-mud')]).toEqual([null, 'Once per track']);
    expect(spentPowers(daily, { '1:read-the-mud': 1 })).toEqual([]);
  });

  // Purpose (#2332): a power rolled at creation is held at level 1 with its limit, and a rest gives back its use. Before
  // the roll is there, the character has the group with nothing in it, so the tab says "Nothing ready".
  it('the one rolled at creation, at level 1', () => {
    const rolled = from(1, { klass: klass({ firstSpells: { rollTable: 'first-knack' } }) });
    expect(powersOf(rolled, [])!.book).toEqual([]);
    const held = powersOf(rolled, ['call-the-eels'])!;
    expect([held.book, [...held.limits!]]).toEqual([['call-the-eels'], [['call-the-eels', { times: 2, per: 'day' }]]]);
    expect(spentPowers(rolled, { '1:call-the-eels': 1 }).map((p) => p.name)).toEqual(['Call the eels']);
  });

  // Purpose: a power whose first use is at a later level does not show before it, and then has its level's uses.
  it('not a power of a later level', () => {
    const uses = (level: number) => powersOf(from(level), ['heron-stance'])!.limits!.get('heron-stance')?.times ?? null;
    expect(powersOf(from(2), ['heron-stance'])!.book).toEqual([]);
    expect([uses(3), uses(5), uses(6)]).toEqual([1, 1, 3]);
  });
});

describe('the runes a character holds, of the class’s second list (#2521)', () => {
  const RUNES = [
    ...ALL,
    entry('spellList', 'eel-runes', 'Eel runes', { levels: [{ level: 3, spells: ['rune-of-tides'] }, { level: 1, spells: ['rune-of-the-knot', 'rune-of-the-lamp', 'read-the-mud', 'heron-stance'] }, { level: 2, spells: ['rune-of-salt'] }] }),
    entry('spellList', 'reed-charms', 'Reed charms', { levels: [{ level: 1, spells: ['reed-whisper'] }] }),
    ...['rune-of-the-knot', 'rune-of-the-lamp', 'rune-of-tides', 'reed-whisper'].map((id) => entry('spell', id, id, {})),
    entry('spell', 'rune-of-salt', 'Rune of salt', { usage: { times: 1, per: 'day', text: 'Once a season.' } }),
  ];
  const withRunes = (level = 2, casting: Record<string, unknown> = {}) => from(level, { klass: klass({ runesListId: 'eel-runes', ...casting }), all: RUNES });

  // Purpose: the runes of every level of the list are held, lowest level first whatever the list's order, then in the
  // book's order; a spell of a third list is not there. A rune has words for its limit, and no count.
  it('by the list’s level, then in the book’s order', () => {
    const held = powersOf(withRunes(), ['rune-of-tides', 'reed-whisper', 'rune-of-the-lamp', 'rune-of-salt', 'call-the-eels', 'rune-of-the-knot'])!;
    expect(held.book).toEqual(['call-the-eels']);
    expect(held.runes).toEqual([{ level: 1, book: ['rune-of-the-lamp', 'rune-of-the-knot'] }, { level: 2, book: ['rune-of-salt'] }, { level: 3, book: ['rune-of-tides'] }]);
    expect([...held.limits!.keys()]).toEqual(['call-the-eels']);
    expect(held.limitWords!.get('rune-of-salt')).toBe('Once a season');
  });

  // Purpose: a spell on both lists is the class's own power alone, also while its first use is at a later level.
  it('not one that is on the class’s own list too', () => {
    const held = powersOf(withRunes(), ['read-the-mud', 'heron-stance'])!;
    expect([held.book, held.runes]).toEqual([['read-the-mud'], []]);
  });

  // Purpose: a class without a list of runes, or with one that no pack has, holds none.
  it('none without the list', () => {
    for (const runesListId of [undefined, '', 7, 'gone']) expect(powersOf(withRunes(2, { runesListId }), ['rune-of-the-knot'])!.runes, String(runesListId)).toEqual([]);
  });

  // Purpose: the first power may be a rune, so one who holds a rune has its powers' page before the class's first pick;
  // one who holds none does not, and the class's `fromLevel` still holds.
  it('before the first pick, for one who holds a rune alone', () => {
    expect(powersOf(withRunes(1), ['rune-of-the-knot'])!.runes).toEqual([{ level: 1, book: ['rune-of-the-knot'] }]);
    expect(powersOf(withRunes(1), ['call-the-eels', 'reed-whisper'])).toBeNull();
    expect(powersOf(withRunes(1, { fromLevel: 2 }), ['rune-of-the-knot'])).toBeNull();
    expect([['rune-of-the-knot'], ['read-the-mud'], []].map((book) => holdsRunes(withRunes(1), book))).toEqual([true, false, false]);
  });
});

describe('the powers a rest gives back', () => {
  // Purpose: each used power with a limit is named with its cast's key and the pack's own word for when it returns; one
  // with no limit, a cast at another level and a class that has no powers give nothing.
  it('the used ones, by the pack’s own word', () => {
    const cast = { '1:call-the-eels': 2, '1:read-the-mud': 4, '1:reed-breath': 1, '1:tide-call': 1, '2:deep-root': 1 };
    expect(spentPowers(from(), cast)).toEqual([
      { name: 'Call the eels', uses: 2, refill: 'day', castKey: '1:call-the-eels' },
      { name: 'Reed breath', uses: 1, refill: 'rest', castKey: '1:reed-breath' },
      { name: 'Tide call', uses: 1, refill: 'week', castKey: '1:tide-call' },
    ]);
    expect(spentPowers(from(2, { klass: null }), cast)).toEqual([]);
  });
});
