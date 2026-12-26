// Skill points a player moves (PLT11, #1826, migration PM3), what only the real database shows. What both sides share is in
// src/testing/scenarios/movePoints.scenario.ts. Invented classes and skills.
//   Purpose:
//   1. Two devices at once: one move lands, the other is told the points changed.
//   2. Past the app: a plain write that carries the name of the command is refused, whatever the character's status, a
//      plain write without it still only adds, and the function holds the limits and refuses everyone but the owner, and
//      a request that carries no name.
//   3. The log's Undo asked by the owner and the GM at once puts the points back once.
//   4. The GM's take-back sent twice at once puts the points back once, and both answer the same.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Points = Record<string, number>;

let world: World;

const tagged = (person: Person, type: string, requestId: string = crypto.randomUUID()) =>
  taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as Person['db'];
const wren = async (expertise: Points) =>
  must(await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Wren', level: 1, classes: [{ classRef: 'knack-lamplighter', level: 1, xp: 0 }], expertise, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single()).id as string;
const pointsOf = async (id: string) => must(await world.admin.from('actors').select('expertise').eq('id', id).single()).expertise as Points;
const move = (person: Person, actor: string, seen: Points, points: unknown) => tagged(person, 'character.movePoints').rpc('move_skill_points', { actor, seen, points: points as never });
/** Straight to the table, under the command's name or none. */
const write = (db: Person['db'], id: string, expertise: unknown) => db.from('actors').update({ expertise } as never).eq('id', id).select('id');

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(JSON.stringify({
    format: 'tabletop-pack', formatVersion: 2, meta: { id: 'knack-rules', name: 'Knack rules', version: '1.0.0', kind: 'setting' },
    classes: [{ id: 'knack-lamplighter', name: 'Lamplighter', skills: { die: 'd6', rollMode: 'x-in-6', names: { WL: 'Wick lore', SB: 'Soft boots' }, points: { atStart: 3, perLevel: 1, base: 1, best: 3 } } }],
  }));
  if (!read.ok) throw new Error(read.message);
  const registry = createAppRegistry();
  const db = world.gm.db as unknown as Db;
  const made = await runCommand(registry, db, await loadCurrentUser(db), importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  const attached = await runCommand(registry, db, await loadCurrentUser(db), attachPack, { campaignId: world.campaignId, packId: made.value });
  if (!attached.ok) throw new Error(attached.message);
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('skill points a player moves, on the database', () => {
  it('lets one of two devices through at once and tells the other', async () => {
    const id = await wren({ WL: 2 });
    const both = await Promise.all([move(world.playerA, id, { WL: 2 }, { WL: 1, SB: 1 }), move(world.playerA, id, { WL: 2 }, { SB: 2 })]);
    expect(both.map((r) => r.error?.code ?? 'landed').sort()).toEqual(['GR409', 'landed']);
    expect(await pointsOf(id)).toEqual(both[0]!.error ? { SB: 2 } : { WL: 1, SB: 1 });
  });

  it('holds the limits on the command, refuses a plain write that carries its name, and a plain write without it only adds', async () => {
    const id = await wren({ WL: 2 });
    for (const bad of [{ WL: 3 }, { WL: 2, SB: 2 }, { WL: 1, ZZ: 1 }, { WL: '2' }, { WL: [1] }, [1], { WL: 0 }, { WL: -1 }, { WL: 0.5 }]) {
      expect((await move(world.playerA, id, { WL: 2 }, bad)).error, JSON.stringify(bad)).not.toBeNull();
    }
    // A move the command would take, straight to the table: on a living character, a dead one and an archived one.
    const others = await Promise.all(['dead', 'archived'].map(async (status) => {
      const other = await wren({ WL: 2 });
      must(await world.admin.from('actors').update({ status: status as never }).eq('id', other).select('id'));
      return other;
    }));
    for (const hero of [id, ...others]) {
      await write(tagged(world.playerA, 'character.movePoints'), hero, { WL: 1, SB: 1 });
      expect(await pointsOf(hero)).toEqual({ WL: 2 });
    }
    expect((await write(tagged(world.playerA, 'character.edit'), id, { SB: 2 })).error?.code).toBe('42501');
    expect((await write(world.playerA.db, id, { SB: 2 })).error?.code).toBe('42501');
    expect(await pointsOf(id)).toEqual({ WL: 2 });
  });

  it('refuses everyone but the owner, and a request with no name', async () => {
    const id = await wren({ WL: 2 });
    for (const person of [world.playerB, world.gm, world.outsider]) expect((await move(person, id, { WL: 2 }, { SB: 2 })).error?.code).toBe('42501');
    expect((await world.playerA.db.rpc('move_skill_points', { actor: id, seen: { WL: 2 }, points: { SB: 2 } })).error?.code).toBe('22023');
    expect(await pointsOf(id)).toEqual({ WL: 2 });
  });

  it('undoes a move once when the owner and the GM both undo it from the log at once', async () => {
    const id = await wren({ WL: 2 });
    expect((await move(world.playerA, id, { WL: 2 }, { WL: 1, SB: 1 })).error).toBeNull();
    const line = must(await world.gm.db.from('events').select('id').eq('target_id', id).eq('type', 'character.movePoints').single());
    const both = await Promise.all([world.playerA, world.gm].map((person) => person.db.rpc('undo_request', { event_id: line.id })));
    expect(both.filter((r) => r.error === null)).toHaveLength(1);
    expect(await pointsOf(id)).toEqual({ WL: 2 });
    expect(must(await world.admin.from('events').select('id').eq('reverts_event_id', line.id))).toHaveLength(1);
  });

  it("takes a note's points back once when the same request comes twice at once", async () => {
    const id = await wren({ WL: 2 });
    expect((await move(world.playerA, id, { WL: 2 }, { WL: 1, SB: 1 })).error).toBeNull();
    const rows = must(await world.gm.db.rpc('added_notes', { campaign: world.campaignId })) as { player_user_id: string; through: number }[];
    const through = Math.max(...rows.filter((n) => n.player_user_id === world.playerA.id).map((n) => Number(n.through)));
    const requestId = crypto.randomUUID();
    const send = () => tagged(world.gm, 'added.takeBack', requestId).rpc('take_back_added', { campaign: world.campaignId, player: world.playerA.id, through });
    const [one, two] = await Promise.all([send(), send()]);
    expect(one.error ?? two.error).toBeNull();
    expect(two.data).toEqual(one.data);
    expect(await pointsOf(id)).toEqual({ WL: 2 });
    expect(must(await world.admin.from('events').select('id').eq('target_id', id).eq('type', 'added.takeBack'))).toHaveLength(1);
  });
});
