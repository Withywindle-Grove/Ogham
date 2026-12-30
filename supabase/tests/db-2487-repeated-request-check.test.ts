// #2487: a repeated request gets the same access check as the first. Every function that gives back an earlier answer,
// on the real database; invented places, characters and items.
//   A person who may still act gets the same answer, and it applies once, also after the thing is over. Each check asks
//   who calls, of the row the answer holds: their membership, their group, their character.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const DENIED = '42501';

let world: World;
/** One call: who sends it, its arguments, and the arguments that name the second campaign (where it takes some). */
interface Call {
  fn: string;
  by: Person;
  args: Record<string, unknown>;
  elsewhere?: Record<string, unknown>;
  /** Its check asks for the group. */
  group?: true;
  /** Its check asks for the character. */
  character?: true;
}
let calls: Call[] = [];
/** The first answer's row ids, by the call's place in the list. */
const answers: string[][] = [];
const requests: string[] = [];
let home: Awaited<ReturnType<typeof makeCampaign>>;
let second: Awaited<ReturnType<typeof makeCampaign>>;

/** A campaign with player A's Reed (its caller) and Sedge, player B's Moss, an expedition, and what the calls need. */
async function makeCampaign(name: string) {
  const { admin, gm, playerA: a, playerB: b } = world;
  const campaign = must(await admin.from('campaigns').insert({ name, created_by: gm.id, settings: { gettingLost: 'open' } }).select('id').single()).id as string;
  const member = (user: string, role: string) => ({ campaign_id: campaign, user_id: user, base_role: role });
  must(await admin.from('members').insert([member(gm.id, 'gm'), member(a.id, 'player'), member(b.id, 'player')]).select('id'));
  const pack = must(await admin.from('packs').insert({ owner_user_id: gm.id, name: 'Fen camp' }).select('id').single()).id as string;
  const entry = async (kind: string, id: string, title: string, data: Record<string, unknown>) =>
    must(await admin.from('library_entries').insert({ pack_id: pack, kind, pack_entry_id: id, name: title, data: { id, name: title, ...data } }).select('id').single()).id as string;
  const wood = await entry('item', 'bog-wood', 'Bog-wood bundle', { category: 'gear' });
  const eel = await entry('item', 'eel', 'Eel', { category: 'gear', food: 'fresh' });
  await entry('adventureHook', 'drowned-bell', 'The drowned bell', { body: 'A bell rings under the fen.' });
  await entry('table', 'fen-talk', 'Talk of the fen', { uses: 'world.rumours', rows: [{ min: 1, max: 2, result: 'The ferry runs at night.' }] });
  must(await admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: pack, option_choices: {}, priority: 1 }).select());
  const pc = (title: string, owner: Person) => ({ campaign_id: campaign, kind: 'pc', name: title, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const [reed, sedge, moss] = (must(await admin.from('actors').insert([pc('Reed the Ferrywarden', a), pc('Sedge of the Weir', a), pc('Moss of the Bog Lights', b)]).select('id')) as { id: string }[]).map((x) => x.id) as [string, string, string];
  must(await admin.from('campaigns').update({ settings: { gettingLost: 'open', caller: reed } }).eq('id', campaign).select('id'));
  must(await admin.from('members').update({ active_actor_id: reed }).eq('campaign_id', campaign).eq('user_id', a.id).select('id'));
  const line = async (item: string, title: string, qty: number) =>
    must(await admin.from('inventory_lines').insert({ campaign_id: campaign, actor_id: reed, library_entry_id: item, name: title, category: 'gear', stack: 1, qty, how_got: 'found' }).select('id').single()).id as string;
  const [woodLine, eelLine] = [await line(wood, 'Bog-wood bundle', 3), await line(eel, 'Eel', 5)];
  must(await admin.from('expeditions').insert({ campaign_id: campaign, mode: 'wilderness' }).select('id'));
  must(await gm.db.rpc('start_travel_day', { campaign, group_no: 1, day: 0, total: 8 }));
  const lost = (must(await gm.db.rpc('set_lost', { campaign, group_no: 1, day: 0 })) as { id: string }).id;
  const picture = must(await admin.from('assets').insert({ campaign_id: campaign, kind: 'handout', visibility: 'gm', name: 'Bog lurker', uploaded_by: gm.id }).select('id').single()).id as string;
  must(await admin.from('picture_shows').insert({ campaign_id: campaign, group_number: 1, pack_id: pack, entry_kind: 'statBlock', entry_id: 'bog-lurker', entry_name: 'Bog lurker', asset_id: picture, alt: 'A pale eye.' }).select('id'));
  return { campaign, pack, reed, sedge, moss, woodLine, eelLine, lost, picture };
}

const send = (call: Call, request: string, args = call.args) => tagged(call.by, 'test.repeat', request).rpc(call.fn, args);
const idsOf = (data: unknown) => (Array.isArray(data) ? data : [data]).map((row) => (row as { id: string }).id).sort();
const linesOf = async (request: string) => must(await world.admin.from('events').select('id').eq('request_id', request)).length;

/** What each call answers when it is sent again: 'same', the refusal's code, or what else came. */
async function sentAgain(which: (call: Call) => boolean, argsOf: (call: Call) => Record<string, unknown> = (call) => call.args): Promise<Record<string, string>> {
  const said: Record<string, string> = {};
  for (const [i, call] of calls.entries()) {
    if (!which(call)) continue;
    const before = await linesOf(requests[i]!);
    const { data, error } = await send(call, requests[i]!, argsOf(call));
    const same = !error && JSON.stringify(idsOf(data)) === JSON.stringify(answers[i]);
    said[call.fn] = (await linesOf(requests[i]!)) !== before ? 'applied again' : error ? (error.code === DENIED ? 'refused' : error.message) : same ? 'same' : JSON.stringify(data);
  }
  return said;
}
const everyOne = (word: string, which: (call: Call) => boolean = () => true) => Object.fromEntries(calls.filter(which).map((call) => [call.fn, word]));
const byPlayer = (call: Call) => call.by === world.playerA;

const membership = (person: Person) => world.admin.from('members').select('*').eq('campaign_id', home.campaign).eq('user_id', person.id).single();
/** Runs `during` while the person is out of the first campaign, and puts them back. */
async function whileOut(person: Person, during: () => Promise<void>) {
  const row = must(await membership(person)) as Record<string, unknown>;
  must(await world.admin.from('members').delete().eq('id', row.id as string).select('id'));
  try {
    await during();
  } finally {
    must(await world.admin.from('members').insert(row).select('id'));
  }
}
const toGroup = async (group: number) => {
  // The first to leave opens the new group: it takes the lowest free number, 2.
  must(await world.playerA.db.rpc('choose_party_group', { actor: home.reed, to_group: group === 1 ? 1 : null }));
  must(await world.playerA.db.rpc('choose_party_group', { actor: home.sedge, to_group: group }));
};

beforeAll(async () => {
  world = await buildWorld();
  home = await makeCampaign('The Fen Crossing');
  second = await makeCampaign('The Ash Causeway');
  const { playerA: a, gm } = world;
  const opened = (await a.db.rpc('open_camp', { campaign: second.campaign, group_no: 1, day: 0, fuel_item: 'bog-wood' })).data as { id: string };
  let camp = '';
  const inBoth = (args: (c: typeof home, campId: string) => Record<string, unknown>) => ({ args: args(home, camp), elsewhere: args(second, opened.id) });
  const first = async (call: Call) => {
    const request = crypto.randomUUID();
    const { data, error } = await send(call, request);
    if (error) throw new Error(`${call.fn}: ${error.message}`);
    calls = [...calls, call];
    requests.push(request);
    answers.push(idsOf(data));
    return idsOf(data)[0]!;
  };
  camp = await first({ fn: 'open_camp', by: a, group: true, ...inBoth((c) => ({ campaign: c.campaign, group_no: 1, day: 0, fire_type_id: 'campfire', fire_name: 'Campfire', fuel_item: 'bog-wood' })) });
  const atCamp = { by: a, group: true, character: true } as const;
  await first({ fn: 'add_camp_fuel', ...atCamp, ...inBoth((c, id) => ({ camp: id, actor: c.reed, line: c.woodLine, qty: 1, seconds_each: 3600 })) });
  await first({ fn: 'cook_at_camp', ...atCamp, ...inBoth((c, id) => ({ camp: id, cook: c.reed, ingredients: [{ line: c.eelLine, qty: 1 }], portions: 2 })) });
  await first({ fn: 'camp_talk', ...atCamp, ...inBoth((c, id) => ({ camp: id, actor: c.reed, outcome: 'worked' })) });
  await first({ fn: 'eat_at_camp', ...atCamp, ...inBoth((c, id) => ({ camp: id, actor: c.reed, from_pot: false, line: c.eelLine })) });
  await first({ fn: 'set_camp_watches', ...atCamp, ...inBoth((c, id) => ({ camp: id, actor: c.reed, watches: [[c.reed], [c.moss]] })) });
  await first({ fn: 'camp_sleep', ...atCamp, ...inBoth((c, id) => ({ camp: id, actor: c.reed, outcome: 'good' })) });
  await first({
    fn: 'apply_activity', ...atCamp,
    ...inBoth((c) => ({ campaign: c.campaign, group_no: 1, activity_id: 'forage', activity_name: 'Forage', actors: [c.reed], finder: null, rolls: [], outcome: 'worked', spend: 1 })),
  });
  await first({ fn: 'force_march', by: a, group: true, ...inBoth((c) => ({ campaign: c.campaign, group_no: 1, added: 2 })) });
  await first({ fn: 'enter_lost_roll', by: a, group: true, ...inBoth((c) => ({ lost: c.lost, roll: '4' })) });
  await first({ fn: 'call_rest', by: a, character: true, ...inBoth((c) => ({ actor: c.reed })) });
  await first({ fn: 'answer_group_rest', by: a, group: true, ...inBoth((c) => ({ campaign: c.campaign, group_no: 1, answer: 'rest' })) });
  await first({ fn: 'request_sheet_change', by: a, character: true, ...inBoth((c) => ({ actor: c.reed, field: 'level', label: 'Level', to_value: 3 })) });
  await first({ fn: 'call_scene_vote', by: a, ...inBoth((c) => ({ campaign: c.campaign })) });
  await first({ fn: 'send_scene_suggestion', by: a, ...inBoth((c) => ({ actor: c.sedge, what: { kind: 'wait', wait: 'hour' } })) });
  await first({ fn: 'switch_character', by: a, ...inBoth((c) => ({ campaign: c.campaign, actor: c.sedge })) });
  await first({ fn: 'put_picture_away', by: a, ...inBoth((c) => ({ campaign: c.campaign, players_copy: c.picture })) });
  await first({ fn: 'write_player_notes', by: a, ...inBoth((c) => ({ campaign: c.campaign, body: 'Ask the ferrywarden.' })) });
  await first({ fn: 'put_notice_away', by: a, ...inBoth((c) => ({ campaign: c.campaign, notice_kind: 'rest', notice_about: 'evening' })) });
  const trip = must(await world.admin.from('expeditions').select('id').eq('campaign_id', home.campaign).single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: home.campaign, expedition_id: trip, group_number: 1 }).select('id'));
  await first({ fn: 'set_turn_action', by: a, character: true, ...inBoth((c) => ({ actor: c.reed, action_id: 'listen', action_name: 'Listen' })) });
  await first({ fn: 'send_hook', by: gm, ...inBoth((c) => ({ campaign: c.campaign, pack: c.pack, hook_key: 'drowned-bell', body: 'A bell rings.', pays: '' })) });
  await first({ fn: 'give_rumour', by: gm, ...inBoth((c) => ({ campaign: c.campaign, pack: c.pack, table_key: 'fen-talk', row_min: 1, row_max: 2 })) });
  await first({ fn: 'set_shop_stock', by: gm, ...inBoth((c) => ({ campaign: c.campaign, service: 'chandler', item: 'rope', on_day: 1, answer: 'in' })) });
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a repeated request gets the same access check as the first (#2487)', () => {
  // Purpose: the check changes nothing for a person who may act: the same answer, applied once.
  it('gives a person who may act the same answer, and applies once', async () => {
    expect(await sentAgain(() => true)).toEqual(everyOne('same'));
  }, 60_000);

  // Purpose: the repeat asks for the membership, as the first does.
  it('asks for the campaign', async () => {
    await whileOut(world.playerA, async () => expect(await sentAgain(byPlayer)).toEqual(everyOne('refused', byPlayer)));
    await whileOut(world.gm, async () => expect(await sentAgain((c) => !byPlayer(c))).toEqual(everyOne('refused', (c) => !byPlayer(c))));
  }, 60_000);

  // Purpose: the campaign asked for is the one the answer belongs to.
  it('asks for the campaign of the answer', async () => {
    const other = (call: Call) => call.elsewhere!;
    await whileOut(world.playerA, async () => expect(await sentAgain(byPlayer, other)).toEqual(everyOne('refused', byPlayer)));
    await whileOut(world.gm, async () => expect(await sentAgain((c) => !byPlayer(c), other)).toEqual(everyOne('refused', (c) => !byPlayer(c))));
  }, 60_000);

  // Purpose: where the first check asks for the group, the repeat asks for the group the answer belongs to; elsewhere
  // a move changes nothing.
  it('asks for the group where the first does', async () => {
    await toGroup(2);
    try {
      expect(await sentAgain(byPlayer)).toEqual({ ...everyOne('same', byPlayer), ...everyOne('refused', (c) => c.group === true) });
    } finally {
      await toGroup(1);
    }
  }, 60_000);

  // Purpose: where the first check asks for the character, so does the repeat.
  it('asks for the character where the first does', async () => {
    const owner = async (id: string) => must(await world.admin.from('actors').update({ owner_user_id: id }).eq('id', home.reed).select('id'));
    await owner(world.playerB.id);
    try {
      const asked = (c: Call) => c.character === true;
      expect(await sentAgain(asked)).toEqual(everyOne('refused', asked));
    } finally {
      await owner(world.playerA.id);
    }
  }, 60_000);

  // Purpose: the player's roll follows the campaign's rule for getting lost, for the repeat too.
  it('asks for the rule on getting lost where the first does', async () => {
    const rule = async (gettingLost: string) => must(await world.admin.from('campaigns').update({ settings: { gettingLost, caller: home.reed } }).eq('id', home.campaign).select('id'));
    const roll = (c: Call) => c.fn === 'enter_lost_roll';
    await rule('secret');
    try {
      expect(await sentAgain(roll)).toEqual(everyOne('refused', roll));
    } finally {
      await rule('open');
    }
  }, 60_000);

  // Purpose: a vote called for a named character follows the same rule, with the refusal of that form.
  it('asks the same of a vote called for a named character', async () => {
    const request = crypto.randomUUID();
    const call = (args: Record<string, unknown>) => tagged(world.playerA, 'test.repeat', request).rpc('call_scene_vote', args);
    const vote = must(await call({ campaign: second.campaign, actor: second.reed })) as { id: string; campaign_id: string };
    expect(vote.campaign_id).toBe(second.campaign);
    const lines = await linesOf(request);
    expect(must(await call({ campaign: second.campaign, actor: second.reed }))).toMatchObject({ id: vote.id });
    expect((await call({ campaign: home.campaign, actor: home.reed })).error).toMatchObject({ code: DENIED, message: "You don't have permission to do that." });
    expect((await call({ campaign: home.campaign })).error).toMatchObject({ code: DENIED, message: 'Only the caller can call a vote.' });
    expect(await linesOf(request)).toBe(lines);
  }, 60_000);

  // Purpose: the GM, who plays no character, gets their own repeated answer too, applied once.
  it('gives the GM the same answer for an action set for a character', async () => {
    const request = crypto.randomUUID();
    const set = () => tagged(world.gm, 'test.repeat', request).rpc('set_turn_action', { actor: home.reed, action_id: 'search', action_name: 'Search' });
    const line = must(await set()) as { id: string };
    const lines = await linesOf(request);
    expect(must(await set())).toMatchObject({ id: line.id });
    expect(await linesOf(request)).toBe(lines);
  }, 60_000);

  // Purpose: only who asks is checked again, never the state: a late repeat still gets its answer.
  it('still answers when the thing is over', async () => {
    const { admin, gm } = world;
    const camps = (must(await admin.from('camps').select('id').eq('campaign_id', home.campaign)) as { id: string }[]).map((c) => c.id);
    const trip = must(await admin.from('expeditions').select('id').eq('campaign_id', home.campaign).single()).id as string;
    must(await gm.db.rpc('apply_camps', { campaign: home.campaign, camps }));
    must(await gm.db.rpc('resolve_lost', { lost: home.lost, outcome: 'found', day: 1 }));
    must(await gm.db.rpc('end_expedition', { expedition: trip }));
    expect(await sentAgain(() => true)).toEqual(everyOne('same'));
  }, 60_000);
});
