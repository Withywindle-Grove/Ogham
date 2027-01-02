// What players read when a campaign's place is kept under an old id of its pack entry, and that id is in doubt (#2077; hard
// rule 5): two places of the pack claim it, or its one claim has blanks around it or is kept for the GM. Each case runs on
// both databases (src/testing/placeInDoubt.test.ts; supabase/tests/fix-2077-place-in-doubt.test.ts). Every name is
// invented ("The Gull Tower", gullTower.ts; "Heron stair", heron.ts).
import { expect } from 'vitest';
import { loadLevelForPlayers } from '../../modules/expedition/dungeonMaps.ts';
import { sendDoors } from '../../modules/expedition/levelDoors.ts';
import { placeFromPack } from '../../modules/expedition/placeFromPack.ts';
import { addPiece, loadGroupPlaces, showPiece } from '../../modules/expedition/placePlay.ts';
import { loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { updatePack } from '../../modules/library/library.ts';
import type { ReadPack } from '../../modules/library/packFile.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, linesOf, PLACES, readTies, ROAD, sendTies, STAIR, STORE_DOOR, STORE_WAY, tower, towerPack, walkIn, type Tower } from './gullTower.ts';
import { arrive, atTheHeron, everything, heron, heronPack, KNOWLEDGE, share, show } from './heron.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, type ScenarioContext } from './scenario.ts';

/** How the pack writes an old id: the place's own claim, and another place's, if it has one. */
interface Claims {
  own: (id: string) => Row;
  other?: (id: string) => Row;
}
const plain = (id: string): Row => ({ replaces: [id] });
const padded = (id: string): Row => ({ replaces: [` ${id}\u00a0`] });
const kept = (id: string): Row => ({ replaces: [id], gmOnly: ['replaces'] });

const CLAIMS = {
  'one place claims plainly': { own: plain },
  'two places claim plainly': { own: plain, other: plain },
  'a second place claims with blanks around it': { own: plain, other: padded },
  'a second place claims out of the players’ sight': { own: plain, other: kept },
  'one place claims with blanks around it': { own: padded },
  'one place claims out of the players’ sight': { own: kept },
} satisfies Record<string, Claims>;
type Claim = keyof typeof CLAIMS;
const claimsOf = (claim: Claim): Claims => CLAIMS[claim];
/** Whether the GM's device finds the place by the old id: one claim, however the pack writes it. */
const found = (claim: Claim): boolean => claimsOf(claim).other === undefined;

const claiming = (locations: Row[], claim: Claim, own: string, other: string, oldId: string): Row[] => {
  const { own: ownClaim, other: otherClaim } = claimsOf(claim);
  return locations.map((l) => (l.id === own ? { ...l, ...ownClaim(oldId) } : l.id === other && otherClaim ? { ...l, ...otherClaim(oldId) } : l));
};

/**
 * When the pack came to claim the old id so: as first read, or by one Update, which keeps the old entry, marked removed,
 * while a place uses it; or that Update came, and then the older file again, which keeps the new entry so.
 */
type When = 'as first read' | 'by one Update' | 'the older file put back';

/** The pack's places as first read, and as each Update makes them. `own` is the place that had the old id. */
const packs = (when: When, locations: Row[], claim: Claim, own: string, other: string, oldId: string): { first: Row[]; then: Row[][] } => {
  const claimed = claiming(locations, claim, own, other, oldId);
  if (when === 'as first read') return { first: claimed, then: [] };
  const was = (id: unknown) => (id === own ? oldId : id);
  const older = locations.map((l) => ({ ...l, id: was(l.id), ...(l.parentId ? { parentId: was(l.parentId) } : {}) }));
  return { first: older, then: when === 'by one Update' ? [claimed] : [claimed, older] };
};
/** Whether the row under the id now is found by the old id at the end: never once the older file is back. */
const tied = (claim: Claim, when: When): boolean => found(claim) && when !== 'the older file put back';
/** The places, with each link to the one above left at that place's old id, as a pack may write it. */
const linkedByOldId = (locations: Row[], own: string, oldId: string): Row[] => locations.map((l) => (l.parentId === own ? { ...l, parentId: oldId } : l));
/** The GM's Update of the pack a campaign plays from. */
const updateTo = (ctx: ScenarioContext, packId: string, pack: ReadPack) => ctx.as('gm', updatePack, { packId, ownerUserId: ctx.who('gm').userId, pack });

/** The campaign's place of one of the pack's, as the GM makes it or finds it. */
async function fromPack(ctx: ScenarioContext, campaignId: string, id: string): Promise<{ id: string }> {
  const entry = entryByRef(await ctx.read('gm', (db) => loadCampaignEntries(db, campaignId, undefined, async () => {})), 'location', id);
  return ctx.as('gm', placeFromPack, { campaignId, entry: entry! });
}

/** The party stands by the hidden door, and is not sent it: now, nor once the GM's device has sent the dungeon's doors, by either id of the level. */
async function hiddenDoorKept(ctx: ScenarioContext, t: Tower, gridId: string): Promise<void> {
  const kept = async (says: string) => {
    const level = await ctx.read('playerA', (db) => loadLevelForPlayers(db, gridId));
    expect(level?.squares, `the party stands by the hidden door (${ctx.side})`).toContainEqual([5, 0]);
    expect(linesOf(level?.looks ?? []), `the hidden door is not sent, ${says} (${ctx.side})`).not.toContain(JSON.stringify(CISTERN_DOOR.line));
    expect(linesOf(level?.walls ?? []), `it reads as wall, ${says} (${ctx.side})`).toContain(JSON.stringify(CISTERN_DOOR.line));
  };
  await kept('the device not back yet');
  for (const id of ['gt-ground', 'gt-old']) {
    for (const input of await readTies(ctx, t, id)) await ctx.as('gm', sendDoors, input);
    await kept(`the device back at ${id}`);
  }
}

/** A level whose place is kept under the old id, with a hidden way the GM's device has not looked at: its door is not sent. */
async function levelInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, PLACES, claim, 'gt-ground', 'gt-cellar', 'gt-old');
  const routes = [ROAD, STORE_WAY, CISTERN_WAY];
  const t = await tower(ctx, routes, { places: first as typeof PLACES, groundId: 'gt-old' });
  const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
  for (const places of then) await updateTo(ctx, t.packId, towerPack(routes, places as typeof PLACES, '1.0.1'));
  await walkIn(ctx, t, gridId);
  await hiddenDoorKept(ctx, t, gridId);
}

/** The level is kept under its id now, and the older file is put back: the pack keeps the place, marked removed, and its rooms sit under the old id. */
async function olderLevel(ctx: ScenarioContext): Promise<void> {
  const { first, then } = packs('the older file put back', PLACES, 'one place claims plainly', 'gt-ground', 'gt-cellar', 'gt-old');
  const routes = [ROAD, STORE_WAY, CISTERN_WAY];
  const t = await tower(ctx, routes, { places: then[0] as typeof PLACES });
  const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
  await updateTo(ctx, t.packId, towerPack(routes, first as typeof PLACES, '1.0.1'));
  await walkIn(ctx, t, gridId);
  await hiddenDoorKept(ctx, t, gridId);
}

/**
 * The same, with a door that only the rules of #1955 hold back: its way is marked secret with blanks around the word, or the
 * GM's device looked at the way while it was a path, and one Update made it a door.
 */
async function doorsInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, PLACES, claim, 'gt-ground', 'gt-cellar', 'gt-old');
  // The pack is written as JSON, which leaves the point out.
  const noPoint = { ...CISTERN_WAY, door: undefined };
  const waysNow = [ROAD, STORE_WAY, when === 'as first read' ? { ...CISTERN_WAY, type: ' Secret ', hidden: false } : { ...noPoint, type: 'door' }];
  const t = await tower(ctx, then.length ? [ROAD, STORE_WAY, { ...noPoint, type: 'path' }] : waysNow, { places: first as typeof PLACES, groundId: 'gt-old' });
  const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
  if (then.length) await sendTies(ctx, t, 1, 'gt-old');
  for (const places of then) await updateTo(ctx, t.packId, towerPack(waysNow, places as typeof PLACES, '1.0.1'));
  await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
  await hiddenDoorKept(ctx, t, gridId);
}

/** The other way about: the level is kept under its id now, and the hidden way's rooms are linked to it by the old id. */
async function linkInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, linkedByOldId(PLACES, 'gt-ground', 'gt-old'), claim, 'gt-ground', 'gt-cellar', 'gt-old');
  const routes = [ROAD, STORE_WAY, CISTERN_WAY];
  const t = await tower(ctx, routes, { places: first as typeof PLACES });
  // The pack's old entry stays, while a place uses it.
  await ctx.build.place(t.campaign, { name: 'Ground floor, before', pack_id: t.packId, pack_entry_id: 'gt-old' });
  const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
  for (const places of then) await updateTo(ctx, t.packId, towerPack(routes, places as typeof PLACES, '1.0.1'));
  await walkIn(ctx, t, gridId);
  await hiddenDoorKept(ctx, t, gridId);
}

/** The Region has a row under its id now, with a players' name, and the party's place is linked to it by the old id, which an unnamed row keeps. */
async function namedNowInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, linkedByOldId(heron(), 'fen', 'old-fen'), claim, 'fen', 'hut', 'old-fen');
  const h = await atTheHeron(ctx, first);
  await ctx.build.place(h.campaign, { name: 'The Grey Fen', pack_id: h.packId, pack_entry_id: 'old-fen' });
  await ctx.build.place(h.campaign, { name: 'The Grey Fen', players_name: 'The wet country', pack_id: h.packId, pack_entry_id: 'fen' });
  for (const places of then) await updateTo(ctx, h.packId, heronPack(places));
  const gate = await h.place('gate');
  await arrive(ctx, gate);
  await show(ctx, h, gate, 'posts');
  const reads = await everything(ctx, 'playerA', h);
  expect(reads.place_card_for_players.length, `the card says something (${ctx.side})`).toBeGreaterThan(1);
  expect(leaksIn(reads.all, ['Grey Fen']), `its own name (${ctx.side})`).toEqual([]);
  if (tied(claim, when)) expect(reads.place_card_for_players.filter((r) => r.kind === 'trail').map((r) => r.name), `the players' name (${ctx.side})`).toContain('The wet country');
}

/** The Region's row is under a middle id: its file came after the first one and before the last, and now the first one is back. Its own name is told in no read. */
async function middleInDoubt(ctx: ScenarioContext): Promise<void> {
  const file = (id: string, replaces?: string[]): Row[] =>
    heron().map((l) => (l.id === 'fen' ? { ...l, id, ...(replaces ? { replaces } : {}) } : l.parentId === 'fen' ? { ...l, parentId: id } : l));
  const h = await atTheHeron(ctx, file('mid-fen', ['old-fen']));
  await ctx.build.place(h.campaign, { name: 'The Grey Fen', players_name: 'The wet country', pack_id: h.packId, pack_entry_id: 'mid-fen' });
  for (const places of [file('fen', ['old-fen', 'mid-fen']), file('old-fen')]) await updateTo(ctx, h.packId, heronPack(places));
  const gate = await h.place('gate');
  await arrive(ctx, gate);
  await show(ctx, h, gate, 'posts');
  const reads = await everything(ctx, 'playerA', h);
  expect(reads.place_card_for_players.length, `the card says something (${ctx.side})`).toBeGreaterThan(1);
  expect(leaksIn(reads.all, ['Grey Fen']), `its own name (${ctx.side})`).toEqual([]);
}

/** The Region above the party's place is kept under the old id, with a players' name: its own name is told in no read. */
async function nameInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, heron(), claim, 'fen', 'hut', 'old-fen');
  const h = await atTheHeron(ctx, first);
  await ctx.build.place(h.campaign, { name: 'The Grey Fen', players_name: 'The wet country', pack_id: h.packId, pack_entry_id: 'old-fen' });
  for (const places of then) await updateTo(ctx, h.packId, heronPack(places));
  const gate = await h.place('gate');
  await arrive(ctx, gate);
  await show(ctx, h, gate, 'posts');
  const reads = await everything(ctx, 'playerA', h);
  expect(reads.place_card_for_players.length, `the card says something (${ctx.side})`).toBeGreaterThan(1);
  expect(leaksIn(reads.all, ['Grey Fen']), `its own name (${ctx.side})`).toEqual([]);
  if (found(claim)) expect(reads.place_card_for_players.filter((r) => r.kind === 'trail').map((r) => r.name), `the players' name (${ctx.side})`).toContain('The wet country');
}

const CHAPEL = 'The Lantern Chapel of Saint Gloam';
const TOWN: Row[] = [
  { id: 'reedmouth', name: 'Reedmouth', type: 'site', settlement: { size: 'small town' }, playerView: { text: 'Smoke over reed roofs.' } },
  { id: 'chapel', name: CHAPEL, type: 'area', parentId: 'reedmouth', playerView: { name: 'A small chapel', text: 'Squat grey stone.' } },
  { id: 'smithy', name: "Orla's smithy", type: 'area', parentId: 'reedmouth' },
  { id: 'mill', name: 'The mill', type: 'site' },
];
const line = (name: string) => ({ name, kind: 'other', shown: true, open: true });

/** Reedmouth kept under `townId`, something of it shown, its list `town`, and other `places` made; what reads the names Player A is sent in the list. */
async function inTown(ctx: ScenarioContext, locations: Row[], townId: string, town: Record<string, ReturnType<typeof line>>, places: Row[] = []) {
  const h = await atTheHeron(ctx, locations);
  const campaignId = h.campaign.id;
  const reedmouth = await ctx.build.place(h.campaign, { name: 'Reedmouth', pack_id: h.packId, pack_entry_id: townId, settlement: { size: 'small town' }, town });
  // The smithy has a row of its own, made under the town's id of now, with the GM's name for players.
  await ctx.build.place(h.campaign, { name: "Orla's smithy", players_name: 'The forge', pack_id: h.packId, pack_entry_id: 'smithy', pack_parent_id: 'reedmouth' });
  for (const place of places) await ctx.build.place(h.campaign, { ...place, pack_id: h.packId });
  await arrive(ctx, reedmouth);
  await ctx.as('gm', addPiece, { campaignId, placeId: reedmouth.id, kind: 'description', text: 'Smoke over reed roofs.' });
  const [trip] = await ctx.stored('expeditions', { campaign_id: campaignId });
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, String(trip!.id))))!.get(1)!;
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
  const names = async () => {
    const rows = await ctx.read('playerA', async (db) => ((await db.rpc('scene_town', { campaign: campaignId })).data ?? []) as Row[]);
    return rows.map((r) => r.name);
  };
  return { ...h, names };
}

/** The chapel's own row, under its old id, with the name the GM gave it for players. */
const QUIET_HOUSE: Row = { name: CHAPEL, players_name: 'The quiet house', pack_entry_id: 'old-chapel', pack_parent_id: 'reedmouth' };

/** The town's list has a place under its id now, whose row, with a players' name, is kept under the old id: that name or no line. */
async function rowInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, TOWN, claim, 'chapel', 'mill', 'old-chapel');
  const t = await inTown(ctx, first, 'reedmouth', { 'place:chapel': line(CHAPEL), 'service:buy-gear': line('The Chandler') }, [QUIET_HOUSE]);
  for (const places of then) await updateTo(ctx, t.packId, heronPack(places));
  expect(await t.names(), `the row's players' name or no line (${ctx.side})`).toEqual(found(claim) ? ['The Chandler', 'The quiet house'] : ['The Chandler']);
}

/** The town's list has a place under its old id, whose row there has no players' name; a second row, under the id now, has one: that name or no line. */
async function oldLineInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const { first, then } = packs(when, TOWN, claim, 'chapel', 'mill', 'old-chapel');
  const unnamed: Row = { name: CHAPEL, pack_entry_id: 'old-chapel', pack_parent_id: 'reedmouth' };
  const t = await inTown(ctx, first, 'reedmouth', { 'place:old-chapel': line(CHAPEL), 'service:buy-gear': line('The Chandler') }, [unnamed, { ...QUIET_HOUSE, pack_entry_id: 'chapel' }]);
  for (const places of then) await updateTo(ctx, t.packId, heronPack(places));
  expect(await t.names(), `the second row's players' name or no line (${ctx.side})`).toEqual(tied(claim, when) ? ['The Chandler', 'The quiet house'] : ['The Chandler']);
}

/**
 * The list has the place under its id now, its row is under the old one, the pack gives it no name for players, and the GM opens it from the pack, which makes a second row
 * where the old id is in doubt: the GM's own name is not told, and once one place claims the id, the players' name is.
 */
async function openedInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const nameless = TOWN.map((l) => (l.id === 'chapel' ? { ...l, playerView: { text: 'Squat grey stone.' } } : l));
  const { first, then } = packs(when, nameless, claim, 'chapel', 'mill', 'old-chapel');
  const t = await inTown(ctx, first, 'reedmouth', { 'place:chapel': line(CHAPEL), 'service:buy-gear': line('The Chandler') }, [QUIET_HOUSE]);
  for (const places of then) await updateTo(ctx, t.packId, heronPack(places));
  await fromPack(ctx, t.campaign.id, 'chapel');
  const chapels = (await ctx.stored('places', { campaign_id: t.campaign.id })).filter((p) => p.name === CHAPEL);
  expect(chapels, `a second row only where the old id is in doubt (${ctx.side})`).toHaveLength(found(claim) ? 1 : 2);
  expect(await t.names(), `the row's players' name or no line (${ctx.side})`).toEqual(found(claim) ? ['The Chandler', 'The quiet house'] : ['The Chandler']);
  // The mill's own words change too: the database keeps the GM's part of an entry whose open part is the same as before.
  const written = nameless.map((l) => (l.id === 'mill' ? { ...l, playerView: { text: 'Sails at rest.' } } : l));
  await updateTo(ctx, t.packId, heronPack(claiming(written, 'one place claims plainly', 'chapel', 'mill', 'old-chapel')));
  expect(await t.names(), `one claim: the players' name of either row (${ctx.side})`).toEqual(['The Chandler', 'The quiet house']);
}

/**
 * The Area a way leads to is kept under the old id, with a players' name: the way names it so, or by no name. A second way
 * there, marked secret with blanks around the word (#1955), is not sent.
 */
async function areaInDoubt(ctx: ScenarioContext, claim: Claim, when: When): Promise<void> {
  const routes = [ROAD, STAIR, { ...STAIR, id: 'gt-crack', type: ' Secret ' }];
  const named = PLACES.map((p) => (p.id === 'gt' ? { ...p, playerView: { name: 'A tall white tower' } } : p.id === 'gt-hall' ? { ...p, playerView: { text: 'Nets on hooks.' } } : p));
  const { first, then } = packs(when, named, claim, 'gt', 'gt-moor', 'gt-was');
  const t = await tower(ctx, routes, { places: first as typeof PLACES });
  const campaignId = t.campaign.id;
  await ctx.build.place(t.campaign, { name: 'The Gull Tower', players_name: 'The old light', pack_id: t.packId, pack_entry_id: 'gt-was' });
  for (const places of then) await updateTo(ctx, t.packId, towerPack(routes, places as typeof PLACES, '1.0.1'));
  const hall = await fromPack(ctx, campaignId, 'gt-hall');
  await ctx.build.visit({ ...hall, campaignId, name: 'Gate hall' });
  const [trip] = await ctx.stored('expeditions', { campaign_id: campaignId });
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, String(trip!.id))))!.get(1)!;
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
  const rows = await ctx.read('playerA', async (db) => ((await db.rpc('campaign_ways_on', { campaign: campaignId })).data ?? []) as Row[]);
  const stair = rows.filter((r) => r.elsewhere === false).map((r) => r.to_area_name);
  expect(stair, `the one way to the cellar names the tower as the GM did, or not at all (${ctx.side})`).toEqual([found(claim) ? 'The old light' : null]);
}

/** The town's place is kept under the old id: each place in it has its players' name, never the one the list keeps for the GM. */
async function townInDoubt(ctx: ScenarioContext, claim: Claim): Promise<void> {
  const { names } = await inTown(ctx, claiming(TOWN, claim, 'reedmouth', 'mill', 'old-reedmouth'), 'old-reedmouth', { 'place:chapel': line(CHAPEL), 'place:smithy': line("Orla's smithy") });
  expect(await names(), `the players' names (${ctx.side})`).toEqual(['A small chapel', 'The forge']);
}

/** The town's list has a place under its old id: its players' name where the place is found, no line where it is not. */
async function lineInDoubt(ctx: ScenarioContext, claim: Claim): Promise<void> {
  const { names } = await inTown(ctx, claiming(TOWN, claim, 'chapel', 'mill', 'old-chapel'), 'reedmouth', { 'place:old-chapel': line(CHAPEL), 'service:buy-gear': line('The Chandler') });
  expect(await names(), `the players' name or no line (${ctx.side})`).toEqual(found(claim) ? ['A small chapel', 'The Chandler'] : ['The Chandler']);
}

/** A section shared under the old id reads as the GM's device shows it, and taking it back takes it from the players. */
async function shareInDoubt(ctx: ScenarioContext, claim: Claim): Promise<void> {
  const old = heron().map((l) => (l.id === 'gate' ? { ...l, id: 'old-gate' } : l));
  const h = await atTheHeron(ctx, old);
  const update = (locations: Row[]) => updateTo(ctx, h.packId, heronPack(locations));
  const gate = await ctx.build.place(h.campaign, { name: 'The Reed Gate', pack_id: h.packId, pack_entry_id: 'old-gate', pack_parent_id: 'shrine' });
  await arrive(ctx, gate);
  await share(ctx, h, 'old-gate');
  const words = async () => leaksIn((await everything(ctx, 'playerA', h)).all, KNOWLEDGE).length > 0;
  expect(await words(), `shared before the update (${ctx.side})`).toBe(true);
  // First the plain rename, so the old entry goes; then the claims.
  await update(heron().map((l) => (l.id === 'gate' ? { ...l, ...plain('old-gate') } : l)));
  await update(claiming(heron(), claim, 'gate', 'hut', 'old-gate'));
  expect(await words(), `after the update, as the GM's device shows it (${ctx.side})`).toBe(found(claim));
  if (!found(claim)) return;
  await share(ctx, h, 'gate', false);
  expect(await words(), `taken back (${ctx.side})`).toBe(false);
}

const RUNS: [string, (ctx: ScenarioContext, claim: Claim, when: When) => Promise<void>, When[]][] = [
  ['a level sends no hidden door the GM’s device has not looked at', levelInDoubt, ['as first read', 'by one Update']],
  ['nor one that only a word in blanks, or an Update after the look, makes secret (#1955)', doorsInDoubt, ['as first read', 'by one Update']],
  ['a Region’s own name is not told in the stead of its players’ name', nameInDoubt, ['as first read', 'by one Update']],
  ['a level sends no such door where the way’s rooms are linked to it by the old id', linkInDoubt, ['as first read', 'by one Update', 'the older file put back']],
  ['a Region’s own name is not told where the party’s place is linked to it by the old id', namedNowInDoubt, ['as first read', 'by one Update', 'the older file put back']],
  ['a town’s line under the old id has the players’ name of the row under the id now, or is not sent', oldLineInDoubt, ['as first read', 'by one Update', 'the older file put back']],
  ['a town kept under the old id tells its places by their players’ names', townInDoubt, ['as first read']],
  ['a town’s line under the old id has the players’ name, or is not sent', lineInDoubt, ['as first read']],
  ['a town’s line whose row is kept under the old id has that row’s name, or is not sent', rowInDoubt, ['as first read', 'by one Update']],
  ['a town’s line does not tell the GM’s name after the GM opens its place again', openedInDoubt, ['as first read', 'by one Update']],
  ['a way names the Area it leads to as the GM did, or not at all', areaInDoubt, ['as first read', 'by one Update']],
  ['a shared section reads as on the GM’s device, and can be taken back', shareInDoubt, ['as first read']],
];
type Case = [string, (ctx: ScenarioContext) => Promise<void>];
/** Every case, by the name of its test. */
export const cases: Case[] = [
  ...RUNS.flatMap(([says, run, whens]) =>
    whens.flatMap((when) => (Object.keys(CLAIMS) as Claim[]).map((claim): Case => [`${says}: ${claim}, ${when}`, (ctx) => run(ctx, claim, when)])),
  ),
  ['a Region’s own name is not told where its row is under a middle id and the first file is put back', middleInDoubt],
  ['a level kept under the id now sends no hidden door once the older file is put back', olderLevel],
];
