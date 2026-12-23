// An activity's find is named as the pack shows it (#1588; supabase/migrations/20261225020000_fix_1588_find_shown_name.sql;
// hard rule 5). Tests on what the database stores and sends, never on what a screen draws. TEST project or a local stack
// only; invented names (Reed the Ferrywarden and Moss of the Bog Lights: a Ring of the stilled heron that looks like a
// "Tarnished band", a Wand of the cinder moth with no look of its own, so its face's word is "Wand", Pitch torches in
// bundles of six, and a plain Hooded lantern).
//
// Purposes, each a test below:
//   F1 The GM does an activity for a player's character and the find starts unidentified: no player reads its true name
//      or true category in the run or in any log line, and both read its face's name on the run and its log line.
//   F2 The run's name is the pack line's name, whatever name the device sends: the face's word for an item with no look
//      of its own, a plain item's own name.
//   F3 A bundle's find is named as its pack line is named: by its unit.
//   F4 A repeated request gives back the same run, by the same name, and makes no second line.
//   F5 Undo of the activity takes the find out and gives the points back, each change linked to the one it reverses, and
//      no player reads the truth in the Undo's log lines either.
//   F6 A find whose setting entry is gone is refused for the GM too, and nothing is written: its true name would come
//      from the device alone.
//   F7 A find whose name is told, then removed and the removal undone (#1510), comes back told, and its run keeps the
//      face's name it was made with.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { removeItem, tellItem } from '../../src/modules/inventory/inventory.ts';
import { applyActivity, undoActivity, type ApplyActivityInput } from '../../src/modules/expedition/activityPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { loadTravelGroups, startTravelDay } from '../../src/modules/expedition/travelPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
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

const RING = { id: 'ring-01', name: 'Ring of the stilled heron', category: 'magic-ring', appearsAs: 'Tarnished band' };
const WAND = { id: 'wand-02', name: 'Wand of the cinder moth', category: 'magic-wand' };
const TORCHES = { id: 'torch-03', name: 'Pitch torches (6)', category: 'light', bundle: 6, unitName: 'Pitch torch', pluralName: 'Pitch torches' };
const LANTERN = { id: 'lantern-04', name: 'Hooded lantern', category: 'light' };
/** What no player may read while the ring is unidentified. */
const RING_TRUTH = ['stilled heron', 'magic-ring', 'Ring of power'];

let packId = '';
let entries: Record<string, string> = {};

/** A fresh campaign on the invented pack, Reed (A's) and Moss (B's) in one group, on the first day of an expedition. */
async function freshTrail() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fen Crossing', created_by: world.gm.id }).select().single());
  const campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const [reed, moss] = must(await world.admin.from('actors').insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB)]).select('id')) as { id: string }[];
  const trip = await ok(as(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Reed Jetty' }));
  await ok(as(world.gm, startTravelDay, { campaignId, group: 1, day: 0, total: 8, pace: 'foot' as const, gmPerDay: null }));
  return { campaignId, expeditionId: trip.id, reed: reed!.id, moss: moss!.id };
}
type Trail = Awaited<ReturnType<typeof freshTrail>>;

/** An activity Reed does that finds one item, as a device sends it: `sent` is the name the device gives it. */
const search = (t: Trail, item: { id: string; name: string; category: string }, sent: string = item.name): ApplyActivityInput => ({
  target: { campaignId: t.campaignId, group: 1, mine: true, who: 'one', ownersNamed: [world.playerA.id] },
  activity: { id: 'drag-the-weir', name: 'Drag the weir' },
  actorIds: [t.reed],
  finderId: t.reed,
  rolls: [{ actorId: t.reed, roll: 5 }],
  outcome: 'worked',
  spend: 2,
  yield: { item: { libraryEntryId: entries[item.id]!, name: sent, category: item.category, weightCoin: null, slots: null, stack: 1 }, qty: 1 },
});

type Row = Record<string, unknown>;
const runsOf = async (reader: Person | World['admin'], t: Trail) =>
  must(await ('db' in reader ? reader.db : reader).from('activity_runs').select('*').eq('campaign_id', t.campaignId)) as Row[];
const linesOf = async (t: Trail) => must(await world.admin.from('inventory_lines').select('id, name, qty, identified, actor_id').eq('campaign_id', t.campaignId)) as Row[];
const eventsOf = async (person: Person, t: Trail) => must(await person.db.from('events').select('*').eq('campaign_id', t.campaignId).order('seq')) as Row[];
const spentOf = async (t: Trail) => (await loadTravelGroups(asDb(world.gm), t.campaignId, t.expeditionId))?.get(1)?.spent;
const leaksIn = (read: unknown, secrets: readonly string[]) => secrets.filter((word) => JSON.stringify(read).includes(word));

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Weir Rules' },
      rulesSets: [
        {
          id: 'weir-rules',
          name: 'Weir rules',
          itemCategories: [
            { id: 'magic-ring', name: 'Rings of power', singular: 'Ring of power', unidentified: true },
            { id: 'magic-wand', name: 'Wands of power', singular: 'Wand of power', unidentified: true },
          ],
        },
      ],
      items: [RING, WAND, TORCHES, LANTERN],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("an activity's find is named as the pack shows it (#1588)", () => {
  // Purpose (F1): the GM's device holds true names; what it sends must reach no player through the run or its log line.
  it("the GM's activity for a player's character finds an unidentified ring: no player reads its true name in the run or the log", async () => {
    const t = await freshTrail();
    await ok(as(world.gm, applyActivity, search(t, RING)));
    for (const player of [world.playerA, world.playerB]) {
      const runs = await runsOf(player, t);
      const log = await eventsOf(player, t);
      expect(runs.map((r) => r.yield_name)).toEqual([RING.appearsAs]);
      expect(log.filter((e) => e.target_table === 'activity_runs').map((e) => (e.after as Row).yield_name)).toEqual([RING.appearsAs]);
      expect(leaksIn({ runs, log }, RING_TRUTH)).toEqual([]);
    }
  });

  // Purpose (F2): the name comes from the pack line the find made, never from the device, for a player's device too.
  it("the run's name is the pack line's name, whatever the device sends: the face's word, and a plain item's own name", async () => {
    const t = await freshTrail();
    const wand = await ok(as(world.gm, applyActivity, search(t, WAND)));
    expect(wand.yieldName).toBe('Wand');
    const lantern = await ok(as(world.playerA, applyActivity, search(t, LANTERN, 'Whatever the device says')));
    expect(lantern.yieldName).toBe(LANTERN.name);
    const lines = await linesOf(t);
    const runs = await runsOf(world.admin, t);
    expect(runs).toHaveLength(2);
    for (const run of runs) expect(run.yield_name).toBe(lines.find((l) => l.id === run.yield_line_id)?.name);
  });

  // Purpose (F3): a bundle arrives in the pack as its units, so the run says the unit's name, as the line does.
  it("a bundle's find is named as its pack line is named", async () => {
    const t = await freshTrail();
    const run = await ok(as(world.gm, applyActivity, search(t, TORCHES)));
    expect((await linesOf(t)).map((l) => l.name)).toEqual([TORCHES.unitName]);
    expect(run.yieldName).toBe(TORCHES.unitName);
  });

  // Purpose (F4): the find is now made before the run, and a retry of the same request must still make nothing twice.
  it('a repeated request gives back the same run and makes no second line', async () => {
    const t = await freshTrail();
    const requestId = crypto.randomUUID();
    const send = async () =>
      ok(applyActivity.run(taggedDb(asDb(world.gm), { type: 'activity.apply', level: 'simple', requestId }), await userOf(world.gm), search(t, LANTERN)));
    const first = await send();
    const again = await send();
    expect(again).toEqual(first);
    expect(await runsOf(world.admin, t)).toHaveLength(1);
    expect(await linesOf(t)).toHaveLength(1);
    expect(await spentOf(t)).toBe(2);
  });

  // Purpose (F5): Undo finds each change by its table and request, so the new order of the changes breaks nothing.
  it("Undo takes the find out and gives the points back, and no player reads the truth in the Undo's lines", async () => {
    const t = await freshTrail();
    const run = await ok(as(world.gm, applyActivity, search(t, RING)));
    const made = (await eventsOf(world.gm, t)).filter((e) => e.type === 'activity.apply');
    expect(await spentOf(t)).toBe(2);
    await ok(as(world.gm, undoActivity, { campaignId: t.campaignId, runId: run.id, authorUserId: world.gm.id }));
    expect(await linesOf(t)).toEqual([]);
    expect(await spentOf(t)).toBe(0);
    const undone = (await eventsOf(world.gm, t)).filter((e) => e.type === 'activity.undo');
    expect(undone.map((e) => e.target_table).sort()).toEqual(['activity_runs', 'inventory_lines', 'travel_groups']);
    for (const line of undone) expect(line.reverts_event_id).toBe(made.find((e) => e.target_table === line.target_table)?.id);
    for (const player of [world.playerA, world.playerB]) {
      expect(leaksIn({ runs: await runsOf(player, t), log: await eventsOf(player, t) }, RING_TRUTH)).toEqual([]);
    }
  });

  // Purpose (F6): with the entry gone there is no face to name the find by, only the GM's device's word for it.
  it('a find whose setting entry is gone is refused for the GM too, and nothing is written', async () => {
    const t = await freshTrail();
    const gone = search(t, RING);
    gone.yield!.item.libraryEntryId = crypto.randomUUID();
    const refused = await as(world.gm, applyActivity, gone);
    expect(refused.ok).toBe(false);
    expect(await runsOf(world.admin, t)).toEqual([]);
    expect(await linesOf(t)).toEqual([]);
    expect(await spentOf(t)).toBe(0);
  });

  // Purpose (F7): the find's line goes through the same rule at its making (#1588) and at the Undo of its removal (#1510).
  it('a find told, removed and brought back by Undo comes back told, and its run keeps the name it was made with', async () => {
    const t = await freshTrail();
    const run = await ok(as(world.gm, applyActivity, search(t, RING)));
    const [found] = await linesOf(t);
    const line = { id: found!.id as string, carrier: { campaignId: t.campaignId, actorId: t.reed, locationId: null, ownerUserId: world.playerA.id, archived: false } };
    await ok(as(world.gm, tellItem, { line, fact: 'name' as const }));
    await ok(as(world.playerA, removeItem, { line, qty: 1, of: 1 }));
    expect(await linesOf(t)).toEqual([]);
    const removal = (await eventsOf(world.playerA, t)).filter((e) => e.type === 'inventory.remove').at(-1)!;
    await ok(as(world.playerA, undoChange, { campaignId: t.campaignId, eventId: String(removal.id), authorUserId: world.playerA.id }));
    expect(await linesOf(t)).toEqual([{ ...found, name: RING.name, identified: true }]);
    expect((await runsOf(world.playerA, t)).map((r) => [r.id, r.yield_name])).toEqual([[run.id, RING.appearsAs]]);
  });
});
