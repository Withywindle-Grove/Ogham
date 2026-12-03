// A removed entry still in use is kept, marked removed (ticket #316; spec supplement-import, "A removed entry kept,
// marked Off"): which entries a save keeps (pure, over the characters and campaigns using the pack), and how the stack
// reads a kept one (off, by name, giving way to a live copy). Invented names.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry } from './campaignPacks.ts';
import type { UsesCampaign, UsesCharacter } from './entryUses.ts';
import { entriesToKeep } from './keptEntries.ts';
import { entriesInPlay } from './optionGate.ts';
import { entryByRef, REMOVED_OFF, resolveStack, type StackPack } from './stack.ts';

const PACK = 'p-zine';
const entry = (kind: string, packEntryId: string, data: Record<string, unknown> = {}) => ({ kind, packEntryId, data });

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
const campaign = (over: Partial<UsesCampaign> = {}): UsesCampaign => ({ id: 'c-reed', name: 'The Reed Road', fieldDefinitions: [], packs: [], places: [], ...over });
const pell = character({ id: 'a-pell', name: 'Pell', spellBook: ['mud-step'] });
const world = { campaigns: [campaign()], characters: [pell] };

describe('which removed entries a save keeps', () => {
  // Purpose: a spell the new version leaves out that Pell has in his book is kept; one no one uses is not.
  it('keeps a removed entry someone uses, and only that one', () => {
    const stored = [entry('spell', 'mud-step'), entry('spell', 'bog-hum'), entry('spell', 'reed-call')];
    const incoming = [entry('spell', 'reed-call')];
    expect(entriesToKeep(stored, incoming, world, PACK)).toEqual([{ kind: 'spell', packEntryId: 'mud-step' }]);
  });

  // Purpose: an entry the new version renames (a new entry's `replaces` names it) is not kept: the old id reads the new entry.
  it('keeps nothing for a rename', () => {
    const stored = [entry('spell', 'mud-step')];
    const incoming = [entry('spell', 'mire-step', { replaces: ['mud-step'] })];
    expect(entriesToKeep(stored, incoming, world, PACK)).toEqual([]);
  });

  // Purpose: a character who stored an old id of an entry (its `replaces`) uses it, so the entry is kept when removed.
  it('counts a use by an old id the entry replaced', () => {
    const stored = [entry('spell', 'mire-step', { replaces: ['mud-step'] })];
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], world, PACK)).toEqual([{ kind: 'spell', packEntryId: 'mire-step' }]);
  });

  // Purpose: an entry already kept is checked again on each save: once no one uses it, it goes.
  it('lets a kept entry go once no one uses it', () => {
    const stored = [entry('spell', 'mud-step'), entry('spell', 'reed-call')];
    const nobody = { campaigns: [campaign()], characters: [character({ id: 'a-pell', name: 'Pell', spellBook: ['reed-call'] })] };
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], nobody, PACK)).toEqual([]);
  });

  // Purpose: a campaign's rule choice keeps its option, and a place made in play keeps its location, when removed.
  it('keeps an option a campaign chose and a location a place was made from', () => {
    const places = campaign({ packs: [{ packId: PACK, optionChoices: { 'fen-damage': 'bronze' } }], places: [{ name: 'The Weir', packId: PACK, packEntryId: 'weir', undone: false }] });
    const stored = [entry('option', 'fen-damage'), entry('location', 'weir'), entry('location', 'mill')];
    expect(entriesToKeep(stored, [entry('spell', 'reed-call')], { campaigns: [places], characters: [] }, PACK)).toEqual([
      { kind: 'option', packEntryId: 'fen-damage' },
      { kind: 'location', packEntryId: 'weir' },
    ]);
  });

  // Purpose: a held item counts only for the pack it was taken from.
  it('keeps an item held from this pack, not one of the same id from another', () => {
    const tam = character({ id: 'a-tam', name: 'Tam', items: [{ sourcePackId: 'p-other', sourceEntryId: 'reed-lantern' }] });
    expect(entriesToKeep([entry('item', 'reed-lantern')], [entry('spell', 'reed-call')], { campaigns: [campaign()], characters: [tam] }, PACK)).toEqual([]);
  });
});

describe('a kept removed entry in the campaign', () => {
  const packs: StackPack[] = [
    { id: 'l-zine', packId: PACK, name: 'The Reed Zine', priority: 2, kind: 'setting', overrides: {} },
    { id: 'l-fen', packId: 'p-fen', name: 'Fen Book', priority: 1, kind: 'setting', overrides: {} },
  ];
  const kept: CampaignEntry = { packId: PACK, kind: 'spell', packEntryId: 'mud-step', name: 'Mud step', data: {}, removed: true };

  // Purpose: the kept spell still reads by name (never a raw id), is marked Off with its pack named, and is offered nowhere.
  it('reads by name, marked Off, and is offered nowhere', () => {
    const all = resolveStack([kept, { packId: PACK, kind: 'spell', packEntryId: 'reed-call', name: 'Reed call', data: {} }], packs);
    const found = entryByRef(all, 'spell', 'mud-step');
    expect(found?.name).toBe('Mud step');
    expect(found?.optionOff).toBe(REMOVED_OFF);
    expect(found?.offLabel).toBe('Off: no longer in The Reed Zine');
    expect(entriesInPlay(all).map((e) => e.packEntryId)).toEqual(['reed-call']);
  });

  // Purpose: a copy of the same entry still in another pack wins over the kept one, whatever the order, and is in play.
  it('gives way to a live copy in another pack', () => {
    const all = resolveStack([kept, { packId: 'p-fen', kind: 'spell', packEntryId: 'mud-step', name: 'Mud step', data: {} }], packs);
    expect(all).toHaveLength(1);
    expect(all[0]?.packId).toBe('p-fen');
    expect(all[0]?.optionOff).toBeUndefined();
  });
});
