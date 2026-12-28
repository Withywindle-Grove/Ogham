// A link mark's id never reaches a player (retro of the Scene loop, finding 2b; docs/09-decisions-log.md, Standing
// rulings, "A link mark's id is a GM-only fact"; supabase/migrations/20261113200000_players_never_get_link_ids.sql;
// hard rule 5). Three loops in a row found a hidden-fact leak only in review, the last a place's player actions sent
// with their marks whole (#915). This test seeds link marks into the fixture's texts and place names, reads as each
// player through the reads listed in READS (and, in its second part, the name fields listed there), and fails on any
// mark id or any raw `[[` in an answer. A text or read the fixture does not fill is not checked here.
// Tested on what the DATABASE sends, never on what a screen draws. TEST project or CI's local database; invented packs,
// places and words only. Written in a cloud thread; Home One runs it (`npm run test:db`).
//
// The fixture is that of c15f-reads-as-player.test.ts: Wren's group (player A) at the jetty, an adventure Location
// with a shown piece, a shown picture, a shared section, a rule, its own check and an activity; Ash's group (player B)
// in a town, the town's piece shown, a place in town listed, and that place's piece and picture shown. What it checks:
//   * every read sends rows to one of the two players (so no read passes by sending nothing);
//   * no text in any answer, as either player, holds a mark's id or a raw mark (`[[`);
//   * the marks' labels do reach the players, as words;
//   * no place name does either: it passes since #1302 (five name fields sent the mark whole, found by this test;
//     supabase/migrations/20261216200000_fix_1302_place_names_plain.sql).
// A new player read of a place's or the Scene's text belongs in READS. A place's activities reach players as the
// `activities` row of `place_card_for_players` (#915, 20261213060000), already in READS; the jetty's one activity, its
// words marked, is walked there.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { setKnowledgeShare } from '../../src/modules/expedition/placeKnowledge.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { moveOn } from '../../src/modules/expedition/placeMove.ts';
import { showTownPiece } from '../../src/modules/expedition/townParts.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let packId = '';
let tripId = '';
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

/** The hidden id every mark names; it must never reach a player. */
const SECRET = 'marsh-hag-in-disguise';
/** The label every mark shows; it reaches players as words. */
const LABEL = 'Old Tom';
/** Words with a mark in them: a labelled mark, a mark with no label, and one naming another pack. */
const marked = (words: string) => `${words} [[npc:${SECRET}|${LABEL}]] and [[place:${SECRET}]] and [[item:other-pack:${SECRET}|${LABEL}]].`;

/** An invented adventure whose every text holds marks: an island Region, a harbour Area and a Location. */
const harbourPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Reed Marches', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'saltwick-island', name: 'Saltwick Island', type: 'region', playerView: { text: marked('A long grey island.') } },
        { id: 'drowned-harbour', name: 'The Drowned Harbour', type: 'site', parentId: 'saltwick-island', playerView: { text: marked('A silted harbour.') } },
        {
          id: 'the-jetty',
          name: 'The Jetty',
          type: 'area',
          key: '1',
          parentId: 'drowned-harbour',
          playerView: { text: marked('Black piles and a slick deck.') },
          gm: { sections: [{ heading: 'What everyone knows', text: marked('The harbour silted in a single winter.') }] },
          rules: [{ id: 'falling-in', name: 'Falling into the harbour', text: marked('A character in the water is cold at once.') }],
          encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
          playerActions: [{ id: 'jetty-rope', name: marked('Haul the mooring rope'), text: marked('Wet hemp, heavy as a drowned man.') }],
        },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

/**
 * The reads of the players' Scene that c15f-reads-as-player.test.ts lists. `campaign_ways_on`, `party_moves` and
 * `known_places` send nothing for this fixture, so their names are checked in the second part, on a campaign of its own.
 */
const READS = [
  'scene_pieces',
  'scene_pictures',
  'known_places_campaign',
  'place_card_for_players',
  'knowledge_for_players',
  'place_rules_for_players',
  'encounter_check_for_players',
  'scene_town',
  'town_names_for_players',
  'scene_town_pieces',
  'scene_town_pictures',
  // M4 (#1663): the names of the places visited.
  'visited_place_names',
] as const;

/** What each read sends this person for the campaign. An error fails the test. */
const readAll = async (person: Person) => {
  const out: Record<string, unknown[]> = {};
  for (const name of READS) out[name] = must(await person.db.rpc(name, { campaign: campaignId })) as unknown[];
  return out;
};
/**
 * A `place_name` or `name` field in any read's answer. It holds #1302's five place-name fields, and also other `name`
 * fields (a rule's name, the place card's name); the second part checks each place-name field by itself.
 */
const NAME_FIELD = /\.(?:place_name|name)$/;

/** Every read's answer for both players, walked: the paths of strings holding a mark whole, and how many hold a label. */
const leaksOf = async () => {
  let labels = 0;
  const leaks = new Set<string>();
  const walk = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      if (value.includes(SECRET) || value.includes('[[')) leaks.add(path);
      if (value.includes(LABEL)) labels += 1;
    } else if (Array.isArray(value)) value.forEach((item) => walk(item, `${path}[]`));
    else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`);
  };
  for (const player of [world.playerA, world.playerB]) {
    const answers = await readAll(player);
    for (const name of READS) walk(answers[name], name);
  }
  return { leaks: [...leaks].sort(), labels };
};
const place = async (row: Record<string, unknown>) => must(await world.admin.from('places').insert({ campaign_id: campaignId, ...row }).select('id').single()).id as string;
const piece = async (placeId: string, kind: string, body: string, extra: Record<string, unknown> = {}) =>
  must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: placeId, kind, body, ...extra }).select('id').single()).id as string;
const asset = async (name: string) => must(await world.admin.from('assets').insert({ campaign_id: campaignId, kind: 'place', name, visibility: 'gm' }).select('id').single()).id as string;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(as(world.gm, importPack, { pack: harbourPack() }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  tripId = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }))).id;
  await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));

  // Group 1, Wren's: the jetty, its first piece and a picture shown, a section shared.
  const found = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === 'the-jetty');
  if (!found) throw new Error('no jetty');
  await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: { packId, packEntryId: 'the-jetty', name: found.name, data: found.data as Record<string, unknown> } }));
  const jetty = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
  await ok(as(world.gm, showPiece, { campaignId, row: jetty, piece: jetty.pieces[0]! }));
  const jettyPicture = await piece(jetty.place!.id, 'picture', marked('A picture'), { asset_id: await asset('The jetty at dusk'), position: -1 });
  must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: jetty.id, piece_id: jettyPicture, group_number: 1 }).select());
  await ok(as(world.gm, setKnowledgeShare, { campaignId, group: 1, packId, entryId: 'the-jetty', sectionAt: 0, share: true }));

  // Group 2, Ash's: a town with a place in it, every text the GM could type holding marks.
  const townPack = crypto.randomUUID();
  const town = await place({
    name: 'Fenwick',
    players_name: marked('A market town'),
    pack_id: townPack,
    pack_entry_id: 'fenwick',
    safety: 'safe',
    town: { 'place:chapel': { name: marked('A small chapel'), kind: 'other', shown: true, open: true } },
  });
  const chapel = await place({ name: 'The Lantern Chapel', players_name: marked('A small chapel'), pack_id: townPack, pack_entry_id: 'chapel', pack_parent_id: 'fenwick' });
  // A picture's piece: the kind the players' reads send, words and lead-in, while the group is there (#2019).
  const townPiece = await piece(town, 'picture', marked('Stalls under a leaning clock tower.'), { lead: marked('The clock'), asset_id: await asset('The clock tower') });
  const chapelPiece = await piece(chapel, 'description', marked('Candles in green glass.'), { lead: marked('The candles') });
  const chapelPicture = await piece(chapel, 'picture', marked('A picture'), { asset_id: await asset('The chapel door'), position: -1 });
  const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: tripId, group_number: 2, place_id: town }).select('id').single()).id as string;
  must(await world.admin.from('piece_shows').insert({ campaign_id: campaignId, group_place_id: visit, piece_id: townPiece, group_number: 2 }).select());
  for (const pieceId of [chapelPiece, chapelPicture]) await ok(as(world.gm, showTownPiece, { campaignId, visitId: visit, pieceId }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("a link mark's id never reaches a player (Scene retro, finding 2b; hard rule 5)", () => {
  // Purpose: every read of the players' Scene sends rows to one of the two players, so the checks below read real
  // answers, not empty ones.
  it('gets rows from every read for one player or the other', async () => {
    const wrens = await readAll(world.playerA);
    const ashs = await readAll(world.playerB);
    for (const name of READS) expect(wrens[name]!.length + ashs[name]!.length, name).toBeGreaterThan(0);
  });

  // Purpose: no read, as either player, sends a mark's id or a raw mark in a text (a body, a lead, a rule, a shared
  // section, an activity); the marks' labels arrive as words. Every leak is listed, read and field, so one run names
  // them all.
  it('sends no mark id and no raw mark in any text to either player, and sends the labels as words', async () => {
    const { leaks, labels } = await leaksOf();
    expect(leaks.filter((path) => !NAME_FIELD.test(path)), 'the reads and fields that sent a mark whole').toEqual([]);
    expect(labels).toBeGreaterThan(0);
  });

  // Purpose: no read sends a mark whole in a place's name either: the place's name in scene_pieces,
  // known_places_campaign and scene_town_pieces, and the town's and each town line's name in scene_town, reach players
  // as words since #1302.
  it("sends a place's name as words, with no mark id, to either player (#1302)", async () => {
    const { leaks } = await leaksOf();
    expect(leaks.filter((path) => NAME_FIELD.test(path))).toEqual([]);
  });
});

describe("a place's name reaches a player as words, with no mark id (#1302, part B; hard rule 5)", () => {
  // Purpose: a place's name given for players with a link mark in it (a pack's `playerView.name`, as the jetty, the
  // harbour, the island and the boathouse have here) reaches a player as words, with no mark id and no raw mark, in
  // every name field this fixture fills: the place card's here, trail, Area and known rows, the shared knowledge's,
  // the rules' and the encounter check's place, the ways on's far place and its Area, both ends of a move, the old
  // known places read and part A's place names; and the jetty's activity reaches the card's `activities` row as words.
  // Its own campaign, so the move here leaves the fixture above as it is.
  it("sends each place name this fixture fills as words, never a mark id (#1302, part B)", async () => {
    const pack = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'The Salt Marches', version: '0.1', kind: 'adventure' },
        locations: [
          { id: 'saltwick-island', name: 'Saltwick Island', type: 'region', playerView: { name: marked('An island'), text: 'A long grey island.' } },
          { id: 'drowned-harbour', name: 'The Drowned Harbour', type: 'site', parentId: 'saltwick-island', playerView: { name: marked('A harbour'), text: 'A silted harbour.' } },
          { id: 'the-boathouse', name: 'The Boathouse', type: 'area', key: '2', parentId: 'drowned-harbour', playerView: { name: marked('A boathouse'), text: 'Tarred hulls on trestles.' } },
          {
            id: 'the-jetty',
            name: 'The Jetty',
            type: 'area',
            key: '1',
            parentId: 'drowned-harbour',
            playerView: { name: marked('A jetty'), text: 'Black piles and a slick deck.' },
            // Its look is the one piece players read while they are there (#2019), so scene_pieces names the place.
            hazards: [{ name: 'The slick deck', appearance: 'Weed hangs from the boards.' }],
            gm:{ sections: [{ heading: 'What everyone knows', text: 'The harbour silted in a single winter.' }] },
            rules: [{ id: 'falling-in', name: 'Falling into the harbour', text: 'A character in the water is cold at once.' }],
            encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
            playerActions: [{ id: 'jetty-rope', name: marked('Haul the mooring rope'), text: 'Wet hemp.' }],
          },
        ],
        routes: [{ id: 'jetty-boathouse', from: 'the-jetty', to: 'the-boathouse', type: 'path', hidden: false, oneWay: false, travel: { value: 1, unit: 'turn' } }],
      }),
    );
    if (!pack.ok) throw new Error(pack.message);
    // A campaign of its own: the GM and player A, whose character is in group 1, on an expedition.
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Salt Road', created_by: world.gm.id }).select('id').single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: campaign, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    must(await world.admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name: 'Tansy Reedwalker', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 }).select());
    const pack2 = await ok(as(world.gm, importPack, { pack: pack.pack }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: pack2 }));
    const trip = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon' }))).id;
    const entries = (await loadCampaignEntries(asDb(world.gm), campaign)) ?? [];
    const entryOf = (id: string) => {
      const found = entries.find((e) => e.kind === 'location' && e.packId === pack2 && e.packEntryId === id);
      if (!found) throw new Error(`no ${id}`);
      return { packId: pack2, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> };
    };
    const showPieces = async () => {
      const row = (await loadGroupPlaces(asDb(world.gm), campaign, trip))!.get(1)!;
      for (const one of row.pieces) await ok(as(world.gm, showPiece, { campaignId: campaign, row, piece: one }));
    };
    // The boathouse first, shown; then one move on to the jetty, shown, and its section shared.
    await ok(as(world.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: entryOf('the-boathouse') }));
    await showPieces();
    const jetty = await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry: entryOf('the-jetty') }));
    const clock = must(await world.admin.from('campaign_clocks').select('id, campaign_id, seconds, version').eq('campaign_id', campaign).single());
    await ok(
      as(world.gm, moveOn, {
        campaignId: campaign,
        placeId: jetty.id,
        turns: 1,
        seconds: 600,
        clock: { id: String(clock.id), campaignId: campaign, seconds: Number(clock.seconds), version: Number(clock.version) },
        way: null,
      }),
    );
    await showPieces();
    await ok(as(world.gm, setKnowledgeShare, { campaignId: campaign, group: 1, packId: pack2, entryId: 'the-jetty', sectionAt: 0, share: true }));

    // What player A reads here, and what player B reads of the town above (part A's town names).
    const read = async (person: Person, name: string, id: string) => must(await person.db.rpc(name, { campaign: id })) as Record<string, unknown>[];
    const answers: Record<string, Record<string, unknown>[]> = {};
    for (const name of ['scene_pieces', 'known_places_campaign', 'known_places', 'place_card_for_players', 'knowledge_for_players', 'place_rules_for_players', 'encounter_check_for_players', 'campaign_ways_on', 'party_moves']) {
      answers[name] = await read(world.playerA, name, campaign);
    }
    for (const name of ['scene_town', 'scene_town_pieces']) answers[name] = await read(world.playerB, name, campaignId);
    // Each name field, as `read.field` or `read[kind].field`: the rows that fill it must hold the label as words.
    const fields: [string, string, string?][] = [
      ['scene_pieces', 'place_name'],
      ['known_places_campaign', 'place_name'],
      ['known_places', 'place_name'],
      ['place_card_for_players', 'name', 'here'],
      ['place_card_for_players', 'name', 'trail'],
      ['place_card_for_players', 'name', 'area'],
      ['place_card_for_players', 'name', 'known'],
      ['place_card_for_players', 'line', 'activities'],
      ['knowledge_for_players', 'place_name'],
      ['place_rules_for_players', 'place_name'],
      ['encounter_check_for_players', 'place_name'],
      ['campaign_ways_on', 'to_name'],
      ['campaign_ways_on', 'to_area_name'],
      ['party_moves', 'to_name'],
      ['party_moves', 'from_name'],
      ['scene_town', 'place_name'],
      ['scene_town', 'name'],
      ['scene_town_pieces', 'place_name'],
    ];
    const wrong: string[] = [];
    for (const [name, field, kind] of fields) {
      const path = kind ? `${name}[${kind}].${field}` : `${name}.${field}`;
      const values = answers[name]!.filter((row) => !kind || row.kind === kind).map((row) => row[field]);
      if (!values.some((value) => typeof value === 'string' && value.includes(LABEL))) wrong.push(`${path}: no label`);
      if (values.some((value) => typeof value === 'string' && (value.includes(SECRET) || value.includes('[[')))) wrong.push(`${path}: a mark whole`);
    }
    expect(wrong, 'the name fields that did not reach the player as words').toEqual([]);
  });

  // Purpose (#1302, part C; review of part B, Important 3): a rule and an encounter check kept on a place the shown one
  // sits in (the harbour, around the jetty) reach a player with that place's name as the group was shown it (the
  // harbour's own place row, its players' name holding a link mark) as words: the label, never a mark id or a raw mark.
  // The jetty keeps neither, so the harbour's place row decides the name (private.shown_place_name's place-row path).
  it("names a rule's and a check's outer place, from its shown place row, as words (#1302, part C)", async () => {
    const pack = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'The Tide Marches', version: '0.1', kind: 'adventure' },
        locations: [
          { id: 'saltwick-island', name: 'Saltwick Island', type: 'region', playerView: { text: 'A long grey island.' } },
          {
            id: 'drowned-harbour',
            name: 'The Drowned Harbour',
            type: 'site',
            parentId: 'saltwick-island',
            playerView: { name: marked('A harbour'), text: 'A silted harbour.' },
            rules: [{ id: 'falling-in', name: 'Falling into the harbour', text: 'A character in the water is cold at once.' }],
            encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
          },
          { id: 'the-jetty', name: 'The Jetty', type: 'area', key: '1', parentId: 'drowned-harbour', playerView: { name: 'A jetty', text: 'Black piles and a slick deck.' } },
        ],
      }),
    );
    if (!pack.ok) throw new Error(pack.message);
    // A campaign of its own: the GM and player A, whose character is in group 1, on an expedition.
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Tide Road', created_by: world.gm.id }).select('id').single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: campaign, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    must(await world.admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name: 'Sedge Tidewalker', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 }).select());
    const pack3 = await ok(as(world.gm, importPack, { pack: pack.pack }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: pack3 }));
    const trip = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon' }))).id;
    const entries = (await loadCampaignEntries(asDb(world.gm), campaign)) ?? [];
    const entryOf = (id: string) => {
      const found = entries.find((e) => e.kind === 'location' && e.packId === pack3 && e.packEntryId === id);
      if (!found) throw new Error(`no ${id}`);
      return { packId: pack3, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> };
    };
    const showFirstPiece = async () => {
      const row = (await loadGroupPlaces(asDb(world.gm), campaign, trip))!.get(1)!;
      await ok(as(world.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! }));
    };
    // The harbour first, shown (its place row takes the pack's marked players' name); then on to the jetty, shown.
    await ok(as(world.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: entryOf('drowned-harbour') }));
    await showFirstPiece();
    const jetty = await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry: entryOf('the-jetty') }));
    const clock = must(await world.admin.from('campaign_clocks').select('id, campaign_id, seconds, version').eq('campaign_id', campaign).single());
    await ok(
      as(world.gm, moveOn, {
        campaignId: campaign,
        placeId: jetty.id,
        turns: 1,
        seconds: 600,
        clock: { id: String(clock.id), campaignId: campaign, seconds: Number(clock.seconds), version: Number(clock.version) },
        way: null,
      }),
    );
    await showFirstPiece();

    const wrong: string[] = [];
    for (const name of ['place_rules_for_players', 'encounter_check_for_players']) {
      const names = (must(await world.playerA.db.rpc(name, { campaign })) as Record<string, unknown>[]).map((row) => row.place_name);
      if (!names.some((value) => typeof value === 'string' && value.includes('A harbour') && value.includes(LABEL))) wrong.push(`${name}.place_name: not the harbour's label (${JSON.stringify(names)})`);
      if (names.some((value) => typeof value === 'string' && (value.includes(SECRET) || value.includes('[[')))) wrong.push(`${name}.place_name: a mark whole`);
    }
    expect(wrong, "the outer place's names that did not reach the player as words").toEqual([]);
  });
});
