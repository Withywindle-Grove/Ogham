// Minor spells only (pp-13, ticket #625; docs/specs/player-pack-loop.md, Seam 2): a patch gives a class with no
// spellcasting a count of minor spells known by level (ZS-T1's third form, read by cl-3), from the list `known.listId`
// names. Such a class is offered its picks at creation, shows them as known entries, and has no slots, no spell book
// and no casting status. Every name is invented: the Reed Zine gives the Fen rules' Lantern Warden reed charms.
import { describe, expect, it } from 'vitest';
import { applyPatches, readPatches } from '../modules/library/patches.ts';
import { castingTypeOf, isMinorCaster, knownListId } from '../modules/library/minorCaster.ts';
import { bookOf, firstSpellsPlan, type SpellEntry } from '../modules/characters/firstSpells.ts';
import { magicOf } from '../modules/characters/magic.ts';
import { classHeadings } from '../modules/characters/creationSteps.ts';
import { castingStatus, castingStoppedBy } from '../modules/inventory/equipWarnings.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { hasSpells } from './MagicTab.tsx';
import { levelUpFor, type LevelUpCharacter } from './levelUpPickers.tsx';
import { slotsOf } from '../modules/characters/playState.ts';

const spell = (id: string, name: string): SpellEntry => ({ packEntryId: id, name, data: { id, name } });
const spells = [spell('frog-chorus', 'Frog chorus'), spell('dry-boots', 'Dry boots'), spell('knot-charm', 'Knot charm'), spell('glimmer', 'Glimmer')];
const charms = (extra: Record<string, unknown> = {}): SpellEntry => ({
  packEntryId: 'reed-charms',
  name: 'Reed charms',
  data: { levels: [{ level: 0, spells: ['frog-chorus', 'dry-boots', 'knot-charm'] }, { level: 1, spells: ['glimmer'] }], ...extra },
});
const warden = (): SpellEntry => ({
  packEntryId: 'lantern-warden',
  name: 'Lantern Warden',
  data: { name: 'Lantern Warden', progression: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] },
});
const patch = (known: Record<string, unknown>) =>
  readPatches([{ kind: 'patch', packId: 'reed', packEntryId: 'reed-charms-for-wardens', data: { byOption: 'reed-charms=on', match: { kind: 'class', ids: ['lantern-warden'] }, change: { spellcasting: { known } } } }], [{ packId: 'reed', name: 'The Reed Zine' }]);
/** The Lantern Warden as played with the Reed Zine's patch. */
const patched = (known: Record<string, unknown> = { byLevel: [{ level: 1, count: 2 }, { level: 2, count: 3 }], listLevel: 0, listId: 'reed-charms' }): SpellEntry => {
  const w = warden();
  return { ...w, data: applyPatches({ kind: 'class', ...w }, patch(known)).data };
};
const setting = (lists: SpellEntry[] = [charms()]) => ({ spells, lists, tables: [], choices: {} });

describe('a class given known by a patch (pp-13)', () => {
  // Purpose: the patch adds the whole section to a class that had none, so the class now holds `known` alone.
  it('is a caster of minor spells only once the patch is applied', () => {
    expect(isMinorCaster(warden().data)).toBe(false);
    expect(isMinorCaster(patched().data)).toBe(true);
  });

  // Purpose: at creation the step offers its minor picks from the list `known.listId` names, by `known.byLevel`.
  it('is offered its minor picks at creation from known.listId', () => {
    const plan = firstSpellsPlan(patched(), 1, setting())!;
    expect(plan.cantrips?.count).toBe(2);
    expect(plan.cantrips?.options.map((o) => o.id)).toEqual(['frog-chorus', 'dry-boots', 'knot-charm']);
    expect(plan.choose).toBeNull();
    expect(plan.given).toEqual([]);
    // Named by its list, as any known powers of a class that is neither a book nor a prayer caster.
    expect(plan.knownTitle).toBe('Reed charms');
  });

  // Purpose: a character made at level 2 is offered level 2's count (creation reads `byLevel` at its start level).
  it('is offered the count for its starting level', () => {
    expect(firstSpellsPlan(patched(), 2, setting())!.cantrips?.count).toBe(3);
  });

  // Purpose: with no list to read from (none named, or one no attached pack has) the class is offered nothing, never
  // another list's spells: the group is an empty level, as for any known powers whose list isn't found (#611's pin).
  it('is offered nothing from a list that is not there', () => {
    expect(firstSpellsPlan(patched({ byLevel: [{ level: 1, count: 2 }], listLevel: 0 }), 1, setting())!.cantrips?.options).toEqual([]);
    expect(firstSpellsPlan(patched(), 1, setting([]))!.cantrips?.options).toEqual([]);
  });

  // Purpose: the sheet shows the picks as known entries under the list's name: no spell book and no spells a day.
  it('shows its picks on the sheet as known entries, with no spell book and no slots', () => {
    const plan = firstSpellsPlan(patched(), 1, setting())!;
    const book = bookOf(plan, { chosen: [], rolled: {}, cantrips: ['frog-chorus', 'knot-charm'] });
    const magic = magicOf({ klass: patched(), race: null, level: 1, book, prepared: [], slots: [], spells, lists: [charms()] })!;
    expect(magic.perDay).toEqual([]);
    expect(magic.tabs.map((t) => t.title)).toEqual(['Reed charms']);
    expect(magic.tabs[0]!.rows.map((r) => r.name)).toEqual(['Frog chorus', 'Knot charm']);
    expect(magic.tabs.some((t) => t.id === 'book' || t.id === 'prepared')).toBe(false);
    // Before any pick, the list's tab is there and empty, as for any known-magic class.
    const none = magicOf({ klass: patched(), race: null, level: 1, book: [], prepared: [], slots: [], spells, lists: [charms()] })!;
    expect(none.tabs.map((t) => [t.title, t.rows.length, t.empty])).toEqual([['Reed charms', 0, 'No reed charms yet.']]);
  });

  // Purpose: the Magic tab (spells ready to cast, Prepare) is for a caster with slots: a minor-only class has none.
  it('gets no Magic tab and no slots', () => {
    const filled = {};
    expect(slotsOf(filled)).toEqual([]);
    expect(hasSpells({ klass: patched().data, filled } as never, { prepared: [] }, 1)).toBe(false);
  });

  // Purpose (#1998, mgt-66; mg-54): the same picks from a list of the class's own are powers, and that class has the tab
  // from its first pick; the caster of minor spells beside it has none at any level.
  it('has no Magic tab where the same class with a list of its own has one', () => {
    const minor = patched({ byLevel: [{ level: 2, count: 2 }], listLevel: 0, listId: 'reed-charms' }).data;
    const powers = { ...minor, spellcasting: { ...(minor.spellcasting as object), listId: 'reed-charms' } };
    const tab = (klass: Record<string, unknown>) => [1, 2].map((level) => hasSpells({ klass, filled: {} } as never, { prepared: [] }, level));
    expect(tab(minor)).toEqual([false, false]);
    expect(tab(powers)).toEqual([false, true]);
  });

  // Purpose (#2332): the powers class that rolls its first power at creation has the tab from level 1, though its picks
  // start at level 2. The class decides it, as for a caster with slots and an empty book: a character whose roll is not
  // there yet has the tab too ("Nothing ready"). The caster of minor spells has none, and with no roll neither has it.
  it('gives the powers class its Magic tab at level 1 when its first power is rolled at creation', () => {
    const known = { byLevel: [{ level: 2, count: 2 }], listLevel: 0, listId: 'reed-charms' };
    const at1 = (spellcasting: Record<string, unknown>) => hasSpells({ klass: { ...warden().data, spellcasting }, filled: {} } as never, { prepared: [] }, 1);
    const firstSpells = { rollTable: 'first-charm' };
    expect(at1({ listId: 'reed-charms', known, firstSpells })).toBe(true);
    expect(at1({ listId: 'reed-charms', known })).toBe(false);
    expect(at1({ known, firstSpells })).toBe(false);
  });

  // Purpose: no casting status, even when the patch also writes gear that stops casting: the class has nothing to stop.
  it('gets no casting status from gear', () => {
    const blocked = patched({ byLevel: [{ level: 1, count: 2 }], listLevel: 0, listId: 'reed-charms' });
    const withBlock = { ...blocked.data, spellcasting: { ...(blocked.data.spellcasting as object), blockedBy: { armour: 'any' } } };
    const mail = { name: 'Reed mail', slot: 'armour', armourType: 'heavy' };
    expect(castingStoppedBy({ class: withBlock }, mail)).toBeNull();
    expect(castingStatus({ class: withBlock }, [mail])).toBeNull();
    // A caster with slots and the same rule still gets it, as before.
    const fullCaster = { spellcasting: { listId: 'reed-charms', blockedBy: { armour: 'any' } }, progression: [{ level: 1, spellSlots: [1] }] };
    expect(castingStatus({ class: fullCaster }, [mail])?.statusName).toBe("Can't cast");
  });
});

describe('the list and casting type of a minor-only caster (pp-13)', () => {
  // Purpose: `known.listId` names the list; without it, the class's own `spellcasting.listId`.
  it('reads known.listId, else spellcasting.listId', () => {
    expect(knownListId({ known: { listId: 'reed-charms' }, listId: 'witch-list' })).toBe('reed-charms');
    expect(knownListId({ known: {}, listId: 'witch-list' })).toBe('witch-list');
    expect(knownListId({ known: {} })).toBe('');
    expect(knownListId(undefined)).toBe('');
  });

  // Purpose: a minor-only class's casting type, when the patch leaves it out, is its list's, else arcane.
  it("reads the list's casting type, else arcane", () => {
    expect(castingTypeOf(patched().data, [charms({ castingType: 'divine' })])).toBe('divine');
    expect(castingTypeOf(patched().data, [charms()])).toBe('arcane');
    expect(castingTypeOf(patched().data, [])).toBe('arcane');
    const own = { spellcasting: { castingType: 'lamp', known: { listId: 'reed-charms' } } };
    expect(castingTypeOf(own, [charms({ castingType: 'divine' })])).toBe('lamp');
  });

  // Purpose: the class's entry at creation says the casting type it reads.
  it('says its casting type on the class entry at creation', () => {
    const headings = classHeadings(patched(), null, {}, [], (k) => k, [], 'Kindred', [charms({ castingType: 'divine' })]);
    expect(headings.find((h) => h.label === 'Spellcasting')?.text).toBe('divine');
    expect(classHeadings(patched(), null, {}, [], (k) => k).find((h) => h.label === 'Spellcasting')?.text).toBe('arcane');
  });
});

describe('a class with both a spell list and a known list (pp-13)', () => {
  // Purpose: `known.listId` beside a class's own list: the minor picks come from it, the first spells from the class's.
  it('offers its minor picks from known.listId and its first spells from its own list', () => {
    const witchList: SpellEntry = { packEntryId: 'witch-list', name: 'Witch spells', data: { levels: [{ level: 1, spells: ['glimmer'] }] } };
    const witch: SpellEntry = {
      packEntryId: 'reed-witch',
      name: 'Reed witch',
      data: { spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1, firstSpells: { choose: 1 }, known: { byLevel: [{ level: 1, count: 1 }], listLevel: 0, listId: 'reed-charms' } } },
    };
    const plan = firstSpellsPlan(witch, 1, setting([witchList, charms()]))!;
    expect(plan.choose?.options.map((o) => o.id)).toEqual(['glimmer']);
    expect(plan.cantrips?.options.map((o) => o.id)).toEqual(['frog-chorus', 'dry-boots', 'knot-charm']);
    expect(isMinorCaster(witch.data)).toBe(false);
  });
});

describe('a minors-only class at level-up (#688; mg-3, mg-11)', () => {
  /** The campaign's setting holding one class, the spells and the lists. */
  const campaign = (klass: SpellEntry, lists: SpellEntry[] = [charms()]) => {
    const as = (kind: string, e: SpellEntry) => ({ kind, packId: 'fen', ...e });
    const all = [as('class', klass), ...lists.map((l) => as('spellList', l)), ...spells.map((s) => as('spell', s))];
    return { all, rulesSets: [], packs: [], items: [], ruleGroups: [], patches: [], choices: {} } as unknown as CampaignSetting;
  };
  const wren = (over: Partial<LevelUpCharacter> = {}): LevelUpCharacter => ({ name: 'Wren', level: 1, hpMax: 5, fields: {}, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: ['frog-chorus', 'knot-charm'], ...over });
  const offered = (options: readonly { id: string }[] | undefined) => options?.map((o) => o.id);

  // Purpose: the rise in the known count is one choice, named by its list; its picker offers the spells of
  // `known.listId` that the character does not have yet, and there is no spell to learn for a book.
  it('is offered the next count of minor picks from known.listId', () => {
    const { preview, pickers } = levelUpFor(campaign(patched()), wren(), 2);
    expect(preview.choices).toEqual([{ kind: 'known', key: 'known', name: 'Reed charms', count: 1, sub: 'Pick 1 more' }]);
    expect(pickers.cantripPlan?.cantrips?.count).toBe(1);
    expect(offered(pickers.cantripPlan?.cantrips?.options)).toEqual(['dry-boots']);
    expect(pickers.spellPlan).toBeNull();
  });

  // Purpose (#2404; crs-15, tsr-48): where the class's roll table holds the same powers, the level's choice says Roll, and
  // its picker has the whole table with the powers the character has marked as theirs; with too few left to roll, or a
  // table of other powers, the choice keeps the rows to pick.
  it('rolls the next one on the class’s table where the table holds the powers', () => {
    const tableOf = (ids: string[]) => ({ kind: 'table', packId: 'fen', packEntryId: 'first-charm', name: 'First charm', data: { id: 'first-charm', name: 'First charm', die: 'd3', gmOnly: false, rows: ids.map((id, i) => ({ min: i + 1, max: i + 1, result: id, spells: [id] })) } });
    const rolls = (count = 3) => {
      const klass = patched({ byLevel: [{ level: 1, count: 2 }, { level: 2, count }], listLevel: 0, listId: 'reed-charms' });
      return { ...klass, data: { ...klass.data, spellcasting: { ...(klass.data.spellcasting as Record<string, unknown>), firstSpells: { rollTable: 'first-charm' } } } };
    };
    const at = (ids: string[], count?: number) => {
      const setting = campaign(rolls(count));
      return levelUpFor({ ...setting, all: [...setting.all, tableOf(ids)] } as unknown as CampaignSetting, wren(), 2);
    };
    const { preview, pickers } = at(['frog-chorus', 'dry-boots', 'knot-charm']);
    expect(preview.choices).toEqual([expect.objectContaining({ kind: 'known', rolled: true, sub: 'Roll 1 more' })]);
    expect(offered(pickers.cantripPlan?.cantrips?.options)).toEqual(['frog-chorus', 'dry-boots', 'knot-charm']);
    expect(pickers.cantripPlan?.rollAgain?.held).toEqual(['frog-chorus', 'knot-charm']);
    for (const other of [at(['frog-chorus', 'dry-boots']), at(['frog-chorus', 'dry-boots', 'knot-charm'], 4)]) {
      expect(other.preview.choices[0]!.sub).toMatch(/^Pick/);
      expect(offered(other.pickers.cantripPlan?.cantrips?.options)).toEqual(['dry-boots']);
      expect(other.pickers.cantripPlan?.rollAgain).toBeUndefined();
    }
  });

  // Purpose: a level where the known count stays the same asks for nothing.
  it('is offered nothing at a level where the count stays the same', () => {
    const same = patched({ byLevel: [{ level: 1, count: 2 }], listLevel: 0, listId: 'reed-charms' });
    const { preview, pickers } = levelUpFor(campaign(same), wren(), 2);
    expect(preview.choices).toEqual([]);
    expect(pickers.cantripPlan).toBeNull();
  });

  // Purpose: a class with full spellcasting keeps both its offers, each from its own list: the spell it learns from
  // `spellcasting.listId`, its new minor spell from `known.listId`.
  it('leaves the offers of a class with full spellcasting as they are', () => {
    const witchList: SpellEntry = { packEntryId: 'witch-list', name: 'Witch spells', data: { levels: [{ level: 1, spells: ['glimmer'] }] } };
    const witch: SpellEntry = {
      packEntryId: 'reed-witch',
      name: 'Reed witch',
      data: {
        progression: [{ level: 1, spellSlots: [1] }, { level: 2, spellSlots: [2] }],
        spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1, firstSpells: { choose: 1 }, learnByLevel: [{ level: 2, count: 1 }], known: { byLevel: [{ level: 1, count: 1 }, { level: 2, count: 2 }], listLevel: 0, listId: 'reed-charms' } },
      },
    };
    const { preview, pickers } = levelUpFor(campaign(witch, [witchList, charms()]), wren({ classRef: 'reed-witch', spellBook: ['frog-chorus'] }), 2);
    expect(preview.choices).toEqual([
      { kind: 'spell', key: 'spell', name: 'Learn a spell', count: 1, sub: 'Pick 1 for your book' },
      { kind: 'known', key: 'known', name: 'Level 0', count: 1, sub: 'Pick 1 more' },
    ]);
    expect(offered(pickers.spellPlan?.learned[0]?.options)).toEqual(['glimmer']);
    expect(offered(pickers.cantripPlan?.cantrips?.options)).toEqual(['dry-boots', 'knot-charm']);
  });
});
