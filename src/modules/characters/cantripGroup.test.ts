// The cantrip group (magic loop MG1, #663; mg-7 to mg-9, SB-3, SB-7): one reader says, for a caster at a level, whether
// its glimmers are always ready or prepared each day and how many; the Magic tab's view and Prepare's view build the
// group from it; Prepare's save takes a level-0 choice up to the group's size. Invented: the Fen Rules, a Wren of the
// Fen-witch class, the list "Fen lore" whose level 0 is "Glimmers" (Spark of the Fen, Reed hum, Mud wink).
// Purposes, each a plain sentence:
//   1. The reader says always ready for "all", for no `memorise` and for a level-0 block with neither; prepared with
//      the block's number; a level row's own number wins from its level up; a class without `known` has no group.
//   2. The Magic tab lists every book glimmer, at will, first, for an always-ready caster; for a prepared one only the
//      chosen glimmers, as a spell level is listed, sized by the reader.
//   3. Prepare shows the glimmer group first for a prepared caster, sized by the reader, and none for an always-ready one;
//      Same as yesterday fits with the group in it.
//   4. A level-0 choice up to the group's size saves, through the app's check and on the stand-in database; one over is
//      refused with a reason and nothing is saved.
//   5. The glimmer group adds nothing to the full sheet's spells a day (`perDay` stays slot-based).
//   6. A character made before this change keeps its stored rows: its book's glimmers show at once when always ready.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { cantripGroupOf } from './firstSpells.ts';
import { magicOf } from './magic.ts';
import { castKey, chooseSpells, sameAsYesterday } from './magicState.ts';
import { chooseOneMore, magicTabLevels, prepareView } from './magicView.ts';
import { loadCharacterPlay, preparedProblem, type PreparedSpell } from './playState.ts';

const known = (more: Record<string, unknown> = {}) => ({ listId: 'fen-lore', type: 'book', known: { byLevel: [{ level: 1, count: 2 }, { level: 4, count: 3 }], ...more } });
const at0 = (...spells: string[]): PreparedSpell[] => spells.map((spell) => ({ spell, level: 0 }));

describe('1. the reader (mg-7, mg-8, mg-9)', () => {
  it('"all" is always ready, every known glimmer', () => {
    expect(cantripGroupOf(known({ memorise: 'all' }), 1)).toEqual({ level: 0, ready: 'always', size: 2, usesPerDay: null });
  });

  it('a number is prepared each day, that many', () => {
    expect(cantripGroupOf(known({ memorise: 2 }), 1)).toEqual({ level: 0, ready: 'prepared', size: 2, usesPerDay: null });
  });

  it("a level row's own memorise wins from its level up; below it the block's", () => {
    const casting = { known: { memorise: 1, byLevel: [{ level: 1, count: 2 }, { level: 3, count: 3, memorise: 3 }, { level: 5, count: 4 }] } };
    expect(cantripGroupOf(casting, 2)?.size).toBe(1);
    expect(cantripGroupOf(casting, 3)?.size).toBe(3);
    expect(cantripGroupOf(casting, 6)?.size).toBe(3);
    // A row of "all" makes the group always ready from that level.
    expect(cantripGroupOf({ known: { memorise: 2, byLevel: [{ level: 1, count: 2 }, { level: 4, count: 3, memorise: 'all' }] } }, 4)?.ready).toBe('always');
  });

  it('no memorise at all is always ready (the silent default, mg-8)', () => {
    expect(cantripGroupOf(known(), 4)).toEqual({ level: 0, ready: 'always', size: 3, usesPerDay: null });
    // A value the reader can't read (0, "some") is no memorise.
    expect(cantripGroupOf(known({ memorise: 0 }), 1)?.ready).toBe('always');
    expect(cantripGroupOf(known({ memorise: 'some' }), 1)?.ready).toBe('always');
  });

  it('a class without known, or with its option off, has no group', () => {
    expect(cantripGroupOf({ listId: 'fen-lore', type: 'book' }, 1)).toBeNull();
    expect(cantripGroupOf(null, 1)).toBeNull();
    expect(cantripGroupOf(known({ option: 'fen-glimmers' }), 1, {})).toBeNull();
    expect(cantripGroupOf(known({ option: 'fen-glimmers' }), 1, { 'fen-glimmers': 'on' })?.ready).toBe('always');
  });

  it('keeps usesPerDay and the list level the block names', () => {
    expect(cantripGroupOf(known({ memorise: 'all', usesPerDay: 2, listLevel: 0 }), 1)).toEqual({ level: 0, ready: 'always', size: 2, usesPerDay: 2 });
  });
});

describe('2. the Magic tab (mg-2)', () => {
  const always = cantripGroupOf(known({ memorise: 'all' }), 1)!;
  const prepared = cantripGroupOf(known({ memorise: 2 }), 1)!;

  it('always ready: every book glimmer first, at will, each with Cast, none crossed out', () => {
    const levels = magicTabLevels({ prepared: [{ spell: 'thorn-dart', level: 1 }], spellsCast: {} }, [1], undefined, { group: always, book: ['spark-of-the-fen', 'reed-hum'] });
    expect(levels.map((l) => [l.level, l.group ?? null])).toEqual([[0, 'always'], [1, null]]);
    expect(levels[0]!.rows.map((r) => [r.spell, r.offersCast, r.spent, r.dots])).toEqual([
      ['spark-of-the-fen', true, false, []],
      ['reed-hum', true, false, []],
    ]);
  });

  it('prepared: only the chosen glimmers, as a spell level, sized by the reader', () => {
    const play = { prepared: [...at0('spark-of-the-fen', 'spark-of-the-fen'), { spell: 'thorn-dart', level: 1 }], spellsCast: { [castKey(0, 'spark-of-the-fen')]: 1 } };
    const [glimmers] = magicTabLevels(play, [1], undefined, { group: prepared, book: ['spark-of-the-fen', 'reed-hum', 'mud-wink'] });
    expect(glimmers).toMatchObject({ level: 0, slots: 2, group: 'prepared' });
    expect(glimmers!.rows.map((r) => [r.spell, r.times, r.left])).toEqual([['spark-of-the-fen', 2, 1]]);
  });
});

describe('3. Prepare (mg-2)', () => {
  const prepared = cantripGroupOf(known({ memorise: 2 }), 1)!;
  const candidates = new Map([
    [0, ['spark-of-the-fen', 'reed-hum', 'mud-wink']],
    [1, ['thorn-dart']],
  ]);

  it('a prepared caster has the glimmer group first, sized by the reader, its chosen counted', () => {
    const view = prepareView({ prepared: [], chosen: at0('reed-hum') }, [1], candidates, undefined, { cantrips: prepared });
    expect(view.levels.map((l) => [l.level, l.slots, l.chosen])).toEqual([[0, 2, 1], [1, 1, 0]]);
    expect(view.levels[0]!.steps.map((s) => s.spell)).toEqual(['reed-hum', 'spark-of-the-fen', 'mud-wink']);
    expect(view.empty).toBe(2);
    expect(view.beyond).toEqual([]);
  });

  it('an always-ready caster has no glimmer group', () => {
    const view = prepareView({ prepared: [], chosen: null }, [1], candidates, undefined, { cantrips: cantripGroupOf(known({ memorise: 'all' }), 1) });
    expect(view.levels.map((l) => l.level)).toEqual([1]);
  });

  it('Same as yesterday fits with the glimmers in it', () => {
    const view = prepareView({ prepared: [...at0('reed-hum', 'mud-wink'), { spell: 'thorn-dart', level: 1 }], chosen: null }, [1], candidates, undefined, { cantrips: prepared });
    expect(view.sameAsYesterday).toMatchObject({ offers: true, fits: true });
  });

  it('+ takes a glimmer up to the size, then refuses', () => {
    const room = { level: 0, size: 2 };
    expect(chooseOneMore(at0('reed-hum'), 'mud-wink', 0, [1], room)).toEqual(at0('reed-hum', 'mud-wink'));
    expect(chooseOneMore(at0('reed-hum', 'mud-wink'), 'spark-of-the-fen', 0, [1], room)).toBeNull();
    expect(chooseOneMore([], 'mud-wink', 0, [1])).toBeNull();
  });
});

describe('4. saving a level-0 choice (SB-3)', () => {
  it('the check takes level 0 up to the size; one over is refused with a reason', () => {
    expect(preparedProblem(at0('reed-hum', 'mud-wink'), [1], { level: 0, size: 2 })).toBeNull();
    expect(preparedProblem(at0('reed-hum', 'mud-wink', 'spark-of-the-fen'), [1], { level: 0, size: 2 })).toBe('Level 0 takes 2 a day; take one off first.');
    // The list's own word for the group when it has one, as the screens head it (review finding 6; lv-1).
    expect(preparedProblem(at0('reed-hum', 'mud-wink', 'spark-of-the-fen'), [1], { level: 0, size: 2, title: 'Glimmers' })).toBe('Glimmers take 2 a day; take one off first.');
    expect(preparedProblem(at0('reed-hum'), [1])).toBe('There are no level 0 slots yet.');
  });

  const registry = createAppRegistry();
  let world: FakeWorld;
  let sam: string;
  let campaign: string;
  let wren: { id: string; campaignId: string; ownerUserId: string | null };
  const as = (id: string): CurrentUser => {
    world.signInAs(id);
    return { id, roles: { [campaign]: 'player' } };
  };

  beforeEach(() => {
    world = createFakeDb();
    const gm = world.addPerson('priya@fen.example', 'Priya');
    sam = world.addPerson('sam@fen.example', 'Sam');
    campaign = world.addCampaign('The Fen Barrows', gm);
    world.addMember(campaign, sam, 'player');
    wren = { id: world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }), campaignId: campaign, ownerUserId: sam };
    // Rested once: a choice waits for the next rest.
    world.tables.character_play.push({ actor_id: wren.id, campaign_id: campaign, prepared: [], uses_spent: {}, chosen: null, spells_cast: {}, rested_once: true });
  });

  it('the stand-in database saves glimmers up to the size and refuses one over, saving nothing', async () => {
    const glimmers = { level: 0, size: 2 };
    const two = [...at0('reed-hum', 'mud-wink'), { spell: 'thorn-dart', level: 1 }];
    expect(await runCommand(registry, world.db, as(sam), chooseSpells, { character: wren, chosen: two, slots: [1], glimmers })).toMatchObject({ ok: true });
    expect((await loadCharacterPlay(world.db, wren.id))?.chosen).toEqual(two);
    const three = [...two, ...at0('spark-of-the-fen')];
    expect(await runCommand(registry, world.db, as(sam), chooseSpells, { character: wren, chosen: three, slots: [1], glimmers })).toMatchObject({ ok: false, message: 'Level 0 takes 2 a day; take one off first.' });
    expect((await loadCharacterPlay(world.db, wren.id))?.chosen).toEqual(two);
  });

  it('Same as yesterday carries the glimmers ready today into the choice', async () => {
    const today = [...at0('reed-hum'), { spell: 'thorn-dart', level: 1 }];
    world.tables.character_play[0]!.prepared = today;
    expect(await runCommand(registry, world.db, as(sam), sameAsYesterday, { character: wren })).toMatchObject({ ok: true });
    expect((await loadCharacterPlay(world.db, wren.id))?.chosen).toEqual(today);
  });
});

describe('5. spells a day stay slot-based (SB-7)', () => {
  it('the glimmer group adds nothing to perDay', () => {
    const klass = { packEntryId: 'fen-witch', name: 'Fen-witch', data: { spellcasting: known({ memorise: 2 }) } };
    const lists = [{ packEntryId: 'fen-lore', name: 'Fen lore', data: { levels: [{ level: 0, spells: ['reed-hum'] }, { level: 1, spells: ['thorn-dart'] }] } }];
    const magic = magicOf({ klass, race: null, level: 1, book: ['reed-hum', 'thorn-dart'], prepared: [...at0('reed-hum'), { spell: 'thorn-dart', level: 1 }], slots: [1], spells: [], lists });
    expect(magic?.perDay.map((d) => [d.level, d.count])).toEqual([[1, 1]]);
  });
});

describe('6. a character made before this change', () => {
  it('stored rows unchanged: an always-ready caster shows its book glimmers at once', () => {
    const levels = magicTabLevels({ prepared: [], spellsCast: {} }, [1], undefined, { group: cantripGroupOf(known(), 1)!, book: ['reed-hum'] });
    expect(levels).toEqual([{ level: 0, slots: 0, group: 'always', rows: [expect.objectContaining({ spell: 'reed-hum', offersCast: true })] }]);
  });
});
