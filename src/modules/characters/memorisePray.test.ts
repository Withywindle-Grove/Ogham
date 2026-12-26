// MP-2 (#990): the readers of Memorise, Pray, the patron's standing and the rest (spec magic-tab-memorise-and-pray,
// The readers; Testing Decisions, seam A), and the app's side of a reversed memorised spell (MP-1's "~" key). Invented
// names only: Wenna Rook (arcane), Brother Aldo (divine, serves the Lantern Saint); Glimmer, Reed whisper, Ward of the
// fen, Unmake fear (reversed: Make fear), Mend wounds (reversed: Open wounds), Lamp of the saint, Sense the wicked.
// Purposes, each a plain sentence:
//   1. A stored list keeps an entry's `reversed: true` and reads any other value of it as the normal way.
//   2. A spell memorised both ways at one level is two rows, two counts and two cast keys, each way's castings apart.
//   3. On the fake database a reversed cast spends only the reversed entries, under the "~" key, and its Undo gives that
//      way's casting back; the GM's set keeps it; the normal way can't spend a casting memorised reversed.
//   4. The rest cuts a reduced or withheld level to its count, keeps the chosen order, and with no book at hand keeps
//      what is still in memory and the choice; the GM's rest prompt shows and writes the same.
//   5. The standing reads in words only while disfavoured, a sentence each: "−1 to attack.", "Level 1: 1 a day.",
//      "Level 2 spells are withheld.", then the GM's own words; Why and To atone only when written.
//   6. Memorise lists a level's spells by name, chosen or not, with a two-way choice for a spell whose way is memorised
//      and a duplicate refusal where the class forbids one; a spell only in lost books has no row and takes no place.
//   7. Pray offers the list it is given (with the patron's swaps), says a reversible spell is chosen at the cast, lowers
//      a reduced level and withholds a level at 0.
//   8. With one book of several lost, the rest studies only the spells of the books at hand; a spell of the lost book
//      stays ready only while it is in memory and has a place, and a choice that names one waits for the book (#2204).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { afterRest, cutToCounts } from './afterRest.ts';
import { castKey, castSpell, firstSpellsOpen, readySpells, setSpells, trimCasts, uncastSpell } from './magicState.ts';
import { chooseOneFewer, chooseOneMore, countSpells, magicTabLevels, restRows, type RestCharacter } from './magicView.ts';
import { lostBooksOf, spellSheetView, standingCut, standingView, type SpellSheetInput } from './memorisePray.ts';
import { restApply } from './nightRest.ts';
import { NO_STANDING, type PatronStanding } from './patronStanding.ts';
import { pinnedSpellBlocks } from './pinnedSpellBlocks.ts';
import { loadCharacterPlay, readSpellList, type PreparedSpell } from './playState.ts';
const normal = (spell: string, level: number): PreparedSpell => ({ spell, level });
const rev = (spell: string, level: number): PreparedSpell => ({ spell, level, reversed: true });
const disfavour = (over: Partial<PatronStanding> = {}): PatronStanding => ({ ...NO_STANDING, favoured: false, since: 3600, ...over });

describe('a reversed memorised entry (MP-1, MP-2)', () => {
  // Purpose 1.
  it('readSpellList keeps reversed: true and reads any other value as the normal way', () => {
    expect(readSpellList([{ spell: 'unmake-fear', level: 1, reversed: true }, { spell: 'unmake-fear', level: 1, reversed: 'yes' }, { spell: 'glimmer', level: 1, reversed: false }])).toEqual([
      rev('unmake-fear', 1),
      normal('unmake-fear', 1),
      normal('glimmer', 1),
    ]);
  });

  // Purpose 2.
  it('both ways at one level are two rows, two counts and two keys, each way cast apart', () => {
    const prepared = [normal('unmake-fear', 1), rev('unmake-fear', 1), rev('unmake-fear', 1)];
    expect(castKey(1, 'unmake-fear', true)).toBe('~1:unmake-fear');
    expect(castKey(1, 'unmake-fear')).toBe('1:unmake-fear');
    const spellsCast = { '~1:unmake-fear': 1 };
    expect(readySpells({ prepared, spellsCast })).toEqual([
      { spell: 'unmake-fear', level: 1, times: 1, cast: 0 },
      { spell: 'unmake-fear', level: 1, reversed: true, times: 2, cast: 1 },
    ]);
    expect(countSpells(prepared)).toEqual([{ spell: 'unmake-fear', level: 1, count: 1 }, { spell: 'unmake-fear', level: 1, reversed: true, count: 2 }]);
    const rows = magicTabLevels({ prepared, spellsCast }, [3])[0]!.rows;
    expect(rows.map((r) => [r.reversed ?? false, r.left])).toEqual([[false, 1], [true, 1]]);
    // The GM's trim keeps each way's castings against that way's entries only.
    expect(trimCasts({ '~1:unmake-fear': 3, '1:unmake-fear': 2 }, prepared)).toEqual({ '~1:unmake-fear': 2, '1:unmake-fear': 1 });
    // A reversed casting at level 0 is no always-ready glimmer: it closes the first spells.
    expect(firstSpellsOpen({ restedOnce: false, spellsCast: { '~0:glimmer': 1 }, prepared: [rev('glimmer', 0)] })).toBe(false);
  });

  // Purpose 2 (the steppers): + and − name the way; − without a way takes the last of either.
  it('the stepper adds and takes away by way', () => {
    const more = chooseOneMore([normal('unmake-fear', 1)], 'unmake-fear', 1, [2], null, true);
    expect(more).toEqual([normal('unmake-fear', 1), rev('unmake-fear', 1)]);
    expect(chooseOneFewer(more!, 'unmake-fear', 1, false)).toEqual([rev('unmake-fear', 1)]);
    expect(chooseOneFewer(more!, 'unmake-fear', 1)).toEqual([normal('unmake-fear', 1)]);
  });
});

describe('a reversed cast on the fake database (purpose 3)', () => {
  const registry = createAppRegistry();
  let world: FakeWorld;
  let gm: string;
  let sam: string;
  let campaign: string;
  let wenna: { id: string; campaignId: string; ownerUserId: string | null };
  const as = (id: string): CurrentUser => {
    world.signInAs(id);
    return { id, roles: { [campaign]: id === gm ? 'gm' : 'player' } };
  };
  beforeEach(() => {
    world = createFakeDb();
    gm = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, sam, 'player');
    wenna = { id: world.addCharacter(campaign, 'Wenna Rook', { ownerId: sam, approval: 'approved' }), campaignId: campaign, ownerUserId: sam };
    world.tables.character_play.push({ actor_id: wenna.id, campaign_id: campaign, prepared: [normal('unmake-fear', 1), rev('unmake-fear', 1)], uses_spent: {}, chosen: null, spells_cast: {}, rested_once: true });
  });

  it('spends the reversed casting under "~", leaves the normal one ready, and its Undo gives that way back', async () => {
    const cast = await runCommand(registry, world.db, as(sam), castSpell, { character: wenna, spell: 'unmake-fear', level: 1, reversed: true, name: 'Make fear' });
    expect(cast).toMatchObject({ ok: true, value: { '~1:unmake-fear': 1 } });
    // A second reversed cast: that way's one casting is spent.
    const again = await runCommand(registry, world.db, as(sam), castSpell, { character: wenna, spell: 'unmake-fear', level: 1, reversed: true, name: 'Make fear' });
    expect(again).toMatchObject({ ok: false, message: 'Every casting of Make fear is spent.' });
    // The normal way still has its own.
    expect(await runCommand(registry, world.db, as(sam), castSpell, { character: wenna, spell: 'unmake-fear', level: 1 })).toMatchObject({ ok: true, value: { '~1:unmake-fear': 1, '1:unmake-fear': 1 } });
    expect(await runCommand(registry, world.db, as(sam), uncastSpell, { character: wenna, spell: 'unmake-fear', level: 1, reversed: true })).toMatchObject({ ok: true, value: { '1:unmake-fear': 1 } });
  });

  it('the normal way cannot spend a casting memorised only reversed', async () => {
    world.tables.character_play[0]!.prepared = [rev('unmake-fear', 1)];
    expect(await runCommand(registry, world.db, as(sam), castSpell, { character: wenna, spell: 'unmake-fear', level: 1 })).toMatchObject({ ok: false });
  });

  it("the GM's set keeps a reversed casting for a reversed entry still ready", async () => {
    await runCommand(registry, world.db, as(sam), castSpell, { character: wenna, spell: 'unmake-fear', level: 1, reversed: true });
    expect(await runCommand(registry, world.db, as(gm), setSpells, { character: wenna, ready: [rev('unmake-fear', 1), normal('glimmer', 1)] })).toMatchObject({ ok: true });
    expect((await loadCharacterPlay(world.db, wenna.id))?.spellsCast).toEqual({ '~1:unmake-fear': 1 });
  });

  // Purpose 4 (the GM's rest prompt reads the standing): Brother Aldo's withheld level 2 comes back empty.
  // Purpose 2 (At hand): a pinned spell whose first casting left is memorised reversed says so, so its cast passes it on.
  it('a pinned block casts the way its first casting left was memorised', () => {
    const play = { prepared: [normal('unmake-fear', 1), rev('unmake-fear', 1)], spellsCast: { '1:unmake-fear': 1 } };
    expect(pinnedSpellBlocks([{ kind: 'spell', key: 'unmake-fear' }], play, () => true)).toEqual([{ spell: 'unmake-fear', ready: true, level: 1, times: 2, left: 1, castLevel: 1, castReversed: true }]);
  });

  // Purpose (#2141, #1005): Cast passes over a level the patron withholds; with only withheld castings the block names
  // that level, also when none is left, since a rest would not bring it back.
  it('a pinned block passes over a withheld level, and names it when nothing else is left to cast', () => {
    const pins = [{ kind: 'spell' as const, key: 'mend-wounds' }];
    const two = { prepared: [normal('mend-wounds', 1), normal('mend-wounds', 2)], spellsCast: {} };
    const block = (play: typeof two | { prepared: PreparedSpell[]; spellsCast: Record<string, number> }, ...withheld: number[]) => pinnedSpellBlocks(pins, play, () => true, null, new Set(withheld))[0];
    expect(block(two, 1)).toMatchObject({ castLevel: 2 });
    expect(block(two, 1)).not.toHaveProperty('withheld');
    expect(block(two, 1, 2)).toMatchObject({ castLevel: null, withheld: 1 });
    expect(block({ prepared: [normal('mend-wounds', 1)], spellsCast: { '1:mend-wounds': 1 } }, 1)).toMatchObject({ castLevel: null, withheld: 1 });
  });
});

describe('the rest under a penalty, and with no book at hand (purpose 4)', () => {
  const chosen = [normal('mend-wounds', 1), normal('sense-the-wicked', 1), normal('lamp-of-the-saint', 2), normal('mend-wounds', 1)];

  it('cuts a reduced level to its first entries in order, empties a withheld one, and leaves the rest', () => {
    expect(cutToCounts(chosen, [{ level: 1, count: 1 }])).toEqual([normal('mend-wounds', 1), normal('lamp-of-the-saint', 2)]);
    expect(afterRest({ prepared: [], chosen }, { cut: [{ level: 2, count: 0 }] }).prepared).toEqual([normal('mend-wounds', 1), normal('sense-the-wicked', 1), normal('mend-wounds', 1)]);
    // No standing: as built.
    expect(afterRest({ prepared: [], chosen })).toEqual({ prepared: chosen, chosen: null, spellsCast: {} });
  });

  it('with no book at hand keeps what is still in memory, clears the casts, and keeps the choice', () => {
    const prepared = [normal('reed-whisper', 1), normal('reed-whisper', 1), normal('ward-of-the-fen', 2)];
    const play = { prepared, chosen: [normal('glimmer', 1)], spellsCast: { '1:reed-whisper': 1, '2:ward-of-the-fen': 1 } };
    expect(afterRest(play, { lost: () => true }, [2, 1])).toEqual({ prepared: [normal('reed-whisper', 1)], chosen: [normal('glimmer', 1)], spellsCast: {} });
    // The book at hand (rule order: the book's rule before the choice): the choice becomes ready.
    expect(afterRest(play, { lost: () => false }, [2, 1])).toEqual({ prepared: [normal('glimmer', 1)], chosen: null, spellsCast: {} });
  });

  // Purpose 8 (#2204). The river book is lost; the home book is at hand; Unmake fear stands in both.
  describe('with one book of two lost', () => {
    const books = (state: 'lost' | 'destroyed' | null) => [
      { id: 'home', name: 'Home book', state: null, spells: ['glimmer', 'unmake-fear'] },
      { id: 'river', name: 'River book', state, spells: ['reed-whisper', 'ward-of-the-fen', 'unmake-fear'] },
    ];
    const { lost } = lostBooksOf(books('lost'), []);

    it('nothing chosen: a cast spell of the lost book does not come back, one in memory stays, in the same order', () => {
      const prepared = [normal('reed-whisper', 1), normal('glimmer', 1), normal('reed-whisper', 1), normal('unmake-fear', 1)];
      const spellsCast = { '1:reed-whisper': 1, '1:glimmer': 1, '1:unmake-fear': 1 };
      const ready = [normal('reed-whisper', 1), normal('glimmer', 1), normal('unmake-fear', 1)];
      expect(afterRest({ prepared, chosen: null, spellsCast }, { lost }, [4])).toEqual({ prepared: ready, chosen: null, spellsCast: {} });
      expect(afterRest({ prepared, chosen: null, spellsCast }, { lost: lostBooksOf(books('destroyed'), []).lost }, [4]).prepared).toEqual(ready);
    });

    it('a choice with a spell of the lost book waits whole; the book found again, the next rest makes it ready', () => {
      const chosen = [normal('glimmer', 1), normal('reed-whisper', 1)];
      const night = afterRest({ prepared: [normal('unmake-fear', 1), normal('reed-whisper', 1)], chosen, spellsCast: { '1:reed-whisper': 1 } }, { lost }, [2]);
      expect(night).toEqual({ prepared: [normal('glimmer', 1)], chosen, spellsCast: {} });
      expect(afterRest(night, { lost: lostBooksOf(books(null), []).lost }, [2])).toEqual({ prepared: chosen, chosen: null, spellsCast: {} });
    });

    it('a choice from the book at hand is used up, and a spell in memory keeps a free place only', () => {
      const play = { prepared: [normal('reed-whisper', 1), normal('ward-of-the-fen', 2)], chosen: [normal('glimmer', 1)] };
      // Level 1 has one place, and the choice takes it; level 2 is free.
      expect(afterRest(play, { lost }, [1, 1])).toEqual({ prepared: [normal('glimmer', 1), normal('ward-of-the-fen', 2)], chosen: null, spellsCast: {} });
      expect(afterRest(play, { lost }, [2, 1]).prepared).toEqual([normal('glimmer', 1), normal('reed-whisper', 1), normal('ward-of-the-fen', 2)]);
    });

    it('with one place left, the spell in memory that the choice names keeps it', () => {
      const prepared = [normal('reed-whisper', 1), normal('ward-of-the-fen', 1)];
      const chosen = [normal('glimmer', 1), normal('ward-of-the-fen', 1)];
      expect(afterRest({ prepared, chosen }, { lost }, [2])).toEqual({ prepared: chosen, chosen, spellsCast: {} });
    });

    it('a spell that no book holds comes back as today', () => {
      const prepared = [normal('old-song', 1)];
      expect(afterRest({ prepared, chosen: null, spellsCast: { '1:old-song': 1 } }, { lost }, [1]).prepared).toEqual(prepared);
    });

    it("the GM's prompt shows what the rest writes", () => {
      const play = { prepared: [normal('reed-whisper', 1), normal('glimmer', 1)], chosen: null, spellsCast: { '1:reed-whisper': 1 }, usesSpent: {}, restedOnce: true };
      const wenna: RestCharacter = { id: 'wenna', slots: [2], powers: [], play, limits: { lost } };
      expect(restRows([wenna])[0]!.becomeReady).toEqual([{ spell: 'glimmer', level: 1, count: 1 }]);
      expect(restApply([wenna], { wenna: true }, false).spells).toEqual([{ characterId: 'wenna', ready: [normal('glimmer', 1)] }]);
      // The slots count too: with a choice, both read the free place.
      const chose = { ...wenna, play: { ...play, chosen: [normal('glimmer', 1)], spellsCast: {} } };
      expect(restRows([chose])[0]!.becomeReady).toEqual([{ spell: 'glimmer', level: 1, count: 1 }, { spell: 'reed-whisper', level: 1, count: 1 }]);
      expect(restApply([chose], { wenna: true }, false).spells).toEqual([{ characterId: 'wenna', ready: [normal('glimmer', 1), normal('reed-whisper', 1)] }]);
    });
  });

  it("the GM's prompt shows what the cut leaves, and writes a cut of today's set even with nothing chosen", () => {
    const aldo: RestCharacter = { id: 'aldo', slots: [2, 1], powers: [], play: { prepared: [normal('mend-wounds', 1), normal('lamp-of-the-saint', 2)], chosen: null, spellsCast: {}, usesSpent: {}, restedOnce: true }, limits: { cut: [{ level: 2, count: 0 }] } };
    expect(restRows([aldo])[0]!.becomeReady).toEqual([{ spell: 'mend-wounds', level: 1, count: 1 }]);
    expect(restApply([aldo], { aldo: true }, false).spells).toEqual([{ characterId: 'aldo', ready: [normal('mend-wounds', 1)] }]);
    // Uncut, nothing changes: no line (as built).
    expect(restApply([{ ...aldo, limits: {} }], { aldo: true }, false).spells).toEqual([]);
  });

  it('with no book at hand the prompt writes the choice kept', () => {
    const wenna: RestCharacter = { id: 'wenna', slots: [2], powers: [], play: { prepared: [normal('reed-whisper', 1)], chosen: [normal('glimmer', 1)], spellsCast: {}, usesSpent: {}, restedOnce: true }, limits: { lost: () => true } };
    expect(restApply([wenna], { wenna: true }, false).spells).toEqual([{ characterId: 'wenna', ready: [normal('reed-whisper', 1)], chosen: [normal('glimmer', 1)] }]);
  });
});

describe("the patron's standing in words (purpose 5)", () => {
  it('in favour: nothing but that, the words kept unseen', () => {
    expect(standingView({ ...NO_STANDING, rolls: 1, why: 'Kept', spellsADay: [{ level: 2, count: 0 }] })).toEqual({ favoured: true, since: null, penalty: [], why: null, atone: null });
    expect(standingCut({ ...NO_STANDING, spellsADay: [{ level: 2, count: 0 }] })).toEqual([]);
    expect(standingCut(null)).toEqual([]);
  });

  it('disfavoured: the penalty a sentence each, levels in order, then the other words; Why and To atone as written', () => {
    const view = standingView(disfavour({ rolls: 1, spellsADay: [{ level: 2, count: 0 }, { level: 1, count: 1 }], other: 'No lantern may burn near the altar', why: 'Left the shrine dark in Thawmonth', atone: null }));
    expect(view).toEqual({
      favoured: false,
      since: 3600,
      penalty: ['−1 to attack.', 'Level 1: 1 a day.', 'Level 2 spells are withheld.', 'No lantern may burn near the altar'],
      why: 'Left the shrine dark in Thawmonth',
      atone: null,
    });
    expect(standingView(disfavour()).penalty).toEqual([]);
  });
});

describe('Memorise and Pray (purposes 6 and 7)', () => {
  const spells: Record<string, Record<string, unknown>> = {
    'unmake-fear': { reversible: true, reversed: { name: 'Make fear' } },
    'mend-wounds': { reversible: true, reversed: { name: 'Open wounds' } },
  };
  const arcane = { spellcasting: { type: 'book', castingType: 'arcane', recover: 'restAndStudy', reverseAt: 'memorise' } };
  const divine = { spellcasting: { type: 'divine', castingType: 'divine', recover: 'prayer' } };
  const input = (over: Partial<SpellSheetInput>): SpellSheetInput => ({
    klass: arcane,
    play: { prepared: [], chosen: null },
    slots: [2, 1],
    candidates: new Map([[1, ['unmake-fear', 'reed-whisper']], [2, ['ward-of-the-fen']]]),
    nameOf: (id) => id,
    spellData: (id) => spells[id] ?? {},
    classKeys: ['wizard-of-the-fen'],
    ...over,
  });

  it('Memorise: the rows by name, chosen or not, and a two-way choice for a spell memorised its way', () => {
    const view = spellSheetView(input({ play: { prepared: [], chosen: [rev('unmake-fear', 1)] } }));
    expect(view.standing).toBeNull();
    const level1 = view.levels[0]!;
    expect(level1).toMatchObject({ level: 1, slots: 2, chosen: 1, empty: 1, withheld: false });
    expect(level1.steps.map((s) => [s.spell, s.count, s.reversedCount ?? 0, s.way, s.atCast, s.refusal])).toEqual([
      ['reed-whisper', 0, 0, null, false, null],
      ['unmake-fear', 1, 1, { reversedName: 'Make fear' }, false, null],
    ]);
  });

  it('duplicates: false refuses a second copy, either way; a full level answers "full" first', () => {
    const klass = { spellcasting: { ...arcane.spellcasting, duplicates: false } };
    const once = spellSheetView(input({ klass, play: { prepared: [], chosen: [rev('unmake-fear', 1)] } })).levels[0]!.steps;
    expect(once.map((s) => [s.spell, s.refusal, s.mayAdd])).toEqual([['reed-whisper', null, true], ['unmake-fear', 'duplicate', false]]);
    // Full and a duplicate at once: the full level is the reason given.
    const full = spellSheetView(input({ klass, play: { prepared: [], chosen: [normal('unmake-fear', 1), normal('reed-whisper', 1)] } })).levels[0]!.steps;
    expect(full.map((s) => s.refusal)).toEqual(['full', 'full']);
  });

  it('a spell of a lost book has no row and takes no place; one chosen that no book holds keeps both', () => {
    const play = { prepared: [normal('reed-whisper', 1), normal('old-song', 1)], chosen: null };
    const level = spellSheetView(input({ play, candidates: new Map([[1, ['unmake-fear']]]), lost: (spell) => spell === 'reed-whisper' })).levels[0]!;
    expect(level).toMatchObject({ chosen: 1, empty: 1, full: false });
    expect(level.steps.map((s) => [s.spell, s.count])).toEqual([['old-song', 1], ['unmake-fear', 0]]);
  });

  it('lost books: the spells in no book at hand, and whether every book is gone', () => {
    const book = (id: string, state: 'lost' | 'destroyed' | null, ...held: string[]) => ({ id, name: id, state, spells: held });
    const read = (books: unknown) => {
      const { lost, every } = lostBooksOf(books, []);
      return [['glimmer', 'reed-whisper', 'in-no-book'].filter(lost), every];
    };
    expect(read([book('a', 'lost', 'glimmer', 'reed-whisper'), book('b', null, 'reed-whisper')])).toEqual([['glimmer'], false]);
    // With every book gone, a spell that no book holds is out of reach too: the list is empty.
    expect(read([book('a', 'lost', 'glimmer'), book('b', 'destroyed', 'reed-whisper')])).toEqual([['glimmer', 'reed-whisper', 'in-no-book'], true]);
    // One lost and one with no spells yet: a book is still at hand.
    expect(read([book('a', 'lost', 'glimmer'), book('b', null)])).toEqual([['glimmer'], false]);
    // The old flat list is one book at hand; no book at all is not a lost one.
    expect(read(['glimmer'])).toEqual([[], false]);
    expect(read([])).toEqual([[], false]);
  });

  // Purpose (review of PR 2182, nit 7): a book keeps the id a spell had when it was written in. The spell has a new id
  // since, and is known by either: lost with its lost book, and not lost while another book at hand has it by its new id.
  it('lost books: a spell renamed since is the same spell', () => {
    const spells = [{ packEntryId: 'fen-glimmer', data: { id: 'fen-glimmer', replaces: ['glimmer'] } }];
    const book = (id: string, state: 'lost' | null, ...held: string[]) => ({ id, name: id, state, spells: held });
    const lostOf = (...books: unknown[]) => ['fen-glimmer', 'glimmer'].filter(lostBooksOf(books, spells).lost);
    expect(lostOf(book('a', 'lost', 'glimmer'), book('b', null, 'reed-whisper'))).toEqual(['fen-glimmer', 'glimmer']);
    expect(lostOf(book('a', 'lost', 'glimmer'), book('b', null, 'fen-glimmer'))).toEqual([]);
  });

  it('Pray: the list given with its swaps, a reversible spell chosen at the cast', () => {
    const view = spellSheetView(input({ klass: divine, candidates: new Map([[1, ['mend-wounds', 'sense-the-wicked']], [2, ['lamp-of-the-saint']]]) }));
    expect(view.levels[0]!.steps.map((s) => [s.spell, s.way, s.atCast])).toEqual([['mend-wounds', null, true], ['sense-the-wicked', null, false]]);
  });

  it('Pray in disfavour: a reduced level counts less; a withheld one refuses + and counts nothing chosen there', () => {
    const standing = disfavour({ spellsADay: [{ level: 1, count: 1 }, { level: 2, count: 0 }] });
    const play = { prepared: [normal('mend-wounds', 1), normal('lamp-of-the-saint', 2)], chosen: null };
    const candidates = new Map([[1, ['mend-wounds', 'sense-the-wicked']], [2, ['lamp-of-the-saint']]]);
    const view = spellSheetView(input({ klass: divine, candidates, standing, play }));
    expect(view.standing?.penalty).toEqual(['Level 1: 1 a day.', 'Level 2 spells are withheld.']);
    expect(view.levels.map((l) => [l.level, l.slots, l.chosen, l.withheld, l.full, l.empty])).toEqual([
      [1, 1, 1, false, true, 0],
      [2, 0, 0, true, true, 0],
    ]);
    // A withheld level's rows say why before "full" would (the order: withheld, then full).
    expect(view.levels[1]!.steps.map((s) => [s.spell, s.count, s.refusal])).toEqual([['lamp-of-the-saint', 0, 'withheld']]);
    expect(view.levels[0]!.steps.map((s) => s.refusal)).toEqual(['full', 'full']);
    // In favour the same play fits and nothing is cut.
    const favoured = spellSheetView(input({ klass: divine, candidates, play, standing: NO_STANDING }));
    expect(favoured.standing).toBeNull();
    expect(favoured.levels.map((l) => [l.slots, l.chosen, l.withheld])).toEqual([[2, 1, false], [1, 1, false]]);
  });
});
