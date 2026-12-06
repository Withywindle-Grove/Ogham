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
