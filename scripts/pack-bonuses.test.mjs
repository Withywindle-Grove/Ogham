// npm run pack:check on `bonuses` (#2597): errors for an entry the app passes over and for a number said twice, notes for
// names the pack has nowhere. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bonusErrors, bonusNameNotes, bonusOwners } from './pack-bonuses.mjs';
import { formatNotes } from './pack-format.mjs';

const pack = (race, more = {}) => ({
  rulesSets: [{ id: 'fen-rules', abilities: [{ key: 'MUS', name: 'Muscle' }], saveCategories: [{ key: 'D', name: 'Doom' }] }],
  items: [{ id: 'eel-knife', name: 'Eel knife' }],
  races: [{ id: 'bog-folk', name: 'Bog folk', ...race }],
  ...more,
});

describe("pack:check on a pack's bonuses", () => {
  // Purpose: good bonuses on a kindred, a class, a trait and an ability pass with nothing said.
  it('says nothing of good bonuses', () => {
    const file = pack(
      { bonuses: [{ when: 'in bright light', attack: -1 }, { saves: { D: 2 } }, { with: ['eel-knife'], damage: 1 }] },
      { classes: [{ id: 'lantern-warden', abilities: [{ name: 'Steady hand', bonuses: [{ attack: 1 }] }] }], traitLists: [{ id: 'gifts', entries: [{ id: 'bark-hide', bonuses: [{ scores: { MUS: 1 }, when: 'at dusk' }] }] }] },
    );
    expect(bonusErrors(file)).toEqual([]);
    expect(bonusNameNotes(file)).toEqual([]);
    expect(bonusOwners(file)).toBe(3);
  });

  // Purpose: a situation with no words is an error on each owner, and the line says where it stands.
  it('refuses an empty when, and names the entry and the ability', () => {
    const empty = [{ attack: 1 }, { when: ' ', attack: 1 }];
    const file = pack({ bonuses: empty }, { classes: [{ id: 'lantern-warden', abilities: [{ name: 'Steady hand', bonuses: empty }] }], traitLists: [{ id: 'gifts', entries: [{ id: 'bark-hide', bonuses: empty }] }] });
    expect(bonusErrors(file)).toEqual([
      expect.stringMatching(/^classes: "lantern-warden": abilities "Steady hand": bonuses #2: when " " should be the situation/),
      expect.stringMatching(/^races: "bog-folk": bonuses #2: when/),
      expect.stringMatching(/^traitLists: "gifts", "bark-hide": bonuses #2: when/),
    ]);
    expect(bonusErrors(pack({ bonuses: { attack: 1 } }))).toEqual(['races: "bog-folk": bonuses should be a list; the app doesn\'t read it.']);
  });

  // Purpose: a save or a loyalty number in the older field and in `bonuses` would count twice, so it is an error; an
  // older field beside a different number is not.
  it('refuses one number in both forms, an ability’s too', () => {
    expect(bonusErrors(pack({ saveBonus: 1, bonuses: [{ saves: 1 }] }))).toEqual([expect.stringMatching(/^races: "bog-folk": has saveBonus and a bonuses entry with saves/)]);
    expect(bonusErrors(pack({ retainerLoyaltyBonus: 1, abilities: [{ name: 'Kind word', bonuses: [{ loyalty: 1 }] }] }))).toEqual([expect.stringMatching(/has retainerLoyaltyBonus and a bonuses entry with loyalty/)]);
    expect(bonusErrors(pack({ saveBonus: 1, acBonus: 1, bonuses: [{ loyalty: 1 }] }))).toEqual([]);
  });

  // Purpose: the checker looks wherever the app reads: a race's optional abilities; and it says a trait's ability with no
  // name, which the app does not read.
  it('checks optional abilities, and a trait’s ability with no name', () => {
    expect(bonusErrors(pack({ optionalAbilities: { whenOption: 'kin=on', abilities: [{ name: 'Old song', bonuses: [{ when: '', attack: 1 }] }] } }))).toEqual([
      expect.stringMatching(/^races: "bog-folk": optionalAbilities: abilities "Old song": bonuses #1: when/),
    ]);
    expect(bonusErrors(pack({}, { traitLists: [{ id: 'gifts', entries: [{ id: 'bark-hide', abilities: [{ bonuses: [{ attack: 1 }] }] }] }] }))).toEqual([expect.stringMatching(/^traitLists: "gifts", "bark-hide": abilities #1: has bonuses and no name/)]);
  });

  // Purpose: a score, a save or a weapon the pack lacks is a note; in a pack that needs another it may be that pack's.
  it('notes names the pack has nowhere', () => {
    const race = { bonuses: [{ scores: { LUCK: 1 } }, { saves: { Q: 1 } }, { with: ['no-knife'], attack: 1 }, { columnSteps: { LUCK: { doors: 1 } } }] };
    expect(bonusNameNotes(pack(race))).toEqual([
      expect.stringMatching(/bonuses #1: scores names "LUCK", not among the rules sets' abilities/),
      expect.stringMatching(/bonuses #2: saves names "Q"/),
      expect.stringMatching(/bonuses #3: with names "no-knife", not among the pack's items/),
      expect.stringMatching(/bonuses #4: columnSteps names "LUCK"/),
    ]);
    expect(formatNotes(pack(race)).filter((n) => /bonuses #/.test(n))).toHaveLength(4);
    expect(bonusNameNotes(pack(race, { meta: { requires: [{ id: 'base' }] } }))).toEqual([]);
  });

  // Purpose: the command itself fails on a bad bonus and says it, and passes the pack without it.
  it('fails the command on a bad bonus', () => {
    const check = (bonuses) => {
      const file = JSON.parse(readFileSync('scripts/fixtures/ability-rolls.fixture.json', 'utf8'));
      file.races[0].bonuses = bonuses;
      const dir = mkdtempSync(join(tmpdir(), 'pack-bonuses-'));
      const path = join(dir, 'bonuses.pack.json');
      writeFileSync(path, JSON.stringify(file));
      const out = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
      rmSync(dir, { recursive: true, force: true });
      return { out: out.stdout, code: out.status };
    };
    expect(check([{ when: 'at dusk', attack: 1 }]).code).toBe(0);
    const bad = check([{ when: '', attack: 1 }]);
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/bonuses #1: when "" should be the situation/);
  });
});
