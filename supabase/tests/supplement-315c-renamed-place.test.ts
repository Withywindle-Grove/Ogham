// Spec supplement-import, ticket #315 part (c): a place made in play from a pack entry keeps its link after Update
// renames the entry through `replaces` (supabase/migrations/20261202180000_supplement_315c_renamed_places.sql; sp-16,
// F4). TEST project only; invented pack, places and words. What it checks, in plain words:
//   * a place made in play keeps its link: after the Update renames its entry, a player at the place still reads its
//     open rules and its check, a rule the GM closed before the rename stays closed (hard rule 5), and a check the GM
//     turned off stays off until turned on again;
//   * opening the renamed entry makes no second place: by its new id or its old one, the campaign's place is the one
//     made before the rename;
//   * no stored id is rewritten: the place and the GM's switch keep the old id after the Update;
//   * a switch the GM sets after the rename, under the new id, is the one that counts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { loadPlayersCheck, loadPlayersRules, setCheckInForce, setRuleEye } from '../../src/modules/expedition/placeRules.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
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

/** An invented adventure: a fen with a mill in it. In version 2 the mill's id is renamed, its old id kept in `replaces`. */
const fenPack = (version: '0.1' | '0.2') => {
  const millId = version === '0.1' ? 'the-old-mill' : 'the-mill-race';
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Sedge Fen', version, kind: 'adventure' },
      locations: [
        { id: 'sedge-fen', name: 'The Sedge Fen', type: 'region' },
        {
          id: millId,
          ...(version === '0.2' ? { replaces: ['the-old-mill'] } : {}),
          name: 'The Old Mill',
          type: 'site',
          parentId: 'sedge-fen',
          playerView: { text: 'A wheel turning in black water.' },
          encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1, 2] }, tableId: 'mill-things' },
          rules: [
            { id: 'wheel', name: 'The turning wheel', text: 'Anyone caught in it is carried under.' },
            { id: 'sluice', name: 'The sluice gate', text: 'It opens with a long pull.' },
          ],
        },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

let packId = '';
let campaignId = '';

beforeAll(async () => {
  world = await buildWorld();
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Sedge Fen', created_by: world.gm.id }).select().single());
  campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Odo the Reedcutter', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 }).select());
  packId = await ok(as(world.gm, importPack, { pack: fenPack('0.1') }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const entryOf = async (id: string) => {
  const entries = (await loadCampaignEntries(asDb(world.gm), campaignId)) ?? [];
  const found = entries.find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === id);
  if (!found) throw new Error(`no ${id}`);
  return { packId, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> };
};
const livePlaces = async () => must(await world.admin.from('places').select('id, pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false));
const ruleNames = async () => (await loadPlayersRules(asDb(world.playerA), campaignId))?.map((r) => r.name);

describe('a place made in play from a renamed entry', () => {
  it('keeps its link: the player still reads its rules and its check, a closed rule stays closed, and no stored id changes', async () => {
    const trip = await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
    await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf('the-old-mill') }));
    const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, trip.id))!.get(1)!;
    await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[0]! }));
    await ok(as(world.gm, setRuleEye, { campaignId, packId, entryId: 'the-old-mill', ruleId: 'sluice', open: false }));
    expect(await ruleNames()).toEqual(['The turning wheel']);
    expect((await loadPlayersCheck(asDb(world.playerA), campaignId))?.map((c) => c.placeName)).toEqual(['The Old Mill']);
    // The GM turns the mill's own check off: the player reads none.
    await ok(as(world.gm, setCheckInForce, { campaignId, packId, entryId: 'the-old-mill', on: false }));
    expect(await loadPlayersCheck(asDb(world.playerA), campaignId)).toEqual([]);

    // The Update renames the mill: the old id is gone from the pack, the new entry lists it in `replaces`.
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: fenPack('0.2') }));
    expect(must(await world.admin.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('pack_entry_id', 'the-old-mill'))).toEqual([]);

    // The place reads its entry through the rename: the open rule reaches the player; the closed one doesn't, and the
    // check the GM turned off stays off.
    expect(await ruleNames()).toEqual(['The turning wheel']);
    expect(await loadPlayersCheck(asDb(world.playerA), campaignId)).toEqual([]);
    // Turned back on under the new id, the check reaches the player again.
    await ok(as(world.gm, setCheckInForce, { campaignId, packId, entryId: 'the-mill-race', on: true }));
    expect((await loadPlayersCheck(asDb(world.playerA), campaignId))?.map((c) => c.placeName)).toEqual(['The Old Mill']);

    // Nothing stored was rewritten: the place and the switches set before the rename keep the old id.
    expect((await livePlaces()).map((p) => p.pack_entry_id)).toEqual(['the-old-mill']);
    expect(must(await world.admin.from('place_rule_switches').select('entry_id, which').eq('campaign_id', campaignId).order('created_at')).map((s) => `${s.which}:${s.entry_id}`)).toEqual(['eye:the-old-mill', 'inForce:the-old-mill', 'inForce:the-mill-race']);
  });

  it('opening the renamed entry, by its new id or its old one, makes no second place', async () => {
    const [before] = await livePlaces();
    const byNew = await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf('the-mill-race') }));
    expect(byNew).toBeTruthy();
    const made = must(await world.gm.db.rpc('make_place_from_pack', { campaign: campaignId, pack: packId, entry_id: 'the-mill-race' })) as { id: string };
    const madeOld = must(await world.gm.db.rpc('make_place_from_pack', { campaign: campaignId, pack: packId, entry_id: 'the-old-mill' })) as { id: string };
    expect([made.id, madeOld.id]).toEqual([before!.id, before!.id]);
    expect((await livePlaces()).map((p) => p.id)).toEqual([before!.id]);
  });

  it('a switch the GM sets after the rename, under the new id, is the one that counts', async () => {
    await ok(as(world.gm, setRuleEye, { campaignId, packId, entryId: 'the-mill-race', ruleId: 'sluice', open: true }));
    expect(await ruleNames()).toEqual(['The turning wheel', 'The sluice gate']);
    await ok(as(world.gm, setRuleEye, { campaignId, packId, entryId: 'the-mill-race', ruleId: 'sluice', open: false }));
    expect(await ruleNames()).toEqual(['The turning wheel']);
  });
});
