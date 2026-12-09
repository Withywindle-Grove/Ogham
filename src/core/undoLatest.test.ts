// The Undo module (arch1-1, ub-3, ub-4; docs/specs/undo-module.md, seam 1), against the stand-in database: "undo my
// newest change of this kind" answers undone, nothing to undo or could not check, and its look-up alone answers the
// change found, nothing to undo or could not check. Every name and number is invented.
//   Core never imports a module (hard rule 6), so two small stand-in commands make the changes: one raises a line's
//   count, as the pack's add does when a thing joins a same-name stack, and one lowers it, as a drop of some does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { createRegistry, defineCommand, isMember, ok, failed, runCommand, type CurrentUser } from './commands.ts';
import { registerStoreMapping } from './commandQueue.ts';
import { findLatestChange, latestChange, undoChange, undoLatest } from './undo.ts';

const setCount = (name: string) =>
  defineCommand({
    name,
    target: (input: { campaignId: string; lineId: string; qty: number }) => ({ campaignId: input.campaignId }),
    allowed: (user, target) => isMember(user, target.campaignId),
    run: async (db, _user, input) => {
      const { error } = await db.from('inventory_lines').update({ qty: input.qty }).eq('id', input.lineId).select('id');
      return error ? failed(error.message) : ok(null);
    },
  });
const addSome = setCount('inventory.add');
const useSome = setCount('inventory.remove');

const registry = createRegistry();
for (const command of [addSome, useSome, undoChange]) registry.register(command);

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let sam: CurrentUser;
const ROPE = 'line-rope';

const as = (user: CurrentUser, command: typeof addSome, qty: number) => {
  world.signInAs(user.id);
  return runCommand(registry, world.db, user, command, { campaignId: campaign, lineId: ROPE, qty });
};
const undoAs = (user: CurrentUser, type: string) => {
  world.signInAs(user.id);
  // Any row: these tests change one line, the rope.
  return undoLatest(registry, world.db, user, campaign, type, null);
};
const findAs = (user: CurrentUser, type: string) => {
  world.signInAs(user.id);
  return findLatestChange(world.db, campaign, type, user.id, null);
};
const rope = () => world.tables.inventory_lines.find((l) => l.id === ROPE)!;
const reverts = () => world.tables.events.filter((e) => e.reverts_event_id);

/** Makes every read of the log fail, as a lost connection does; the rest of the stand-in works as before. */
function failLogReads() {
  const from = world.db.from.bind(world.db);
  const failing: unknown = new Proxy(
    {},
    {
      get: (_target, key) =>
        key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing,
    },
  );
  // Two casts, both true here: `from` is typed by the database's table names, and this stand-in takes any name and hands
  // every one but the log's to the real `from` unchanged (`as never`); and it answers the log's reads with the failing
  // chain above, a shape the real overloads can't name, so the whole stand-in is typed as `from` itself.
  return vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'events' ? failing : from(table as never))) as typeof world.db.from);
}

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@weirs.example', 'Priya');
  const samId = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Eel Weirs', gmId);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wren);
  gm = { id: gmId, roles: { [campaign]: 'gm' } };
  sam = { id: samId, roles: { [campaign]: 'player' } };
  world.tables.inventory_lines.push({
    id: ROPE, campaign_id: campaign, actor_id: wren, location_id: null, container_line_id: null, name: 'Coil of rope', category: 'gear',
    qty: 2, stack: 1, approval: 'approved', item_data: {}, source_entry_id: null, version: 1, how_got: 'found',
  });
});

describe('undoLatest: undo my newest change of this kind', () => {
  // Purpose: with a change of that kind by this person, the module undoes it through the undo command: the line is as
  // it was, a reverting event is written, and the answer is "undone" with the command's own result.
  it('undone: the change is put back and the undo is logged', async () => {
    expect(await as(sam, addSome, 5)).toMatchObject({ ok: true });
    const answer = await undoAs(sam, 'inventory.add');
    expect(answer).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(rope().qty).toBe(2);
    expect(reverts()).toHaveLength(1);
  });

  // Purpose: what came back from a partly used change (5b) rides inside "undone" as the command gives it.
  it('undone: what came back after some was used comes with it', async () => {
    await as(sam, addSome, 5);
    await as(sam, useSome, 4);
    const answer = await undoAs(sam, 'inventory.add');
    expect(answer).toMatchObject({ kind: 'undone', result: { ok: true, value: { left: 2, of: 3, name: 'Coil of rope' } } });
    expect(rope().qty).toBe(2);
  });

  // Purpose: a refused undo is not a fourth ending (ub-3): it is "undone" carrying the command's refusal in its words.
  it('undone, refused: the second Undo of the same change carries the command’s words', async () => {
    await as(sam, addSome, 5);
    expect(await undoAs(sam, 'inventory.add')).toMatchObject({ kind: 'undone', result: { ok: true } });
    const again = await undoAs(sam, 'inventory.add');
    expect(again).toMatchObject({ kind: 'undone', result: { ok: false, message: 'That was already undone.' } });
    expect(reverts()).toHaveLength(1);
  });

  // Purpose: with no change of that kind by this person, the answer is "nothing to undo" and nothing changes.
  it('nothing to undo: no change at all', async () => {
    expect(await undoAs(sam, 'inventory.add')).toEqual({ kind: 'nothing' });
    expect(reverts()).toHaveLength(0);
  });

  // Purpose: Undo never reaches someone else's change, not even the GM's (29): Sam's change stands.
  it("nothing to undo: another person's change is not undone", async () => {
    await as(sam, addSome, 5);
    expect(await undoAs(gm, 'inventory.add')).toEqual({ kind: 'nothing' });
    expect(rope().qty).toBe(5);
    expect(reverts()).toHaveLength(0);
  });

  // Purpose: a change of another kind by the same person is not undone.
  it('nothing to undo: a change of another kind is not undone', async () => {
    await as(sam, addSome, 5);
    expect(await undoAs(sam, 'inventory.remove')).toEqual({ kind: 'nothing' });
    expect(rope().qty).toBe(5);
  });

  // Purpose: when the look-up's read fails, the answer is "could not check", never "nothing to undo", and nothing is undone.
  it('could not check: the read failed', async () => {
    await as(sam, addSome, 5);
    const spy = failLogReads();
    try {
      expect(await undoAs(sam, 'inventory.add')).toEqual({ kind: 'couldNotCheck', message: 'Failed to fetch' });
    } finally {
      spy.mockRestore();
    }
    expect(rope().qty).toBe(5);
    expect(reverts()).toHaveLength(0);
  });
});

describe('Undo on its own row (#711): two rows, one kind of change', () => {
  const LAMP = 'line-lamp';
  const lamp = () => world.tables.inventory_lines.find((l) => l.id === LAMP)!;
  beforeEach(() => {
    world.tables.inventory_lines.push({ ...rope(), id: LAMP, name: 'Hooded lamp', qty: 1 });
  });
  const addTo = (lineId: string, qty: number) => {
    world.signInAs(sam.id);
    return runCommand(registry, world.db, sam, addSome, { campaignId: campaign, lineId, qty });
  };

  // Purpose: Undo on the rope's row undoes the rope's change and leaves the lamp's, made after it, as it is.
  it('undoLatest on the first row leaves the second row’s later change', async () => {
    await addTo(ROPE, 5);
    await addTo(LAMP, 3);
    world.signInAs(sam.id);
    expect(await undoLatest(registry, world.db, sam, campaign, 'inventory.add', { table: 'inventory_lines', id: ROPE })).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(rope().qty).toBe(2);
    expect(lamp().qty).toBe(3);
  });

  // Purpose: with no change of that kind on that row, Undo answers "nothing to undo", though another row has one.
  it('undoLatest on a row with no change answers nothing, and the other row’s change stands', async () => {
    await addTo(LAMP, 3);
    world.signInAs(sam.id);
    expect(await undoLatest(registry, world.db, sam, campaign, 'inventory.add', { table: 'inventory_lines', id: ROPE })).toEqual({ kind: 'nothing' });
    expect(lamp().qty).toBe(3);
    expect(reverts()).toHaveLength(0);
  });

  // Purpose: with `null` (any row, said at the call), Undo undoes the newest of the kind on any row.
  it('undoLatest with null undoes the newest of the kind on any row', async () => {
    await addTo(ROPE, 5);
    await addTo(LAMP, 3);
    world.signInAs(sam.id);
    expect(await undoLatest(registry, world.db, sam, campaign, 'inventory.add', null)).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(rope().qty).toBe(5);
    expect(lamp().qty).toBe(1);
  });

  // Purpose: latestChange takes the same target: the rope's change, not the lamp's later one; none on a row without one.
  it('latestChange on one row finds that row’s change only', async () => {
    await addTo(ROPE, 5);
    await addTo(LAMP, 3);
    const onRope = world.tables.events.find((e) => e.type === 'inventory.add' && e.target_id === ROPE);
    world.signInAs(sam.id);
    expect(await latestChange(world.db, campaign, 'inventory.add', sam.id, { table: 'inventory_lines', id: ROPE })).toBe(onRope?.id);
    expect(await latestChange(world.db, campaign, 'inventory.add', sam.id, { table: 'inventory_lines', id: 'line-none' })).toBeNull();
  });
});

describe('findLatestChange: the look-up alone (ub-4)', () => {
  // Purpose: the look-up finds this person's newest change of that kind, the later one of two, and undoes nothing.
  it('the change found: the newest of the kind', async () => {
    await as(sam, addSome, 4);
    await as(sam, addSome, 5);
    const newest = world.tables.events.filter((e) => e.type === 'inventory.add').sort((a, b) => Number(b.seq) - Number(a.seq))[0];
    expect(newest).toBeDefined();
    expect(await findAs(sam, 'inventory.add')).toEqual({ kind: 'found', eventId: newest?.id });
    expect(rope().qty).toBe(5);
  });

  // Purpose: with none of that kind by this person, the look-up answers "nothing to undo".
  it("nothing to undo: none of that kind, or only someone else's", async () => {
    expect(await findAs(sam, 'inventory.add')).toEqual({ kind: 'nothing' });
    await as(sam, addSome, 5);
    expect(await findAs(gm, 'inventory.add')).toEqual({ kind: 'nothing' });
  });

  // Purpose: asked for one row's change, the look-up finds this person's newest change of that kind to that row, not a
  // later one of the same kind to another row (review of #651, finding 4: the HP box's Undo undid another character's).
  it("the change found on one row: not a later one to another row", async () => {
    world.tables.inventory_lines.push({ ...rope(), id: 'line-lamp', name: 'Hooded lamp' });
    await as(sam, addSome, 5);
    const onRope = world.tables.events.find((e) => e.type === 'inventory.add' && e.target_id === ROPE);
    world.signInAs(sam.id);
    await runCommand(registry, world.db, sam, addSome, { campaignId: campaign, lineId: 'line-lamp', qty: 7 });
    expect(await findAs(sam, 'inventory.add')).not.toEqual({ kind: 'found', eventId: onRope?.id });
    world.signInAs(sam.id);
    expect(await findLatestChange(world.db, campaign, 'inventory.add', sam.id, { table: 'inventory_lines', id: ROPE })).toEqual({ kind: 'found', eventId: onRope?.id });
    expect(await findLatestChange(world.db, campaign, 'inventory.add', sam.id, { table: 'inventory_lines', id: 'line-none' })).toEqual({ kind: 'nothing' });
  });

  // Purpose: a failed read is told apart from an empty one.
  it('could not check: the read failed', async () => {
    await as(sam, addSome, 5);
    const spy = failLogReads();
    try {
      expect(await findAs(sam, 'inventory.add')).toEqual({ kind: 'couldNotCheck', message: 'Failed to fetch' });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('an Undo behind a tap shown at once (perf P7b, #730)', () => {
  /** A raise of the count shown at once (a declared change), whose write waits until the test opens its gate. */
  function heldTap() {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((done) => (open = done));
    const addShown = defineCommand({
      name: 'inventory.add',
      target: (input: { campaignId: string; lineId: string; qty: number }) => ({ campaignId: input.campaignId }),
      allowed: (user, target) => isMember(user, target.campaignId),
      change: (input) => ({ campaignId: input.campaignId, kind: 'test.add', values: [`line:${input.lineId}`], payload: null }),
      run: async (db, user, input, meta) => {
        await gate;
        return addSome.run(db, user, input, meta);
      },
    });
    const shown = createRegistry();
    for (const command of [addShown, undoChange]) shown.register(command as never);
    return { shown, addShown, open };
  }

  // Purpose: an Undo tapped while a tap shown at once still waits looks up the newest change only once the queue is
  // empty, so it undoes that tap and not the change before it (Undo stays tappable; spec, Taps shown at once).
  it('undoLatest waits for the queue before it looks for the newest change', async () => {
    const stop = registerStoreMapping({ slices: () => [], version: () => null });
    try {
      await as(sam, addSome, 5);
      const { shown, addShown, open } = heldTap();
      world.signInAs(sam.id);
      const tap = runCommand(shown, world.db, sam, addShown, { campaignId: campaign, lineId: ROPE, qty: 9 });
      const undone = undoLatest(shown, world.db, sam, campaign, 'inventory.add', null);
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      expect(reverts()).toHaveLength(0);
      open();
      expect(await tap).toMatchObject({ ok: true });
      expect(await undone).toMatchObject({ kind: 'undone', result: { ok: true } });
      expect(rope().qty).toBe(5);
    } finally {
      stop();
    }
  });

  // Purpose: the same for one row's own change (undoLatest with a target): it looks only once the tap before it has answered.
  it('undoLatest on one row waits for the queue before it looks for the row’s change', async () => {
    const stop = registerStoreMapping({ slices: () => [], version: () => null });
    try {
      await as(sam, addSome, 5);
      const { shown, addShown, open } = heldTap();
      world.signInAs(sam.id);
      const tap = runCommand(shown, world.db, sam, addShown, { campaignId: campaign, lineId: ROPE, qty: 9 });
      const undone = undoLatest(shown, world.db, sam, campaign, 'inventory.add', { table: 'inventory_lines', id: ROPE });
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      expect(reverts()).toHaveLength(0);
      open();
      expect(await tap).toMatchObject({ ok: true });
      expect(await undone).toMatchObject({ kind: 'undone', result: { ok: true } });
      expect(rope().qty).toBe(5);
    } finally {
      stop();
    }
  });
});
