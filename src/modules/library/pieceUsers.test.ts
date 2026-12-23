// Who uses a switched-off piece, and the words that say so (docs/specs/supplement-switches.md, "The GM's flag", C4,
// ticket #328; mockup december/56, frame 56-3, approved 2026-11-30; sp-5, sp-15). Pure words and names over #314's
// `entryUses`, and the GM's read of the campaign's characters on the fake database. Invented names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { UsesCampaign, UsesCharacter } from './entryUses.ts';
import { charactersUsing, loadUsesWorld, offAndUsedWords, partKeys, pieceKey, switchedOffWords, usedByWords, whoUsesWords } from './pieceUsers.ts';

const character = (id: string, name: string, over: Partial<UsesCharacter> = {}): UsesCharacter => ({
  id,
  campaignId: 'c-reed',
  name,
  classes: [],
  raceRef: null,
  spellBook: [],
  play: null,
  creation: {},
  fields: {},
  items: [],
  ...over,
});
const campaign: UsesCampaign = { id: 'c-reed', name: 'The Reed Road', fieldDefinitions: [], packs: [], places: [] };

describe("the flag's words (56's words table)", () => {
  // Purpose: the toast names one character, two, and five as "Wren, Pell and 3 more"; a piece no one uses gives the
  // plain toast, "Switched off Ash-kin.".
  it('names one, two and five characters, and none', () => {
    expect(switchedOffWords('Ash-kin', ['Wren'])).toBe('Switched off Ash-kin. Wren uses it.');
    expect(switchedOffWords('Ash-kin', ['Wren', 'Pell'])).toBe('Switched off Ash-kin. Wren and Pell use it.');
    expect(switchedOffWords('Ash-kin', ['Wren', 'Pell', 'Tam', 'Moss', 'Brannoch'])).toBe('Switched off Ash-kin. Wren, Pell and 3 more use it.');
    expect(switchedOffWords('Ash-kin', [])).toBe('Switched off Ash-kin.');
  });

  // Purpose: the sentence of who uses it can name the piece in place of "it", or say "them" for several pieces.
  it('says what they use', () => {
    expect(whoUsesWords(['Wren', 'Pell'], 'Ash-kin')).toBe('Wren and Pell use Ash-kin.');
    expect(whoUsesWords(['Wren'], 'them')).toBe('Wren uses them.');
  });

  // Purpose: the piece's own row and its topic row count characters, one in the singular, 999 as it is.
  it('counts characters on the rows', () => {
    expect(usedByWords(2)).toBe('Used by 2 characters');
    expect(usedByWords(1)).toBe('Used by 1 character');
    expect(offAndUsedWords('Ash-kin', 2)).toBe('Ash-kin is off and used by 2 characters');
    expect(offAndUsedWords('Ash-kin', 999)).toBe('Ash-kin is off and used by 999 characters');
  });
});

describe('who uses a piece', () => {
  const wren = character('a-wren', 'Wren', { raceRef: 'ash-kin', items: [{ sourcePackId: 'pack-zine', sourceEntryId: 'fen-herb-1' }] });
  const pell = character('a-pell', 'Pell', { raceRef: 'ash-kin', classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }] });
  const tam = character('a-tam', 'Tam', { items: [{ sourcePackId: 'pack-other', sourceEntryId: 'fen-herb-2' }] });
  const world = { campaigns: [campaign], characters: [wren, pell, tam] };

  // Purpose: a kindred's users are named once each, in the order the characters come, never twice for two uses.
  it('names each character once, in order', () => {
    expect(charactersUsing([pieceKey({ kind: 'race', packEntryId: 'ash-kin' })], world, 'pack-zine')).toEqual(['Wren', 'Pell']);
    expect(charactersUsing(['race/ash-kin', 'class/reed-witch'], world, 'pack-zine')).toEqual(['Wren', 'Pell']);
    expect(charactersUsing(['race/moss-kin'], world, 'pack-zine')).toEqual([]);
  });

  // Purpose: an article's users are those holding anything from it, from its own pack only; a place or a rule choice
  // made from it names no character.
  it("an article's users hold something from it", () => {
    const entries = [
      { kind: 'item', packEntryId: 'fen-herb-1', data: { part: 'tool-2' } },
      { kind: 'item', packEntryId: 'fen-herb-2', data: { part: 'tool-2' } },
      { kind: 'location', packEntryId: 'abbey-grounds', data: { part: 'abbey' } },
    ];
    expect(partKeys(entries, 'tool-2')).toEqual(['item/fen-herb-1', 'item/fen-herb-2']);
    expect(charactersUsing(partKeys(entries, 'tool-2'), world, 'pack-zine')).toEqual(['Wren']);
    const placed = { campaigns: [{ ...campaign, places: [{ name: 'The abbey', packId: 'pack-zine', packEntryId: 'abbey-grounds', undone: false }] }], characters: [] };
    expect(charactersUsing(partKeys(entries, 'abbey'), placed, 'pack-zine')).toEqual([]);
  });
});

describe("the GM's read of the campaign's characters", () => {
  let fake: FakeWorld;
  let gm: string;
  beforeEach(() => {
    fake = createFakeDb();
    gm = fake.addPerson('priya@lantern.example', 'Priya');
    fake.signInAs(gm);
  });

  // Purpose: every character of the campaign counts, a player's and the GM's alike, oldest first, with what they
  // hold and have prepared; an archived one, another campaign's and a non-character do not.
  it('reads the characters, their play row and what they hold', async () => {
    const campaignId = fake.addCampaign('The Ash Barrows', gm);
    const other = fake.addCampaign('Elsewhere', gm);
    const actor = (id: string, over: Record<string, unknown>) =>
      fake.tables.actors.push({ id, campaign_id: campaignId, kind: 'pc', owner_type: 'user', status: 'active', name: id, classes: [], race_ref: null, spell_book: [], creation: {}, fields: {}, created_at: '2026-12-01T10:00:00Z', ...over });
    actor('a-pell', { name: 'Pell', race_ref: 'ash-kin', created_at: '2026-12-01T11:00:00Z' });
    actor('a-wren', { name: 'Wren', owner_type: 'gm', spell_book: ['mud-step'] });
    actor('a-gone', { name: 'Gone', status: 'archived', race_ref: 'ash-kin' });
    actor('a-far', { name: 'Far', campaign_id: other, race_ref: 'ash-kin' });
    actor('a-foe', { name: 'Bog lurker', kind: 'npc', race_ref: 'ash-kin' });
    fake.tables.character_play.push({ actor_id: 'a-wren', campaign_id: campaignId, prepared: [{ spell: 'reed-call', level: 1 }], chosen: null });
    fake.tables.inventory_lines.push({ id: 'line-1', campaign_id: campaignId, actor_id: 'a-pell', source_pack_id: 'pack-zine', source_entry_id: 'fen-herb-1' });
    fake.tables.inventory_lines.push({ id: 'line-2', campaign_id: campaignId, actor_id: null, source_pack_id: 'pack-zine', source_entry_id: 'fen-herb-2' });
    const world = await loadUsesWorld(fake.db, campaignId);
    expect(world?.characters.map((c) => c.name)).toEqual(['Wren', 'Pell']);
    expect(charactersUsing(['race/ash-kin'], world!, 'pack-zine')).toEqual(['Pell']);
    expect(charactersUsing(['spell/reed-call', 'spell/mud-step'], world!, 'pack-zine')).toEqual(['Wren']);
    expect(charactersUsing(['item/fen-herb-1', 'item/fen-herb-2'], world!, 'pack-zine')).toEqual(['Pell']);
  });

  // Purpose (#1985): the database sends at most 1,000 rows at a time; an item past the first thousand lines counts too.
  it('counts an item past the first 1,000 lines the campaign holds', async () => {
    const campaignId = fake.addCampaign('The Ash Barrows', gm);
    fake.tables.actors.push({ id: 'a-pell', campaign_id: campaignId, kind: 'pc', owner_type: 'user', status: 'active', name: 'Pell', classes: [], race_ref: null, spell_book: [], creation: {}, fields: {}, created_at: '2026-12-01T10:00:00Z' });
    for (let n = 0; n < 1000; n += 1) fake.tables.inventory_lines.push({ id: `line-${String(n).padStart(4, '0')}`, campaign_id: campaignId, actor_id: null, source_pack_id: null, source_entry_id: null });
    fake.tables.inventory_lines.push({ id: 'line-9999', campaign_id: campaignId, actor_id: 'a-pell', source_pack_id: 'pack-zine', source_entry_id: 'fen-herb-1' });
    expect(charactersUsing(['item/fen-herb-1'], (await loadUsesWorld(fake.db, campaignId))!, 'pack-zine')).toEqual(['Pell']);
  });
});
