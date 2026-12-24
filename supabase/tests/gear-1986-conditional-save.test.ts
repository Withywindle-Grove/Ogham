// #1986: a buy on the Gear step is saved only when the character's record is as this device last read it (its row's
// stamp, `updated_at`), so two devices never spend the same coin. TEST project or a local database only; invented content.
// In plain words:
//   1. Two sessions of one player save from the same read at the same time: one goes through, the other changes nothing.
//   2. Any change of the row moves the stamp, so a save from before it changes nothing.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadRequestDone } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, removeItem, setItemQty } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const registry = createAppRegistry();
let world: World;
/** Player A's second device: a connection of its own, signed in as the same person. */
let tablet: SupabaseClient;

const made = { method: 'rolled', rolled: { STR: 12 }, startingMoney: 10, spentBase: 0, bought: [] };

async function draft(creation: Record<string, unknown> = made): Promise<string> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'draft', status: 'active', level: 1, creation })
      .select('id')
      .single(),
  );
  return row.id as string;
}
const read = async (db: SupabaseClient, id: string) => must(await db.from('actors').select('creation, updated_at').eq('id', id).single()) as { creation: Record<string, unknown>; updated_at: string };
/** Saves only when the row is as `stamp` saw it; says how many rows it changed. */
async function save(db: SupabaseClient, id: string, stamp: string, creation: Record<string, unknown>): Promise<number> {
  const { data, error } = await db.from('actors').update({ creation }).eq('id', id).eq('updated_at', stamp).select('id');
  if (error) throw error;
  return data.length;
}

beforeAll(async () => {
  world = await buildWorld();
  const token = (await world.playerA.db.auth.getSession()).data.session!.access_token;
  tablet = createClient(world.project.url, world.project.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a save from an old read', () => {
  // Purpose (#1986): two sessions that read the same record and save at the same moment never both go through, so the
  // coin is spent once; the record holds the one that did.
  it('two sessions at once: one save goes through, the other changes nothing', async () => {
    const outcomes: string[] = [];
    for (let round = 0; round < 25; round++) {
      const id = await draft();
      const [here, there] = await Promise.all([read(world.playerA.db, id), read(tablet, id)]);
      expect(here.updated_at).toBe(there.updated_at);
      const [phone, other] = await Promise.all([
        save(world.playerA.db, id, here.updated_at, { ...made, spentBase: 10, by: 'phone' }),
        save(tablet, id, there.updated_at, { ...made, spentBase: 10, by: 'tablet' }),
      ]);
      outcomes.push(`${phone + other} went through`);
      expect((await read(tablet, id)).creation.by).toBe(phone === 1 ? 'phone' : 'tablet');
    }
    expect([...new Set(outcomes)]).toEqual(['1 went through']);
  });

  // Purpose (#1986): the stamp moves at every change of the row, the record's or not, so a save from before it changes
  // nothing and the device reads again; from the new stamp it goes through.
  it('any change of the character moves the stamp', async () => {
    const id = await draft();
    const first = await read(world.playerA.db, id);
    must(await tablet.from('actors').update({ hp_max: 7 }).eq('id', id).select('id'));
    const second = await read(world.playerA.db, id);
    expect(second.updated_at).not.toBe(first.updated_at);
    expect(await save(world.playerA.db, id, first.updated_at, { ...made, spentBase: 10 })).toBe(0);
    expect((await read(tablet, id)).creation).toEqual(made);
    expect(await save(world.playerA.db, id, second.updated_at, { ...made, spentBase: 10 })).toBe(1);
  });

  // Purpose (#1986): two devices that finish the same owed step at the same moment put its thing in once: the line's id is
  // the step's, so the database keeps one.
  it('the same line put in by two sessions at once is one line', async () => {
    const id = await draft();
    const line = { id: crypto.randomUUID(), campaign_id: world.campaignId, actor_id: id, name: 'Bog sling', category: 'gear', how_got: 'bought', cost: '1 gp' };
    const both = await Promise.all([world.playerA.db.from('inventory_lines').insert(line).select('id'), tablet.from('inventory_lines').insert(line).select('id')]);
    expect(both.map(({ error }) => error?.code ?? 'in').sort()).toEqual(['23505', 'in']);
    expect(must(await tablet.from('inventory_lines').select('id').eq('actor_id', id))).toHaveLength(1);
  });

  // Purpose (#1986): a step done by one device shows as done to the player's other device, by its request id, for each kind
  // of step that puts a thing in, changes its count or takes it out; one never sent shows as not done.
  it('the other device reads from the log that a step was done', async () => {
    const id = await draft();
    const user: CurrentUser = { id: world.playerA.id, roles: { [world.campaignId]: 'player' } };
    const [db, other] = [world.playerA.db as unknown as Db, tablet as unknown as Db];
    const carrier = { campaignId: world.campaignId, actorId: id, locationId: null, ownerUserId: world.playerA.id, archived: false };
    const [put, more, out] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const line = async () => ({ id: put, carrier, version: (must(await tablet.from('inventory_lines').select('version').eq('id', put).single()) as { version: number }).version });
    const item = { libraryEntryId: null, name: 'Reed rope', category: 'gear', weightCoin: 10, slots: 1, stack: 1 };
    expect(await runCommand(registry, db, user, addItem, { carrier, item, qty: 1, howGot: 'bought', cost: '1 gp', join: false }, { requestId: put })).toMatchObject({ ok: true });
    expect(await runCommand(registry, db, user, setItemQty, { line: await line(), qty: 3 }, { requestId: more })).toMatchObject({ ok: true });
    expect(await runCommand(registry, db, user, removeItem, { line: await line(), qty: 1, of: 3 }, { requestId: out })).toMatchObject({ ok: true });
    for (const step of [put, more, out]) expect(await loadRequestDone(other, step)).toEqual({ done: true });
    expect(await loadRequestDone(other, crypto.randomUUID())).toEqual({ done: false });
  });

  // Purpose (#1986): a record too big for the database is refused whole: what the player already had stays as it was.
  it('a save past the record’s size changes nothing', async () => {
    const id = await draft();
    const { updated_at } = await read(world.playerA.db, id);
    const bought = Array.from({ length: 80 }, () => ({ label: 'Dry rations', price: 10, lines: [{ id: crypto.randomUUID(), qty: 1 }] }));
    await expect(save(world.playerA.db, id, updated_at, { ...made, bought })).rejects.toMatchObject({ code: '23514' });
    expect(await read(tablet, id)).toEqual({ creation: made, updated_at });
  });
});
