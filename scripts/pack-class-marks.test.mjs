// A class's `creationMethodsOnly` mark in the pack checker (spec fixes-loop, FX7, #669; ruling fxb-5). Every pack,
// class and method is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { classMarkErrors, classMarkNotes } from './pack-class-marks.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(CHECKOUT, 'scripts', 'fixtures', 'm5b-creation.fixture.json');

/** A class entry as the pack reader gives it. */
const klass = (data) => ({ kind: 'class', packEntryId: 'marsh-chaplain', name: 'Marsh Chaplain', data: { id: 'marsh-chaplain', name: 'Marsh Chaplain', ...data } });

describe('the mark with no methods to keep to (a warning)', () => {
  // Purpose: a class marked true with creationMethods missing, empty or not a list earns the note, naming the class.
  it('notes a mark with no list, an empty list and a list that is not one', () => {
    for (const data of [{ creationMethodsOnly: true }, { creationMethodsOnly: true, creationMethods: [] }, { creationMethodsOnly: true, creationMethods: 'rolled' }]) {
      expect(classMarkNotes([klass(data)])).toEqual([
        'classes: "marsh-chaplain" (Marsh Chaplain): creationMethodsOnly is true but creationMethods names no method, so the mark does nothing: every method offers the class. List the methods that offer it, or drop the mark (07, Creation methods).',
      ]);
      expect(classMarkErrors([klass(data)])).toEqual([]);
    }
  });

  // Purpose: the mark beside a list, false, and no mark earn no note; nor does another kind of entry with the field.
  it('says nothing of a mark beside a list, of false, or of no mark', () => {
    for (const data of [{ creationMethodsOnly: true, creationMethods: ['rolled'] }, { creationMethodsOnly: false }, { creationMethods: [] }, {}]) {
      expect(classMarkNotes([klass(data)])).toEqual([]);
      expect(classMarkErrors([klass(data)])).toEqual([]);
    }
    const race = { kind: 'race', packEntryId: 'bog-folk', name: 'Bog folk', data: { creationMethodsOnly: 'yes' } };
    expect(classMarkNotes([race])).toEqual([]);
    expect(classMarkErrors([race])).toEqual([]);
  });
});

describe('a mark that is not true or false (an error)', () => {
  // Purpose: "true", 1 and null are not the mark: each earns the error, naming the class, and no warning.
  it('faults a mark written as text, a number or null', () => {
    for (const mark of ['true', 1, null]) {
      const data = { creationMethodsOnly: mark, creationMethods: ['rolled'] };
      expect(classMarkErrors([klass(data)])).toEqual([
        'classes: "marsh-chaplain" (Marsh Chaplain): creationMethodsOnly should be true or false; the app reads only true, so this one counts as no mark (07, Creation methods).',
      ]);
      expect(classMarkNotes([klass(data)])).toEqual([]);
    }
  });

  // Purpose: odd input never throws.
  it('reads nothing from no entries or broken ones', () => {
    expect(classMarkNotes(undefined)).toEqual([]);
    expect(classMarkErrors([null, { kind: 'class' }])).toEqual([]);
  });
});

describe('pack:check on a mark that a patch sets (#684)', () => {
  const WHO = '"marsh-chaplain" (Marsh Chaplain)';
  const patch = (change, extra = {}) => ({ byOption: 'fen=on', match: { kind: 'class', ids: ['marsh-chaplain'] }, change, ...extra });
  const rules = (data = {}) => ({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' }, classes: [{ id: 'marsh-chaplain', name: 'Marsh Chaplain', ...data }] });
  const withPatches = (file, ...patches) => ({ ...file, options: [{ id: 'fen', name: 'Fen', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }], patches });
  const supplement = (...patches) => withPatches({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-more', name: 'Fen more', kind: 'rules', requires: [{ packId: 'fen-rules', minVersion: '0' }] } }, ...patches);
  /** The lines of the command's output on the mark, and its exit code. */
  const check = (...files) => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-class-marks-'));
    try {
      const paths = files.map((file, i) => join(dir, `${i}-${file.meta.id}.pack.json`));
      files.forEach((file, i) => writeFileSync(paths[i], JSON.stringify(file)));
      const { stdout, status } = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...paths], { cwd: CHECKOUT, encoding: 'utf8' });
      return { lines: stdout.split('\n').filter((line) => /creationMethodsOnly (is|should)/.test(line)), status };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  // Purpose: a patch that sets the mark to words is an error with exit code 1, naming the patch, the class and the value.
  it('faults a value that is not true or false', () => {
    const { lines, status } = check(withPatches(rules({ creationMethods: ['rolled'] }), patch({ creationMethodsOnly: 'yes' })));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('patches #1, on class "marsh-chaplain": creationMethodsOnly is "yes" and should be true or false');
    expect(status).toBe(1);
  }, 30000);

  // Purpose: a patch that marks a class with no method list, and one that empties a marked class's list, leave a mark
  // that does nothing: a note each, with exit code 0.
  it('notes a mark that a patch leaves with no method', () => {
    for (const [data, change] of [[{}, { creationMethodsOnly: true }], [{ creationMethods: ['rolled'], creationMethodsOnly: true }, { creationMethods: [] }]]) {
      const { lines, status } = check(withPatches(rules(data), patch(change)));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(`patches #1, on class ${WHO}: with this patch, creationMethodsOnly is true but creationMethods names no method`);
      expect(status).toBe(0);
    }
  }, 30000);

  // Purpose: a patch never gives a list to a class that has none (07, Patches in detail), so a mark and a list set by one
  // patch on such a class are still a mark that does nothing, and the note says why.
  it('notes a list the app will not add', () => {
    const { lines } = check(withPatches(rules(), patch({ creationMethodsOnly: true, creationMethods: ['rolled'] })));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("A patch can change a class's list, but not give one to a class that has none.");
  }, 30000);

  // Purpose: a mark beside a list earns nothing, whether the list is the class's, or an empty one that the same patch or
  // another patch of the same choice fills; nor does false, or null, which takes the field off.
  it('is quiet for a mark that works, for false and for null', () => {
    const listed = { creationMethods: ['rolled'] };
    const empty = { creationMethods: [] };
    for (const file of [
      withPatches(rules(listed), patch({ creationMethodsOnly: true })),
      withPatches(rules(empty), patch({ creationMethodsOnly: true, ...listed })),
      withPatches(rules(empty), patch({ creationMethodsOnly: true }), patch(listed)),
      withPatches(rules(), patch({ creationMethodsOnly: false })),
      withPatches(rules({ ...listed, creationMethodsOnly: true }), patch({ creationMethodsOnly: null })),
    ]) expect(check(file)).toEqual({ lines: [], status: 0 });
  }, 60000);

  // Purpose: the class is read as the campaign's choice leaves it: its own `byOption` first, then every patch that the
  // same choice switches on, also one whose `byOption` names more choices.
  it("counts a list from the class's own byOption and from a patch of several choices", () => {
    const listed = { creationMethods: ['rolled'] };
    const mark = patch({ creationMethodsOnly: true });
    expect(check(withPatches(rules({ creationMethods: [], byOption: { 'fen=on': listed } }), mark)).lines).toEqual([]);
    expect(check(withPatches(rules({ creationMethods: [] }), mark, patch(listed, { byOption: 'fen=on,fen=off' }))).lines).toEqual([]);
    expect(check(withPatches(rules({ creationMethods: [], byOption: { 'fen=off': listed } }), mark)).lines).toHaveLength(1);
  }, 60000);

  // Purpose: a patch whose `byOption` is missing or not in words is never applied, so its bad value is no error here.
  it('leaves a patch the app never applies', () => {
    for (const byOption of [undefined, ['fen=on']]) {
      expect(check(withPatches(rules({ creationMethods: ['rolled'] }), patch({ creationMethodsOnly: 'yes' }, { byOption })))).toEqual({ lines: [], status: 0 });
    }
  }, 30000);

  // Purpose: a list set under another choice does not help this one, since the two are never on together.
  it('does not count a list that another choice sets', () => {
    const { lines } = check(withPatches(rules({ creationMethods: [] }), patch({ creationMethodsOnly: true }), patch({ creationMethods: ['rolled'] }, { byOption: 'fen=off' })));
    expect(lines).toHaveLength(1);
  }, 30000);

  // Purpose: when the class is in a required pack, one file alone names the pack to add; both files together give the
  // real answer, once.
  it('names the required pack alone, and reads the class with both files', () => {
    const more = supplement(patch({ creationMethodsOnly: true }));
    const alone = check(more);
    expect(alone.lines).toHaveLength(1);
    expect(alone.lines[0]).toContain('patches #1: creationMethodsOnly is true on class "marsh-chaplain", which isn\'t in this file');
    expect(alone.lines[0]).toContain('check this file together with the pack it requires ("fen-rules")');
    const both = check(rules(), more);
    expect(both.lines).toHaveLength(1);
    expect(both.lines[0]).toContain(`on class ${WHO}: with this patch, creationMethodsOnly is true but creationMethods names no method`);
    expect(check(rules({ creationMethods: ['rolled'] }), more).lines).toEqual([]);
  }, 60000);
});

describe('pack:check on the mark', () => {
  const pack = (classes) => ({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-chaplains', name: 'Fen chaplains', kind: 'rules' }, classes });
  const run = (path) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), path], { cwd: CHECKOUT, encoding: 'utf8' });

  // Purpose: the command prints the warning among the Format notes and keeps the exit code; it prints the error among
  // the Errors and the exit code is 1; the shared creation fixture, which carries no mark, earns neither.
  it('prints the warning with exit code 0, the error with exit code 1, and nothing for the fixture', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-class-marks-'));
    try {
      const warned = join(dir, 'warned.pack.json');
      const faulted = join(dir, 'faulted.pack.json');
      writeFileSync(warned, JSON.stringify(pack([{ id: 'marsh-chaplain', name: 'Marsh Chaplain', creationMethodsOnly: true }])));
      writeFileSync(faulted, JSON.stringify(pack([{ id: 'marsh-chaplain', name: 'Marsh Chaplain', creationMethods: ['rolled'], creationMethodsOnly: 'true' }])));
      const warning = run(warned);
      expect(warning.stdout).toMatch(/Format notes \(\d+\):[\s\S]*classes: "marsh-chaplain" \(Marsh Chaplain\): creationMethodsOnly is true but creationMethods names no method/);
      expect(warning.stdout).not.toContain('creationMethodsOnly should be true or false');
      expect(warning.status).toBe(0);
      const error = run(faulted);
      expect(error.stdout).toMatch(/Errors \(\d+\):[\s\S]*classes: "marsh-chaplain" \(Marsh Chaplain\): creationMethodsOnly should be true or false/);
      expect(error.status).toBe(1);
      expect(JSON.parse(readFileSync(FIXTURE, 'utf8')).classes.some((c) => 'creationMethodsOnly' in c)).toBe(false);
      expect(run(FIXTURE).stdout).not.toContain('creationMethodsOnly');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
