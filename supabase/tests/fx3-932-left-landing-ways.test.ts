// No way back to a landing place, on the players' Where to? (fixes loop 3, FX3-2, its players' half: ticket #932; spec
// docs/specs/fixes-loop-3.md, story 7; fx3-1; mockup 77-D, approved 2026-12-09). Migration
// 20261210150000_fx3_932_ways_on_left_landing.sql. Before it, `campaign_ways_on` sent a player the way back to an
// Area's arrival place after the party had left it, while the GM's Where to? (leftLandings.ts, #812) left it out.
// 20261210170000_fx3_932_ways_on_left_landing_group.sql: only the asking group's own visits count as having left.
// CI's local database (or the TEST project); invented content. Each test's purpose is its first comment line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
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

// The Shingle Beach, an Area whose arrival place is the landing (hidden from players, gmOnly, as a pack may write it),
// holds the landing and the dunes; the Gull Cove, an Area with no arrival place, holds the sand. From the dunes, a way
// to the landing and one to the cove's sand.
const shorePack = () => {
  const walk = [{ by: 'row', name: 'Walking', value: 1, unit: 'turn' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { name: 'Shingle Shore', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'ss-beach', name: 'The Shingle Beach', type: 'area', mode: 'pointToPoint', arrivalId: 'ss-landing', gmOnly: ['arrivalId'] },
        { id: 'ss-landing', name: 'The landing stones', type: 'location', parentId: 'ss-beach', key: '1', playerView: { text: 'Wet stones, a mooring ring.' } },
        { id: 'ss-dunes', name: 'The marram dunes', type: 'location', parentId: 'ss-beach', key: '2', playerView: { text: 'Grass hisses in the wind.' } },
        { id: 'ss-cove', name: 'The Gull Cove', type: 'area', mode: 'pointToPoint' },
        { id: 'ss-sand', name: 'The cove sand', type: 'location', parentId: 'ss-cove', key: '3', playerView: { text: 'Gulls on a pale strand.' } },
      ],
      routes: [
        { id: 'ss-route-dunes-landing', from: 'ss-dunes', to: 'ss-landing', hidden: false, oneWay: false, travel: walk },
        { id: 'ss-route-dunes-sand', from: 'ss-dunes', to: 'ss-sand', hidden: false, oneWay: false, travel: walk },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

type WayRow = { group_number: number; route_id: string };

describe('the players’ ways on leave out a landing place the party has left (#932; FX3-2; fx3-1)', () => {
  let campaign = '';
  let shore = '';
  let tripId = '';
  let mine = 0;
  let landingId = '';
  let dunesId = '';
  let sandId = '';
  const route: Record<'landing' | 'sand', string> = { landing: '', sand: '' };
  const ways = async (person: Person) => must(await person.db.rpc('campaign_ways_on', { campaign })) as WayRow[];
  /** The routes (library row ids) a reader is sent for a group, sorted. */
  const sentFor = async (person: Person, group: number) => (await ways(person)).filter((r) => r.group_number === group).map((r) => r.route_id).sort();
  const rowIdOf = async (entryId: string) =>
    must(await world.admin.from('library_entries').select('id').eq('pack_id', shore).eq('kind', 'route').eq('pack_entry_id', entryId).single()).id as string;
  const placeOf = async (entryId: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.kind === 'location' && e.packId === shore && e.packEntryId === entryId);
    if (!entry) throw new Error(`no location ${entryId}`);
    return (await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry }))).id;
  };
  const groupOf = async (actorId: string) =>
    Number(must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', campaign).eq('actor_id', actorId).single()).group_number);
  const goTo = (placeId: string) => ok(as(world.gm, setPlace, { campaignId: campaign, group: mine, name: '', placeId }));
  const visitsTo = async (placeId: string) => must(await world.admin.from('group_places').select('id, moved_on').eq('campaign_id', campaign).eq('place_id', placeId).eq('undone', false));

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    shore = await ok(as(world.gm, importPack, { pack: shorePack() }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: shore }));
    route.landing = await rowIdOf('ss-route-dunes-landing');
    route.sand = await rowIdOf('ss-route-dunes-sand');
    landingId = await placeOf('ss-landing');
    dunesId = await placeOf('ss-dunes');
    sandId = await placeOf('ss-sand');
    // The party starts at the dunes, shown them: it has not yet stood at the landing.
    tripId = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: dunesId }))).id;
    mine = await groupOf(world.wrenId);
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, tripId))!.get(mine)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
  }, 300_000);

  afterAll(async () => {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }, 60_000);

  it('before the party first arrives at the landing, a player is sent the way to it, as today', async () => {
    // Purpose: the rule needs a visit moved on from: with none, the way to the Area's arrival place is sent with the
    // other way from the dunes.
    expect(await sentFor(world.playerA, mine)).toEqual([route.landing, route.sand].sort());
  });

  it('once the party has stood at the landing and moved on, a player is not sent the way back to it', async () => {
    // Purpose: the players' half of fx3-1: the landing is the Beach's arrival place (hidden from players, read whole
    // here) and the party has left it, so the way is not sent, while the way to the sand still is (its absence is the
    // rule, not an empty read); the GM's call of the same function agrees.
    await goTo(landingId);
    await goTo(dunesId);
    expect((await visitsTo(landingId)).map((v) => v.moved_on)).toEqual([true]);
    expect(await sentFor(world.playerA, mine)).toEqual([route.sand]);
    expect(JSON.stringify(await ways(world.gm))).not.toContain(route.landing);
  });

  it('a place left in an Area with no arrival place is sent as today', async () => {
    // Purpose: only an arrival place is left out: the Cove names none, so after the party has stood on its sand and
    // moved on, the way to the sand is still sent.
    await goTo(sandId);
    await goTo(dunesId);
    expect((await visitsTo(sandId)).map((v) => v.moved_on)).toEqual([true]);
    expect(await sentFor(world.playerA, mine)).toEqual([route.sand]);
  });

  it('with the visit to the landing undone, the way to it is sent again', async () => {
    // Purpose: only a visit not undone counts as having left: once the landing's visit is undone, the party has not
    // stood there, and the way is sent as before the first arrival.
    for (const v of await visitsTo(landingId)) must(await world.admin.from('group_places').update({ undone: true }).eq('id', String(v.id)).select('id'));
    expect(await visitsTo(landingId)).toEqual([]);
    expect(await sentFor(world.playerA, mine)).toEqual([route.landing, route.sand].sort());
  });

  it('in a split party, a group that never stood at the landing keeps its way in when the other group leaves it', async () => {
    // Purpose: "left" is the group's own (FX3-2; story 9; fixes loop 3's review, Important 3): player B's character
    // splits off into a group of its own at the dunes, which never stands at the landing; player A's group then stands
    // at the landing and moves on. Player A's group is no longer sent the way back to it; player B's group still is.
    await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId: campaign, ownerUserId: world.playerB.id }, group: null }));
    const theirs = await groupOf(world.ashId);
    expect(theirs).not.toBe(mine);
    await ok(as(world.gm, setPlace, { campaignId: campaign, group: theirs, name: '', placeId: dunesId }));
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, tripId))!.get(theirs)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
    await goTo(landingId);
    await goTo(dunesId);
    const landingVisits = must(await world.admin.from('group_places').select('group_number, moved_on').eq('campaign_id', campaign).eq('place_id', landingId).eq('undone', false));
    expect(landingVisits).toEqual([{ group_number: mine, moved_on: true }]);
    expect(await sentFor(world.playerA, mine)).toEqual([route.sand]);
    expect(await sentFor(world.playerB, theirs)).toEqual([route.landing, route.sand].sort());
    expect(await sentFor(world.gm, theirs)).toEqual([route.landing, route.sand].sort());
  });
});
