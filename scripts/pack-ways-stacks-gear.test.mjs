// PF3 and PF4 of spec pack-format-for-the-scene (#1560; G-308, G-309, G-310): the pack checker's notes on ways on by
// mode, stacks and a person's gear, run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json
// (the test seam, pfs-1). Its route sl-ladder and the arrival's first two treasure lines are written right; the route
// sl-hatch, the next two lines and Wren (gear on the stat block, nothing held) are each written wrong. Every name is
// invented. Only this row's notes are counted, so another row's notes on the same pack never break these tests.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { waysStacksGearNotes } from './pack-ways-stacks-gear.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
const HATCH = 'routes: "sl-hatch": travel';
const TREASURE = 'locations: "sl-arrival": treasure';

describe('the checker on the test pack', () => {
  // Purpose: pack:check prints one note for each wrong way, treasure line and person of the test pack, none for those
  // written right, and the exit code stays 0.
  it('notes each wrong way, stack and person, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    const notes = [
      `${HATCH}, way 3: mode "dungeon" is also way 2's; the app reads the first for that mode.`,
      `${HATCH}, way 4: mode "underwater" isn't one of dungeon, wilderness, waterborne; the app reads the way as for no mode in particular.`,
      `${HATCH}: some ways have a mode and some don't; in a mode no way names, the app reads the first way with none.`,
      `${TREASURE} line 3 ("Four reed baskets") starts with a count and has no qty, so the hoard hands out 1; give it "qty" (one line per kind).`,
      `${TREASURE} line 4 ("2 clay jugs and 5 tallow stubs") joins two counted things; write one line per kind, each with its qty.`,
      'npcs: "sl-npc-wren" has a box in a place\'s book text and holds nothing, but the stat block "sl-wren-stats" names gear (Gear); look whether that gear belongs in "holds", one line per kind.',
    ];
    for (const note of notes) expect(result.stdout).toContain(note);
    expect(result.stdout).not.toContain('routes: "sl-ladder"');
    expect(result.stdout).not.toContain('routes: "sl-gap"');
    expect(result.stdout).not.toContain(`${TREASURE} line 1 `);
    expect(result.stdout).not.toContain(`${TREASURE} line 2 `);
    expect(waysStacksGearNotes(pack())).toEqual(notes);
  });
});

describe('a person\'s gear', () => {
  // Purpose: the gear note goes once the person holds something, and never comes for a stat block that names no gear
  // or a person with no box in a place's book text.
  it('notes only a boxed person with gear on the stat block and nothing held', () => {
    const gear = (file) => waysStacksGearNotes(file).filter((n) => n.startsWith('npcs:'));
    const held = pack();
    held.npcs[0].holds = [{ itemId: 'sl-tin-whistle' }];
    expect(gear(held)).toEqual([]);
    const plain = pack();
    plain.statBlocks[1].fields = { Armour: '9' };
    expect(gear(plain)).toEqual([]);
    const unboxed = pack();
    unboxed.npcs.push({ id: 'sl-npc-heron', name: 'Heron keeper', statBlockId: 'sl-wren-stats' });
    expect(gear(unboxed)).toHaveLength(1);
  });
});

describe('treasure lines', () => {
  // Purpose: a single thing, a line with its qty or units, and a coin line are never noted; a count in words or
  // figures, or two counts joined by a comma or "and", are.
  it('notes counts only where a stack is likely', () => {
    const lines = (treasure) => waysStacksGearNotes({ locations: [{ id: 'sl-x', treasure }] });
    expect(lines([{ text: 'One sword' }, { text: '1 sword' }, { text: 'A sword' }, { text: 'Swords', qty: 4 }, { text: 'Arrows', units: 20 }])).toEqual([]);
    expect(lines([{ text: '120 herons', coins: { heron: 120 } }, { text: '120 herons and 30 crowns', coins: { heron: 120, crown: 30 } }])).toEqual([]);
    expect(lines([{ text: '12 arrows' }, { text: 'A dozen nails' }, { text: 'Twelve arrows' }])).toHaveLength(3);
    expect(lines([{ text: '4 swords', qty: 4 }, { text: 'Four swords', units: 4 }])).toEqual([]);
    expect(lines([{ text: 'three cups, two bowls', qty: 1 }])).toEqual(['locations: "sl-x": treasure line 1 ("three cups, two bowls") joins two counted things; write one line per kind, each with its qty.']);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: no existing fixture gets a PF3 or PF4 note, so old packs still pass unchanged.
  it('give no new note', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) expect(waysStacksGearNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'))), name).toEqual([]);
  });
});
