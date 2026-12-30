// The pack checker's notes on the four optional marks of #1795 (spec scene-build; 07): a door's `stuck` (SB21, in
// scripts/pack-adventure-marks.mjs), a trap's `kind` (SB24, in pack-dungeon-turn.mjs), a sleep step's
// `newSpellsOnBadRest` (SB26, G-317, in pack-exploration.mjs; its `spellRisk` of #2426 is here too) and a class's `spellcasting.recoverMinutes` (SB26, G-318,
// in pack-format.mjs). The invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam,
// pfs-1) holds each one once, written right; the wrong ones are written here (a stuck door written wrong, in
// pack-adventure-marks.test.mjs). Every name is invented.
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
const MARKS = /\bstuck\b|: kind .* isn't one the app knows|newSpellsOnBadRest|recoverMinutes|spellRisk/;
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

  // Purpose (#2426): a sleep step's spellRisk with a night the app doesn't know, no night or no words is named; one or
  // both nights with the words are not.
  it('names a spellRisk without its nights or its words', () => {
    const pack = (spellRisk) => ({
      rulesSets: [{ id: 'fen', exploration: { modes: [{ id: 'roam', step: { value: 1, unit: 'day' }, camp: { procedure: [{ id: 'sleep', kind: 'roll', spellRisk }] } }] } }],
    });
    const text = 'Roll 1d8 for each spell you cast. On a 1 it fizzles.';
    for (const wrong of ['watch', null, { after: ['watch'] }, { after: [], text }, { after: 'watch', text }, { after: ['watch', 'rain'], text }, { after: ['watch'], text: '' }]) {
      const [note, ...more] = marksOf(pack(wrong));
      expect(note, JSON.stringify(wrong)).toMatch(/^rulesSets: "fen", mode "roam".*"sleep".*: spellRisk should be /);
      expect(more).toEqual([]);
    }
    for (const after of [['badRest'], ['watch'], ['badRest', 'watch']]) expect(marksOf(pack({ after, text }))).toEqual([]);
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
