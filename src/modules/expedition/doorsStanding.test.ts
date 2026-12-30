// How a level's doors stand on the GM's dungeon map (doorsStanding.ts; #1792). In plain words:
//   * what the GM did to a door, or to a lock Move on let a party through, still counts after a pack update gives the way
//     another id (#1822);
//   * another pack's way with the same id says nothing here, and a door that no way names keeps its own state.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { stepTable } from '../../testing/stepWorlds.ts';
import { loadDoorsKept } from './doorsStanding.ts';

describe('the doors as the GM recorded them', () => {
  // Purpose (#1822): the marks are read under the ways' ids now, this pack's alone; a door with a number is by its grid.
  it('follows a way that a pack update renamed', async () => {
    const world = createFakeDb();
    const t = stepTable(world);
    world.signInAs(t.gm);
    world.tables.packs.push({ id: 'pack-gull', owner_user_id: t.gm, campaign_id: null, name: 'The Gull Tower', version: '2', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: t.campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
    for (const [id, before] of [['gate-now', 'gate-then'], ['lock-now', 'lock-then']] as const) {
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind: 'route', pack_entry_id: id, name: id, removed: false, data: { id, name: id, from: 'a', to: 'b', replaces: [before] } });
    }
    const kept = { campaign_id: t.campaign, undone: false, version: 1, updated_at: '2026-12-20T10:00:00.000Z' };
    const door = { ...kept, grid_id: null, door_number: null };
    world.tables.door_states.push(
      { ...door, id: 'd1', pack_id: 'pack-gull', route_entry_id: 'gate-then', state: 'blocked', under: 'locked' },
      { ...door, id: 'd2', pack_id: 'pack-other', route_entry_id: 'lock-then', state: 'stuck' },
      { ...door, id: 'd3', pack_id: null, route_entry_id: null, grid_id: 'grid-ground', door_number: 2, state: 'locked' },
      { ...door, id: 'd4', pack_id: null, route_entry_id: null, grid_id: 'grid-ground', door_number: 3, state: 'blocked', under: 'stuck' },
    );
    world.tables.way_states.push({ ...kept, id: 'w1', pack_id: 'pack-gull', route_entry_id: 'lock-then', state: 'open' });

    const doors = (await loadDoorsKept(world.db, t.campaign, 'pack-gull'))!;
    expect(doors.ways.get('gate-now')).toBe('blocked');
    expect(doors.ways.has('lock-now')).toBe(false);
    expect(doors.letThrough.has('lock-now')).toBe(true);
    expect([...doors.plain]).toEqual([['grid-ground:2', 'locked'], ['grid-ground:3', 'blocked']]);
    // The state under a block, for Unblock (#1793), by the same keys.
    expect([doors.under.get('gate-now'), doors.under.get('grid-ground:3'), doors.under.get('grid-ground:2')]).toEqual(['locked', 'stuck', undefined]);
  });
});
