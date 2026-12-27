// Which characters use an entry (ticket #314; spec supplement-import, "The Update preview's names"; spec
// supplement-switches, "Who uses a piece"): a pure function over the GM's characters of the campaigns using a pack,
// their rule choices and their places made in play, answering for a set of entries who uses each and as what. It
// reads only stored ids that the GM's own reads already give. Invented names.
import { describe, expect, it } from 'vitest';
import { entryUses, type UsesCampaign, type UsesCharacter } from './entryUses.ts';

const character = (over: Partial<UsesCharacter> & Pick<UsesCharacter, 'id' | 'name'>): UsesCharacter => ({
  campaignId: 'c-reed',
  classes: [],
  raceRef: null,
  spellBook: [],
  play: null,
  creation: {},
  fields: {},
  items: [],
  ...over,
});

const campaign = (over: Partial<UsesCampaign> = {}): UsesCampaign => ({
  id: 'c-reed',
  name: 'The Reed Road',
  fieldDefinitions: [],
  packs: [],
  places: [],
  ...over,
});

const wren = character({ id: 'a-wren', name: 'Wren', raceRef: 'ash-kin', classes: [{ classRef: 'lantern-warden', level: 2, xp: 2100 }] });
const pell = character({ id: 'a-pell', name: 'Pell', raceRef: 'ash-kin', spellBook: ['mud-step', 'reed-call'] });

describe('who uses an entry', () => {
  // Purpose: for Wren and Pell, both Ash-kin and Pell with the spell Mud step, each entry names its characters by what
  // they use it as (kindred, spell), with their campaign.
  it('names each character by what they use the entry as', () => {
    const uses = entryUses(['race/ash-kin', 'spell/mud-step'], { campaigns: [campaign()], characters: [wren, pell] });
    expect(uses.get('race/ash-kin')).toEqual([
      { campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-wren', characterName: 'Wren', as: 'kindred' },
      { campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-pell', characterName: 'Pell', as: 'kindred' },
    ]);
    expect(uses.get('spell/mud-step')).toEqual([{ campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-pell', characterName: 'Pell', as: 'spell' }]);
  });

  // Purpose: a class is used by the character whose class list names it.
  it('names a class by its class list', () => {
    const uses = entryUses(['class/lantern-warden'], { campaigns: [campaign()], characters: [wren, pell] });
    expect(uses.get('class/lantern-warden')?.map((u) => [u.characterName, u.as])).toEqual([['Wren', 'class']]);
  });

  // Purpose: a spell only prepared for today, or chosen for the next rest, counts as used, once per character.
  it('counts a prepared or chosen spell once', () => {
    const moss = character({ id: 'a-moss', name: 'Moss', spellBook: ['mud-step'], play: { prepared: [{ spell: 'mud-step', level: 1 }, { spell: 'mud-step', level: 1 }], chosen: [{ spell: 'reed-call', level: 1 }] } });
    const uses = entryUses(['spell/mud-step', 'spell/reed-call'], { campaigns: [campaign()], characters: [moss] });
    expect(uses.get('spell/mud-step')?.map((u) => u.characterName)).toEqual(['Moss']);
    expect(uses.get('spell/reed-call')?.map((u) => u.characterName)).toEqual(['Moss']);
  });

  // Purpose: with the spell book as a list of books (#995), a spell in a lost or destroyed book still counts as used.
  it('names a spell in any of the books of a character', () => {
    const rush = character({ id: 'a-rush', name: 'Rush', spellBook: [{ id: 'home', name: 'Home book', state: 'destroyed', spells: ['mud-step'] }, { id: 'old', name: 'Old book', state: 'lost', spells: ['reed-call'] }] });
    const uses = entryUses(['spell/mud-step', 'spell/reed-call'], { campaigns: [campaign()], characters: [rush] });
    expect(uses.get('spell/mud-step')?.map((u) => u.characterName)).toEqual(['Rush']);
    expect(uses.get('spell/reed-call')?.map((u) => u.characterName)).toEqual(['Rush']);
  });

  // Purpose: a held item made from the pack's entry names its holder; one held twice names them once.
  it('names a held item', () => {
    const tam = character({ id: 'a-tam', name: 'Tam', items: [{ sourcePackId: 'p-zine', sourceEntryId: 'reed-lantern' }, { sourcePackId: 'p-zine', sourceEntryId: 'reed-lantern' }] });
    const uses = entryUses(['item/reed-lantern'], { campaigns: [campaign()], characters: [tam] });
    expect(uses.get('item/reed-lantern')).toEqual([{ campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-tam', characterName: 'Tam', as: 'item' }]);
  });

  // Purpose: with a pack named, a held item from another pack with the same id is not a use of this pack's entry.
  it('counts a held item only from the pack named', () => {
    const tam = character({ id: 'a-tam', name: 'Tam', items: [{ sourcePackId: 'p-other', sourceEntryId: 'reed-lantern' }] });
    expect(entryUses(['item/reed-lantern'], { campaigns: [campaign()], characters: [tam] }, 'p-zine').get('item/reed-lantern')).toEqual([]);
    expect(entryUses(['item/reed-lantern'], { campaigns: [campaign()], characters: [tam] }, 'p-other').get('item/reed-lantern')).toHaveLength(1);
  });

  // Purpose: the patron a character picked at creation names them as its follower.
  it('names a patron', () => {
    const sedge = character({ id: 'a-sedge', name: 'Sedge', creation: { patron: { id: 'the-heron', name: 'The Heron' } } });
    const uses = entryUses(['patron/the-heron'], { campaigns: [campaign()], characters: [sedge] });
    expect(uses.get('patron/the-heron')).toEqual([{ campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-sedge', characterName: 'Sedge', as: 'patron' }]);
  });

  // Purpose: a background picked from a trait list (a list field fed by it) names the character, with the field's
  // label and the pick; a field fed by another list, or a text field, does not.
  it('names a background picked from a trait list', () => {
    const reed = campaign({
      fieldDefinitions: [
        { key: 'background', label: 'Background', type: 'list', from: 'fen-backgrounds' },
        { key: 'sign', label: 'Sign', type: 'list', from: 'fen-signs' },
        { key: 'notes', label: 'Notes', type: 'text', from: null },
      ],
    });
    const rush = character({ id: 'a-rush', name: 'Rush', fields: { background: 'eel-catcher', sign: 'the-moth', notes: 'fen-backgrounds' } });
    const uses = entryUses(['traitList/fen-backgrounds'], { campaigns: [reed], characters: [rush] });
    expect(uses.get('traitList/fen-backgrounds')).toEqual([
      { campaignId: 'c-reed', campaignName: 'The Reed Road', characterId: 'a-rush', characterName: 'Rush', as: 'background', detail: 'Background', pick: 'eel-catcher' },
    ]);
  });

  // Purpose: a rule choice the campaign made on the pack's option is a use of the campaign's own, with the choice.
  it('names a rule choice', () => {
    const reed = campaign({ packs: [{ packId: 'p-zine', optionChoices: { 'wet-powder': 'on' } }, { packId: 'p-other', optionChoices: { 'wet-powder': 'off' } }] });
    const uses = entryUses(['option/wet-powder'], { campaigns: [reed], characters: [] }, 'p-zine');
    expect(uses.get('option/wet-powder')).toEqual([{ campaignId: 'c-reed', campaignName: 'The Reed Road', as: 'ruleChoice', detail: 'on' }]);
  });

  // Purpose: a place made in play from the pack's location is a use of the campaign's own; an undone one is not.
  it('names a place made in play', () => {
    const reed = campaign({
      places: [
        { name: 'Heron Weir', packId: 'p-zine', packEntryId: 'heron-weir', undone: false },
        { name: 'Old Weir', packId: 'p-zine', packEntryId: 'old-weir', undone: true },
        { name: 'My hut', packId: null, packEntryId: null, undone: false },
      ],
    });
    const uses = entryUses(['location/heron-weir', 'location/old-weir'], { campaigns: [reed], characters: [] }, 'p-zine');
    expect(uses.get('location/heron-weir')).toEqual([{ campaignId: 'c-reed', campaignName: 'The Reed Road', as: 'place', detail: 'Heron Weir' }]);
    expect(uses.get('location/old-weir')).toEqual([]);
  });

  // Purpose: an entry no one uses gives no one, and an id of another kind is not a use (an item "ash-kin" is not the
  // kindred "ash-kin").
  it('gives no one for an entry no one uses', () => {
    const uses = entryUses(['race/cinder-kin', 'item/ash-kin'], { campaigns: [campaign()], characters: [wren, pell] });
    expect(uses.get('race/cinder-kin')).toEqual([]);
    expect(uses.get('item/ash-kin')).toEqual([]);
  });

  // Purpose: each character is named with their own campaign, and a character of a campaign not given is left out.
  it('names characters by their campaign and leaves out other campaigns', () => {
    const fen = campaign({ id: 'c-fen', name: 'Fenwatch' });
    const bryn = character({ id: 'a-bryn', name: 'Bryn', campaignId: 'c-fen', raceRef: 'ash-kin' });
    const stray = character({ id: 'a-stray', name: 'Stray', campaignId: 'c-elsewhere', raceRef: 'ash-kin' });
    const uses = entryUses(['race/ash-kin'], { campaigns: [campaign(), fen], characters: [wren, bryn, stray] });
    expect(uses.get('race/ash-kin')?.map((u) => [u.characterName, u.campaignName])).toEqual([
      ['Wren', 'The Reed Road'],
      ['Bryn', 'Fenwatch'],
    ]);
  });

  // Purpose: the answer carries only ids, names and what an entry is used as: nothing else a character holds (its
  // notes, backstory or other fields) is copied out.
  it('copies nothing else out of a character', () => {
    const secret = character({ id: 'a-wisp', name: 'Wisp', raceRef: 'ash-kin', fields: { notes: 'A secret' }, creation: { patron: { id: 'the-heron', name: 'The Heron' }, startingMoney: 30 } });
    const text = JSON.stringify([...entryUses(['race/ash-kin', 'patron/the-heron'], { campaigns: [campaign()], characters: [secret] })]);
    expect(text).not.toContain('A secret');
    expect(text).not.toContain('startingMoney');
  });
});
