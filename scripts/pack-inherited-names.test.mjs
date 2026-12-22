// The pack checker on names every object inherits (`constructor`, `prototype`, `__proto__`; #1599): it reads through the
// app's own reader, so it says what the import preview says. Invented content only (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORBIDDEN_STEPS as NAMES } from '../src/modules/library/patchPath.ts';
import { equipmentNotes } from './pack-equipment.mjs';

/** Runs the checker on a pack whose text is written by hand, since an object literal can't hold an own "__proto__". */
const check = (parts) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-inherited-names-'));
  const path = join(dir, 'fen.json');
  writeFileSync(path, `{ "format": "tabletop-pack", "formatVersion": 2, "meta": { "id": "fen-rules", "name": "Fen rules", "kind": "setting" }, ${parts} }`);
  try {
    return spawnSync(process.execPath, ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const times = (text, words) => text.split(words).length - 1;

describe('the pack checker on inherited names', () => {
  // Purpose: at the top level each name is an unknown part, said once, and the check passes as it does for any unknown part.
  it('names each as an unknown part at the top level', () => {
    const run = check(`"items": [{ "id": "lamp", "name": "Lamp" }], ${NAMES.map((n) => `"${n}": [{ "id": "bog-lurker" }]`).join(', ')}`);
    for (const name of NAMES) expect(times(run.stdout, `"${name}" isn't a part`)).toBe(1);
    expect(run.stdout).toContain('1 entries:');
    expect(run.status).toBe(0);
  });

  // Purpose: treasure in a category called "constructor", which the rules set's weights don't name, gets the checker's note,
  // since the app doesn't count it as treasure.
  it('notes placed treasure in a category named "constructor" that has no weight', () => {
    const rulesSets = [{ id: 'fen', encumbrance: { treasureWeights: { gem: 1 } } }];
    const items = [{ id: 'heron-idol', name: 'Heron idol', category: 'constructor' }];
    const locations = [{ id: 'hut', name: 'Sunken hut', treasure: [{ itemId: 'heron-idol' }] }];
    expect(equipmentNotes({ rulesSets, items, locations }).join('\n')).toContain('treasureWeights has no "constructor"');
  });

  // Purpose: inside an entry each name gives the same words, once, and the check passes.
  it('names each once when it is inside an entry', () => {
    const odd = NAMES.map((n) => `"${n}": { "hp": 9 }`).join(', ');
    const run = check(`"items": [{ "id": "lamp", "name": "Lamp", ${odd}, "fields": { "Glow": "dim", ${odd} } }]`);
    for (const name of NAMES) expect(times(run.stdout, `"${name}" isn't a part`)).toBe(1);
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
  });
});
