// The tick (Perf P1, #723; docs/specs/performance-store.md, The tick and Seam 1; rulings pa-1, pa-2; sitting B ⚑ 2;
// hard rule 5). Every change to a campaign's stored tables ticks one content-free row its members read; a person whose
// membership or role changes hears a row of their own. Tested on what the DATABASE lets each person read (the read
// rule Realtime checks after commit), never on what a screen draws. TEST project or CI's local database; invented
// words only. What it checks, in plain words:
//   * one transaction makes one tick, however many rows and tables it changes; a second makes a second;
//   * every member reads the campaign's tick; someone outside reads nothing of it, nor anyone's own row;
//   * the tick carries no values: its row is its keys and three numbers;
//   * a removed member hears their own row, and no longer the campaign's; a role change ticks that person's row;
//   * a campaign being deleted makes no tick (and its delete goes through);
//   * every stored table of a campaign carries the tick's trigger, so a later table cannot be missed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** The campaign's tick as this person reads it (0 before the first), or null when they can't read it. */
const campaignTick = async (person: Person, campaign = campaignId) => {
  const rows = must(await person.db.from('campaign_ticks').select('tick').eq('campaign_id', campaign).is('user_id', null)) as { tick: number }[];
  return rows.length === 0 ? null : rows[0]!.tick;
};
/** Someone's own row's tick, as the secret key reads it (0 before the first). */
const ownTick = async (person: Person, campaign = campaignId) =>
  Number((await world.admin.from('campaign_ticks').select('tick').eq('campaign_id', campaign).eq('user_id', person.id).maybeSingle()).data?.tick ?? 0);
/** Every tick row this person can read, of any campaign. */
const readable = async (person: Person) => must(await person.db.from('campaign_ticks').select('*')) as Record<string, unknown>[];
const company = (name: string) => ({ campaign_id: campaignId, name });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('the tick (P1)', () => {
  // Purpose: three rows written in one request make one tick; a second request makes a second; a command that writes
  // several tables in one request (Start expedition: the expedition, the clock, the log) makes one tick too.
  it('makes one tick per transaction, however many rows and tables it changes', async () => {
    must(await world.admin.from('companies').insert(company('The First Lantern')).select());
    const start = (await campaignTick(world.gm))!;
    expect(start).toBeGreaterThan(0);
    must(await world.admin.from('companies').insert([company('The Reed Lantern'), company('The Mud Lantern'), company('The Fog Lantern')]).select());
    expect(await campaignTick(world.gm)).toBe(start + 1);
    must(await world.admin.from('companies').update({ name: 'The Sluice Gate Lanterns' }).eq('campaign_id', campaignId).eq('name', 'The Fog Lantern').select());
    expect(await campaignTick(world.gm)).toBe(start + 2);
    await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
    expect(await campaignTick(world.gm)).toBe(start + 3);
  });

  // Purpose: every member reads the campaign's tick; someone outside the campaign reads no tick row at all.
  it('is read by every member and by nobody outside', async () => {
    const tick = await campaignTick(world.gm);
    expect(await campaignTick(world.playerA)).toBe(tick);
    expect(await campaignTick(world.playerB)).toBe(tick);
    expect(await campaignTick(world.outsider)).toBeNull();
    expect(await readable(world.outsider)).toEqual([]);
  });

  // Purpose: the tick carries no values: every row a player reads is its keys and three numbers (the tick, and the ticks
  // at which the place and the rest last changed, #2336), and none of the words just written appears in it.
  it('carries no values', async () => {
    must(await world.admin.from('companies').insert(company('The Whispering Ferry')).select());
    const rows = await readable(world.playerA);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(['campaign_id', 'id', 'place_at', 'rest_at', 'tick', 'user_id']);
      for (const number of [row.tick, row.place_at, row.rest_at]) expect(typeof number).toBe('number');
    }
    expect(JSON.stringify(rows)).not.toContain('Whispering');
  });

  // Purpose (⚑ 2): a member removed hears a row of their own, with nothing in it, and no longer the campaign's; other
  // members never read it.
  it('lets a removed member hear their own row, and only that', async () => {
    must(await world.admin.from('members').insert({ campaign_id: campaignId, user_id: world.newcomer.id, base_role: 'player' }).select());
    const joined = await ownTick(world.newcomer);
    expect(joined).toBeGreaterThan(0);
    expect(await campaignTick(world.newcomer)).not.toBeNull();
    must(await world.admin.from('members').delete().eq('campaign_id', campaignId).eq('user_id', world.newcomer.id).select());
    expect(await ownTick(world.newcomer)).toBe(joined + 1);
    expect(await campaignTick(world.newcomer)).toBeNull();
    const theirs = await readable(world.newcomer);
    const { place_at: placeAt, rest_at: restAt, ...row } = theirs[0]!;
    expect([theirs.length, typeof placeAt, typeof restAt]).toEqual([1, 'number', 'number']);
    expect(row).toEqual({ id: row.id, campaign_id: campaignId, user_id: world.newcomer.id, tick: joined + 1 });
    expect((await readable(world.playerA)).some((row) => row.user_id === world.newcomer.id)).toBe(false);
  });

  // Purpose: a role change ticks that person's own row (the GM of the other campaign made a player, then the GM again).
  it("ticks a person's own row when their role changes", async () => {
    const other = world.otherCampaignId;
    const before = await ownTick(world.gm, other);
    must(await world.admin.from('members').update({ base_role: 'player' }).eq('campaign_id', other).eq('user_id', world.gm.id).select());
    expect(await ownTick(world.gm, other)).toBe(before + 1);
    must(await world.admin.from('members').update({ base_role: 'gm' }).eq('campaign_id', other).eq('user_id', world.gm.id).select());
    expect(await ownTick(world.gm, other)).toBe(before + 2);
  });

  // Purpose: an entry of a pack attached to the campaign edited (the pack's entries have no campaign of their own, yet
  // the players' reads read them) ticks the campaign once.
  it('ticks a campaign when an attached pack’s entry changes', async () => {
    const pack = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'The Fen Paths', version: '0.1', kind: 'adventure' },
        locations: [{ id: 'reed-bank', name: 'The Reed Bank', type: 'site', playerView: { text: 'Tall reeds and a narrow path.' } }],
      }),
    );
    if (!pack.ok) throw new Error(pack.message);
    const packId = await ok(as(world.gm, importPack, { pack: pack.pack }));
    await ok(as(world.gm, attachPack, { campaignId, packId }));
    const before = (await campaignTick(world.playerA))!;
    must(await world.admin.from('library_entries').update({ name: 'The Low Reed Bank' }).eq('pack_id', packId).eq('pack_entry_id', 'reed-bank').select());
    expect(await campaignTick(world.playerA)).toBe(before + 1);
  });

  // Purpose: deleting a campaign goes through and leaves no tick of it, for the campaign or any of its people.
  it('makes no tick for a campaign being deleted', async () => {
    const doomed = must(await world.admin.from('campaigns').insert({ name: 'The Silted Mere', created_by: world.gm.id }).select('id').single()).id as string;
    must(await world.admin.from('members').insert([{ campaign_id: doomed, user_id: world.gm.id, base_role: 'gm' }, { campaign_id: doomed, user_id: world.playerA.id, base_role: 'player' }]).select());
    must(await world.admin.from('companies').insert({ campaign_id: doomed, name: 'The Mere Wardens' }).select());
    expect(await campaignTick(world.gm, doomed)).toBeGreaterThan(0);
    const gone = await world.admin.from('campaigns').delete().eq('id', doomed).select('id');
    expect(gone.error).toBeNull();
    expect(gone.data).toHaveLength(1);
    expect(must(await world.admin.from('campaign_ticks').select('id').eq('campaign_id', doomed))).toEqual([]);
  });

  // Purpose: every table of the app with a campaign column, the campaigns themselves and the characters' hidden parts
  // carry the tick's trigger, and members the personal one; so a table added later without it fails here.
  it('is on every stored table of a campaign', () => {
    const rows = JSON.parse(
      runSql(
        sqlTarget(),
        `select c.relname as name,
            exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'tick_campaign' and t.tgdeferrable and t.tginitdeferred) as ticks
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'campaign_ticks'
            and (c.relname in ('campaigns', 'actor_secrets')
              or exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'campaign_id' and not a.attisdropped))
          order by 1`,
      ),
    ) as { name: string; ticks: boolean }[];
    expect(rows.length).toBeGreaterThan(60);
    expect(rows.filter((row) => !row.ticks).map((row) => row.name)).toEqual([]);
    const personal = JSON.parse(
      runSql(sqlTarget(), `select count(*)::int as n from pg_trigger t where t.tgrelid = 'public.members'::regclass and t.tgname = 'tick_person' and t.tgdeferrable and t.tginitdeferred`),
    ) as { n: number }[];
    expect(personal[0]!.n).toBe(1);
  });
});
