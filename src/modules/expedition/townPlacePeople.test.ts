// The keeper's box's people (loop 5b piece H, TC4; spec docs/specs/town-rest.md "Piece H", seam 1). Invented people
// only. In plain words:
//   * the heading is "Name—Role", the dash joined to the name so it never starts a line;
//   * the alignment prints after "Demeanour" only, from the person's own field;
//   * a place's people come in the pack's order, the keeper first where the pack puts her; a pack imported before has
//     no order and lists them by name;
//   * no "Carries" line, whatever the person holds.
import { describe, expect, it } from 'vitest';
import { keeperHeading, keeperLabel, keepersOf } from './townPlacePeople.ts';

const ORLA = {
  id: 'rm-npc-orla',
  name: 'Sister Orla',
  role: 'Keeper of the Lantern Chapel',
  locationId: 'chapel',
  alignment: 'Lantern',
  playerView: { description: 'Small, weather-brown, a lamp-trimmer’s burn across one palm.' },
  gm: {
    leads: [
      { lead: 'Demeanour', text: 'Warm to the poor, short with the Wardens.' },
      { lead: 'Speech', text: 'Slow and sure. Reedspeech.' },
      { lead: 'Desires', text: 'The brass lantern’s twin.' },
    ],
  },
  holds: [{ itemId: 'rm-brass-lantern', note: 'On her belt' }],
};
const row = (data: Record<string, unknown>) => ({ packEntryId: String(data.id), name: String(data.name), data });

describe('the keeper’s box’s people', () => {
  // Purpose: the dash stays on the name's line: a word joiner holds it to the name; with no role, the name alone.
  it('joins the dash to the name', () => {
    expect(keeperHeading('Sister Orla', 'Keeper of the Lantern Chapel')).toBe('Sister Orla⁠—Keeper of the Lantern Chapel');
    expect(keeperHeading('Old Pike', '')).toBe('Old Pike');
  });

  // Purpose (pf-27): the alignment prints after "Demeanour" only; a line already ending in punctuation keeps it.
  it('prints the alignment after Demeanour only', () => {
    expect(keeperLabel('Demeanour', 'Lantern')).toBe('Demeanour (Lantern):');
    expect(keeperLabel('Demeanour:', 'Lantern')).toBe('Demeanour (Lantern):');
    expect(keeperLabel('Demeanour', '')).toBe('Demeanour:');
    expect(keeperLabel('Speech', 'Lantern')).toBe('Speech:');
    expect(keeperLabel('In a fight.', '')).toBe('In a fight.');
  });

  // Purpose (seam 1): two people the pack lists keeper first are drawn keeper first, though the names sort the other way;
  // a person of another place is left out; each has the description and the pack's lines, and no Carries line.
  it('lists a place’s people in the pack’s order, each as the box draws them', () => {
    const keeper = { ...ORLA, order: 0 };
    const verger = { ...ORLA, id: 'rm-npc-anse', name: 'Anse', role: 'Verger', order: 1, alignment: undefined };
    const elsewhere = { ...ORLA, id: 'rm-npc-pike', name: 'Old Pike', locationId: 'quay', order: 2 };
    const people = keepersOf([row(verger), row(elsewhere), row(keeper)], 'chapel');
    expect(people.map((p) => p.heading)).toEqual(['Sister Orla⁠—Keeper of the Lantern Chapel', 'Anse⁠—Verger']);
    expect(people[0]).toEqual({
      id: 'rm-npc-orla',
      heading: 'Sister Orla⁠—Keeper of the Lantern Chapel',
      description: 'Small, weather-brown, a lamp-trimmer’s burn across one palm.',
      lines: [
        { label: 'Demeanour (Lantern):', text: 'Warm to the poor, short with the Wardens.' },
        { label: 'Speech:', text: 'Slow and sure. Reedspeech.' },
        { label: 'Desires:', text: 'The brass lantern’s twin.' },
      ],
    });
    expect(people[1]!.lines[0]!.label).toBe('Demeanour:');
    expect(JSON.stringify(people)).not.toContain('Carries');
  });

  // Purpose (07 §5): a pack imported before TC4 keeps no order, so its people list by name until its next import.
  it('lists people with no order by name, after those with one', () => {
    const people = keepersOf([row({ ...ORLA, id: 'b', name: 'Zella' }), row({ ...ORLA, id: 'c', name: 'Bram' }), row({ ...ORLA, id: 'a', name: 'Mott', order: 5 })], 'chapel');
    expect(people.map((p) => p.id)).toEqual(['a', 'c', 'b']);
  });
});
