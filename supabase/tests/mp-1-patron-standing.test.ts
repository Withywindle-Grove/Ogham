// MP-1 (#989; docs/specs/magic-tab-memorise-and-pray.md, Testing Decisions, Seam D;
// supabase/migrations/20261217060000_mp1_989_patron_standing.sql). TEST project or a local stack only; invented names
// (Wren serves an invented patron; spells Unmake fear, reversed Make fear, and Reed hum).
//   Purpose:
//   1. Only the GM writes a character's standing with its patron: the GM's change is saved; the owner's, another
//      player's and an outsider's are refused, and the owner can't write the row directly either.
//   2. The GM and the character's owner read the standing; another player reads nothing of it: not the row, not its
//      log lines (hard rule 5).
//   3. Undo restores the standing before, from the toast and from the log, on a character that had no standing yet
//      (the row is made on a line of its own, so the first change is undoable) and on a later change; turning
//      favoured back on keeps the penalty's words.
//   4. "Since" is the campaign clock when favoured last changed, kept while only the words change.
//   5. A memorised entry may be `reversed`: the list keeps it (ready and chosen); cast_spell casts it the reversed way
//      only, under "~<level>:<spell>", and its Undo gives that casting back; a spell memorised both ways at one level
//      is counted by way: cast one, the other stays ready, Undo gives back the right one; the GM's set keeps a
//      reversed casting; the level 0 book path is the normal way only (Francis's ruling, 17 Dec 2026).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const COMMAND = 'character.setPatronStanding';
const asDb = (person: Person) => person.db as unknown as Db;

type Answer = { data: unknown; error: { code?: string; message: string } | null };
type Rpc = { rpc: (fn: string, args: object) => PromiseLike<Answer> };
type Standing = {
  actor_id: string;
  campaign_id: string;
  favoured: boolean;
  since: number | null;
  rolls: number | null;
  spells_a_day: { level: number; count: number }[];
  other: string | null;
  why: string | null;
  atone: string | null;
};
type StandingSet = { favoured: boolean; rolls?: number | null; spells_a_day?: { level: number; count: number }[]; other?: string | null; why?: string | null; atone?: string | null };

const DISFAVOUR: StandingSet = {
  favoured: false,
  rolls: 1,
  spells_a_day: [{ level: 2, count: 0 }, { level: 1, count: 1 }],
  other: 'No blessing at the shrine',
  why: 'Left the lantern unlit at the ford',
  atone: 'Carry the lantern to the far shrine',
};

/** The command's database call, tagged as runCommand tags it. */
const setStanding = (person: Person, set: StandingSet, actor = world.wrenId, requestId = crypto.randomUUID()) =>
  (taggedDb(asDb(person), { type: COMMAND, level: 'simple', requestId }) as unknown as Rpc).rpc('set_patron_standing', { actor, ...set });
const standingNow = async (actor = world.wrenId) =>
  (await world.admin.from('patron_standings').select('*').eq('actor_id', actor).maybeSingle()).data as Standing | null;
const linesOf = async (requestId: string) =>
  must(await world.admin.from('events').select('id, type, request_id, before, after').eq('request_id', requestId).order('seq')) as { id: string; type: string; before: unknown; after: unknown }[];
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
/** The log's Undo of the request's first line, by the GM. */
const undoFromLog = async (requestId: string) => {
  const [first] = await linesOf(requestId);
  return as(world.gm, undoChange, { campaignId: world.campaignId, eventId: first!.id, authorUserId: world.gm.id });
};
/** The toast's Undo: the GM's newest change of the standing, on Wren's row. */
const undoFromToast = async () => {
  const user = (await loadCurrentUser(asDb(world.gm))) as CurrentUser;
  return undoLatest(registry, asDb(world.gm), user, world.campaignId, COMMAND, { table: 'patron_standings' as never, id: world.wrenId });
};
const clockTo = async (seconds: number) =>
  must(await world.admin.from('campaign_clocks').upsert({ campaign_id: world.campaignId, seconds }, { onConflict: 'campaign_id' }).select('campaign_id'));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  // Each test starts with no standing kept for either character.
  await world.admin.from('patron_standings').delete().in('actor_id', [world.wrenId, world.ashId]);
});

describe('1. only the GM writes a standing', () => {
  it("saves the GM's change and gives the standing back", async () => {
    const saved = must(await setStanding(world.gm, DISFAVOUR)) as Standing;
    expect(saved).toMatchObject({ actor_id: world.wrenId, favoured: false, rolls: 1, why: DISFAVOUR.why, atone: DISFAVOUR.atone, other: DISFAVOUR.other });
    expect(saved.spells_a_day).toEqual(DISFAVOUR.spells_a_day);
    expect(await standingNow()).toMatchObject({ favoured: false, rolls: 1 });
  });

  it.each([
    ['the owner', () => world.playerA],
    ['another player', () => world.playerB],
    ['an outsider', () => world.outsider],
  ])('refuses %s', async (_who, person) => {
    const answer = await setStanding(person(), DISFAVOUR);
    expect(answer.error?.code).toBe('42501');
    expect(await standingNow()).toBeNull();
  });

  it("refuses the owner's direct write of the row, made or changed", async () => {
    await world.playerA.db.from('patron_standings').insert({ actor_id: world.wrenId, campaign_id: world.campaignId, favoured: true });
    expect(await standingNow()).toBeNull();
    must(await setStanding(world.gm, DISFAVOUR));
    await world.playerA.db.from('patron_standings').update({ favoured: true }).eq('actor_id', world.wrenId);
    expect(await standingNow()).toMatchObject({ favoured: false });
  });

  it('refuses a penalty in the wrong shape', async () => {
    for (const bad of [
      { favoured: false, rolls: 0 },
      { favoured: false, rolls: 100 },
      { favoured: false, spells_a_day: [{ level: 0, count: 1 }] },
      { favoured: false, spells_a_day: [{ level: 1, count: -1 }] },
      { favoured: false, spells_a_day: [{ level: 1, count: 1 }, { level: 1, count: 0 }] },
      { favoured: false, why: 'x'.repeat(501) },
    ] as StandingSet[]) {
      expect((await setStanding(world.gm, bad)).error, JSON.stringify(bad)).not.toBeNull();
    }
    expect(await standingNow()).toBeNull();
  });
});

describe('2. the GM and the owner read it; another player reads nothing', () => {
  it('the GM and the owner read the row; another player and an outsider read none', async () => {
    must(await setStanding(world.gm, DISFAVOUR));
    const read = async (person: Person) => must(await person.db.from('patron_standings').select('actor_id, favoured').eq('actor_id', world.wrenId)) as unknown[];
    expect(await read(world.gm)).toHaveLength(1);
    expect(await read(world.playerA)).toEqual([{ actor_id: world.wrenId, favoured: false }]);
    expect(await read(world.playerB)).toEqual([]);
    expect(await read(world.outsider)).toEqual([]);
  });

  it('its log lines are read by the GM and the owner, never by another player', async () => {
    const requestId = crypto.randomUUID();
    must(await setStanding(world.gm, DISFAVOUR, world.wrenId, requestId));
    const lines = async (person: Person) =>
      must(await person.db.from('events').select('id, type').eq('target_table', 'patron_standings').eq('target_id', world.wrenId)) as { type: string }[];
    expect((await lines(world.gm)).map((l) => l.type)).toContain(COMMAND);
    expect((await lines(world.playerA)).map((l) => l.type)).toContain(COMMAND);
    expect(await lines(world.playerB)).toEqual([]);
    expect(await lines(world.outsider)).toEqual([]);
  });
});

describe('3. Undo restores the standing before', () => {
  it("the first change makes the row on a line of its own; the command's lines are its own name only", async () => {
    const requestId = crypto.randomUUID();
    must(await setStanding(world.gm, DISFAVOUR, world.wrenId, requestId));
    const lines = await linesOf(requestId);
    expect(lines.map((l) => l.type)).toEqual([COMMAND]);
    expect(lines.every((l) => l.before !== null)).toBe(true);
  });

  it("the log's Undo of the first change leaves the character favoured, with nothing kept", async () => {
    const requestId = crypto.randomUUID();
    must(await setStanding(world.gm, DISFAVOUR, world.wrenId, requestId));
    expect(await undoFromLog(requestId)).toMatchObject({ ok: true });
    expect(await standingNow()).toMatchObject({ favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null });
  });

  it("the toast's Undo of the first change does the same", async () => {
    must(await setStanding(world.gm, DISFAVOUR));
    expect(await undoFromToast()).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await standingNow()).toMatchObject({ favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null });
  });

  it('a later change undone, from either door, gives back the penalty before', async () => {
    must(await setStanding(world.gm, DISFAVOUR));
    const before = await standingNow();
    const requestId = crypto.randomUUID();
    must(await setStanding(world.gm, { ...DISFAVOUR, rolls: 2, spells_a_day: [{ level: 2, count: 1 }] }, world.wrenId, requestId));
    expect(await undoFromLog(requestId)).toMatchObject({ ok: true });
    expect(await standingNow()).toEqual(expect.objectContaining({ rolls: before!.rolls, spells_a_day: before!.spells_a_day, since: before!.since }));
    must(await setStanding(world.gm, { ...DISFAVOUR, why: 'Broke the vigil' }));
    expect(await undoFromToast()).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect((await standingNow())?.why).toBe(DISFAVOUR.why);
  });

  it("turning favoured back on keeps the penalty's words, and its Undo brings the disfavour back", async () => {
    must(await setStanding(world.gm, DISFAVOUR));
    const requestId = crypto.randomUUID();
    must(await setStanding(world.gm, { ...DISFAVOUR, favoured: true }, world.wrenId, requestId));
    expect(await standingNow()).toMatchObject({ favoured: true, rolls: 1, why: DISFAVOUR.why, atone: DISFAVOUR.atone, other: DISFAVOUR.other });
    expect(await undoFromLog(requestId)).toMatchObject({ ok: true });
    expect(await standingNow()).toMatchObject({ favoured: false, rolls: 1 });
  });
});

describe('4. since', () => {
  it('is the clock when favoured changes, and stays while only the words change', async () => {
    await clockTo(3600);
    must(await setStanding(world.gm, DISFAVOUR));
    expect((await standingNow())?.since).toBe(3600);
    await clockTo(7200);
    must(await setStanding(world.gm, { ...DISFAVOUR, why: 'Broke the vigil' }));
    expect((await standingNow())?.since).toBe(3600);
    must(await setStanding(world.gm, { ...DISFAVOUR, favoured: true }));
    expect((await standingNow())?.since).toBe(7200);
  });
});

describe('5. a reversed memorised entry is kept and cast', () => {
  const play = async () =>
    must(await world.admin.from('character_play').select('prepared, chosen, spells_cast').eq('actor_id', world.wrenId).single()) as {
      prepared: unknown[];
      chosen: unknown[] | null;
      spells_cast: Record<string, number>;
    };
  const cast = (change: 1 | -1, reversed = true, spell = 'unmake-fear') =>
    (taggedDb(asDb(world.playerA), { type: change > 0 ? 'character.castSpell' : 'character.uncastSpell', level: 'simple', requestId: crypto.randomUUID() }) as unknown as Rpc).rpc(
      'cast_spell',
      { actor: world.wrenId, spell, spell_level: 1, change, reversed },
    );
  /** The GM's set (set_spells answers nothing): throws on a refusal. `cast` null keeps today's castings. */
  const set = async (ready: unknown[], chosen: unknown[] | null = null, cast: Record<string, number> | null = {}) => {
    const { error } = await world.gm.db.rpc('set_spells', { actor: world.wrenId, new_ready: ready, new_chosen: chosen, new_cast: cast });
    if (error) throw error;
  };

  it('keeps `reversed` on a ready and a chosen entry', async () => {
    const reversed = { spell: 'unmake-fear', level: 1, reversed: true };
    await set([reversed], [reversed, { spell: 'reed-hum', level: 1 }]);
    expect(await play()).toMatchObject({ prepared: [reversed], chosen: [reversed, { spell: 'reed-hum', level: 1 }] });
  });

  it('casts a reversed entry under its own key, and its Undo gives the casting back', async () => {
    await set([{ spell: 'unmake-fear', level: 1, reversed: true }]);
    expect(must(await cast(1))).toEqual({ '~1:unmake-fear': 1 });
    expect((await cast(1)).error?.message).toMatch(/spent/);
    expect(must(await cast(-1))).toEqual({});
  });

  it("a normal cast doesn't spend a reversed entry, nor a reversed cast a normal one", async () => {
    await set([{ spell: 'unmake-fear', level: 1, reversed: true }]);
    expect((await cast(1, false)).error?.message).toMatch(/isn.t ready/);
    await set([{ spell: 'unmake-fear', level: 1 }]);
    expect((await cast(1, true)).error?.message).toMatch(/isn.t ready/);
    expect(must(await cast(1, false))).toEqual({ '1:unmake-fear': 1 });
  });

  it('both ways memorised at one level: cast one, the other stays ready, and Undo gives back the right one', async () => {
    await set([{ spell: 'unmake-fear', level: 1 }, { spell: 'unmake-fear', level: 1, reversed: true }]);
    expect((await play()).prepared).toHaveLength(2);
    expect(must(await cast(1, true))).toEqual({ '~1:unmake-fear': 1 });
    expect((await cast(1, true)).error?.message).toMatch(/spent/);
    expect(must(await cast(1, false))).toEqual({ '~1:unmake-fear': 1, '1:unmake-fear': 1 });
    expect(must(await cast(-1, true))).toEqual({ '1:unmake-fear': 1 });
    expect((await cast(-1, true)).error?.message).toMatch(/hasn.t been cast/);
  });

  it("the GM's set keeps a reversed casting for a reversed entry still ready", async () => {
    await set([{ spell: 'unmake-fear', level: 1, reversed: true }]);
    must(await cast(1, true));
    await set([{ spell: 'unmake-fear', level: 1, reversed: true }], null, null);
    expect((await play()).spells_cast).toEqual({ '~1:unmake-fear': 1 });
  });

  it('the level 0 book path is the normal way only', async () => {
    must(await world.admin.from('actors').update({ spell_book: ['reed-hum'] }).eq('id', world.wrenId).select('id'));
    await set([]);
    const glimmer = (reversed: boolean) =>
      (taggedDb(asDb(world.playerA), { type: 'character.castSpell', level: 'simple', requestId: crypto.randomUUID() }) as unknown as Rpc).rpc('cast_spell', {
        actor: world.wrenId,
        spell: 'reed-hum',
        spell_level: 0,
        change: 1,
        reversed,
      });
    expect((await glimmer(true)).error?.message).toMatch(/isn.t ready/);
    expect(must(await glimmer(false))).toEqual({ '0:reed-hum': 1 });
  });
});
