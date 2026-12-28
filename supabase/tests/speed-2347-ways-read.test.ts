// #2347: public.campaign_ways_on asks two look-ups less (20270102000070_speed_2347_ways_read.sql), and its answer stays the
// same. TEST project or a local database only; invented places. The other cases of the answer have their own files:
// dec-hd2-ways-on-read, sf-9-…, sf-311-…, eb8-way-states, fx3-932-…, and the shared scenarios on renamed and switched-off ways.
//
// Purposes, one sentence each:
//   - In a dungeon and on a day's travel, with the party in two groups at one place, a group gets the ways on only once
//     something of the place is shown to that group: a hidden way only while the GM shows it, a way that waits for a visit
//     only after it; the GM reads both groups, the GM as a player reads that player's, an outsider nothing.
//   - The function asks where a group is once for each group, and never looks for a place by an empty id: either one, asked
//     again for each way, made the read slow with no other test failing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { revealWay } from '../../src/modules/expedition/dungeonTurn.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

// From the ford: an open way to the mill, a hidden one to the hollow, and one to the tower that waits for a visit to the mill.
const fordPack = () => {
  const travel = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
  const place = (id: string, name: string) => ({ id, name, type: 'area', playerView: { text: `Mist hangs over ${name}.` } });
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'Sedge Ford', version: '0.1', kind: 'adventure' },
      locations: [place('ford', 'The Sedge Ford'), place('mill', 'The Drowned Mill'), place('hollow', 'The Fox Hollow'), place('tower', 'The Bell Tower')],
      routes: [
        { id: 'to-mill', from: 'ford', to: 'mill', hidden: false, oneWay: false, travel },
        { id: 'to-hollow', from: 'ford', to: 'hollow', hidden: true, oneWay: false, travel },
        { id: 'to-tower', from: 'ford', to: 'tower', hidden: false, oneWay: false, opensAfter: 'mill', travel },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

const worlds: World[] = [];
afterAll(async () => {
  for (const world of worlds) {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }
}, 120_000);

describe.each(['dungeon', 'wilderness'] as const)('#2347:the ways on of a split party (%s)', (mode) => {
  let world: World;
  let campaign = '';
  let packId = '';
  let tripId = '';
  let mine = 0;
  let theirs = 0;
  const places: Record<string, string> = {};
  const routes = new Map<string, string>();

  /** The ways one reader is sent, as "group:route", sorted by those words; checks first that they came by group, then route. */
  const sent = async (person: Person, asPlayer?: Person) => {
    const rows = must(await person.db.rpc('campaign_ways_on', { campaign, ...(asPlayer ? { as_player: asPlayer.id } : {}) })) as { group_number: number; route_id: string }[];
    const inOrder = [...rows].sort((a, b) => a.group_number - b.group_number || (a.route_id < b.route_id ? -1 : 1));
    expect(rows.map((r) => r.route_id), 'the order sent').toEqual(inOrder.map((r) => r.route_id));
    return rows.map((r) => `${r.group_number}:${routes.get(r.route_id)}`).sort();
  };
  const everyReader = async () => ({
    playerA: await sent(world.playerA),
    playerB: await sent(world.playerB),
    gm: await sent(world.gm),
    gmAsA: await sent(world.gm, world.playerA),
    gmAsB: await sent(world.gm, world.playerB),
    outsider: await sent(world.outsider),
  });
  /** What every reader is sent when group A has these ways and group B those. */
  const answers = (a: string[], b: string[]) => {
    const [ofA, ofB] = [a.map((r) => `${mine}:${r}`).sort(), b.map((r) => `${theirs}:${r}`).sort()];
    return { playerA: ofA, playerB: ofB, gm: [...ofA, ...ofB].sort(), gmAsA: ofA, gmAsB: ofB, outsider: [] };
  };
  const goTo = (group: number, place: string) => ok(world.gm, setPlace, { campaignId: campaign, group, name: '', placeId: places[place]! });
  const showHere = async (group: number) => {
    const row = (await loadGroupPlaces(asDb(world.gm), campaign, tripId))!.get(group)!;
    await ok(world.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! });
  };
  const groupOf = async (actorId: string) =>
    Number(must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', campaign).eq('actor_id', actorId).single()).group_number);

  beforeAll(async () => {
    world = await buildWorld();
    worlds.push(world);
    campaign = world.campaignId;
    packId = await ok(world.gm, importPack, { pack: fordPack() });
    await ok(world.gm, attachPack, { campaignId: campaign, packId });
    for (const row of must(await world.admin.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'route'))) routes.set(String(row.id), String(row.pack_entry_id));
    const entries = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).filter((e) => e.kind === 'location' && e.packId === packId);
    for (const entry of entries) places[entry.packEntryId] = (await ok(world.gm, placeFromPack, { campaignId: campaign, entry })).id;
    tripId = (await ok(world.gm, startExpedition, { campaignId: campaign, mode, placeId: places.ford! })).id;
    await ok(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId: campaign, ownerUserId: world.playerB.id }, group: null });
    [mine, theirs] = [await groupOf(world.wrenId), await groupOf(world.ashId)];
    expect(theirs).not.toBe(mine);
    await goTo(theirs, 'ford');
  }, 300_000);

  it('sends each group its own ways: none before something is shown to it, no hidden one the GM has not shown, no waiting one before the visit', async () => {
    expect(await everyReader(), 'nothing shown').toEqual(answers([], []));

    await showHere(mine);
    expect(await everyReader(), 'shown to group A alone').toEqual(answers(['to-mill'], []));

    await ok(world.gm, revealWay, { campaignId: campaign, packId, route: 'to-hollow', label: 'The Fox Hollow', shown: true });
    expect(await everyReader(), 'the hidden way shown').toEqual(answers(['to-mill', 'to-hollow'], []));

    await goTo(theirs, 'mill');
    expect(await everyReader(), 'group B has stood in the mill').toEqual(answers(['to-mill', 'to-hollow', 'to-tower'], []));

    await showHere(theirs);
    expect(await everyReader(), 'the mill shown to group B').toEqual(answers(['to-mill', 'to-hollow', 'to-tower'], ['to-mill']));

    await ok(world.gm, revealWay, { campaignId: campaign, packId, route: 'to-hollow', label: 'The Fox Hollow', shown: false });
    expect(await everyReader(), 'the hidden way hidden again').toEqual(answers(['to-mill', 'to-tower'], ['to-mill']));

    await goTo(mine, 'hollow');
    expect(await everyReader(), 'group A at a place with nothing shown').toEqual(answers([], ['to-mill']));
  }, 120_000);
});

describe('#2347:the look-ups of the ways on', () => {
  it('asks where a group is in one place of its text, and never looks for a place by an id that may be empty', () => {
    const [{ body }] = JSON.parse(runSql(sqlTarget(), `select prosrc as body from pg_proc where oid = 'public.campaign_ways_on(uuid, uuid)'::regprocedure`)) as [{ body: string }];
    const code = body.replace(/--.*$/gm, '');
    expect(code.match(/private\.current_group_place\(/g)).toHaveLength(1);
    expect(code).toMatch(/at_shown as materialized \([^;]*?private\.current_group_place\([^;]*?\)\s*select g\.number/);
    expect(code).toContain("private.location_now(here.pack_id, nullif(gate.entry, ''))");
    expect(code).not.toContain('private.location_now(here.pack_id, gate.entry)');
  });
});
