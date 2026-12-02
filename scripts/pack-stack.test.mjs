// Tests for the checker's stack (scripts/pack-stack.mjs, `pack:check --stack`; ticket #306, spec supplement-format
// "The checker"). Three invented packs: a setting, a zine that requires it, an overlay that
// requires the zine (scripts/fixtures/stack-*.fixture.json). Every name is made up.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pinnedCopyNotes, sharedGroupNotes, sharedPartNotes, stackOrderNotes, stackReferences, stackWins, tableRowErrors } from './pack-stack.mjs';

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

describe('references across a stack (T5)', () => {
  // Purpose: a kit line, a kindred's starting items and a pick-many member that resolve only in another pack of the stack
  // pass (counted, not named), and a reference found in no pack of the stack is named with where it sits.
  it('passes what resolves only across the stack and names what resolves nowhere', () => {
    const { across, missing } = stackReferences([setting(), zine(), overlay()]);
    expect(across).toEqual([
      'Invented mire zine (#306) → Invented fen setting (#306): 1',
      'Invented bog overlay (#306) → Invented fen setting (#306): 1',
      'Invented bog overlay (#306) → Invented mire zine (#306): 1',
    ]);
    expect(missing).toEqual([
      'Invented mire zine (#306), startingKits: "stalker-kit", line 3: names "lost-lantern", which is an item in no pack of this stack.',
      'Invented bog overlay (#306), races: "mire-kin": startingItems: names "lost-lantern", which is an item in no pack of this stack.',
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
});
