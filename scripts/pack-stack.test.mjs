// Tests for the checker's stack (scripts/pack-stack.mjs, `pack:check --stack`; ticket #306, spec supplement-format
// "The checker"). Three invented packs: a setting, a zine that requires it, an overlay that
// requires the zine (scripts/fixtures/stack-*.fixture.json). Every name is made up.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { oldIdUses, pinnedCopyNotes, sharedGroupNotes, sharedPartNotes, stackOrderNotes, stackReferences, stackWins, tableRowErrors } from './pack-stack.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FILES = ['stack-1-fen-setting', 'stack-2-mire-zine', 'stack-3-bog-overlay'].map((name) => join(FIXTURES, `${name}.fixture.json`));
const read = (name) => JSON.parse(readFileSync(join(FIXTURES, `stack-${name.replace('.pack.json', '')}.fixture.json`), 'utf8'));
const KINDS = { classes: 'class', races: 'race', items: 'item', spells: 'spell', tables: 'table', startingKits: 'startingKit' };
/** A pack as the checker hands it on: its name, its entries as the reader gives them (kind, id, data), its file. */
const packOf = (file) => ({
  name: file.meta.name,
  file,
  entries: Object.entries(KINDS).flatMap(([part, kind]) => (file[part] ?? []).map((data) => ({ kind, packEntryId: data.id, name: data.name, data }))),
});
const setting = () => packOf(read('1-fen-setting.pack.json'));
const zine = () => packOf(read('2-mire-zine.pack.json'));
const overlay = () => packOf(read('3-bog-overlay.pack.json'));
/** The overlay without its `meta.requires`: a pack whose class names a group of a pack it doesn't require. */
const unrequiring = () => {
  const pack = overlay();
  pack.file = { ...pack.file, meta: { ...pack.file.meta, requires: undefined } };
  return pack;
};
const THROUGH_REQUIRES =
  'Invented bog overlay (#306), classes: "peat-cutter": group: names "kin-classes", a pick many of classes in Invented mire zine (#306), which it requires (ZS-S4); the app\'s pick lists don\'t read another pack\'s group yet, so this class is offered ungated until they do (11, step 4).';
const NOT_GATED =
  'Invented bog overlay (#306), classes: "peat-cutter": group: names "kin-classes", a pick many of classes in Invented mire zine (#306): a campaign gates a group\'s members in its own pack only, so this class is not gated and stays offered whatever is picked there.';

describe('references across a stack (T5)', () => {
  // Purpose: a kit line and a kindred's starting items that resolve only in another pack of the stack pass (counted, not
  // named), and a reference found in no pack of the stack is named with where it sits.
  it('passes what resolves only across the stack and names what resolves nowhere', () => {
    const { across, missing } = stackReferences([setting(), zine(), overlay()]);
    expect(across).toEqual(['Invented mire zine (#306) → Invented fen setting (#306): 1', 'Invented bog overlay (#306) → Invented fen setting (#306): 1']);
    expect(missing).toEqual([
      'Invented mire zine (#306), startingKits: "stalker-kit", line 3: names "lost-lantern", which is an item in no pack of this stack.',
      'Invented bog overlay (#306), races: "mire-kin": startingItems: names "lost-lantern", which is an item in no pack of this stack.',
    ]);
  });

  // Purpose (EB1, #798): a statBlockRef or itemRef on a contents line, a treasure line or a person, and a route's lock's
  // key, are references too: one another pack of the stack holds is counted, and one no pack holds is named.
  it('names a setting entry or a key named from a place, a person or a route that no pack holds', () => {
    const adventure = zine();
    adventure.file = {
      ...adventure.file,
      locations: [{ id: 'mz-hut', name: 'The reed hut', contents: [{ statBlockRef: 'stack-fen-setting:bog-lurker', hp: 9 }], treasure: [{ text: 'A reed lamp', itemRef: 'stack-fen-setting:reed-lamp' }] }],
      npcs: [{ id: 'mz-sedge', name: 'Mother Sedge', statBlockRef: 'stack-fen-setting:heron-keeper' }],
      routes: [
        { id: 'mz-door', from: 'mz-hut', to: 'mz-hut', locked: { keyItemId: 'peat-brick' } },
        { id: 'mz-gate', from: 'mz-hut', to: 'mz-hut', locked: { keyItemId: 'moon-key' } },
      ],
    };
    const { missing } = stackReferences([setting(), adventure]);
    expect(missing).toEqual(expect.arrayContaining([
      'Invented mire zine (#306), locations: "mz-hut": contents line 1: names "bog-lurker", which is a stat block in no pack of this stack.',
      'Invented mire zine (#306), npcs: "mz-sedge": names "heron-keeper", which is a stat block in no pack of this stack.',
      'Invented mire zine (#306), routes: "mz-gate": locked.keyItemId: names "moon-key", which is an item in no pack of this stack.',
    ]));
    expect(missing.filter((n) => n.includes('reed-lamp') || n.includes('peat-brick'))).toEqual([]);
    expect(stackReferences([setting(), zine()]).missing.filter((n) => n.includes('stat block'))).toEqual([]);
  });

  // Purpose: a shop's stock line that names an item of another pack of the stack is counted, and one that no pack holds is
  // named (#2063), whether it is written as an itemRef or an itemId.
  it.fails("names a shop's stock line whose item no pack holds", () => {
    const adventure = zine();
    adventure.file = { ...adventure.file, shops: [{ id: 'mz-stall', name: 'The reed stall', stock: [{ itemRef: 'stack-fen-setting:reed-lamp' }, { itemRef: 'stack-fen-setting:moon-key' }, { itemId: 'moon-bell' }] }] };
    const { missing } = stackReferences([setting(), adventure]);
    expect(missing.filter((n) => n.includes('shops'))).toEqual([
      'Invented mire zine (#306), shops: "mz-stall": stock line 2: names "moon-key", which is an item in no pack of this stack.',
      'Invented mire zine (#306), shops: "mz-stall": stock line 3: names "moon-bell", which is an item in no pack of this stack.',
    ]);
  });

  // Purpose: a pack's reference to its own entry by that entry's old id (`replaces`) resolves, as in the app, so it isn't
  // named as found in no pack (#2063's review); an id its entry gives up in no `replaces` still is.
  it.fails("resolves a pack's own old id", () => {
    const adventure = zine();
    adventure.file = { ...adventure.file, shops: [{ id: 'mz-stall', stock: [{ itemId: 'old-pie' }, { itemId: 'older-pie' }] }] };
    adventure.entries = [...adventure.entries, { kind: 'item', packEntryId: 'new-pie', name: 'Eel pie', data: { id: 'new-pie', name: 'Eel pie', replaces: ['old-pie'] } }];
    expect(stackReferences([setting(), adventure]).missing.filter((n) => n.includes('shops'))).toEqual([
      'Invented mire zine (#306), shops: "mz-stall": stock line 2: names "older-pie", which is an item in no pack of this stack.',
    ]);
  });

  // Purpose: a class naming a pick-many group of another pack in the stack resolves (#304's groups), and without that
  // pack it is named; a group that is a pick many of kindreds doesn't take a class.
  it('resolves a pick-many member named from another pack, and names it when the group is missing or of the wrong kind', () => {
    expect(stackReferences([zine(), overlay()]).missing.filter((n) => n.includes('kin-classes'))).toEqual([]);
    expect(stackReferences([setting(), overlay()]).missing).toContain(
      'Invented bog overlay (#306), classes: "peat-cutter": group: names "kin-classes", which is a pick many of classes in no pack of this stack.',
    );
    const races = zine();
    races.file = { ...races.file, groups: [{ id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'races' }] };
    expect(stackReferences([races, overlay()]).missing.some((n) => n.includes('"kin-classes"'))).toBe(true);
  });

  // Purpose: a class naming another pack's pick-many group is not gated by it (#451, sitting C of supplement-switches,
  // item 20): the checker warns so, naming the class, the group and the pack that has it, instead of counting it as
  // resolved; a class naming its own pack's group, or a group found nowhere, gets no such warning.
  it("warns that a class naming another pack's pick-many group is not gated", () => {
    const { across, notGated } = stackReferences([zine(), unrequiring()]);
    expect(notGated).toEqual([NOT_GATED]);
    expect(across.some((n) => n.startsWith('Invented bog overlay (#306) → Invented mire zine (#306)'))).toBe(false);
    const own = overlay();
    own.file = { ...own.file, groups: [{ id: 'kin-classes', name: 'Bog kin-classes', mode: 'pickMany', of: 'classes' }] };
    expect(stackReferences([zine(), own]).notGated).toEqual([]);
    expect(stackReferences([setting(), overlay()]).notGated).toEqual([]);
    const kin = { name: 'Invented reed kin', file: { races: [{ id: 'reed-kin', name: 'Reed kin', group: 'boons' }] } };
    expect(stackReferences([packOf(read('5-salt-parts.pack.json')), kin]).notGated).toEqual([
      'Invented reed kin, races: "reed-kin": group: names "boons", a pick many of races in Invented salt supplement (#340): a campaign gates a group\'s members in its own pack only, so this kindred is not gated and stays offered whatever is picked there.',
    ]);
  });

  // Purpose: the command prints the not-gated warning under its own heading, as a warning, and no longer lists the class
  // among the references resolved in another pack.
  it('prints the not-gated warning from pack:check --stack', () => {
    const dir = mkdtempSync(join(tmpdir(), 'not-gated-'));
    let out;
    try {
      writeFileSync(join(dir, '2-bog.pack.json'), JSON.stringify(unrequiring().file));
      const files = [join(FIXTURES, 'stack-2-mire-zine.fixture.json'), join(dir, '2-bog.pack.json')];
      out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...files], { cwd: CHECKOUT, encoding: 'utf8' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(out.stdout).toContain(`Pick-many members another pack's group doesn't gate (1):\n  - Warning: ${NOT_GATED}`);
    expect(out.stdout).not.toContain('Invented bog overlay (#306) → Invented mire zine (#306)');
  });

  // Purpose: a class naming a pick-many group of a pack its own pack requires resolves through requires (ZS-S4, #587):
  // it is listed, not warned or named as missing, and the line says the pick lists don't read it yet; the command
  // prints it under its own heading.
  it('lists a class naming a required pack\'s pick-many group as read through requires', () => {
    const { missing, notGated, throughRequires } = stackReferences([zine(), overlay()]);
    expect(notGated).toEqual([]);
    expect(missing.filter((n) => n.includes('kin-classes'))).toEqual([]);
    expect(throughRequires).toEqual([THROUGH_REQUIRES]);
    const files = ['stack-2-mire-zine', 'stack-3-bog-overlay'].map((name) => join(FIXTURES, `${name}.fixture.json`));
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...files], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain(`Pick-many groups named through requires, which the pick lists read later (1):\n  - ${THROUGH_REQUIRES}`);
    expect(out.stdout).not.toContain("Pick-many members another pack's group doesn't gate");
  });
});

// Three more invented packs (#363, spec setting-format A-D10, A-D11): a setting whose "lantern-07" `replaces`
// "lantern-of-the-drowned" (and whose core kit names an item of its toolkit part "Fen lore"), a zine that still names
// the old id in a kit line, a held line and a sentence, and an overlay whose patch matches it.
const RENAME_FILES = ['rename-1-fen-setting', 'rename-2-mire-zine', 'rename-3-bog-overlay'].map((name) => join(FIXTURES, `${name}.fixture.json`));
// The zine's person who holds the old id is added here, not in the fixture: a person no place's playerView names is a
// note, and every fixture file stays free of ruled-field findings (pack-ruled-fields.test.mjs).
const renamed = () => {
  const packs = RENAME_FILES.map((path) => packOf(JSON.parse(readFileSync(path, 'utf8'))));
  packs[1].file = { ...packs[1].file, npcs: [{ id: 'old-wenna', name: 'Old Wenna', holds: [{ itemRef: 'rename-fen-setting:lantern-of-the-drowned', note: 'On her belt' }] }] };
  return packs;
};
const MOVE = 'names the old id "lantern-of-the-drowned", now "lantern-07"; move it in the same rebuild.';

describe('old ids across a stack (A-D11)', () => {
  // Purpose: every other pack's use of an id an entry replaces is sorted: a reference the walk finds (a kit line, a held
  // line, a patch's match.ids) is a warning naming the new id; the same id in a sentence is a text note naming the pack
  // and the entry.
  it('sorts each use of an old id into a reference or text', () => {
    const { references, text } = oldIdUses(renamed());
    expect(references).toEqual([
      `Invented mire zine (#363), startingKits: "drowned-kit", line 1: ${MOVE}`,
      `Invented mire zine (#363), npcs: "old-wenna": holds line 1: ${MOVE}`,
      `Invented bog overlay (#363), patches: "heavier-lamps": match.ids: ${MOVE}`,
    ]);
    expect(text).toEqual([
      'Invented mire zine (#363), items: "eel-lamp" (notes): the words name the old id "lantern-of-the-drowned", now "lantern-07"; read them and change them by hand if they mean the entry.',
    ]);
  });

  // Purpose: a reference that already names the new id is not a hit, and an id appearing only inside a longer word
  // ("old-lantern-of-the-drowned-style") is not a hit either.
  it('passes over the new id and an id inside a longer word', () => {
    const { references, text } = oldIdUses(renamed());
    expect([...references, ...text].some((n) => n.includes('line 2') || n.includes('heron-hook'))).toBe(false);
  });

  // Purpose: a pack that names an id of its own which another pack's entry replaces is using its own entry, not the old
  // one, so nothing is said; and a stack without any replaces says nothing.
  it("passes over a pack's own entry and a stack without replaces", () => {
    const packs = renamed();
    packs[1].file = { ...packs[1].file, items: [...packs[1].file.items, { id: 'lantern-of-the-drowned', name: 'Zine lantern', category: 'gear' }] };
    expect(oldIdUses(packs).references.filter((n) => n.includes('drowned-kit'))).toEqual([]);
    expect(oldIdUses([setting(), zine(), overlay()])).toEqual({ references: [], text: [] });
  });

  // Purpose: the stack's own reference check finds what the widened walk adds (a patch's match.ids, a held line), and
  // counts an old id another pack replaces as resolved there, not as found nowhere (the app resolves it, A-D12).
  it('resolves an old id through replaces in the reference check', () => {
    const { across, missing } = stackReferences(renamed());
    expect(across).toEqual(['Invented mire zine (#363) → Invented fen setting (#363): 3', 'Invented bog overlay (#363) → Invented fen setting (#363): 1']);
    expect(missing).toEqual([]);
  });
});

describe('order and what a later pack wins (T4)', () => {
  // Purpose: a pack whose requires is missing from the stack, or named after it, is said; in order, nothing is.
  it('names a required pack that is missing or comes after', () => {
    expect(stackOrderNotes([setting(), zine(), overlay()])).toEqual([]);
    expect(stackOrderNotes([zine(), setting()])).toEqual([
      'Invented mire zine (#306) requires Invented fen setting (#306), which comes after it here; a stack is read lowest first, so name it before.',
    ]);
    expect(stackOrderNotes([overlay()])).toEqual(['Invented bog overlay (#306) requires "stack-mire-zine", which isn\'t in this stack; name its file before this one.']);
  });

  // Purpose: an entry two packs share goes to the later (higher) pack, as a campaign's stack resolves it.
  it('lists the entries a later pack wins', () => {
    expect(stackWins([setting(), zine()])).toEqual(['Invented mire zine (#306) over Invented fen setting (#306): 1 (class "lantern-warden")']);
    expect(stackWins([zine(), setting()])).toEqual(['Invented fen setting (#306) over Invented mire zine (#306): 1 (class "lantern-warden")']);
  });
});

describe('a pinned copy against its source (T7)', () => {
  // Purpose: a copy pinned from a pack in the stack that differs from it is named with the fields that differ; one that
  // matches (in any key order) says nothing, and one pinned from a pack not given isn't judged.
  it('names a stale pinned copy and the fields that differ', () => {
    expect(pinnedCopyNotes([setting(), zine()])).toEqual([
      'Invented mire zine (#306), classes: "lantern-warden" is pinned from Invented fen setting (#306) and differs from it in: hitDie. Copy it again, or drop pinnedFrom if the change is meant.',
    ]);
    const fresh = zine();
    fresh.file = { ...fresh.file, classes: [{ hitDie: 'd8', name: 'Lantern Warden', id: 'lantern-warden', pinnedFrom: 'stack-fen-setting' }] };
    expect(pinnedCopyNotes([setting(), fresh])).toEqual([]);
    expect(pinnedCopyNotes([zine()])).toEqual([]);
  });

  // Purpose: a pinned entry its source no longer has is named.
  it('names a pinned copy whose source entry is gone', () => {
    const gone = setting();
    gone.file = { ...gone.file, classes: [] };
    expect(pinnedCopyNotes([gone, zine()])).toEqual([
      'Invented mire zine (#306), classes: "lantern-warden" is pinned from Invented fen setting (#306), which has no classes entry "lantern-warden" any more; copy it again or drop pinnedFrom.',
    ]);
  });
});

describe("a pack's tables (T9)", () => {
  // Purpose: a table with a row the app can't show is named by pack and table id, wherever the table sits; a good one,
  // or a table with no rows, says nothing.
  it('names a bad table by pack and id', () => {
    expect(tableRowErrors('Mire', read('2-mire-zine.pack.json'))).toEqual(['Mire: tables "mire-finds": 1 of 2 rows show words; the app leaves the rest out (07, tables: a row\'s shapes).']);
    expect(tableRowErrors('Fen', read('1-fen-setting.pack.json'))).toEqual([]);
    expect(tableRowErrors('Fen', { rulesSets: [{ id: 'rules', tables: [{ id: 'deep', rows: [{ min: 1, max: 2 }] }, { id: 'none', rows: [] }] }] })).toEqual([
      'Fen: tables "deep": 0 of 1 rows show words; the app leaves the rest out (07, tables: a row\'s shapes).',
    ]);
  });
});

describe('a part id two packs share (#340)', () => {
  const reed = () => packOf(read('4-reed-parts.pack.json'));
  const salt = () => packOf(read('5-salt-parts.pack.json'));

  // Purpose: two packs that each have a part "adventure" get one note naming the id and both packs; a part id only one pack has is not noted.
  it('names the shared part id and both packs, and not a part only one has', () => {
    expect(sharedPartNotes([reed(), salt()])).toEqual([
      'part "adventure" is in Invented reed supplement (#340) and Invented salt supplement (#340): a campaign keeps each pack\'s parts apart, so each switches on its own; give them different ids if you want them told apart here.',
    ]);
  });

  // Purpose: a stack with no shared part id, or no parts at all, says nothing.
  it('says nothing when no part id is shared', () => {
    expect(sharedPartNotes([reed()])).toEqual([]);
    expect(sharedPartNotes([setting(), zine()])).toEqual([]);
  });

  // Purpose: the command prints the note under its own heading, and it never changes the exit code.
  it('prints the note from pack:check --stack, as a note only', () => {
    const files = ['stack-4-reed-parts', 'stack-5-salt-parts'].map((name) => join(FIXTURES, `${name}.fixture.json`));
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...files], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain('A part id two packs share (1):');
    expect(out.stdout).toContain('part "adventure" is in Invented reed supplement (#340) and Invented salt supplement (#340)');
    expect(out.status).toBe(0);
  });
});

describe('a group id two packs share (#341)', () => {
  const reed = () => packOf(read('4-reed-parts.pack.json'));
  const salt = () => packOf(read('5-salt-parts.pack.json'));

  // Purpose: two packs that each have a group "boons", of different modes, get one note naming the id and each pack with its group's mode.
  it('names the shared group id and each pack with its mode', () => {
    expect(sharedGroupNotes([reed(), salt()])).toEqual([
      'group "boons" is in Invented reed supplement (#340) (pick many of classes) and Invented salt supplement (#340) (pick many of races): a campaign keeps each pack\'s groups apart, so each gates only its own pack\'s members; give them different ids if you want them told apart here.',
    ]);
  });

  // Purpose: a pick one and a plain group are named by their own mode too.
  it('names a pick one and a plain group by their mode', () => {
    const one = { name: 'One', file: { groups: [{ id: 'boons', mode: 'pickOne' }] } };
    const plain = { name: 'Plain', file: { groups: [{ id: 'boons' }] } };
    expect(sharedGroupNotes([one, plain])).toEqual([
      'group "boons" is in One (pick one) and Plain (a plain group): a campaign keeps each pack\'s groups apart, so each gates only its own pack\'s members; give them different ids if you want them told apart here.',
    ]);
  });

  // Purpose: a stack with no shared group id, or no groups at all, says nothing; one pack's group is not shared with itself.
  it('says nothing when no group id is shared', () => {
    expect(sharedGroupNotes([reed()])).toEqual([]);
    expect(sharedGroupNotes([setting(), overlay()])).toEqual([]);
  });

  // Purpose: the command prints the note under its own heading, and it never changes the exit code.
  it('prints the note from pack:check --stack, as a note only', () => {
    const files = ['stack-4-reed-parts', 'stack-5-salt-parts'].map((name) => join(FIXTURES, `${name}.fixture.json`));
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...files], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain('A group id two packs share (1):');
    expect(out.stdout).toContain('group "boons" is in Invented reed supplement (#340) (pick many of classes) and Invented salt supplement (#340) (pick many of races)');
    expect(out.status).toBe(0);
  });
});

describe('pack:check --stack', () => {
  // Purpose: the command reads the files given as a stack, prints the stack's sections, and fails only on the bad table (an
  // error); the stack's notes keep the exit code.
  it('checks the three packs as a stack', () => {
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...FILES], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain('=== The stack, lowest first: Invented fen setting (#306), Invented mire zine (#306), Invented bog overlay (#306)');
    expect(out.stdout).toContain('References found in no pack of the stack (2):');
    expect(out.stdout).toContain('Pinned copies out of date (1):');
    expect(out.stdout).toContain('Invented mire zine (#306): tables "mire-finds": 1 of 2 rows show words');
    expect(out.status).toBe(1);
  });

  // Purpose: the command prints the old-id warnings and text notes under the stack, and each file's note on a core entry
  // naming a toolkit entry; notes and warnings never change the exit code (these three packs have no error).
  it('prints the old-id sort and the core-names-toolkit note, and keeps the exit code', () => {
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', ...RENAME_FILES], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain(`Old ids a reference still names (2; move each in the same rebuild):\n  - Warning: Invented mire zine (#363), startingKits: "drowned-kit", line 1: ${MOVE}`);
    expect(out.stdout).toContain(`  - Warning: Invented bog overlay (#363), patches: "heavier-lamps": match.ids: ${MOVE}`);
    expect(out.stdout).toContain('Old ids in words (1; read each):\n  - Invented mire zine (#363), items: "eel-lamp" (notes)');
    expect(out.stdout).toContain('startingKits: "warden-kit", line 2 names item "drowned-charm" of the toolkit part "Fen lore"');
    expect(out.stdout).not.toContain('References found in no pack of the stack');
    expect(out.status).toBe(0);
  });
});
