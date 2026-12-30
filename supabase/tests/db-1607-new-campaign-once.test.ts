// Issue #1607: a new campaign and a line of party XP apply once when their request arrives twice under one request id,
// at the same moment or later. public.create_campaign looks for the campaign an earlier copy made, as
// public.add_party_xp looks for its line; the look waits for a copy still at work (#1092;
// supabase/migrations/…_db_1092_hold_request.sql). TEST project or CI's local database; invented names.
//   Purpose:
//   1. Two overlapping copies of one line of party XP make one line, and both answer with it.
//   2. Two overlapping copies of one new campaign make one campaign, and both answer with it.
//   3. A new campaign sent again after the first was done gives back the first.
//   4. What is no repeat still applies: a request with no id, another person's under the same id, another part of the
//      same request, and a request tried again after a refusal.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const addXp = (db: World['admin'], what: string, amount = 30) => db.rpc('add_party_xp', { campaign: world.campaignId, source: 'gm', amount, what });
const linesCalled = async (what: string) => must(await world.admin.from('party_xp_lines').select('id').eq('campaign_id', world.campaignId).eq('what', what));
const campaignsCalled = async (name: string) => must(await world.admin.from('campaigns').select('id').eq('name', name));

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
