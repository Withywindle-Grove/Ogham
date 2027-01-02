// For the database tests of a request that arrives twice at the same moment under one request id (#1607, #1092, #2030):
// a client that carries a request's id, and two copies of a request made to overlap. And for those of two saves that block
// each other (#2183, #1512, #2185): a change made to lose a deadlock, and the database's count of them.
import { expect } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import type { Person, World } from './world.ts';

/** A person's client whose next requests carry this request id, their parts counted from 0. */
export const tagged = (person: Person, type: string, requestId: string) =>
  taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as World['admin'];

/**
 * Another session at work: it runs `steps` (plpgsql), then keeps what it locked for six seconds, or until a condition
 * on the sessions, `s` (pg_stat_activity), is true (`until`; it fails when it never is). Comes back once it holds;
 * `ended` is when it is done. `last` (plpgsql) runs once `until` is true, with the locks still held.
 */
export async function holdWhile(steps: string, until?: string, last = ''): Promise<{ ended: Promise<unknown> }> {
  const mark = `send-twice hold ${crypto.randomUUID()}`;
  let failed: unknown = null;
  const hold =
    until === undefined
      ? 'perform pg_sleep(6);'
      : `for tries in 1..200 loop
           perform pg_sleep(0.1);
           perform pg_stat_clear_snapshot();
           if (select ${until} from pg_stat_activity s where s.pid <> pg_backend_pid()) then ${last} return; end if;
         end loop;
         raise exception 'The requests never waited as they should.';`;
  const ended = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ ${steps} ${hold} end $$`);
  ended.catch((error: unknown) => (failed = error));
  const sleeping = () =>
    (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%${mark}%'`)) as { n: number }[])[0]!.n;
  for (let tries = 0; sleeping() === 0; tries += 1) {
    // `sleeping` blocks: this lets the holding session's own error arrive.
    await new Promise((next) => setTimeout(next, 0));
    if (failed) throw failed;
    if (tries > 40) throw new Error('The row was never held.');
  }
  return { ended };
}

/**
 * Another session that makes the next change of the campaign a deadlock's loser: it holds the campaign's tick until the
 * change waits for it at its commit, then asks for `changed`, a row that the change holds. The change has waited longer,
 * so it is the one that the database stops. `ended` fails when this session was stopped in its place.
 */
export const stopTheNextChange = (campaignId: string, changed: string) =>
  holdWhile(
    `perform 1 from public.campaign_ticks where campaign_id = '${campaignId}' and user_id is null for update;`,
    `count(*) filter (where s.wait_event_type = 'Lock' and s.query = 'COMMIT') >= 1`,
    `perform pg_sleep(0.3); perform 1 from ${changed} for update;`,
  );

/**
 * How many deadlocks the database has counted. It counts late, so poll for one that must come; on a shared database
 * another run's deadlock counts too, so ask for "at least".
 */
export const deadlocks = () =>
  (JSON.parse(runSql(sqlTarget(), 'select deadlocks::int as n from pg_stat_database where datname = current_database()')) as { n: number }[])[0]!.n;

/**
 * Sends two copies of one request while another session holds a row both need to finish their first write, so neither
 * is done before the other has begun. Each copy waited: they overlapped. Neither may fail; gives back both answers.
 */
export async function sendTwiceAtOnce(heldRow: string, send: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<[unknown, unknown]> {
  const { ended } = await holdWhile(`perform 1 from ${heldRow} for update;`);
  const copy = async () => {
    const started = Date.now();
    const answer = await send();
    return { data: answer.data, error: answer.error, waited: Date.now() - started };
  };
  const [one, two] = await Promise.all([copy(), copy()]);
  await ended;
  if (one.waited < 1000 || two.waited < 1000) throw new Error('The two copies did not overlap.');
  expect([one.error, two.error]).toEqual([null, null]);
  return [one.data, two.data];
}
