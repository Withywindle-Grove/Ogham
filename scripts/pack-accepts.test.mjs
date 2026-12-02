// Notes already ruled stay quiet: the side file `checker-accepts.json` beside a pack (spec setting-format A-D15,
// ruling A-F8; ⚑ A-6 ruled at sitting B: notes and warnings only, never an error). Every name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Runs the checker on one pack file in a fresh folder, with the side file beside it when `accepts` is given. */
const check = (pack, accepts) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-accepts-'));
  try {
    writeFileSync(join(dir, 'fen.pack.json'), JSON.stringify(pack));
    if (accepts !== undefined) writeFileSync(join(dir, 'checker-accepts.json'), typeof accepts === 'string' ? accepts : JSON.stringify(accepts));
    // The folder, as the Pack Creator names it: the side file is passed over as a pack file.
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', dir], { encoding: 'utf8' });
    return { out: run.stdout, err: run.stderr, code: run.status, files: readdirSync(dir) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** A setting with two toolkit parts no entry names: two notes. `extra` adds to the pack. */
const pack = (extra = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-setting', name: 'The fen', kind: 'setting' },
  parts: [
    { id: 'fen-rules', name: 'Fen rules', kind: 'rules' },
    { id: 'fen-lore', name: 'Fen lore', kind: 'toolkit' },
    { id: 'bog-tales', name: 'Bog tales', kind: 'toolkit' },
  ],
  options: [{ id: 'fen-fog', name: 'Fen fog', part: 'fen-rules', choices: [{ id: 'on' }, { id: 'off' }] }],
  ...extra,
});
const FEN_LORE = 'parts: "Fen lore" is named by no entry';
const BOG_TALES = 'parts: "Bog tales" is named by no entry';

describe('pack:check with checker-accepts.json', () => {
  // Purpose: without the side file the run is as it was: both notes printed, no word of accepting, exit 0.
  it('changes nothing without the side file', () => {
    const { out, code } = check(pack());
    expect(out).toContain(FEN_LORE);
    expect(out).toContain(BOG_TALES);
    expect(out).not.toContain('accepted');
    expect(out).not.toContain('checker-accepts.json');
    expect(code).toBe(0);
  });

  // Purpose: two lines matching two notes fold both, and the run ends "2 notes accepted (checker-accepts.json)".
  it('folds two accepted notes into one count line at the end', () => {
    const { out, code, files } = check(pack(), [
      { note: FEN_LORE, entry: 'fen-lore', ruling: 'lb-14' },
      { note: BOG_TALES, entry: 'bog-tales', ruling: 'lb-14' },
    ]);
    expect(files).toContain('checker-accepts.json');
    expect(out).not.toContain(FEN_LORE);
    expect(out).not.toContain(BOG_TALES);
    expect(out.trimEnd().endsWith('2 notes accepted (checker-accepts.json)')).toBe(true);
    expect(code).toBe(0);
  });

  // Purpose: a line matching no note is itself a note ("accepted note no longer appears"), and the exit code stays.
  it('notes a line that no longer matches anything', () => {
    const { out, code } = check(pack(), [
      { note: FEN_LORE, entry: 'fen-lore', ruling: 'lb-14' },
      { note: 'parts: "Reed songs" is named by no entry', entry: 'reed-songs', ruling: 'lb-14' },
    ]);
    expect(out).not.toContain(FEN_LORE);
    expect(out).toContain(BOG_TALES);
    expect(out).toContain('accepted note no longer appears: "parts: "Reed songs" is named by no entry" (reed-songs, lb-14)');
    expect(out.trimEnd().endsWith('1 note accepted (checker-accepts.json)')).toBe(true);
    expect(code).toBe(0);
  });

  // Purpose: an error is never accepted (⚑ A-6): a line naming one leaves it printed, the exit code 1, and says so.
  it('never folds an error', () => {
    const broken = pack({ locations: [{ id: 'fen-hut', name: 'Fen hut', part: 'fen-rules', procedure: { steps: 'wade' } }] });
    const plain = check(broken);
    const error = plain.out.split('\n').find((line) => line.startsWith('  - ') && plain.out.indexOf(line) > plain.out.indexOf('\nErrors ('));
    expect(error, 'the fixture has an error').toBeDefined();
    const start = error.slice(4, 40);
    const { out, code } = check(broken, [{ note: start, entry: 'fen-hut', ruling: 'lb-14' }]);
    expect(out).toContain(error);
    expect(out).toContain(`accepted note matches only an error, which is never accepted: "${start}" (fen-hut, lb-14)`);
    expect(out.trimEnd().endsWith('0 notes accepted (checker-accepts.json)')).toBe(true);
    expect(code).toBe(1);
  });

  // Purpose: an "Error: …" line printed among the format notes is never folded either, even by a line naming its words.
  it('never folds an error among the format notes', () => {
    const broken = pack({ locations: [{ id: 'reed-ford', name: 'Reed ford', part: 'fen-rules', encounterCheck: { name: '' } }] });
    const error = 'Error: locations: "reed-ford": encounterCheck.name should be words';
    expect(check(broken).out, 'the fixture has the error among its format notes').toContain(`  - ${error}`);
    const { out, code } = check(broken, [{ note: error, entry: 'reed-ford', ruling: 'lb-14' }]);
    expect(out).toContain(`  - ${error}`);
    expect(out).toContain(`accepted note matches only an error, which is never accepted: "${error}" (reed-ford, lb-14)`);
    expect(out.trimEnd().endsWith('0 notes accepted (checker-accepts.json)')).toBe(true);
    expect(code).toBe(1);
  });

  // Purpose: a side file that can't be used is a note, never a failure, and accepts nothing.
  it('notes a side file it cannot read, exit 0', () => {
    const unreadable = check(pack(), '{ not json');
    expect(unreadable.out).toContain("checker-accepts.json can't be read");
    expect(unreadable.out).toContain(FEN_LORE);
    expect(unreadable.code).toBe(0);
    const missingRuling = check(pack(), [{ note: FEN_LORE, entry: 'fen-lore' }]);
    expect(missingRuling.out).toContain('line 1: needs its note, entry and ruling, so it accepts nothing.');
    expect(missingRuling.out).toContain(FEN_LORE);
    expect(missingRuling.code).toBe(0);
  });
});
