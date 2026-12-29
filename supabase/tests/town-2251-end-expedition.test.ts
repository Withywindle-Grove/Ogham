// End expedition at a town, on the real database alone (#2251; migration 20270102000500_town_2251_end_expedition_at.sql).
// Who may, what players read, who comes along and Undo are in the shared scenario (endExpeditionAt.scenario.ts). Here:
//   1. the same request, sent twice at one moment, ends the expedition once and moves the clock once;
//   2. two requests at one moment: one ends it, and the other changes nothing;
//   3. everything it changes is one request of one kind, so the log has one line;
//   4. private.travelling_groups answers nobody but the GM, and nobody without an account runs either function.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
const DAY = 86_400;

beforeAll(async () => {
  world = await buildWorld();
}, 120_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** An expedition under way in the world's campaign, and the GM's call that ends it, under one request. */
async function underWay() {
  const campaign = world.campaignId;
  // As start_expedition leaves it: an end is not taken back in Downtime.
  must(await world.admin.from('campaigns').update({ mode: 'adventure' }).eq('id', campaign).select('id'));
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'dungeon' }).select('id').single()).id as string;
  const seconds = async () => Number(must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', campaign).single()).seconds);
  const send = async (requestId: string, name: string) => {
    const db = taggedDb(world.gm.db as unknown as Db, { type: 'expedition.endAt', level: 'simple', requestId } as Parameters<typeof taggedDb>[1]);
    return db.rpc('end_expedition_at', { expedition: trip, place_name: name, transit_seconds: DAY });
  };
  return { campaign, trip, seconds, send, before: await seconds() };
}

describe('public.end_expedition_at', () => {
  // Purpose: a tap whose answer got lost is sent again; the days on the way are counted once.
  it('ends once and moves the clock once when the same request comes twice at one moment', async () => {
    const t = await underWay();
    const request = crypto.randomUUID();
    const answers = await Promise.all([t.send(request, 'Reed Cross'), t.send(request, 'Reed Cross')]);
    expect(answers.map((a) => [a.error, a.data?.id, a.data?.ended_at])).toEqual([[null, t.trip, t.before + DAY], [null, t.trip, t.before + DAY]]);
    expect(await t.seconds()).toBe(t.before + DAY);
    expect(must(await world.admin.from('places').select('id').eq('campaign_id', t.campaign).eq('name', 'Reed Cross'))).toHaveLength(1);
    // Purpose: one request of one kind is one line of the log, with one Undo.
    const lines = must(await world.admin.from('events').select('type, target_table').eq('request_id', request)) as { type: string; target_table: string }[];
    expect([...new Set(lines.map((l) => l.type))]).toEqual(['expedition.endAt']);
    expect(new Set(lines.map((l) => l.target_table))).toEqual(new Set(['campaign_clocks', 'expeditions', 'group_places', 'places', 'place_notes']));

    // Purpose: Undo from the log takes all of it back at once, as the GM's own line does.
    const user = (await loadCurrentUser(world.gm.db as unknown as Db)) as CurrentUser;
    const change = await latestChange(world.gm.db as unknown as Db, t.campaign, 'expedition.endAt', world.gm.id, { table: 'expeditions', id: t.trip });
    const undone = await runCommand(createAppRegistry(), world.gm.db as unknown as Db, user, undoChange, { campaignId: t.campaign, eventId: String(change), authorUserId: world.gm.id });
    expect(undone).toMatchObject({ ok: true });
    expect(await t.seconds()).toBe(t.before);
    expect(must(await world.admin.from('expeditions').select('ended_at, undone').eq('id', t.trip).single())).toEqual({ ended_at: null, undone: false });
    // The one expedition a campaign may have under way: away again, for the next test.
    must(await world.admin.from('expeditions').update({ undone: true }).eq('id', t.trip).select('id'));
  });

  // Purpose: two of the GM's devices end it at one moment: the days count once, and no second place is made.
  it('lets one of two requests end it, and the other changes nothing', async () => {
    const t = await underWay();
    const answers = await Promise.all([t.send(crypto.randomUUID(), 'Tar Landing'), t.send(crypto.randomUUID(), 'Eel Landing')]);
    expect(answers.map((a) => a.error?.message ?? 'ended').sort()).toEqual(['That expedition has already ended.', 'ended']);
    expect(await t.seconds()).toBe(t.before + DAY);
    expect(must(await world.admin.from('places').select('id').eq('campaign_id', t.campaign).in('name', ['Tar Landing', 'Eel Landing']))).toHaveLength(1);
  });

  // Purpose: the helper past the access rules tells a player nothing of the party's groups, and neither runs for a visitor.
  it('keeps the helper to the GM, and both from a visitor', async () => {
    const ask = (sql: string) => JSON.parse(runSql(sqlTarget(), sql)) as Record<string, unknown>[];
    // Signed in as this person for the one statement: the claims are read before the function runs.
    const groupsFor = (userId: string) =>
      ask(`with me as materialized (select set_config('request.jwt.claims', '${JSON.stringify({ sub: userId, role: 'authenticated' })}', true) as c) select g.n from me cross join lateral (select private.travelling_groups('${world.campaignId}') as n where me.c is not null) g`).map((r) => r.n);
    expect(groupsFor(world.gm.id)).toEqual([1]);
    expect(groupsFor(world.playerA.id)).toEqual([]);
    expect(ask(`select has_function_privilege('anon', 'private.travelling_groups(uuid)', 'execute') as groups, has_function_privilege('anon', 'public.end_expedition_at(uuid, uuid, text, bigint, integer)', 'execute') as ends`)).toEqual([{ groups: false, ends: false }]);
  });
});
