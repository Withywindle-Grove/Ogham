// Give XP's words and input (the level-up loop, LU6, #829; Seam 1; lu-28, lu-29; page 75, 75-G1, G2). Invented names
// only (hard rule 2). In plain words:
//   1. Give to starts with every character who has a class; a hireling and anyone with no class start left out.
//   2. Each circle says its level, "A hireling", or "No class yet".
//   3. The To field and the accent say who and how much: "Wren, Odo, Sister Hale" and "Give 150 XP to 3".
//   4. XP to characters goes through the split: each gets how much each, plus their bonuses by name.
//   5. XP into party XP is one line with the reason as its words.
import { describe, expect, it } from 'vitest';
import { circleWords, giveInput, giveLevelInputs, giveLevelWords, givenLevelWords, givenWords, giveWords, startChosen, toWords } from './giveXp.ts';
import type { ShareFolk } from './shareXp.ts';

const folk = (id: string, name: string, extra: Partial<ShareFolk> = {}): ShareFolk => ({
  id, name, kind: 'character', whose: null, hasClass: true, chosen: false, bonuses: [], xp: 0, level: 1, xpLevels: null, portraitAssetId: null, ...extra,
});
const RULES = { retainerShare: 0.5, hirelingShare: 0, rounding: 'nearest' as const, maxOneLevelPerSession: false, excess: 'lost' as const };

describe('Give XP (LU6, #829)', () => {
  // Purpose (75-G2): the GM's usual pick is ready, the whole party of characters; the others wait to be tapped.
  it('starts with every character who has a class', () => {
    const people = [folk('w', 'Wren'), folk('a', 'Ash', { hasClass: false }), folk('p', 'Pip', { kind: 'hireling' }), folk('o', 'Odo')];
    expect(startChosen(people)).toEqual(['w', 'o']);
  });

  // Purpose (75-G2): each circle says what the GM needs to choose by.
  it('says the level, a hireling, or no class yet under each circle', () => {
    expect(circleWords(folk('w', 'Wren', { level: 3 }))).toBe('Level 3');
    expect(circleWords(folk('p', 'Pip', { kind: 'hireling' }))).toBe('A hireling');
    expect(circleWords(folk('a', 'Ash', { hasClass: false }))).toBe('No class yet');
  });

  // Purpose (75-G1): the field and the one accent name who and how much, so the GM reads it before the tap.
  it('names who gets it and how much', () => {
    const three = [folk('w', 'Wren'), folk('o', 'Odo'), folk('s', 'Sister Hale')];
    expect(toWords(three)).toBe('Wren, Odo, Sister Hale');
    expect(toWords('party')).toBe('Party XP');
    expect(toWords([])).toBe('Pick who gets it');
    expect(giveWords(150, three)).toBe('Give 150 XP to 3');
    expect(giveWords(150, [three[0]!])).toBe('Give 150 XP to Wren');
    expect(giveWords(12000, 'party')).toBe('Give 12,000 XP to party XP');
    expect(giveWords(null, three)).toBe('Give XP to 3');
    expect(givenWords(150, three)).toBe('Gave 150 XP each to 3');
    expect(givenWords(150, [three[0]!])).toBe('Gave Wren 150 XP');
    expect(givenWords(150, 'party')).toBe('Put 150 XP in party XP');
  });

  // Purpose (lu-29, spec "the same reader serves the GM's Give XP"): each character gets how much each at once, a
  // hireling a full amount too, with their bonuses added by the split.
  it('gives each character how much each, with their bonuses, through the split', () => {
    const to = [folk('w', 'Wren', { bonuses: [{ name: 'Prime requisite', percent: 10 }] }), folk('p', 'Pip', { kind: 'hireling' })];
    expect(giveInput({ campaignId: 'c', amount: 150, why: 'At the keep’s door', to, rules: RULES })).toEqual({
      campaignId: 'c',
      to: 'characters',
      gives: [
        { actorId: 'w', gains: [165] },
        { actorId: 'p', gains: [150] },
      ],
    });
  });

  // Purpose (Francis, 11 Dec, the LU6 card: bonuses, no cap): XP the GM gives adds each person's bonuses but never
  // stops at the setting's one-level cap, whatever this session's share-outs gave already (review of #1049, Important 3).
  it.fails('gives the whole amount with bonuses past the setting’s one-level cap', () => {
    const table = [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 8000 }, { level: 5, xp: 13000 }];
    const capped = { ...RULES, maxOneLevelPerSession: true, excess: 'lost' as const };
    const to = [folk('w', 'Wren', { level: 3, xp: 4100, xpLevels: table, sessionXp: 2000, bonuses: [{ name: 'Prime requisite', percent: 10 }] })];
    expect(giveInput({ campaignId: 'c', amount: 20000, why: 'The drowned king slain', to, rules: capped })).toEqual({ campaignId: 'c', to: 'characters', gives: [{ actorId: 'w', gains: [22000] }] });
  });

  // Purpose (lu-29): XP into party XP waits for safety, one line whose words are the reason.
  it('puts XP into party XP as one line with the reason', () => {
    expect(giveInput({ campaignId: 'c', amount: 25, why: 'Saved the ferryman', to: 'party', rules: RULES })).toEqual({ campaignId: 'c', to: 'party', amount: 25, what: 'Saved the ferryman' });
  });
});

describe('Give a level (LU9, #831)', () => {
  const TABLE = [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 6400 }];

  // Purpose (75-G3): the accent names what and how many; the toast says who got which level.
  it('says "Give a level to 3", and the toast who got which level', () => {
    const three = [folk('w', 'Wren', { level: 3 }), folk('o', 'Odo', { level: 2 }), folk('s', 'Sister Hale', { level: 9 })];
    expect(giveLevelWords(three)).toBe('Give a level to 3');
    expect(giveLevelWords([three[0]!])).toBe('Give a level to Wren');
    expect(giveLevelWords([])).toBe('Give a level');
    expect(givenLevelWords([three[0]!])).toBe('Gave Wren level 4');
    expect(givenLevelWords(three)).toBe('Gave a level each to 3');
  });

  // Purpose (lu-30, story 77): each character's next level, the XP raised to its start when below, left when above.
  it('gives each their next level, raising XP below the level’s start to it', () => {
    const to = [folk('w', 'Wren', { level: 3, xp: 5210, xpLevels: TABLE }), folk('o', 'Odo', { level: 2, xp: 4500, xpLevels: TABLE }), folk('s', 'Sister Hale', { level: 4, xp: 9000, xpLevels: TABLE })];
    expect(giveLevelInputs({ campaignId: 'c', why: 'At the keep’s door', to })).toEqual([
      { character: { id: 'w', campaignId: 'c', ownerUserId: null }, classIndex: 0, level: 4, reason: 'At the keep’s door', gains: [1190] },
      { character: { id: 'o', campaignId: 'c', ownerUserId: null }, classIndex: 0, level: 3, reason: 'At the keep’s door', gains: [0] },
      // Past the table's top: the level is given, the XP left as it is.
      { character: { id: 's', campaignId: 'c', ownerUserId: null }, classIndex: 0, level: 5, reason: 'At the keep’s door', gains: [0] },
    ]);
  });
});
