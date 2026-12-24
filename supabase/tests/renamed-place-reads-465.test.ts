// Ticket #465 (spec supplement-import, sitting C, ruling 3): a place made in play whose pack entry an Update renamed keeps
// its ways on, its shared knowledge and its map number in the town's list, as a player reads them
// (supabase/migrations/20261203235000_renamed_place_reads_465.sql, and 20261203235500_renamed_route_ends_465.sql for the
// ids a route names). Tested on what the database sends a player (hard
// rule 5). TEST project or CI's local database; invented packs, places and words. What it checks, in plain words:
//   * after an Update renames every place of the pack, a player reads exactly what they read before it: the same ways
//     on, names and Area, and the GM the same numbers of them; the same shared sections under the same places' names; the same numbers in the town;
//   * what was closed stays closed: a hidden way, a way that opens after a visit nobody made, an unexplored place's name,
//     a number under "Elsewhere", a section taken back, a place in town the GM hides;
//   * the same where the Update left the pack's routes naming a place by its old id;
//   * a player of another group, and a user who isn't in the campaign, read nothing of the group's through the rename;
//   * an old id that is still one of the pack's places, or that two of its places claim, is no rename; a pack taken off
//     the campaign sends nothing;
//   * the GM can take back a section shared before the rename, share it again and undo each; the GM's sheet says what
//     players read; a second row, under the new id, never keeps a section open.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { loadKnowledgeShares, loadPlayersKnowledge, setKnowledgeShare, shareOf } from '../../src/modules/expedition/placeKnowledge.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { loadPlaceChain, oldIdsOf } from '../../src/modules/expedition/placeRules.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { loadSceneTowns } from '../../src/modules/expedition/townPlaces.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { loadWaysOn } from '../../src/modules/library/waysOn.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I, person: Person = world.gm): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

type Json = Record<string, unknown>;
const row = [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }];

type Names = 'from' | 'to' | 'opensAfter';
/**
 * The fen: after the Update every place has a new id ("…-now") and lists its old one; nothing else differs. `stale`: the
 * ids of places the routes still name as they were.
 */
const fenPack = (renamed: boolean, stale: readonly Names[] = []) => {
  const id = (old: string) => (renamed ? `${old}-now` : old);
  const named = (by: Names, old: string) => (stale.includes(by) ? old : id(old));
  const place = (old: string, rest: Json): Json => ({ id: id(old), ...(renamed ? { replaces: [old] } : {}), ...rest });
  const route = (name: string, to: string, rest: Json = {}): Json => ({ id: `way-${name}`, from: named('from', 'mill'), to: named('to', to), hidden: false, oneWay: false, travel: row, ...rest });
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'The Sedge Fen', version: renamed ? '0.2' : '0.1', kind: 'adventure' },
      locations: [
        place('fen', { name: 'The Sedge Fen (GM)', type: 'site', playerView: { name: 'The Fen', text: 'Black water.' }, gm: { sections: [{ heading: 'The fen', text: 'It drowned in a night.' }] } }),
        place('mill', {
          name: 'The Old Mill',
          type: 'area',
          key: '1',
          parentId: id('fen'),
          playerView: { text: 'A wheel turning.' },
          gm: { sections: [{ heading: 'The miller', text: 'She owes the eels.' }, { heading: 'Under the wheel', text: 'A drowned bell.' }] },
        }),
        place('weir', { name: 'The Weir', type: 'area', key: '2', parentId: id('fen'), playerView: { text: 'Green planks.' }, gm: { sections: [{ heading: 'The weir', text: 'It leaks.' }] } }),
        place('loft', { name: 'The Net Loft', type: 'area', key: '3', parentId: id('fen'), playerView: { text: 'Nets.' } }),
        place('cellar', { name: 'The Cellar', type: 'area', key: '4', parentId: id('fen'), playerView: { text: 'Dark.' } }),
        place('shed', { name: 'The Eel Shed', type: 'area', key: '5', parentId: id('fen'), playerView: { text: 'Salt.' } }),
        place('tor', { name: 'The Tor', type: 'site', playerView: { text: 'A hill.' } }),
        place('cairn', { name: 'The Cairn', type: 'area', key: '9', parentId: id('tor'), playerView: { text: 'Stones.' } }),
      ],
      routes: [
        route('weir', 'weir'),
        // Open: the party has been at the weir. Shut: nobody has been in the cellar. Hidden: the GM's.
        route('loft', 'loft', { opensAfter: named('opensAfter', 'weir') }),
        route('shed', 'shed', { opensAfter: named('opensAfter', 'cellar') }),
        route('cellar', 'cellar', { hidden: true }),
        route('cairn', 'cairn'),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

/** A campaign of its own with this pack, Player A's character in group 1 and Player B's in group 2. */
async function campaignWith(packId: string): Promise<string> {
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Sedge Fen', created_by: world.gm.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const character = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  must(await world.admin.from('actors').insert(character('Odo the Reedcutter', world.playerA)).select());
  const eeler = must(await world.admin.from('actors').insert(character('Bryn the Eeler', world.playerB)).select('id').single()).id as string;
  await ok(chooseGroup, { character: { id: eeler, campaignId, ownerUserId: world.playerB.id }, group: null }, world.playerB);
  expect(Number(must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', campaignId).eq('actor_id', eeler).single()).group_number)).toBe(2);
  await ok(attachPack, { campaignId, packId });
  return campaignId;
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a place whose entry an Update renamed, as a player reads it (#465)', () => {
  let packId = '';
  let campaignId = '';
  let tripId = '';

  /** A reader's ways on. No player is sent a map number (#2045), which each call checks; the one here is the GM's. */
  const ways = async (person: Person = world.playerA) => {
    const [read, forGm] = await Promise.all([person, world.gm].map(async (reader) => (await loadWaysOn(asDb(reader), campaignId)) ?? []));
    expect(read!.filter((w) => w.number !== null)).toEqual([]);
    return read!
      .map((w) => [w.to?.name ?? null, forGm!.find((g) => g.routeId === w.routeId && g.groupNumber === w.groupNumber)!.number, w.elsewhere ? 'elsewhere' : w.areaName])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  };
  const knowledge = async () => ((await loadPlayersKnowledge(asDb(world.playerA), campaignId)) ?? []).map((k) => `${k.placeName}: ${k.section.heading}`).sort();
  const share = (entryId: string, sectionAt: number, on: boolean) => ok(setKnowledgeShare, { campaignId, group: 1, packId, entryId, sectionAt, share: on });
  const undoNewest = async () => {
    const eventId = await latestChange(asDb(world.gm), campaignId, 'placeKnowledge.share', world.gm.id, null);
    if (!eventId) throw new Error('nothing to undo');
    await ok(undoChange, { campaignId, eventId, authorUserId: world.gm.id });
  };
  /** Whether the GM's sheet says a section of a place is shared (the place by the id the campaign stored). */
  const gmSays = async (storedId: string, sectionAt: number) => {
    const chain = (await loadPlaceChain(asDb(world.gm), packId, storedId))!;
    const shares = (await loadKnowledgeShares(asDb(world.gm), campaignId))!;
    return shareOf(shares, { packId, entryId: chain[0]!.entryId, oldIds: oldIdsOf(chain, chain[0]!), sectionAt }) !== null;
  };
  const goAndShow = async (id: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === id)!;
    await ok(setPlace, { campaignId, group: 1, name: '', packEntry: { packId, packEntryId: id, name: entry.name, data: entry.data as Json } });
    const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
    await ok(showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
  };

  const WAYS = [
    ['The Weir', '2', 'The Fen'],
    [null, '3', 'The Fen'],
    [null, null, 'elsewhere'],
  ];
  const SHARED = ['The Fen: The fen', 'The Old Mill: The miller', 'The Weir: The weir'];

  beforeAll(async () => {
    packId = await ok(importPack, { pack: fenPack(false) });
    campaignId = await campaignWith(packId);
    tripId = (await ok(startExpedition, { campaignId, mode: 'dungeon' })).id;
    await goAndShow('weir');
    await goAndShow('mill');
    await share('mill', 0, true);
    await share('weir', 0, true);
    await share('fen', 0, true);
    // Shared, then taken back before the Update.
    await share('mill', 1, true);
    await share('mill', 1, false);
    // What the player reads before the Update.
    expect(await ways()).toEqual(WAYS);
    expect(await knowledge()).toEqual(SHARED);
    await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: fenPack(true) });
    expect(must(await world.admin.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('pack_entry_id', 'mill'))).toEqual([]);
  }, 300_000);

  // Purpose: the ways on are the same after the Update: the explored weir by name, the loft (open since the
  // weir was visited) with none, the cairn under "Elsewhere"; the numbers of the first two for the GM only; never the hidden way or the shut one.
  it('keeps its ways on, and nothing more', async () => {
    expect(await ways()).toEqual(WAYS);
  });

  // Purpose: the same where the Update renamed the places but left its routes naming one by its old id: the place a way
  // starts from, the one it leads to, or the one it opens after. The player keeps every way and name, the GM every number; the hidden
  // way and the one nobody has opened stay closed.
  it.each<[string, Names[]]>([
    ['starts from', ['from']],
    ['leads to', ['to']],
    ['opens after', ['opensAfter']],
    ['starts from, leads to and opens after', ['from', 'to', 'opensAfter']],
  ])('keeps them where a route still names the place it %s by its old id', async (_, stale) => {
    try {
      await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: fenPack(true, stale) });
      expect(await ways()).toEqual(WAYS);
    } finally {
      await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: fenPack(true) });
    }
  });

  // Purpose: the sections shared before the Update still reach the player, under the same places' names; the one taken
  // back does not. Nothing stored was rewritten.
  it('keeps its shared knowledge, and nothing more', async () => {
    expect(await knowledge()).toEqual(SHARED);
    const stored = must(await world.admin.from('knowledge_shares').select('entry_id').eq('campaign_id', campaignId)).map((s) => String(s.entry_id));
    expect(stored.sort()).toEqual(['fen', 'mill', 'mill', 'weir']);
  });

  // Purpose: the GM can take back a section shared before a rename (the command succeeds by the place's old id and by its
  // new one, and the GM's sheet says it is not shared).
  it('the GM can take back a section shared before the rename', async () => {
    for (const id of ['weir', 'weir-now']) {
      await share(id, 0, false);
      expect(await gmSays('weir', 0)).toBe(false);
      await undoNewest();
      expect(await gmSays('weir', 0)).toBe(true);
    }
  });

  // Purpose: a player can't read a section shared before a rename once the GM has taken it back.
  it('a player cannot read it afterwards', async () => {
    expect(await knowledge()).toContain('The Weir: The weir');
    await share('weir', 0, false);
    expect(await knowledge()).not.toContain('The Weir: The weir');
    expect(JSON.stringify(must(await world.playerA.db.rpc('knowledge_for_players', { campaign: campaignId })))).not.toContain('It leaks');
  });

  // Purpose: the same section taken back, undone, shared again and undone: what the player reads follows each step.
  // Taken back by the place's old id or its new one, it is gone for the player; Undo brings it back; shared again it comes back once, and Undo of that closes it. The GM's sheet says
  // what the player reads at each step, and no second row is made.
  it('lets the GM take back a section shared before the Update, share it again and undo each', async () => {
    const miller = 'The Old Mill: The miller';
    const check = async (open: boolean) => {
      expect((await knowledge()).filter((k) => k === miller)).toEqual(open ? [miller] : []);
      expect(await gmSays('mill', 0)).toBe(open);
    };
    await check(true);
    await share('mill-now', 0, false);
    await check(false);
    await undoNewest();
    await check(true);
    await share('mill', 0, false);
    await check(false);
    await share('mill-now', 0, true);
    await check(true);
    await undoNewest();
    await check(false);
    await share('mill-now', 0, true);
    await check(true);
    expect(must(await world.admin.from('knowledge_shares').select('id').eq('campaign_id', campaignId).eq('section_at', 0).in('entry_id', ['mill', 'mill-now'])).length).toBe(1);
  });

  // Purpose: where a second row was made under the new id (an Area shared again after a rename, before this), the newest
  // decides, for the player and on the GM's sheet: taken back there, the old row does not keep the section open; shared,
  // it is sent once.
  it('never lets an old row keep a section open beside a newer one under the new id', async () => {
    const fen = 'The Fen: The fen';
    const newer = must(
      await world.admin
        .from('knowledge_shares')
        .insert({ campaign_id: campaignId, group_number: 1, pack_id: packId, entry_id: 'fen-now', section_at: 0, heading: 'The fen', body: 'It drowned in a night.', shared: true })
        .select('id')
        .single(),
    );
    expect((await knowledge()).filter((k) => k === fen)).toEqual([fen]);
    must(await world.admin.from('knowledge_shares').update({ shared: false }).eq('id', newer.id as string).select('id'));
    expect(await knowledge()).not.toContain(fen);
    expect(await gmSays('fen', 0)).toBe(false);
    // Shared and taken back by the GM's eye: the same answer.
    await share('fen-now', 0, true);
    expect((await knowledge()).filter((k) => k === fen)).toEqual([fen]);
    expect(await gmSays('fen', 0)).toBe(true);
    await share('fen-now', 0, false);
    expect(await knowledge()).not.toContain(fen);
    expect(await gmSays('fen', 0)).toBe(false);
  });

  // Purpose: only the GM shares: a player is refused by the old id and by the new one.
  it('refuses a player, by either id', async () => {
    for (const entry_id of ['mill', 'mill-now']) {
      const { error } = await world.playerA.db.rpc('set_knowledge_share', { campaign: campaignId, group_no: 1, pack: packId, entry_id, section_at: 1, share: true });
      expect(error).not.toBeNull();
    }
    expect(await knowledge()).not.toContain('The Old Mill: Under the wheel');
  });

  // Purpose: an old id two places claim, or that is one of the pack's own places again, is no rename: the player at the
  // mill reads no ways on, and the GM cannot share by that id what it no longer names.
  it('reads no rename where the old id is claimed twice or still in the pack', async () => {
    const other = (pack_entry_id: string, data: Json) => ({ pack_id: packId, kind: 'location', pack_entry_id, name: 'Another mill', data: data as never });
    for (const clash of [other('mill-copy', { replaces: ['mill'] }), other('mill', {})]) {
      const added = must(await world.admin.from('library_entries').insert(clash).select('id').single());
      expect(await ways()).toEqual([]);
      // Claimed twice, the section is nobody's. (Still in the pack, "mill" is that place's own id, as it always was.)
      if (clash.pack_entry_id !== 'mill') expect(await knowledge()).not.toContain('The Old Mill: The miller');
      const { error } = await world.gm.db.rpc('set_knowledge_share', { campaign: campaignId, group_no: 1, pack: packId, entry_id: 'mill', section_at: 1, share: true });
      expect(error).not.toBeNull();
      must(await world.admin.from('library_entries').delete().eq('id', added.id as string).select('id'));
    }
    expect(await ways()).toEqual(WAYS);
  });

  // Purpose: hard rule 5 through the rename: a player of another group at the same renamed place is sent no way until it is
  // shown to that group, then the ways without the name of the weir, which only group 1 explored. A section shared is
  // everyone's in the campaign (Francis, 2026-12-23), so it reaches that player too, through the rename. A signed-in user
  // who isn't in the campaign is sent nothing at all.
  it('sends a player of another group the shared section and none of group 1’s ways, and a user outside the campaign nothing', async () => {
    await share('mill', 0, true);
    expect(await knowledge()).toContain('The Old Mill: The miller');
    const mill = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'mill').single()).id as string;
    // Straight into the table: the GM's own move would show group 2 what was shown there before.
    must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: tripId, group_number: 2, place_id: mill }).select('id'));
    expect(await ways(world.playerB)).toEqual([]);
    const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(2)!;
    await ok(showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
    expect(await ways(world.playerB)).toEqual([
      [null, '2', 'The Fen'],
      [null, '3', 'The Fen'],
      [null, null, 'elsewhere'],
    ]);
    expect(must(await world.playerB.db.rpc('knowledge_for_players', { campaign: campaignId }))).toMatchObject([{ group_number: 2, place_name: 'The Old Mill', heading: 'The miller' }]);
    for (const read of ['campaign_ways_on', 'knowledge_for_players']) expect(must(await world.outsider.db.rpc(read, { campaign: campaignId }))).toEqual([]);
    expect(await ways()).toEqual(WAYS);
  });

  // Purpose: a pack taken off the campaign sends nothing through a rename. Last, as it detaches the pack.
  it('sends nothing of a pack the campaign no longer has', async () => {
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).eq('pack_id', packId).select('id'));
    expect(await ways()).toEqual([]);
    expect(await knowledge()).toEqual([]);
  });
});

describe("a renamed town's list, as a player reads it (#465)", () => {
  // The town of Reedmouth and, in its list: the chapel (a row of its own, number 1), the market (no row: its pack
  // location gives number 3), the cellar (hidden by the GM, number 7). Then all of them are renamed in the pack.
  let packId = '';
  let campaignId = '';
  let townId = '';
  let expedition = '';
  const location = (id: string, renamed: boolean, data: Json) => ({
    pack_id: packId,
    kind: 'location',
    pack_entry_id: renamed ? `${id}-now` : id,
    name: `${id} (GM)`,
    data: { ...data, ...(renamed ? { replaces: [id] } : {}), ...(data.parentId ? { parentId: renamed ? `${String(data.parentId)}-now` : data.parentId } : {}) } as never,
  });
  const locations = (renamed: boolean) => [
    location('reedmouth', renamed, {}),
    location('chapel', renamed, { parentId: 'reedmouth', key: '1' }),
    location('market', renamed, { parentId: 'reedmouth', key: '3', playerView: { name: 'The Reed Market' } }),
    location('cellar', renamed, { parentId: 'reedmouth', key: '7', playerView: { name: 'A cellar' } }),
  ];
  const entry = (name: string, shown = true) => ({ name, kind: 'other', shown, open: true });
  const LIST = { 'place:chapel': entry('Chapel'), 'place:market': entry('Market'), 'place:cellar': entry('Cellar', false) };
  const town = async () => ((await loadSceneTowns(asDb(world.playerA), campaignId))?.get(1)?.places ?? []).map((p) => [p.key, p.name, p.mapNumber]);
  const setList = async (list: Json) => must(await world.admin.from('places').update({ town: list as never }).eq('id', townId).select('id'));
  const SEEN = [
    ['place:chapel', 'A small chapel', '1'],
    ['place:market', 'The Reed Market', '3'],
  ];

  beforeAll(async () => {
    packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reedmouth', kind: 'adventure', format_version: 2 }).select('id').single()).id as string;
    must(await world.admin.from('library_entries').insert(locations(false)).select('id'));
    campaignId = await campaignWith(packId);
    const place = async (more: Json) => must(await world.admin.from('places').insert({ campaign_id: campaignId, pack_id: packId, ...more }).select('id').single()).id as string;
    townId = await place({ name: 'Reedmouth', pack_entry_id: 'reedmouth', safety: 'safe', town: LIST });
    await place({ name: 'Chapel (GM)', players_name: 'A small chapel', pack_entry_id: 'chapel', pack_parent_id: 'reedmouth', pack_key: '1' });
    expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
    const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: townId, kind: 'description', body: 'Stalls by the quay.' }).select('id').single()).id as string;
    const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: expedition, group_number: 1, place_id: townId }).select('id').single()).id as string;
    must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: visit, piece_id: piece, group_number: 1 }).select());
    expect(await town()).toEqual(SEEN);
    must(await world.admin.from('library_entries').delete().eq('pack_id', packId).select('id'));
    must(await world.admin.from('library_entries').insert(locations(true)).select('id'));
  }, 120_000);

  // Purpose: after the rename the same two places come with the same names and numbers; the one the GM hides never.
  it('keeps the map numbers and names, and never a place the GM hides', async () => {
    expect(await town()).toEqual(SEEN);
  });

  // Purpose: a place the GM shows after the rename, under its new id, has its number and its players' name from the row
  // made before it.
  it('reads a place listed under its new id by the row made before the rename', async () => {
    await setList({ 'place:chapel-now': entry('Chapel') });
    expect(await town()).toEqual([['place:chapel-now', 'A small chapel', '1']]);
    await setList(LIST);
  });

  // Purpose: a place shown under any of its ids is shown (town.ts, `entryOf`): the market's old line is read through the
  // rename where the list has its new id too, hidden, and never tells the name the list keeps for the GM (#2077).
  it('reads the old id of a place the list also has, hidden, under its new one', async () => {
    await setList({ 'place:market': entry('Market'), 'place:market-now': entry('Market', false) });
    expect(await town()).toEqual([['place:market', 'The Reed Market', '3']]);
    await setList(LIST);
  });

  // Purpose: hard rule 5 through the rename: a player of another group, at the town but not shown it, and a signed-in user
  // who isn't in the campaign, read nothing of the list group 1 reads.
  it('sends a player of another group, and a user outside the campaign, nothing of the list', async () => {
    // Group 2 came to the town before it was shown to group 1: a town shown before a group comes there opens to it (gp-5, #2019).
    must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: expedition, group_number: 2, place_id: townId, created_at: '2026-12-01T09:00:00Z' }).select('id'));
    for (const person of [world.playerB, world.outsider]) expect(must(await person.db.rpc('scene_town', { campaign: campaignId }))).toEqual([]);
    expect(await town()).toEqual(SEEN);
  });

  // Purpose: an old id two places claim is no rename: the market's line is not sent, as it could only tell the name the
  // list keeps for the GM (#2077). A pack taken off the campaign gives no number. The chapel keeps what its own row holds.
  it('sends no line where two places claim the old id, and no number from a pack taken off the campaign', async () => {
    const other = must(
      await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: 'market-copy', name: 'Another', data: { replaces: ['market'], parentId: 'reedmouth-now', key: '8' } as never }).select('id').single(),
    );
    expect(await town()).toEqual([SEEN[0]]);
    must(await world.admin.from('library_entries').delete().eq('id', other.id as string).select('id'));
    expect(await town()).toEqual(SEEN);
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).eq('pack_id', packId).select('id'));
    expect(await town()).toEqual([SEEN[0], ['place:market', 'The Reed Market', null]]);
  });
});
