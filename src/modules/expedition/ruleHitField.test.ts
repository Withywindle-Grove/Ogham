// What a pack says a place's rule does (#1912), and the words of the sheet's button and its toast. Every name is invented.
import { describe, expect, it } from 'vitest';
import { readPlaceRules } from './placeRules.ts';
import { hitButtonWords, hitToastWords, readRuleHits } from './ruleHitField.ts';
import { peopleOfGroup } from './marchingPlay.ts';

describe('readRuleHits', () => {
  // Purpose: every part is read, link marks as their labels.
  it('reads each part', () => {
    expect(readRuleHits({ ask: ' Who slipped? ', done: 'in the [[place:tide|water]]', condition: 'soaked ', damage: true })).toEqual({ ask: 'Who slipped?', done: 'in the water', condition: 'soaked', damage: true });
  });

  // Purpose: a part the app can't read never costs the others; with none left, the rule has no hits.
  it('reads past a part it can’t use', () => {
    expect(readRuleHits({ ask: 5, done: 'in the water', condition: ['soaked'], damage: 'yes' })).toEqual({ ask: '', done: 'in the water', condition: null, damage: false });
    for (const none of [undefined, null, 'Who?', ['Who?'], {}, { damage: 'yes' }]) expect(readRuleHits(none)).toBeNull();
  });

  // Purpose: a place's rule carries its hits, and one without has no such field.
  it('stands on the rule', () => {
    const [slick, damp] = readPlaceRules({ rules: [{ id: 'slick', name: 'Slick planks', hits: { ask: 'Who slipped?' } }, { id: 'damp', name: 'Damp', hits: {} }] });
    expect(slick!.hits?.ask).toBe('Who slipped?');
    expect(damp).not.toHaveProperty('hits');
  });
});

describe('the words of the button and the toast', () => {
  const water = { done: 'in the water', condition: 'Soaked', damage: false };

  // Purpose (97-G33): the names, then the pack's ending; three are named, four are counted.
  it('ends with the pack’s words', () => {
    expect(hitButtonWords(['Ash'], water)).toBe('Ash is in the water');
    expect(hitButtonWords(['Ash', 'Wren'], water)).toBe('Ash and Wren are in the water');
    expect(hitButtonWords(['Ash', 'Wren', 'Tam'], water)).toBe('Ash, Wren and Tam are in the water');
    expect(hitButtonWords(['Ash', 'Wren', 'Tam', 'Mutt'], water)).toBe('4 people are in the water');
    expect(hitToastWords(['Ash'], water)).toBe('Ash is in the water.');
  });

  // Purpose: with no ending from the pack the button says the effect.
  it('says the effect where the pack gives no ending', () => {
    const soaked = { done: '', condition: 'Soaked', damage: true };
    expect([hitButtonWords(['Ash'], soaked), hitButtonWords(['Ash', 'Wren'], soaked), hitToastWords(['Ash'], soaked)]).toEqual(['Ash gets Soaked', 'Ash and Wren get Soaked', 'Ash got Soaked.']);
    const hurt = { done: '', condition: null, damage: true };
    expect([hitButtonWords(['Ash'], hurt), hitToastWords(['Ash', 'Wren'], hurt)]).toEqual(['Ash is hit', 'Ash and Wren were hit.']);
  });

  // Purpose (SB4): a rule with nothing the app can apply logs who it caught, and the button says that and no more,
  // even where the pack gives an ending.
  it('says Log where nothing is applied', () => {
    const nothing = { done: 'in the water', condition: null, damage: false };
    expect(hitButtonWords(['Ash', 'Wren'], nothing)).toBe('Log Ash and Wren');
    expect(hitToastWords(['Ash', 'Wren'], nothing)).toBe('Logged Ash and Wren.');
  });

  // Purpose: with nobody picked the button still says what it does, with no name in it.
  it('has words for nobody picked', () => {
    expect([water, { done: '', condition: 'Soaked', damage: false }, { done: '', condition: null, damage: true }, { done: '', condition: null, damage: false }].map((e) => hitButtonWords([], e))).toEqual(['In the water', 'Soaked', 'Hit', 'Log']);
  });
});

describe('peopleOfGroup', () => {
  const row = (id: string, kind: 'pc' | 'hireling' | 'animal', owner: string | null, status = 'active') => ({ id, name: id, kind, owner_user_id: owner, status, portrait_asset_id: null }) as Parameters<typeof peopleOfGroup>[0][number];
  const rows = [row('mutt', 'animal', 'sam'), row('stray', 'animal', null), row('tam', 'hireling', 'sam'), row('wren', 'pc', 'sam'), row('ash', 'pc', 'jo'), row('old-ash', 'pc', 'jo', 'retired')];
  const ids = (members: ReadonlyMap<string, number>, group: number) => peopleOfGroup(rows, members, group).map((p) => p.id);

  // Purpose: characters, then hirelings, then animals, by name; nobody out of play.
  it('lists the whole party in order', () => {
    expect(ids(new Map(), 1)).toEqual(['ash', 'wren', 'tam', 'mutt', 'stray']);
  });

  // Purpose: with the party split, only the group's own people; an animal goes with its owner's character, a stray with the party.
  it('keeps to one group, an animal with its owner', () => {
    const split = new Map([['wren', 2], ['tam', 2]]);
    expect(ids(split, 2)).toEqual(['wren', 'tam', 'mutt']);
    expect(ids(split, 1)).toEqual(['ash', 'stray']);
  });
});
