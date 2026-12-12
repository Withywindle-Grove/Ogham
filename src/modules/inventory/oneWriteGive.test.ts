// A give is one write (SB-6b, #888; spec speed-batch, SB-6): inventory.move sends one request, public.move_line,
// whether the whole line goes, part of a stack goes, or it joins a same-name stack; and it says the same as before when
// the line changed since or was not the mover's to move. Run through the app's registry on the stand-in database
// (src/testing/fakeDb.ts mirrors public.move_line). Invented names and items only.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { moveItem, type CarrierRef } from './inventory.ts';

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let sam: CurrentUser;
let tess: CurrentUser;
let wren: CarrierRef;
let ash: CarrierRef;
let sent: string[];

/** The database as the command sees it, noting each request it sends (a table, or `rpc <name>`). */
function counted(db: Db): Db {
  return new Proxy(db, {
    get(target, key, receiver) {
      if (key === 'from') return (table: string) => (sent.push(table), target.from(table as never));
      if (key === 'rpc') return (name: string, args: unknown) => (sent.push(`rpc ${name}`), (target.rpc as (n: string, a: unknown) => unknown)(name, args));
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
}
const give = (user: CurrentUser, input: Parameters<typeof moveItem.run>[2]) => {
  world.signInAs(user.id);
  sent = [];
  return runCommand(registry, counted(world.db), user, moveItem, input);
};
const line = (id: string) => world.tables.inventory_lines.find((l) => l.id === id);
function wrenLine(id: string, name: string, qty: number, more: Record<string, unknown> = {}) {
  world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wren.actorId, location_id: null, name, qty, stack: 1, per_units: 1, approval: 'approved', container_line_id: null, item_data: {}, version: 1, equipped: false, ...more });
}

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@weirs.example', 'Priya');
  const samId = world.addPerson('sam@weirs.example', 'Sam');
  const tessId = world.addPerson('tess@weirs.example', 'Tess');
  campaign = world.addCampaign('The Sunken Mill', gmId);
  const wrenId = world.addCharacter(campaign, 'Wren', { ownerId: samId });
  const ashId = world.addCharacter(campaign, 'Ash', { ownerId: tessId });
  world.addMember(campaign, samId, 'player', wrenId);
  world.addMember(campaign, tessId, 'player', ashId);
  sam = { id: samId, roles: { [campaign]: 'player' } };
  tess = { id: tessId, roles: { [campaign]: 'player' } };
  wren = { campaignId: campaign, actorId: wrenId, locationId: null, ownerUserId: samId, archived: false };
  ash = { campaignId: campaign, actorId: ashId, locationId: null, ownerUserId: tessId, archived: false };
});

describe('a give is one write (SB-6b)', () => {
  // Purpose: giving a whole line sends one request, and the line answered is the one now on the receiver.
  it('a whole line: one request, the line handed over', async () => {
    wrenLine('line-lamp', 'Hooded lamp', 1);
    const done = await give(sam, { line: { id: 'line-lamp', carrier: wren, version: 1 }, to: ash, qty: 1, of: 1 });
    expect(done).toMatchObject({ ok: true, value: { id: 'line-lamp' } });
    expect(sent).toEqual(['rpc move_line']);
    expect(line('line-lamp')).toMatchObject({ actor_id: ash.actorId, equipped: false });
  });

  // Purpose: giving part of a stack sends one request; the rest stays with the giver and a copy with the count goes.
  it('part of a stack: one request, the rest stays', async () => {
    wrenLine('line-rope', 'Rope', 5);
    const done = await give(sam, { line: { id: 'line-rope', carrier: wren, version: 1 }, to: ash, qty: 2, of: 5 });
    expect(done.ok).toBe(true);
    expect(sent).toEqual(['rpc move_line']);
    expect(line('line-rope')).toMatchObject({ qty: 3, actor_id: wren.actorId });
    const copy = world.tables.inventory_lines.find((l) => l.name === 'Rope' && l.actor_id === ash.actorId);
    expect(copy).toMatchObject({ qty: 2 });
    expect(done.ok && done.value.id).toBe(copy!.id);
  });

  // Purpose: a give that joins a same-name stack on the receiver sends one request, and answers that stack.
  it('a join into a stack: one request, the stack answered', async () => {
    wrenLine('line-arrows', 'Arrows', 6, { stack: 20, source_pack_id: 'pack-1' });
    world.tables.inventory_lines.push({ id: 'line-ash-arrows', campaign_id: campaign, actor_id: ash.actorId, location_id: null, name: 'Arrows', qty: 10, stack: 20, per_units: 1, approval: 'approved', container_line_id: null, item_data: {}, source_pack_id: 'pack-1', version: 1, equipped: false });
    const done = await give(sam, { line: { id: 'line-arrows', carrier: wren, version: 1 }, to: ash, qty: 6, of: 6 });
    expect(done).toMatchObject({ ok: true, value: { id: 'line-ash-arrows', qty: 16 } });
    expect(sent).toEqual(['rpc move_line']);
    expect(line('line-arrows')).toBeUndefined();
  });

  // Purpose: a give from an old copy of the line is refused as changed since, and nothing moves.
  it('a stale version is refused', async () => {
    wrenLine('line-lamp', 'Hooded lamp', 1, { version: 3 });
    const done = await give(sam, { line: { id: 'line-lamp', carrier: wren, version: 2 }, to: ash, qty: 1, of: 1 });
    expect(done).toMatchObject({ ok: false, reason: 'stale' });
    expect(line('line-lamp')).toMatchObject({ actor_id: wren.actorId });
  });

  // Purpose: a player who may not move the line (it is on someone else's character) is refused, and nothing moves.
  it('a player who may not move the line is refused', async () => {
    wrenLine('line-lamp', 'Hooded lamp', 1);
    const whole = await give(tess, { line: { id: 'line-lamp', carrier: wren, version: 1 }, to: ash, qty: 1, of: 1 });
    expect(whole).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(line('line-lamp')).toMatchObject({ actor_id: wren.actorId });
  });
});
