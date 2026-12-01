// npm run pack:check on a map's keys (F15, sp-16; docs/specs/supplement-format.md, the checker's new notes; #312).
// The importer reads the keys (src/modules/library/packMaps.ts) and the checker prints its notes. Notes only: the exit
// code stays. Invented packs only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** An invented adventure with one map and three keys, the third kept from players. */
const pack = (keys) => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'eel-weirs', name: 'The eel weirs', kind: 'adventure', code: 'ew' },
  locations: [{ id: 'ew-weirs', name: 'The eel weirs', type: 'site' }],
  images: [{ id: 'ew-map-weirs', file: 'maps/ew-weirs.webp', type: 'map', title: 'The eel weirs', alt: 'A river bend with three weirs', locationIds: ['ew-weirs'], keys }],
});
const KEYS = [
  { n: 1, x: 10, y: 20, label: 'The upper weir', players: true },
  { n: 2, x: 40, y: 55, label: 'The keeper’s hut', players: true },
  { n: 3, x: 70, y: 80, label: 'The drowned shrine', players: false },
];

const check = (file) => {
  const path = join(mkdtempSync(join(tmpdir(), 'pack-map-keys-')), 'weirs.pack.json');
  writeFileSync(path, JSON.stringify(file));
  return execFileSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
};

describe("pack:check on a map's keys", () => {
  // Purpose: a map whose keys each say whether players see them has nothing said about its keys.
  it('says nothing about keys written as the format says', () => {
    expect(check(pack(KEYS))).not.toMatch(/key \d/);
  });

  // Purpose: the checker notes a key with no `players`, and says it is read as the GM's.
  it('notes a key with no players', () => {
    const out = check(pack([KEYS[0], { n: 2, x: 40, y: 55, label: 'The keeper’s hut' }]));
    expect(out).toContain(`images: "ew-map-weirs", key 2 has no players (true or false), so it is read as the GM's. Write "players": true for a key players may see.`);
  });
});
