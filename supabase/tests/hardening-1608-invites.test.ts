// #1608 (hardening study, S12): an invitation keeps the code, expiry and one-way status the database gave it, and failed
// tries of a code are counted for each person. TEST project or a local database only; invented content.
// The GM writes `invites` through their own client, as a changed device could, not through a command.
// In plain words:
//   1. A GM's own code, expiry, status or "accepted by" on a new invitation is replaced by the database's.
//   2. The code, expiry and campaign of an invitation never change, with the secret key either; its note does.
//   3. A used invitation never opens again. A revoked one opens only by the log's Undo. Only joining marks one used.
//   4. After ten codes that match nothing, every code reads as unknown for ten minutes, for that person alone.
//   5. An expired, revoked or used code is no failed try.
//   6. The counts are readable by nobody, and go with the account.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const DAY = 86_400_000;
const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];

interface Invite {
  id: string;
  code: string;
  status: string;
  expires_at: string;
}

/** A fresh invitation to the second campaign (its only member is the GM), made with the secret key. */
async function invite(values: Record<string, unknown> = {}): Promise<Invite> {
  return must(await world.admin.from('invites').insert({ campaign_id: world.otherCampaignId, ...values }).select().single()) as Invite;
}
const stored = async (id: string) => must(await world.admin.from('invites').select('*').eq('id', id).single()) as Record<string, unknown>;

/** The GM writes the row with their own client: "saved", or the refusal's code. */
async function gmWrites(id: string, values: Record<string, unknown>): Promise<string> {
  const { data, error } = await world.gm.db.from('invites').update(values).eq('id', id).select('id');
  return error ? error.code : data.length === 1 ? 'saved' : 'no row';
}

/** How many campaigns a code shows this person: 1 for a good code, 0 for "not found". */
async function looksUp(person: Person, code: string): Promise<number> {
  const { data, error } = await person.db.rpc('peek_invite', { invite_code: code });
  if (error) throw error;
  return (data as unknown[]).length;
}
/** What redeeming answers: the campaign's id, or null for "not found". */
async function redeems(person: Person, code: string): Promise<string | null> {
  const { data, error } = await person.db.rpc('redeem_invite', { invite_code: code });
  if (error) throw error;
  return data as string | null;
}
const isIn = async (person: Person) =>
  must(await world.admin.from('members').select('id').eq('campaign_id', world.otherCampaignId).eq('user_id', person.id)).length === 1;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. the database makes a new invitation', () => {
  // Purpose (#1608): a GM writing the table directly can't choose a weak code, a far expiry or a status: the row holds
  // the database's own code, 14 days, waiting, made by them, whatever they sent.
  it.fails("replaces a GM's own code, expiry, status and marks", async () => {
    const { data, error } = await world.gm.db
      .from('invites')
      .insert({
        campaign_id: world.otherCampaignId,
        email: 'For Priya',
        code: 'AAAAAAAA',
        expires_at: new Date(Date.now() + 3650 * DAY).toISOString(),
        status: 'accepted',
        invited_by: world.playerA.id,
        accepted_by: world.playerA.id,
        accepted_at: new Date().toISOString(),
      })
      .select()
      .single();
    expect(error).toBeNull();
    expect(data).toMatchObject({ email: 'For Priya', status: 'pending', invited_by: world.gm.id, accepted_by: null, accepted_at: null });
    expect(data.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(data.code).not.toBe('AAAAAAAA');
    const days = (Date.parse(data.expires_at as string) - Date.now()) / DAY;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThan(14.1);
  });
});

describe('2. what never changes', () => {
  // Purpose (#1608): the code, the expiry and the campaign stay as made, for the GM and with the secret key; who made it
  // and who used it are not the GM's to write.
  it.fails('refuses a change of the code, the expiry, the campaign, or who made or used it', async () => {
    const made = await invite();
    const before = await stored(made.id);
    const said: Record<string, string> = {};
    for (const [name, values] of [
      ['code', { code: 'AAAAAAAA' }],
      ['expiry', { expires_at: new Date(Date.now() + 3650 * DAY).toISOString() }],
      ['campaign', { campaign_id: world.campaignId }],
      ['made by', { invited_by: world.playerA.id }],
      ['used by', { accepted_by: world.playerA.id }],
      ['used at', { accepted_at: new Date().toISOString() }],
    ] as [string, Record<string, unknown>][]) {
      said[name] = await gmWrites(made.id, values);
    }
    expect(said).toEqual({ code: '42501', expiry: '42501', campaign: '42501', 'made by': '42501', 'used by': '42501', 'used at': '42501' });
    for (const values of [{ code: 'AAAAAAAA' }, { expires_at: new Date(Date.now() + 3650 * DAY).toISOString() }, { campaign_id: world.campaignId }]) {
      expect((await world.admin.from('invites').update(values).eq('id', made.id).select()).error?.code).toBe('42501');
    }
    expect(await stored(made.id)).toEqual(before);
  });

  // Purpose (#1608): the GM's "Who's it for?" note is not part of the rule: it stays theirs to change.
  it('lets the GM change the note', async () => {
    const made = await invite({ email: 'For Priya' });
    expect(await gmWrites(made.id, { email: 'For Sam' })).toBe('saved');
    expect(await stored(made.id)).toMatchObject({ email: 'For Sam', code: made.code, status: 'pending' });
  });
});

describe('3. the status moves one way', () => {
  // Purpose (#1608): a used invitation never opens again, for the GM or with the secret key; a revoked one is not opened
  // by a direct write; and a GM can't mark one used or expired by hand.
  it.fails('refuses to open a used or revoked invitation, and to mark one used by hand', async () => {
    const used = await invite({ status: 'accepted' });
    const revoked = await invite({ status: 'revoked' });
    const waiting = await invite();
    expect({
      usedToWaiting: await gmWrites(used.id, { status: 'pending' }),
      usedToRevoked: await gmWrites(used.id, { status: 'revoked' }),
      revokedToWaiting: await gmWrites(revoked.id, { status: 'pending' }),
      waitingToUsed: await gmWrites(waiting.id, { status: 'accepted' }),
      waitingToExpired: await gmWrites(waiting.id, { status: 'expired' }),
      usedWithTheKey: (await world.admin.from('invites').update({ status: 'pending' }).eq('id', used.id).select()).error?.code,
    }).toEqual({ usedToWaiting: '42501', usedToRevoked: '42501', revokedToWaiting: '42501', waitingToUsed: '42501', waitingToExpired: '42501', usedWithTheKey: '42501' });
    expect([(await stored(used.id)).status, (await stored(revoked.id)).status, (await stored(waiting.id)).status]).toEqual(['accepted', 'revoked', 'pending']);
  });

  // Purpose (#1608): the log's Undo of a revoke still works (hard rule 10): the same code waits again, its expiry as made.
  it("lets the log's Undo take a revoke back", async () => {
    const made = await invite();
    expect(await gmWrites(made.id, { status: 'revoked' })).toBe('saved');
    const line = must(
      await world.admin.from('events').select('id').eq('target_table', 'invites').eq('target_id', made.id).not('before', 'is', null).order('seq', { ascending: false }).limit(1).single(),
    ) as { id: string };
    expect((await world.gm.db.rpc('undo_request', { event_id: line.id })).error).toBeNull();
    expect(await stored(made.id)).toMatchObject({ status: 'pending', code: made.code, expires_at: made.expires_at });
  });
});

describe('4. failed tries', () => {
  // Purpose (#1608): the tenth code that matches nothing locks that person out: a good code then reads as unknown, by
  // looking up and by joining, in the same empty answer; another person still joins with it.
  it.fails('answers "not found" to a good code after ten wrong ones, for that person alone', async () => {
    const good = await invite();
    for (let i = 0; i < 9; i += 1) expect(await looksUp(world.latecomer, `NOPE000${i}`)).toBe(0);
    expect(await looksUp(world.latecomer, good.code)).toBe(1);
    expect(await looksUp(world.latecomer, 'NOPE0009')).toBe(0);

    expect(await looksUp(world.latecomer, good.code)).toBe(0);
    expect(await redeems(world.latecomer, good.code)).toBeNull();
    expect({ joined: await isIn(world.latecomer), status: (await stored(good.id)).status }).toEqual({ joined: false, status: 'pending' });

    expect(await redeems(world.newcomer, good.code)).toBe(world.otherCampaignId);
    expect(await isIn(world.newcomer)).toBe(true);
  });

  // Purpose (#1608): tries by joining count too (the refusal must not undo its own count), and ten minutes after the
  // tenth the person joins with the good code.
  it.fails('counts wrong codes tried by joining, and lets the person in again after ten minutes', async () => {
    const good = await invite();
    for (let i = 0; i < 10; i += 1) expect(await redeems(world.outsider, `NOPE000${i}`)).toBeNull();
    expect(await redeems(world.outsider, good.code)).toBeNull();

    const age = (minutes: number) => runSql(sqlTarget(), `update private.invite_tries set since = now() - interval '${minutes} minutes' where user_id = '${world.outsider.id}'`);
    age(9);
    expect(await redeems(world.outsider, good.code)).toBeNull();
    age(11);
    expect(await redeems(world.outsider, good.code)).toBe(world.otherCampaignId);
  });

  // Purpose (#1608): tries sent all at once are counted one after another, so a burst gets no more than ten.
  it.fails('counts a burst of tries one by one', async () => {
    await Promise.all(Array.from({ length: 16 }, (_, i) => looksUp(world.playerA, `NOPE00${i + 10}`)));
    expect(query<{ failed: number }>(`select failed from private.invite_tries where user_id = '${world.playerA.id}'`)).toEqual([{ failed: 10 }]);
  });

  // Purpose (#1608): a wrong count from an earlier stretch is forgotten: nine old failures and one new are not ten.
  it.fails('forgets failures older than ten minutes', async () => {
    const good = await invite();
    for (let i = 0; i < 9; i += 1) await looksUp(world.gm, `NOPE000${i}`);
    runSql(sqlTarget(), `update private.invite_tries set since = now() - interval '11 minutes' where user_id = '${world.gm.id}'`);
    await looksUp(world.gm, 'NOPE0009');
    expect(await looksUp(world.gm, good.code)).toBe(1);
    expect(query<{ failed: number }>(`select failed from private.invite_tries where user_id = '${world.gm.id}'`)).toEqual([{ failed: 1 }]);
  });
});

describe('5. a code that was real once', () => {
  // Purpose (#1608): a person who opens an old link again and again is not locked out: an expired, revoked or used code
  // answers "not found" and counts as no failed try.
  it('does not count an expired, revoked or used code', async () => {
    const old = [await invite({ expires_at: new Date(Date.now() - 60_000).toISOString() }), await invite({ status: 'revoked' }), await invite({ status: 'accepted' })];
    for (let round = 0; round < 4; round += 1) for (const { code } of old) expect(await looksUp(world.playerB, code)).toBe(0);
    const good = await invite();
    expect(await looksUp(world.playerB, good.code)).toBe(1);
  });
});

describe('6. the counts', () => {
  // Purpose (#1608, hard rule 5): nobody signed in or out reads or writes the counts, and row-level security is on.
  it.fails('are readable and writable by no app role', async () => {
    expect(
      query(
        `select c.relrowsecurity as rls, r.role, has_table_privilege(r.role, c.oid, 'select, insert, update, delete') as may
         from pg_class c cross join (values ('anon'), ('authenticated')) r(role)
         where c.oid = 'private.invite_tries'::regclass order by r.role`,
      ),
    ).toEqual([{ rls: true, role: 'anon', may: false }, { rls: true, role: 'authenticated', may: false }]);
  });
});
