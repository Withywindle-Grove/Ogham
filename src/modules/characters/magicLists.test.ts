// What Arcana and Divinity list, read from the packs (magicLists.ts; specs/magic-tab.md, MGT11, #2142; seam A). Invented
// packs, coins and classes only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { listedActivities, divinePowersOf, usesWords, type ActivitySetting } from './magicLists.ts';

const COINS = [
  { key: 'heron', label: 'herons' },
  { key: 'reed', label: 'reeds' },
];
const MENTOR = {
  id: 'mentor',
  name: 'Learn from a mentor',
  castingTypes: ['arcane'],
  icon: 'book-cover',
  button: 'Seek counsel',
  duration: { amount: 1, unit: 'week' },
  costs: [{ amount: 'a favour' }],
  rules: { blocks: [{ p: 'A mentor teaches one spell.' }] },
  source: 'p. 30',
};
const RESEARCH = {
  id: 'research',
  name: 'Research a spell',
  castingTypes: ['arcane', 'divine'],
  duration: { amount: 3, unit: 'week' },
  costs: [{ amount: { heron: 4 }, per: 'level' }],
  roll: { dice: 'd20', bands: [{ range: '1-7', label: 'Nothing', result: 'The notes burn.' }, { range: '8+', label: 'Found', result: 'The spell is yours.' }] },
  atTheEnd: 'Write it in a book.',
  blurb: 'Find a spell of your own.',
};
const setting = (packs: { packId: string; downtime?: Record<string, unknown> }[], choices: Record<string, string> = {}, gate: ActivitySetting['attached']['gate'] = () => undefined): ActivitySetting => ({ packs, choices, attached: { gate } });
const MAGE = { classIds: ['fen-mage'], castingType: 'arcane' };
const names = (list: { name: string }[]) => list.map((a) => a.name);

describe('the activities a caster has', () => {
  // Purpose: every attached pack's activities for this caster are listed, the packs in the stack's order and each pack's
  // in its own; two packs' activities of one id both show; one for another kind of caster, or for nobody, does not.
  it('every pack’s, in order, for this caster only', () => {
    const packs = [
      { packId: 'top', downtime: { activities: [RESEARCH, { id: 'vigil', name: 'Keep a vigil', castingTypes: ['divine'] }] } },
      { packId: 'none' },
      { packId: 'low', downtime: { activities: [{ ...RESEARCH, name: 'Research by the marsh' }, { id: 'rest', name: 'Rest' }, { id: 'ledger', name: 'Mend a ledger', classes: ['fen-mage'] }] } },
    ];
    expect(names(listedActivities(setting(packs), MAGE, COINS))).toEqual(['Research a spell', 'Research by the marsh', 'Mend a ledger']);
    expect(names(listedActivities(setting(packs), { classIds: [], castingType: 'divine' }, COINS))).toEqual(['Research a spell', 'Keep a vigil', 'Research by the marsh']);
  });

  // Purpose: an activity behind an option shows only while the option has that choice, and one in a part of the pack the
  // campaign leaves out does not show.
  it('not one whose option is off, nor one in a part left out', () => {
    const packs = [{ packId: 'top', downtime: { activities: [{ ...MENTOR, option: 'mentors=on' }, { ...RESEARCH, part: 'deep-lore' }] } }];
    const part = (allowed: string[]) => () => ({ parts: [{ id: 'deep-lore', name: 'Deep lore', kind: 'toolkit' as const }], allowed });
    const listed = (mentors: string, allowed: string[]) => names(listedActivities(setting(packs, { mentors }, part(allowed)), MAGE, COINS));
    expect(listed('on', ['deep-lore'])).toEqual(['Learn from a mentor', 'Research a spell']);
    expect(listed('off', ['deep-lore'])).toEqual(['Research a spell']);
    expect(listed('on', [])).toEqual(['Learn from a mentor']);
  });

  // Purpose: the row's line and the pop-up's facts are written from the pack's figures: one week and three weeks, a
  // favour as written, an amount in the setting's coins for each level, and the roll's dice.
  it('its time, cost and roll', () => {
    const [mentor, research] = listedActivities(setting([{ packId: 'top', downtime: { activities: [MENTOR, RESEARCH] } }]), MAGE, COINS);
    expect([mentor!.time, mentor!.cost, mentor!.roll]).toEqual(['1 week', 'a favour', '']);
    expect([research!.time, research!.cost, research!.roll]).toEqual(['3 weeks', '4 herons a level', 'd20']);
    const worded = { id: 'item', name: 'Make a thing', castingTypes: ['arcane'], duration: 'The GM sets it', costs: [{ amount: 200, per: 'each night' }, 'a rare reed'], roll: 'd20, 8 or more' };
    const [item] = listedActivities(setting([{ packId: 'top', downtime: { activities: [worded] } }]), MAGE, COINS);
    expect([item!.time, item!.roll]).toEqual(['The GM sets it', 'd20, 8 or more']);
  });

  // Purpose: the pop-up has the book's words, else the pack's one line, then what each result does and what comes at
  // the end; the icon, the button's word and the page are the pack's, with the app's own where it gives none.
  it('its words, its results, its button and its page', () => {
    const [mentor, research] = listedActivities(setting([{ packId: 'top', downtime: { activities: [MENTOR, RESEARCH] } }]), MAGE, COINS);
    expect(mentor!.words).toEqual({ blocks: [{ kind: 'p', text: 'A mentor teaches one spell.' }] });
    expect([mentor!.button, mentor!.page, mentor!.packId, mentor!.results]).toEqual(['Seek counsel', 'p. 30', 'top', []]);
    expect(research!.words).toBe('Find a spell of your own.');
    expect([research!.button, research!.icon, research!.page]).toEqual(['Downtime', 'hourglass', '']);
    expect(research!.results).toEqual([
      { lead: '1-7, Nothing', text: 'The notes burn.' },
      { lead: '8+, Found', text: 'The spell is yours.' },
      { lead: 'At the end', text: 'Write it in a book.' },
    ]);
  });

  // Purpose: a pack's odd shapes never break the page: what cannot be read is left out.
  it('odd shapes read as nothing', () => {
    expect(listedActivities(setting([{ packId: 'top', downtime: { activities: 'none' } }]), MAGE, COINS)).toEqual([]);
    const [odd] = listedActivities(setting([{ packId: 'top', downtime: { activities: [null, 'x', { ...MENTOR, duration: { amount: 3 }, costs: 'much', roll: { bands: [1, {}] }, rules: 7, blurb: 4 }] } }]), MAGE, COINS);
    expect([odd!.time, odd!.cost, odd!.roll, odd!.words, odd!.results]).toEqual(['', '', '', null, []]);
  });
});

describe('the divine powers of a class', () => {
  const klass = {
    source: 'p. 18',
    abilities: [
      { name: 'Send back the restless', uses: { count: 2, per: 'day' }, turningTableId: 'fen-sending' },
      { name: 'Steady flame', uses: { count: 1, per: 'day' }, icon: 'moon', blurb: 'while the lamp burns', note: 'No wind puts it out.', source: 'p. 19' },
      { name: 'Lamp craft', note: 'Trims wicks.' },
      { name: 'Deep sight', uses: { count: 3, per: 'week' }, fromLevel: 5 },
    ],
  };

  // Purpose: the powers are the class's abilities with uses, in the pack's order, but not the turning, which is a row of
  // its own, and not one of a later level.
  it('the abilities with uses, from their level, without the turning', () => {
    expect(names(divinePowersOf(klass, 3, 'Send back the restless'))).toEqual(['Steady flame']);
    expect(names(divinePowersOf(klass, 5, 'Send back the restless'))).toEqual(['Steady flame', 'Deep sight']);
    expect(names(divinePowersOf(klass, 3, null))).toEqual(['Send back the restless', 'Steady flame']);
    expect(divinePowersOf(null, 3, null)).toEqual([]);
  });

  // Purpose: a power brings its icon (the sun without one), its uses, its one line, its words and its page (the class's
  // without one of its own).
  it('its icon, uses, words and page', () => {
    const [flame, sight] = divinePowersOf(klass, 5, 'Send back the restless');
    expect(flame).toEqual({ name: 'Steady flame', icon: 'moon', uses: 1, per: 'day', blurb: 'while the lamp burns', words: 'No wind puts it out.', page: 'p. 19' });
    expect([sight!.icon, sight!.words, sight!.page]).toEqual(['sun', null, 'p. 18']);
  });
});

describe('uses in words', () => {
  // Purpose: a row says how often in words, a count from three as a number, with the pack's own word for when they come
  // back; no limit says nothing.
  it('once, twice, then the number', () => {
    expect(usesWords({ count: 1, per: 'day' })).toBe('Once a day');
    expect(usesWords({ count: 2, per: 'encounter' })).toBe('Twice an encounter');
    expect(usesWords({ count: 999, per: 'full moon' })).toBe('999 times each full moon');
    expect(usesWords({ count: 1, per: '' })).toBe('Once');
    expect(usesWords(null)).toBe('');
  });
});
