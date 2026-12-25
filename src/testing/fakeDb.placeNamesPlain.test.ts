// The stand-in database sends a place's name to players as words, with no link mark id, as the database does since
// #1302 (hard rule 5; supabase/migrations/20261216200000_fix_1302_place_names_plain.sql, part A, and
// 20261216210000_fix_1302b_more_place_names_plain.sql, part B; review of PR 1305, nit 4, cs-36). The database's own
// test is supabase/tests/link-marks-player-reads.test.ts; this one walks the same name fields through the stand-in,
// which the app's tests read. Invented places and words only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { setKnowledgeShare } from '../modules/expedition/placeKnowledge.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { moveOn } from '../modules/expedition/placeMove.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { toClock } from '../modules/expedition/play.ts';
import { createFakeDb } from './fakeDb.ts';

/** The hidden id every mark names, and the label it shows. */
const SECRET = 'marsh-hag-in-disguise';
const LABEL = 'Old Tom';
const marked = (words: string) => `${words} [[npc:${SECRET}|${LABEL}]] and [[place:${SECRET}]].`;

describe("the stand-in sends a place's name to players as words (#1302)", () => {
  // Purpose: each place name the stand-in's player reads send, here a pack's marked `playerView.name` and a town's
  // marked players' names, reaches the player as words with no mark id or raw mark: part A's scene_pieces,
  // known_places_campaign, scene_town and scene_town_pieces, and part B's place card rows, shared knowledge, rules,
  // encounter check, ways on and moves; and scene_town sorts its lines by the name players read.
  it('sends each place name as words, never a mark id, and sorts the town by them', async () => {
    const world = createFakeDb();
    const registry = createAppRegistry();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Salt Road', gm);
    world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Tansy', { ownerId: sam }));
    const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
    forgetPackPlaces();
    const locations = [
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
        gm: { sections: [{ heading: 'What everyone knows', text: 'The harbour silted in a single winter.' }] },
        rules: [{ id: 'falling-in', name: 'Falling into the harbour', text: 'Cold at once.' }],
        encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
      },
    ];
    world.tables.packs.push({ id: 'pack-salt', owner_user_id: gm, campaign_id: null, name: 'The Salt Marches', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'cp-salt', campaign_id: campaign, pack_id: 'pack-salt', pack_name: 'The Salt Marches', option_choices: {}, overrides: {}, priority: 1 });
    for (const data of locations) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-salt', kind: 'location', pack_entry_id: data.id, name: data.name, data });
    const route = { id: 'jetty-boathouse', from: 'the-jetty', to: 'the-boathouse', type: 'path', hidden: false, oneWay: false, travel: { value: 1, unit: 'turn' } };
    world.tables.library_entries.push({ id: 'entry-route', pack_id: 'pack-salt', kind: 'route', pack_entry_id: route.id, name: route.id, data: route });
    const entryOf = (id: string) => {
      const data = locations.find((l) => l.id === id)!;
      return { packId: 'pack-salt', packEntryId: id, name: data.name, data };
    };
    const must = async (result: Promise<{ ok: boolean }>) => expect((await result).ok).toBe(true);

    // The GM: the boathouse first, shown; one move on to the jetty, shown, and its section shared.
    world.signInAs(gm);
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: null } as never)) as unknown as { data: { id: string } | null };
    const showFirst = async () => {
      const row = (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
      await must(runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! }));
    };
    await must(runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: entryOf('the-boathouse') }));
    await showFirst();
    const jetty = await runCommand(registry, world.db, users.gm, placeFromPack, { campaignId: campaign, entry: entryOf('the-jetty') });
    if (!jetty.ok) throw new Error(jetty.message);
    const clock = toClock(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!);
    await must(runCommand(registry, world.db, users.gm, moveOn, { campaignId: campaign, placeId: jetty.value.id, turns: 1, seconds: 600, clock, way: null }));
    await showFirst();
    // Its picture too: at the place where the group is, only a piece with an eye is sent (#2019).
    const here = world.tables.group_places.find((g) => g.place_id === jetty.value.id)!;
    world.tables.place_pieces.push({ id: 'piece-jetty-picture', campaign_id: campaign, place_id: jetty.value.id, kind: 'picture', body: '', lead: null, undone: false });
    world.tables.piece_shows.push({ id: 'show-jetty-picture', campaign_id: campaign, group_place_id: here.id, piece_id: 'piece-jetty-picture', group_number: 1, shown: true, undone: false, shown_at: String(here.created_at) });
    await must(runCommand(registry, world.db, users.gm, setKnowledgeShare, { campaignId: campaign, group: 1, packId: 'pack-salt', entryId: 'the-jetty', sectionAt: 0, share: true }));

    // A second campaign, its party in a town whose lines
    // and one place in it carry marked names for players ("Zed's forge" sorts after "The well" only as words).
    const town = world.addCampaign('The Fenwick Fair', gm);
    world.addMember(town, sam, 'player', world.addCharacter(town, 'Bramble', { ownerId: sam }));
    const townStarted = (await world.db.rpc('start_expedition' as never, { campaign: town, mode_id: null } as never)) as unknown as { data: { id: string } | null };
    const at = '2026-12-16T12:00:00.000Z';
    // The town's pack still has both places of its lines; neither has a name of its own for players.
    for (const id of ['forge', 'well']) world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-town', kind: 'location', pack_entry_id: id, name: id, data: { id, parentId: 'fenwick' } });
    world.tables.places.push(
      {
        id: 'place-fenwick', campaign_id: town, name: 'Fenwick', players_name: marked('A market town'), pack_id: 'pack-town', pack_entry_id: 'fenwick', pack_parent_id: null, safety: 'safe', undone: false,
        town: {
          'place:forge': { name: `[[npc:${SECRET}|Zed's forge]]`, kind: 'shop', shown: true, open: true },
          'place:well': { name: 'The well', kind: 'other', shown: true, open: true },
          'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown: true, open: true },
        },
      },
      { id: 'place-chapel', campaign_id: town, name: 'The Lantern Chapel', players_name: marked('A small chapel'), pack_id: 'pack-town', pack_entry_id: 'chapel', pack_parent_id: 'fenwick', undone: false },
    );
    world.tables.place_pieces.push(
      { id: 'piece-fenwick', campaign_id: town, place_id: 'place-fenwick', kind: 'description', body: 'Stalls.', lead: null, undone: false },
      { id: 'piece-chapel', campaign_id: town, place_id: 'place-chapel', kind: 'description', body: 'Candles.', lead: null, undone: false },
    );
    world.tables.group_places.push({ id: 'visit-fenwick', campaign_id: town, expedition_id: townStarted.data!.id, group_number: 1, place_id: 'place-fenwick', shown: true, moved_on: false, undone: false, created_at: at });
    // The town's own piece shown on the visit, and the chapel's shown in town (town_piece_shows).
    world.tables.piece_shows.push({ id: 'show-fenwick', campaign_id: town, group_place_id: 'visit-fenwick', piece_id: 'piece-fenwick', group_number: 1, shown: true, undone: false, shown_at: at });
    world.tables.town_piece_shows.push({ id: 'show-chapel', campaign_id: town, group_place_id: 'visit-fenwick', piece_id: 'piece-chapel', shown: true, undone: false, shown_at: at });

    // What Sam reads.
    world.signInAs(sam);
    const read = async (name: string, id: string) => ((await world.db.rpc(name as never, { campaign: id } as never)) as unknown as { data: Record<string, unknown>[] | null }).data ?? [];
    const answers: Record<string, Record<string, unknown>[]> = {};
    for (const name of ['scene_pieces', 'known_places_campaign', 'place_card_for_players', 'knowledge_for_players', 'place_rules_for_players', 'encounter_check_for_players', 'campaign_ways_on', 'party_moves']) {
      answers[name] = await read(name, campaign);
    }
    for (const name of ['scene_town', 'scene_town_pieces']) answers[name] = await read(name, town);
    const fields: [string, string, string?][] = [
      ['scene_pieces', 'place_name'],
      ['known_places_campaign', 'place_name'],
      ['place_card_for_players', 'name', 'here'],
      ['place_card_for_players', 'name', 'trail'],
      ['place_card_for_players', 'name', 'area'],
      ['place_card_for_players', 'name', 'known'],
      ['knowledge_for_players', 'place_name'],
      ['place_rules_for_players', 'place_name'],
      ['encounter_check_for_players', 'place_name'],
      ['campaign_ways_on', 'to_name'],
      ['campaign_ways_on', 'to_area_name'],
      ['party_moves', 'to_name'],
      ['party_moves', 'from_name'],
      ['scene_town', 'place_name'],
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
    // The town's lines as words, sorted by them: the chapel (by its players' name), then "The well" before "Zed's forge",
    // which its raw mark would have put first.
    expect(answers.scene_town!.map((row) => row.name).slice(1)).toEqual(['The well', "Zed's forge"]);
  });
});
