// SB-3 (#881; spec docs/specs/speed-batch.md, SB-3; migration 20261211140000_sb3_881_rules_read_time.sql): a player's
// read of the campaign's library asks which kinds a player may read once per kind, not once per entry. What it reads
// must not change (hard rule 5). TEST project or CI's local database; invented entries. What it checks:
//   * a player reads every entry of a kind players read, and no entry of a kind they don't, nor a closed table, nor a
//     patch that is the GM's; an open table and an open patch reach them;
//   * the GM reads every entry;
//   * a read naming one pack gets that pack's kinds only: a kind found only in another pack lends it nothing;
//   * the outsider reads nothing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let mainPack = '';
let otherPack = '';

// One pack holds a kind of each answer; the other holds a kind players read that the first lacks.
const MAIN_ENTRIES = [
  { kind: 'spell', pack_entry_id: 'sb3-spell-glow', name: 'Reed glow', data: { level: 1 } },
  { kind: 'spell', pack_entry_id: 'sb3-spell-hush', name: 'Fen hush', data: { level: 2 } },
  { kind: 'condition', pack_entry_id: 'sb3-cond-damp', name: 'Damp', data: {} },
  { kind: 'npc', pack_entry_id: 'sb3-npc-hobb', name: 'Hobb the Lantern Warden', data: { gmOnly: false } },
  { kind: 'location', pack_entry_id: 'sb3-loc-quay', name: 'The quay', data: {} },
  { kind: 'table', pack_entry_id: 'sb3-table-open', name: 'Quay names', data: { gmOnly: false, die: 'd4', rows: [{ min: 1, max: 4, result: 'Marda' }] } },
  { kind: 'table', pack_entry_id: 'sb3-table-shut', name: 'Bog lurker lairs', data: { die: 'd4', rows: [{ min: 1, max: 4, result: 'Under the weir' }] } },
  { kind: 'patch', pack_entry_id: 'sb3-patch-open', name: 'Glow, brighter', data: { match: { kind: 'spell', ids: ['sb3-spell-glow'] }, change: { level: { set: 2 } } } },
  { kind: 'patch', pack_entry_id: 'sb3-patch-gm', name: 'Glow, secretly', data: { match: { kind: 'spell', ids: ['sb3-spell-glow'] }, change: { gmOnly: { set: ['level'] } } } },
];
const OTHER_ENTRIES = [{ kind: 'lightType', pack_entry_id: 'sb3-light-rush', name: 'Rushlight', data: { turns: 3 } }];
const PLAYER_SEES = ['sb3-spell-glow', 'sb3-spell-hush', 'sb3-cond-damp', 'sb3-table-open', 'sb3-patch-open'];

type RawEntry = { kind: string; pack_entry_id: string; name: string; data: Record<string, unknown> };

async function importRaw(name: string, entries: RawEntry[]) {
  const made = await world.gm.db.rpc('import_pack', {
    meta: { name, version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
    entries,
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  const id = made.data as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority: 10 }).select());
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  mainPack = await importRaw('Brackwater kinds', MAIN_ENTRIES);
  otherPack = await importRaw('Brackwater lights', OTHER_ENTRIES);
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const libraryAs = async (person: Person, packs?: string[]) => {
  const { data, error } = await person.db.rpc('campaign_library', { campaign: world.campaignId, ...(packs ? { packs } : {}) });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { pack_id: string; pack_entry_id: string }[]).map((e) => e.pack_entry_id).sort();
};

describe('a player\'s library asks about each kind once (SB-3)', () => {
  it('sends a player the kinds players read, an open table and an open patch, and nothing else', async () => {
    // Purpose: the per-kind lookup answers as the per-entry test did: GM-only kinds, a closed table and a GM's patch stay hidden.
    expect(await libraryAs(world.playerA, [mainPack])).toEqual([...PLAYER_SEES].sort());
    expect(await libraryAs(world.playerA)).toEqual([...PLAYER_SEES, 'sb3-light-rush'].sort());
  });

  it('sends the GM every entry', async () => {
    // Purpose: the GM's read is untouched by the lookup.
    expect(await libraryAs(world.gm)).toEqual([...MAIN_ENTRIES, ...OTHER_ENTRIES].map((e) => e.pack_entry_id).sort());
  });

  it('reads only the named packs\' kinds, so another pack\'s kind lends a named pack nothing', async () => {
    // Purpose: the kinds are read from the packs the call names; a read of the other pack alone sends only its light.
    expect(await libraryAs(world.playerA, [otherPack])).toEqual(['sb3-light-rush']);
    expect(await libraryAs(world.playerA, [])).toEqual([]);
  });

  it('sends the outsider nothing', async () => {
    // Purpose: someone outside the campaign reads none of it, whatever the kinds.
    expect(await libraryAs(world.outsider)).toEqual([]);
  });
});
