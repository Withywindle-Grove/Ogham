import { BRAND } from '../../brand.ts';
import { describe, expect, it } from 'vitest';
import { comparePacks, NAME_MAX, PLAYER_FACING, readPackJson, type PackEntry } from './packFile.ts';

// Invented content only (hard rule 2).
const pack = (extra: Record<string, unknown> = {}, formatVersion = 2) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion,
    meta: { name: 'River Rules', version: '0.2', source: 'Invented for tests', kind: 'setting' },
    items: [
      { id: 'rope-50ft', name: 'Rope, 50 ft', weightCoin: 50, slots: 1 },
      { id: 'lantern', name: 'Lantern', weightCoin: 30, lightTypeId: 'lantern-light' },
    ],
    classes: [{ id: 'lantern-warden', name: 'Lantern Warden', xpTableId: 'warden-xp' }],
    xpTables: [{ id: 'warden-xp', levels: [{ level: 2, xp: 2000 }] }],
    statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8', fields: { Move: '60 ft' } }],
    ...extra,
  });

describe('reading a pack file', () => {
  // Purpose: a pack's patches (of-13) import as entries of kind patch, named by what they do and numbered by their place,
  // with no "isn't a part" line; and players may read them (bq3-16).
  it("reads patches as entries of their own kind, named by what they do", () => {
    const read = readPackJson(
      pack({
        patches: [
          { byOption: 'metals=bronze', match: { kind: 'item', category: 'armour' }, change: { 'armour.ac': { delta: 1 } } },
          { id: 'no-shields', byOption: 'metals=stone', match: { kind: 'item', ids: ['reed-shield', 'bog-shield'] }, option: null },
        ],
      }),
    );
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.pack.warnings.filter((w) => w.includes("isn't a part"))).toEqual([]);
    expect(read.pack.counts.patch).toBe(2);
    expect(read.pack.entries.filter((e) => e.kind === 'patch').map((e) => [e.packEntryId, e.name])).toEqual([
      // A patch's name is stored (the entry's name, the update event's list): its old form, " · " kept (#561).
      ['patch-1', 'metals=bronze · item armour'],
      ['no-shields', 'metals=stone · item reed-shield, bog-shield'],
    ]);
    expect(PLAYER_FACING).toContain('patch');
  });

  // Purpose: a patch naming many ids gets a name the library can store (200 characters at most), so the import no longer
  // fails in full; the name lists the ids that fit and counts the rest, and the patch still matches every id.
  it('names a patch with many ids within the stored limit, listing what fits and counting the rest', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `bog-lurker-hide-${i + 1}`);
    const read = readPackJson(pack({ patches: [{ byOption: 'metals=bone', match: { kind: 'item', ids }, option: null }] }));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const patch = read.pack.entries.find((e) => e.kind === 'patch')!;
    expect(patch.name.length).toBeLessThanOrEqual(NAME_MAX);
    const listed = patch.name.match(/bog-lurker-hide-\d+/g) ?? [];
    expect(listed.length).toBeGreaterThan(0);
    expect(patch.name).toMatch(new RegExp(`^metals=bone · item bog-lurker-hide-1, .* and ${ids.length - listed.length} more$`));
    expect((patch.data.match as { ids: string[] }).ids).toEqual(ids);
    expect(read.pack.problems).toEqual([]);
  });

  // Purpose: a name the pack writes itself that is longer than the library keeps is a clear problem naming the entry (the
  // checker fails on it too), not a whole import that fails with "try again"; the other entries still import.
  it('leaves out an entry whose own name is too long, and names it', () => {
    const read = readPackJson(
      pack({
        items: [
          { id: 'long-lantern', name: 'Lantern '.repeat(30).trim() },
          { id: 'short-lantern', name: 'Lantern Warden' },
        ],
      }),
    );
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.pack.entries.filter((e) => e.kind === 'item').map((e) => e.packEntryId)).toEqual(['short-lantern']);
    expect(read.pack.problems).toEqual([`items: "long-lantern" has a name 239 characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}; skipped. Shorten it.`]);
  });

  // Purpose: a name of exactly 200 characters (the database's limit, counted by character) still imports.
  it('keeps a name of exactly the stored limit, counting characters as the database does', () => {
    const name = '🏮'.repeat(NAME_MAX);
    const read = readPackJson(pack({ meta: { name }, items: [{ id: 'lamp', name }] }));
    expect(read.ok && [read.pack.meta.name, read.pack.entries[0]?.name]).toEqual([name, name]);
  });

  // Purpose: a patch whose option and kind alone leave no room for one id still gets a name that fits: the ids are counted
  // ("N ids") and a name still too long is cut, so a patch is never left out for a name the pack didn't write.
  it('counts the ids, and cuts the name, when the option alone is nearly too long', () => {
    const ids = ['bog-shield', 'reed-shield'];
    const byOption = (n: number) => Array.from({ length: n }, (_, i) => `metals=reed-bone-${i + 1}`).join(',');
    const read = (option: string) => {
      const result = readPackJson(pack({ patches: [{ byOption: option, match: { kind: 'item', ids }, option: null }] }));
      return result.ok ? { name: result.pack.entries.find((e) => e.kind === 'patch')?.name ?? '', problems: result.pack.problems } : undefined;
    };
    const counted = `${byOption(9)},metals=reed`; // 182 characters: " · item 2 ids" fits, "bog-shield and 1 more" doesn't.
    expect(read(counted)).toEqual({ name: `${counted} · item 2 ids`, problems: [] });
    const cut = read(byOption(30));
    expect(cut?.problems).toEqual([]);
    expect([...(cut?.name ?? '')].length).toBe(NAME_MAX);
    expect(cut?.name.endsWith('…')).toBe(true);
  });

  // Purpose: the limit is the database's: a name of 201 characters, and a GM reference panel's title over 200, are each
  // left out and named.
  it('leaves out a name of 201 characters and a reference panel title over 200', () => {
    const read = readPackJson(
      pack({
        items: [{ id: 'lamp-201', name: 'L'.repeat(NAME_MAX + 1) }, { id: 'lamp', name: 'Lamp' }],
        gmReference: [{ id: 'long-panel', title: 'T'.repeat(NAME_MAX + 5), body: 'Bog lurkers hide.' }],
      }),
    );
    expect(read.ok && read.pack.problems.filter((p) => p.includes('characters long'))).toEqual([
      `items: "lamp-201" has a name 201 characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}; skipped. Shorten it.`,
      `gmReference: "long-panel" has a name 205 characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}; skipped. Shorten it.`,
    ]);
  });

  // Purpose: a pack name longer than the library keeps stops the import with a message that says so.
  it('refuses a pack name that is too long, and says why', () => {
    const read = readPackJson(pack({ meta: { name: 'R'.repeat(NAME_MAX + 1) } }));
    expect(read).toEqual({ ok: false, message: `The pack's name (meta.name) is ${NAME_MAX + 1} characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}. Shorten it.` });
  });

  it('keeps what the file says about itself beyond the keys the app reads', () => {
    const read = readPackJson(pack({ meta: { name: 'River Rules', author: 'Priya', built: ['by hand'] } }));
    expect(read.ok && read.pack.meta.extra).toEqual({ author: 'Priya', built: ['by hand'] });
  });

  it("warns about a format version it doesn't know instead of quietly reading it as version 1", () => {
    // Format 4 is known since the place words (E-D1, lb-18); 5 is not.
    const read = readPackJson(pack({}, 5));
    expect(read.ok && read.pack.warnings.some((w) => w.includes(`format version 5, which ${BRAND.appName} doesn't know`))).toBe(true);
    expect(read.ok && read.pack.meta.formatVersion).toBe(1);
    expect(read.ok && readPackJson(pack({}, 2)).ok && (readPackJson(pack({}, 2)) as { pack: { warnings: string[] } }).pack.warnings).toEqual([]);
  });

  // Purpose: a version 4 file (the place words, E-D1) reads with no note and keeps its version as 4, and versions 1 to 3
  // read as they did, so the version can later decide how a place's type is read.
  it('reads format versions 1 to 4 as written, each with no note', () => {
    for (const version of [1, 2, 3, 4]) {
      const read = readPackJson(pack({}, version));
      expect(read.ok && read.pack.meta.formatVersion).toBe(version);
      expect(read.ok && read.pack.warnings).toEqual([]);
    }
  });

  it('reads the pack, its kind and every entry, and counts them by kind', () => {
    const read = readPackJson(pack());
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.pack.meta).toMatchObject({ name: 'River Rules', version: '0.2', kind: 'setting', formatVersion: 2 });
    expect(read.pack.counts).toEqual({ item: 2, class: 1, xpTable: 1, statBlock: 1 });
    expect(read.pack.entries.find((e) => e.packEntryId === 'bog-lurker')).toMatchObject({
      kind: 'statBlock',
      name: 'Bog lurker',
      data: { id: 'bog-lurker', hp: '3d8' },
    });
    expect(read.pack.problems).toEqual([]);
    expect(read.pack.warnings).toEqual([]);
  });

  it('an entry without a name is named after its id, like an XP table', () => {
    const read = readPackJson(pack());
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.entries.find((e) => e.kind === 'xpTable')?.name).toBe('warden-xp');
  });

  it('a version-1 file using version-2 kinds is read anyway, with a warning', () => {
    const read = readPackJson(pack({ races: [{ id: 'marsh-folk', name: 'Marsh folk' }] }, 1));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.counts.race).toBe(1);
    expect(read.pack.warnings).toContain('The file says format version 1 but uses version-2 parts (races); it was read as version 2.');
  });

  it('an empty classMaxLevels is noted as "no class limits" (a conversion may lift them on purpose)', () => {
    const read = readPackJson(pack({ races: [{ id: 'marsh-folk', name: 'Marsh folk', classMaxLevels: {} }] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual(['races: "marsh-folk": classMaxLevels is empty, so this race has no class limits; every class is offered.']);
  });

  it('a table\'s "gmOnly": false opens it and "gmOnly": true keeps it the GM\'s (fs-1), neither a mistaken list; any other non-list still warns', () => {
    // Purpose: "gmOnly": true on a GM reference panel or a table is the right mark (07 7c-18), so the checker stays quiet;
    // a word that is neither true, false nor a list still warns.
    const read = readPackJson(
      pack({
        tables: [
          { id: 'first-whispers', name: 'First whispers', die: 'd4', gmOnly: false, rows: [] },
          { id: 'bog-omens', name: 'Bog omens', die: 'd6', gmOnly: true, rows: [] },
          { id: 'reed-signs', name: 'Reed signs', die: 'd6', gmOnly: 'yes', rows: [] },
        ],
        gmReference: [{ id: 'mire-rulings', title: 'Mire rulings', gmOnly: true, entries: [{ heading: 'Sinking', text: 'x' }] }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual(['tables: "Reed signs" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["cursed"].']);
    expect(read.pack.entries.find((e: PackEntry) => e.packEntryId === 'first-whispers')?.data.gmOnly).toBe(false);
  });

  it('says what a person marked with a gmOnly that is no list hides, and what it does not (#2012)', () => {
    // Purpose: a person's mark that is neither a list, `true` nor `false` (`null`, a word) hides them as the giver of a
    // call to adventure (#1906, #1951), so the warning says so, and what still reaches players; `true` and a list are
    // right marks and earn no warning; `false` hides nothing, and any other kind keeps the warning that nothing is hidden.
    const person = (id: string, name: string, gmOnly: unknown) => ({ id, name, role: 'the customs warden', gmOnly });
    const read = readPackJson(
      pack({
        npcs: [person('sedge', 'Mother Sedge', true), person('moss', 'Old Moss', null), person('reed', 'Reed', ['name']), person('wick', 'Wick', 'yes'), person('fern', 'Fern', false)],
        items: [{ id: 'odd-ring', name: 'Odd ring', gmOnly: null }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const said = (name: string) =>
      `npcs: "${name}" has gmOnly that isn't a list or true. Their entry stays the GM's, and a call to adventure you send from now on doesn't say that they gave it. What you show of them at a place still reaches players. Write true to mark them as the GM's, or a list like ["name"].`;
    expect(read.pack.warnings).toEqual([
      'items: "Odd ring" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["cursed"].',
      said('Old Moss'),
      said('Wick'),
      'npcs: "Fern" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["cursed"].',
    ]);
  });

  it("a rules set's defaultRace names one of the pack's races, or the checker says so (ruled 2026-10-26)", () => {
    const races = [{ id: 'marsh-folk', name: 'Marsh folk' }];
    const ok = readPackJson(pack({ races, rulesSets: [{ id: 'river', name: 'River', defaultRace: 'marsh-folk' }] }));
    if (!ok.ok) throw new Error(ok.message);
    expect(ok.pack.warnings).toEqual([]);
    const unknown = readPackJson(pack({ races, rulesSets: [{ id: 'river', name: 'River', defaultRace: 'hill-folk' }] }));
    if (!unknown.ok) throw new Error(unknown.message);
    expect(unknown.pack.warnings).toEqual([`rulesSets: "river": defaultRace names "hill-folk", which isn't one of this pack's races. Another attached pack must supply it.`]);
    const notAnId = readPackJson(pack({ races, rulesSets: [{ id: 'river', name: 'River', defaultRace: 3 }] }));
    if (!notAnId.ok) throw new Error(notAnId.message);
    expect(notAnId.pack.warnings).toEqual([`rulesSets: "river": defaultRace should be a race's id, like "race-reedfolk".`]);
  });

  it("skips entries it can't use and says why, keeping the rest", () => {
    const read = readPackJson(
      pack({
        conditions: [
          { id: 'stunned', name: 'Stunned' },
          { id: 'stunned', name: 'Stunned again' },
          { id: 'Bad Id!', name: 'Shaken' },
          { name: 'No id' },
          'not an entry',
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.counts.condition).toBe(1);
    expect(read.pack.problems).toEqual([
      'conditions: "stunned" appears twice; the second was skipped.',
      'conditions: "Bad Id!" isn\'t a valid id (lowercase letters, digits and dashes); skipped.',
      'conditions: entry 4 has no id; skipped.',
      "conditions: entry 5 isn't an entry; skipped.",
    ]);
  });

  // unitName / pluralName (ruled 2026-10-26): words for toasts and the how-many prompt.
  it("warns when an item's unitName or pluralName isn't words, and accepts them when they are", () => {
    const read = readPackJson(pack({ items: [{ id: 'torch', name: 'Torch', unitName: 'torch', pluralName: 'torches' }, { id: 'reed', name: 'Reed', pluralName: 3 }] }));
    expect(read.ok && read.pack.warnings.filter((w) => w.includes("isn't words"))).toEqual([`items: "Reed" has a pluralName that isn't words, so the app says "Reed ×N" instead.`]);
  });

  it("files an entry's provenance with its hidden fields, so it reaches the GM and never a player (F14)", () => {
    // Purpose: `provenance` on any entry joins its gmOnly list (made when there is none, added once when there is one),
    // which the database's split keeps from players; an entry without it is read as before.
    const read = readPackJson(
      pack({
        items: [
          { id: 'reed-cloak', name: 'Reed cloak', provenance: 'From the fen-folk zine, a reader’s letter' },
          { id: 'grumbling-blade', name: 'Grumbling blade', cursed: true, provenance: 'Written by a friend', gmOnly: ['cursed'] },
          { id: 'odd-ring', name: 'Odd ring', provenance: 'Ours', gmOnly: ['provenance'] },
          { id: 'rope', name: 'Rope' },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const gmOnly = (id: string) => read.pack.entries.find((e: PackEntry) => e.packEntryId === id)?.data.gmOnly;
    expect(gmOnly('reed-cloak')).toEqual(['provenance']);
    expect(gmOnly('grumbling-blade')).toEqual(['cursed', 'provenance']);
    expect(gmOnly('odd-ring')).toEqual(['provenance']);
    expect(gmOnly('rope')).toBeUndefined();
    expect(read.pack.warnings).toEqual([]);
  });

  it('keeps provenance hidden even beside a gmOnly that is not a list, and leaves it off a table opened to players (F14)', () => {
    // Purpose: a gmOnly the database can't read would let provenance through, so it becomes the list that hides it; a
    // table marked "gmOnly": false is read whole by players, so its provenance is left out, and the note says so.
    const read = readPackJson(
      pack({
        items: [{ id: 'odd-ring', name: 'Odd ring', provenance: 'Ours', gmOnly: 'cursed' }],
        tables: [{ id: 'first-whispers', name: 'First whispers', die: 'd4', gmOnly: false, provenance: 'Ours', rows: [] }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const data = (id: string) => read.pack.entries.find((e: PackEntry) => e.packEntryId === id)?.data ?? {};
    expect(data('odd-ring').gmOnly).toEqual(['provenance']);
    expect(data('first-whispers').gmOnly).toBe(false);
    expect('provenance' in data('first-whispers')).toBe(false);
    expect(read.pack.warnings).toEqual([
      'items: "Odd ring" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["cursed"].',
      'tables: "First whispers" is open to players ("gmOnly": false), so its provenance would reach them; it was left out. Put it in the pack\'s notes or meta.credits instead.',
    ]);
  });

  it('keeps a whole-GM-only entry with a provenance hidden whole, not only its provenance (#596 item 23, hard rule 5)', () => {
    // Purpose: an entry the players never read ("gmOnly": true on a GM reference panel or a table) keeps that mark when
    // it has a provenance, so the reader never turns it into a list that hides the provenance alone and opens the rest;
    // a kind players do read, whose `true` the database cannot honour, still gets the list that hides its provenance.
    const read = readPackJson(
      pack({
        gmReference: [{ id: 'mire-rulings', title: 'Mire rulings', gmOnly: true, provenance: 'Ours', entries: [{ heading: 'Sinking', text: 'x' }] }],
        tables: [{ id: 'bog-omens', name: 'Bog omens', die: 'd6', gmOnly: true, provenance: 'Ours', rows: [] }],
        items: [{ id: 'odd-ring', name: 'Odd ring', gmOnly: true, provenance: 'Ours' }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const data = (id: string) => read.pack.entries.find((e: PackEntry) => e.packEntryId === id)?.data ?? {};
    expect(data('mire-rulings').gmOnly).toBe(true);
    expect(data('mire-rulings').provenance).toBe('Ours');
    expect(data('bog-omens').gmOnly).toBe(true);
    expect(data('bog-omens').provenance).toBe('Ours');
    expect(data('odd-ring').gmOnly).toEqual(['provenance']);
  });

  it('hides only the provenance of a calendar marked "gmOnly": true, since every member reads calendars (#596 item 23 review, hard rule 5)', () => {
    // Purpose: a calendar is not player-facing in the library, yet every member reads it through the campaign's
    // calendars, which hide only an entry's gmOnly list; so its `true` becomes the list that hides its provenance, as
    // an item's does, and only the kinds the database keeps from players whole keep `true`.
    const read = readPackJson(
      pack({ calendars: [{ id: 'fen-reckoning', name: 'Fen reckoning', months: [{ name: 'Thawmonth', days: 28 }], gmOnly: true, provenance: 'Ours' }] }),
    );
    if (!read.ok) throw new Error(read.message);
    const calendar = read.pack.entries.find((e: PackEntry) => e.packEntryId === 'fen-reckoning')?.data ?? {};
    expect(calendar.gmOnly).toEqual(['provenance']);
    expect(calendar.provenance).toBe('Ours');
  });

  it("keeps a table row's treasure whole, its magic item's truth included, on a table that is the GM's (F7, #308)", () => {
    // Purpose: an encounter row's treasure is read in the hoard's shape and kept as written, hidden part and all: a
    // table is the GM's, so the database keeps every row of it from players.
    const dagger = { text: 'A curved green dagger', value: { heron: 12 }, magicItem: { name: 'Fang of the Reedwife', text: 'Forged by the Reedwife of the lower fen.' } };
    const read = readPackJson(pack({ tables: [{ id: 'fen-meetings', name: 'Fen meetings', die: 'd6', rows: [{ min: 1, max: 6, result: 'A Bog lurker', statBlockId: 'bog-lurker', treasure: [dagger, { text: 'Pins', qty: 4, valueOf: 'each', value: { bit: 3 } }] }] }] }));
    if (!read.ok) throw new Error(read.message);
    const rows = read.pack.entries.find((e: PackEntry) => e.packEntryId === 'fen-meetings')?.data.rows as { treasure: unknown[] }[];
    expect(rows[0]!.treasure[0]).toEqual(dagger);
    expect(rows[0]!.treasure[1]).toMatchObject({ valueOf: 'each' });
    expect(read.pack.warnings).toEqual([]);
  });

  it("names a treasure valueOf other than each or lot, in a table's rows and at a place (F8, #308)", () => {
    // Purpose: valueOf says whether a worth is each one's or the lot's; any other word is named, and read as the lot.
    const read = readPackJson(
      pack({
        tables: [{ id: 'fen-meetings', name: 'Fen meetings', die: 'd6', rows: [{ min: 1, max: 6, result: 'Eels', treasure: [{ text: 'Pins', value: { bit: 3 }, valueOf: 'per piece' }, { text: 'Hooks', valueOf: 'lot' }] }] }],
        locations: [{ id: 'reed-stair', name: 'The Reed Stair', treasure: [{ text: 'Opals', qty: 2, value: { heron: 30 }, valueOf: 2 }] }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings.filter((w) => w.includes('valueOf'))).toEqual([
      'tables: "Fen meetings", row 1, treasure 1: valueOf "per piece" isn\'t "each" or "lot", so its worth is read as the lot\'s.',
      'locations: "The Reed Stair", treasure 1: valueOf 2 isn\'t "each" or "lot", so its worth is read as the lot\'s.',
    ]);
  });

  it("keeps a place's and an Area's own activities as written, and nothing makes the place a player's entry (SC4, #912)", () => {
    // Purpose: the importer keeps `playerActions` on a place and on an Area exactly as the pack writes them, with no
    // warning; a place stays the GM's entry, so its activities reach a player only through the players' read of a shown place.
    const gate = { id: 'sm-gate', name: 'Lift the sluice gate', group: 'Sluice', text: { blocks: [{ p: 'The chain is rusted.' }] }, source: 'p. 4' };
    const wheel = { id: 'sm-wheel', name: 'Turn the millwheel', text: 'Two hands on the spoke.' };
    const read = readPackJson(
      pack({
        locations: [
          { id: 'sm', name: 'The Sunken Mill', type: 'area', playerActions: [wheel] },
          { id: 'sm-sluice', name: 'The Sluice', type: 'location', parentId: 'sm', playerActions: [gate] },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const data = (id: string) => read.pack.entries.find((e: PackEntry) => e.packEntryId === id)!.data;
    expect(data('sm').playerActions).toEqual([wheel]);
    expect(data('sm-sluice').playerActions).toEqual([gate]);
    expect(PLAYER_FACING).not.toContain('location');
    expect(read.pack.warnings).toEqual([]);
  });

  it("leaves a row's whole treasure off a table opened to players, whatever its shape, and says so (F7, hard rule 5, #308 ruled A)", () => {
    // Purpose: a table marked "gmOnly": false is read whole by players and the database splits only an entry's own
    // fields, so each row's whole treasure (a list or not) is left out of it, and the note says so for each row; the
    // GM keeps it by taking "gmOnly": false off.
    const read = readPackJson(
      pack({
        tables: [
          {
            id: 'fen-finds',
            name: 'Fen finds',
            die: 'd4',
            gmOnly: false,
            rows: [
              { min: 1, max: 2, result: 'A dagger', treasure: [{ text: 'A curved green dagger', qty: 1, itemId: 'fang-of-the-reedwife', value: { heron: 12 }, magicItem: { name: 'Fang of the Reedwife', text: 'Forged by the Reedwife.' } }] },
              { min: 3, max: 4, result: 'Pins', treasure: [{ text: 'Pins', qty: 4 }] },
              { min: 5, max: 6, result: 'Eels', treasure: 'A string of eel-bone pins' },
            ],
          },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const table = read.pack.entries.find((e: PackEntry) => e.packEntryId === 'fen-finds')!.data;
    expect(table.gmOnly).toBe(false);
    expect(table.rows).toEqual([
      { min: 1, max: 2, result: 'A dagger' },
      { min: 3, max: 4, result: 'Pins' },
      { min: 5, max: 6, result: 'Eels' },
    ]);
    expect(JSON.stringify(table)).not.toMatch(/treasure|Reedwife|heron|fang|eel-bone/);
    const said = (row: number) => `tables: "Fen finds" is open to players ("gmOnly": false), so row ${row}'s treasure would reach them; it was left out. Take "gmOnly": false off to keep it: the table is then the GM's.`;
    expect(read.pack.warnings).toEqual([said(1), said(2), said(3)]);
  });

  it("keeps a row's whole treasure on a table that stays the GM's (#308)", () => {
    // Purpose: without "gmOnly": false the table is the GM's whole, so its rows' treasure is kept as written.
    const treasure = [{ text: 'A curved green dagger', itemId: 'fang-of-the-reedwife', value: { heron: 12 } }];
    const read = readPackJson(pack({ tables: [{ id: 'fen-finds', name: 'Fen finds', die: 'd4', rows: [{ min: 1, max: 4, result: 'A dagger', treasure }] }] }));
    if (!read.ok) throw new Error(read.message);
    expect((read.pack.entries.find((e: PackEntry) => e.packEntryId === 'fen-finds')!.data.rows as { treasure: unknown }[])[0]!.treasure).toEqual(treasure);
    expect(read.pack.warnings).toEqual([]);
  });

  it("leaves out a patch's change that sets provenance, and says so (R1, hard rule 5)", () => {
    // Purpose: a patch that sets `provenance` through its `change` would give the patched entry a provenance players
    // read whenever that entry keeps none hidden of its own, so the reader drops the path (and any path under it),
    // keeps the patch's other changes, and says so.
    const read = readPackJson(
      pack({
        patches: [{ match: { kind: 'class', ids: ['lantern-warden'] }, change: { provenance: "From a reader's letter", ' provenance .page': 'p. 3', 'hitDie.sides': 8 } }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const patch = read.pack.entries.find((e: PackEntry) => e.kind === 'patch')!;
    expect(patch.data.change).toEqual({ 'hitDie.sides': 8 });
    expect(JSON.stringify(patch.data)).not.toMatch(/reader's letter/);
    expect(read.pack.warnings.filter((w) => w.includes('provenance'))).toEqual([
      `patches: "${patch.name}" sets provenance through its change, which could reach players with the patched entry; it was left out. Give the entry its own provenance in its own pack, or put it in the pack's notes or meta.credits.`,
    ]);
  });

  it('keeps a file meta key that the library keeps for parts and groups out of the stored meta (R2)', () => {
    // Purpose: `$parts` and `$groups` in extra_meta are the app's record of the pack's lists, so a file can't write them
    // through its meta; it is told to write a top-level list instead.
    const read = readPackJson(JSON.stringify({ ...JSON.parse(pack({})), meta: { ...JSON.parse(pack({})).meta, $parts: [{ id: 'fake', name: 'Fake', kind: 'adventure' }] } }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.meta.extra).not.toHaveProperty('$parts');
    expect(read.pack.warnings).toContain(`meta.$parts is a name ${BRAND.appName} keeps for itself; it was left out. Write the pack's parts as a top-level "parts" list.`);
  });

  it("names a class skill's own die that the app can't read, and accepts one die or a percentage (F11)", () => {
    // Purpose: `skills.dice` holds one die ("d6") or "%" per skill; anything else is named, and read as the class's die.
    const read = readPackJson(
      pack({
        classes: [
          { id: 'reed-stalker', name: 'Reed Stalker', skills: { die: '%', dice: { snare: 'd6', creep: '%', odd: '2d6' } } },
          { id: 'fen-guide', name: 'Fen guide', skills: { die: '%', dice: 'd6' } },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings.filter((w) => w.includes('die'))).toEqual([
      'classes: "Reed Stalker" gives skill "odd" the die "2d6", which isn\'t one die (like "d6") or "%", so it uses the class\'s die.',
      'classes: "Fen guide" has skills.dice that isn\'t a map of skill to die, so every skill uses the class\'s die. Write it like { "slip": "d6" }.',
    ]);
  });

  it("warns when gmOnly names something that isn't one of the entry's own fields, since that hides nothing", () => {
    const read = readPackJson(
      pack({
        items: [
          { id: 'grumbling-blade', name: 'Grumbling blade', cursed: true, fields: { Curse: 'Hums' }, gmOnly: ['cursed', 'Curse', 'cursd'] },
          { id: 'odd-ring', name: 'Odd ring', gmOnly: 'cursed' },
          { id: 'rope', name: 'Rope', cursed: false, gmOnly: ['cursed'] },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual([
      'items: "Grumbling blade" hides "Curse", which isn\'t one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".',
      'items: "Grumbling blade" hides "cursd", which isn\'t one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".',
      'items: "Odd ring" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["cursed"].',
    ]);
  });

  // Purpose: an item hiding one of its labelled fields ("fields.<label>", G-70) is read as it says, with no warning, and
  // keeps the dotted form for the database to split; a label its fields don't have hides nothing, so the importer
  // says so (the 2026-11-02 ruling), and an unknown name beside it keeps the old words.
  it('reads "fields.<label>" without a warning, and warns on a label the item does not have', () => {
    const read = readPackJson(
      pack({
        items: [
          { id: 'grumbling-blade', name: 'Grumbling blade', fields: { Curse: 'Hums', Where: 'In the bell tower' }, gmOnly: ['fields.Where', 'Curse'] },
          { id: 'reed-hymnal', name: 'Reed hymnal', fields: { Author: 'Sister Fenna' }, gmOnly: ['fields.Where'] },
          { id: 'bare-hymnal', name: 'Bare hymnal', gmOnly: ['fields.Where'] },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual([
      'items: "Grumbling blade" hides "Curse", which isn\'t one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".',
      'items: "Reed hymnal" hides "fields.Where", but it has no field labelled "Where", so nothing is hidden. Name one of its own fields\' labels, like "fields.Author".',
      'items: "Bare hymnal" hides "fields.Where", but it has no field labelled "Where", so nothing is hidden. Name one of its own fields\' labels.',
    ]);
    expect(read.pack.entries.find((e) => e.packEntryId === 'grumbling-blade')?.data.gmOnly).toEqual(['fields.Where', 'Curse']);
  });

  it('mentions parts it doesn\'t know instead of dropping them silently', () => {
    const read = readPackJson(pack({ dragons: [{ id: 'x' }] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toContain(`"dragons" isn't a part ${BRAND.appName} knows; it was left out.`);
  });

  it("refuses files that aren't packs, in plain words", () => {
    expect(readPackJson('not json')).toEqual({ ok: false, message: "That file isn't valid JSON." });
    expect(readPackJson(JSON.stringify({ format: 'something-else' }))).toEqual({
      ok: false,
      message: 'That file isn\'t a setting-rules pack (its "format" should be "tabletop-pack").',
    });
    expect(readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 1 }))).toEqual({
      ok: false,
      message: 'The pack needs a name (meta.name).',
    });
    expect(readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 1, meta: { name: 'Empty' } }))).toEqual({
      ok: false,
      message: 'The pack has no entries to import.',
    });
  });
});

describe('comparing a newer file with what is in the library', () => {
  const entry = (kind: PackEntry['kind'], id: string, data: Record<string, unknown>): PackEntry => ({
    kind,
    packEntryId: id,
    name: String(data.name ?? id),
    data: { id, ...data },
  });

  it('the same entry with its details in a different order is unchanged (the database reorders them)', () => {
    const saved = [entry('item', 'rope-50ft', { slots: 1, name: 'Rope, 50 ft', value: { gp: 1, sp: 5 }, tags: ['a', 'b'] })];
    const fromFile = [entry('item', 'rope-50ft', { name: 'Rope, 50 ft', tags: ['a', 'b'], value: { sp: 5, gp: 1 }, slots: 1 })];
    expect(comparePacks(saved, fromFile)).toEqual({ added: [], renamed: [], changed: [], removed: [], unchanged: 1 });
    // A list in a different order is a real change.
    const reordered = [entry('item', 'rope-50ft', { name: 'Rope, 50 ft', tags: ['b', 'a'], value: { sp: 5, gp: 1 }, slots: 1 })];
    expect(comparePacks(saved, reordered).changed).toHaveLength(1);
  });

  it('lists what would be added, changed and removed, and leaves the same alone', () => {
    const before = [
      entry('item', 'rope-50ft', { name: 'Rope, 50 ft', slots: 1 }),
      entry('item', 'lantern', { name: 'Lantern' }),
      entry('condition', 'stunned', { name: 'Stunned' }),
    ];
    const after = [
      entry('item', 'rope-50ft', { name: 'Rope, 50 ft', slots: 2 }),
      entry('item', 'lantern', { name: 'Lantern' }),
      entry('class', 'reedblade', { name: 'Reedblade' }),
    ];
    expect(comparePacks(before, after)).toEqual({
      added: [{ kind: 'class', packEntryId: 'reedblade', name: 'Reedblade' }],
      renamed: [],
      changed: [{ kind: 'item', packEntryId: 'rope-50ft', name: 'Rope, 50 ft' }],
      removed: [{ kind: 'condition', packEntryId: 'stunned', name: 'Stunned' }],
      unchanged: 1,
    });
  });

  // Purpose: an entry whose `replaces` names an id the newer file dropped is that entry renamed (#315), so the
  // Update lists it once as renamed, never as one removed and one added.
  it('lists an entry whose replaces names a removed id as renamed, not as removed and added', () => {
    const before = [entry('race', 'ash-kin', { name: 'Ash-kin' }), entry('item', 'lantern', { name: 'Lantern' })];
    const after = [entry('race', 'ash-born', { name: 'Ash-born', replaces: ['ash-kin'] }), entry('item', 'lantern', { name: 'Lantern' })];
    expect(comparePacks(before, after)).toEqual({
      added: [],
      renamed: [{ from: { kind: 'race', packEntryId: 'ash-kin', name: 'Ash-kin' }, to: { kind: 'race', packEntryId: 'ash-born', name: 'Ash-born' } }],
      changed: [],
      removed: [],
      unchanged: 1,
    });
  });

  // Purpose: an old id belongs to its kind, and a rename two entries both claim is refused (story 19), so neither of
  // those reads as a rename.
  it('renames nothing across kinds, nor for an old id two entries claim', () => {
    const before = [entry('race', 'ash-kin', { name: 'Ash-kin' })];
    const otherKind = [entry('class', 'ash-born', { name: 'Ash-born', replaces: ['ash-kin'] })];
    expect(comparePacks(before, otherKind)).toMatchObject({ renamed: [], added: [{ packEntryId: 'ash-born' }], removed: [{ packEntryId: 'ash-kin' }] });
    const twice = [entry('race', 'ash-born', { replaces: ['ash-kin'] }), entry('race', 'ash-blood', { replaces: ['ash-kin'] })];
    expect(comparePacks(before, twice)).toMatchObject({ renamed: [], removed: [{ packEntryId: 'ash-kin' }] });
    expect(comparePacks(before, twice).added).toHaveLength(2);
  });
});
