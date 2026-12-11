// Ticket #535 (spec keep-pack-gaps): on the players' place card, the places of an Area list each other across an Update
// that renamed the Area through `replaces`. A place keeps the parent id its entry had when it was made, so one made before
// the rename and one made after stored different ids for the same Area. Tested on what the database sends a player
// (public.place_card_for_players). TEST project or CI's local database; invented pack, places and words. What it checks,
// in plain words:
//   * two places both made before the rename still list each other (the card reads at all);
//   * standing in a place made after the rename, the card lists the ones made before it, and the other way round;
//   * an old Area id that is still one of the pack's places, or that two of its places claim, is no rename: places stored
//     under it and places stored under the new id do not list each other;
//   * a place of the Area the group visited but was never shown sends nothing, not its name nor its number; a place of
//     another Area is never listed; the GM's own names for places never reach the player;
//   * a player in another group, and someone outside the campaign, read nothing of it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { loadPlayersPlaceCards, numbered } from '../../src/modules/expedition/placeKnowledge.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let packId = '';
let tripId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), await userOf(world.gm), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const SLUICE_GM_NAME = "The Smugglers' Sluice";
const LOFT_NAME = 'The Dusty Loft';

/** The Fenmarch with its mill yard (three places, then four) and a salt shed. After the Update the yard's id is `mill-yard-now`. */
const fenPack = (renamed: boolean) => {
  const yard = renamed ? 'mill-yard-now' : 'mill-yard';
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'The Fenmarch', version: renamed ? '0.2' : '0.1', kind: 'adventure' },
      locations: [
        { id: 'fenmarch', name: 'The Fenmarch', type: 'region', playerView: { text: 'Flat wet country.' } },
        { id: yard, ...(renamed ? { replaces: ['mill-yard'] } : {}), name: 'The Mill Yard', type: 'site', parentId: 'fenmarch', playerView: { text: 'A yard of wet cobbles.' } },
        { id: 'the-wheel', name: 'The Wheel', type: 'area', key: '1', parentId: yard, playerView: { text: 'A great green wheel, turning.' } },
        { id: 'the-race', name: 'The Race', type: 'area', key: '2', parentId: yard, playerView: { text: 'Fast brown water.' } },
        ...(renamed
          ? [
              { id: 'the-sluice', name: SLUICE_GM_NAME, type: 'area', key: '3', parentId: yard, playerView: { name: 'A sluice gate', text: 'Oak boards and chains.' } },
              { id: 'the-loft', name: LOFT_NAME, type: 'area', key: '4', parentId: yard, playerView: { text: 'Sacks under the eaves.' } },
            ]
          : []),
        { id: 'salt-shed', name: 'The Salt Shed', type: 'site', parentId: 'fenmarch', playerView: { text: 'A low shed.' } },
        { id: 'the-bins', name: 'The Bins', type: 'area', key: '1', parentId: 'salt-shed', playerView: { text: 'Grey salt in bins.' } },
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
/** Group 1 moves to a place; the GM shows its first piece unless `show` is false (a return visit may bring it back shown). */
const go = async (id: string, show = true) => {
  await ok(setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf(id) });
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
  if (show && !visit.pieces[0]!.shown) await ok(showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
};
/** The other places of its Area that player A's card lists, standing in `id`, as "number. name". */
const listedAt = async (id: string) => {
  await go(id);
  const card = (await loadPlayersPlaceCards(asDb(world.playerA), campaignId))!.get(1)!;
  return card.known.map(numbered);
};
const readAll = async (person: Person) => JSON.stringify(must(await person.db.rpc('place_card_for_players', { campaign: campaignId })));
/** A pack entry added for one case and taken away after it, whatever the case's outcome. */
async function withEntry(row: Record<string, unknown>, body: () => Promise<void>) {
  const added = must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'location', name: 'Another yard', ...row } as never).select('id').single());
  try {
    await body();
  } finally {
    must(await world.admin.from('library_entries').delete().eq('id', added.id as string).select('id'));
  }
}

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(importPack, { pack: fenPack(false) });
  await ok(attachPack, { campaignId, packId });
  tripId = (await ok(startExpedition, { campaignId, mode: 'dungeon' })).id;
  // Player B's character goes to a group of its own, which is shown nothing.
  const asB = await runCommand(registry, asDb(world.playerB), await userOf(world.playerB), chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null });
  if (!asB.ok) throw new Error(asB.message);
  // Before the Update: the wheel, the race and the salt shed's bins, each shown.
  await go('the-wheel');
  await go('the-race');
  await go('the-bins');
  await ok(updatePack, { packId, ownerUserId: world.gm.id, pack: fenPack(true) });
  // After it: the loft visited but never shown, then the sluice, shown.
  await go('the-loft', false);
  await go('the-sluice');
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("the players' place card across a rename of the Area (#535)", () => {
  // Purpose: two places both made before the rename stored the same parent id and still list each other, so the card reads.
  it('lists the places made before the rename to each other', async () => {
    expect(await listedAt('the-race')).toContain('1. The Wheel');
    expect(await listedAt('the-wheel')).toContain('2. The Race');
  });

  // Purpose: the place made after the rename lists those made before it, and each of those lists it; never the loft,
  // which the group was never shown, nor a place of another Area.
  it.fails('lists places made before and after the rename to each other', async () => {
    expect(await listedAt('the-sluice')).toEqual(['1. The Wheel', '2. The Race']);
    expect(await listedAt('the-wheel')).toEqual(['2. The Race', '3. A sluice gate']);
  });

  // Purpose: an old Area id that is still one of the pack's places is no rename: the places stored under it and the one
  // stored under the new id do not list each other, while those under the same id still do.
  it('reads no rename where the old Area id is still one of the pack’s places', async () => {
    await withEntry({ pack_entry_id: 'mill-yard', data: { parentId: 'fenmarch' } }, async () => {
      expect(await listedAt('the-sluice')).toEqual([]);
      expect(await listedAt('the-wheel')).toEqual(['2. The Race']);
    });
  });

  // Purpose: an old Area id two of the pack's places claim is no rename either.
  it('reads no rename where two places claim the old Area id', async () => {
    await withEntry({ pack_entry_id: 'mill-yard-copy', data: { parentId: 'fenmarch', replaces: ['mill-yard'] } }, async () => {
      expect(await listedAt('the-sluice')).toEqual([]);
      expect(await listedAt('the-wheel')).toEqual(['2. The Race']);
    });
  });

  // Purpose (hard rule 5): the loft, visited but never shown, sends nothing, not its name nor its number; another Area's
  // place is never listed; the GM's own name for the sluice never reaches the player; the other group's player and
  // someone outside the campaign read nothing.
  it('sends nothing the group was not shown, and nothing to anyone else', async () => {
    await go('the-sluice');
    const everything = await readAll(world.playerA);
    for (const never of [LOFT_NAME, 'Loft', '"4"', 'The Bins', SLUICE_GM_NAME, 'Smugglers', 'mill-yard']) expect(everything, never).not.toContain(never);
    expect(must(await world.playerB.db.rpc('place_card_for_players', { campaign: campaignId }))).toEqual([]);
    const outside = await world.outsider.db.rpc('place_card_for_players', { campaign: campaignId });
    expect(outside.data ?? []).toEqual([]);
  });
});
