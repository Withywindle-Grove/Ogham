// A route that opens after a visit is closed on the players' devices too, and a format 3 pack is stored as 3 (spec
// supplement-format, ticket #311, its database half; F5, G-229, I5; the owner's ruling A of 2026-11-30: "visited" is
// anyone in the campaign having stood at the place, on a visit not undone, in an expedition not undone; it stays open).
// Migration 20261201100000_sf_311_ways_on_opens_after.sql. Before it, `campaign_ways_on` sent the closed route to a
// player and a format 3 pack could not be stored as 3. CI's local database (or the TEST project); invented content.
// Each test's purpose is its first comment line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { openRoutes } from '../../src/modules/expedition/moveOnWays.ts';
import { loadRenames } from '../../src/modules/expedition/renamedPlaces.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { readRoute } from '../../src/modules/library/routes.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

// From the jetty (1): a way to the islet (2) and one to the cave (4), always open; and one to the loft (3) that opens
// only once someone has stood in the cave.
const reedPack = () => {
  const row = [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'Reed Cave', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'rc-jetty', name: 'The reed jetty', type: 'area', key: '1', playerView: { text: 'Planks over black water.' } },
        { id: 'rc-islet', name: 'The heron islet', type: 'area', key: '2', playerView: { text: 'Grey birds lift off.' } },
        { id: 'rc-loft', name: 'The net loft', type: 'area', key: '3', playerView: { text: 'Nets hang drying.' } },
        { id: 'rc-cave', name: 'The eel cave', type: 'area', key: '4', playerView: { text: 'A low arch, dripping.' } },
      ],
      routes: [
        // A link the Pack Creator added (#373): the GM's mark, never sent with the ways on.
        { id: 'rc-route-jetty-islet', from: 'rc-jetty', to: 'rc-islet', hidden: false, oneWay: false, added: true, travel: row },
        { id: 'rc-route-jetty-cave', from: 'rc-jetty', to: 'rc-cave', hidden: false, oneWay: false, travel: row },
        { id: 'rc-route-jetty-loft', from: 'rc-jetty', to: 'rc-loft', hidden: false, oneWay: false, opensAfter: 'rc-cave', travel: row },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

type WayRow = { group_number: number; route_id: string };

describe('a route that opens after a visit, on the players’ read (#311; F5, G-229; ruled A, 2026-11-30)', () => {
  let campaign = '';
  let reed = '';
  let tripId = '';
  let mine = 0;
  let theirs = 0;
  let jettyId = '';
  let caveId = '';
  const route: Record<'islet' | 'cave' | 'loft', string> = { islet: '', cave: '', loft: '' };
  const ways = async (person: Person) => must(await person.db.rpc('campaign_ways_on', { campaign })) as WayRow[];
  /** The routes (library row ids) a reader is sent for a group, sorted. */
  const sentFor = async (person: Person, group: number) => (await ways(person)).filter((r) => r.group_number === group).map((r) => r.route_id).sort();
  /** The pack ids of the routes the GM's own reader offers (openRoutes, as Move on and the way out call it). */
  const gmOffers = async () => {
    const routes = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).flatMap((e) => {
      const read = e.packId === reed && e.kind === 'route' ? readRoute(e.packEntryId, e.data) : null;
      return read ? [{ route: read }] : [];
    });
    const renames = (await loadRenames(asDb(world.gm), reed)) ?? new Map<string, string>();
    return ((await openRoutes(asDb(world.gm), campaign, reed, routes, renames)) ?? []).map((r) => r.route.id).sort();
  };
  const rowIdOf = async (kind: string, entryId: string) =>
    must(await world.admin.from('library_entries').select('id').eq('pack_id', reed).eq('kind', kind).eq('pack_entry_id', entryId).single()).id as string;
  const placeOf = async (entryId: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.kind === 'location' && e.packId === reed && e.packEntryId === entryId);
    if (!entry) throw new Error(`no location ${entryId}`);
    return (await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry }))).id;
  };
  const groupOf = async (actorId: string) =>
    Number(must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', campaign).eq('actor_id', actorId).single()).group_number);
  const goTo = (placeId: string, group: number) => ok(as(world.gm, setPlace, { campaignId: campaign, group, name: '', placeId }));
  const showFirstPiece = async (group: number) => {
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, tripId))!.get(group)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
  };
  const caveVisits = async () => must(await world.admin.from('group_places').select('id').eq('campaign_id', campaign).eq('place_id', caveId).eq('undone', false)).map((v) => String(v.id));

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    reed = await ok(as(world.gm, importPack, { pack: reedPack() }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: reed }));
    for (const key of Object.keys(route) as (keyof typeof route)[]) route[key] = await rowIdOf('route', `rc-route-jetty-${key}`);
    jettyId = await placeOf('rc-jetty');
    caveId = await placeOf('rc-cave');
    tripId = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: jettyId }))).id;
    mine = await groupOf(world.wrenId);
    // Player B's character in a group of its own: it is the group that goes to the cave; player A's never does.
    if ((await groupOf(world.ashId)) === mine) {
      await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId: campaign, ownerUserId: world.playerB.id }, group: null }));
    }
    theirs = await groupOf(world.ashId);
    expect(theirs).not.toBe(mine);
    // Player A's group stands at the jetty, shown it, and stays there throughout.
    await showFirstPiece(mine);
  }, 300_000);

  afterAll(async () => {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }, 60_000);

  it('before anyone has stood in the cave, a player is not sent the way to the loft, and the GM’s readers agree', async () => {
    // Purpose: hard rule 5 for a closed way: the players' read leaves out a route whose `opensAfter` place nobody has
    // visited, while the always-open ways from the same place are sent (so its absence is the gate, not an empty read);
    // the GM's own reader (openRoutes) leaves it out too, unchanged, and so does the function when the GM calls it.
    expect(await sentFor(world.playerA, mine)).toEqual([route.islet, route.cave].sort());
    expect(JSON.stringify(await ways(world.playerA))).not.toContain(route.loft);
    expect(JSON.stringify(await ways(world.gm))).not.toContain(route.loft);
    expect(await gmOffers()).toEqual(['rc-route-jetty-cave', 'rc-route-jetty-islet']);
  });

  it('a link the Pack Creator added is sent as any way on, with no mark (#373)', async () => {
    // Purpose: a route marked `added: true` reads as added in the GM's routes reader, but the players' ways on send it
    // as any other way: the way to the islet is sent, and nothing a player reads of the ways on holds `added`.
    const islet = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.packId === reed && e.kind === 'route' && e.packEntryId === 'rc-route-jetty-islet');
    expect(islet && readRoute(islet.packEntryId, islet.data)?.added).toBe(true);
    expect(await sentFor(world.playerA, mine)).toContain(route.islet);
    expect(JSON.stringify(await ways(world.playerA))).not.toContain('added');
  });

  it('a visit to the cave that was undone does not open it', async () => {
    // Purpose: only a visit not undone counts: player B's group stands in the cave and that visit is undone; the way
    // to the loft stays closed for player A and for the GM's reader alike.
    await goTo(caveId, theirs);
    const [visit] = await caveVisits();
    expect(visit).toBeTruthy();
    must(await world.admin.from('group_places').update({ undone: true }).eq('id', visit!).select('id'));
    expect(await caveVisits()).toEqual([]);
    expect(await sentFor(world.playerA, mine)).toEqual([route.islet, route.cave].sort());
    expect(await gmOffers()).toEqual(['rc-route-jetty-cave', 'rc-route-jetty-islet']);
  });

  it('once anyone in the campaign has stood in the cave, every group at the jetty is sent the way, and it stays open', async () => {
    // Purpose: ruled A: a visit by ANY group opens it, so player A's group, which has never been to the cave, is sent
    // the way to the loft once player B's group has stood there; the GM's reader offers it too; and it stays open
    // after that group moves on.
    await goTo(caveId, theirs);
    expect(await sentFor(world.playerA, mine)).toEqual([route.islet, route.cave, route.loft].sort());
    expect(await gmOffers()).toEqual(['rc-route-jetty-cave', 'rc-route-jetty-islet', 'rc-route-jetty-loft']);
    await goTo(jettyId, theirs);
    expect(await sentFor(world.playerA, mine)).toEqual([route.islet, route.cave, route.loft].sort());
    expect(await gmOffers()).toEqual(['rc-route-jetty-cave', 'rc-route-jetty-islet', 'rc-route-jetty-loft']);
    expect(await ways(world.outsider)).toEqual([]);
  });

  it('a format 3 pack is stored as version 3', async () => {
    // Purpose: I5: the library's stored version takes 3 (the check took 1 and 2 only, so #311 stored 3 as 2).
    expect(must(await world.admin.from('packs').select('format_version').eq('id', reed).single()).format_version).toBe(3);
  });
});
