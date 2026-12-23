// Issue #1607: a request sent twice at the same moment under one request id applies once, for the two functions that
// looked for an earlier copy with no lock (public.add_party_xp) or not at all (public.create_campaign). Each first
// writes its request in private.requests_seen, so the second copy waits for the first, then gives back what it made.
// TEST project or CI's local database; invented names.
//   Purpose:
//   1. Two overlapping copies of one line of party XP make one line, and both answer with it.
//   2. Two overlapping copies of one new campaign make one campaign, and both answer with it.
//   3. A new campaign sent again after the first was done gives back the first.
//   4. What is no repeat still applies: a request with no id, another person's under the same id, another part of the
//      same request, and a request tried again after a refusal.
//   5. Nobody signed in can read or write the list of requests seen.
//   6. A line of party XP whose words are only blanks (a no-break space, a tab) is refused as one with no words.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** A person's client whose next requests carry this request id, their parts counted from 0. */
const tagged = (person: Person, type: string, requestId: string) => taggedDb(person.db as unknown as Db, { type, level: 'simple', requestId }) as unknown as World['admin'];

const addXp = (db: World['admin'], what: string, amount = 30) => db.rpc('add_party_xp', { campaign: world.campaignId, source: 'gm', amount, what });
const linesCalled = async (what: string) => must(await world.admin.from('party_xp_lines').select('id').eq('campaign_id', world.campaignId).eq('what', what));
const campaignsCalled = async (name: string) => must(await world.admin.from('campaigns').select('id').eq('name', name));

/**
 * Sends two copies of one request while another session holds a row both need to finish their first write, so neither
 * is done before the other has begun. Each copy waited on it: they overlapped.
 */
async function sendTwiceAtOnce(heldRow: string, send: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<unknown[]> {
  const mark = `db-1607 hold ${crypto.randomUUID()}`;
  const held = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ perform 1 from ${heldRow} for update; perform pg_sleep(6); end $$`);
  const sleeping = () =>
    (JSON.parse(runSql(sqlTarget(), `select count(*)::int as n from pg_stat_activity where wait_event = 'PgSleep' and query like '%${mark}%'`)) as { n: number }[])[0]!.n;
  for (let tries = 0; sleeping() === 0; tries += 1) {
    if (tries > 40) throw new Error('The row was never held.');
  }
  const copy = async () => {
    const started = Date.now();
    const answer = await send();
    return { data: answer.data, error: answer.error, waited: Date.now() - started };
  };
  const both = await Promise.all([copy(), copy()]);
  await held;
  if (!both.every((b) => b.waited >= 500)) throw new Error('The two copies did not overlap.');
  expect(both.map((b) => b.error)).toEqual([null, null]);
  return both.map((b) => b.data);
}

describe('1. two overlapping copies of one line of party XP', () => {
  it('make one line, and both answer with it', async () => {
    const what = 'The Sedge Ford held';
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.campaigns where id = '${world.campaignId}'`, () => addXp(tagged(world.gm, 'party.addXp', requestId), what));
    const lines = await linesCalled(what);
    expect(lines).toHaveLength(1);
    expect(answers.map((a) => (a as { id: string }).id)).toEqual([lines[0]!.id, lines[0]!.id]);
  }, 90_000);
});

describe('2. two overlapping copies of one new campaign', () => {
  it('make one campaign, and both answer with it', async () => {
    const name = `The Twice-Sent Fen ${crypto.randomUUID()}`;
    const requestId = crypto.randomUUID();
    const answers = await sendTwiceAtOnce(`public.profiles where id = '${world.outsider.id}'`, () =>
      tagged(world.outsider, 'campaign.create', requestId).rpc('create_campaign', { campaign_name: name }),
    );
    const made = await campaignsCalled(name);
    expect(made).toHaveLength(1);
    expect(answers).toEqual([made[0]!.id, made[0]!.id]);
  }, 90_000);
});

describe('3. a new campaign sent again after the first was done', () => {
  it('gives back the first, with its one GM', async () => {
    const name = `The Late Echo ${crypto.randomUUID()}`;
    const requestId = crypto.randomUUID();
    const send = () => tagged(world.outsider, 'campaign.create', requestId).rpc('create_campaign', { campaign_name: name });
    const first = must(await send());
    expect(must(await send())).toBe(first);
    expect(await campaignsCalled(name)).toEqual([{ id: first }]);
    expect(must(await world.admin.from('members').select('user_id, base_role').eq('campaign_id', first))).toEqual([{ user_id: world.outsider.id, base_role: 'gm' }]);
  });
});

describe('4. what is no repeat still applies', () => {
  it('a request with no id makes a campaign each time', async () => {
    const name = `The Plain Mere ${crypto.randomUUID()}`;
    const send = () => world.outsider.db.rpc('create_campaign', { campaign_name: name });
    expect(must(await send())).not.toBe(must(await send()));
    expect(await campaignsCalled(name)).toHaveLength(2);
  });

  it("another person's request under the same id makes their own campaign", async () => {
    const name = `The Shared Number ${crypto.randomUUID()}`;
    const requestId = crypto.randomUUID();
    const send = (person: Person) => tagged(person, 'campaign.create', requestId).rpc('create_campaign', { campaign_name: name });
    expect(must(await send(world.outsider))).not.toBe(must(await send(world.newcomer)));
    expect(await campaignsCalled(name)).toHaveLength(2);
  });

  it('two parts of one request each add their line of party XP', async () => {
    const what = 'Two bog lurkers, one request';
    const db = tagged(world.gm, 'party.addXp', crypto.randomUUID());
    must(await addXp(db, what));
    must(await addXp(db, what));
    expect(await linesCalled(what)).toHaveLength(2);
  });

  it('a request refused, then tried again under its id, applies', async () => {
    const what = 'The lantern kept lit';
    const requestId = crypto.randomUUID();
    expect((await addXp(tagged(world.gm, 'party.addXp', requestId), what, -1)).error?.message).toBe('Party XP is a whole number from 0 to 10,000,000.');
    must(await addXp(tagged(world.gm, 'party.addXp', requestId), what));
    expect(await linesCalled(what)).toHaveLength(1);
  });
});

describe('5. the list of requests seen', () => {
  it('is closed to everyone signed in or not, with row-level security on', () => {
    const [row] = JSON.parse(
      runSql(
        sqlTarget(),
        `select c.relrowsecurity as secured,
           (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies,
           (select count(*)::int from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) a
             where has_table_privilege(r, c.oid, a)) as grants
         from pg_class c where c.oid = 'private.requests_seen'::regclass`,
      ),
    ) as { secured: boolean; policies: number; grants: number }[];
    expect(row).toEqual({ secured: true, policies: 0, grants: 0 });
  });
});

describe('6. words that are only blanks the app trims', () => {
  it('are refused as no words, and no line is made', async () => {
    const blanks = '\u00a0\t\n';
    expect((await addXp(world.gm.db, blanks)).error?.message).toBe('Say what the XP is for.');
    expect(await linesCalled(blanks)).toEqual([]);
  });
});
