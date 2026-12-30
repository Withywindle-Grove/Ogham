// npm run pack:check on a rule's actions (G-315, #1744). Every name and number is invented.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { ruleActionNotes } from './pack-rule-actions.mjs';

const pack = (actions, more = {}) => ({
  meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      skills: [{ id: 'hark', name: 'Hark', die: 'd6', default: 1 }],
      abilityModifiers: { MIG: [{ range: '3-18', hatches: 1 }] },
      gmReference: [{ id: 'hatches', title: 'Hatches', rulesFor: 'adventuring', actions, entries: [{ heading: 'Stuck', text: 'Lean on it.' }] }],
    },
  ],
  classes: [{ id: 'latch-warden', name: 'Latch Warden', skills: { names: { locks: 'Locks' }, die: '%', byLevel: [{ level: 1, locks: 35, omens: 2 }] } }],
  ...more,
});

describe("pack:check on a rule's actions", () => {
  // Purpose: good actions, in both forms and with each kind of icon, are passed over in silence.
  it('says nothing about good actions', () => {
    const good = pack([
      { name: 'Listen', icon: 'listen', skill: 'hark' },
      { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
      { name: 'Read omens', icon: 'pointy-hat', skill: 'omens' },
      { name: 'Force a hatch', die: 'd8', default: 2, fill: { ability: { from: 'MIG', column: 'hatches' } } },
    ]);
    expect(ruleActionNotes(good)).toEqual([]);
    expect(ruleActionNotes({})).toEqual([]);
  });

  // Purpose: what would leave a figure or an icon off the table is named, with where it stands.
  it('names a skill, a score, a column and an icon the pack has not', () => {
    const at = 'gmReference, panel "Hatches": action';
    const own = (from, column) => ({ die: 'd8', default: 2, fill: { ability: { from, column } } });
    expect(ruleActionNotes(pack([{ name: 'Swim', skill: 'swim' }, { name: 'Lean', ...own('GRT', 'hatches') }, { name: 'Pull', ...own('MIG', 'ropes') }, { name: 'Dig', icon: 'spade', die: 'd6', default: 1 }]))).toEqual([
      `${at} "Swim" names the skill "swim", which no rules set and no class here has; nobody has a figure for it.`,
      `${at} "Lean" fill.ability names the score "GRT", which has no row in abilityModifiers.`,
      `${at} "Pull" fill.ability names the column "ropes", which no row of "MIG" has.`,
      `${at} "Dig" has the icon "spade", which the app doesn't draw; it shows none.`,
    ]);
  });

  // Purpose: an add-on may name a skill of the pack it requires, which this file can't show, so nothing is said.
  it('leaves an add-on’s skill to the pack it requires', () => {
    expect(ruleActionNotes(pack([{ name: 'Swim', skill: 'swim' }], { meta: { id: 'mire', name: 'Mire', kind: 'setting', requires: ['fen'] } }))).toEqual([]);
  });

  // Purpose: the reader's own notes come through pack:check, from an entry of a top-level panel too.
  it('prints what the reader leaves out, on an entry of a top-level panel', () => {
    const file = pack([], { gmReference: [{ id: 'fen', title: 'The fen', entries: [{ heading: 'Eels', text: 'They bite.', actions: [{ name: 'Grab' }] }] }] });
    expect(formatNotes(file)).toContain('gmReference, panel "The fen", entry "Eels": action "Grab" needs a skill, or a die ("d6" or "%"); left out.');
  });
});
