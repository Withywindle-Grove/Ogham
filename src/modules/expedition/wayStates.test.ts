// A way's state and a lock's key (EB8, ticket #805; spec encounter-loop-b, "A locked way"; elb-6 A): the GM's read of
// who in the party carries a key, and the words the row, the step and the toast say. Invented keys and people only.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadKeysHeld, loadWayStates, WAY_WORDS } from './wayStates.ts';

/** A campaign with an adventure pack (the Salt Quay) and a setting pack (Fen Rules), each with a key; Wren, Ash and Moss in the party. */
function quay() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Salt Ledger', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash');
  const moss = world.addCharacter(campaign, 'Moss');
  for (const [id, kind] of [['pack-quay', 'adventure'], ['pack-fen', 'setting']] as const) {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name: id, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: id, option_choices: {}, overrides: {}, priority: 1 });
  }
  const item = (packId: string, id: string, name: string) => world.tables.library_entries.push({ id: `entry-${packId}-${id}`, pack_id: packId, kind: 'item', pack_entry_id: id, name, data: { id, name } });
  item('pack-quay', 'iron-key', 'Iron key');
  item('pack-fen', 'bone-key', 'Bone key');
  // The setting has an iron key too: the adventure's own is the one its lock names.
  item('pack-fen', 'iron-key', 'Fen iron key');
  let n = 0;
  const line = (packId: string, entryId: string, on: { actor?: string; location?: string }, extra: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({ id: `line-${(n += 1)}`, campaign_id: campaign, actor_id: on.actor ?? null, location_id: on.location ?? null, name: entryId, qty: 1, approval: 'approved', source_pack_id: packId, source_entry_id: entryId, ...extra });
  world.signInAs(gm);
  return { world, campaign, wren, ash, moss, line, db: world.db as unknown as Db };
}

describe('who carries a key (elb-6 A)', () => {
  // Purpose: the step names the key by its item's name in the packs, and everyone in the party with a line of it, by name.
  it('names the key and each person in the party who carries it', async () => {
    const q = quay();
    q.line('pack-quay', 'iron-key', { actor: q.wren });
    q.line('pack-quay', 'iron-key', { actor: q.ash });
    const keys = await loadKeysHeld(q.db, q.campaign, 'pack-quay', ['iron-key', 'bone-key']);
    expect(keys?.get('iron-key')).toEqual({ name: 'Iron key', carriers: ['Ash', 'Wren'] });
    expect(keys?.get('bone-key')).toEqual({ name: 'Bone key', carriers: [] });
  });

  // Purpose: only a person in play carries it: a line in the party stash, a line of none left, a line waiting for the
  // GM's yes, a person benched or not approved, and the setting's own iron key do not count.
  it('counts only a person in play with an approved line of that very item', async () => {
    const q = quay();
    q.line('pack-quay', 'iron-key', { location: 'stash' });
    q.line('pack-quay', 'iron-key', { actor: q.wren }, { qty: 0 });
    q.line('pack-quay', 'iron-key', { actor: q.wren }, { approval: 'pending' });
    q.line('pack-fen', 'iron-key', { actor: q.wren });
    q.line('pack-quay', 'iron-key', { actor: q.ash });
    q.line('pack-quay', 'iron-key', { actor: q.moss });
    q.world.tables.actors.find((a) => a.id === q.ash)!.status = 'benched';
    q.world.tables.actors.find((a) => a.id === q.moss)!.approval = 'pending';
    expect((await loadKeysHeld(q.db, q.campaign, 'pack-quay', ['iron-key']))?.get('iron-key')).toEqual({ name: 'Iron key', carriers: [] });
  });

  // Purpose: only those in the party at the door carry it (review of PR 797, finding 3): someone in a group split off
  // elsewhere does not count, while someone with no group row is with the party.
  it('counts only those in the groups at the door', async () => {
    const q = quay();
    q.line('pack-quay', 'iron-key', { actor: q.wren });
    q.line('pack-quay', 'iron-key', { actor: q.ash });
    q.line('pack-quay', 'iron-key', { actor: q.moss });
    q.world.tables.party_groups.push({ id: 'group-2', campaign_id: q.campaign, number: 2, created_at: '2026-12-09T00:00:00Z' });
    q.world.tables.party_group_members = q.world.tables.party_group_members.filter((m) => m.actor_id !== q.ash && m.actor_id !== q.moss);
    q.world.tables.party_group_members.push({ id: 'member-ash', actor_id: q.ash, campaign_id: q.campaign, group_number: 2, version: 1 });
    expect((await loadKeysHeld(q.db, q.campaign, 'pack-quay', ['iron-key'], new Set([1])))?.get('iron-key')).toEqual({ name: 'Iron key', carriers: ['Moss', 'Wren'] });
    expect((await loadKeysHeld(q.db, q.campaign, 'pack-quay', ['iron-key'], new Set([2])))?.get('iron-key')).toEqual({ name: 'Iron key', carriers: ['Ash'] });
  });

  // Purpose: a key no attached pack has is named nowhere (the step then shows the lock and its note only).
  it('names no key that no pack has', async () => {
    const q = quay();
    expect((await loadKeysHeld(q.db, q.campaign, 'pack-quay', ['brass-key']))?.get('brass-key')).toEqual({ name: null, carriers: [] });
  });
});

describe('the ways opened in a campaign (EB8)', () => {
  // Purpose: the GM's read gives the locks let through and the ways opened, apart, leaving out rows undone.
  it('reads the open locks and the opened ways, not those undone', async () => {
    const q = quay();
    const row = (id: string, route: string, state: string, undone = false) => q.world.tables.way_states.push({ id, campaign_id: q.campaign, pack_id: 'pack-quay', route_entry_id: route, state, label: null, undone });
    row('a', 'to-strongroom', 'open');
    row('b', 'to-gate', 'opened');
    row('c', 'to-loft', 'opened', true);
    const states = await loadWayStates(q.db, q.campaign, 'pack-quay', Promise.resolve([]));
    expect([...states!.open]).toEqual(['to-strongroom']);
    expect([...states!.opened]).toEqual(['to-gate']);
  });
});

describe('the words (69-10 to 69-12; finding 3)', () => {
  // Purpose: the step says who carries the key in a plain sentence, for none, one, two and more.
  it('says who carries the key', () => {
    expect(WAY_WORDS.carriers([])).toBe('No one in the party carries it.');
    expect(WAY_WORDS.carriers(['Wren'])).toBe('Wren carries it.');
    expect(WAY_WORDS.carriers(['Ash', 'Wren'])).toBe('Ash and Wren carry it.');
    expect(WAY_WORDS.carriers(['Ash', 'Moss', 'Wren'])).toBe('Ash, Moss and Wren carry it.');
  });

  // Purpose: a shut lock's row and block name it inside the sentence; a lock with no name still reads plainly.
  it('says a lock is locked, with or without a name', () => {
    expect(WAY_WORDS.lockedRow('The strongroom door')).toBe('Locked: the strongroom door.');
    expect(WAY_WORDS.lockedRow(null)).toBe('Locked.');
    expect(WAY_WORDS.lockedHead(null)).toBe('Locked');
  });

  // Purpose: a way not open gives the pack's words as a sentence, or "Not open." with none.
  it('says what opens a way, or “Not open.”', () => {
    expect(WAY_WORDS.notOpen('when three lamps are lit')).toBe('Not open: when three lamps are lit.');
    expect(WAY_WORDS.notOpen('Once the bell is rung.')).toBe('Not open: Once the bell is rung.');
    expect(WAY_WORDS.notOpen('  ')).toBe('Not open.');
    expect(WAY_WORDS.opened('5. The Reed Gate')).toBe('Opened the way to 5. The Reed Gate.');
  });
});
