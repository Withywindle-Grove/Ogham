// The stand-in database keeps a hidden magic item's category and Send back's word as the database does (Pack 10b;
// supabase/migrations/20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql; MG-4 ⚑ 1 #1034, MG-3 B1 #1033;
// hard rule 5). The real rules are proved on the database (supabase/tests/pack10b-category-sent-back.test.ts). Invented
// names only: Wren carries a Tarnished band (truly the Ring of the stilled pond, category "magic-ring"); Ash is another
// player's character; the GM sends back Wren's Bone whistle.
//   1. Telling "That it's magic" puts the true category on the line (column and copy); hiding it again puts the face back.
//   2. With the true name told and the spark shut, the line carries the face's category; telling the spark again brings
//      the true one back.
//   3. The GM's own read of the pack lays the true category over the face (so the GM's spark shows, FB-10); a player's
//      read keeps the face.
//   4. A word sent back is read by the line's owner and the GM, never by another player; the line is gone.
//   5. An empty word keeps no word; a player can't send a line back.
//   6. Undo of the decline brings the line back, and its word is no longer read.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand } from '../core/commands.ts';
import { editItemLook, loadInventory, tellItem, untellItem } from '../modules/inventory/inventory.ts';
import { sparkShown } from '../modules/inventory/packView.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

const registry = createAppRegistry();

let world: FakeWorld;
let gm = '';
let playerA = '';
let playerB = '';
let campaign = '';
let wren = '';
let ash = '';

const lineRow = (id: string, extra: Record<string, unknown>) => ({
  id, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Thing', category: 'gear', weight_coin: 1, slots: null, stack: 1, qty: 1,
  container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null,
  charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved',
  per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', revealed_fields: [], identified: true, appears_as: '', noticed: '', ...extra,
});

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  playerA = world.addPerson('wenna@lantern.example', 'Wenna');
  playerB = world.addPerson('tobin@lantern.example', 'Tobin');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, playerA, 'player');
  world.addMember(campaign, playerB, 'player');
  wren = world.addCharacter(campaign, 'Wren', { ownerId: playerA, approval: 'approved' });
  ash = world.addCharacter(campaign, 'Ash', { ownerId: playerB, approval: 'approved' });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-ring-07', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'ring-07', name: 'Ring of the stilled pond',
    data: { id: 'ring-07', name: 'Ring of the stilled pond', category: 'magic-ring', appearsAs: 'Tarnished band' },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  // The band as the database makes it: its face, carrying the face's category ("ring").
  world.tables.inventory_lines.push(
    lineRow('line-band', { library_entry_id: 'entry-ring-07', name: 'Tarnished band', category: 'ring', item_data: { category: 'ring' }, source_pack_id: 'pack-fen', source_entry_id: 'ring-07', identified: false, appears_as: 'Tarnished band' }),
  );
  world.tables.inventory_lines.push(lineRow('line-whistle', { name: 'Bone whistle', category: 'gear', approval: 'pending', item_data: { category: 'gear' } }));
  world.signInAs(gm);
});

const band = () => world.tables.inventory_lines.find((l) => l.id === 'line-band')!;
const bandRef = () => ({ id: 'line-band', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: playerA, archived: false } });
const asGm = <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, command, input);
const categoryOf = () => ({ column: band().category, copy: (band().item_data as { category?: unknown }).category });

describe('the stand-in moves a hidden magic item’s category with "magic" (#1034)', () => {
  it('telling the spark puts the true category on the line; hiding it again puts the face back', async () => {
    expect((await asGm(tellItem, { line: bandRef(), fact: 'magic' })).ok).toBe(true);
    expect(categoryOf()).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
    expect((await asGm(untellItem, { line: bandRef(), fact: 'magic' })).ok).toBe(true);
    expect(categoryOf()).toEqual({ column: 'ring', copy: 'ring' });
  });

  it('with the true name told and the spark shut, the face’s category; the spark told again brings the true one', async () => {
    expect((await asGm(tellItem, { line: bandRef(), fact: 'name' })).ok).toBe(true);
    expect(categoryOf().column).toBe('magic-ring');
    expect((await asGm(untellItem, { line: bandRef(), fact: 'magic' })).ok).toBe(true);
    expect(band().name).toBe('Ring of the stilled pond');
    expect(categoryOf()).toEqual({ column: 'ring', copy: 'ring' });
    expect((await asGm(tellItem, { line: bandRef(), fact: 'magic' })).ok).toBe(true);
    expect(categoryOf()).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
  });

  it('the GM’s read of the pack lays the true category over the face; a player’s keeps the face', async () => {
    const gmLines = await loadInventory(world.db, campaign);
    const gmBand = gmLines?.lines.find((l) => l.id === 'line-band');
    expect(gmBand?.category).toBe('magic-ring');
    // The GM's own view keeps the category's spark (FB-10), as before the face.
    expect(gmBand && sparkShown(gmBand, true)).toBe(true);
    world.signInAs(playerA);
    const theirs = await loadInventory(world.db, campaign);
    const line = theirs?.lines.find((l) => l.id === 'line-band');
    expect(line?.category).toBe('ring');
    expect(line?.details.category).toBe('ring');
  });

  // Purpose (third delta review of PR 1060, nit; …_pack10b_fix3_1034_face_word_and_hidden_lines.sql): with no "appears
  // as", a look edit and a hide of the true name name the band by the word of the category it shows ("Ring", the
  // face's), never the true category's ("Magic ring").
  it('names a band with no "appears as" by its face’s word at a look edit and at a hide of its true name', async () => {
    Object.assign(band(), { appears_as: '' });
    expect((await asGm(editItemLook, { line: bandRef(), appearsAs: '', noticed: '' })).ok).toBe(true);
    expect(band().name).toBe('Ring');
    expect((await asGm(tellItem, { line: bandRef(), fact: 'name' })).ok).toBe(true);
    expect(band().name).toBe('Ring of the stilled pond');
    expect((await asGm(untellItem, { line: bandRef(), fact: 'everything' })).ok).toBe(true);
    expect(band().name).toBe('Ring');
    expect(categoryOf()).toEqual({ column: 'ring', copy: 'ring' });
  });
});

describe('the stand-in keeps Send back’s word apart, for the owner and the GM (#1033, B1)', () => {
  const words = async () => (await world.db.rpc('sent_back_words', { campaign })).data;

  it('the owner and the GM read the word; another player does not; the line is gone', async () => {
    expect((await world.db.rpc('decline_item', { line: 'line-whistle', word: '  too light for a whistle that loud ' })).error).toBeNull();
    expect(world.tables.inventory_lines.some((l) => l.id === 'line-whistle')).toBe(false);
    const gone = world.tables.events.find((e) => e.target_id === 'line-whistle' && e.after === null)!;
    expect(gone.type).toBe('inventory.decline');
    expect(JSON.stringify(gone)).not.toContain('too light');
    expect(await words()).toEqual([{ event_id: gone.id, word: 'too light for a whistle that loud' }]);
    world.signInAs(playerA);
    expect(await words()).toEqual([{ event_id: gone.id, word: 'too light for a whistle that loud' }]);
    world.signInAs(playerB);
    expect(await words()).toEqual([]);
    expect(ash).not.toBe('');
  });

  it('an empty word keeps none; a player can’t send a line back', async () => {
    world.signInAs(playerA);
    expect((await world.db.rpc('decline_item', { line: 'line-whistle', word: 'no' })).error).not.toBeNull();
    expect(world.tables.inventory_lines.some((l) => l.id === 'line-whistle')).toBe(true);
    world.signInAs(gm);
    expect((await world.db.rpc('decline_item', { line: 'line-whistle', word: '   ' })).error).toBeNull();
    expect(await words()).toEqual([]);
  });

  it('Undo of the decline brings the line back, and its word is no longer read', async () => {
    expect((await world.db.rpc('decline_item', { line: 'line-whistle', word: 'too light' })).error).toBeNull();
    const gone = world.tables.events.find((e) => e.target_id === 'line-whistle' && e.after === null)!;
    expect((await world.db.rpc('undo_request', { event_id: String(gone.id) })).error).toBeNull();
    expect(world.tables.inventory_lines.some((l) => l.id === 'line-whistle')).toBe(true);
    expect(await words()).toEqual([]);
  });
});
