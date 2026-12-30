// An adventure's hooks (pf-7, pf-7a) and the adventureHook link (pf-5a), dec-12 pieces A and B. Invented text only.
import { describe, expect, it } from 'vitest';
import { MARKS } from '../../testing/scenarios/eelWeir.ts';
import { hookEntries, readAdventureHooks, readStoredHook } from './adventureHooks.ts';
import { hookSendWords } from './callsToAdventure.ts';
import sceneFixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { packFile } from './exportPack.ts';
import { LINK_KINDS, linksIn, plainLinks } from './linkMarks.ts';
import { PACK_PARTS, PLAYER_FACING, playerFacingEntry, readPackJson } from './packFile.ts';
import { STORED_PARTS } from './storedLists.ts';

/** An invented adventure pack with two hooks: one given by a person, one posted at a place. */
const adventure = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'eel-weirs', name: 'The eel weirs', kind: 'adventure', code: 'ew' },
  npcs: [{ id: 'ew-marda', name: 'Marda the weir-keeper', role: 'eel-wife', locationId: 'ew-sluice' }],
  locations: [{ id: 'ew-sluice', name: 'The Sluice House', key: '4' }],
  tables: [{ id: 'ew-quay-rumours', name: 'Quay rumours', die: 'd6', rows: [{ min: 1, max: 6, result: 'Eels in the well' }] }],
  adventureHooks: [
    { id: 'ew-lost-lantern', name: 'The lost lantern', text: 'A Lantern Warden never came back from the weirs.', pays: 'A boat of your own', giverNpcId: 'ew-marda' },
    { id: 'ew-bog-bounty', name: 'Bounty on the Bog lurker', text: 'Nailed to the quay post: a bounty, in a shaky hand.', pays: 'Ten silver a head' },
  ],
});

describe("an adventure's hooks are read (pf-7, pf-7a)", () => {
  // Purpose: each hook is read whole and typed, in the file's order; a hook with no giver reads as given by no one.
  it('reads each hook with its id, name, text, pays and giver', () => {
    expect(readAdventureHooks(adventure())).toEqual({
      hooks: [
        { id: 'ew-lost-lantern', name: 'The lost lantern', text: 'A Lantern Warden never came back from the weirs.', pays: 'A boat of your own', giverNpcId: 'ew-marda' },
        { id: 'ew-bog-bounty', name: 'Bounty on the Bog lurker', text: 'Nailed to the quay post: a bounty, in a shaky hand.', pays: 'Ten silver a head', giverNpcId: null },
      ],
      notes: [],
    });
  });

  // Purpose: a pack without adventure hooks reads as none, with nothing to say; odd input never throws.
  it('reads no hooks from a pack without them, or from anything that is not a pack', () => {
    const without: Record<string, unknown> = adventure();
    delete without.adventureHooks;
    expect(readAdventureHooks(without)).toEqual({ hooks: [], notes: [] });
    for (const odd of [null, undefined, 3, 'text', []]) expect(readAdventureHooks(odd)).toEqual({ hooks: [], notes: [] });
  });

  // Purpose: the format's rule hooks (`hooks`) are never read as an adventure's hooks: the two names stay apart.
  it('never reads the rule hooks as adventure hooks', () => {
    const rest: Record<string, unknown> = adventure();
    delete rest.adventureHooks;
    expect(readAdventureHooks({ ...rest, hooks: [{ id: 'ew-lost-lantern', name: 'The lost lantern', text: 'x', pays: 'y' }] }).hooks).toEqual([]);
  });

  // Purpose: an entry the app can't use is left out and said; a missing name or text is said too, but not a missing
  // pays, which a hook may leave out (#2418).
  it('leaves out an entry it cannot use, reads missing words as empty, and says each but a missing pays', () => {
    const pack = { ...adventure(), adventureHooks: ['a hook', { name: 'No id' }, { id: 'Bad Id' }, { id: 'ew-same', name: 'One', text: 't', pays: 'p' }, { id: 'ew-same', name: 'Two', text: 't', pays: 'p' }, { id: 'ew-bare', giverNpcId: 7 }] };
    const read = readAdventureHooks(pack);
    expect(read.hooks).toEqual([
      { id: 'ew-same', name: 'One', text: 't', pays: 'p', giverNpcId: null },
      { id: 'ew-bare', name: 'ew-bare', text: '', pays: '', giverNpcId: null },
    ]);
    expect(read.notes).toEqual([
      "adventureHooks: entry 1 isn't a hook; skipped.",
      'adventureHooks: entry 2 has no id; skipped.',
      'adventureHooks: "Bad Id" isn\'t a valid id (lowercase letters, digits and dashes); skipped.',
      'adventureHooks: entry 5 repeats "ew-same"; skipped (the first is kept).',
      'adventureHooks: "ew-bare" has no name; the GM sees its id.',
      'adventureHooks: "ew-bare" has no text (the hook in the book\'s own words); it reads as empty.',
      'adventureHooks: "ew-bare": giverNpcId should be an npc\'s id; it reads as no giver.',
    ]);
  });

  // Purpose: a hook with no pays, or a null or blank one, reads as paying nothing, with no note; a number as pays has a
  // note (#2418).
  it('says nothing of a hook with no pays, and says one with a number', () => {
    const hook = { id: 'ew-ask', name: 'Odo Marsh: Requests', text: 'Bring back my eel trap.' };
    for (const written of [hook, { ...hook, pays: null }, { ...hook, pays: ' ' }]) {
      const read = readAdventureHooks({ ...adventure(), adventureHooks: [written] });
      expect(read.hooks[0]!.pays).toBe('');
      expect(read.notes).toEqual([]);
    }
    expect(readAdventureHooks({ ...adventure(), adventureHooks: [{ ...hook, pays: 10 }] }).notes).toEqual(['adventureHooks: "ew-ask": pays isn\'t words; it reads as empty.']);
  });

  // Purpose: a third copy of an id is said as itself (its entry's number), not as "the second" (#690's review).
  it('says which entry repeated an id, for a third copy too', () => {
    const same = { id: 'ew-same', name: 'One', text: 't', pays: 'p' };
    const read = readAdventureHooks({ ...adventure(), adventureHooks: [same, same, same] });
    expect(read.hooks).toHaveLength(1);
    expect(read.notes).toEqual(['adventureHooks: entry 2 repeats "ew-same"; skipped (the first is kept).', 'adventureHooks: entry 3 repeats "ew-same"; skipped (the first is kept).']);
  });

  // Purpose: a name, text or pays that is there but isn't text is said as "isn't words", not as missing (#690's review).
  it("says a name, text or pays that isn't words as such", () => {
    const read = readAdventureHooks({ ...adventure(), adventureHooks: [{ id: 'ew-odd', name: 7, text: ['a'], pays: { silver: 10 } }] });
    expect(read.hooks).toEqual([{ id: 'ew-odd', name: 'ew-odd', text: '', pays: '', giverNpcId: null }]);
    expect(read.notes).toEqual([
      'adventureHooks: "ew-odd": name isn\'t words; the GM sees its id.',
      'adventureHooks: "ew-odd": text isn\'t words; it reads as empty.',
      'adventureHooks: "ew-odd": pays isn\'t words; it reads as empty.',
    ]);
  });

  // Purpose: adventureHooks that isn't a list is said once and reads as no hooks.
  it('says so when adventureHooks is not a list', () => {
    expect(readAdventureHooks({ ...adventure(), adventureHooks: { id: 'ew-x' } })).toEqual({
      hooks: [],
      notes: ['adventureHooks: should be a list of hooks, each { id, name, text, pays?, giverNpcId? }; none was read.'],
    });
  });
});

describe("a hook's text reaches no player before it is sent (hard rule 5)", () => {
  // Purpose: importing an adventure pack keeps each hook as a library entry of kind adventureHook (dec-12 piece B), in
  // the book's order, with its giver's words found from the pack's npcs and places; the reader's notes are the
  // import's warnings, and the part is no longer called unknown.
  it('keeps each hook on import as an adventureHook entry, with its giver and its place in the book', () => {
    const read = readPackJson(JSON.stringify(adventure()));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const hooks = read.pack.entries.filter((e) => e.kind === 'adventureHook');
    expect(hooks).toEqual([
      {
        kind: 'adventureHook',
        packEntryId: 'ew-lost-lantern',
        name: 'The lost lantern',
        data: { text: 'A Lantern Warden never came back from the weirs.', pays: 'A boat of your own', giverNpcId: 'ew-marda', giver: { name: 'Marda the weir-keeper', role: 'eel-wife', place: '4 The Sluice House' }, order: 0 },
      },
      { kind: 'adventureHook', packEntryId: 'ew-bog-bounty', name: 'Bounty on the Bog lurker', data: { text: 'Nailed to the quay post: a bounty, in a shaky hand.', pays: 'Ten silver a head', giver: null, order: 1 } },
    ]);
    expect(read.pack.counts.adventureHook).toBe(2);
    expect(read.pack.warnings.some((w) => w.startsWith('"adventureHooks" isn\'t a part'))).toBe(false);
    const odd = readPackJson(JSON.stringify({ ...adventure(), adventureHooks: [...adventure().adventureHooks, { id: 'ew-bare' }] }));
    expect(odd.ok && odd.pack.warnings).toContain('adventureHooks: "ew-bare" has no text (the hook in the book\'s own words); it reads as empty.');
  });

  // Purpose (#1906; hard rule 5): a giver who is the GM's alone is hidden on the hook's own entry, and still read by the
  // GM: the hook's own mark on its giver, a person marked whole (or with a mark that can't be read), a hidden name, and,
  // where the importer keeps no entry of the person (a refused id, a name too long), a hidden role. A role alone, of a
  // person with an entry, is the database's to leave out. An export keeps the mark, so the pack read again hides them too.
  it('hides a giver who is the GM’s alone from the players, and keeps them for the GM', () => {
    // Too long for the importer as the pack writes it, but not for a send, which copies the words without the link mark.
    const LONG = `[[npc:ew-quill|Lamplighter ${'x'.repeat(180)}]]`;
    const readWith = (person: Record<string, unknown>, ofHook: Record<string, unknown> = {}) => {
      const read = readPackJson(
        JSON.stringify({ ...adventure(), npcs: [{ id: 'ew-quill', name: 'Lamplighter Quill', role: 'ferry hand', ...person }], adventureHooks: [{ id: 'ew-hook', name: 'The dark ferry', text: 't', pays: 'p', giverNpcId: person.id ?? 'ew-quill', ...ofHook }] }),
      );
      if (!read.ok) throw new Error(read.message);
      const hook = read.pack.entries.find((e) => e.kind === 'adventureHook')!;
      expect(readStoredHook(hook).giver?.role, 'the GM reads the giver').toBe('ferry hand');
      const { file } = packFile({ name: 'The Eel Weirs', version: '1', kind: 'adventure' }, read.pack.entries);
      expect((file.adventureHooks as Record<string, unknown>[])[0]!.gmOnly, 'the export').toEqual(hook.data.gmOnly);
      return { hides: hook.data.gmOnly, person: read.pack.entries.some((e) => e.kind === 'npc') };
    };
    // The marks on the whole person, from the table the database is held to as well (#1951). One that can't be read hides
    // too, null included: a doubt never sends a name.
    for (const [, gmOnly, hides] of MARKS) expect(readWith({ gmOnly }), JSON.stringify(gmOnly)).toEqual({ hides: hides ? ['giver'] : undefined, person: true });
    expect(readWith({ gmOnly: ['name'] })).toEqual({ hides: ['giver'], person: true });
    expect(readWith({ gmOnly: ['role'] })).toEqual({ hides: undefined, person: true });
    expect(readWith({ gmOnly: ['secret'] })).toEqual({ hides: undefined, person: true });
    expect(readWith({})).toEqual({ hides: undefined, person: true });
    // A name for players (#2058): the database puts it in the send for a person with an entry; with none, no giver goes out.
    for (const [name, hides] of [['A ferry hand', true], [7, true], [' ', false], [undefined, false]] as const) {
      expect(readWith({ playerView: { name } }), String(name)).toEqual({ hides: undefined, person: true });
      expect(readWith({ playerView: { name }, name: LONG }), `${String(name)}, a person the importer refuses`).toEqual({ hides: hides ? ['giver'] : undefined, person: false });
    }
    // The hook's own mark, for a person and for a giver in the book's own words.
    const inWords = { giverNpcId: undefined, giver: { name: 'A drowned bell-ringer', role: 'ferry hand' } };
    for (const ofHook of [{}, inWords]) {
      for (const gmOnly of [['giver'], ['giverNpcId'], true, 'giver', null]) expect(readWith({}, { ...ofHook, gmOnly })).toEqual({ hides: ['giver'], person: true });
      for (const gmOnly of [['pays'], [], false]) expect(readWith({}, { ...ofHook, gmOnly })).toEqual({ hides: undefined, person: true });
    }
    for (const refused of [{ id: 'Ew Quill' }, { name: LONG }]) {
      expect(readWith({ ...refused, gmOnly: ['role'] })).toEqual({ hides: ['giver'], person: false });
      expect(readWith({ ...refused, gmOnly: ['name'] })).toEqual({ hides: ['giver'], person: false });
      expect(readWith({ ...refused, gmOnly: true })).toEqual({ hides: ['giver'], person: false });
      expect(readWith({ ...refused, gmOnly: ['secret'] })).toEqual({ hides: undefined, person: false });
    }
  });

  // Purpose: the kind a hook is kept as (B's real kind, adventureHook) is not one players may read, so the database
  // keeps every hook from them until it is sent (#690's review: the test points at the stored kind, not at a name).
  it('keeps hooks as a kind players may not read', () => {
    expect(PACK_PARTS.adventureHooks).toBe('adventureHook');
    expect(PLAYER_FACING).not.toContain(PACK_PARTS.adventureHooks);
    const stored = hookEntries(adventure()).entries[0]!;
    expect(playerFacingEntry(stored.kind, stored.data)).toBe(false);
  });

  // Purpose: a stored hook reads back whole on the GM's device; odd data reads as empty words and no giver, and a
  // hook stored without its place in the book reads as last.
  it('reads a stored hook back, and odd data without throwing', () => {
    const [first] = hookEntries(adventure()).entries;
    expect(readStoredHook(first!)).toEqual({
      id: 'ew-lost-lantern',
      name: 'The lost lantern',
      text: 'A Lantern Warden never came back from the weirs.',
      pays: 'A boat of your own',
      giverNpcId: 'ew-marda',
      giver: { name: 'Marda the weir-keeper', role: 'eel-wife', place: '4 The Sluice House' },
      order: 0,
    });
    expect(readStoredHook({ packEntryId: 'ew-x', name: '', data: { giver: { role: 'no name' }, order: -1 } })).toEqual({ id: 'ew-x', name: 'ew-x', text: '', pays: '', giverNpcId: null, giver: null, order: Number.MAX_SAFE_INTEGER });
  });

  // Purpose: a hook whose giver names no npc, or an npc with no place, keeps what can be said and no more.
  it("keeps a giver's name without a place, and no giver for an npc the pack doesn't have", () => {
    const pack = { ...adventure(), npcs: [{ id: 'ew-marda', name: 'Marda the weir-keeper' }] };
    expect(hookEntries(pack).entries[0]!.data.giver).toEqual({ name: 'Marda the weir-keeper', role: '', place: '' });
    expect(hookEntries({ ...adventure(), npcs: [] }).entries[0]!.data.giver).toBeNull();
  });

  // Purpose: exporting an adventure writes its hooks back as the book had them: the importer's giver and order stay out.
  it("exports hooks without the importer's giver and order", () => {
    const { file } = packFile({ name: 'The eel weirs', version: '1', kind: 'adventure' }, hookEntries(adventure()).entries);
    expect(file.adventureHooks).toEqual([
      { text: 'A Lantern Warden never came back from the weirs.', pays: 'A boat of your own', giverNpcId: 'ew-marda', id: 'ew-lost-lantern', name: 'The lost lantern' },
      { text: 'Nailed to the quay post: a bounty, in a shaky hand.', pays: 'Ten silver a head', id: 'ew-bog-bounty', name: 'Bounty on the Bog lurker' },
    ]);
  });
});

describe('a link may name an adventure hook (pf-5a)', () => {
  // Purpose: adventureHook is one of the kinds a link may name, beside the seven of pf-5.
  it('lists adventureHook among the link kinds', () => {
    expect(LINK_KINDS).toContain('adventureHook');
    for (const kind of ['place', 'npc', 'item', 'table', 'statBlock', 'spell', 'rule']) expect(LINK_KINDS).toContain(kind);
  });

  // Purpose: a link to a hook is read whole, and shows its label as plain text (the same fallback as every link).
  it('reads a link to a hook and shows its label as plain text', () => {
    const text = 'Marda offers [[adventureHook:ew-lost-lantern|the lost lantern]]; see also [[adventureHook:ew-bog-bounty]].';
    expect(linksIn(text)).toEqual([
      { kind: 'adventureHook', packId: '', id: 'ew-lost-lantern', label: 'the lost lantern' },
      { kind: 'adventureHook', packId: '', id: 'ew-bog-bounty', label: 'ew bog bounty' },
    ]);
    expect(plainLinks(text)).toBe('Marda offers the lost lantern; see also ew bog bounty.');
  });
});

describe("a hook's part that isn't words (#1100, review nit 1)", () => {
  // Purpose: a hook whose part is not a part's id (a number, or empty words) reads as in no part, with a note naming
  // the hook, as an odd givenAt does; its entry then carries no part.
  it('reads an odd part as no part, with a note', () => {
    const file = { ...adventure(), adventureHooks: [{ ...adventure().adventureHooks[0]!, part: 7 }, { ...adventure().adventureHooks[1]!, part: '' }] };
    const { hooks, notes } = readAdventureHooks(file);
    expect(hooks.every((h) => !('part' in h))).toBe(true);
    expect(notes).toEqual([
      'adventureHooks: "ew-lost-lantern": part should be a part\'s id; it reads as in no part.',
      'adventureHooks: "ew-bog-bounty": part should be a part\'s id; it reads as in no part.',
    ]);
    expect(hookEntries(file).entries.every((e) => !('part' in (e.data as Record<string, unknown>)))).toBe(true);
  });
});

describe('where a hook is given (givenAt; spec adventure-format, B2, #373)', () => {
  const given = () => ({ ...adventure(), adventureHooks: [{ ...adventure().adventureHooks[1]!, givenAt: ' ew-sluice ' }, { id: 'ew-odd', name: 'Odd', text: 'Words.', pays: 'Nothing', givenAt: 4 }] });

  // Purpose: a hook's `givenAt` is read, trimmed, as the one place it is given at; a hook without one reads as before
  // (no `givenAt` key); one that isn't words reads as given anywhere, with a note.
  it('reads givenAt, and notes one that isn’t words', () => {
    const { hooks, notes } = readAdventureHooks(given());
    expect(hooks[0]?.givenAt).toBe('ew-sluice');
    expect(hooks[1]).not.toHaveProperty('givenAt');
    expect(readAdventureHooks(adventure()).hooks.every((h) => !('givenAt' in h))).toBe(true);
    expect(notes).toEqual(['adventureHooks: "ew-odd": givenAt should be a place\'s id; it reads as given anywhere.']);
  });

  // Purpose: the importer keeps a hook's `givenAt` on its GM-only entry, and an export writes it back as written.
  it('is kept on the hook’s entry and written back on export', () => {
    const [entry] = hookEntries(given()).entries;
    expect(entry?.data).toMatchObject({ givenAt: 'ew-sluice' });
    expect(hookEntries(adventure()).entries.every((e) => !('givenAt' in e.data))).toBe(true);
    const { file } = packFile({ name: 'The eel weirs', version: '0.1', kind: 'adventure' }, hookEntries(given()).entries);
    expect((file.adventureHooks as Record<string, unknown>[])[0]).toMatchObject({ id: 'ew-bog-bounty', givenAt: 'ew-sluice' });
  });
});

describe('a hook keeps its part (#1100)', () => {
  // Purpose: a hook that names a part, in a pack with parts, gets no "names no part" note and its entry is in that
  // part; a hook with no part in the same pack still gets the note.
  it('keeps a named part on the entry, and notes only the hook that names none', () => {
    const base = adventure();
    const parted = { ...base, parts: [{ id: 'ew-weirs', name: 'The weirs', kind: 'adventure' }], adventureHooks: [{ ...base.adventureHooks[0]!, part: ' ew-weirs ' }, base.adventureHooks[1]!] };
    const read = readPackJson(JSON.stringify(parted));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.pack.entries.find((e) => e.packEntryId === 'ew-lost-lantern')?.data.part).toBe('ew-weirs');
    const hookNotes = read.pack.warnings.filter((w) => w.startsWith('adventureHooks:') && w.includes('names no part'));
    expect(hookNotes).toEqual(['adventureHooks: "Bounty on the Bog lurker" names no part, though this pack has parts. Give it "part".']);
  });

  // Purpose: a hook's part survives an export and a re-import; only the importer's giver and order are left out.
  it('writes the part back on export, and reads it again', () => {
    const base = adventure();
    const parts = [{ id: 'ew-weirs', name: 'The weirs', kind: 'adventure' }];
    const parted = { ...base, parts, adventureHooks: [{ ...base.adventureHooks[0]!, part: 'ew-weirs' }] };
    const { file } = packFile({ name: 'The eel weirs', version: '1', kind: 'adventure', extra: { [STORED_PARTS]: parts } }, hookEntries(parted).entries);
    const written = (file.adventureHooks as Record<string, unknown>[])[0];
    expect(written).toMatchObject({ id: 'ew-lost-lantern', part: 'ew-weirs' });
    expect(written).not.toHaveProperty('giver');
    expect(written).not.toHaveProperty('order');
    const again = readPackJson(JSON.stringify(file));
    expect(again.ok && again.pack.entries.find((e) => e.packEntryId === 'ew-lost-lantern')?.data.part).toBe('ew-weirs');
  });
});

describe("a hook's book words, its may-suit line and its giver in words (PF7, #1563)", () => {
  /** The invented test pack of spec pack-format-for-the-scene (pfs-1), imported. */
  const imported = () => {
    const read = readPackJson(sceneFixture);
    if (!read.ok) throw new Error('the test pack should import');
    return read.pack;
  };
  const hookEntry = (id: string) => imported().entries.find((e) => e.kind === 'adventureHook' && e.packEntryId === id)!;

  // Purpose: a hook whose text is the book's blocks keeps them on its entry, and reads back as its plain words (the
  // bold ask as "Term. text") with the blocks beside them; its may-suit line is kept and read the same way.
  it('keeps text and suits as the book writes them, and reads them as words and blocks', () => {
    const entry = hookEntry('sl-lost-lamp');
    expect(entry.data.text).toEqual({ blocks: [{ lead: 'Find the lamp', text: "Wren's second lantern went out on the fen and never came back." }, { p: 'She offers a dry bed for a season.' }] });
    expect(entry.data.suits).toBe('A party that likes the dark.');
    const stored = readStoredHook(entry);
    expect(stored.text).toBe("Find the lamp. Wren's second lantern went out on the fen and never came back. She offers a dry bed for a season.");
    expect(stored.textBlocks?.blocks.map((b) => b.kind)).toEqual(['lead', 'p']);
    expect(stored.suits).toBe('A party that likes the dark.');
    expect(stored.suitsBlocks).toBeUndefined();
    const ferry = readStoredHook(hookEntry('sl-ferry-call'));
    expect(ferry.suits).toBe('A party with a boat, or none.');
    expect(ferry.suitsBlocks?.blocks).toHaveLength(1);
    expect(ferry.textBlocks).toBeUndefined();
  });

  // Purpose: a giver the pack names in words is the hook's giver (name, role, and its place as the GM reads it, with that
  // place's id); with a giverNpcId the person is the giver and the pack's giver is not read.
  it('reads giver for a hook with no person, and not beside a giverNpcId', () => {
    expect(readStoredHook(hookEntry('sl-ferry-call')).giver).toEqual({ name: 'Old Moss', role: 'ferryman', place: '0 Arrival', placeId: 'sl-arrival' });
    expect(readStoredHook(hookEntry('sl-both-givers')).giver).toEqual({ name: 'Wren', role: 'Lantern warden', place: '0 Arrival' });
    expect(readStoredHook(hookEntry('sl-far-giver')).giver).toEqual({ name: 'Tam', role: '', place: '', placeId: 'sl-nowhere' });
    expect(readStoredHook(hookEntry('sl-nameless-giver')).giver).toBeNull();
  });

  // Purpose: a suits or a giver not in its shape is said in the import's warnings, and read as none.
  it('notes a suits or a giver that is not its shape', () => {
    const { warnings } = imported();
    expect(warnings).toContain('adventureHooks: "sl-nameless-giver": giver should be { "name", "role"?, "placeId"? }, with a name; it reads as no giver.');
    expect(warnings).toContain('adventureHooks: "sl-odd-suits": suits should be words or { "blocks": [ … ] }; it is left out.');
    expect(readStoredHook(hookEntry('sl-odd-suits')).suits).toBeUndefined();
  });

  // Purpose: where two hooks have one id, the first is kept whole: its blocks of text and its may-suit line, never the
  // skipped copy's.
  it("keeps the first hook's text and suits when an id is repeated", () => {
    const file = JSON.parse(sceneFixture) as { adventureHooks: Record<string, unknown>[] };
    const first = { id: 'sl-twice', name: 'Twice told', text: { blocks: [{ p: 'The first telling.' }] }, suits: { blocks: [{ p: 'The first party.' }] }, pays: 'Thanks' };
    file.adventureHooks = [first, { ...first, text: { blocks: [{ p: 'The second telling.' }] }, suits: 'The second party.' }];
    const read = readPackJson(JSON.stringify(file));
    if (!read.ok) throw new Error('the test pack should import');
    const kept = read.pack.entries.filter((e) => e.kind === 'adventureHook');
    expect(kept.map((e) => [e.data.text, e.data.suits])).toEqual([[first.text, first.suits]]);
  });

  // Purpose: a hook's send carries its text and pays alone, never its may-suit line (hard rule 5), from the entry
  // as stored and from the hook as the GM reads it.
  it("never sends a hook's suits", () => {
    const entry = hookEntry('sl-ferry-call');
    const row = { id: 'row-1', packId: 'pack-1', kind: 'adventureHook' as const, packEntryId: entry.packEntryId, name: entry.name, removed: false, data: entry.data };
    const words = hookSendWords(row);
    expect(Object.keys(words).sort()).toEqual(['pays', 'text']);
    expect(JSON.stringify(words)).not.toContain('boat');
    expect(readStoredHook(entry).text).not.toContain('boat');
  });

  // Purpose: an export writes the book's text blocks, its suits and its giver in words back as the pack had them, and
  // still leaves out the giver the importer found from a person.
  it('writes the book words, suits and giver back on export', () => {
    const hooks = imported().entries.filter((e) => e.kind === 'adventureHook');
    const { file } = packFile({ name: 'The Slate Hut', version: '1', kind: 'adventure' }, hooks);
    const written = file.adventureHooks as Record<string, unknown>[];
    const byId = (id: string) => written.find((h) => h.id === id)!;
    expect(byId('sl-ferry-call').giver).toEqual({ name: 'Old Moss', role: 'ferryman', placeId: 'sl-arrival' });
    expect(byId('sl-ferry-call').suits).toEqual({ blocks: [{ p: 'A party with a boat, or none.' }] });
    expect(byId('sl-lost-lamp')).not.toHaveProperty('giver');
    expect(byId('sl-lost-lamp').text).toEqual(hookEntry('sl-lost-lamp').data.text);
    expect(byId('sl-far-giver').giver).toEqual({ name: 'Tam', placeId: 'sl-nowhere' });
  });
});
