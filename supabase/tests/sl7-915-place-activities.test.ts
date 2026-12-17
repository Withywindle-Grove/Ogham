// A place's own activities on the players' Scene (ticket #915, spec docs/specs/scene-loop.md SC4 and SC5; rulings sl-8
// and sb-2; supabase/migrations/20261213060000_sl7_915_place_activities_for_players.sql; hard rule 5). Tested on what the
// DATABASE sends a player, never on what a screen draws. CI's local database or a local stack; invented packs, places and
// words only. What it checks, in plain words:
//   * before the place is shown, its group's player reads no activities row and none of its activities' words;
//   * once shown: one `activities` row for the group, the place's own list, then its Area's, each in the pack's order and
//     words; never the Region's list, never a list of a place not shown;
//   * a place nested inside another Location reads the nearest Area's list, not its parent Location's;
//   * standing at the Area itself, the group reads the Area's own list only (no Region's);
//   * a place with no list in an Area with none sends no row;
//   * a player in another group, and someone outside the campaign, read none of it;
//   * the GM reading as a player reads exactly that player's rows, and scene_for_players carries the row;
//   * a pack taken off the campaign sends no row.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { placeOwnActions } from '../../src/modules/expedition/playerActions.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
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

const act = (id: string, name: string, text: string) => ({ id, name, text });
const GATE = act('sl-gate', 'Lift the sluice gate', 'Two of you on the chain; it rises a hand a turn.');
const WEIR = act('sl-weir', 'Wade the weir', 'Knee-deep and slick with weed.');
const WHEEL = act('mill-wheel', 'Turn the millwheel', 'Two hands on the spoke.');
const LOFT = act('mill-loft', 'Climb to the loft', 'The ladder creaks under one.');
const MOOR = act('moor-cairn', 'Read the cairn marks', 'Old cuts, worn smooth.');
const HATCH = act('uc-hatch', 'Prise the iron hatch', 'It gives with a groan.');

/** An invented adventure: a Region with its own list, an Area with its own, Locations with and without, one nested. */
const millPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { name: 'The Fen Mill', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'fenmoor', name: 'Fenmoor', type: 'region', playerView: { text: 'Flat wet country.' }, playerActions: [MOOR] },
        { id: 'sunken-mill', name: 'The Sunken Mill', type: 'area', parentId: 'fenmoor', playerView: { text: 'A mill half under water.' }, playerActions: [WHEEL, LOFT] },
        { id: 'the-sluice', name: 'The Sluice', type: 'location', key: '1', parentId: 'sunken-mill', playerView: { text: 'Rusted gear over black water.' }, playerActions: [GATE, WEIR] },
        { id: 'the-undercroft', name: 'The Undercroft', type: 'location', key: '2', parentId: 'sunken-mill', playerView: { text: 'Low arches, dripping.' }, playerActions: [HATCH] },
        // Nested in the Sluice, with no list of its own: it reads the Area's, never its parent Location's.
        { id: 'the-ledge', name: 'The Ledge', type: 'location', parentId: 'the-sluice', playerView: { text: 'A narrow shelf above the race.' } },
        // A second Area with no list, and a Location in it with none.
        { id: 'reedbank', name: 'The Reedbank', type: 'area', parentId: 'fenmoor', playerView: { text: 'Reeds over your heads.' } },
        { id: 'the-landing', name: 'The Landing', type: 'location', key: '1', parentId: 'reedbank', playerView: { text: 'A rotten jetty.' } },
        // A place whose list is written as words, not a list: read as none (the pack checker notes it).
        { id: 'the-punt', name: 'The Punt', type: 'location', key: '2', parentId: 'reedbank', playerView: { text: 'A flat boat, half sunk.' }, playerActions: 'Pole across' },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

const entryOf = async (id: string) => {
  const found = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === id);
  if (!found) throw new Error(`no ${id}`);
  return { packId, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> };
};
/** Group 1 moves to a place; the GM shows its first piece unless `show` is false. */
const goTo = async (id: string, show = true) => {
  await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf(id) }));
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
  if (show && !visit.pieces[0]!.shown) await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[0]! }));
};
type CardRow = { group_number: number; kind: string; at: number; place_id: string | null; key: string | null; name: string | null; line: string | null };
const card = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('place_card_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as CardRow[];
/** The group's activities row, read as the client will read it: null when there is none. */
const activitiesOf = async (person: Person) => {
  const rows = (await card(person)).filter((r) => r.kind === 'activities');
  expect(rows.length).toBeLessThanOrEqual(1);
  return rows[0] ? (JSON.parse(rows[0].line ?? '') as { place: unknown; area: unknown }) : null;
};
const namesOf = (sent: { place: unknown; area: unknown } | null) =>
  sent ? placeOwnActions({ playerActions: sent.place }, { playerActions: sent.area }).map((a) => a.name) : [];

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(as(world.gm, importPack, { pack: millPack() }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  tripId = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }))).id;
  // Player B's character goes to a group of its own, which is shown nothing of the mill.
  await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("a shown place's own activities, as the database sends them (sl-8, sb-2)", () => {
  // Purpose (hard rule 5): at the Undercroft, not yet shown, its group's player reads no activities row and none of its
  // activities' words, nor the Area's.
  it('sends no activities for a place not shown', async () => {
    await goTo('the-undercroft', false);
    expect(await activitiesOf(world.playerA)).toBeNull();
    const everything = JSON.stringify(await card(world.playerA));
    for (const never of [HATCH.name, HATCH.text, WHEEL.name, 'playerActions']) expect(everything, never).not.toContain(never);
  });

  // Purpose (sl-8, sb-2): once the Sluice is shown, its group's player reads one activities row: the Sluice's own list,
  // then the Sunken Mill's, each in the pack's order and words; never the Region's, never the Undercroft's (the group
  // stood there, but it was never shown).
  it("sends the place's own activities, then its Area's, in the pack's order", async () => {
    await goTo('the-sluice');
    const sent = await activitiesOf(world.playerA);
    expect(sent).toEqual({ place: [GATE, WEIR], area: [WHEEL, LOFT] });
    expect(namesOf(sent)).toEqual([GATE.name, WEIR.name, WHEEL.name, LOFT.name]);
    const rows = await card(world.playerA);
    const row = rows.find((r) => r.kind === 'activities')!;
    const here = rows.find((r) => r.kind === 'here')!;
    expect([row.group_number, row.at, row.place_id, row.key, row.name]).toEqual([1, 0, here.place_id, null, null]);
    const everything = JSON.stringify(rows);
    for (const never of [MOOR.name, HATCH.name]) expect(everything, never).not.toContain(never);
  });

  // Purpose: another group's player, shown nothing, and someone outside the campaign read none of it.
  it("sends nothing to another group's player or someone outside", async () => {
    expect(await card(world.playerB)).toEqual([]);
    const outside = await world.outsider.db.rpc('place_card_for_players', { campaign: campaignId });
    expect(JSON.stringify(outside.data ?? [])).not.toContain(GATE.name);
  });

  // Purpose (C15f): the GM reading as player A reads exactly player A's rows, the activities row with them, and as
  // player B nothing; scene_for_players carries the same row.
  it('reads the same as that player through the GM, and inside scene_for_players', async () => {
    const theirs = await card(world.playerA);
    expect(await card(world.gm, world.playerA.id)).toEqual(theirs);
    expect(await card(world.gm, world.playerB.id)).toEqual([]);
    const scene = must(await world.playerA.db.rpc('scene_for_players', { campaign: campaignId })) as { parts: { place_card_for_players: CardRow[] } };
    const activities = theirs.filter((r) => r.kind === 'activities');
    expect(activities.length).toBe(1);
    expect(scene.parts.place_card_for_players.filter((r) => r.kind === 'activities')).toEqual(activities);
  });

  // Purpose (lb-19, the one shared rule): a place nested in a Location reads the nearest Area's list, never its parent
  // Location's; it has none of its own.
  it("sends the nearest Area's list to a place nested in a Location", async () => {
    await goTo('the-ledge');
    expect(await activitiesOf(world.playerA)).toEqual({ place: null, area: [WHEEL, LOFT] });
    const everything = JSON.stringify(await card(world.playerA));
    for (const never of [GATE.name, WEIR.name, MOOR.name]) expect(everything, never).not.toContain(never);
  });

  // Purpose (fxl-3, as Knowledge reads it): standing at the Area itself, the group reads the Area's own list only, never
  // its Region's.
  it("sends an Area its own list only, never its Region's", async () => {
    await goTo('sunken-mill');
    expect(await activitiesOf(world.playerA)).toEqual({ place: [WHEEL, LOFT], area: null });
    expect(JSON.stringify(await card(world.playerA))).not.toContain(MOOR.name);
  });

  // Purpose: a place with no list (or one written as something other than a list) in an Area with none sends no row.
  it('sends no row when neither the place nor its Area has a list', async () => {
    await goTo('the-landing');
    expect(await activitiesOf(world.playerA)).toBeNull();
    await goTo('the-punt');
    expect(await activitiesOf(world.playerA)).toBeNull();
    expect(JSON.stringify(await card(world.playerA))).not.toContain('Pole across');
  });

  // Purpose (review of PR 1056, finding 1; hard rule 5; as 20261113200000 for the card's other words): a player reads an
  // activity's link marks as their labels (or the id's words when there is none), never a mark's id, whether in a name, a
  // text or a `{ blocks }` text, on the place's list and on its Area's; and each entry holds only id, name, group, text,
  // source and chance, never another key the pack wrote on it.
  it("sends activities without link-mark ids or keys a player never reads", async () => {
    // Its own invented pack: an Area and a Location in it whose lists carry link marks (in a name, a text and a
    // `{ blocks }` text) and keys beyond the six a player may read.
    const net = {
      id: 'tr-net',
      name: 'Mend the [[npc:wenna-reedwife|Reedwife]] net',
      group: 'Water',
      text: 'Ask [[npc:wenna-reedwife|the Reedwife]] first.',
      source: 'p. 9',
      chance: { die: 'd6', on: [1, 2] },
      gmNote: 'Gnawed through: the eels got out.',
    };
    const pole = { id: 'tr-pole', name: 'Pole along the [[item:eel-spear]]', text: { blocks: [{ kind: 'p', text: 'Mind the [[npc:wenna-reedwife|ferry woman]].' }] } };
    const smoke = { id: 'ew-smoke', name: 'Smoke the [[place:smokehouse-cellar|catch]]', text: 'Hang it over [[item:alder-chips]].', gmSecret: 'The cellar hides the ledger.' };
    const read = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 4,
        meta: { name: 'The Eelworks', version: '0.1', kind: 'adventure' },
        locations: [
          { id: 'eelworks', name: 'The Eelworks', type: 'area', playerView: { text: 'Traps stacked to the eaves.' }, playerActions: [smoke] },
          { id: 'the-trap-room', name: 'The Trap Room', type: 'location', key: '1', parentId: 'eelworks', playerView: { text: 'Wicker everywhere.' }, playerActions: [net, pole] },
        ],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const eelPackId = await ok(as(world.gm, importPack, { pack: read.pack }));
    await ok(as(world.gm, attachPack, { campaignId, packId: eelPackId }));
    const entries = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).filter((e) => e.kind === 'location' && e.packId === eelPackId);
    const room = entries.find((e) => e.packEntryId === 'the-trap-room')!;
    // The GM's own read still holds the marks and the extra keys, so the test proves the players' read removes them.
    const stored = JSON.stringify(entries.map((e) => e.data));
    for (const kept of ['[[npc:wenna-reedwife|Reedwife]]', '[[item:eel-spear]]', 'gmNote', 'gmSecret']) expect(stored, kept).toContain(kept);
    await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: { packId: eelPackId, packEntryId: room.packEntryId, name: room.name, data: room.data as Record<string, unknown> } }));
    const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
    if (!visit.pieces[0]!.shown) await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[0]! }));
    const sent = await activitiesOf(world.playerA);
    expect(sent).toEqual({
      place: [
        { id: 'tr-net', name: 'Mend the Reedwife net', group: 'Water', text: 'Ask the Reedwife first.', source: 'p. 9', chance: { die: 'd6', on: [1, 2] } },
        { id: 'tr-pole', name: 'Pole along the eel spear', text: { blocks: [{ kind: 'p', text: 'Mind the ferry woman.' }] } },
      ],
      area: [{ id: 'ew-smoke', name: 'Smoke the catch', text: 'Hang it over alder chips.' }],
    });
    for (const entry of [...(sent!.place as object[]), ...(sent!.area as object[])])
      for (const key of Object.keys(entry)) expect(['id', 'name', 'group', 'text', 'source', 'chance'], key).toContain(key);
    const scene = must(await world.playerA.db.rpc('scene_for_players', { campaign: campaignId }));
    const everything = JSON.stringify([await card(world.playerA), scene]);
    for (const never of ['wenna-reedwife', 'eel-spear', 'smokehouse-cellar', 'alder-chips', 'gmNote', 'Gnawed through', 'gmSecret', 'hides the ledger'])
      expect(everything, never).not.toContain(never);
    // A mark's opening brackets are looked for in the activities' own words, not in the JSON of the rows around them.
    expect(JSON.stringify(sent), '[[').not.toContain('[[');
  });

  // Purpose: a pack taken off the campaign sends no activities to any player. Last, as it detaches the pack.
  it("sends a detached pack's activities to no player", async () => {
    await goTo('the-sluice');
    expect(await activitiesOf(world.playerA)).not.toBeNull();
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).eq('pack_id', packId).select('id'));
    for (const player of [world.playerA, world.playerB]) expect(await card(player)).toEqual([]);
  });
});
