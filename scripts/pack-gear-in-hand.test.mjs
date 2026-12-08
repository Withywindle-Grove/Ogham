// Gear in hand (pp-5; ticket #621; spec player-pack-loop, seam 2): the pack checker run on the same invented setting the
// Player screen's tests read. Gear filed as gear with a weapon block (a torch, lamp oil) is the pack's way of saying it
// can be swung or thrown, and the app reads its category to know it isn't a weapon (pp-22), so the checker gives it no
// note; a magic twin with its base gets none either. Every name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Runs the checker on one pack file in a fresh folder. */
const check = (pack) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-gear-'));
  try {
    writeFileSync(join(dir, 'fen.pack.json'), JSON.stringify(pack));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', dir], { encoding: 'utf8' });
    return { out: `${run.stdout}${run.stderr}`, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const fen = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-gear', name: 'Fen gear' },
  // Each quality has its words (FX2-8), so the checker's only business here is the gear.
  rulesSets: [{ id: 'fen-gear-rules', name: 'Fen gear rules', itemQualities: ['Melee', 'Missile', 'Silver'].map((name) => ({ name, text: 'Invented words.' })) }],
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', weaponsAllowed: { mode: 'list', ids: ['knife'] } }],
  items: [
    { id: 'knife', name: 'Knife', category: 'weapon', slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] },
    { id: 'pitch-torch', name: 'Pitch torch', category: 'gear', slot: 'hand', hands: 1, weapon: { damage: '1d4' }, weaponTags: ['Melee'] },
    { id: 'lamp-oil', name: 'Lamp oil', category: 'gear', slot: 'hand', hands: 1, weapon: { damage: '1d8' }, weaponTags: ['Missile'] },
    { id: 'moon-knife', name: 'Moon knife', category: 'magic-weapon', slot: 'hand', hands: 1, baseId: 'knife', weapon: { damage: '1d4' }, weaponTags: ['Melee', 'Silver'] },
  ],
};

describe('pack:check on gear filed as a weapon (pp-5)', () => {
  // Purpose: a torch and lamp oil carrying weapon blocks in the gear category, and a magic twin with its base, get no
  // note from the checker: none names them.
  it('notes nothing about the torch, the oil or the twin', () => {
    const { out } = check(fen);
    // The checker read the pack: it counts its entries (the items among them).
    expect(out).toMatch(/item: 4/);
    for (const name of ['pitch-torch', 'Pitch torch', 'lamp-oil', 'Lamp oil', 'moon-knife', 'Moon knife']) expect(out).not.toContain(name);
  });
});
