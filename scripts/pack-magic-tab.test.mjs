// npm run pack:check's notes on the Magic tab's fields (#1738; scripts/pack-magic-tab.mjs). Notes only. Every name is
// invented: the Fen rules' reed circle and its Warden.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { magicTabNotes } from './pack-magic-tab.mjs';

const CIRCLE = { id: 'circle', name: 'Circle', tile: 'Circle', word: 'circle', disfavour: { label: 'Disfavour', ruleId: 'circle-disfavour' }, icons: { favoured: 'sun', disfavoured: 'moon' } };
const fen = (more = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-rules', name: 'Fen rules', version: '1', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-settings',
      name: 'Fen settings',
      patronKinds: [CIRCLE],
      gmReference: [{ id: 'circle-disfavour', title: 'Disfavour', entries: [] }],
      magic: { text: { blocks: [{ h: 'Praying for spells' }, { p: 'At dawn.' }] }, sections: [{ heading: 'Praying for spells', castingTypes: ['divine'] }] },
    },
  ],
  patrons: [{ id: 'reed-warden', name: 'Reed Warden', kind: 'circle', imageId: 'warden', imageCredit: 'A. Painter' }],
  classes: [{ id: 'reed-speaker', name: 'Reed speaker', abilities: [{ name: 'Fen sight', icon: 'sun' }], spellcasting: { scrollCopy: { onFailure: 'nextLevel', when: 'downtime' } } }],
  spells: [
    { id: 'mist', name: 'Mist', icon: 'moon', usage: { per: 'day', times: 2 } },
    { id: 'lamp', name: 'Lamp', usage: { per: 'week', byLevel: [{ level: 1, times: 1 }] } },
  ],
  downtime: { activities: [{ id: 'research', name: 'Research', castingTypes: ['arcane'], icon: 'hourglass', button: 'Research' }] },
  ...more,
});

describe("the Magic tab's pack fields (#1738)", () => {
  // Purpose: a pack that writes every field as 07 says, and one with none of them, say nothing.
  it('says nothing on a clean pack', () => {
    expect(magicTabNotes(fen())).toEqual([]);
    expect(magicTabNotes({ format: 'tabletop-pack', meta: { name: 'Plain' } })).toEqual([]);
  });

  // Purpose: each icon the app lacks is named, wherever a field holds one.
  it('notes an unknown icon', () => {
    const notes = magicTabNotes(
      fen({
        rulesSets: [{ id: 'fen-settings', patronKinds: [{ id: 'circle', icons: { favoured: 'ex-stone' } }] }],
        patrons: [],
        classes: [{ id: 'reed-speaker', abilities: [{ name: 'Fen sight', icon: 'ex-eye' }] }],
        spells: [{ id: 'mist', icon: 'ex-fog' }],
        downtime: { activities: [{ id: 'research', icon: 'ex-book' }] },
      }),
    );
    expect(notes.map((n) => /"(ex-[a-z]+)" isn't an icon/.exec(n)?.[1])).toEqual(['ex-stone', 'ex-eye', 'ex-fog', 'ex-book']);
  });

  // Purpose: a patron's kind and a disfavour's ruleId that point to nothing are named; so is a panel players can't open.
  // A pack that needs another may name that pack's, so it is not noted alone.
  it('notes a kind or a ruleId that points to nothing', () => {
    const patrons = [{ id: 'reed-warden', kind: 'demon' }];
    expect(magicTabNotes(fen({ patrons }))).toEqual([`patrons: "reed-warden": kind "demon" isn't one of the patronKinds, so the first kind is used.`]);
    const panels = (gmReference) => magicTabNotes(fen({ rulesSets: [{ id: 'fen-settings', patronKinds: [CIRCLE], gmReference }] }));
    expect(panels([])).toEqual([`patronKinds: "circle": disfavour.ruleId "circle-disfavour" names no reference panel in this pack.`]);
    expect(panels([{ id: 'circle-disfavour', gmOnly: true }])).toEqual([`patronKinds: "circle": disfavour.ruleId "circle-disfavour" names a panel marked gmOnly, which players can't open.`]);
    const overlay = { meta: { requires: ['fen-rules'] }, patrons, rulesSets: [{ id: 'x', patronKinds: undefined }] };
    expect(magicTabNotes(overlay)).toEqual([]);
  });

  // Purpose: a wrong onFailure, when or usage is named.
  it('notes a wrong onFailure, when or usage', () => {
    const notes = magicTabNotes(
      fen({
        classes: [{ id: 'reed-speaker', spellcasting: { scrollCopy: { onFailure: 'later', when: 'night' } } }],
        spells: [{ id: 'mist', usage: { per: 'day' } }],
      }),
    );
    expect(notes).toHaveLength(3);
    expect(notes.join(' ')).toMatch(/usage should be.*scrollCopy\.onFailure should be.*scrollCopy\.when should be/);
  });

  // Purpose (#2520): a power's limit may be a count, a count with the book's words, or the words alone; empty words, and
  // words beside half a count, are named.
  it("takes a limit in the book's words, with a count or alone", () => {
    const notesOf = (usage) => magicTabNotes(fen({ spells: [{ id: 'mist', usage }] }));
    const text = 'Once per traveller';
    for (const good of [{ per: 'day', times: 1 }, { per: 'day', times: 1, text }, { per: 'week', byLevel: [{ level: 1, times: 1 }], text }, { text }]) expect(notesOf(good), JSON.stringify(good)).toEqual([]);
    for (const wrong of [{ text: '' }, { text: 7 }, { text, per: 'day' }, { text, times: 1 }, { per: 'day', times: 1, text: '' }]) expect(notesOf(wrong), JSON.stringify(wrong)).toEqual([expect.stringMatching(/usage should be .*or \{ text \} alone\./)]);
  });

  // Purpose (#1293): a reversed form's own text may be words, blocks, or either by class; anything else is named.
  it('notes a reversed text that is neither words nor blocks', () => {
    const notesOf = (text) => magicTabNotes(fen({ spells: [{ id: 'mist', reversed: { name: 'Clear air', text } }] }));
    for (const text of ['The mist parts.', { blocks: [{ p: 'The mist parts.' }] }, { 'reed-speaker': 'The mist parts.', warden: { blocks: [{ p: 'It lifts.' }] } }]) expect(notesOf(text)).toEqual([]);
    for (const text of [7, '', ['The mist parts.'], {}, { 'reed-speaker': 7 }]) {
      expect(notesOf(text)).toEqual([`spells: "mist": reversed.text should be words or { blocks: [...] }, or one of these for each class id.`]);
    }
  });

  // Purpose: a section mark whose heading the chapter lacks is named; so is one with no kind of caster.
  it('notes a section heading that is not in the chapter', () => {
    const magic = { text: { blocks: [{ h: 'Praying for spells' }] }, sections: [{ heading: 'Turning', castingTypes: ['divine'] }, { heading: 'Praying for spells' }] };
    expect(magicTabNotes(fen({ rulesSets: [{ id: 'fen-settings', magic, patronKinds: [{ id: 'circle' }] }] }))).toEqual([
      `rulesSets: "fen-settings", magic.sections: "Turning" isn't a heading in this rules set's magic chapter.`,
      `rulesSets: "fen-settings", magic.sections, entry 2 should be { heading, castingTypes: [words] }.`,
    ]);
  });

  // Purpose (#2287): a mark that counts for more than one heading is named, and so are more or fewer marks than equal
  // headings; one mark for each, an empty one among them, is right.
  it('notes a mark that fits more than one heading', () => {
    const notesOf = (times, ...marks) => magicTabNotes(fen({ rulesSets: [{ id: 'fen-settings', patronKinds: [{ id: 'circle' }], magic: { text: { blocks: Array.from({ length: times }, () => ({ h: 'Casting' })) }, sections: marks.map((castingTypes) => ({ heading: 'Casting', castingTypes })) } }] }));
    const where = 'rulesSets: "fen-settings", magic.sections';
    expect(notesOf(2, ['divine'])).toEqual([`${where}: "Casting" stands 2 times in the chapter, and its one mark counts for all of them. To tell them apart, give one mark for each, in the chapter's order; "castingTypes": [] is every caster.`]);
    expect(notesOf(3, ['divine'], ['arcane'])).toEqual([`${where}: "Casting" stands 3 times in the chapter and has 2 marks; give one for each, in the chapter's order.`]);
    expect(notesOf(2, [], ['divine'])).toEqual([]);
    expect(notesOf(1, ['divine'])).toEqual([]);
    expect(notesOf(1, [])).toEqual([`${where}, entry 1 should be { heading, castingTypes: [words] }.`]);
  });

  // Purpose: a patron's picture with no artist is named.
  it('notes a picture with no artist', () => {
    expect(magicTabNotes(fen({ patrons: [{ id: 'reed-warden', imageId: 'warden' }] }))).toEqual([`patrons: "reed-warden": has a picture (imageId) and no imageCredit; name its artist.`]);
  });

  // Purpose: an item's `spells` that is no list of ids is named, and so is each id that points to nothing (#2139). A pack
  // that needs another may name that pack's spells, so an id is not noted there; a wrong shape still is.
  it("notes an item's spells that are no list of ids, or name nothing", () => {
    const items = [{ id: 'damp-scroll', spells: ['mist', 'ex-frost'] }, { id: 'torn-scroll', spells: 'mist' }, { id: 'odd-scroll', spells: [{ spellId: 'mist' }] }, { id: 'reed-scroll', spells: ['lamp'] }];
    const shape = [`items: "torn-scroll": spells should be a list of spell ids.`, `items: "odd-scroll": spells should be a list of spell ids.`];
    expect(magicTabNotes(fen({ items }))).toEqual([`items: "damp-scroll": spells names "ex-frost", which isn't a spell in this pack.`, ...shape]);
    expect(magicTabNotes({ meta: { requires: ['fen-rules'] }, items })).toEqual(shape);
  });

  // Purpose: npm run pack:check prints these among its Format notes and still ends with exit code 0.
  it('is printed by pack:check, which still passes', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'magic-tab-')), 'fen.pack.json');
    writeFileSync(file, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', version: '1', kind: 'setting' }, spells: [{ id: 'mist', name: 'Mist', icon: 'ex-fog' }] }));
    const out = execFileSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    expect(out).toContain(`spells: "mist": "ex-fog" isn't an icon the app has`);
  });
});
