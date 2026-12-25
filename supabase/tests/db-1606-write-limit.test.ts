// #1606: one person writes at most 120 times a minute, so a script that loops a write cannot fill the log and make every
// device read again. Sent as a player's own client would. TEST project or a local database only.
//
// Purposes, one sentence each:
//   - Reads, by table and by a read function, are never counted and never refused, also when the person is at the limit.
//   - The 120th write of a minute is stored, and the next one is refused with status 429 and changes nothing.
//   - One person at the limit does not stop another person, or a visitor's request from getting its usual answer.
//   - A minute later the person writes again, and the old rows are cleared.
//   - Nobody reads or changes the count: not a player, not the GM, not a visitor.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { readTestProject, visitorClient } from './testProject.ts';
import { buildWorld, tearDownWorld,type Person, type World } from './world.ts';

const MOST = 120;

let world: World;
beforeAll(async () => {
  world = await buildWorld();
  // Player A as a plain client, as the app's or a script's: the test world's own starts a new minute at the limit.
  const { session } = (await world.playerA.db.auth.getSession()).data;
  const { url, publishableKey } = readTestProject();
  world.playerA.db = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${session!.access_token}` } },
  });
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const change = (statement: string) => runSql(sqlTarget(), statement);
const read = <Row>(statement: string): Row[] => JSON.parse(runSql(sqlTarget(), statement)) as Row[];
const countOf = (person: Person) => read<{ n: number }>(`select count(*)::integer as n from private.recent_writes where user_id = '${person.id}'`)[0]!.n;

const rename = async (person: Person, name: string) => person.db.from('profiles').update({ display_name: name }).eq('id', person.id).select('display_name').single();
const readTable = async (person: Person) => person.db.from('profiles').select('display_name').eq('id', person.id).single();
const readFunction = async (person: Person) => person.db.rpc('log_names', { campaign: world.campaignId });
/** `times` requests, ten at once. */
async function many<T>(times: number, send: (n: number) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < times; from += 10) out.push(...(await Promise.all(Array.from({ length: Math.min(10, times - from) }, (_, i) => send(from + i)))));
  return out;
}

it('#1606:reads are not counted; 120 writes a minute are stored, the next is refused and changes nothing; the next minute is free', { timeout: 60_000 }, async () => {
  const { playerA, playerB } = world;
  change(`delete from private.recent_writes where user_id = '${playerA.id}'`);

  const reads = await many(MOST + 10, async (n) => (n % 2 ? readTable(playerA) : readFunction(playerA)));
  expect(reads.filter((r) => r.error)).toEqual([]);
  expect(countOf(playerA)).toBe(0);

  const writes = await many(MOST - 1, (n) => rename(playerA, `Sam ${n}`));
  expect(writes.filter((r) => r.error)).toEqual([]);
  expect((await rename(playerA, 'Sam the last')).error).toBeNull();
  expect(countOf(playerA)).toBe(MOST);

  const over = await rename(playerA, 'Sam too many');
  expect(over.status).toBe(429);
  expect(over.error).toMatchObject({ code: 'GR429', message: 'Too many tries. Wait a minute, then try again.' });
  expect((await playerA.db.rpc('mark_finds_seen', { character: world.wrenId })).status).toBe(429);

  // At the limit, both kinds of read still answer.
  expect((await readTable(playerA)).data).toEqual({ display_name: 'Sam the last' });
  expect((await readFunction(playerA)).error).toBeNull();
  // Another person still writes, and a visitor's write gets the refusal it always got.
  expect((await rename(playerB, 'Tess')).error).toBeNull();
  expect((await visitorClient(readTestProject()).from('notes').insert({ campaign_id: world.campaignId, text: 'Hello' })).error).toMatchObject({ code: '42501' });

  // A minute later: the same person writes again, and their old rows are gone.
  change(`update private.recent_writes set written_at = written_at - interval '61 seconds' where user_id = '${playerA.id}'`);
  expect((await rename(playerA, 'Sam')).error).toBeNull();
  expect(countOf(playerA)).toBe(1);
});

it('#1606:nobody reads or changes the count', async () => {
  for (const db of [world.playerA.db, world.gm.db, visitorClient(readTestProject()), world.admin]) {
    expect((await db.schema('private').from('recent_writes').select('*')).error).not.toBeNull();
  }
  const rights = read<{ role: string; may: boolean }>(
    `select r.role, has_table_privilege(r.role, 'private.recent_writes', 'select, insert, update, delete') as may from unnest(array['anon', 'authenticated', 'service_role']) r(role)`,
  );
  expect(rights.map(({ may }) => may)).toEqual([false, false, false]);
});
