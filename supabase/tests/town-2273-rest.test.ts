// #2273 (docs/specs/town.md, TWN11, L8, L9; the migration …_town_2273_rest.sql): what the shared scenarios (townRest,
// townRestUndo, townRestHidden) can't hold: the table of what a night heals, two devices at the same moment, the way out of
// the town that #2272 will call, the campaign's signal, the rights, and the speed. A local database only; every name is
// invented.
//   Purpose:
//   1. The database reads what a night in a town heals as the app does: one table of cases for both.
//   2. A dawn, a start, a change and an early end at the same moment each go through or are refused in words; a character has
//      one rest, and each night and each full day is given once. The same request sent again does nothing more, and for
//      another campaign or another character it gives nothing of the first.
//   3. private.end_town_rests ends the rests of those who leave, theirs alone; the Undo of that request opens them again until
//      a dawn has passed.
//   4. The campaign hears of the clock alone: a rest, its change, its end, a night and a full day tell one player and the GM.
//   5. No person writes a rest or what it gave, nor reads one that is not theirs; the inner functions are nobody's to call.
//   6. A clock that moves where nobody rests looks at one index; ninety days with six who rest stay under the limit.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NIGHT_OPTION, TOWN_NIGHT_CASES } from '../../src/testing/townNightCases.ts';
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
const packs: string[] = [];
const actors = { wren: '', ash: '', far: '' };
const HOUR = 3600;
const DAY = 24 * HOUR;
/** Noon of the third day; the next dawn. */
const NOON = 2 * DAY + 12 * HOUR;
const DAWN = 3 * DAY + 6 * HOUR;
const ATTIC = { inn: 'place:rest', room: 'service:host:attic', name: 'The attic', price: { heron: 0 }, pay: 'inAdvance', nights_ahead: 99, taken_seconds: 0 };
const sql = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

const rpc = async (person: Person, type: string, name: string, args: Row, requestId = crypto.randomUUID() as string): Promise<Answer> => {
  const { data, error } = await tagged(person, type, requestId).rpc(name as 'rest_in_town', args as never);
  return { data, error };
};
const rest = (how: 'sleep' | 'day', { person = world.playerA, actor = actors.wren, campaign = campaignId, id }: { person?: Person; actor?: string; campaign?: string; id?: string } = {}) =>
  rpc(person, 'town.restHere', 'rest_in_town', { campaign, actor, how }, id);
const setEnd = (restId: string, ends: number, person = world.gm, id?: string, campaign = campaignId) => rpc(person, 'town.restUntil', 'set_town_rest_end', { campaign, rest: restId, ends }, id);
const endIt = (restId: string, person = world.gm, id?: string, campaign = campaignId) => rpc(person, 'town.endRest', 'end_town_rest', { campaign, rest: restId }, id);
const advance = (by: number, id?: string) => rpc(world.gm, 'time.advanceBy', 'advance_clock', { campaign: campaignId, by_seconds: by }, id);
const undo = (eventId: string, person = world.gm, id?: string) => rpc(person, 'event.undo', 'undo_request', { event_id: eventId }, id);
const began = async (how: 'sleep' | 'day', actor = actors.wren, person = world.playerA) => must(await rest(how, { actor, person })) as string;
const restsOf = async (campaign = campaignId) => must(await world.admin.from('town_rests').select('id, actor_id, kind, ends_seconds, ended_by, undone').eq('campaign_id', campaign).order('created_at')) as Row[];
const live = async () => (await restsOf()).filter((r) => r.ended_by === null && !r.undone);
const gains = async () => (must(await world.admin.from('town_rest_gains').select('actor_id, at_seconds, what, undone').eq('campaign_id', campaignId).order('at_seconds').order('what', { ascending: false })) as Row[]).filter((g) => !g.undone).map((g) => [g.at_seconds, g.what]);
const lineOf = async (table: string, target?: string) => {
  const lines = world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', table);
  return String(must(await (target ? lines.eq('target_id', target) : lines).order('seq', { ascending: false }).limit(1).single()).id);
};
const setting = async (name: string, entries: (packId: string) => object[], choices: Record<string, string>, campaign = campaignId, priority = 1) => {
  const packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  packs.push(packId);
  must(await world.admin.from('library_entries').insert(entries(packId) as never).select('id'));
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: packId, created_by: world.gm.id, option_choices: choices, priority }).select('id'));
  return packId;
};
const entry = (packId: string, kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
const character = async (campaign: string, name: string, owner: Person) =>
  must(await world.admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' }).select('id').single()).id as string;
/** A campaign whose expedition ended in the market; its players' characters each have a bed there. */
const inMarket = async (campaign: string, packId: string, who: string[]) => {
  const place = must(await world.admin.from('places').insert({ campaign_id: campaign, name: 'Moth Market', pack_id: packId, pack_entry_id: 'market', safety: 'safe', town: {} }).select('id').single()).id as string;
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaign, expedition_id: trip, group_number: 1, place_id: place }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  // Paid ahead, so a dawn asks no coin.
  must(await world.admin.from('town_rooms').insert(who.map((actor_id) => ({ campaign_id: campaign, actor_id, town_id: place, ...ATTIC }))).select('id'));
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
  const packId = await setting('Moth market', (id) => [
    entry(id, 'rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }], betweenAdventures: { fullDayRest: { heal: '1d4', text: 'Lie still.' } }, settlement: { overnight: { onGoodRest: [{ heal: 1 }] } } }),
    entry(id, 'location', 'market', {}),
    entry(id, 'location', 'rest', { parentId: 'market', offers: 'lodging', quality: 'common' }),
  ], {});
  must(await world.admin.from('campaign_packs').insert({ campaign_id: otherCampaign, pack_id: packId, created_by: world.gm.id, priority: 1 }).select('id'));
  town = await inMarket(campaignId, packId, [actors.wren, actors.ash]);
  await inMarket(otherCampaign, packId, [actors.far]);
}, 120_000);

/** Noon, and nobody has rested, past the rules and the log. */
beforeEach(async () => {
  for (const campaign of [campaignId, otherCampaign]) await world.admin.from('town_rests').delete().eq('campaign_id', campaign);
  must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
});

afterAll(async () => {
  await world.admin.from('campaigns').delete().in('id', [campaignId, otherCampaign]);
  await world.admin.from('packs').delete().in('id', packs);
  await tearDownWorld(world);
}, 60_000);

describe('1. what a night in a town heals', () => {
  it('is what the table of cases says', async () => {
    const gauges = await Promise.all(TOWN_NIGHT_CASES.map(async (c) => {
      const gauge = must(await world.admin.from('campaigns').insert({ name: 'The Moth Gauge', created_by: world.gm.id }).select('id').single()).id as string;
      for (const [at, set] of c.sets.entries()) {
        await setting(`Gauge ${at}`, (id) => [entry(id, 'rulesSet', String(set.id), set), ...(at === 0 ? [entry(id, 'option', 'fen-living', NIGHT_OPTION)] : [])], at === 0 ? (c.choices ?? {}) : {}, gauge, at + 1);
      }
      if (!c.lives) return { gauge, who: null };
      const who = await character(gauge, 'Wren', world.playerA);
      must(await world.admin.from('lifestyle_picks').insert({ campaign_id: gauge, actor_id: who, way: 'common', name: 'Common', picked_seconds: 0 }).select('id'));
      return { gauge, who };
    }));
    try {
      const read = sql(`select v.i, case when h.heals -> 'ways' ? v.who then h.heals -> 'ways' -> v.who else h.heals -> 'night' end as heal
        from (values ${gauges.map(({ gauge, who }, i) => `(${i}, '${gauge}'::uuid, '${who ?? 'nobody'}')`).join(', ')}) v(i, campaign, who)
        cross join lateral (select private.town_rest_heals(v.campaign) as heals) h order by v.i`);
      expect(TOWN_NIGHT_CASES.map((c, i) => [c.says, read[i]!.heal ?? null])).toEqual(TOWN_NIGHT_CASES.map((c) => [c.says, c.heal]));
    } finally {
      await world.admin.from('campaigns').delete().in('id', gauges.map((g) => g.gauge));
    }
  }, 60_000);
});

describe('2. at the same moment, and again', () => {
  /** Runs all while another session holds the clock, or every rest, until all of them wait. */
  const together = async (all: (() => Promise<Answer>)[], held: 'campaign_clocks' | 'town_rests' = 'campaign_clocks'): Promise<Answer[]> => {
    const { ended } = await holdWhile(`perform 1 from public.${held} where campaign_id = '${campaignId}' for update;`, `count(*) filter (where s.wait_event_type = 'Lock' and s.usename = 'authenticator') >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };
  const errorsOf = (answers: Answer[]) => answers.map((a) => a.error?.message ?? null);

  it('two starts from two devices: one rest, and the other is refused in words', async () => {
    const answers = await together([() => rest('sleep'), () => rest('day', { person: world.gm })]);
    expect(errorsOf(answers).sort()).toEqual(['Wren is resting already. Nothing changed.', null].sort());
    expect((await live()).length).toBe(1);
  }, 60_000);

  it('the same start sent twice at once, and again later, is one rest', async () => {
    const id = crypto.randomUUID();
    const answers = await together([0, 1].map(() => () => rest('day', { id })));
    expect([errorsOf(answers), answers[0]!.data === answers[1]!.data]).toEqual([[null, null], true]);
    expect((await rest('day', { id })).data).toBe(answers[0]!.data);
    expect((await restsOf()).length).toBe(1);
  }, 60_000);

  it('a request sent again for another character or another campaign gives nothing of the first', async () => {
    const id = crypto.randomUUID();
    const first = must(await rest('day', { id }));
    // For a character who is not theirs: the usual refusal.
    expect((await rest('day', { id, actor: actors.ash })).error?.code).toBe('42501');
    for (const other of [await rest('day', { id, person: world.gm, actor: actors.ash }), await rest('day', { id, actor: actors.far, campaign: otherCampaign }), await rest('day', { id, person: world.playerB, actor: actors.ash })]) {
      expect(other.data === first, 'the first one’s rest').toBe(false);
    }
    // The GM's two answer the row that was named, and change nothing in the other campaign.
    const far = must(await rest('day', { actor: actors.far, campaign: otherCampaign })) as string;
    const change = crypto.randomUUID();
    must(await setEnd(String(first), DAWN + 5 * DAY, world.gm, change));
    await setEnd(far, DAWN + 5 * DAY, world.gm, change, otherCampaign);
    expect((await endIt(String(first), world.gm, undefined, otherCampaign)).error?.message).toBe('That rest is over. Nothing changed.');
    expect((await restsOf()).find((r) => r.id === first)).toMatchObject({ ends_seconds: DAWN + 5 * DAY, ended_by: null });
  }, 60_000);

  it('the dawn, and a start: the start is before it and has that night, or after it and ends at the next', async () => {
    // One rests already, so the dawn has work.
    await began('sleep', actors.ash, world.playerB);
    expect(errorsOf(await together([() => advance(DAWN - NOON), () => rest('sleep')]))).toEqual([null, null]);
    const slept = (await gains()).length;
    expect((await live()).length).toBe(slept === 2 ? 0 : 1);
  }, 60_000);

  it("the dawn over a full day's end, and the GM's change or early end: the change stands, or is refused as the rest is over", async () => {
    for (const change of [(id: string) => setEnd(id, DAWN + 3 * DAY), (id: string) => endIt(id)]) {
      await world.admin.from('town_rests').delete().eq('campaign_id', campaignId);
      must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
      const id = await began('day');
      const [clock, changed] = await together([() => advance(DAWN + DAY - NOON), () => change(id)]);
      expect(clock!.error).toBeNull();
      const [row] = await restsOf();
      if (changed!.error) expect([changed!.error.message, row!.ended_by]).toEqual(['That rest is over. Nothing changed.', 'over']);
      else expect(row!.ended_by).not.toBe('over');
      expect(await gains()).toEqual(changed!.error ? [[DAWN, 'night'], [DAWN + DAY, 'night'], [DAWN + DAY, 'day']] : row!.ended_by === 'gm' ? [] : [[DAWN, 'night'], [DAWN + DAY, 'night']]);
    }
  }, 60_000);

  it('the dawn, and the Undo of the start: the rest is gone and gave nothing, or it stays with its night', async () => {
    const id = await began('sleep');
    const line = await lineOf('town_rests', id);
    const [clock, undone] = await together([() => advance(DAWN - NOON), () => undo(line, world.playerA)], 'town_rests');
    expect(clock!.error).toBeNull();
    const [row] = await restsOf();
    expect([row!.undone, await gains()]).toEqual(undone!.error ? [false, [[DAWN, 'night']]] : [true, []]);
  }, 60_000);

  it('the same step sent twice gives each night once; so does its Undo sent twice take it back once', async () => {
    await began('day');
    const id = crypto.randomUUID();
    expect(errorsOf(await together([0, 1].map(() => () => advance(3 * DAY, id))))).toEqual([null, null]);
    expect(await gains()).toEqual([[DAWN, 'night'], [DAWN + DAY, 'night'], [DAWN + DAY, 'day']]);
    const line = await lineOf('campaign_clocks');
    expect(errorsOf(await together([() => undo(line), () => undo(line)])).filter((e) => e === null).length).toBe(1);
    expect([await gains(), (await live()).length]).toEqual([[], 1]);
  }, 60_000);

  it('the Undo of the clock is refused whole while what it takes back was used; "Set the time" goes through', async () => {
    await began('sleep');
    must(await advance(DAWN - NOON));
    // As #2274 will mark it.
    sql(`with s as (select set_config('grimoire.town_room', 'on', true)), g as (update public.town_rest_gains set used = true from s where campaign_id = '${campaignId}' returning 1) select count(*) as n from g`);
    const clock = async () => Number(must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', campaignId).single()).seconds);
    expect([(await undo(await lineOf('campaign_clocks'))).error?.message, await clock(), (await gains()).length]).toEqual(["That's changed since. Undo the later change first.", DAWN, 1]);
    must(await rpc(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: NOON }));
    expect([await clock(), await gains()]).toEqual([NOON, []]);
  }, 60_000);
});

describe('3. leaving the town with an expedition', () => {
  /** As private.begin_expedition will call it (#2272): in a request of the GM's own. */
  const leave = (who: string[], campaign = campaignId) =>
    sql(`with s as (select set_config('grimoire.request_id', '${crypto.randomUUID()}', true), set_config('grimoire.event_type', 'expedition.start', true), set_config('grimoire.town_room', 'on', true),
        set_config('request.jwt.claims', '{"sub": "${world.gm.id}", "role": "authenticated"}', true))
      select private.end_town_rests('${campaign}', array[${who.map((id) => `'${id}'`).join(', ')}]::uuid[])::text as done from s`);

  it('ends the rests of those who leave and of nobody else; that night gives them nothing; its Undo opens the rest again until a dawn has passed', async () => {
    const wren = await began('day');
    const ash = await began('sleep', actors.ash, world.playerB);
    leave([actors.wren, actors.ash], otherCampaign);
    expect((await live()).length, 'another campaign’s leaving').toBe(2);
    leave([actors.wren]);
    const endedBy = async () => Object.fromEntries((await restsOf()).map((r) => [r.id, r.ended_by]));
    expect(await endedBy()).toEqual({ [wren]: 'left', [ash]: null });
    expect((await undo(await lineOf('town_rests', wren))).error).toBeNull();
    expect(await endedBy()).toEqual({ [wren]: null, [ash]: null });
    leave([actors.wren]);
    must(await advance(DAWN - NOON));
    expect(await gains()).toEqual([[DAWN, 'night']]);
    expect((await undo(await lineOf('town_rests', wren))).error?.message).toBe("That's changed since. Undo the later change first.");
    // The clock that goes back leaves it ended, as the expedition ended it.
    expect((await undo(await lineOf('campaign_clocks'))).error).toBeNull();
    expect(await endedBy()).toEqual({ [wren]: 'left', [ash]: null });
  }, 60_000);
});

describe('4. what others learn', () => {
  type Tick = { user_id: string | null; tick: number; place_at: number; rest_at: number };
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId)) as Tick[];
  const lines = async () => (must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).order('seq')) as Row[]).map((e) => String(e.id));
  /** What the campaign hears, who reads again, and the kinds of the new lines that each player reads. */
  const told = async (act: () => Promise<Answer>) => {
    const [known, before] = [(await lines()).length, await ticks()];
    expect((await act()).error).toBeNull();
    const after = await ticks();
    const whole = (rows: Tick[]) => rows.filter((r) => r.user_id === null).map((r) => [r.tick, r.place_at, r.rest_at])[0]!;
    const own = (rows: Tick[], person: Person) => rows.find((r) => r.user_id === person.id)?.tick ?? 0;
    const wrote = (await lines()).slice(known);
    const read = async (person: Person) => [...new Set((must(await person.db.from('events').select('type').in('id', wrote)) as Row[]).map((r) => r.type))].sort();
    return { campaign: whole(after).map((n, at) => n - whole(before)[at]!), heard: [world.playerA, world.playerB].map((p) => own(after, p) > own(before, p)), read: [await read(world.playerA), await read(world.playerB)] };
  };

  it('a start, a change, an early end and each Undo are one private signal each; a night, a full day, one who left and the way back are for others a move of the clock', async () => {
    // Ash has no room, so a dawn has nothing of their own to tell them.
    await world.admin.from('town_rooms').delete().eq('actor_id', actors.ash);
    const plain = await told(() => advance(DAWN - NOON));
    must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
    const own = (type: string) => ({ campaign: [1, 0, 0], heard: [true, false], read: [[type], []] });
    let id = '';
    expect(await told(async () => {
      const answer = await rest('day');
      id = String(answer.data);
      return answer;
    })).toEqual(own('town.restHere'));
    expect(await told(() => setEnd(id, DAWN + HOUR))).toEqual(own('town.restUntil'));
    expect(await told(() => endIt(id))).toEqual(own('town.endRest'));
    const line = await lineOf('town_rests', id);
    expect(await told(() => undo(line))).toEqual(own('event.undo'));
    const clock = { campaign: plain.campaign, heard: [true, false], read: [['time.advanceBy', 'town.restNight'], ['time.advanceBy']] };
    expect(await told(() => advance(DAWN - NOON)), 'a night').toEqual({ ...clock, read: [['lodging.night', ...clock.read[0]!], clock.read[1]] });
    expect(await told(() => advance(HOUR)), 'the end between two dawns').toEqual(clock);
    expect(await gains()).toEqual([[DAWN, 'night'], [DAWN + HOUR, 'day']]);
    const back = await told(() => rpc(world.gm, 'time.set', 'set_clock', { campaign: campaignId, to_seconds: NOON }));
    expect([back.heard, back.read[1]]).toEqual([[true, false], ['time.set']]);

    // One who is not in the town any more: the rest is over at the dawn, and nobody else hears it.
    const trip = must(await world.admin.from('expeditions').select('id').eq('campaign_id', campaignId).single()).id as string;
    const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The hut', safety: 'safe' }).select('id').single()).id as string;
    const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: place }).select('id').single()).id as string;
    try {
      expect(await told(() => advance(DAWN - NOON)), 'gone').toEqual(clock);
      expect([(await restsOf())[0]!.ended_by, await gains()]).toEqual(['left', []]);
    } finally {
      await world.admin.from('group_places').delete().eq('id', visit);
      await world.admin.from('town_rooms').insert({ campaign_id: campaignId, actor_id: actors.ash, town_id: town, ...ATTIC });
    }
  }, 60_000);
});

describe('5. rights', () => {
  it('the GM and the character’s player read a rest and what it gave, and nobody writes one', async () => {
    await began('day');
    must(await advance(DAWN - NOON));
    for (const [table, changes] of [['town_rests', [{ ends_seconds: 5 }, { undone: true }, { ended_by: 'gm', ended_seconds: 5 }]], ['town_rest_gains', [{ used: true }, { undone: true }, { heal: 99 }]]] as const) {
      const stored = async () => must(await world.admin.from(table).select('*').eq('campaign_id', campaignId)) as Row[];
      const was = await stored();
      const read = async (person: Person) => (must(await person.db.from(table).select('id').eq('campaign_id', campaignId)) as Row[]).length;
      expect([await read(world.playerA), await read(world.gm), await read(world.playerB), await read(world.newcomer), await read(world.outsider)], table).toEqual([1, 1, 0, 0, 0]);
      for (const person of [world.playerA, world.gm]) {
        for (const change of changes) await person.db.from(table).update(change as never).eq('id', String(was[0]!.id));
        await person.db.from(table).delete().eq('id', String(was[0]!.id));
        expect((await person.db.from(table).insert({ ...was[0]!, id: crypto.randomUUID() } as never)).error, table).not.toBeNull();
      }
      expect(await stored(), table).toEqual(was);
    }
  });

  it('only the signed in ask the five functions, each for their own; a request without its own mark does nothing', async () => {
    const may = sql(
      `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
       where (p.proname like '%town_rest%' or p.proname like '%rest_in%' or p.proname in ('heal_amount', 'good_rest_heal', 'full_day_rest', 'spec_text', 'town_night_heal', 'dawn_rest', 'town_dawn', 'full_day_end', 'rest_to_change'))
         and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
    );
    expect(may).toEqual(['end_town_rest', 'rest_in_town', 'set_town_rest_end', 'town_rest_for_players', 'town_rests_for_gm'].map((name) => ({ name, role: 'authenticated' })));
    expect((await world.playerA.db.rpc('rest_in_town', { campaign: campaignId, actor: actors.wren, how: 'sleep' })).error).not.toBeNull();
    for (const person of [world.playerB, world.newcomer, world.outsider]) expect((await rest('sleep', { person })).error?.code).toBe('42501');
    expect((await rest('nap' as 'sleep')).error?.message).toBe("That isn't a way to rest.");
    expect(await restsOf()).toEqual([]);
    const id = await began('day');
    // A rest that is there and one that is not get one answer from those who may not.
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      for (const which of [id, crypto.randomUUID()]) expect([(await setEnd(which, DAWN + DAY, person)).error?.code, (await endIt(which, person)).error?.code]).toEqual(['42501', '42501']);
    }
    expect((await live()).map((r) => [r.id, r.ends_seconds])).toEqual([[id, DAWN + DAY]]);
    expect(((await world.gm.db.rpc('town_rests_for_gm', { campaign: campaignId })).data as Row[]).map((r) => [r.id, r.town_id])).toEqual([[id, town]]);
  });
});

describe('6. speed', () => {
  it('a clock that moves where nobody rests has an index of the live rests alone to look at, and ninety days with six who rest take under four seconds', async () => {
    const [index] = sql(`select pg_get_indexdef('public.town_rests_live'::regclass) as is`);
    expect(index!.is).toMatch(/\(campaign_id\) WHERE \(\(ended_by IS NULL\) AND \(NOT undone\)\)$/);
    const more = await Promise.all(['a', 'b', 'c', 'd'].map((name) => character(campaignId, name, world.playerA)));
    try {
      must(await world.admin.from('town_rooms').insert(more.map((actor_id) => ({ campaign_id: campaignId, actor_id, town_id: town, ...ATTIC }))).select('id'));
      const none = performance.now();
      must(await advance(90 * DAY));
      const without = performance.now() - none;
      must(await world.admin.from('campaign_clocks').update({ seconds: NOON }).eq('campaign_id', campaignId).select('id'));
      for (const actor of [actors.wren, ...more]) must(await setEnd(await began('day', actor), NOON + 120 * DAY));
      must(await setEnd(await began('day', actors.ash, world.playerB), NOON + 120 * DAY));
      const some = performance.now();
      must(await advance(90 * DAY));
      const took = performance.now() - some;
      console.info(`90 days, six rooms: ${Math.round(without)} ms with no rest, ${Math.round(took)} ms with six`);
      expect((await gains()).length).toBe(6 * 90);
      expect(took).toBeLessThan(4000);
    } finally {
      await world.admin.from('actors').delete().in('id', more);
    }
  }, 60_000);
});
