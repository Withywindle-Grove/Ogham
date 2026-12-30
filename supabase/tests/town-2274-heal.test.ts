// #2274 (docs/specs/town.md, TWN11, L8, L9; the migration …_town_2274_heal.sql): what the shared scenarios (townHeal,
// townHealUndo, townHealHidden, townPrepare) can't hold: the table of what dice can give, two devices at the same moment, the
// morning of a night on an expedition beside the preparation in a town, the campaign's signal, the rights, and the speed. A
// local database only; every name is invented.
//   Purpose:
//   1. The database reads what dice can give as the app does: one table of cases for both.
//   2. Two healings, a healing and a harm, a healing and the clock's Undo, and two preparations at the same moment each go
//      through or are refused in words; each night heals once and is prepared once. The same request sent again does nothing
//      more, and for another campaign or another character it gives nothing of the first.
//   3. A pack that changes between the dawn and the tap changes nothing: the row keeps what it gave.
//   4. A preparation in a town leaves the spells as the morning of a night on an expedition leaves them.
//   5. A healing, a preparation and each Undo tell one player and the GM. A change of hit points outside them has the readers it had.
//   6. No person marks a night used or prepared; the inner functions are nobody's to call.
//   7. The read stays quick beside a long log.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DICE_CASES } from '../../src/testing/townHealCases.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: { message: string; code?: string } | null };
let world: World;
let campaignId: string;
let otherCampaign: string;
let town: string;
let packId: string;
const actors = { wren: '', ash: '', far: '' };
const DAY = 24 * 3600;
/** Noon of the third day; the next dawn. */
const NOON = 2 * DAY + 12 * 3600;
const DAWN = 3 * DAY + 6 * 3600;
const LAMP = { spell: 'mire-lamp', level: 1 };
const HUSH = { spell: 'reed-hush', level: 1, reversed: true };
const RULES = { currency: [{ key: 'heron', valueInBase: 10 }], settlement: { overnight: { onGoodRest: [{ heal: 2 }] } } };
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const rpc = async (person: Person, type: string, name: string, args: Row, requestId = crypto.randomUUID() as string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as 'rest_in_town', args as never);
  return { data, error };
};
type By = { person?: Person; actor?: string; campaign?: string; id?: string };
const heal = (gains: string[], { person = world.playerA, actor = actors.wren, campaign = campaignId, id }: By = {}) =>
  rpc(person, 'town.heal', 'heal_in_town', { campaign, actor, rolls: Object.fromEntries(gains.map((gain) => [gain, null])) }, id);
const prepare = (ready: object[], { person = world.playerA, actor = actors.wren, campaign = campaignId, id }: By = {}, kept?: object[]) =>
  rpc(person, 'town.prepareSpells', 'prepare_in_town', { campaign, actor, ready, ...(kept ? { kept } : {}) }, id);
const undo = (eventId: string, person = world.gm, id?: string) => rpc(person, 'event.undo', 'undo_request', { event_id: eventId }, id);
const setHp = async (hp: number, person: Person | null = null, actor = actors.wren) =>
  must(await (person ? tagged(person, 'character.setHp', crypto.randomUUID()) : world.admin).from('actors').update({ hp_current: hp }).eq('id', actor).select('id'));
const hpOf = async (actor = actors.wren) => must(await world.admin.from('actors').select('hp_current').eq('id', actor).single()).hp_current;
const gainsOf = async (actor = actors.wren) =>
  (must(await world.admin.from('town_rest_gains').select('id, at_seconds, what, heal, used, prepared, undone').eq('actor_id', actor).order('at_seconds')) as Row[]).filter((g) => !g.undone);
const waking = async (person = world.playerA, who = actors.wren, campaign = campaignId) => {
  const { data, error } = await person.db.rpc('town_waking', { campaign, who });
  if (error) throw error;
  return data as { hp: number; heals: Row[]; prepare: boolean } | null;
};
const lineOf = async (table: string, type?: string) => {
  const lines = world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', table);
  return String(must(await (type ? lines.eq('type', type) : lines).order('seq', { ascending: false }).limit(1).single()).id);
};
/** A character who slept until that dawn, all in one rest: the night's row. */
const night = async (actor = actors.wren, campaign = campaignId, at = DAWN) => {
  const { town_id } = must(await world.admin.from('town_rooms').select('town_id').eq('actor_id', actor).single());
  const { data: had } = await world.admin.from('town_rests').select('id').eq('actor_id', actor).maybeSingle();
  const rest = had?.id ?? must(await world.admin.from('town_rests').insert({ campaign_id: campaign, actor_id: actor, town_id, kind: 'day', began_seconds: NOON, ends_seconds: NOON + 90 * DAY }).select('id').single()).id;
  return must(await world.admin.from('town_rest_gains').insert({ campaign_id: campaign, actor_id: actor, town_id, rest_id: rest, at_seconds: at, what: 'night', heal: 2 }).select('id').single()).id as string;
};
/** Wren goes to rest at noon, and the clock goes to dawn: the night's row. */
const slept = async () => {
  must(await rpc(world.playerA, 'town.restHere', 'rest_in_town', { campaign: campaignId, actor: actors.wren, how: 'sleep' }));
  must(await rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: DAWN - NOON }));
  return String((await gainsOf())[0]!.id);
};
const character = async (campaign: string, name: string, owner: Person) =>
  must(await world.admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', hp_current: 6, hp_max: 6 }).select('id').single()).id as string;
/** A campaign whose expedition ended in the market; its players' characters each have a bed there. */
const inMarket = async (campaign: string, who: string[]) => {
  const place = must(await world.admin.from('places').insert({ campaign_id: campaign, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: {} }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaign, expedition_id: trip, group_number: 1, place_id: place }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  const attic = { inn: 'place:rest', room: 'service:host:attic', name: 'The attic', price: { heron: 0 }, pay: 'inAdvance', nights_ahead: 99, taken_seconds: 0 };
  must(await world.admin.from('town_rooms').insert(who.map((actor_id) => ({ campaign_id: campaign, actor_id, town_id: place, ...attic }))).select('id'));
  return place;
};

beforeAll(async () => {
  world = await buildWorld();
  const made = async (name: string) => must(await world.admin.from('campaigns').insert({ name, created_by: world.gm.id }).select('id').single()).id as string;
  [campaignId, otherCampaign] = [await made('The Moth Road'), await made('The Far Road')];
  const member = (campaign_id: string, person: Person, base_role: string) => ({ campaign_id, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([
    member(campaignId, world.gm, 'gm'), member(campaignId, world.playerA, 'player'), member(campaignId, world.playerB, 'player'), member(campaignId, world.newcomer, 'player'),
    member(otherCampaign, world.gm, 'gm'), member(otherCampaign, world.playerA, 'player'),
  ]).select('user_id'));
  actors.wren = await character(campaignId, 'Wren', world.playerA);
  actors.ash = await character(campaignId, 'Ash', world.playerB);
  actors.far = await character(otherCampaign, 'Moss', world.playerA);
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([entry('rulesSet', 'rules', RULES), entry('location', 'market', {}), entry('location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' })] as never).select('id'));
  must(await world.admin.from('campaign_packs').insert([campaignId, otherCampaign].map((campaign_id) => ({ campaign_id, pack_id: packId, created_by: world.gm.id, priority: 1 }))).select('id'));
  town = await inMarket(campaignId, [actors.wren, actors.ash]);
  await inMarket(otherCampaign, [actors.far]);
}, 120_000);

/** Noon, and nobody has rested, past the rules and the log; everyone has 1 hit point of 6 and no spells. */
beforeEach(async () => {
  for (const campaign of [campaignId, otherCampaign]) {
    await world.admin.from('town_rests').delete().eq('campaign_id', campaign);
    await world.admin.from('character_play').delete().eq('campaign_id', campaign);
    must(await world.admin.from('actors').update({ hp_current: 1, hp_max: 6 }).eq('campaign_id', campaign).select('id'));
  }
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().in('id', [campaignId, otherCampaign]);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. what dice can give', () => {
  it('is what the table of cases says', () => {
    const rows = sql(`select v.i, private.dice_range(v.dice) as can from (values ${DICE_CASES.map(([dice], i) => `(${i}, '${dice}')`).join(', ')}) v(i, dice) order by v.i`);
    expect(rows.map((r, i) => [DICE_CASES[i]![0], r.can])).toEqual(DICE_CASES.map(([dice, range]) => [dice, range && { least: range[0], most: range[1] }]));
  });
});

describe('2. at the same moment, and again', () => {
  /** Runs all while another session holds the character's row, or the clock, until all of them wait. */
  const together = async (all: (() => Promise<Answer>)[], held: 'actors' | 'campaign_clocks' = 'actors'): Promise<Answer[]> => {
    const { ended } = await holdWhile(`perform 1 from public.${held} where campaign_id = '${campaignId}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };
  const errorsOf = (answers: Answer[]) => answers.map((a) => a.error?.message ?? null);
  const OVER = "That rest can't heal any more. Nothing changed.";

  it('two healings from two devices heal once, and the other is refused in words', async () => {
    const id = await night();
    const answers = await together([() => heal([id]), () => heal([id], { person: world.gm })]);
    expect([errorsOf(answers).sort(), await hpOf()]).toEqual([[OVER, null].sort(), 3]);
  }, 60_000);

  it('the same healing, and the same preparation, sent twice at once and again later, is done once', async () => {
    const gain = await night();
    for (const [send, after] of [[(id: string) => heal([gain], { id }), 3], [(id: string) => prepare([LAMP], { id }), 3]] as const) {
      const id = crypto.randomUUID();
      const answers = await together([0, 1].map(() => () => send(id)), 'campaign_clocks');
      expect([errorsOf(answers), answers.map((a) => a.data), (await send(id)).data, await hpOf()]).toEqual([[null, null], [gain, gain], gain, after]);
    }
  }, 60_000);

  it('a request sent again for another character or another campaign gives nothing of the first', async () => {
    const [mine, ash, far] = [await night(), await night(actors.ash), await night(actors.far, otherCampaign)];
    for (const send of [(gain: string, by: By) => heal([gain], by), (_gain: string, by: By) => prepare([LAMP], by)]) {
      const id = crypto.randomUUID();
      expect((await send(mine, { person: world.gm, id })).data).toBe(mine);
      expect((await send(ash, { id, actor: actors.ash })).error?.code).toBe('42501');
      expect([(await send(ash, { person: world.gm, id, actor: actors.ash })).data, (await send(far, { person: world.gm, id, actor: actors.far, campaign: otherCampaign })).data]).toEqual([null, null]);
    }
    expect((await heal([mine], { actor: actors.far, campaign: otherCampaign })).error?.message).toBe(OVER);
    expect([await hpOf(actors.ash), await hpOf(actors.far)]).toEqual([1, 1]);
  }, 60_000);

  it('a healing and a harm at once: both count, in one order or the other', async () => {
    const id = await night();
    const answers = await together([() => heal([id]), async () => ({ data: await setHp(-3, world.gm), error: null })]);
    expect(errorsOf(answers)).toEqual([null, null]);
    // The harm writes a number, as built: last, it stands; first, the night is added to it.
    expect([-3, -1]).toContain(await hpOf());
  }, 60_000);

  it("a healing, or a preparation, and the Undo of the clock at once: one goes through and the other is refused", async () => {
    for (const send of [(id: string) => heal([id]), () => prepare([LAMP])]) {
      await world.admin.from('town_rests').delete().eq('campaign_id', campaignId);
      must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
      await setHp(1);
      const id = await slept();
      const line = await lineOf('campaign_clocks');
      const [done, back] = errorsOf(await together([() => send(id), () => undo(line)], 'campaign_clocks'));
      expect([done, back].filter((e) => e === null).length, `${done} / ${back}`).toBe(1);
      expect((await gainsOf()).length).toBe(back === null ? 0 : 1);
    }
  }, 60_000);

  it('two preparations from two devices: one is made ready, and the other is refused in words', async () => {
    await night();
    const answers = await together([() => prepare([LAMP]), () => prepare([HUSH], { person: world.gm })], 'campaign_clocks');
    expect(errorsOf(answers).sort()).toEqual(['Wren can prepare spells after the next night. Nothing changed.', null].sort());
    const play = must(await world.admin.from('character_play').select('prepared').eq('actor_id', actors.wren).single());
    expect(play.prepared).toEqual(answers[0]!.error ? [HUSH] : [LAMP]);
  }, 60_000);

  it('the Undo of a healing sent twice at once puts it back once', async () => {
    const id = await night();
    must(await heal([id]));
    const line = await lineOf('town_rest_gains', 'town.heal');
    expect(errorsOf(await together([() => undo(line, world.playerA), () => undo(line)])).filter((e) => e === null).length).toBe(1);
    expect([await hpOf(), (await gainsOf())[0]!.used]).toEqual([1, false]);
  }, 60_000);
});

describe('3. the pack changed between the dawn and the tap', () => {
  it('the night heals what it gave at the dawn', async () => {
    const id = await slept();
    const rules = (heal: number) => world.admin.from('library_entries').update({ data: { id: 'rules', name: 'rules', ...RULES, settlement: { overnight: { onGoodRest: [{ heal }] } } } }).eq('pack_id', packId).eq('pack_entry_id', 'rules').select('id');
    must(await rules(5));
    try {
      expect((await waking())!.heals.map((h) => h.heal)).toEqual([2]);
      must(await heal([id]));
      expect(await hpOf()).toBe(3);
    } finally {
      must(await rules(2));
    }
  });
});

describe('4. a preparation, beside the morning of a night on an expedition', () => {
  it('leaves the same row of spells, with a row before and with none; a list that no morning takes is refused', async () => {
    const stored = async (actor: string) => must(await world.admin.from('character_play').select('prepared, chosen, spells_cast, rested_once, pins, uses_spent').eq('actor_id', actor).single());
    for (const before of [null, { prepared: [LAMP, LAMP], chosen: [HUSH], spells_cast: { '1:mire-lamp': 1 }, uses_spent: { 'Moth song': 1 } }]) {
      for (const table of ['character_play', 'town_rests'] as const) await world.admin.from(table).delete().eq('campaign_id', campaignId);
      for (const actor_id of [actors.wren, actors.ash]) must(await world.admin.from('character_play').insert({ actor_id, campaign_id: campaignId, ...before }).select('actor_id'));
      if (!before) await world.admin.from('character_play').delete().eq('actor_id', actors.wren);
      await night();
      must(await prepare([HUSH, LAMP], {}, [LAMP]));
      // What public.end_night calls for each character.
      expect((await rpc(world.gm, 'character.setSpells', 'set_spells', { actor: actors.ash, new_ready: [HUSH, LAMP], new_chosen: [LAMP], new_cast: {} })).error).toBeNull();
      expect(await stored(actors.wren)).toEqual(await stored(actors.ash));
    }
    await night(actors.wren, campaignId, DAWN + DAY);
    for (const bad of [[{ spell: '', level: 1 }], [{ ...LAMP, more: 1 }], [{ spell: 'mire-lamp', level: -1 }], {}]) expect((await prepare(bad as object[])).error?.message).toBe("Those spells can't be read.");
  });
});

describe('5. what others learn', () => {
  type Tick = { user_id: string | null; tick: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick').eq('campaign_id', campaignId)) as Tick[];
  const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).order('seq')) as Row[]).map((e) => String(e.id));
  /** Which of the two players hears that something changed, and the kinds of the new lines that each reads. */
  const told = async (act: () => Promise<unknown>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    await act();
    const after = await ticks();
    const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const wrote = (await lines()).slice(known);
    const read = async (person: Person) => [...new Set((must(await person.db.from('events').select('type').in('id', wrote)) as Row[]).map((r) => r.type))].sort();
    return { heard: [world.playerA, world.playerB].map((p) => own(after, p) > own(before, p)), read: [await read(world.playerA), await read(world.playerB)], gm: await read(world.gm) };
  };
  const done = async (answer: Promise<Answer>) => expect((await answer).error).toBeNull();

  it('a healing, a preparation with a first row of spells, and each Undo are for one player and the GM', async () => {
    const id = await night();
    const own = (...types: string[]) => ({ heard: [true, false], read: [types, []], gm: types });
    expect(await told(() => done(heal([id])))).toEqual(own('town.heal'));
    const healing = await lineOf('town_rest_gains', 'town.heal');
    expect(await told(() => done(undo(healing, world.playerA)))).toEqual(own('event.undo'));
    expect(await told(() => done(prepare([LAMP])))).toEqual(own('character_play.insert', 'town.prepareSpells'));
    const preparation = await lineOf('character_play', 'town.prepareSpells');
    expect(await told(() => done(undo(preparation)))).toEqual(own('event.undo'));
  }, 60_000);

  it('a change of hit points at the table, by the player and by the GM, and its Undo, are everyone’s; that of a character who is not approved is its player’s and the GM’s', async () => {
    const all = (type: string) => ({ read: [[type], [type]], gm: [type] });
    for (const person of [world.playerA, world.gm]) {
      expect(await told(() => setHp(person === world.gm ? 4 : 2, person))).toMatchObject(all('character.setHp'));
      const line = await lineOf('actors', 'character.setHp');
      expect(await told(() => done(undo(line, person)))).toMatchObject(all('event.undo'));
    }
    const draft = await character(campaignId, 'Fen', world.playerA);
    try {
      must(await world.admin.from('actors').update({ approval: 'pending' }).eq('id', draft).select('id'));
      expect(await told(() => setHp(3, world.gm, draft))).toMatchObject({ read: [['character.setHp'], []], gm: ['character.setHp'] });
    } finally {
      await world.admin.from('actors').delete().eq('id', draft);
    }
    // Every table and kind but the healing: the rule as it was before this migration.
    const [same] = sql(`with c as (
        select o, n, t from unnest(array['approved', 'pending', null]) o cross join unnest(array['approved', 'pending', null]) n cross join unnest(array['user', 'gm']) t
      ), r as (select jsonb_build_object('approval', o, 'owner_type', t, 'owner_user_id', '${world.playerA.id}') a, jsonb_build_object('approval', n, 'owner_type', t, 'owner_user_id', '${world.playerA.id}') b, o, n, t from c)
      select count(*)::int as n, bool_and((l.who_sees, l.owner) is not distinct from (
        case when coalesce(n, '') <> 'approved' and coalesce(o, '') <> 'approved' then case when t = 'user' then 'owner' else 'gm' end else 'all' end,
        case when coalesce(n, '') <> 'approved' and coalesce(o, '') <> 'approved' and t = 'user' then '${world.playerA.id}'::uuid end)) as same
      from r cross join lateral private.log_audience_actors(a, b) l`);
    expect(same).toEqual({ n: 18, same: true });
  }, 60_000);
});

describe('6. rights', () => {
  it('only the signed in ask the three functions, each for their own; nobody writes the marks', async () => {
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where p.proname in ('heal_in_town', 'prepare_in_town', 'town_waking', 'town_heals', 'dice_range', 'is_town_heal', 'town_rest_gain_rules', 'take_back_town_rests')
         and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(['heal_in_town', 'prepare_in_town', 'town_waking'].map((name) => ({ name, role: 'authenticated' })));
    const id = await night();
    for (const person of [world.playerB, world.newcomer, world.outsider]) {
      expect([(await heal([id], { person })).error?.code, (await prepare([LAMP], { person })).error?.code, await waking(person)]).toEqual(['42501', '42501', null]);
    }
    expect([(await waking(world.gm))!.heals.length, await waking(world.playerA, actors.wren, otherCampaign)]).toEqual([1, null]);
    // Without a request of its own nothing is done.
    expect((await world.playerA.db.rpc('heal_in_town', { campaign: campaignId, actor: actors.wren, rolls: { [id]: null } })).error).not.toBeNull();
    for (const bad of [{}, [], null, 'all']) expect((await rpc(world.playerA, 'town.heal', 'heal_in_town', { campaign: campaignId, actor: actors.wren, rolls: bad })).error?.message).toBe("That healing can't be read.");
    for (const person of [world.playerA, world.gm]) for (const change of [{ used: true }, { prepared: true }]) await person.db.from('town_rest_gains').update(change).eq('id', id);
    expect([await gainsOf(), await hpOf()]).toMatchObject([[{ used: false, prepared: false }], 1]);
    expect(town).not.toBe('');
  });
});

describe('7. speed', () => {
  it('thirty nights that wait, and two thousand changes of hit points since, are read in under half a second', async () => {
    for (let n = 0; n < 30; n += 1) await night(actors.wren, campaignId, DAWN + n * DAY);
    sql(`with w as (insert into public.events (campaign_id, type, level, target_table, target_id, before, after, audience)
        select '${campaignId}', 'character.setHp', 'verbose', 'actors', '${actors.wren}', '{"hp_current": 1}', '{"hp_current": 2}', 'gm' from generate_series(1, 2000) returning 1) select count(*) as n from w`);
    const began = performance.now();
    expect((await waking())!.heals.length).toBe(30);
    const took = performance.now() - began;
    console.info(`30 nights, 2,000 changes: ${Math.round(took)} ms`);
    expect(took).toBeLessThan(500);
  }, 60_000);
});
