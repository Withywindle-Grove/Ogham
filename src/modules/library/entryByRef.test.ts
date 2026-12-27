// A renamed entry keeps working on every sheet (spec supplement-import, #315): a character's stored kindred, class,
// spell, background or patron id reads the entry that `replaces` it, and nothing stored is rewritten. Invented content only.
import { describe, expect, it } from 'vitest';
import { entryByRef, idsOfEntry, idsOfRef, ofKindByRef, sameRef } from './stack.ts';
import { entryByRef as entryByRefInPlay, settingInPlay } from './settingInPlay.ts';
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { classRace, offeredToKindred, raceAsPlayed, replacesKindredTraits } from '../characters/creation.ts';
import { listById, traitListsOf, traitSteps, fieldsListLeavesOut } from '../characters/traitLists.ts';
import { patronOf, patronProblemIn, patronNeededIn } from '../characters/patrons.ts';
import { kindredTables } from '../characters/kindredTables.ts';
import { spellChoice } from '../characters/firstSpells.ts';
import { fieldForCharacter } from './optionGate.ts';
import type { FieldDefinition } from '../characters/fields.ts';

const entry = (kind: string, id: string, data: Record<string, unknown> = {}, name = id) => ({ kind, packEntryId: id, name, data: { id, name, ...data } });

// The Update renamed the kindred "ash-kin" to "ash-born" and the class "reed-warden" to "fen-warden".
const ashBorn = entry('race', 'ash-born', { replaces: ['ash-kin'] }, 'Ash-born');
const fenWarden = entry('class', 'fen-warden', { replaces: ['reed-warden'] }, 'Fen warden');
const all = [ashBorn, fenWarden, entry('race', 'bog-folk'), entry('spell', 'mud-step')];

describe('the read-side lookup by a stored id', () => {
  // Purpose: a character who stored the old id reads the new entry, and one with the new id or an unknown id reads as before.
  it('answers an old id with the entry that replaces it, the new id with itself, and nothing for an id no entry had', () => {
    expect(entryByRef(all, 'race', 'ash-kin')).toBe(ashBorn);
    expect(entryByRef(all, 'race', 'ash-born')).toBe(ashBorn);
    expect(entryByRef(all, 'class', 'reed-warden')).toBe(fenWarden);
    expect(entryByRef(all, 'race', 'marsh-kin')).toBeUndefined();
    expect(entryByRef(all, 'race', null)).toBeUndefined();
    expect(entryByRef(undefined, 'race', 'ash-kin')).toBeUndefined();
  });

  // Purpose: an old id belongs to its kind, so a class's old id never finds a kindred.
  it('keeps an old id to its kind', () => {
    expect(entryByRef(all, 'class', 'ash-kin')).toBeUndefined();
  });

  // Purpose: a list of one kind (a setting's spells or patrons, whose entries carry no kind) returns its own entry, not a copy.
  it('finds the entry itself in a list of one kind', () => {
    const spells = [{ packEntryId: 'mud-walk', data: { replaces: ['mud-step'] } }];
    expect(ofKindByRef(spells, 'spell', 'mud-step')).toBe(spells[0]);
    expect(ofKindByRef(spells, 'spell', '')).toBeUndefined();
  });

  // Purpose: comparing a pack's list of ids with a stored id holds through the rename, either way round.
  it('compares two ids through the rename', () => {
    expect(sameRef(all, 'race', 'ash-kin', 'ash-born')).toBe(true);
    expect(sameRef(all, 'race', 'ash-born', 'ash-kin')).toBe(true);
    expect(sameRef(all, 'race', 'ash-kin', 'bog-folk')).toBe(false);
    expect(sameRef(all, 'race', 'marsh-kin', 'marsh-kin')).toBe(true);
    expect(idsOfEntry(ashBorn)).toEqual(['ash-born', 'ash-kin']);
    expect(idsOfRef(all, 'race', 'ash-kin')).toEqual(['ash-kin', 'ash-born']);
    expect(idsOfRef(all, 'race', 'marsh-kin')).toEqual(['marsh-kin']);
  });

  // Purpose: the lookup never changes what the caller holds, so a stored id can't be rewritten by reading it.
  it('leaves the stored id and the entries as they were', () => {
    const character = { raceRef: 'ash-kin', classRef: 'reed-warden' };
    const before = JSON.stringify(all);
    entryByRef(all, 'race', character.raceRef);
    idsOfRef(all, 'class', character.classRef);
    expect(character).toEqual({ raceRef: 'ash-kin', classRef: 'reed-warden' });
    expect(JSON.stringify(all)).toBe(before);
  });
});

describe('the readers a sheet uses, with a renamed kindred or class', () => {
  // Purpose: a kindred-class whose `race` names the kindred's old id still stands for it, and still replaces its traits.
  it('reads a kindred-class bound to the old id', () => {
    const races = [ashBorn];
    const klass = { race: 'ash-kin' };
    expect(classRace(klass, races)).toBe(ashBorn);
    expect(offeredToKindred(entry('class', 'ash-kin-class', klass), ashBorn)).toBe(true);
    expect(replacesKindredTraits(klass, idsOfRef(all, 'race', 'ash-born'))).toBe(true);
    expect(raceAsPlayed(ashBorn, { data: klass })?.data).not.toHaveProperty('replaces');
  });

  // Purpose: a slot table bound to the kindred's old id (`forRaces`) is still offered to the renamed kindred.
  it('offers a table bound to the old id', () => {
    const table = { kind: 'table', packId: 'fen', packEntryId: 'ash-trinkets', name: 'Ash trinkets', data: { uses: ['creation.trinket'], forRaces: ['ash-kin'], die: '1d4', rows: [{ min: 1, max: 4, result: 'A charm' }] } };
    expect(kindredTables(ashBorn, [table], [{ packId: 'fen', name: 'Fen' }]).trinket?.name).toBe('Ash trinkets');
  });

  // Purpose: a sheet field for some kindreds or classes still shows for a character with the old id.
  it('shows a field for the kindred and class by either id', () => {
    const gate = { classes: ['fen-warden'], races: ['ash-born'] };
    expect(fieldForCharacter(gate, { classRef: 'reed-warden', raceRef: 'ash-kin' }, all)).toBe(true);
    expect(fieldForCharacter(gate, { classRef: 'reed-warden', raceRef: 'bog-folk' }, all)).toBe(false);
  });

  // Purpose: a background (a trait-list pick) keeps its list when the list, or the kindred in a per-race list, was renamed.
  it('finds a trait list by its old id, and a per-race list by the kindred’s old or new id', () => {
    const lists = traitListsOf([
      entry('traitList', 'fen-backgrounds', { replaces: ['backgrounds'], entries: [{ id: 'reed-cutter', name: 'Reed cutter' }] }),
      entry('traitList', 'omens-ash-kin', { entries: [{ id: 'crow', name: 'Crow' }], excludeRaces: [] }),
    ]);
    expect(listById(lists, 'backgrounds')?.id).toBe('fen-backgrounds');
    // An old id two lists both claim finds neither, and one that is still a list's own id finds that list, as every
    // rename read takes it (replaces.ts; review of spec supplement-import, nit 8).
    const twice = [{ ...lists[0]!, id: 'fen-signs', replaces: ['backgrounds'] }, { ...lists[0]!, id: 'reed-signs', replaces: ['backgrounds', 'omens-ash-kin'] }, lists[1]!];
    expect(listById(twice, 'backgrounds')).toBeUndefined();
    expect(listById(twice, 'omens-ash-kin')?.id).toBe('omens-ash-kin');
    const fields: FieldDefinition[] = [
      { key: 'background', label: 'Background', type: 'list', from: 'backgrounds' } as FieldDefinition,
      { key: 'omen', label: 'Omen', type: 'text' } as FieldDefinition,
    ];
    const layout = new Map([['omen', { from: 'omens-{race}', option: '' }]]);
    const steps = traitSteps(fields, lists, { layout, raceId: idsOfRef(all, 'race', 'ash-kin') });
    expect(steps.map((s) => [s.id, s.keeps])).toEqual([
      ['fen-backgrounds', 'id'],
      ['omens-ash-kin', 'name'],
    ]);
    // The new id alone finds the per-race list named with the old one, as the kindred goes by both.
    expect(traitSteps(fields, lists, { layout, raceId: idsOfRef(all, 'race', 'ash-born') }).map((s) => s.id)).toContain('omens-ash-kin');
  });

  // Purpose: a list that leaves out the kindred by its old id still leaves out a character with the new id.
  it('leaves out a field for a kindred excluded by its old id', () => {
    const lists = traitListsOf([entry('traitList', 'vows', { entries: [{ id: 'silence', name: 'Silence' }], excludeRaces: ['ash-kin'] })]);
    const fields = [{ key: 'vow', label: 'Vow', type: 'list', from: 'vows' } as FieldDefinition];
    expect([...fieldsListLeavesOut(fields, lists, new Map(), { raceRef: idsOfRef(all, 'race', 'ash-born'), values: {} }, {})]).toEqual(['vow']);
  });

  // Purpose: a patron stored by its old id is still the character's patron, and a class stored by its old id still finds its patrons.
  it('reads a patron and a class by their old ids', () => {
    const patron = entry('patron', 'the-lantern-warden', { replaces: ['lantern-warden'], followers: { classes: ['fen-warden'] } }, 'The Lantern Warden');
    const creation = { patron: { id: 'lantern-warden', name: 'The Lantern Warden' } };
    expect(patronOf(creation, [patron])?.name).toBe('The Lantern Warden');
    const setting = [...all, patron];
    expect(patronNeededIn(setting, 'reed-warden', {}, [])).toBe(true);
    expect(patronNeededIn(setting, 'reed-warden', creation, [])).toBe(false);
    expect(patronProblemIn(setting, 'reed-warden', creation, [], [])).toBeNull();
    expect(creation.patron.id).toBe('lantern-warden');
  });

  // Purpose: a spell stored in a book by its old id shows the spell's name now, and keeps the id it was stored by.
  it('names a spell stored by its old id', () => {
    const spells = [{ packEntryId: 'mud-walk', name: 'Mud walk', packId: 'fen', data: { replaces: ['mud-step'] } }];
    const choice = spellChoice('mud-step', 1, spells, [], 1);
    expect(choice).toMatchObject({ id: 'mud-step', name: 'Mud walk' });
  });
});

// The setting in play's lookup by kind and id (spec setting-in-play, seam 1; arch2-7, SP5 #843): built from a pack an
// Update renamed a class, a kindred and an item in, every lookup by id finds the entry by the id it replaced.
describe('the setting in play finds a renamed entry by its old id', () => {
  const pack: CampaignPack = {
    id: 'link-fen', campaignId: 'camp-fen', packId: 'row-fen', metaId: 'fen', refId: 'fen', name: 'Fen Rules', shortName: 'Fen Rules',
    version: '2', kind: 'homebrew', optionChoices: {}, priority: 1, overrides: {}, campaignHomebrew: false,
  };
  const row = (kind: CampaignEntry['kind'], id: string, name: string, replaces: string[]): CampaignEntry => ({ packId: 'row-fen', kind, packEntryId: id, name, data: { id, name, replaces } });
  const setting = settingInPlay(
    [pack],
    [row('class', 'fen-warden', 'Fen warden', ['reed-warden']), row('race', 'ash-born', 'Ash-born', ['ash-kin']), row('item', 'bog-lantern', 'Bog lantern', ['marsh-lamp'])],
    null,
  );

  // Purpose: a character who stored a class, a kindred or an item before the rename reads the renamed entry, from the
  // setting's entries and from its items alike, and the new id still finds it.
  it('answers the old id of a class, a kindred and an item with the entry that replaces it', () => {
    expect(entryByRefInPlay(setting.all, 'class', 'reed-warden')?.name).toBe('Fen warden');
    expect(entryByRefInPlay(setting.all, 'race', 'ash-kin')?.name).toBe('Ash-born');
    expect(entryByRefInPlay(setting.all, 'item', 'marsh-lamp')?.name).toBe('Bog lantern');
    expect(entryByRefInPlay(setting.items, 'item', 'marsh-lamp')?.name).toBe('Bog lantern');
    expect(entryByRefInPlay(setting.items, 'item', 'bog-lantern')?.name).toBe('Bog lantern');
  });

  // Purpose: an old id stays with its kind, and an id no entry ever had finds nothing.
  it('keeps an old id to its kind and finds nothing for an unknown id', () => {
    expect(entryByRefInPlay(setting.all, 'race', 'reed-warden')).toBeUndefined();
    expect(entryByRefInPlay(setting.all, 'item', 'peat-lamp')).toBeUndefined();
  });
});

describe('the rename map kept per list (review of #848, B7)', () => {
  // Purpose: the rename map is built once per list, and a lookup asked again, on a list of one kind too, gives the same
  // answer; a list that grew in place is read again, so a rename added to it is found.
  it('answers the same when asked again, and reads a list again once it grew', () => {
    const list = [ashBorn, entry('race', 'bog-folk')];
    expect(entryByRef(list, 'race', 'ash-kin')).toBe(ashBorn);
    expect(entryByRef(list, 'race', 'ash-kin')).toBe(ashBorn);
    expect(entryByRef(list, 'race', 'marsh-kin')).toBeUndefined();
    const marsh = entry('race', 'marsh-born', { replaces: ['marsh-kin'] });
    list.push(marsh);
    expect(entryByRef(list, 'race', 'marsh-kin')).toBe(marsh);
    expect(entryByRef(list, 'race', 'ash-kin')).toBe(ashBorn);

    const spells = [{ packEntryId: 'mud-walk', data: { replaces: ['mud-step'] } }];
    expect(ofKindByRef(spells, 'spell', 'mud-step')).toBe(spells[0]);
    expect(ofKindByRef(spells, 'spell', 'mud-step')).toBe(spells[0]);
    // The same list read as another kind keeps its own map: an old id belongs to its kind.
    expect(ofKindByRef(spells, 'patron', 'mud-step')).toBe(spells[0]);
    expect(ofKindByRef(spells, 'spell', 'mud-run')).toBeUndefined();
  });
});
