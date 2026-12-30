// A rule's actions as a pack writes them (G-315; 07 "A rule's actions"; #1744). Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { adventuringChapter } from './gearRules.ts';
import { readOptions } from './options.ts';
import { readPackJson } from './packFile.ts';
import { abilityColumnOf, readRuleActions } from './ruleActions.ts';

describe('readRuleActions', () => {
  // Purpose: both forms are read in the pack's order: a skill the sheet has, and a chance of the action's own.
  it('reads an action by a skill and one with its own chance', () => {
    const fill = { ability: { from: 'MIG', column: 'hatches' } };
    expect(readRuleActions([{ name: ' Listen ', icon: 'listen', skill: 'hark' }, { name: 'Force a hatch', die: 'd8', default: 2, fill }])).toEqual({
      actions: [
        { name: 'Listen', icon: 'listen', skill: 'hark', own: null },
        { name: 'Force a hatch', icon: null, skill: null, own: { die: 'd8', default: 2, fill } },
      ],
      notes: [],
    });
  });

  // Purpose: a pack without the field, or with something else there, gives no actions; only the second is worth a note.
  it('reads nothing from a missing field, and says so for one that is no list', () => {
    expect(readRuleActions(undefined)).toEqual({ actions: [], notes: [] });
    expect(readRuleActions({ name: 'Listen' })).toEqual({ actions: [], notes: ['actions should be a list; none is read.'] });
  });

  // Purpose: an action that can give no figure is left out and named, and the good one beside it stays.
  it('leaves out what it cannot read, by name', () => {
    const { actions, notes } = readRuleActions(['Listen', { skill: 'hark' }, { name: 'Swim' }, { name: 'Dig', die: '2d6', default: 3 }, { name: 'Climb', die: '%', default: 40 }]);
    expect(actions.map((a) => a.name)).toEqual(['Climb']);
    expect(notes).toEqual([
      'action #1 has no name; left out.',
      'action #2 has no name; left out.',
      'action "Swim" needs a skill, or a die ("d6" or "%"); left out.',
      'action "Dig" needs a skill, or a die ("d6" or "%"); left out.',
    ]);
  });

  // Purpose: an action that is read but not as its writer meant says why.
  it('names a part that is not read', () => {
    const { actions, notes } = readRuleActions([
      { name: 'Listen', skill: 'hark', die: 'd6', default: 1 },
      { name: 'Force', die: 'd6', default: 2, rollMode: 'under', fill: { ability: { from: 'MIG' } } },
      { name: 'Wade', die: 'd6' },
    ]);
    expect(actions[0]).toEqual({ name: 'Listen', icon: null, skill: 'hark', own: null });
    expect(abilityColumnOf(actions[1]!.own!)).toBeNull();
    expect(notes).toEqual([
      'action "Listen" names a skill, so its own die, default and fill are not read.',
      'action "Force" has the rollMode "under", which the app doesn\'t know; it is read as a chance from 1 up.',
      'action "Force" has a fill.ability without its from (a score) and column; it counts for nothing.',
      'action "Wade" has a die and no default or fill, so nobody has a figure for it.',
    ]);
  });
});

describe('the actions of the adventuring chapter', () => {
  const sections = (gmReference: unknown[]) => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' }, gmReference }));
    if (!read.ok) throw new Error(read.message);
    const { entries } = read.pack;
    return adventuringChapter([{ packId: 'fen', name: 'Fen Rules', shortName: 'Fen', kind: 'setting', rules: readOptions(entries), choices: {}, supplement: { parts: [], entries, writtenFor: '' } }])[0]!.sections;
  };
  const act = (name: string) => ({ name, skill: 'hark' });

  // Purpose: the import keeps the field, and a page has its panel's actions, then its entries'; a page without has none.
  it('gives each page its panel’s actions and then its entries’', () => {
    const [hatches, turns] = sections([
      { id: 'hatches', title: 'Hatches', rulesFor: 'adventuring', actions: [act('Listen')], entries: [{ heading: 'Stuck', text: 'Lean on it.', actions: [act('Force')] }, { heading: 'Barred', text: 'Find another way.', actions: [act('Unbar')] }] },
      { id: 'turns', title: 'Turns', rulesFor: 'adventuring', entries: [{ heading: 'A turn', text: 'A candle stub.' }] },
    ]);
    expect(hatches!.actions?.map((a) => a.name)).toEqual(['Listen', 'Force', 'Unbar']);
    expect(turns).not.toHaveProperty('actions');
  });

  // Purpose: an entry marked on its own is a page of its own, with its own actions and not its panel's or its neighbour's.
  it('gives an entry marked alone its own actions only', () => {
    const [only, ...rest] = sections([
      { id: 'fen', title: 'The fen', actions: [act('Wade')], entries: [{ heading: 'Hatches', text: 'Lean on it.', rulesFor: 'adventuring', actions: [act('Force')] }, { heading: 'Eels', text: 'They bite.', actions: [act('Grab')] }] },
    ]);
    expect(rest).toEqual([]);
    expect(only!.actions?.map((a) => a.name)).toEqual(['Force']);
  });
});
