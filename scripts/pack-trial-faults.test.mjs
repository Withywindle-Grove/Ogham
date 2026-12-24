// Tests for the planted faults that measure a reviewer (spec pack-creator-test-book, TB6; Testing Decisions, test 14;
// #1939): each one changes the right packs, and no scripted check finds it. The Python tools run on the standard
// library, so no package is needed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FAULTS, faultyPacks } from './pack-trial-faults.mjs';
import { KEY_DIR, UNITS_FILE, skillTool } from './pack-trial-key.mjs';

const clean = faultyPacks([]);
const { pageText } = JSON.parse(readFileSync(UNITS_FILE, 'utf8'));
/** The printed pages of each pack. */
const PAGES = { 'mire-rules': [1, 5], 'sunken-mill': [6, 16] };

let folder;
let cleanSays;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'pack-trial-faults-'));
  cleanSays = scriptsSay(clean);
}, 30_000);
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/**
 * All that the scripted checks say of the packs, a line each: the pack checker, the skill's adventure checker, the
 * scorecard with its triage, and the text check. The scorecard's own count of how many texts it read is left out: it
 * is no finding, and a text more or less changes it.
 */
function scriptsSay(packs) {
  const path = (name) => join(folder, name);
  const files = Object.entries(packs).map(([id, pack]) => {
    writeFileSync(path(`${id}.json`), JSON.stringify(pack));
    return path(`${id}.json`);
  });
  const checker = spawnSync(process.execPath, ['scripts/check-pack.mjs', '--stack', ...files], { encoding: 'utf8' });
  const said = [`the pack checker ended with ${checker.status}`, ...`${checker.stdout}${checker.stderr}`.split('\n')];
  try {
    said.push(...skillTool('check_adventure.py', path('sunken-mill.json'), '--other-pack', path('mire-rules.json')).split('\n'));
  } catch {
    said.push("the skill's adventure checker found an error"); // It ends with an error code when a link leads nowhere.
  }
  for (const [id, [from, to]] of Object.entries(PAGES)) {
    skillTool('map_units.py', UNITS_FILE, path(`${id}.json`), '--out', path('map.json'));
    said.push(...skillTool('score.py', path('map.json'), '--triage', join(KEY_DIR, `${id}.triage.json`), '--out', path('score.md')).split('\n'));
    said.push(...readFileSync(path('score.md'), 'utf8').split('\n').filter((line) => line.startsWith('- Pack-side big misses')));
    writeFileSync(path('book.txt'), Object.entries(pageText).filter(([page]) => page >= from && page <= to).map(([, text]) => text).join('\n'));
    skillTool('text_fidelity.py', path(`${id}.json`), path('book.txt'), '--list', path('text.json'));
    said.push(...JSON.parse(readFileSync(path('text.json'), 'utf8')).map((miss) => `not the book's words: ${id} ${miss.path}`));
  }
  return said;
}

describe('the planted faults', () => {
  // Purpose: the reviewer's share is counted out of 12, and each fault is told apart by its name.
  it('are 12, each with a page of the book and a reason', () => {
    expect(new Set(FAULTS.map(({ name }) => name)).size).toBe(12);
    expect(FAULTS.filter(({ page, why, changes }) => !(page >= 1 && page <= 16) || !why || changes.length === 0)).toEqual([]);
  });

  // Purpose: a fault that changes nothing would be counted as one the reviewer missed.
  it.each(FAULTS.map((fault) => [fault.name, fault]))('changes the packs: %s', (_, fault) => {
    expect(faultyPacks([fault])).not.toEqual(clean);
  });

  // Purpose: the faults follow the right packs, so one whose right value is no longer there stops the script and never
  // writes over what took its place.
  it('stop when the right packs have changed under them', () => {
    const [{ at }] = FAULTS[0].changes;
    expect(() => faultyPacks([{ changes: [{ at, was: 'another row', to: 'x' }] }])).toThrow('the right packs no longer say "another row"');
    expect(() => faultyPacks([{ changes: [{ at: 'locations/mill-99.name', was: null, to: 'x' }] }])).toThrow('names 0 things');
  });
});

describe('the scripted checks', () => {
  // Purpose: the faults measure the reviewer and not the scripts, so a fault that a script finds has no place here.
  it.each([...FAULTS.map((fault) => [fault.name, [fault]]), ['all of them together', FAULTS]])('do not find: %s', (name, faults) => {
    const more = scriptsSay(faultyPacks(faults)).filter((line) => !cleanSays.includes(line));
    expect(more, `A script now finds "${name}". Move that fault out of faults.json and put another in.`).toEqual([]);
  }, 30_000);

  // Purpose: the test above can fail: a fault that the checkers know does show in what they say.
  it('do find a link that leads nowhere', () => {
    const packs = structuredClone(clean);
    packs['sunken-mill'].npcs[0].locationId = 'mill-99';
    expect(scriptsSay(packs).filter((line) => !cleanSays.includes(line))).toContain("the skill's adventure checker found an error");
  }, 30_000);
});
