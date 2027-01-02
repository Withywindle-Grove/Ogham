// Undo of an activity whose find was touched (ticket #2006; migration …_audit_60e_find_touched.sql; ruling
// yu-1: the find goes only while nobody has touched it). A local database; invented words. What it checks, in plain words:
//   * a find that is worn, pinned or has charges used stops the Undo, and stands;
//   * a find with a thing put inside it stops the Undo, and both stand;
//   * a find given away and given back stops it too: those changes stand;
//   * an untouched find still goes, and so does one whose later change was undone;
//   * a find whose count the clean-up of #1995 hid, with no log line, is untouched; one whose count a GM hid is not;
//   * a find whose charges a pack Update took off its entry meanwhile is untouched (#2121).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { applyActivity, undoActivity } from '../../src/modules/expedition/activityPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { startTravelDay } from '../../src/modules/expedition/travelPlay.ts';
import { moveItem } from '../../src/modules/inventory/inventory.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let reed = '';
let moss = '';
let pack = '';
let sackEntry = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Fen Crossing', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, role: 'gm' | 'player') => ({ campaign_id: campaignId, user_id: person.id, base_role: role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select());
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Fen gear' }).select('id').single()).id as string;
  sackEntry = must(
    await world.admin
      .from('library_entries')
      .insert({ pack_id: pack, kind: 'item', pack_entry_id: 'eel-sack', name: 'Eel-skin sack', data: { id: 'eel-sack', name: 'Eel-skin sack', category: 'gear', weightCoin: 10 } })
      .select('id')
      .single(),
  ).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack, option_choices: {}, priority: 1 }).select());
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const actors = must(await world.admin.from('actors').insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB)]).select('id, name'));
  reed = actors.find((a) => a.name === 'Reed the Ferrywarden')!.id as string;
  moss = actors.find((a) => a.name === 'Moss of the Bog Lights')!.id as string;
  await as(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Reed Jetty' });
  await as(world.gm, startTravelDay, { campaignId, group: 1, day: 0, total: 100, pace: 'foot' as const, gmPerDay: null });
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** Reed finds one sack (or one of another entry) in an activity: the run and the find's line. */
async function find(libraryEntryId = sackEntry) {
  const run = await as(world.playerA, applyActivity, {
    target: { campaignId, group: 1, mine: true, who: 'one', ownersNamed: [world.playerA.id] },
    activity: { id: 'comb-the-bank', name: 'Comb the bank' },
    actorIds: [reed],
    finderId: reed,
    rolls: [{ actorId: reed, roll: 4 }],
    outcome: 'worked',
    spend: 1,
    yield: { item: { libraryEntryId, name: 'Eel-skin sack', category: 'gear', weightCoin: 10, slots: null, stack: 1 }, qty: 1 },
  });
  const line = must(await world.admin.from('activity_runs').select('yield_line_id').eq('id', run.id).single()).yield_line_id as string;
  return { run: run.id, line };
}
const undo = async (run: string) => {
  const db = asDb(world.gm);
  return runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, undoActivity, { campaignId, runId: run, authorUserId: world.playerA.id });
};
const lineOf = async (id: string) => must(await world.admin.from('inventory_lines').select('id, container_line_id, version').eq('id', id));
const undone = async (run: string) => must(await world.admin.from('activity_runs').select('undone').eq('id', run).single()).undone;

describe('undoing an activity whose find was touched (#2006)', () => {
  // Purpose: any change to the find, not only its count or place, stops the Undo in the words there already.
  it.each([
    ['worn', { equipped: true }],
    ['pinned', { pinned: true }],
    ['renamed', { name: 'Old sack' }],
    ['charges used', { charges_used: 1 }],
  ])('is refused when the find is %s', async (_how, change) => {
    const f = await find();
    must(await world.admin.from('inventory_lines').update(change).eq('id', f.line).select('id'));
    expect(await undo(f.run)).toMatchObject({ ok: false, message: expect.stringContaining('was used or moved') });
    expect(await lineOf(f.line)).toHaveLength(1);
    expect(await undone(f.run)).toBe(false);
  });

  // Purpose: a thing put inside the find stops the Undo; the find and the thing in it both stand as they were.
  it('is refused when a thing was put inside the find', async () => {
    const f = await find();
    const rope = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: campaignId, actor_id: reed, name: 'Marsh rope', category: 'gear', qty: 1, slots: 1, stack: 1, how_got: 'found', container_line_id: f.line })
        .select('id')
        .single(),
    ).id as string;
    expect(await undo(f.run)).toMatchObject({ ok: false, message: expect.stringContaining('was used or moved') });
    expect(await lineOf(f.line)).toHaveLength(1);
    expect((await lineOf(rope))[0]!.container_line_id).toBe(f.line);
  });

  // Purpose: a find given away and given back is as it was made in every column, but its changes stand, so the Undo is refused.
  it('is refused when the find was given away and given back', async () => {
    const f = await find();
    const carrier = (actorId: string, owner: Person) => ({ campaignId, actorId, locationId: null, ownerUserId: owner.id, archived: false });
    const mine = carrier(reed, world.playerA);
    const theirs = carrier(moss, world.playerB);
    await as(world.playerA, moveItem, { line: { id: f.line, carrier: mine }, to: theirs, qty: 1, of: 1 });
    await as(world.playerB, moveItem, { line: { id: f.line, carrier: theirs }, to: mine, qty: 1, of: 1 });
    expect(await undo(f.run)).toMatchObject({ ok: false, message: expect.stringContaining('was used or moved') });
    expect(await lineOf(f.line)).toHaveLength(1);
  });

  // Purpose: an untouched find still goes, so the rule does not refuse every Undo.
  it('still takes an untouched find out', async () => {
    const f = await find();
    expect((await lineOf(f.line))[0]!.version).toBe(1);
    expect(await undo(f.run)).toMatchObject({ ok: true });
    expect(await lineOf(f.line)).toEqual([]);
    expect(await undone(f.run)).toBe(true);
  });

  // Purpose: the clean-up of #1995 hides the count of an unidentified find with no log line and no new version; nobody
  // touched the find, so its Undo still works. A GM who hides the count leaves a log line, and that still stops it.
  it('takes out a find whose count the clean-up of #1995 hid, not one whose count a GM hid', async () => {
    const quiet = await find();
    runSql(
      sqlTarget(),
      `do $$ begin
        alter table public.inventory_lines disable trigger user;
        update public.inventory_lines set charges_hidden = true where id = '${quiet.line}';
        alter table public.inventory_lines enable trigger user;
      end $$`,
    );
    expect((await lineOf(quiet.line))[0]!.version).toBe(1);
    expect(await undo(quiet.run)).toMatchObject({ ok: true });
    expect(await lineOf(quiet.line)).toEqual([]);

    const hidden = await find();
    must(await world.admin.from('inventory_lines').update({ charges_hidden: true }).eq('id', hidden.line).select('id'));
    expect(await undo(hidden.run)).toMatchObject({ ok: false, message: expect.stringContaining('was used or moved') });
    expect(await lineOf(hidden.line)).toHaveLength(1);
  });

  // Purpose (#2121): an Update that takes the charges off a hidden find's entry keeps them for the GM. Nobody touched the
  // find, so its Undo still works.
  it('takes out a find whose charges a pack Update took off its entry', async () => {
    const data = { id: 'eel-wand', name: 'Wand of the eel run', category: 'gear', appearsAs: 'Wet stick', startsUnidentified: true, weightCoin: 10 };
    const charges = { initial: '2d7' };
    const wand = must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'item', pack_entry_id: data.id, name: data.name, data: { ...data, charges } }).select('id').single()).id as string;
    const f = await find(wand);
    must(await world.admin.from('library_entries').update({ data }).eq('id', wand).select('id'));
    expect(must(await world.gm.db.from('inventory_line_secrets').select('charges').eq('id', f.line))).toEqual([{ charges }]);
    expect(await undo(f.run)).toMatchObject({ ok: true });
    expect(await lineOf(f.line)).toEqual([]);
  });

  // Purpose: the refusal says "Undo the later change first", so once that change is undone, the activity's Undo works.
  it('works again once the later change is undone', async () => {
    const f = await find();
    const carrier = (actorId: string, owner: Person) => ({ campaignId, actorId, locationId: null, ownerUserId: owner.id, archived: false });
    await as(world.playerA, moveItem, { line: { id: f.line, carrier: carrier(reed, world.playerA) }, to: carrier(moss, world.playerB), qty: 1, of: 1 });
    expect(await undo(f.run)).toMatchObject({ ok: false, message: expect.stringContaining('was used or moved') });
    const moved = must(await world.admin.from('events').select('id').eq('target_id', f.line).eq('type', 'inventory.move').limit(1))[0]!.id as string;
    await as(world.playerA, undoChange, { campaignId, eventId: moved, authorUserId: world.playerA.id });
    expect((await lineOf(f.line))[0]!.version).toBeGreaterThan(1);
    expect(await undo(f.run)).toMatchObject({ ok: true });
    expect(await lineOf(f.line)).toEqual([]);
  });
});
