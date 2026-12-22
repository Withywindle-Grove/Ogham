// The pack checker's notes on the four optional marks of #1795 (spec scene-build; 07): a door's `stuck` (SB21, in
// scripts/pack-adventure-marks.mjs), a trap's `kind` (SB24, in pack-dungeon-turn.mjs), a sleep step's
// `newSpellsOnBadRest` (SB26, G-317, in pack-exploration.mjs) and a class's `spellcasting.recoverMinutes` (SB26, G-318,
// in pack-format.mjs). The invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam,
// pfs-1) holds each one once, written right; the wrong ones are written here. Every name is invented.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { adventureMarkNotes } from './pack-adventure-marks.mjs';
import { formatNotes } from './pack-format.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const MARKS = /\bstuck\b|: kind .* isn't one the app knows|newSpellsOnBadRest|recoverMinutes/;
const marksOf = (file) => [...formatNotes(file), ...adventureMarkNotes(file)].filter((n) => MARKS.test(n));

describe('the checker on the test pack', () => {
  // Purpose: the test pack writes each of the four marks once, and pack:check says nothing of a mark written right.
  it('says nothing of the four marks written right, with exit code 0', () => {
    const text = readFileSync(FIXTURE, 'utf8');
    for (const mark of ['"stuck": true', '"kind": "room"', '"newSpellsOnBadRest": true', '"recoverMinutes": 45']) expect(text.split(mark), mark).toHaveLength(2);
    const result = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), FIXTURE], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout.split('\n').filter((line) => MARKS.test(line))).toEqual([]);
  });
});

describe('a mark written wrong', () => {
  // Purpose: a stuck that isn't true, one on a route that is no door, and one beside a lock are each named; a stuck door
  // and a stuck secret door are not.
  it('names a stuck door written wrong', () => {
    const route = (id, fields) => ({ id, from: 'a', to: 'b', travel: { value: 1, unit: 'turn' }, ...fields });
    const routes = [
      route('sm-door', { type: 'door', stuck: true }),
      route('sm-panel', { type: 'secret', stuck: true }),
      route('sm-word', { type: 'door', stuck: 'yes' }),
      route('sm-not', { type: 'door', stuck: false }),
      route('sm-road', { type: 'road', stuck: true }),
      route('sm-both', { type: 'door', stuck: true, locked: { note: 'Barred.' } }),
    ];
    expect(marksOf({ routes })).toEqual([
      'routes: "sm-word": stuck should be true (a door the book calls stuck) or left out; "yes" is read as not stuck.',
      'routes: "sm-not": stuck should be true (a door the book calls stuck) or left out; false is read as not stuck.',
      'routes: "sm-road": stuck is for a route of type "door" or "secret"; on any other it does nothing.',
      'routes: "sm-both": has both locked and stuck; keep one (the app reads the lock).',
    ]);
  });

  // Purpose: a trap's kind outside the two words is named, and that the trap then shows none; the two words, and a
  // hazard with no kind, earn no note.
  it('names an unknown kind of trap', () => {
    const hazards = [{ name: 'Sinking flagstone', kind: 'room' }, { name: 'Needle lock', kind: 'treasure' }, { name: 'Marsh gas' }, { name: 'Reed snare', kind: 'chest' }];
    expect(marksOf({ locations: [{ id: 'gate', name: 'Gate hall', hazards }] })).toEqual([
      'locations: "gate", hazard "Reed snare": kind "chest" isn\'t one the app knows (room, treasure); the trap shows no kind.',
    ]);
  });

  // Purpose: a sleep step's newSpellsOnBadRest that isn't true or false is named; true and false are not.
  it('names a newSpellsOnBadRest that is not true or false', () => {
    const pack = (newSpellsOnBadRest) => ({
      rulesSets: [{ id: 'fen', exploration: { modes: [{ id: 'roam', step: { value: 1, unit: 'day' }, camp: { procedure: [{ id: 'sleep', kind: 'roll', newSpellsOnBadRest }] } }] } }],
    });
    const [note, ...more] = marksOf(pack('sometimes'));
    expect(note).toMatch(/^rulesSets: "fen", mode "roam".*"sleep".*: newSpellsOnBadRest is true or false; it is read as false \(a bad night gives no new spells\)\.$/);
    expect(more).toEqual([]);
    for (const value of [true, false]) expect(marksOf(pack(value))).toEqual([]);
  });

  // Purpose: a class's recoverMinutes that isn't a whole number of 1 or more is named; a whole number is not.
  it('names a recoverMinutes that is not a whole number of minutes', () => {
    const pack = (recoverMinutes) => ({ classes: [{ id: 'reed-witch', name: 'Reed witch', spellcasting: { recover: 'restAndStudy', recoverMinutes } }] });
    for (const wrong of ['an hour', 0, 1.5, null]) {
      expect(marksOf(pack(wrong)), String(wrong)).toEqual(['classes: "reed-witch": spellcasting.recoverMinutes should be a whole number of minutes, 1 or more; it is read as no time.']);
    }
    expect(marksOf(pack(60))).toEqual([]);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: old packs pass as before: a pack with none of the marks gets no note from them.
  it('give no new note', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(marksOf(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});
