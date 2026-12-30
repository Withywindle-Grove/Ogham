// The players' Scene in one read (Perf P1, #723; docs/specs/performance-store.md, The read functions and Seam 1;
// rulings pa-1, pa-2; sitting B ⚑ 6, ⚑ 15, ⚑ 17; hard rule 5). Tested on what the DATABASE sends, never on what a
// screen draws. TEST project or CI's local database; invented packs, places and words only.
//
// The fixture is the C15f one (c15f-reads-as-player.test.ts), with a way on and a shared map added: the party split in
// two travel groups. Wren's (player A) is at the jetty: a shown piece and picture, a shared section, a rule, a check,
// a way on and the harbour's map shared. Ash's (player B) is in a town: its piece shown and a place in it listed. So
// every part of the answer sends real rows to one of the two players. What it checks, in plain words:
//   * a player's answer equals, part by part, what today's reads give that player, with their role and the tick;
//   * the GM reading as a player gets that player's parts (⚑ 17: tested here, though the GM's view stays off the store);
//   * the campaign's clock and expedition columns are in the answer, its setting columns are not (⚑ 15);
//   * a refusal is a plain marker with no data; no answer (an aborted request) is an error with no data: told apart;
//   * pa-2: a reveal taken back, a group change, a role change and a member removed each drop, on the next read, what
//     the rules take away;
//   * seven callers at once: the slowest time is printed (the stop rule is measured at P3b, #727).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { setKnowledgeShare } from '../../src/modules/expedition/placeKnowledge.ts';
import { hidePiece, loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { showTownPiece } from '../../src/modules/expedition/townParts.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let packId = '';
let tripId = '';
let jettyPictureAsset = '';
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

// The jetty's words (Wren's group) and the town's (Ash's group): each must stay with its own group. The chapel's own
// piece is read by scene_town_pieces, a part of this answer since P3c (#733). The first words of each are a piece with an
// eye where its group is (#2019): the look of the jetty's hazard, and the words kept with the town's picture.
const JETTY = ['Black piles and a slick deck.', 'The harbour silted in a single winter.', 'Falling into the harbour', 'The harbour chart'] as const;
/** The jetty's Knowledge the GM shared: everyone's in the campaign (Francis, 2026-12-23). */
const SHARED = JETTY[1];
const TOWN = ['Stalls under a leaning clock tower.', 'A small chapel'] as const;
const CHAPEL_PIECE = 'Candles in green glass.';

/** An invented adventure: an island Region, a harbour Area, a numbered Location with a rule, a check and a way on. */
const harbourPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Reed Marches', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'saltwick-island', name: 'Saltwick Island', type: 'region', playerView: { text: 'A long grey island.' } },
        { id: 'drowned-harbour', name: 'The Drowned Harbour', type: 'site', parentId: 'saltwick-island', playerView: { text: 'A silted harbour of black water.' } },
        {
          id: 'the-jetty',
          name: 'The Jetty',
          type: 'area',
          key: '1',
          parentId: 'drowned-harbour',
          playerView: { text: 'Tarred boards over black water.' },
          hazards: [{ name: 'The slick deck', appearance: JETTY[0] }],
          gm: { text: { blocks: [{ id: 'planks', p: 'The planks are slick with weed.' }] }, sections: [{ heading: 'What everyone knows', text: JETTY[1] }] },
          rules: [{ id: 'falling-in', name: JETTY[2], text: 'A character in the water is cold at once.' }],
          encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
        },
        { id: 'the-wreck', name: 'The Wreck', type: 'area', key: '2', parentId: 'drowned-harbour', playerView: { text: 'A cog on her side on the bar.' } },
      ],
      routes: [{ id: 'jetty-to-wreck', from: 'the-jetty', to: 'the-wreck', type: 'river', hidden: false, oneWay: false, travel: [{ by: 'row', name: 'Rowing', value: 2, unit: 'turn' }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

/** The parts of the answer, each named for the player function it comes from (its one-argument form is today's read). */
const PARTS = [
  'groups_meeting',
  'scene_pieces',
  'known_places_campaign',
  'scene_town',
  'scene_town_here',
  'place_rules_for_players',
  'place_card_for_players',
  'knowledge_for_players',
  'map_for_players',
  'campaign_ways_on',
  // P3a (#726): the place's check, a part of the time part's; the jetty's check sends it a real row here.
  'encounter_check_for_players',
  // P3c (#733): the town's shown pieces (Places you know); the chapel's piece sends it a real row here.
  'scene_town_pieces',
  // M4 (#1663): each group's way of exploring, and the names of the places it visited.
  'group_exploration',
  'visited_place_names',
  // #1924: the rows of a place's book text the GM shows; the jetty's planks send it a real row here.
  'scene_place_rows',
] as const;

interface Answer {
  role: string;
  as_player: string | null;
  tick: number;
  campaign: Record<string, unknown>;
  parts: Record<string, unknown[]>;
}

/** The read function's answer for this person; an error fails the test. */
const sceneOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('scene_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;
/** What today's reads give this person, one read per part. */
const todaysReads = async (person: Person) => {
  const out: Record<string, unknown[]> = {};
  for (const name of PARTS) out[name] = must(await person.db.rpc(name, { campaign: campaignId })) as unknown[];
  return out;
};
const REFUSED = { refused: true };
const visitOf = async (group: number) => (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(group)!;
const place = async (row: Record<string, unknown>) => must(await world.admin.from('places').insert({ campaign_id: campaignId, ...row }).select('id').single()).id as string;
const piece = async (placeId: string, kind: string, body: string, extra: Record<string, unknown> = {}) =>
  must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: placeId, kind, body, ...extra }).select('id').single()).id as string;
const asset = async (kind: string, name: string, visibility: string) =>
  must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind, name, visibility }).select('id').single()).id as string;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(as(world.gm, importPack, { pack: harbourPack() }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  tripId = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }))).id;
  // Player B's Ash goes to a travel group of its own.
  await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));

  // Group 1, Wren's: the jetty, its hazard's look and its picture shown, a section shared, the harbour's map shared.
  const found = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === 'the-jetty');
  if (!found) throw new Error('no jetty');
  await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: { packId, packEntryId: 'the-jetty', name: found.name, data: found.data as Record<string, unknown> } }));
  const jetty = await visitOf(1);
  await ok(as(world.gm, showPiece, { campaignId, row: jetty, piece: jetty.pieces.find((p) => p.text === JETTY[0])! }));
  await ok(as(world.gm, showBookRow, { campaignId, placeId: jetty.place!.id, group: 1, rowId: 'planks' }));
  jettyPictureAsset = await asset('place', 'The jetty at dusk', 'gm');
  const jettyPicture = await piece(jetty.place!.id, 'picture', 'A picture', { asset_id: jettyPictureAsset, position: -1 });
  must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: jetty.id, piece_id: jettyPicture, group_number: 1 }).select());
  await ok(as(world.gm, setKnowledgeShare, { campaignId, group: 1, packId, entryId: 'the-jetty', sectionAt: 0, share: true }));
  const chart = await asset('map', JETTY[3], 'all');
  must(await world.admin.from('places').update({ map_asset_id: chart }).eq('id', jetty.place!.id).select());

  // Group 2, Ash's: a town with a place in it; the town's piece shown, and the chapel's piece and picture.
  const townPack = crypto.randomUUID();
  const town = await place({
    name: 'Fenwick',
    players_name: 'A market town',
    pack_id: townPack,
    pack_entry_id: 'fenwick',
    safety: 'safe',
    town: { 'place:chapel': { name: TOWN[1], kind: 'other', shown: true, open: true } },
  });
  const chapel = await place({ name: 'The Lantern Chapel', players_name: TOWN[1], pack_id: townPack, pack_entry_id: 'chapel', pack_parent_id: 'fenwick' });
  const townPiece = await piece(town, 'picture', TOWN[0], { asset_id: await asset('place', 'The clock tower', 'gm') });
  const chapelPiece = await piece(chapel, 'description', CHAPEL_PIECE);
  const chapelPicture = await piece(chapel, 'picture', 'A picture', { asset_id: await asset('place', 'The chapel door', 'gm'), position: -1 });
  const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: tripId, group_number: 2, place_id: town }).select('id').single()).id as string;
  must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: visit, piece_id: townPiece, group_number: 2 }).select());
  for (const pieceId of [chapelPiece, chapelPicture]) await ok(as(world.gm, showTownPiece, { campaignId, visitId: visit, pieceId }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("the players' Scene in one read (P1)", () => {
  // Purpose: each player's answer equals, part by part, what today's reads give that player, and between Wren's player
  // and Ash's player every part sends real rows; the answer carries the reader's role and the tick it was read at.
  it("gives each player, part by part, exactly today's reads, with their role and the tick", async () => {
    for (const player of [world.playerA, world.playerB]) {
      const answer = await sceneOf(player);
      // P3a (#726) adds the time part's parts beside these (perf-726-scene-time-parts.test.ts checks them).
      expect(Object.keys(answer.parts)).toEqual(expect.arrayContaining([...PARTS]));
      const today = await todaysReads(player);
      for (const name of PARTS) expect(answer.parts[name], name).toEqual(today[name]);
      expect(answer.role).toBe('player');
      expect(answer.as_player).toBeNull();
      const tick = must(await player.db.from('campaign_ticks').select('tick').eq('campaign_id', campaignId).is('user_id', null).single()) as { tick: number };
      expect(answer.tick).toBe(tick.tick);
    }
    const wrens = await sceneOf(world.playerA);
    const ashs = await sceneOf(world.playerB);
    for (const name of PARTS) expect(wrens.parts[name]!.length + ashs.parts[name]!.length, name).toBeGreaterThan(0);
  });

  // Purpose (#2318, #2336): the two small reads give each reader these same parts, at the same tick, less exactly eight.
  it('#2318:gives each player and the GM the same parts in the two small reads', async () => {
    for (const person of [world.playerA, world.playerB, world.gm]) await smallReadsAsTheWhole(person, campaignId);
  });

  // Purpose (⚑ 17): the GM reading as a player gets that player's parts, not his own; his role stays the GM's.
  it("gives the GM, as each player, that player's parts", async () => {
    for (const player of [world.playerA, world.playerB]) {
      const asThem = await sceneOf(world.gm, player.id);
      // These parts; the time part's table reads are left out when a player is named (P3a, #726).
      const own = (await sceneOf(player)).parts;
      for (const name of PARTS) expect(asThem.parts[name], name).toEqual(own[name]);
      expect(asThem.role).toBe('gm');
      expect(asThem.as_player).toBe(player.id);
    }
    // The split party stays apart both ways, but for the Knowledge shared, which comes without the jetty's name.
    const asWren = JSON.stringify((await sceneOf(world.gm, world.playerA.id)).parts);
    const asAsh = JSON.stringify((await sceneOf(world.gm, world.playerB.id)).parts);
    for (const read of [asWren, asAsh]) expect(read).toContain(SHARED);
    expect(asAsh).not.toContain('The Jetty');
    for (const words of JETTY.filter((w) => w !== SHARED)) {
      expect(asWren, words).toContain(words);
      expect(asAsh, words).not.toContain(words);
    }
    for (const words of TOWN) {
      expect(asAsh, words).toContain(words);
      expect(asWren, words).not.toContain(words);
    }
  });

  // Purpose (#2310): a query plan kept between calls never gives one reader another's answer: Wren's player, the GM,
  // Ash's player, the GM as each of them and somebody outside read in turn, ten times (the database may keep one plan
  // for all after five calls in a connection), and each gets the answer of their own first read. Somebody outside is
  // refused by the whole read, so they ask the four reads made fast there by themselves, and get no row each time.
  it('#2310:gives each reader their own answer again when they read in turn', async () => {
    const fast = ['campaign_ways_on', 'place_card_for_players', 'known_places_campaign', 'encounter_check_for_players'];
    const outside = async () => Promise.all(fast.map(async (name) => must(await world.outsider.db.rpc(name, { campaign: campaignId })) as unknown[]));
    const readers: (() => Promise<unknown>)[] = [
      () => sceneOf(world.playerA),
      () => sceneOf(world.gm),
      () => sceneOf(world.playerB),
      () => sceneOf(world.gm, world.playerA.id),
      outside,
      () => sceneOf(world.gm, world.playerB.id),
    ];
    expect(await outside()).toEqual(fast.map(() => []));
    const first: unknown[] = [];
    for (const read of readers) first.push(await read());
    expect(new Set(first.map((answer) => JSON.stringify(answer))).size).toBe(readers.length);
    for (let turn = 0; turn < 9; turn += 1) for (const [at, read] of readers.entries()) expect(await read(), `turn ${turn}, reader ${at}`).toEqual(first[at]);
  });

  // Purpose (#2469): the members come in one order, by user id, wherever their rows lie in the table: each member's row
  // is written again in turn (the database then puts it in a new place), and the players' answer keeps its order.
  it('#2469:keeps the order of the members when a member’s row is written again', async () => {
    const membersRead = async () => (await sceneOf(world.playerA)).parts.members as { user_id: string; base_role: string }[];
    const inOrder = [...(await membersRead())].sort((a, b) => (a.user_id < b.user_id ? -1 : 1));
    expect(inOrder.length).toBeGreaterThan(1);
    for (const { user_id, base_role } of inOrder) {
      must(await world.admin.from('members').update({ base_role }).eq('campaign_id', campaignId).eq('user_id', user_id).select().single());
      expect(await membersRead(), `after the row of ${user_id}`).toEqual(inOrder);
    }
  });

  // Purpose: a player naming themselves reads as themselves (nobody is named).
  it('reads a player naming themselves as that player', async () => {
    const own = await sceneOf(world.playerA, world.playerA.id);
    expect(own.as_player).toBeNull();
    expect(own.parts).toEqual((await sceneOf(world.playerA)).parts);
  });

  // Purpose (pa-9, ⚑ 14): the scene's pictures stay outside the answer: today's picture read sends Wren's player the
  // jetty's picture, and the answer holds no trace of it.
  it('leaves the scene’s pictures outside', async () => {
    expect(JSON.stringify(must(await world.playerA.db.rpc('scene_pictures', { campaign: campaignId })))).toContain(jettyPictureAsset);
    expect(JSON.stringify(await sceneOf(world.playerA))).not.toContain(jettyPictureAsset);
  });

  // Purpose (⚑ 15): the campaign's clock and expedition columns are in the answer, and (P3b, #727: the top row's
  // heading is in the store) its name and its sigil's id, a text; its settings are not, nor the sigil's file (⚑ 14).
  it("carries the campaign's clock and expedition columns and its heading, not its setting ones", async () => {
    const answer = await sceneOf(world.playerA);
    expect(Object.keys(answer.campaign).sort()).toEqual(['active_night', 'adventure_mode', 'mode', 'name', 'out_day', 'season_not_now_at', 'sigil_asset_id']);
    const row = must(await world.playerA.db.from('campaigns').select('mode, adventure_mode, active_night, out_day, season_not_now_at, name, sigil_asset_id').eq('id', campaignId).single());
    expect(answer.campaign).toEqual(row);
  });

  // Purpose (⚑ 6): a refusal is a plain marker with no data and no error: someone outside, a player naming another
  // player, the GM naming someone not in the campaign. No answer (the request cut off) is an error with no data.
  it('refuses with a plain marker and no data, told apart from no answer', async () => {
    for (const [person, named] of [
      [world.outsider, undefined],
      [world.playerB, world.playerA.id],
      [world.playerA, world.playerB.id],
      [world.gm, world.outsider.id],
    ] as const) {
      const read = await person.db.rpc('scene_for_players', named ? { campaign: campaignId, as_player: named } : { campaign: campaignId });
      expect(read.error).toBeNull();
      expect(read.data).toEqual(REFUSED);
    }
    const cut = await world.playerA.db.rpc('scene_for_players', { campaign: campaignId }).abortSignal(AbortSignal.timeout(1));
    expect(cut.error).not.toBeNull();
    expect(cut.data).toBeNull();
  });

  // Purpose: the time of the read with seven callers at once is printed, for the stop rule (measured at P3b, #727).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const callers = [world.playerA, world.playerB, world.gm, world.playerA, world.playerB, world.playerA, world.playerB];
    const times = await Promise.all(
      callers.map(async (person) => {
        const started = performance.now();
        const answer = await sceneOf(person);
        expect(answer.parts).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`scene_for_players: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});

describe('pa-2: the next read drops what the rules take away', () => {
  // Purpose: a reveal taken back (the GM hides the jetty's piece, stops sharing its section) drops from Wren's next read.
  it('drops a reveal taken back', async () => {
    const before = JSON.stringify((await sceneOf(world.playerA)).parts);
    expect(before).toContain(JETTY[0]);
    expect(before).toContain(JETTY[1]);
    // The jetty's words piece; its picture stays shown, so the visit itself is still shown (its rule and map stay).
    const jetty = await visitOf(1);
    await ok(as(world.gm, hidePiece, { campaignId, row: jetty, piece: jetty.pieces.find((p) => p.text === JETTY[0])! }));
    await ok(as(world.gm, setKnowledgeShare, { campaignId, group: 1, packId, entryId: 'the-jetty', sectionAt: 0, share: false }));
    const after = await sceneOf(world.playerA);
    expect(JSON.stringify(after.parts)).not.toContain(JETTY[0]);
    expect(JSON.stringify(after.parts)).not.toContain(JETTY[1]);
    expect(after.parts.scene_pieces).toEqual(must(await world.playerA.db.rpc('scene_pieces', { campaign: campaignId })));
  });

  // Purpose: a group change (the GM puts Ash in Wren's group, at the jetty) drops the town from Ash's next read and
  // brings the jetty's rule and map.
  it('drops what a group change takes away', async () => {
    const before = JSON.stringify((await sceneOf(world.playerB)).parts);
    for (const words of TOWN) expect(before, words).toContain(words);
    expect(before).not.toContain(JETTY[2]);
    await ok(as(world.gm, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: 1 }));
    const after = JSON.stringify((await sceneOf(world.playerB)).parts);
    for (const words of TOWN) expect(after, words).not.toContain(words);
    for (const words of [JETTY[2], JETTY[3]]) expect(after, words).toContain(words);
  });

  // Purpose: a role change (the GM made a player) drops his reading as a player on the next read: refused.
  it('drops the GM’s reading as a player once he is no longer the GM', async () => {
    expect((await sceneOf(world.gm, world.playerB.id)).parts.place_rules_for_players).not.toEqual([]);
    must(await world.admin.from('members').update({ base_role: 'player' }).eq('campaign_id', campaignId).eq('user_id', world.gm.id).select());
    const read = await world.gm.db.rpc('scene_for_players', { campaign: campaignId, as_player: world.playerB.id });
    expect(read.data).toEqual(REFUSED);
    expect((await sceneOf(world.gm)).role).toBe('player');
    must(await world.admin.from('members').update({ base_role: 'gm' }).eq('campaign_id', campaignId).eq('user_id', world.gm.id).select());
  });

  // Purpose: a member removed (player B) gets the plain refusal on the next read, and nothing of the campaign.
  it('refuses a removed member on the next read', async () => {
    expect((await sceneOf(world.playerB)).role).toBe('player');
    must(await world.admin.from('members').delete().eq('campaign_id', campaignId).eq('user_id', world.playerB.id).select());
    const read = await world.playerB.db.rpc('scene_for_players', { campaign: campaignId });
    expect(read.error).toBeNull();
    expect(read.data).toEqual(REFUSED);
  });
});
