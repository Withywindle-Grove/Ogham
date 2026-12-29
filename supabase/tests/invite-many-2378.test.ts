// #2378 (F66): one invite link lets many players join, until the GM closes it or its 14 days pass. TEST project or a
// local database only; invented content. In plain words:
//   1. Two players who join at the same moment with one link are both in, and the link still waits.
//   2. The same player who joins again, or twice at once, is in once.
//   3. After the GM closes the link nobody else joins, who joined stays, and the log's Undo opens it again.
//   4. A join and a close at the same moment: the join is in or refused, never half, and the link ends closed.
//   5. A link used under the old rule stays closed; ten wrong codes still lock a person out of an open link.
//   6. A player who joined and has no character reads no place, scene, note or purse of the running game.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

interface Invite {
  id: string;
  code: string;
}

/** A fresh link to the second campaign (its only member is the GM), made by its GM. */
const link = async () => must(await world.gm.db.from('invites').insert({ campaign_id: world.otherCampaignId }).select('id, code').single()) as Invite;
const close = async (id: string) => must(await world.gm.db.from('invites').update({ status: 'revoked' }).eq('id', id).select('id'));
const statusOf = async (id: string) => (must(await world.admin.from('invites').select('status').eq('id', id).single()) as { status: string }).status;

/** What joining answers: the campaign's id, or null for "not found". */
async function joins(person: Person, code: string): Promise<string | null> {
  const { data, error } = await person.db.rpc('redeem_invite', { invite_code: code });
  if (error) throw error;
  return data as string | null;
}
/** How many times this person is in the second campaign. */
const timesIn = async (person: Person) =>
  must(await world.admin.from('members').select('id').eq('campaign_id', world.otherCampaignId).eq('user_id', person.id)).length;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);
beforeEach(async () => {
  must(await world.admin.from('members').delete().eq('campaign_id', world.otherCampaignId).eq('base_role', 'player').select('id'));
});

describe('one link for many players', () => {
  // Purpose: the GM sends one link to the whole table; players who tap it at the same moment all get in.
  it('lets three players in at the same moment, and still waits', async () => {
    const { id, code } = await link();
    const people = [world.newcomer, world.latecomer, world.outsider];
    expect(await Promise.all(people.map((p) => joins(p, code)))).toEqual(people.map(() => world.otherCampaignId));
    expect(await Promise.all(people.map(timesIn))).toEqual([1, 1, 1]);
    expect(await statusOf(id)).toBe('pending');
  });

  // Purpose: a player who opens the link twice, or taps Join twice, is in the campaign once.
  it('has a player in once, however often they join', async () => {
    const { code } = await link();
    await Promise.all([joins(world.newcomer, code), joins(world.newcomer, code)]);
    expect(await joins(world.newcomer, code)).toBe(world.otherCampaignId);
    expect(await timesIn(world.newcomer)).toBe(1);
  });

  // Purpose: Done closes the link: nobody else joins, who joined stays in, and Undo opens the same link again.
  it('closes for new players on Done, keeps who joined, and opens again by Undo', async () => {
    const { id, code } = await link();
    await joins(world.newcomer, code);
    await close(id);
    expect(await joins(world.latecomer, code)).toBeNull();
    expect([await timesIn(world.newcomer), await timesIn(world.latecomer)]).toEqual([1, 0]);

    const line = must(
      await world.admin.from('events').select('id').eq('target_table', 'invites').eq('target_id', id).not('before', 'is', null).order('seq', { ascending: false }).limit(1).single(),
    ) as { id: string };
    expect((await world.gm.db.rpc('undo_request', { event_id: line.id })).error).toBeNull();
    expect(await joins(world.latecomer, code)).toBe(world.otherCampaignId);
  });

  // Purpose: a join in the same moment as Done is whole or refused, and the link ends closed either way.
  it('ends closed when a join and Done come together', async () => {
    const { id, code } = await link();
    const [answer] = await Promise.all([joins(world.newcomer, code), close(id)]);
    expect(await timesIn(world.newcomer)).toBe(answer === null ? 0 : 1);
    expect(await statusOf(id)).toBe('revoked');
    expect(await joins(world.latecomer, code)).toBeNull();
  });
});

describe('what stays as it was', () => {
  // Purpose: a link used up under the old rule never opens again.
  it('keeps a used link closed', async () => {
    const used = must(await world.admin.from('invites').insert({ campaign_id: world.otherCampaignId, status: 'accepted' }).select('id, code').single()) as Invite;
    expect(await joins(world.newcomer, used.code)).toBeNull();
    expect(await timesIn(world.newcomer)).toBe(0);
  });

  // Purpose: the limit on wrong codes (#1608) holds for a link that stays open.
  it('still locks a person out after ten wrong codes', async () => {
    const { code } = await link();
    for (let i = 0; i < 10; i += 1) expect(await joins(world.outsider, `NOPE000${i}`)).toBeNull();
    expect(await joins(world.outsider, code)).toBeNull();
    expect(await joins(world.newcomer, code)).toBe(world.otherCampaignId);
    runSql(sqlTarget(), `delete from private.invite_tries where user_id = '${world.outsider.id}'`);
  });
});

describe('a player with no character', () => {
  // Purpose (hard rule 5): an open link may reach a stranger. Who joined and has no character reads no place the party
  // is at, no other player's purse, and no GM row.
  it("reads none of the running game's places, notes or purses", async () => {
    const { data, error } = await world.gm.db.from('invites').insert({ campaign_id: world.campaignId }).select('code').single();
    expect(error).toBeNull();
    expect(await joins(world.latecomer, (data as { code: string }).code)).toBe(world.campaignId);
    // The game has one of each to read: the party stands at a place, with a GM's note and a piece not shown; Wren has a
    // GM's secret, and Wren's player a note of their own.
    const c = { campaign_id: world.campaignId };
    const trip = must(await world.admin.from('expeditions').insert({ ...c, mode: 'dungeon' }).select('id').single()).id as string;
    const place = must(await world.admin.from('places').insert({ ...c, name: 'The Lamp Cellar' }).select('id').single()).id as string;
    must(await world.admin.from('group_places').insert({ ...c, expedition_id: trip, group_number: 1, place_id: place }).select('id'));
    must(await world.admin.from('place_notes').upsert({ ...c, id: place, treasure: 'Nine flasks of oil, watered.' }).select('id'));
    must(await world.admin.from('place_pieces').insert({ ...c, place_id: place, kind: 'description', body: 'Shelves of green glass.' }).select('id'));
    must(await world.admin.from('actor_secrets').upsert({ actor_id: world.wrenId, gm_notes: 'Owes the ferryman a favour.' }, { onConflict: 'actor_id' }).select('actor_id'));
    must(await world.admin.from('player_notes').insert({ ...c, player_user_id: world.playerA.id, body: 'Ask about the oil.' }).select('id'));

    const TABLES = ['group_places', 'place_pieces', 'place_notes', 'places', 'actor_secrets', 'player_notes', 'invites', 'purses'] as const;
    const count = async (person: Pick<Person, 'db'>, table: (typeof TABLES)[number]) => {
      const query = person.db.from(table).select('*');
      const { data: rows, error: refused } = await (table === 'actor_secrets' ? query.eq('actor_id', world.wrenId) : query.eq('campaign_id', world.campaignId));
      expect(refused, table).toBeNull();
      return (rows as { actor_id?: string | null }[]).filter((r) => table !== 'purses' || r.actor_id !== null).length;
    };
    const none: string[] = [];
    const read: string[] = [];
    for (const table of TABLES) {
      if ((await count({ db: world.admin as Person['db'] }, table)) === 0) none.push(table);
      if ((await count(world.latecomer, table)) > 0) read.push(table);
    }
    expect({ emptyTables: none, readByTheStranger: read }).toEqual({ emptyTables: [], readByTheStranger: [] });
  });
});
