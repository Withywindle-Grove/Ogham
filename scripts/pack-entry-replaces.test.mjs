// pack:check on an entry's `replaces` (F4, sp-16; spec supplement-format, ticket #305, story 19): a clean rename passes;
// an old id still present, the entry's own id, or an id two entries both claim is an error, so the exit code is 1.
// Invented names.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const check = (races) => {
  const dir = mkdtempSync(join(tmpdir(), 'replaces-'));
  try {
    const file = join(dir, 'fen.pack.json');
    writeFileSync(file, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen rules', kind: 'setting', id: 'fen-rules' }, races }));
    return spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), file], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('pack:check on an entry renamed with replaces', () => {
  // Purpose: a clean rename ("Ash-kin" to "Ash-born") is no error.
  it('passes a clean rename', () => {
    const run = check([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }]);
    expect(run.stdout).not.toContain('replaces');
    expect(run.status).toBe(0);
  });

  // Purpose: a replaces naming an id still present is an error.
  it('errs on an id still present', () => {
    const run = check([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }, { id: 'ash-kin', name: 'Ash-kin' }]);
    expect(run.stdout).toContain('races: "ash-born": replaces names "ash-kin", which is still in this pack');
    expect(run.status).toBe(1);
  });

  // Purpose: a replaces naming the entry's own id is an error.
  it("errs on the entry's own id", () => {
    const run = check([{ id: 'ash-born', name: 'Ash-born', replaces: ['ash-born'] }]);
    expect(run.stdout).toContain('races: "ash-born": replaces names its own id');
    expect(run.status).toBe(1);
  });

  // Purpose: an old id two entries both claim is an error naming both.
  it('errs on an id two entries claim', () => {
    const run = check([
      { id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] },
      { id: 'ember-folk', name: 'Ember folk', replaces: ['ash-kin'] },
    ]);
    expect(run.stdout).toContain('races: "ash-kin" is claimed by both "ash-born" and "ember-folk" in replaces');
    expect(run.status).toBe(1);
  });
});

const checkGroups = (groups) => {
  const dir = mkdtempSync(join(tmpdir(), 'replaces-groups-'));
  try {
    const file = join(dir, 'fen.pack.json');
    writeFileSync(file, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen rules', kind: 'setting', id: 'fen-rules' }, groups, races: [{ id: 'ash-born', name: 'Ash-born' }] }));
    return spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), file], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("pack:check on a group's replaces (07: a group may carry it the same way; review finding 4)", () => {
  // Purpose: a group's own id, an id still in the pack, an id two groups claim and a replaces that isn't a list are
  // errors, as on an entry; a clean rename is none.
  it('refuses what it refuses on an entry', () => {
    expect(checkGroups([{ id: 'reed-guilds', name: 'Reed guilds', replaces: ['reed-clans'] }]).status).toBe(0);
    const run = checkGroups([
      { id: 'reed-guilds', name: 'Reed guilds', replaces: ['reed-guilds', 'mire-folk'] },
      { id: 'mire-folk', name: 'Mire folk', replaces: ['old-ways'] },
      { id: 'fen-ways', name: 'Fen ways', replaces: ['old-ways'] },
      { id: 'stilt-houses', name: 'Stilt houses', replaces: 'stilt-homes' },
    ]);
    expect(run.stdout).toContain('groups: "reed-guilds": replaces names its own id');
    expect(run.stdout).toContain('groups: "reed-guilds": replaces names "mire-folk", which is still in this pack');
    expect(run.stdout).toContain('groups: "old-ways" is claimed by both "mire-folk" and "fen-ways" in replaces');
    expect(run.stdout).toContain('groups: "stilt-houses": replaces should be a list of old ids');
    expect(run.status).toBe(1);
  });
});
