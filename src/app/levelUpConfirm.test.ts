// Confirm's input and words (the level-up loop, LU12b, #834; Seam 1 and 2; lu-25, lu-26, lu-31; frames 75-F1, 75-F2).
// Invented names only (hard rule 2). In plain words:
//   1. A rolled level sends the roll as typed and the hit points it works out to, the picks as made with the gains in
//      words, the next level of the first class, no figures, and the allowed training.
//   2. A set gain sends the gain with no roll; a class with no hit die sends none; no training sends none.
//   3. An undone level's record reopens the preview with its picks (lu-31): the roll as typed, each trait pick, the
//      spells; a record with nothing kept opens on the average, as a fresh level does.
//   4. The toast says the level, the hit points and the gains in order; with nothing to add, the level alone.
//   5. The garb sent is the items the patron names, one an Update renamed too (#1646), and its gain's words name the
//      patron and tier, as "The Heron Mother’s tier 2 garb" (#1378).
//   6. The toast shortens a choice made to its pick alone, never a garb's words: a patron whose name holds ": " keeps
//      its whole name (#1378).
import { describe, expect, it } from 'vitest';
import type { LevelUpPreview } from '../modules/characters/levelUpPreview.ts';
import { traitListsOf, type TraitPick } from '../modules/characters/traitLists.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { hpChangeWords, levelConfirmOf, levelGains, levelGarbOf, levelToastGains, levelToastWords, picksOfRecord, sendWithGarb, type LevelUpPicks } from './levelUpConfirm.ts';

/** An invented list, each knack once but Bane. */
const fenKnack = () => traitListsOf([{ kind: 'traitList', packId: 'fen', packEntryId: 'fen-knack', name: 'Fen knack', data: { id: 'fen-knack', name: 'Fen knack', distinct: true, entries: [{ id: 'reed-step', name: 'Reed-step' }, { id: 'bane', name: 'Bane', repeats: true }] } } as unknown as ResolvedEntry])[0]!;

const who = { id: 'wren',campaignId: 'camp', ownerUserId: 'player' };
const rollRule = { dice: 'd6', modifier: null } as unknown as Extract<LevelUpPreview['hp'], { kind: 'roll' }>['rule'];

const preview = (hp: LevelUpPreview['hp']): LevelUpPreview => ({
  from: 3,
  to: 4,
  hp,
  changes: [],
  abilities: [
    { key: 'a', name: 'Beacon call', tag: 'New', from: 'class', sub: '', note: '', uses: null, change: null },
    { key: 'b', name: 'Hark', tag: 'Changed', from: 'class', sub: '', note: '', uses: null, change: '5+ on d6' },
  ],
  choices: [{ kind: 'trait', key: 'trait:fen-knack', listId: 'fen-knack', name: 'Fen knack', count: 1, sub: '' }],
  source: null,
});

const picks: LevelUpPicks = { hp: { text: ' 3 ', touched: true }, traits: { 'fen-knack': [{ entryId: 'reed-step' }] }, spells: ['mire-lamp'], cantrips: [], expertise: null };

describe('level.confirm input (lu-26)', () => {
  // Purpose: a rolled level sends everything in one request, as the record keeps it.
  it('sends the roll, the hit points, the picks with their words and the training', () => {
    const rolled = preview({ kind: 'roll', rule: rollRule, average: 4, before: 22 });
    const gains = levelGains(rolled, ['Fen knack: Reed-step']);
    expect(gains).toEqual(['Beacon call', 'Fen knack: Reed-step']);
    expect(levelConfirmOf({ who, preview: rolled, picks, gains, trainingId: 't1' })).toEqual({
      character: who,
      classIndex: 0,
      level: 4,
      hpGain: 3,
      hpRoll: 3,
      figures: {},
      picks: { hp: '3', traits: { 'fen-knack': [{ entryId: 'reed-step' }] }, spells: ['mire-lamp'], cantrips: [], words: ['Beacon call', 'Fen knack: Reed-step'] },
      trainingId: 't1',
    });
  });

  // Purpose: a set gain has no roll, and a class with no hit die gains none here (the GM gives them).
  it('sends a set gain with no roll, and none for a class with no die', () => {
    const set = levelConfirmOf({ who, preview: preview({ kind: 'set', gain: 2, fromLevel: 10, before: 40, after: 42 }), picks, gains: [], trainingId: null });
    expect(set.hpGain).toBe(2);
    expect(set).not.toHaveProperty('hpRoll');
    expect(set).not.toHaveProperty('trainingId');
    expect(set.picks).not.toHaveProperty('hp');
    expect(levelConfirmOf({ who, preview: preview({ kind: 'none' }), picks, gains: [], trainingId: null }).hpGain).toBe(0);
  });
});

describe('an undone level reopens with its picks (lu-31)', () => {
  // Purpose: the record's picks come back as the sheet keeps them, so the player redoes the level quickly.
  it('reads the roll, the trait picks and the spells back', () => {
    const fresh = preview({ kind: 'roll', rule: rollRule, average: 4, before: 22 });
    const rolled = { ...fresh, choices: [...fresh.choices, { kind: 'spell' as const, key: 'spell', name: 'Learn a spell', count: 1, sub: '' }] };
    const record = { picks: { hp: '3', traits: { 'fen-knack': [{ entryId: 'reed-step' }, { other: 'Mud sense', note: 'GM said yes' }, 7] }, spells: ['mire-lamp', 9], cantrips: [], words: ['Beacon call'] } };
    expect(picksOfRecord(record, rolled, { spells: ['mire-lamp', 'fog-step'], cantrips: [], traitList: () => fenKnack() })).toEqual({
      hp: { text: '3', touched: true },
      traits: { 'fen-knack': [{ entryId: 'reed-step' }, { other: 'Mud sense', note: 'GM said yes' }] },
      spells: ['mire-lamp'],
      cantrips: [],
      expertise: null,
    });
  });

  // Purpose (#2607): a spell or power the level no longer offers does not come back, nor more than the choice asks for;
  // with the choice gone, none does. Else it would go into the book with nothing on the sheet to show it.
  it('leaves out a spell the level no longer offers', () => {
    const none = preview({ kind: 'none' });
    const asks = (kind: 'spell' | 'known', count: number) => ({ ...none, choices: [{ kind, key: kind, name: 'Level 0', count, sub: '' }] });
    const record = { picks: { spells: ['mire-lamp', 'fog-step', 'eel-song'], cantrips: ['dry-boots', 'knot-charm'] } };
    const offered = { spells: ['fog-step', 'eel-song'], cantrips: ['knot-charm'] };
    expect(picksOfRecord(record, asks('spell', 1), offered)).toMatchObject({ spells: ['fog-step'], cantrips: [] });
    expect(picksOfRecord(record, asks('known', 1), offered)).toMatchObject({ spells: [], cantrips: ['knot-charm'] });
    expect(picksOfRecord(record, none, offered)).toMatchObject({ spells: [], cantrips: [] });
  });

  // Purpose: a trait pick comes back only while the level asks for its list, the list still has it, and no earlier level
  // has taken it since; one the list lets a character take again does come back. Else Confirm writes it unseen.
  it('leaves out a trait the level no longer asks for, or one since taken', () => {
    const none = preview({ kind: 'none' });
    const back = (kept: unknown[], held: TraitPick[] = [], at = none) =>
      picksOfRecord({ picks: { traits: { 'fen-knack': kept } } }, at, { spells: [], cantrips: [], traitList: (id) => (id === 'fen-knack' ? fenKnack() : undefined), traitHeld: () => held }).traits;
    const reed = { entryId: 'reed-step' };
    expect(back([reed])).toEqual({ 'fen-knack': [reed] });
    expect(back([reed], [], { ...none, choices: [] })).toEqual({});
    expect(back([reed], [reed])).toEqual({});
    expect(back([{ entryId: 'gone-knack' }])).toEqual({});
    expect(back([{ entryId: 'bane' }], [{ entryId: 'bane' }])).toEqual({ 'fen-knack': [{ entryId: 'bane' }] });
    expect(back([{ other: 'Mud sense', note: '' }], [{ other: 'Mud sense', note: '' }])).toEqual({});
  });

  // Purpose: a record that kept nothing opens as a fresh level does, on the average.
  it('opens on the average when the record kept no roll', () => {
    expect(picksOfRecord({ picks: {} }, preview({ kind: 'roll', rule: rollRule, average: 4, before: 22 }), { spells: [], cantrips: [] }).hp).toEqual({ text: '4', touched: false });
  });
});

describe('the garb a level sends (lu-27; #1329)', () => {
  const garbPreview: LevelUpPreview = {
    ...preview({ kind: 'none' }),
    abilities: [{ key: 'garb:2', name: 'Reed mantle', tag: 'New', from: 'garb', sub: '', note: '', uses: null, change: null, itemIds: ['reed-mantle', 'reed-cord'], garb: 'The Heron Mother’s tier 2 garb' }],
  };
  const item = (packEntryId: string, entryId: string, data: Record<string, unknown> = {}) => ({ kind: 'item', packId: 'fen', packEntryId, name: packEntryId, data, entryId }) as unknown as ResolvedEntry;

  // Purpose (#1646, in place of review of #1049 delta 2, nit 1): a tier with an item under the id the patron names and
  // one an Update renamed (its new entry `replaces` the old id) sends both, in the tier's order.
  it('sends an item by the id the patron names, and with it one an Update renamed', () => {
    const items = [item('reed-mantle', 'e-mantle'), item('reed-cord-2', 'e-cord', { replaces: ['reed-cord'] })];
    expect(levelGarbOf(garbPreview, items)).toEqual(['e-mantle', 'e-cord']);
  });

  // Purpose (#1729): the database refuses a level whose garb names one item twice, so an item that two ids of the patron's
  // lead to, or two tiers name, is sent once.
  it('sends an item named twice once', () => {
    const items = [item('reed-cord-2', 'e-cord', { replaces: ['reed-cord', 'reed-mantle'] })];
    expect(levelGarbOf({ ...garbPreview, abilities: [...garbPreview.abilities, ...garbPreview.abilities] }, items)).toEqual(['e-cord']);
  });

  // Purpose (#1646): an item an Update renamed (its new entry `replaces` the id the patron names) is sent by its own
  // library entry, since the database follows the rename (#1356); an item this device can't find is still left out.
  it('sends the entry of an item an Update renamed, and leaves out one this device can’t find', () => {
    const items = [item('reed-cord-2', 'e-cord', { replaces: ['reed-cord'] })];
    expect(levelGarbOf(garbPreview, items)).toEqual(['e-cord']);
  });

  // Purpose (review of PR 1893, finding 1): for the try after the database refused the garb, only the items under the
  // ids the patron names are sent, so a rename the database can't settle never costs the level.
  it('leaves the renamed items out of the second try', () => {
    const items = [item('reed-mantle', 'e-mantle'), item('reed-cord-2', 'e-cord', { replaces: ['reed-cord'] })];
    expect(levelGarbOf(garbPreview, items, true)).toEqual(['e-mantle']);
  });

  // Purpose (second review of PR 1893, nit 2): the level is sent a second time only when the database refused the garb,
  // in either of its two ways, and a renamed item was in it; never after another refusal or a lost answer.
  it('sends the level again only for a refused garb with a renamed item in it', async () => {
    const own = [item('reed-mantle', 'e-mantle'), item('reed-cord', 'e-cord')];
    const renamed = [item('reed-mantle', 'e-mantle'), item('reed-cord-2', 'e-cord', { replaces: ['reed-cord'] })];
    const sends = async (items: ResolvedEntry[], message: string) => {
      const sent: (readonly string[])[] = [];
      const done = await sendWithGarb(garbPreview, items, (garb) => {
        sent.push(garb);
        return Promise.resolve({ ok: false as const, message });
      });
      expect(done.message).toBe(message);
      return sent;
    };
    const both = ['e-mantle', 'e-cord'];
    for (const refused of ["That item isn't in this campaign's setting rules.", "The level's picks don't fit."]) {
      expect(await sends(renamed, refused)).toEqual([both, ['e-mantle']]);
      expect(await sends(own, refused)).toEqual([both]);
    }
    for (const other of ["This level's needs aren't met yet.", "Couldn't reach the server."]) expect(await sends(renamed, other)).toEqual([both]);
  });

  // Purpose (hard rule 5; delta 2, Important 1; #1378): the gain's words name the garb by its patron and tier, not its
  // items: "The Heron Mother’s tier 2 garb".
  it('names a garb gain by its patron and tier, “The Heron Mother’s tier 2 garb”', () => {
    expect(levelGains(garbPreview, [])).toEqual(['The Heron Mother’s tier 2 garb']);
  });
});

describe("the toast's gains (75-F1; #1378)", () => {
  const withPatron = (garb: string): LevelUpPreview => ({
    ...preview({ kind: 'none' }),
    abilities: [
      { key: 'class:0:Beacon call', name: 'Beacon call', tag: 'New', from: 'class', sub: '', note: '', uses: null, change: null },
      { key: 'garb:2', name: 'Reed mantle', tag: 'New', from: 'garb', sub: '', note: '', uses: null, change: null, itemIds: ['reed-mantle'], garb },
    ],
  });

  // Purpose (#1378; sitting C, 18 Dec 2026, question 6): the toast shortens a choice made to the pick alone, and keeps
  // the ability's and the garb's words whole.
  it('shortens a choice made to its pick, and keeps the garb’s words whole', () => {
    expect(levelToastGains(withPatron('The Heron Mother’s tier 2 garb'), ['Fen knack: Reed-step', null])).toEqual(['Beacon call', 'The Heron Mother’s tier 2 garb', 'Reed-step']);
  });

  // Purpose (review of PR 1440, nit 2): a choice made is cut by its own name, so a pick whose words hold ": " keeps them
  // whole ("Fen knack: Ward: lesser" → "Ward: lesser", not "lesser").
  it('cuts a choice made by its own name, so a pick holding “: ” stays whole', () => {
    expect(levelToastGains(withPatron('The Heron Mother’s tier 2 garb'), ['Fen knack: Ward: lesser'])).toEqual(['Beacon call', 'The Heron Mother’s tier 2 garb', 'Ward: lesser']);
  });

  // Purpose (#1378): a patron whose name holds ": " keeps its whole name in the toast; only a choice made is shortened.
  it('keeps a patron’s whole name when it holds “: ”', () => {
    expect(levelToastGains(withPatron('The Heron: Mother of the Fen’s tier 2 garb'), [])).toEqual(['Beacon call', 'The Heron: Mother of the Fen’s tier 2 garb']);
  });
});

describe("the toast's words (75-F1)", () => {
  // Purpose: the toast names the level, then the hit points and the gains, as frame 75-F1 writes it.
  it('names the level, the hit points and the gains', () => {
    expect(levelToastWords('Wren', 4, hpChangeWords(22, 3), ['Beacon call', 'Reed-step'])).toBe('Wren reached level 4. Hit points 22 → 25, Beacon call, Reed-step.');
    expect(levelToastWords('Wren', 4, hpChangeWords(null, 3), [])).toBe('Wren reached level 4.');
  });
});
