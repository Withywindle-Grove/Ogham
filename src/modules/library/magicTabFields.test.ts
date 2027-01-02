// The Magic tab's pack fields, imported and read back with their fallbacks (#1738; specs/magic-tab.md, MGT1). Invented
// content only: the Fen rules' reed circle and its Warden.
import { describe, expect, it } from 'vitest';
import { packFile } from './exportPack.ts';
import { heldSpellsOf, limitWordsOf, magicActivitiesOf, magicSectionCasters, patronKindOf, patronPictureOf, patronsWordOf, patronWordsOf, powerIconOf, powerLimitOf, scrollCopyOf } from './magicTabFields.ts';
import { readPackJson } from './packFile.ts';
import { storedDowntime, withStoredLists } from './storedLists.ts';

const CIRCLE = { id: 'circle', name: 'Reed circle', tile: 'Circle', word: 'circle', disfavour: { label: 'Silence', ruleId: 'circle-disfavour' }, icons: { favoured: 'sun', disfavoured: 'moon' }, realmLabel: 'Water', symbolItemId: 'reed-token' };
const RESEARCH = { id: 'research', name: 'Research', classes: ['reed-speaker'], icon: 'calendar', button: 'Study' };
const PRAY = { id: 'vigil', name: 'Vigil', castingTypes: ['divine'] };

const read = (more: Record<string, unknown>) => {
  const result = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', version: '1', kind: 'setting' }, items: [{ id: 'reed-token', name: 'Reed token' }], ...more }));
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

describe("the Magic tab's pack fields (#1738)", () => {
  // Purpose: the import keeps each field on its entry as written, and the readers give it back.
  it('keeps the fields through the import', () => {
    const pack = read({
      rulesSets: [{ id: 'fen-settings', name: 'Fen', patronKinds: [CIRCLE], magic: { text: 'x', sections: [{ heading: 'Praying', castingTypes: ['divine'] }] } }],
      classes: [{ id: 'reed-speaker', name: 'Reed speaker', abilities: [{ name: 'Fen sight', icon: 'moon' }], spellcasting: { scrollCopy: { onFailure: 'never', when: 'downtime' } } }],
      spells: [{ id: 'mist', name: 'Mist', icon: 'moon', usage: { per: 'week', times: 3 } }],
    });
    const data = (kind: string) => pack.entries.find((e) => e.kind === kind)!.data;
    expect(patronKindOf([data('rulesSet')], 'circle')).toEqual(CIRCLE);
    expect(magicSectionCasters(data('rulesSet').magic, 'Praying')).toEqual(['divine']);
    expect(powerIconOf((data('class').abilities as Record<string, unknown>[])[0]!)).toBe('moon');
    expect(scrollCopyOf(data('class').spellcasting)).toEqual({ onFailure: 'never', when: 'downtime' });
    expect(powerIconOf(data('spell'))).toBe('moon');
    expect(powerLimitOf(data('spell'), { usesPerDay: 1 }, 1)).toEqual({ per: 'week', times: 3 });
  });

  // Purpose: a patron with no kind, or an unknown one, takes the first kind; with no kinds, the app's words and its own
  // icons (null); a kind that leaves a field out takes that word alone.
  it('falls back for a kind of patron', () => {
    const set = { patronKinds: [CIRCLE, { id: 'demon', word: 'demon' }] };
    expect(patronKindOf([set], undefined).id).toBe('circle');
    expect(patronKindOf([set], 'nothing').id).toBe('circle');
    expect(patronKindOf([set], 'demon')).toMatchObject({ word: 'demon', tile: 'Patron', disfavour: { label: 'Disfavour', ruleId: '' } });
    expect(patronKindOf([{}], 'demon')).toEqual({ id: '', name: 'Patron', tile: 'Patron', word: 'deity', disfavour: { label: 'Deity disfavour', ruleId: '' }, icons: { favoured: null, disfavoured: null }, realmLabel: '', symbolItemId: '' });
  });

  // Purpose (MGT12, #2134): every word and icon a screen says for a patron comes from its kind, the symbol's from the
  // pack's own item; a word the kind leaves out, a symbol the setting lacks, and no patron at all read as the app's own.
  it("gives a patron's words and icons, the app's own where the pack has none", () => {
    const from = { rulesSets: [{ patronKinds: [{ id: 'god' }, CIRCLE, { id: 'lost', symbolItemId: 'ex-gone' }] }], all: [{ kind: 'item', packEntryId: 'reed-token', name: 'Reed token', data: {} }] };
    const own = { tile: 'Patron', said: 'patron', word: 'deity', disfavour: 'Deity disfavour', disfavourRuleId: '', icons: { favoured: 'calf', disfavoured: 'oni' }, realm: 'Realm', symbol: 'Holy symbol' };
    expect(patronWordsOf(from, { kind: 'circle' })).toEqual({ tile: 'Circle', said: 'circle', word: 'circle', disfavour: 'Silence', disfavourRuleId: 'circle-disfavour', icons: { favoured: 'sun', disfavoured: 'moon' }, realm: 'Water', symbol: 'Reed token' });
    expect(patronWordsOf(from, { kind: 'lost' })).toEqual({ ...own, disfavour: 'Disfavour' });
    expect(patronWordsOf({ rulesSets: [], all: [] }, { kind: 'circle' })).toEqual(own);
    // No patron to read: never the first kind's words.
    expect(patronWordsOf({ ...from, rulesSets: [{ patronKinds: [CIRCLE] }] }, null)).toEqual(own);
    expect(patronWordsOf(null, { kind: 'circle' })).toEqual(own);
  });

  // Purpose (MGT12): before one is picked, the patrons offered are called by the word they share, else "patron".
  it('names the patrons offered together by the word they share', () => {
    const from = { rulesSets: [{ patronKinds: [{ id: 'god' }, CIRCLE, { id: 'demon', word: 'demon' }] }], all: [] };
    expect(patronsWordOf(from, [{ kind: 'circle' }, { kind: 'circle' }]).tile).toBe('Circle');
    expect(patronsWordOf(from, [{ kind: 'circle' }, { kind: 'god' }]).said).toBe('patron');
    expect(patronsWordOf(from, [{ kind: 'demon' }, { kind: 'god' }]).tile).toBe('Patron');
    expect(patronsWordOf(from, []).tile).toBe('Patron');
  });

  // Purpose: a section names the kinds of caster it is for; one the pack does not mark names none (every caster).
  it('gives a section’s kinds of caster, none for an unmarked one', () => {
    const magic = { sections: [{ heading: 'Praying', castingTypes: ['divine'] }] };
    expect(magicSectionCasters(magic, 'Praying')).toEqual(['divine']);
    expect(magicSectionCasters(magic, 'Casting')).toEqual([]);
    expect(magicSectionCasters(undefined, 'Casting')).toEqual([]);
  });

  // Purpose: a power's icon is the sun without one, or with one the app lacks.
  it("falls back to the sun for a power's icon", () => {
    expect(powerIconOf({})).toBe('sun');
    expect(powerIconOf({ icon: 'ex-fog' })).toBe('sun');
  });

  // Purpose: the spell's own usage wins over known.usesPerDay (the order, turned round, fails here); byLevel takes the
  // highest row reached; with no row reached the class's count stands; with neither there is no limit.
  it("reads a power's limit, the spell's usage first", () => {
    const spell = { usage: { per: 'week', byLevel: [{ level: 5, times: 3 }, { level: 2, times: 2 }] } };
    expect(powerLimitOf(spell, { usesPerDay: 1 }, 4)).toEqual({ per: 'week', times: 2 });
    expect(powerLimitOf(spell, { usesPerDay: 1 }, 5)).toEqual({ per: 'week', times: 3 });
    expect(powerLimitOf(spell, { usesPerDay: 1 }, 1)).toEqual({ per: 'day', times: 1 });
    expect(powerLimitOf({}, { usesPerDay: 4 }, 1)).toEqual({ per: 'day', times: 4 });
    expect(powerLimitOf({}, {}, 1)).toBeNull();
  });

  // Purpose (#2520): a limit in the book's words is read whole, without its final full stop alone; words that are missing
  // or no words read as none. The app counts nothing from them. Words alone win over the class's count (#2661), with a `per`
  // beside them or none; words that are no words do not, and a count of the power's own stands beside its words.
  it("reads a power's limit in the book's words, and no count from them", () => {
    expect(limitWordsOf({ text: ' Once per traveller, p. 9. Not twice. ' })).toBe('Once per traveller, p. 9. Not twice');
    expect(limitWordsOf({ per: 'day', times: 1, text: 'Once at dusk' })).toBe('Once at dusk');
    for (const none of [undefined, {}, { text: '' }, { text: 7 }, 'Once', { per: 'day', times: 1 }]) expect(limitWordsOf(none), JSON.stringify(none)).toBe('');
    expect(powerLimitOf({ usage: { text: 'Once per traveller' } }, {}, 1)).toBeNull();
    for (const usage of [{ text: 'Always active' }, { per: 'day', text: 'Always active' }]) expect(powerLimitOf({ usage }, { usesPerDay: 2 }, 1), JSON.stringify(usage)).toBeNull();
    for (const usage of [undefined, {}, { text: '' }, { text: ' ' }, { text: 7 }]) expect(powerLimitOf({ usage }, { usesPerDay: 2 }, 1), JSON.stringify(usage)).toEqual({ per: 'day', times: 2 });
    expect(powerLimitOf({ usage: { per: 'week', times: 3, text: 'Thrice a week' } }, { usesPerDay: 2 }, 1)).toEqual({ per: 'week', times: 3 });
  });

  // Purpose: an activity is shown to the classes or the kind of caster it names, and to nobody when it names neither;
  // without an icon and a button it takes the hourglass and "Downtime".
  it('gives a caster their downtime activities', () => {
    const downtime = { activities: [RESEARCH, PRAY, { id: 'rest', name: 'Rest' }] };
    expect(magicActivitiesOf(downtime, { classIds: ['reed-speaker'], castingType: 'arcane' })).toEqual([{ id: 'research', name: 'Research', icon: 'calendar', button: 'Study', data: RESEARCH }]);
    expect(magicActivitiesOf(downtime, { classIds: [], castingType: 'divine' })).toEqual([{ id: 'vigil', name: 'Vigil', icon: 'hourglass', button: 'Downtime', data: PRAY }]);
    expect(magicActivitiesOf(undefined, { classIds: [], castingType: 'divine' })).toEqual([]);
  });

  // Purpose: without them, a failed copy may be tried again and a copy is made at any time.
  it('falls back for a copy from a scroll', () => {
    expect(scrollCopyOf({ scrollCopy: { note: 'x', onFailure: 'later' } })).toEqual({ onFailure: 'again', when: 'anyTime' });
    expect(scrollCopyOf(undefined)).toEqual({ onFailure: 'again', when: 'anyTime' });
  });

  // Purpose: a patron's art is kept by the import as a creature's is, read back with its artist, and exported without
  // the words the import added.
  it("keeps a patron's picture and its artist", () => {
    const pack = read({
      images: [{ id: 'warden', type: 'art', visibility: 'revealable', file: 'art/warden.webp', alt: 'A figure in the reeds' }],
      patrons: [{ id: 'reed-warden', name: 'Reed Warden', imageId: 'warden', imageCredit: 'A. Painter' }],
    });
    expect(pack.art?.map((a) => a.id)).toEqual(['warden']);
    const patron = pack.entries.find((e) => e.kind === 'patron')!;
    expect(patronPictureOf(patron, 'p1')).toMatchObject({ alt: 'A figure in the reeds', credit: 'A. Painter' });
    expect(patronPictureOf({ kind: 'patron', data: {} }, 'p1')).toBeNull();
    const { file } = packFile({ name: 'Fen rules', version: '1', kind: 'setting' }, pack.entries);
    expect((file.patrons as Record<string, unknown>[])[0]).not.toHaveProperty('imageAlt');
  });

  // Purpose: the spells a scroll holds are read from its imported entry, each once; a thing with none, or with a wrong
  // shape, holds none (#2139).
  it('reads the spells a scroll holds', () => {
    const pack = read({ items: [{ id: 'damp-scroll', name: 'Damp scroll', spells: ['mist', ' lamp ', 'mist', 3] }, { id: 'reed-token', name: 'Reed token' }, { id: 'torn-scroll', name: 'Torn scroll', spells: 'mist' }] });
    const held = (id: string) => heldSpellsOf(pack.entries.find((e) => e.kind === 'item' && e.packEntryId === id)!.data);
    expect([held('damp-scroll'), held('reed-token'), held('torn-scroll')]).toEqual([['mist', 'lamp'], [], []]);
  });

  // Purpose: a top-level downtime is kept with its activities, stored with the pack, and exported again; the file's own
  // meta can't write the stored key.
  it('keeps a top-level downtime through import, storage and export', () => {
    const pack = read({ downtime: { activities: [RESEARCH] } });
    expect(pack.downtime).toEqual({ activities: [RESEARCH] });
    expect(pack.warnings).toEqual([]);
    const extra = withStoredLists(pack.meta.extra, pack);
    expect(storedDowntime(extra)).toEqual({ activities: [RESEARCH] });
    const { file } = packFile({ name: 'Fen rules', version: '1', kind: 'setting', extra }, []);
    expect(file.downtime).toEqual({ activities: [RESEARCH] });
    expect(file.meta).not.toHaveProperty('$downtime');
    expect(read({ meta: { name: 'Fen rules', $downtime: { activities: [RESEARCH] } } }).meta.extra).not.toHaveProperty('$downtime');
  });

  // Purpose: every member of a campaign can read what is stored, so an activity with a GM mark or secret steps is left
  // out and said (hard rule 5).
  it('leaves out an activity that keeps something from players', () => {
    const pack = read({ downtime: { activities: [RESEARCH, { id: 'dig', progress: { secret: true, steps: [{ name: 'The vault' }] } }, { id: 'plot', gmOnly: ['rules'] }] } });
    expect(pack.downtime).toEqual({ activities: [RESEARCH] });
    expect(pack.warnings).toHaveLength(2);
    expect(JSON.stringify(withStoredLists(pack.meta.extra, pack))).not.toContain('The vault');
  });

  // Purpose: every member can read what is stored, so no link mark is left in it, whose kind and id would tell what the
  // words don't: not in a text, a list, a field's name, a mark in another's label or one that never closed; a value that
  // is no text stays, also where the section has no activities. One note says so, however many marks there are.
  it('stores the words of a downtime’s link marks, and no mark, and says so once', () => {
    const study = { id: 'study', name: 'Study with [[npc:tom-q7|Old Tom]]', costs: [{ amount: 5 }], tips: ['At [[place:q7-weir]]', '[[npc:tom-q7|the man of the [[place:q7-weir|weir]] house]]'], '[[table:q7-list|Notes]]': { text: 'Ask [[npc: q7-tom' } };
    const plain = { id: 'study', name: 'Study with Old Tom', costs: [{ amount: 5 }], tips: ['At q7 weir', 'the man of the weir house'], Notes: { text: 'Ask ' } };
    const pack = read({ downtime: { activities: [study], note: 'See [[rule:q7-rest|Rest]]' } });
    expect(pack.downtime).toEqual({ activities: [plain], note: 'See Rest' });
    expect(pack.warnings).toEqual(['downtime: its link marks were kept as plain words, because every player can read this section.']);
    expect(JSON.stringify(withStoredLists(pack.meta.extra, pack))).not.toContain('[[');
    expect(read({ downtime: { lodgings: [{ name: '[[place:q7-inn|The inn]]', rate: 2 }] } }).downtime).toEqual({ lodgings: [{ name: 'The inn', rate: 2 }] });
    expect(read({ downtime: { activities: 'none', note: '[[rule:q7-rest|Rest]]' } }).downtime).toEqual({ note: 'Rest' });
  });
});
