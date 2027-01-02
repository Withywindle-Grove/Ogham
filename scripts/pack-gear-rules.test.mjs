// npm run pack:check on `handsAllowed` (#2651) and `disallowedGear` (#2643): errors for what the app passes over, notes for
// names the pack has nowhere and for a limit that the option opens twice. Every name is invented.
import { describe, expect, it } from 'vitest';
import { packFormatErrors } from './pack-format-errors.mjs';
import { formatNotes } from './pack-format.mjs';
import { gearRuleErrors, gearRuleNotes } from './pack-gear-rules.mjs';

const RULE = { option: 'odd-gear', attack: -3, armourClass: -1 };
const pack = ({ race = {}, klass = {}, rule = RULE, ...more } = {}) => ({
  options: [{ id: 'odd-gear', name: 'Odd gear' }],
  rulesSets: [{ id: 'fen-rules', ...(rule === null ? {} : { disallowedGear: rule }) }],
  items: [{ id: 'great-maul', name: 'Great maul', weaponTags: ['Melee'] }],
  races: [{ id: 'hill-folk', name: 'Hill folk', ...race }],
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', ...klass }],
  ...more,
});

describe('pack:check on gear rules by the user', () => {
  // Purpose: both rules, written as 07 says, pass with nothing said.
  it('says nothing of good rules', () => {
    const file = pack({ race: { handsAllowed: [{ items: ['great-maul', 'melee'], hands: 1 }] } });
    expect([gearRuleErrors(file), gearRuleNotes(file)]).toEqual([[], []]);
  });

  // Purpose: a rule the app passes over is an error of the command, with the entry it stands on.
  it('refuses a shape the app passes over', () => {
    const file = pack({ race: { handsAllowed: [{ items: ['great-maul'], hands: 'one' }] }, klass: { handsAllowed: {} }, rule: { ...RULE, attack: 4 } });
    expect(gearRuleErrors(file)).toEqual([
      expect.stringMatching(/^races: "hill-folk": handsAllowed #1 should be/),
      expect.stringMatching(/^classes: "lantern-warden": handsAllowed should be a list/),
      expect.stringMatching(/^rulesSets: "fen-rules": disallowedGear: attack 4 should be a whole number below 0/),
    ]);
    expect(packFormatErrors('fen.json', file, [])).toEqual(expect.arrayContaining(gearRuleErrors(file)));
    expect(gearRuleErrors(pack({ rule: { attack: -3 } }))).toEqual([expect.stringMatching(/without its option the app never reads it/)]);
  });

  // Purpose: a name the pack has nowhere is a note; in a pack that needs another it may be that pack's.
  it('notes names the pack has nowhere', () => {
    const file = pack({ race: { handsAllowed: [{ items: ['long-maul'], hands: 1 }] }, rule: { ...RULE, option: 'strange-gear' } });
    expect(gearRuleNotes(file)).toEqual([expect.stringMatching(/handsAllowed #1 names "long-maul"/), expect.stringMatching(/names the option "strange-gear"/)]);
    expect(formatNotes(file)).toEqual(expect.arrayContaining(gearRuleNotes(file)));
    expect(gearRuleNotes({ ...file, meta: { requires: [{ id: 'base' }] } })).toEqual([]);
  });

  // Purpose: a class that opens its own limit by the same option would take no penalty, so the pack's author is told.
  it('notes a limit that the same option opens twice', () => {
    const klass = { byOption: { 'odd-gear=on': { weaponsAllowed: { mode: 'any' } }, 'other=on': { armourAllowed: { types: 'any' } } } };
    expect(gearRuleNotes(pack({ klass }))).toEqual([expect.stringMatching(/^classes: "lantern-warden": byOption "odd-gear=on" changes the limits/)]);
  });
});
