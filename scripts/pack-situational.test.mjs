// npm run pack:check's notes on pursuit in parts and a stat block figure that depends on the situation (spec
// setting-format, A-D5, A-D6, A-D17; rulings lb-23 C-F4, C-F6). Every name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encounterNotes } from './pack-encounters.mjs';

const check = (pack) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-situational-'));
  try {
    const file = join(dir, 'pack.json');
    writeFileSync(file, JSON.stringify(pack));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    return { out: run.stdout, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const pursuit = (parts) => ({ rulesSets: [{ id: 'fen-rules', pursuit: { note: 'The fleeing side rolls first.', parts } }] });
const lurker = (fields, variants) => ({ statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', fields, ...(variants ? { variants } : {}) }] });

describe('pack:check on pursuit in parts', () => {
  // Purpose: parts written as 07 says (a heading and its words each) draw no note, and parts is no longer "isn't read".
  it('says nothing about well-written parts', () => {
    expect(encounterNotes(pursuit([
      { heading: 'In the reeds', text: 'Pursuers lose the trail on a 1 in 6.' },
      { heading: 'On open water', text: 'The faster boat closes each round.' },
    ]))).toEqual([]);
  });

  // Purpose: a part with no words is named (the app leaves it out), and parts that are not a list say the shape.
  it('notes a part with no text, and parts that are not a list', () => {
    expect(encounterNotes(pursuit([{ heading: 'In the reeds' }, { text: 'Words.' }, 'loose']))).toEqual([
      'rulesSets: "fen-rules": pursuit.parts, part "In the reeds" has no text; the app leaves it out.',
      'rulesSets: "fen-rules": pursuit.parts, part 3 has no text; the app leaves it out.',
    ]);
    expect(encounterNotes(pursuit('In the reeds…'))).toEqual(['rulesSets: "fen-rules": pursuit.parts should be a list of parts, like [{ "heading": "In the reeds", "text": "…" }].']);
  });
});

describe('pack:check on a figure that depends on the situation', () => {
  // Purpose: a figure with a number first (or words starting with one), and plain fields, draw no note.
  it('says nothing about a figure with its everyday number first', () => {
    expect(encounterNotes(lurker({
      Morale: { value: 7, when: [{ value: 10, when: 'in its lair' }, { value: 12, when: 'at night' }] },
      Speed: { value: '60 ft', when: [{ value: '120 ft', when: 'flying' }] },
      Armour: '6',
    }))).toEqual([]);
  });

  // Purpose: a figure with no number in its first value is named, on the block and on a variant.
  it('notes a figure with no number in its first value, a variant too', () => {
    const odd = { value: 'varies', when: [{ value: 10, when: 'in its lair' }] };
    expect(encounterNotes(lurker({ Morale: odd }, [{ name: 'Elder', fields: { Morale: odd } }]))).toEqual([
      'statBlocks: "bog-lurker": the field "Morale" has no number in its first value; write the everyday figure first, like { "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }.',
      'statBlocks: "bog-lurker", variant "Elder": the field "Morale" has no number in its first value; write the everyday figure first, like { "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }.',
    ]);
  });

  // Purpose: a figure with conditions but no everyday value, and one with its condition written as words, are each
  // named, so a pack writer can fix the shape the app can't read as a figure (review finding 3).
  it.fails('notes a figure with no value, and one with its condition as words', () => {
    expect(encounterNotes(lurker({ Morale: { when: [{ value: 10, when: 'in its lair' }] }, Speed: { value: 7, when: 'in its lair' } }))).toEqual([
      'statBlocks: "bog-lurker": the field "Morale" has conditions but no everyday value; write the everyday figure first, like { "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }.',
      'statBlocks: "bog-lurker": the field "Speed" has its "when" as words; write each condition as a list, like { "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }.',
    ]);
  });

  // Purpose: run end to end, both notes print and never change the exit code.
  it('prints both notes and exits 0', () => {
    const { out, code } = check({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' },
      rulesSets: [{ id: 'fen-rules', name: 'Fen rules', pursuit: { note: 'The fleeing side rolls first.', parts: [{ heading: 'In the reeds' }] } }],
      statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', fields: { Morale: { value: 'varies', when: [{ value: 10, when: 'in its lair' }] } } }],
    });
    expect(out).toContain('pursuit.parts, part "In the reeds" has no text; the app leaves it out.');
    expect(out).toContain('the field "Morale" has no number in its first value');
    expect(code).toBe(0);
  });
});
