// #2683 (docs/specs/town.md, TWN13, TWN14, twn-83, twn-84; the migration …_town_2683_dawn_and_stayed.sql): what the shared
// scenarios (townDawnResults, townReturn, townReturnHidden, townLevel) can't hold: the database's own rule of a level, two
// devices at the same moment, the campaign's signal, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. The database lets a level be taken at each moment of the story, and under each rule of a campaign, as the app's table
//      says (levelTownCases.ts); so a player's confirm is refused before the dawn in a town, and goes through after it.
//   2. The clock passes a dawn while the GM reveals the same result by hand, and the same step arrives twice: nothing waits for
//      ever, each request is answered, the clock moves once, and the result is open.
//   3. The dawn that opens a result tells the devices of those who may read it, each by its own signal, and nobody else's; a
//      dawn that opens none tells of the clock alone.
//   4. No person reads what a dawn opened as a list, writes it, or calls the inner functions; a stranger is told no phase.
//   5. Of the notes on a trip, the player who stayed reads none before the return, also by the log; after it only those that
//      the whole group reads: never the GM's own, another player's, or one on a secret result or on a player's suggestion.
import { describe, expect, it } from 'vitest';
import { LEVEL_MOMENTS, LEVEL_RULES } from '../../src/testing/levelTownCases.ts';
import { playLevelMoments } from '../../src/testing/scenarios/levelMoments.ts';
import { addNote } from '../../src/core/notes.ts';
import { backTo, check, clockTo, homeFromTheGate, NOTE, onTheWay, toTheHut, undoTrip } from '../../src/testing/scenarios/returns.ts';
import { newestLine } from '../../src/testing/scenarios/scenario.ts';
import { leaveWithout } from '../../src/testing/scenarios/inTown.ts';
import type { CharacterHandle } from '../../src/testing/scenarios/sceneBuilder.ts';
import type { Market } from '../../src/testing/scenarios/stiltMarket.ts';
import { databaseContext } from './scenarioRuns.ts';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { must } from './world.ts';

type Row = Record<string, unknown>;
const { ctx, world } = databaseContext();
const HOUR = 3600;
const ask = (statement: string) => JSON.parse(runSql(sqlTarget(), statement)) as Row[];

describe('1. a level that waits for downtime', () => {
  it('the database’s rule and a player’s confirm follow the app’s table, at each moment and under each rule', async () => {
    let gatePack = '';
    const taken: string[] = [];
    let played = 0;
    await playLevelMoments(ctx(), async (m: Market, moment) => {
      played += 1;
      const admin = world().admin;
      const campaignId = m.h.campaign.id;
      if (!gatePack) {
        gatePack = must(await admin.from('packs').insert({ owner_user_id: world().gm.id, name: 'Marsh hours', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
        must(await admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: gatePack, created_by: world().gm.id, option_choices: {}, priority: 900 }).select('id'));
        must(await admin.from('library_entries').insert({ pack_id: gatePack, kind: 'rulesSet', pack_entry_id: 'marsh-hours', name: 'marsh-hours', data: { id: 'marsh-hours' } }).select('id'));
        for (const c of [m.h.wren, m.h.ash]) must(await admin.from('actors').update({ level: 1, classes: [{ classRef: 'reed-singer', level: 1, xp: 0 }] }).eq('id', c.id).select('id'));
      }
      const settings = must(await admin.from('campaigns').select('settings').eq('id', campaignId).single()).settings as Row;
      const under = async (rule: (typeof LEVEL_RULES)[number]) => {
        must(await admin.from('campaigns').update({ settings: { ...settings, levelUpWhen: rule.levelUpWhen } as never }).eq('id', campaignId).select('id'));
        must(await admin.from('library_entries').update({ data: { id: 'marsh-hours', levelUp: { gates: rule.timeGate ? [{ kind: 'time' }] : [] } } }).eq('pack_id', gatePack).select('id'));
      };
      const met = (c: CharacterHandle) => ask(`select private.level_needs_met(a, 0, a.level + 1) as met from public.actors a where a.id = '${c.id}'`)[0]!.met;
      for (const rule of LEVEL_RULES) {
        await under(rule);
        expect(met(m.h.wren), `Wren, ${moment.at}; ${rule.says}`).toBe(rule.ready[moment.wren]);
        if ('ash' in moment) expect(met(m.h.ash), `Ash, ${moment.at}; ${rule.says}`).toBe(rule.ready[moment.ash]);
      }
      // The player's own confirm, once on each side of a dawn in the town.
      if (moment.at === LEVEL_MOMENTS[4].at || moment.at === LEVEL_MOMENTS[5].at) {
        await under(LEVEL_RULES[0]!);
        const { error } = await tagged(world().playerA, 'level.confirm', crypto.randomUUID()).rpc('confirm_level', { campaign: campaignId, actor: m.h.wren.id, class_at: 0, to_level: 2, hp_gain: 1 });
        taken.push(error?.message ?? 'done');
      }
      must(await admin.from('campaigns').update({ settings: settings as never }).eq('id', campaignId).select('id'));
    });
    expect(played).toBe(LEVEL_MOMENTS.length);
    expect(taken).toEqual(["This level's needs aren't met yet.", 'done']);
  }, 120_000);
});

/** Home in the market, a secret result waiting, and what moves its clock to seven o'clock, past the dawn. */
async function waiting() {
  const m = await homeFromTheGate(ctx());
  const campaignId = m.h.campaign.id;
  const id = await check(ctx(), m, 'A knock below');
  const { seconds } = must(await world().admin.from('campaign_clocks').select('seconds').eq('campaign_id', campaignId).single());
  const advance = (requestId: string = crypto.randomUUID()) => tagged(world().gm, 'time.advance', requestId).rpc('advance_clock', { campaign: campaignId, by_seconds: 7 * HOUR - Number(seconds) });
  const stored = async () => must(await world().admin.from('check_results').select('revealed').eq('id', id).single()).revealed;
  return { m, campaignId, id, advance, stored };
}

describe('2. two devices at the same moment', () => {
  it('the dawn, and the GM’s reveal by hand: both are answered, and the result is open', async () => {
    const w = await waiting();
    const { ended } = await holdWhile(`perform 1 from public.check_results where id = '${w.id}' for update;`);
    const [dawn, hand] = await Promise.all([w.advance(), tagged(world().gm, 'check.reveal', crypto.randomUUID()).rpc('reveal_check', { result: w.id })]);
    await ended;
    expect(dawn.error).toBeNull();
    // The hand comes second: the result is open already, which it may be told in words, never by a deadlock.
    expect(hand.error?.code ?? null).not.toBe('40P01');
    expect(await w.stored()).toBe(true);
  }, 60_000);

  it('the same step twice under one request id: the clock moves once, and the result is open', async () => {
    const w = await waiting();
    const requestId = crypto.randomUUID();
    const { ended } = await holdWhile(`perform 1 from public.campaign_clocks where campaign_id = '${w.campaignId}' for update;`);
    const answers = await Promise.all([w.advance(requestId), w.advance(requestId)]);
    await ended;
    expect(answers.map((a) => a.error)).toEqual([null, null]);
    expect(Number(must(await world().admin.from('campaign_clocks').select('seconds').eq('campaign_id', w.campaignId).single()).seconds)).toBe(7 * HOUR);
    expect(await w.stored()).toBe(true);
  }, 60_000);
});

describe('3. what the players’ devices are told', () => {
  /** The campaign's signal of results, and each player's own. */
  const signals = async (campaignId: string) => {
    const rows = must(await world().admin.from('campaign_ticks').select('user_id, tick, rest_at').eq('campaign_id', campaignId));
    const own = (id: string) => Number(rows.find((r) => r.user_id === id)?.tick ?? 0);
    return { rest: rows.find((r) => r.user_id === null)?.rest_at, playerA: own(world().playerA.id), playerB: own(world().playerB.id) };
  };

  it('a dawn that opens a result tells those who may read it, by their own signals; one that opens none tells nobody of them', async () => {
    const w = await waiting();
    const before = await signals(w.campaignId);
    expect((await w.advance()).error).toBeNull();
    const opened = await signals(w.campaignId);
    expect(opened).toEqual({ rest: before.rest, playerA: before.playerA + 1, playerB: before.playerB + 1 });
    await clockTo(ctx(), w.m, 31 * HOUR);
    expect(await signals(w.campaignId)).toEqual(opened);
  }, 60_000);

  it('the dawn in another town tells the one who stayed nothing, not even that something opened', async () => {
    const m = await homeFromTheGate(ctx());
    const campaignId = m.h.campaign.id;
    const den = await m.h.place('shrine', { settlement: { size: 'Village' } });
    await leaveWithout(ctx(), m, m.h.ash, den);
    await check(ctx(), m, 'A knock below');
    await backTo(ctx(), m, den);
    const before = await signals(campaignId);
    await clockTo(ctx(), m, 7 * HOUR);
    expect((await ctx().stored('check_results', { campaign_id: campaignId })).map((r) => r.revealed)).toEqual([true]);
    expect(await signals(campaignId)).toEqual({ ...before, playerA: before.playerA + 1 });
  }, 60_000);
});

describe('4. the rights', () => {
  it('the inner functions and the table are nobody’s; a person who is signed out asks for no phase', () => {
    const inner = ['trip_ends_in(uuid, uuid, uuid)', 'parted_since(uuid)', 'trail_until(uuid, integer, uuid)', 'place_shown_before(uuid, integer, uuid, timestamptz)', 'dawn_results(uuid, text, bigint, jsonb, boolean)', 'came_to_town_at(uuid, uuid, uuid)', 'trip_group(uuid, uuid)', 'check_result_untold_to(uuid, uuid)', 'place_called(public.places, timestamptz)', 'entry_named_since(uuid, uuid, text, timestamptz)','level_phase(uuid, uuid)', 'opened_by_downtime(uuid, uuid)'];
    for (const role of ['anon', 'authenticated']) {
      for (const fn of inner) expect(ask(`select has_function_privilege('${role}', 'private.${fn}', 'execute') as may`)[0]!.may, `${role}: ${fn}`).toBe(false);
      for (const right of ['select', 'insert', 'update', 'delete']) expect(ask(`select has_table_privilege('${role}', 'private.dawn_openings', '${right}') as may`)[0]!.may, `${role}: ${right}`).toBe(false);
    }
    expect(ask("select has_function_privilege('anon', 'public.level_phase(uuid, uuid)', 'execute') as may")[0]!.may).toBe(false);
  }, 60_000);

  it('a stranger is told no phase, and a member of another’s character only whether an expedition is under way', async () => {
    const w = await waiting();
    const phase = async (who: 'outsider' | 'playerA' | 'playerB' | 'gm', actor: string) => (await world()[who].db.rpc('level_phase', { campaign: w.campaignId, actor })).data;
    const wren = w.m.h.wren.id;
    expect([await phase('outsider', wren), await phase('playerA', wren), await phase('playerB', wren), await phase('gm', wren)]).toEqual([null, 'adventure', 'downtime', 'adventure']);
    // A character that is not there reads as another's does, so nobody finds out by asking.
    expect(await phase('playerB', crypto.randomUUID())).toBe('downtime');
  }, 60_000);
});

describe('5. the notes on a trip', () => {
  it('the one who stayed reads none before the return, and after it the group’s alone', async () => {
    const m = await homeFromTheGate(ctx());
    const campaignId = m.h.campaign.id;
    await toTheHut(ctx(), m);
    await onTheWay(ctx(), m);
    const admin = world().admin;
    // Not in play yet: a note about it is its owner's, or the GM's alone, also on a line that the whole group reads.
    const pending = async (name: string, owner: Row) => must(await admin.from('actors').insert({ campaign_id: campaignId, name, kind: 'pc', approval: 'pending', ...owner } as never).select('id').single()).id as string;
    const drafted = await pending('Fennel', { owner_type: 'user', owner_user_id: world().playerA.id });
    const kept = await pending('Sorrel', { owner_type: 'gm', owner_user_id: null });
    const line = async (table: 'travel_groups' | 'scene_suggestions', type: string) => {
      const [row] = await ctx().stored(table, { campaign_id: campaignId });
      return newestLine(ctx(), { campaignId, table, id: String(row!.id) }, type);
    };
    const day = await line('travel_groups', 'travel.dayStart');
    const secretId = await check(ctx(), m, 'A knock below');
    const secret = await newestLine(ctx(), { campaignId, table: 'check_results', id: secretId }, 'check.record');
    const wish = await line('scene_suggestions', 'sceneSuggestion.send');
    await ctx().as('gm', addNote, { campaignId, text: 'For the GM: the heron lied.', annotatesEventId: day, aboutActorId: kept });
    await ctx().as('gm', addNote, { campaignId, text: 'For Fennel: bring rope.', annotatesEventId: day, aboutActorId: drafted });
    await ctx().as('gm', addNote, { campaignId, text: 'The knock was a barge.', annotatesEventId: secret });
    await ctx().as('playerA', addNote, { campaignId, text: 'Wren would rather wait.', annotatesEventId: wish });
    const CLOSED = ['For the GM: the heron lied.', 'For Fennel: bring rope.', 'The knock was a barge.', 'Wren would rather wait.'];
    const read = async (who: 'gm' | 'playerA' | 'playerB') => {
      const texts = must(await world()[who].db.from('notes').select('text').eq('campaign_id', campaignId)).map((n) => String(n.text));
      const log = JSON.stringify(must(await world()[who].db.from('events').select('after').eq('campaign_id', campaignId).eq('target_table', 'notes')));
      return { texts: texts.sort(), logged: [NOTE, ...CLOSED].filter((text) => log.includes(text)).sort() };
    };
    const only = (...texts: string[]) => ({ texts: texts.sort(), logged: texts.sort() });
    expect(await read('playerB'), 'while the party is away').toEqual(only());
    expect(await read('playerA'), 'the one who travels').toEqual(only(NOTE, CLOSED[1]!, CLOSED[3]!));

    await backTo(ctx(), m, m.market);
    expect(await read('playerB'), 'after the return').toEqual(only(NOTE));
    expect((await read('gm')).texts, 'the GM').toEqual([NOTE, ...CLOSED].sort());

    await undoTrip(ctx(), m, 'expedition.end');
    expect(await read('playerB'), 'the end undone').toEqual(only());
  }, 90_000);
});
