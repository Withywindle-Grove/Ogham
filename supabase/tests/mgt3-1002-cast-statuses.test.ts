// The Magic tab, MM2 (#1002; docs/specs/magic-tab.md, MGT3; supabase/migrations/20261228000020_mgt3_1002_cast_statuses.sql).
// TEST project or a local stack only; invented names (src/testing/scenarios/castPack.ts). What a cast puts on people,
// and what it ends, is proved on both databases by src/testing/scenarios/castStatuses.scenario.ts; here, what only
// direct calls and overlapping requests can show.
//   Purpose:
//   1. No player opens private.status_rules: no right on its table or on a function that fills it, no row left behind by
//      another transaction, no setting of a command, no direct write and no other status command, on a status that the
//      player's own cast put on another's character included.
//   2. A direct call by another player, by an outsider and by nobody signed in is refused; so are a draft's own cast, a
//      length out of shape, more than 50 people and people named at a take-back.
//   3. A person in another group of a split party is refused; an animal goes with either group.
//   4. What an option or a patch gives a spell is the spell's; what a patch keeps from players is not told, nor
//      what a patch that players are not sent says, by a refused or an accepted cast; and a condition made secret by a patch is refused like one that isn't there.
//   5. One request sent twice, also at the same moment, puts one status and spends one casting; a cast that puts nothing
//      on anyone too.
//   6. Casts that cross at the same moment all go through.
//   7. The caster's Undo works after a person left the party's group or play; another player's does not, and an Undo of
//      a cast whose status was changed since is refused whole.
//   8. A cast leaves the opening's table empty.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoEvent } from '../../src/core/undo.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { castPack } from '../../src/testing/scenarios/castPack.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId: string;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Record<string, unknown>[];

interface Hero {
  id: string;
  person: Person;
}

/** A caster of this person's, with these spells ready. */
async function hero(person: Person, spells: Record<string, number> = { 'fen-ward': 2 }, values: Record<string, unknown> = {}): Promise<Hero> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: person.id, approval: 'approved', status: 'active', level: 1,
        classes: [{ classRef: 'mere-walker', level: 1, xp: 0 }], hp_max: 8, hp_current: 8, ...values,
      })
      .select('id')
      .single(),
  );
  const prepared = Object.entries(spells).flatMap(([spell, times]) => Array.from({ length: times }, () => ({ spell, level: 1 })));
  must(await world.admin.from('character_play').upsert({ actor_id: row.id, campaign_id: world.campaignId, prepared, spells_cast: {} }).select('actor_id'));
  return { id: row.id as string, person };
}
const animal = () => hero(world.playerB, {}, { kind: 'animal', name: 'Bramble', classes: [] });

/** The call as the app sends it. */
const cast = (h: Hero, spell: string, args: Record<string, unknown> = {}, request = crypto.randomUUID(), person = h.person) =>
  tagged(person, 'character.castSpell', request).rpc('cast_spell', { actor: h.id, spell, spell_level: 1, change: 1, ...args });
const ward = (...who: Hero[]) => ({ targets: who.map((w) => w.id), condition_id: 'reed-warded', timer_seconds: 1200, timer_unit: 'turn' });
const statuses = async (h: Hero) =>
  must(await world.admin.from('character_statuses').select('*').eq('actor_id', h.id).eq('undone', false).is('ended_at', null).order('created_at')) as Record<string, unknown>[];
const spent = async (h: Hero) => must(await world.admin.from('character_play').select('spells_cast').eq('actor_id', h.id).single()).spells_cast as Record<string, number>;
const undo = async (person: Person, h: Hero) => {
  const [line] = must(await world.admin.from('events').select('id').eq('target_table', 'character_play').eq('target_id', h.id).eq('type', 'character.castSpell').is('reverts_event_id', null).order('seq', { ascending: false }).limit(1));
  return undoEvent(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, world.campaignId, line!.id as string, null);
};

/** The error of one statement (plpgsql) run as this person's own role; null when it went through. Taken back either way. */
function sqlAs(person: Person, steps: string): string | null {
  const claims = JSON.stringify({ sub: person.id, role: 'authenticated' });
  try {
    runSql(sqlTarget(), `do $$ begin perform set_config('request.jwt.claims', '${claims}', true); set local role authenticated; ${steps} raise exception 'it went through'; end $$`);
  } catch (error) {
    const said = (error as Error).message;
    return said.includes('it went through') ? null : said;
  }
  throw new Error('The statement was kept.');
}

beforeAll(async () => {
  world = await buildWorld();
  packId = await as(world.gm, importPack, { pack: castPack() });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the opening', () => {
  it('no signed-in role has a right on its table, or on a function behind the cast', () => {
    const rights = sql(`select r.role, p.what, has_table_privilege(r.role, 'private.cast_openings', p.what) as may
      from (values ('anon'), ('authenticated')) r(role), (values ('select'), ('insert'), ('update'), ('delete')) p(what)`);
    expect(rights).toHaveLength(8);
    expect(rights.filter((r) => r.may)).toEqual([]);
    const behind = sql(`select p.proname as name, has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') as may
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname in ('cast_statuses', 'hold_people', 'cast_people', 'rings_of', 'power_of', 'entry_of_ref', 'forms_at', 'entry_forms', 'for_class_keys', 'spell_says', 'caster_keys', 'status_rules')`);
    expect(behind).toHaveLength(12);
    expect(behind.filter((f) => f.may)).toEqual([]);
    // The functions that a player may call and that write the table: none but the cast.
    const writers = sql(`select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosrc like '%insert into private.cast_openings%'`);
    expect(writers).toEqual([{ name: 'private.cast_statuses' }]);
    const callers = sql(`select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosrc like '%private.cast_statuses(%'`);
    expect(callers).toEqual([{ name: 'public.cast_spell' }]);
  });

  it('a row that another transaction left there opens nothing, and a setting of a command opens nothing', async () => {
    const mine = await hero(world.playerA);
    const theirs = await hero(world.playerB);
    must(await cast(mine, 'fen-ward', ward(theirs)));
    const [on] = await statuses(theirs);
    const left = crypto.randomUUID();
    const put = (id: string) => `insert into public.character_statuses (id, campaign_id, actor_id, name, started_at) values ('${id}', '${world.campaignId}', '${mine.id}', 'Fen-bold', 0);`;
    runSql(sqlTarget(), `do $$ begin insert into private.cast_openings (status_id) values ('${left}'), ('${String(on!.id)}'); end $$`);
    try {
      expect(sqlAs(world.playerA, put(left))).toContain('Only the GM gives a status.');
      const change = `update public.character_statuses set stacks = 5 where id = '${String(on!.id)}';`;
      expect(sqlAs(world.playerA, change)).toContain("You don't have permission to do that.");
      for (const setting of ['grimoire.status_command', 'grimoire.request_id', 'grimoire.event_type']) {
        const set = `perform set_config('${setting}', 'character.castSpell', true); `;
        expect(sqlAs(world.playerA, set + put(crypto.randomUUID())), setting).toContain('Only the GM gives a status.');
        expect(sqlAs(world.playerA, set + change), setting).toContain("You don't have permission to do that.");
      }
      expect(sqlAs(world.playerA, `insert into private.cast_openings (status_id) values ('${crypto.randomUUID()}');`)).toContain('permission denied');
    } finally {
      runSql(sqlTarget(), `do $$ begin delete from private.cast_openings where status_id in ('${left}', '${String(on!.id)}'); end $$`);
    }
  }, 120_000);

  it("a caster changes a status their cast put on another's character by no direct write and no status command", async () => {
    // A condition with levels, so that a step is one the status could take.
    const mine = await hero(world.playerA, { 'again-levels-absent': 1 });
    const theirs = await hero(world.playerB);
    must(await cast(mine, 'again-levels-absent', { ...ward(theirs), condition_id: 'mud-slowed' }));
    const [on] = await statuses(theirs);
    const db = world.playerA.db;
    const id = String(on!.id);
    const tries = [
      db.from('character_statuses').update({ ended_at: 1, end_reason: 'removed' }).eq('id', id).select('id'),
      db.from('character_statuses').update({ undone: true }).eq('id', id).select('id'),
      db.from('character_statuses').insert({ campaign_id: world.campaignId, actor_id: mine.id, name: 'Reed-warded', condition_id: 'reed-warded', started_at: 0 }).select('id'),
      db.rpc('remove_status', { status: id }),
      db.rpc('step_status', { status: id, step: 1 }),
      db.rpc('add_status', { campaign: world.campaignId, actors: [mine.id], status_name: 'Reed-warded', condition_id: 'reed-warded', source: 'condition' }),
    ];
    for (const [i, attempt] of (await Promise.all(tries)).entries()) expect(attempt.error, `try ${i}`).toMatchObject({ code: '42501' });
    expect(await statuses(theirs)).toEqual([on]);
    expect(await statuses(mine)).toEqual([]);
  }, 60_000);
});

describe('2. who may call it, and with what', () => {
  it("refuses another player, an outsider, nobody signed in, and a draft's own cast", async () => {
    const mine = await hero(world.playerA);
    const theirs = await hero(world.playerB);
    for (const person of [world.playerB, world.outsider]) expect((await cast(mine, 'fen-ward', ward(theirs), undefined, person)).error).toMatchObject({ code: '42501' });
    const signature = 'public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text, boolean)';
    expect(sql(`select has_function_privilege('anon', '${signature}', 'execute') as may`)).toEqual([{ may: false }]);
    const draft = await hero(world.playerA, { 'fen-ward': 1 }, { approval: 'draft' });
    expect((await cast(draft, 'fen-ward', ward(theirs))).error).toMatchObject({ code: '42501' });
    must(await cast(mine, 'fen-ward', ward(theirs), undefined, world.gm));
    expect(await statuses(theirs)).toHaveLength(1);
  }, 60_000);

  it('refuses a length out of shape, too many people, and people at a take-back; nothing is spent', async () => {
    const mine = await hero(world.playerA);
    const wrong: [Record<string, unknown>, string][] = [
      [{ timer_seconds: 0 }, 'A timer runs for a whole amount of time above 0.'],
      [{ timer_seconds: 3153600001 }, 'A timer runs for a whole amount of time above 0.'],
      [{ timer_unit: 'x'.repeat(41) }, "A timer's unit is a word of up to 40 characters."],
      [{ length_figures: { level: 1.5 } }, "The length's figures are whole numbers from 1 to 9999."],
      [{ length_figures: { moon: 1 } }, "The length's figures are whole numbers from 1 to 9999."],
      [{ length_figures: [1] }, "The length's figures are whole numbers from 1 to 9999."],
      [{ timer_seconds: null, length_figures: { level: 1 } }, 'Only a timed status keeps the figures of its length.'],
      [{ targets: Array.from({ length: 51 }, () => crypto.randomUUID()) }, 'Who is it on?'],
      [{ change: -1 }, 'Who a spell goes on is said when it is cast.'],
      [{ targets: [crypto.randomUUID()] }, "Someone you chose isn't in your party now. Choose again."],
      [{ condition_id: null }, "That spell doesn't put that status on anyone."],
    ];
    for (const [args, says] of wrong) expect((await cast(mine, 'fen-ward', { ...ward(mine), ...args })).error?.message, JSON.stringify(args).slice(0, 80)).toBe(says);
    expect(await spent(mine)).toEqual({});
    expect(await statuses(mine)).toEqual([]);
  }, 60_000);
});

describe('3. a split party', () => {
  it("refuses a person of the other group; an animal goes with either; the Undo of an earlier cast still works", async () => {
    const mine = await hero(world.playerA, { 'fen-ward': 4 });
    const theirs = await hero(world.playerB);
    const mule = await animal();
    must(await cast(mine, 'fen-ward', ward(theirs)));
    must(await world.gm.db.rpc('choose_party_group', { actor: theirs.id, to_group: null }));
    expect((await cast(mine, 'fen-ward', ward(theirs))).error?.message).toBe("Someone you chose isn't in your party now. Choose again.");
    expect((await undo(world.playerA, mine)).ok).toBe(true);
    expect(await statuses(theirs)).toEqual([]);
    must(await cast(mine, 'fen-ward', ward(mine, mule)));
    expect(await statuses(mule)).toHaveLength(1);
  }, 60_000);
});

describe('4. what options and patches say', () => {
  it("reads an option's and a patch's condition, tells nothing of a patch players can't read, and refuses a condition a patch makes secret", async () => {
    const mine = await hero(world.playerA, { 'option-song': 2, 'patched-song': 2, 'hushed-song': 2, 'crane-song': 2, 'veiled-song': 2, 'plain-song': 2 });
    const entry = (kind: string, id: string, data: Record<string, unknown>) => ({ pack_id: packId, kind, pack_entry_id: id, name: String(data.name ?? id), data });
    const song = (id: string, more: Record<string, unknown>) => entry('spell', id, { name: 'Song', level: 1, ...more });
    const made = must(
      await world.admin
        .from('library_entries')
        .insert([
          song('option-song', { byOption: { 'loud-rule': { conditionId: 'fen-bold' } } }),
          song('patched-song', {}),
          song('hushed-song', {}),
          song('crane-song', { conditionId: 'crane-eyed' }),
          song('veiled-song', {}),
          song('plain-song', { conditionId: 'fen-bold' }),
          // Closed to players by a spell that is not there, not by a word of its own (private.patch_open_in).
          entry('patch', 'veiled-patch', { match: { kind: 'spell', ids: ['veiled-song', 'gone-song'] }, change: { conditionId: 'fen-bold' } }),
          entry('patch', 'plain-patch', { match: { kind: 'spell', ids: ['plain-song', 'gone-song'] }, change: { duration: 'concentration', reversedName: 'Gone song' } }),
          entry('condition', 'crane-eyed', { name: 'Crane-eyed' }),
          entry('patch', 'song-patch', { match: { kind: 'spell', ids: ['patched-song'] }, change: { conditionId: 'fen-bold' } }),
          entry('patch', 'hushed-patch', { match: { kind: 'spell', ids: ['hushed-song'] }, change: { conditionId: 'fen-bold', gmOnly: ['conditionId'] } }),
          entry('patch', 'crane-patch', { match: { kind: 'condition', ids: ['crane-eyed'] }, change: { gmOnly: ['name'] } }),
        ])
        .select('id'),
    );
    try {
      const bold = { targets: [mine.id], condition_id: 'fen-bold' };
      must(await cast(mine, 'option-song', bold));
      must(await cast(mine, 'patched-song', bold));
      const no = "That spell doesn't put that status on anyone.";
      expect((await cast(mine, 'hushed-song', bold)).error?.message).toBe(no);
      for (const person of [world.playerA, world.gm]) expect((await cast(mine, 'veiled-song', bold, undefined, person)).error?.message).toBe(no);
      // An accepted cast is as without the closed patch: no ring, whatever the device says.
      const other = await hero(world.playerA, { 'plain-song': 1 });
      must(await cast(other, 'plain-song', { targets: [other.id], condition_id: 'fen-bold', concentration: true, spell_name: 'Gone song' }));
      expect((await statuses(other)).map((s) => s.name)).toEqual(['Fen-bold']);
      expect((await cast(mine, 'crane-song', { ...bold, condition_id: 'crane-eyed' })).error?.message).toBe(no);
    } finally {
      must(await world.admin.from('library_entries').delete().in('id', made.map((m) => m.id)).select('id'));
    }
  }, 60_000);
});

describe('5. and 6. requests at the same moment', () => {
  it('a request sent twice, late or at once, puts one status and spends one casting', async () => {
    const mine = await hero(world.playerA, { 'steady-flame': 4, 'long-gaze': 2 });
    const theirs = await hero(world.playerB);
    const bold = { targets: [theirs.id, mine.id], condition_id: 'fen-bold', concentration: true };
    const first = crypto.randomUUID();
    await sendTwiceAtOnce(`public.actors where id = '${mine.id}'`, () => cast(mine, 'steady-flame', bold, first));
    must(await cast(mine, 'steady-flame', bold, first));
    expect(await spent(mine)).toEqual({ '1:steady-flame': 1 });
    expect(await statuses(theirs)).toMatchObject([{ name: 'Fen-bold', stacks: 1 }]);
    expect((await statuses(mine)).map((s) => s.name).sort()).toEqual(['Fen-bold', 'Steady flame']);
    // Nobody marked: the ring alone, once.
    const second = crypto.randomUUID();
    await sendTwiceAtOnce(`public.character_play where actor_id = '${mine.id}'`, () => cast(mine, 'long-gaze', {}, second));
    expect(await spent(mine)).toEqual({ '1:steady-flame': 1, '1:long-gaze': 1 });
    expect((await statuses(mine)).map((s) => s.name)).toEqual(['Long gaze']);
  }, 120_000);

  it('two casters who cast on each other at once, eight times over, are both answered', async () => {
    const one = await hero(world.playerA, { 'steady-flame': 8 });
    const two = await hero(world.playerB, { 'steady-flame': 8 });
    const both = { targets: [one.id, two.id], condition_id: 'fen-bold', concentration: true };
    const all = await Promise.all(Array.from({ length: 16 }, (_, i) => cast(i % 2 === 0 ? one : two, 'steady-flame', both)));
    expect(all.filter((a) => a.error).map((a) => a.error?.message)).toEqual([]);
    // Each caster holds one ring; whoever cast last, nothing stands on a ring that ended.
    for (const h of [one, two]) expect((await statuses(h)).filter((s) => s.concentration_id === s.id)).toHaveLength(1);
    const rings = [...(await statuses(one)), ...(await statuses(two))].filter((s) => s.concentration_id === s.id).map((s) => s.id);
    for (const s of [...(await statuses(one)), ...(await statuses(two))]) expect(rings).toContain(s.concentration_id);
  }, 120_000);
});

describe('7. and 8. the Undo', () => {
  it("is the caster's or the GM's, also after a person left play, and refused whole once a status was changed since", async () => {
    const mine = await hero(world.playerA, { 'fen-ward': 3 });
    const theirs = await hero(world.playerB);
    const other = await hero(world.playerB);
    must(await cast(mine, 'fen-ward', ward(theirs, other)));
    expect((await undo(world.playerB, mine)).ok).toBe(false);
    must(await world.admin.from('actors').update({ status: 'archived' }).eq('id', theirs.id).select('id'));
    const back = await undo(world.playerA, mine);
    expect(back.ok ? 'undone' : back.message).toBe('undone');
    expect([await statuses(theirs), await statuses(other), await spent(mine)]).toEqual([[], [], {}]);

    must(await cast(mine, 'fen-ward', ward(mine, other)));
    const [on] = await statuses(other);
    must(await world.gm.db.rpc('remove_status', { status: on!.id }));
    expect(await undo(world.playerA, mine)).toMatchObject({ ok: false });
    expect(await statuses(mine)).toHaveLength(1);
    expect(await spent(mine)).toEqual({ '1:fen-ward': 1 });
  }, 60_000);

  it('a cast leaves the opening empty', () => {
    expect(sql('select count(*)::int as n from private.cast_openings')).toEqual([{ n: 0 }]);
  });
});
