// Who is in an encounter (scene-build SB7; #1678): the one function the run, its panel, Resolve and the players' read ask.
import { describe, expect, it } from 'vitest';
import { whoIsInEncounter } from './encounterWho.ts';

const SPLIT = [
  { number: 1, ids: ['wren', 'ash'] },
  { number: 2, ids: ['moss'] },
];
const card = (groupNumber: number | null, check: string | null = null) => ({ encounter: { groupNumber }, hit: check === null ? null : { name: check } });

describe('Who is in an encounter', () => {
  // Purpose (#2278): those the GM picked in a town, whatever the groups are now, and before the group the card or its check names.
  it('answers those picked for it', () => {
    const chosen = { encounter: { groupNumber: 2, who: ['ash'] }, hit: { name: 'Wandering things, Group 2' } };
    expect(whoIsInEncounter(SPLIT, chosen)).toEqual(['ash']);
    expect(whoIsInEncounter([], chosen)).toEqual(['ash']);
    expect(whoIsInEncounter(SPLIT, { ...chosen, encounter: { groupNumber: 2, who: null } })).toEqual(['moss']);
  });

  // Purpose: in a split party, the encounter's own group and nobody else's.
  it('answers the encounter’s group in a split party', () => {
    expect(whoIsInEncounter(SPLIT, card(2))).toEqual(['moss']);
    expect(whoIsInEncounter(SPLIT, card(1))).toEqual(['wren', 'ash']);
  });

  // Purpose: the card's own group goes first, then the one its check names, then group 1 (a card made before the split, as
  // the database sends its lines).
  it('reads the group from the card, else its check’s name, else group 1', () => {
    expect(whoIsInEncounter(SPLIT, card(1, 'Wandering things, Group 2'))).toEqual(['wren', 'ash']);
    expect(whoIsInEncounter(SPLIT, card(null, 'Wandering things, Group 2'))).toEqual(['moss']);
    expect(whoIsInEncounter(SPLIT, card(null, 'Wandering things'))).toEqual(['wren', 'ash']);
    expect(whoIsInEncounter(SPLIT, card(null))).toEqual(['wren', 'ash']);
  });

  // Purpose: a party together is all in it, whatever number the card kept; a group that has gone answers nobody.
  it('answers the whole party when it is together, and nobody for a group that has gone', () => {
    expect(whoIsInEncounter([{ number: 1, ids: ['wren', 'ash', 'moss'] }], card(2))).toEqual(['wren', 'ash', 'moss']);
    expect(whoIsInEncounter(SPLIT, card(3))).toEqual([]);
    expect(whoIsInEncounter([], card(null))).toEqual([]);
  });
});
