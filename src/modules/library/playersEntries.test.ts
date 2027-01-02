// What the GM's paper is worked out from (playersEntries.ts; hard rule 5). The comparison with a player's own read, on
// the stand-in and on the real database, is src/testing/scenarios/printedSheet.scenario.ts; here, each rule alone.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry } from './campaignPacks.ts';
import { entriesAsPlayersRead } from './playersEntries.ts';

const entry = (kind: CampaignEntry['kind'], data: Record<string, unknown> & { id: string }): CampaignEntry => ({ kind, packId: 'fen', packEntryId: data.id, name: String(data.name ?? data.id), data }) as CampaignEntry;
const read = (entries: CampaignEntry[], known: string[] = []) => entriesAsPlayersRead(entries, new Set(known));
const ids = (entries: CampaignEntry[], known: string[] = []) => read(entries, known).map((e) => e.packEntryId);

const RULES = { id: 'fen-rules', itemCategories: [{ id: 'magic-coat', name: 'Coats of power', unidentified: true }] };
const COAT = { id: 'coat-07', name: 'Coat of the stilled heron', category: 'magic-coat', description: 'Still water.', armour: { base: 7, type: 'light', magicBonus: 3, bonusVs: { bonus: 1 } } };

describe('the entries as players read them', () => {
  // Purpose: an item reaches the paper only when the party knows it, a shop sells it, or a starting kit gives it.
  it('keeps the items that the party knows, that a shop sells and that a kit gives, and no other', () => {
    const charm = (id: string) => entry('item', { id, category: 'magic-misc' });
    const kit = entry('startingKit', { id: 'kit', items: [{ itemId: 'kit-charm' }], rolls: [{ rows: [{ items: [{ itemId: 'rolled-charm' }] }] }] });
    const all = [charm('held'), charm('kit-charm'), charm('rolled-charm'), charm('nobody-held'), entry('item', { id: 'rope', category: 'gear' }), entry('item', { id: 'idol', category: 'gear', forSale: false }), kit];
    expect(ids(all, ['held'])).toEqual(['held', 'kit-charm', 'rolled-charm', 'rope']);
  });

  // Purpose: an item that is not identified gives its plain armour, and neither its name, its words nor its bonus.
  it('keeps of an item that is not identified only the armour without its magic', () => {
    const [, coat] = read([entry('rulesSet', RULES), entry('item', COAT)], ['coat-07']);
    expect({ name: coat!.name, data: coat!.data }).toEqual({ name: '', data: { id: 'coat-07', armour: { base: 7, type: 'light' } } });
  });

  // Purpose: a cursed item is a face too, though its category is a plain one.
  it('keeps the same of a cursed item in a plain category', () => {
    const [blade] = read([entry('item', { id: 'blade', name: 'Weeping blade', category: 'weapon', cursed: true })]);
    expect({ name: blade!.name, data: blade!.data }).toEqual({ name: '', data: { id: 'blade' } });
  });

  // Purpose: a part listed in gmOnly is gone, also where an option's choice would bring it back.
  it('leaves out each part that an entry keeps for the GM, and the same part under an option', () => {
    const [race] = read([entry('race', { id: 'stone-kin', name: 'Stone kin', abilities: [{ name: 'Drowned bargain' }], gmOnly: ['abilities'], byOption: { 'old-ways=on': { abilities: [{ name: 'Older bargain' }], speed: 20 } } })]);
    expect(race!.data).toEqual({ id: 'stone-kin', name: 'Stone kin', byOption: { 'old-ways=on': { speed: 20 } } });
  });

  // Purpose: a rules set's own GM sections are gone without a mark, and one marked gmOnly is gone too.
  it("leaves out a rules set's sections for the GM", () => {
    const [rules] = read([entry('rulesSet', { id: 'fen-rules', monsters: { note: 'x' }, procedures: [], omens: { gmOnly: true, note: 'x' }, movement: { default: 30 } })]);
    expect(rules!.data).toEqual({ id: 'fen-rules', movement: { default: 30 } });
  });

  // Purpose: a change is left out when it reaches a hidden part, an item nobody knows, or an entry that is not there.
  it('leaves out a patch that would say what players are not told', () => {
    const patch = (id: string, match: object, change: object) => entry('patch', { id, match, change });
    const all = [
      entry('race', { id: 'stone-kin', abilities: [], gmOnly: ['abilities'] }),
      entry('item', { id: 'crown', category: 'magic-misc' }),
      entry('item', { id: 'spear', category: 'weapon' }),
      patch('hidden-part', { kind: 'race', ids: ['stone-kin'] }, { abilities: [{ name: 'Drowned bargain' }] }),
      patch('unknown-item', { kind: 'item', ids: ['crown'] }, { weightCoin: 3 }),
      patch('nobody', { kind: 'race', ids: ['heron-kin'] }, { speed: 10 }),
      patch('plain', { kind: 'item', ids: ['spear'] }, { weightCoin: 20 }),
    ];
    expect(ids(all).filter((id) => !['stone-kin', 'spear'].includes(id))).toEqual(['plain']);
  });

  // Purpose: an entry whose category has blanks round it is still the one that a change by category names, as the
  // database reads it (#1267), so the change of its hidden part is left out.
  it('leaves out a change of a hidden part where the category has blanks round it', () => {
    const change = (id: string, category: string) => entry('patch', { id, match: { kind: 'race', category }, change: { abilities: [{ name: 'Drowned bargain' }] } });
    const all = [entry('race', { id: 'stone-kin', category: ' stout ', abilities: [], gmOnly: ['abilities'] }), entry('race', { id: 'reed-kin', category: 'slight', abilities: [] }), change('hidden-part', 'stout'), change('plain', 'slight')];
    expect(ids(all).filter((id) => !id.endsWith('-kin'))).toEqual(['plain']);
  });

  // Purpose: an entry that has a category only under an option's choice is one that a change by that category names, as
  // the database reads it, so the change of its hidden part is left out; by the category of another entry alone, it stays.
  it("leaves out a change of a hidden part where only an option's choice gives the category", () => {
    const change = (id: string, category: string) => entry('patch', { id, match: { kind: 'race', category }, change: { abilities: [{ name: 'Drowned bargain' }] } });
    const kin = entry('race', { id: 'stone-kin', category: 'slight', abilities: [], gmOnly: ['abilities'], byOption: { 'old-ways=off': 'nothing', 'old-ways=on': { category: ' stout ' } } });
    const reedKin = entry('race', { id: 'reed-kin', category: 'tall', abilities: [] });
    expect(ids([kin, reedKin, change('own', 'slight'), change('under-a-choice', 'stout'), change('other-kin', 'tall')])).toEqual(['stone-kin', 'reed-kin', 'other-kin']);
  });

  // Purpose (#1777): a change that names no id is left out when no entry has its kind and category, also under a choice;
  // one that an entry still meets stays.
  it('leaves out a change by kind or category that no entry is left to meet', () => {
    const change = (id: string, match: Record<string, unknown>) => entry('patch', { id, match, change: { notes: 'Damp.' } });
    const kin = entry('race', { id: 'stone-kin', category: 'slight', byOption: { 'old-ways=on': { category: 'stout' } } });
    const changes = [change('gone', { kind: 'race', category: 'tall' }), change('no-kind', { kind: 'spell' }), change('own', { kind: 'race', category: 'slight' }), change('chosen', { kind: 'race', category: 'stout' }), change('whole-kind', { kind: 'race' })];
    expect(ids([kin, ...changes])).toEqual(['stone-kin', 'own', 'chosen', 'whole-kind']);
  });

  // Purpose (#461): a change on a category of items that tells more than a face is kept for the items that players read
  // and that are identified, by their ids; the unidentified one and the one nobody knows are not among them. A change of
  // what a face shows keeps its words.
  it('keeps a change on a category for the identified items alone', () => {
    const change = (id: string, changes: object) => entry('patch', { id, match: { kind: 'item', category: 'weapon' }, change: changes });
    const blade = (id: string, more: Record<string, unknown> = {}) => entry('item', { id, name: id, category: 'weapon', ...more });
    const all = [blade('spear', { forSale: true }), blade('weeping-blade', { cursed: true }), blade('eel-knife', { forSale: false }), change('price', { value: 9 }), change('weight', { weightCoin: 90 })];
    const matches = (known: string[]) => read(all, known).filter((e) => e.kind === 'patch').map((e) => e.data.match);
    expect(matches(['spear', 'weeping-blade'])).toEqual([{ kind: 'item', category: 'weapon', ids: ['spear'] }, { kind: 'item', category: 'weapon' }]);
  });

  // Purpose (#461): a change on a category is left out whole while one item of it, known or not, keeps the changed part for
  // the GM; and an item whose category its pack hides is never among the ids.
  it('leaves out a change on a category where one item hides the changed part, and names no item of a hidden category', () => {
    const lamp = (id: string, more: Record<string, unknown> = {}) => entry('item', { id, name: id, category: 'lamp', ...more });
    const change = (id: string, changes: object) => entry('patch', { id, match: { kind: 'item', category: 'lamp' }, change: changes });
    const all = [lamp('eel-lamp'), lamp('deep-lamp', { forSale: false, notes: 'Under the jetty', gmOnly: ['notes'] }), lamp('odd-lamp', { gmOnly: ['category'] }), change('words', { notes: 'In the well' }), change('price', { value: 9 })];
    expect(read(all, ['eel-lamp', 'odd-lamp']).filter((e) => e.kind === 'patch').map((e) => [e.packEntryId, e.data.match])).toEqual([['price', { kind: 'item', category: 'lamp', ids: ['eel-lamp'] }]]);
  });

  // Purpose (#461): a player's own read has the ids from the database; one that is not on the paper (a garb's item) goes
  // from the list, and the change stays for the others.
  it("keeps a change from a player's own read for the items that are on the paper", () => {
    const all = [entry('item', { id: 'spear', name: 'Spear', category: 'weapon' }), entry('patch', { id: 'price', match: { kind: 'item', category: 'weapon', ids: ['garb-staff', 'spear'] }, change: { value: 9 } })];
    expect(entriesAsPlayersRead(all, new Set(['spear']), true).find((e) => e.kind === 'patch')?.data.match).toEqual({ kind: 'item', category: 'weapon', ids: ['spear'] });
  });

  // Purpose: a change that says more of an unidentified item than its face does is left out, by the item's id, an old id
  // or its category, and so is a change of whether any item starts unidentified. A change of what the face shows stays,
  // and so do one on an item that is no face and one on every item, which names none.
  it('leaves out a change that tells more of an unidentified item than its face', () => {
    const change = (id: string, match: object, changes: object) => entry('patch', { id, match: { kind: 'item', ...match }, change: changes });
    const coat = { ids: ['coat-07'] };
    const all = [
      entry('rulesSet', RULES),
      entry('item', { ...COAT, replaces: [' old-coat '] }),
      entry('item', { id: 'spear', category: 'weapon' }),
      change('bonus', coat, { 'armour.magicBonus': 4 }),
      change('bonus-against', coat, { ' armour . bonusVs.bonus': 2 }),
      change('whole-armour', coat, { armour: { base: 7, magicBonus: 4 } }),
      change('words', coat, { description: 'It drinks the lake.' }),
      change('name', coat, { name: 'Coat of the drowned' }),
      change('charges', coat, { 'charges.max': 3 }),
      change('field', coat, { 'fields.Maker': 'The heron king' }),
      change('weapon-bonus', coat, { 'weapon.magicBonus': 1 }),
      change('member', coat, { 'armour.bonusVs[name=St. Low].bonus': 2 }),
      change('old-id', { ids: ['old-coat'] }, { cursed: true }),
      change('category', { category: 'magic-coat' }, { 'armour.magicBonus': 4 }),
      change('starts', { ids: ['spear'] }, { startsUnidentified: true }),
      change('weight', coat, { weightCoin: 90, 'armour.base': 6 }),
      change('spear-words', { ids: ['spear'] }, { description: 'A long reed spear.' }),
      change('every-item', {}, { description: 'Damp.' }),
    ];
    expect(read(all, ['coat-07', 'old-coat']).filter(({ kind }) => kind === 'patch').map((e) => e.packEntryId)).toEqual(['weight', 'spear-words', 'every-item']);
  });

  // Purpose: a change that names a condition with a secret part is left out whatever it changes, also where another pack
  // has an open condition of that id; one that names an open condition stays.
  it('leaves out a change that names a condition with a secret part', () => {
    const change = (id: string, condition: string) => entry('patch', { id, match: { kind: 'condition', ids: [condition] }, change: { effects: { ac: -2 } } });
    const thing = (id: string, more: Record<string, unknown> = {}) => entry('condition', { id, appliesTo: 'item', effects: { ac: -1 }, ...more });
    const all = [thing('holed'), { ...thing('holed', { notes: 'Moths.', gmOnly: ['notes'] }), packId: 'moss' }, thing('bent'), change('secret', 'holed'), change('open', 'bent')];
    expect(read(all).map((e) => `${e.packId} ${e.packEntryId}`)).toEqual(['fen holed', 'fen bent', 'fen open']);
  });

  // Purpose: a player's own read loses nothing here that the database sent: an item whose word that it starts identified
  // was kept back keeps its bonus, and the changes on it and on a face stay.
  it("takes no bonus and no change from a player's own read", () => {
    const change = (id: string, item: string) => entry('patch', { id, match: { kind: 'item', ids: [item] }, change: { 'armour.magicBonus': 4 } });
    const all = [entry('rulesSet', RULES), entry('item', { ...COAT, id: 'coat-08' }), entry('item', { ...COAT, name: undefined }), change('known-coat', 'coat-08'), change('told-coat', 'coat-07')];
    const [, coat, sentFace, ...changes] = entriesAsPlayersRead(all, new Set(['coat-07', 'coat-08']), true);
    expect(coat!.data).toMatchObject({ name: COAT.name, armour: COAT.armour });
    expect(sentFace!.data).toEqual({ id: 'coat-07', armour: { base: 7, type: 'light' } });
    expect(changes.map((e) => e.packEntryId)).toEqual(['known-coat', 'told-coat']);
  });

  // Purpose: a table is the GM's unless its pack opens it with the word false; a rumours table is never open.
  it('keeps the tables that the pack opens to players, and no other', () => {
    const table = (id: string, more: Record<string, unknown> = {}) => entry('table', { id, rows: [], ...more });
    expect(ids([table('open', { gmOnly: false }), table('said-nothing'), table('closed', { gmOnly: true }), table('wrong-word', { gmOnly: 'false' }), table('heard', { gmOnly: false, uses: ['world.rumours'] })])).toEqual(['open']);
  });

  // Purpose: every name, text and key is its plain words, so no id of a link is on the paper, and a name that two
  // entries share is still the same in both (#2718).
  it('gives every name, text and key in plain words', () => {
    const linked = '[[npc:heron-king|Heron]] sense';
    const [race, list] = read([
      entry('race', { id: 'stone-kin', name: linked, abilities: [{ name: linked, note: { blocks: [{ lead: linked, text: '[[mark:b|Hears]] the [[npc:heron-king|king]].' }] } }], notes: { [linked]: 'x' } }),
      entry('traitList', { id: 'senses', name: 'Senses', options: [linked] }),
    ]);
    const said = 'Heron sense';
    expect(race).toMatchObject({ name: said, data: { name: said, abilities: [{ name: said, note: { blocks: [{ lead: said, text: 'Hears the king.' }] } }], notes: { [said]: 'x' } } });
    expect(list!.data.options).toEqual([said]);
  });

  // Purpose: a link that its pack wrote wrong loses its id in a name and in a key too, as the database cuts it.
  it('cuts a broken link from a name and from a key', () => {
    const broken = '[[npc:heron-king|Old Heron] sense';
    const [race] = read([entry('race', { id: 'stone-kin', name: broken, notes: { [broken]: 'x' } })]);
    expect(race).toMatchObject({ name: ' Heron] sense', data: { name: ' Heron] sense', notes: { ' Heron] sense': 'x' } } });
  });

  // Purpose: a bold mark that nobody closed loses its first word in a title, a lead and a column's head, and keeps it in
  // a text, as the database gives each to a player.
  it('reads a bold mark that nobody closed as the database does', () => {
    const open = '[[mark:b|Low hall';
    const [race] = read([entry('race', { id: 'stone-kin', notes: { blocks: [{ lead: open, text: open }, { table: { title: open, columns: [open], rows: [[open]] } }] } })]);
    expect(race!.data.notes).toEqual({ blocks: [{ lead: ' hall', text: 'Low hall' }, { table: { title: ' hall', columns: [' hall'], rows: [['Low hall']] } }] });
  });

  // Purpose: inside a broken link, the words of a link that players may open stay, and the first word of any other goes:
  // an item that the party knows, by its true name, a spell, and a rule's panel that is sent to players.
  it('keeps the words of an open link inside a broken one', () => {
    const inside = (link: string) => `[[npc:[[${link}|Deep bell]] opens] it`;
    const links = ['item:known', 'item:not-held', 'item:coat-07', 'item:nowhere', 'spell:lull', 'spell:nowhere', 'rule:tides', 'rule:omens', 'rule:own-panel', 'npc:mog'];
    const [race] = read(
      [
        entry('race', { id: 'stone-kin', notes: links.map(inside) }),
        entry('rulesSet', { ...RULES, gmReference: [{ id: ' tides ' }, { id: 'omens', gmOnly: true }] }),
        entry('gmReferencePanel', { id: 'own-panel' }),
        entry('item', { id: 'known', category: 'magic-misc' }),
        entry('item', { id: 'not-held', category: 'magic-misc' }),
        entry('item', COAT),
        entry('spell', { id: 'lull' }),
      ],
      ['known', 'coat-07'],
    );
    const notes = race!.data.notes as string[];
    expect(links.filter((_, i) => notes[i] === 'Deep bell opens] it')).toEqual(['item:known', 'spell:lull', 'rule:tides', 'rule:own-panel']);
    expect(new Set(notes)).toEqual(new Set(['Deep bell opens] it', ' bell opens] it']));
  });

  // Purpose: a kind that no printed sheet is worked out from is left out, whoever may read it.
  it('leaves out the kinds that the paper does not use', () => {
    expect(ids([entry('startingKit', { id: 'warden-kit' }), entry('condition', { id: 'heron-fever' })])).toEqual([]);
  });
});
