// The shared readers' parts of the players' one read, turned into what each reader's own read gave (perf P3b, #727;
// docs/specs/performance-store.md, The store (the five shared readers)). Pure; invented names only (hard rule 2).
// What it checks, in plain words:
//   1. The characters in play are picked from the campaign's characters with the messages read's own filters.
//   2. The inventory is read as loadInventory gives it: a truth applies only to a line that points at one; more than one
//      stash refuses as the stash read does.
//   3. The carriers are picked as loadCarriers' read picks them: approved and not archived, then the stashes.
//   4. What is new reads the character, its mark, the GMs and its purse from the parts; a purse is one or none.
//   5. The answer's heading, and no shared part when the answer has none (someone named: the GM's view as a player).
//   6. What the player was shown of a magic item is laid over its line (#1953).
//   7. A whole answer takes from the small one of the same tick the pieces that a screen reads something beside, and only
//      those: the time, the lights and the finds' reader, which hold no part that the small one leaves out (#2318).
//   8. Each carrier has its portrait, which only the marchers' part sends; one with no portrait has none.
import { describe, expect, it } from 'vitest';
import { findsStoredOf } from '../characters/findsSeen.ts';
import { carriersOf, inventoryOf } from '../inventory/inventory.ts';
import { charactersInPlayOf } from '../messages/messages.ts';
import { playersSceneOf, readSceneForPlayers } from './sceneForPlayers.ts';

const actor = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id, campaign_id: 'c1', name, kind: 'pc', owner_type: 'user', owner_user_id: `user-${id}`, approval: 'approved', status: 'active', ...more,
});
const lineRow = (id: string, name: string, itemData: Record<string, unknown> = {}) => ({ id, campaign_id: 'c1', actor_id: 'wren', location_id: null, name, qty: 1, item_data: itemData, version: 1 });

describe("the shared readers' parts (P3b)", () => {
  // Purpose 1.
  it('picks the characters in play with the messages read’s filters', () => {
    const actors = [actor('ash', 'Ash'), actor('moss', 'Moss', { status: 'retired' }), actor('pike', 'Pike', { kind: 'hireling' }), actor('reed', 'Reed', { approval: 'draft' }), actor('wren', 'Wren')];
    expect(charactersInPlayOf(actors)).toEqual([
      { id: 'ash', name: 'Ash', ownerUserId: 'user-ash' },
      { id: 'wren', name: 'Wren', ownerUserId: 'user-wren' },
    ]);
  });

  // Purpose 2.
  it('applies a truth only to a line that points at one, and refuses two stashes', () => {
    const truths = [{ line_id: 'l2', name: 'Weir-warden’s ring', body: 'Calms the eels.' }];
    const read = inventoryOf([lineRow('l1', 'Reed rope'), lineRow('l2', 'Grey ring', { truthPiece: 'ring' })], [{ id: 'stash' }], truths)!;
    expect(read.lines.map((l) => l.name)).toEqual(['Reed rope', 'Weir-warden’s ring']);
    expect(read.stashId).toBe('stash');
    // No line points at a truth: none applies, whatever was sent.
    expect(inventoryOf([lineRow('l2', 'Grey ring')], [], truths)!.lines[0]!.name).toBe('Grey ring');
    expect(inventoryOf([], [{ id: 's1' }, { id: 's2' }], [])).toBeNull();
  });

  // Purpose 3.
  it('picks the carriers as loadCarriers does', () => {
    const actors = [actor('ash', 'Ash'), actor('moss', 'Moss', { status: 'archived' }), actor('reed', 'Reed', { approval: 'draft' })];
    expect(carriersOf('c1', actors, [{ id: 'stash', name: 'Party stash' }]).map((c) => c.name)).toEqual(['Ash', 'Party Stash']);
  });

  // Purpose 8.
  it('gives each carrier its portrait from the marchers’ part, and none where it has none', () => {
    const parts = {
      messages: [],
      // An animal is not among the marchers, so it has none.
      actors: [actor('ash', 'Ash'), actor('burr', 'Burr', { kind: 'animal' }), actor('pike', 'Pike', { kind: 'hireling' }), actor('wren', 'Wren')],
      marchers: [actor('wren', 'Wren', { portrait_asset_id: 'asset-wren' }), actor('pike', 'Pike', { kind: 'hireling', portrait_asset_id: 'asset-pike' }), actor('ash', 'Ash', { portrait_asset_id: null })],
      stashes: [{ id: 'stash', name: 'Party stash' }],
    };
    const { carriers } = playersSceneOf({ role: 'player', campaign: {}, parts }, 'c1').shared!;
    expect(carriers.map((c) => [c.name, c.portraitAssetId])).toEqual([['Ash', undefined], ['Burr', undefined], ['Pike', 'asset-pike'], ['Wren', 'asset-wren'], ['Party Stash', undefined]]);
  });

  // Purpose 4.
  it('reads what is new from the parts', () => {
    const parts = {
      actors: [actor('wren', 'Wren')],
      findsSeen: [{ actor_id: 'wren', seen_at: '2026-12-01T10:00:00Z' }],
      members: [{ user_id: 'gm', base_role: 'gm' }],
      purses: [{ id: 'purse-wren', actor_id: 'wren' }, { id: 'purse-ash', actor_id: 'ash' }],
    };
    expect(findsStoredOf('wren', parts)).toEqual({
      actor: { id: 'wren', campaign_id: 'c1', owner_type: 'user', owner_user_id: 'user-wren', approval: 'approved', status: 'active' },
      seenAt: '2026-12-01T10:00:00Z',
      members: parts.members,
      purseId: 'purse-wren',
    });
    expect(findsStoredOf('ash', { ...parts, findsSeen: [] })).toMatchObject({ actor: null, seenAt: null, purseId: 'purse-ash' });
  });

  // Purpose 5.
  it('reads the heading, and no shared part when the answer has none', () => {
    const named = playersSceneOf({ role: 'gm', campaign: { name: 'The Eel Weirs', sigil_asset_id: 'asset-1' }, parts: {} });
    expect(named.heading).toEqual({ name: 'The Eel Weirs', sigilAssetId: 'asset-1' });
    expect(named.shared).toBeNull();
    const own = playersSceneOf({ role: 'player', campaign: { name: 'The Eel Weirs', sigil_asset_id: null }, parts: { messages: [], actors: [actor('wren', 'Wren')], character_play: [{ actor_id: 'wren', uses_spent: { 'Reed whistle': 1 } }] } }, 'c1');
    expect(own.shared!.characters.map((c) => c.name)).toEqual(['Wren']);
    expect(own.shared!.play.get('wren')!.usesSpent).toEqual({ 'Reed whistle': 1 });
  });

  // Purpose 6.
  it('lays what is shown of a magic item over its line, but not over a line shown whole, nor with no such part', () => {
    const parts = {
      messages: [], stashes: [],
      inventory_lines: [lineRow('l1', 'Green glass dagger'), lineRow('l2', 'Grey ring', { truthPiece: 'ring' })],
      item_truths: [{ line_id: 'l2', name: 'Weir-warden’s ring', body: 'Calms the eels.' }],
    };
    const magic_rows_shown = ['l1', 'l2'].map((line_id) => ({ line_id, name: 'Tideglass dagger', properties: [{ lead: 'Keen', text: 'It cuts rope.' }] }));
    const linesOf = (more: Record<string, unknown>) => playersSceneOf({ role: 'player', campaign: {}, parts: { ...parts, ...more } }, 'c1').shared!.inventory!.lines;
    expect(linesOf({ magic_rows_shown }).map((l) => [l.name, l.plainName, l.magicShown?.length])).toEqual([
      ['Tideglass dagger', 'Green glass dagger', 1],
      ['Weir-warden’s ring', undefined, undefined],
    ]);
    // An answer kept on the device from before the part existed.
    expect(linesOf({}).map((l) => l.name)).toEqual(['Green glass dagger', 'Weir-warden’s ring']);
  });

  // Purpose 7.
  it('takes the time, the lights and the finds’ reader from the small answer of the same tick, and nothing else', () => {
    const small = { messages: [], stashes: [], actors: [actor('wren', 'Wren')], purses: [{ id: 'purse-wren', actor_id: 'wren' }], scene_time: { clock: { seconds: 600 } } };
    const answer = (more: Record<string, unknown>) => playersSceneOf({ role: 'player', campaign: {}, parts: { ...small, ...more } }, 'c1', 0);
    // Each part that the small read leaves out has a row here, but the town's lists (townForPlayers.test.ts).
    const left = {
      inventory_lines: [lineRow('l1', 'Reed rope')],
      stashes: [{ id: 'stash-1', name: 'Party stash' }],
      item_truths: [{ line_id: 'l1', name: 'Eel-warden’s rope', body: 'Never frays.' }],
      magic_rows_shown: [{ line_id: 'l1', name: 'Eel-warden’s rope', properties: [{ lead: 'Keen', text: 'It holds.' }] }],
      field_definitions: [{ id: 'field-1', name: 'Omen', kind: 'text' }],
      companies: [{ id: 'company-1', name: 'The First Lantern' }],
      campaign_ways_on: [{ group_number: 1, key: 'way-1', name: 'The Wreck' }],
      visited_place_names: [{ at: 1, group_number: 1, place_id: 'place-1', place_name: 'The Wreck' }],
    };
    const [shown, whole] = [answer({}), answer(left)];
    const [time, finds] = [whole.time, whole.shared!.finds('wren')];
    // What the whole answer gives for the two is what the small one gives: no left-out part is in them.
    expect(shown.time).not.toBeNull();
    expect(shown.time).toEqual(time);
    expect(shown.shared!.finds('wren')).toEqual(finds);
    expect(shown.shared!.lights).toEqual(whole.shared!.lights);
    readSceneForPlayers.first.keep(shown, whole);
    expect(whole.time).toBe(shown.time);
    expect(whole.shared!.finds).toBe(shown.shared!.finds);
    expect(whole.shared!.lights).toBe(shown.shared!.lights);
    expect(whole.shared!.inventory!.lines.map((l) => l.name)).toEqual(['Eel-warden’s rope']);
    expect(whole.shared!.carriers).not.toBe(shown.shared!.carriers);
  });
});
