// The pack checker's notes on small faults that passed with nothing said (scripts/pack-quiet-parts.mjs; #2094, #1289).
// Every pack is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PIN_KEY_LIMIT } from '../src/modules/characters/playState.ts';
import { quietPartNotes } from './pack-quiet-parts.mjs';

const table = (rows, extra = {}) => ({ tables: [{ id: 'mire', name: 'Mire', die: 'd6', rows, ...extra }] });

describe('ranges that overlap', () => {
  // Purpose: a roll that two rows hold opens the first, so the pair is named; each later row is said once.
  it('names the two rows', () => {
    expect(quietPartNotes(table([{ min: 1, max: 3, result: 'Reeds' }, { min: 3, max: 6, result: 'Mud' }]))).toEqual(['tables: "mire": rows 1–3 and 3–6 overlap; a roll in both opens the first (07, tables: Row ranges).']);
    expect(quietPartNotes(table([{ min: 1, max: 6, result: 'a' }, { min: 1, max: 1, result: 'b' }, { min: 2, max: 2, result: 'c' }]))).toHaveLength(2);
  });

  // Purpose: rows that only touch, and a table with no die (a list to read, never rolled), earn nothing.
  it('is quiet for rows that touch, and for a table nobody rolls', () => {
    expect(quietPartNotes(table([{ min: 1, max: 3, result: 'a' }, { min: 4, max: 6, result: 'b' }]))).toEqual([]);
    expect(quietPartNotes(table([{ min: 1, max: 3, result: 'a' }, { min: 3, max: 6, result: 'b' }], { die: undefined }))).toEqual([]);
  });
});

describe('a common player action with no text', () => {
  const actions = (...playerActions) => ({ rulesSets: [{ id: 'fen-rules', name: 'Fen rules', exploration: { playerActions } }] });

  // Purpose: an action with no text, or an empty one, is named; words and blocks are quiet.
  it('names it', () => {
    const note = 'rulesSets: "fen-rules": player action "look" has no text, so the app has no rule to show for it (07, Common player actions).';
    for (const text of [undefined, null, '  ']) expect(quietPartNotes(actions({ id: 'look', name: 'Look', text }))).toEqual([note]);
    for (const text of ['Look.', { blocks: [{ p: 'Look.' }] }]) expect(quietPartNotes(actions({ id: 'look', name: 'Look', text }))).toEqual([]);
  });
});

describe('a part nothing reads', () => {
  // Purpose: `appendProperties` is counted once for each kind of entry, naming the first, not once an entry.
  it('counts appendProperties by kind of entry', () => {
    const holding = (id) => ({ id, name: id, appendProperties: ['x'] });
    expect(quietPartNotes({ spells: [{ id: 'glim', name: 'Glim' }, holding('glow'), holding('gleam')], items: [holding('rope')] })).toEqual([
      'spells: 2 with appendProperties (first "glow"), which nothing reads; put its words in a field of 07.',
      'items: 1 with appendProperties (first "rope"), which nothing reads; put its words in a field of 07.',
    ]);
  });
});

describe('a die in words players read', () => {
  const said = (at, die) => `${at} has the die "${die}" in its words, which players read; write what was found, and keep the roll in the GM's words.`;

  // Purpose: a treasure line's words, a table row's, and a hoard's name are read; a hoard's name on its lines and in its
  // own entry is said once.
  it("names a treasure line's, a table row's and a hoard's name", () => {
    expect(quietPartNotes({ locations: [{ id: 'quay', name: 'Quay', treasure: [{ text: '2d6 silver bits', hoard: 'Sack (d20)' }], hoards: [{ name: 'Sack (d20)' }] }] })).toEqual([said('locations: "quay": treasure 1', '2d6'), said('locations: "quay": hoard "Sack (d20)"', 'd20')]);
    expect(quietPartNotes(table([{ min: 1, max: 6, result: 'x', treasure: [{ text: 'A lamp' }, { text: 'Oil (3d10 hours)' }] }]))).toEqual([said('tables: "mire", row 1: treasure 2', '3d10')]);
  });

  // Purpose: a hoard's own `text` is the GM's, and letters around a "d" are no die.
  it("is quiet for the GM's words and for words that are no die", () => {
    expect(quietPartNotes({ locations: [{ id: 'quay', name: 'Quay', treasure: [{ text: 'A brand2dry cloak' }, { text: '20 old coins' }, { text: '3 d8-shaped stones' }], hoards: [{ name: 'Sack', text: 'Roll 2d6 for the bits.' }] }] })).toEqual([]);
  });
});

describe('an item and its power too long to pin (#1289)', () => {
  const item = (name, power, uses = { count: 1, per: 'day' }) => ({ items: [{ id: 'bell', name, abilities: [{ name: power, uses }] }] });

  // Purpose: only a power with counted uses can be pinned, at any level it gains them, so another long name is quiet.
  it('asks only about a power that can be pinned', () => {
    const long = 'b'.repeat(PIN_KEY_LIMIT);
    expect(quietPartNotes(item('Bell', long, null))).toEqual([]);
    expect(quietPartNotes(item('Bell', long, { byLevel: [{ level: 14, count: 1 }], per: 'day' }))).toHaveLength(1);
  });

  // Purpose: "<item>: <power>" is stored within the app's own limit, counted in bytes: at the limit it is quiet, one byte
  // over is named, and a letter of two bytes counts as two.
  it('counts bytes, as the app does', () => {
    const atLimit = 'b'.repeat(PIN_KEY_LIMIT - 'Bell: '.length);
    expect(quietPartNotes(item('Bell', atLimit))).toEqual([]);
    expect(quietPartNotes(item('Bell', `${atLimit}b`))).toEqual([`items: "bell", ability "${atLimit}b": the item's name and this name are too long together to pin (over ${PIN_KEY_LIMIT} bytes as "<item>: <power>"; a plain letter is one byte); shorten one.`]);
    expect(quietPartNotes(item('Bell', `${atLimit.slice(1)}é`))).toHaveLength(1);
  });
});

describe('npm run pack:check', () => {
  // Purpose: odd input never throws.
  it('reads nothing from odd input', () => {
    for (const odd of [null, [], 'x', { tables: [null], items: [{ abilities: 'x' }], rulesSets: [{ exploration: 3 }], locations: [3] }]) expect(quietPartNotes(odd)).toEqual([]);
  });

  // Purpose (#2094, point 2, said before this ticket and kept so): a kind no setting has, and an option the pack editor
  // would ask to mend, are said, once each, beside these notes, and all of them leave the exit code at 0. (A missing
  // picture: pack-pf6-pictures.test.mjs.)
  it('prints them among the Format notes with exit code 0, beside an unknown kind and an editor fault', () => {
    const file = {
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'fen', name: 'Fen', kind: 'adventure' },
      ...table([{ min: 1, max: 3, result: 'Reeds' }, { min: 3, max: 6, result: 'Mud' }]),
      statBlocks: [{ id: 'lurker', name: 'Bog lurker', hp: '1d8', kinds: ['blorbish'], fields: { AC: '6' } }],
      options: [{ id: 'tides', name: 'Tides', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
    };
    const dir = mkdtempSync(join(tmpdir(), 'pack-quiet-parts-'));
    try {
      const path = join(dir, 'fen.pack.json');
      writeFileSync(path, JSON.stringify(file));
      const { stdout, status } = spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), path], { encoding: 'utf8' });
      const count = (pattern) => stdout.split('\n').filter((line) => pattern.test(line)).length;
      expect(stdout).toMatch(/Format notes \(\d+\):[\s\S]*tables: "mire": rows 1–3 and 3–6 overlap/);
      expect(count(/blorbish/)).toBe(1);
      expect(stdout).toMatch(/The editor would ask for fixes before saving these \(1\):\n {2}- option "Tides": The default must be one of its choices\./);
      expect(status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
