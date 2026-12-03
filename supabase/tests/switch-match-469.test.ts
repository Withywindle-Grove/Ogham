// Ticket #469 (spec supplement-import, sitting C, ruling 9): a GM's switch on a place's rule, saved under an old id, is
// matched by the database as the app matches it (supabase/migrations/20261203180000_switch_match_469.sql). TEST project
// only (CI: a local Supabase); invented places. The Mill Yard lists "old-yard" in its `replaces` and has a rule and a
// check of its own; the GM's two switches, the rule closed and the check off, are stored under "old-yard".
//   Purpose:
//   * an old id the Mill Yard alone claims still matches: the rule stays closed and the check off, in the app and in
//     the players' reads;
//   * an old id that is still one of the pack's own places matches nothing, in both;
//   * an old id two places both claim matches nothing, in both;
//   * the players' reads judge by the whole pack: either conflict counts with a place the party is nowhere near.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { loadPlaceChain, loadPlayersCheck, loadPlayersRules, loadRuleSwitches, placeCheckOf, placeRulesOf } from '../../src/modules/expedition/placeRules.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const packIds: string[] = [];
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), await userOf(world.gm), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  for (const id of packIds) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

type Place = { id: string } & Record<string, unknown>;
const YARD: Place = {
  id: 'mill-yard',
  name: 'The Mill Yard',
  type: 'region',
  replaces: ['old-yard'],
  rules: [{ id: 'race', name: 'The mill race', text: 'Anyone who slips is carried under.' }],
  encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] } },
};
const spot = (id: string, more: Record<string, unknown> = {}): Place => ({ id, name: `The ${id}`, type: 'site', playerView: { text: 'Wet cobbles.' }, ...more });

/**
 * A fresh campaign whose pack an Update leaves with the Mill Yard and these places, the party shown the first of them,
 * the GM's switches stored under "old-yard" before the Update: whether the rule is open and the check in force, as the GM's app reads it and as the
 * player's reads give it.
 */
async function readBoth(places: Place[]) {
  const packId = must(await world.gm.db.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Mill Yard' }).select('id').single()).id as string;
  packIds.push(packId);
  const rowOf = (p: Place) => ({ pack_id: packId, kind: 'location', pack_entry_id: p.id, name: String(p.name), data: p as never });
  // Before the Update the pack has the yard under its old id: a switch can only be saved on a place the pack has.
  must(await world.gm.db.from('library_entries').insert(rowOf(spot('old-yard'))).select('id'));
  const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Mill Yard', created_by: world.gm.id }).select('id').single()).id as string;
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
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, priority: 1 }).select());
  must(
    await world.admin
      .from('place_rule_switches')
      .insert([
        { campaign_id: campaignId, pack_id: packId, entry_id: 'old-yard', rule_id: 'race', which: 'eye', value: false },
        { campaign_id: campaignId, pack_id: packId, entry_id: 'old-yard', rule_id: 'encounterCheck', which: 'inForce', value: false },
      ])
      .select('id'),
  );
  // The Update: the pack's places as the case has them.
  must(await world.gm.db.from('library_entries').delete().eq('pack_id', packId).select('id'));
  must(await world.gm.db.from('library_entries').insert([YARD, ...places].map(rowOf)).select('id'));
  const here = places[0]!;
  const trip = await ok(startExpedition, { campaignId, mode: 'dungeon' });
  await ok(setPlace, { campaignId, group: 1, name: '', packEntry: { packId, packEntryId: here.id, name: String(here.name), data: here } });
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, trip.id))!.get(1)!;
  await ok(showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });

  const chain = (await loadPlaceChain(asDb(world.gm), packId, here.id))!;
  const switches = (await loadRuleSwitches(asDb(world.gm), campaignId))!;
  const rules = await loadPlayersRules(asDb(world.playerA), campaignId);
  const checks = await loadPlayersCheck(asDb(world.playerA), campaignId);
  return {
    app: { rule: placeRulesOf(chain, switches).map((r) => r.open), check: placeCheckOf(chain, switches)?.inForce },
    database: { rule: rules?.map((r) => r.name), check: checks?.length },
  };
}

const MATCHED = { app: { rule: [false], check: false }, database: { rule: [], check: 0 } };
const NO_MATCH = { app: { rule: [true], check: true }, database: { rule: ['The mill race'], check: 1 } };

describe("a GM's switch saved under an old id (#469)", () => {
  it('matches the one place that claims the old id, in the app and in the database', async () => {
    expect(await readBoth([spot('mill-gate', { parentId: 'mill-yard' })])).toEqual(MATCHED);
  }, 60_000);

  it("matches nothing in either when the old id is still one of the pack's own places", async () => {
    expect(await readBoth([spot('old-yard', { parentId: 'mill-yard' })])).toEqual(NO_MATCH);
  }, 60_000);

  it('matches nothing in either when two places both claim the old id', async () => {
    expect(await readBoth([spot('mill-gate', { parentId: 'mill-yard', replaces: ['old-yard'] })])).toEqual(NO_MATCH);
  }, 60_000);

  // The GM's app reads only the places the party's place sits in, so a conflict elsewhere isn't asked of it here.
  it("matches nothing in the database when the conflict is with a place elsewhere in the pack", async () => {
    const gate = spot('mill-gate', { parentId: 'mill-yard' });
    expect((await readBoth([gate, spot('old-yard')])).database).toEqual(NO_MATCH.database);
    expect((await readBoth([gate, spot('weir-house', { replaces: ['old-yard'] })])).database).toEqual(NO_MATCH.database);
  }, 60_000);
});
