// #2487: the stand-in gives a repeated request the same access check as the first, as the database does
// (supabase/tests/db-2487-repeated-request-check.test.ts holds the same checks there). Invented rules only.
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

type Row = Record<string, unknown>;
type Answer = { data: Row | Row[] | null; error: { message: string; code?: string } | null };
interface Call {
  fn: string;
  by: string;
  args: Row;
  elsewhere: Row;
  group?: true;
  character?: true;
}

let world: FakeWorld;
let gm: string;
let sam: string;
let ola: string;
let home: ReturnType<typeof makeCampaign>;
let second: ReturnType<typeof makeCampaign>;
let calls: (Call & { request: string; ids: string[] })[];

const send = async (fn: string, args: Row, requestId: string = crypto.randomUUID()) =>
  (await world.db.rpc(fn as never, args as never).setHeader('x-grimoire-command', encodeEventTag({ type: 'test.repeat', level: 'simple', requestId, part: 0 }))) as unknown as Answer;
const idsOf = (data: Row | Row[] | null) => [data].flat().map((row) => String((row as Row).id)).sort();

/** A campaign with Sam's Reed (its caller) and Sedge, Ola's Moss, and what the calls need. */
function makeCampaign(key: string) {
  const campaign = world.addCampaign(`The ${key} Barrows`, gm);
  const [reed, sedge, moss] = [world.addCharacter(campaign, 'Reed', { ownerId: sam }), world.addCharacter(campaign, 'Sedge', { ownerId: sam }), world.addCharacter(campaign, 'Moss', { ownerId: ola })];
  world.addMember(campaign, sam, 'player', reed);
  world.addMember(campaign, ola, 'player', moss);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { gettingLost: 'open', caller: reed } });
  const pack = `pack-${key}`;
  world.tables.campaign_packs.push({ id: `link-${key}`, campaign_id: campaign, pack_id: pack, option_choices: {}, priority: 1 });
  world.tables.library_entries.push(
    { id: `hook-${key}`, pack_id: pack, kind: 'adventureHook', pack_entry_id: 'drowned-bell', name: 'The drowned bell', data: {} },
    { id: `talk-${key}`, pack_id: pack, kind: 'table', pack_entry_id: 'fen-talk', name: 'Talk of the fen', data: { uses: 'world.rumours', rows: [{ min: 1, max: 2, result: 'The ferry runs at night.' }] } },
  );
  const line = (name: string, extra: Row) => {
    const id = `line-${name}-${key}`;
    world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: reed, location_id: null, name, qty: 5, approval: 'approved', container_line_id: null, item_data: {}, source_entry_id: null, version: 1, ...extra });
    return id;
  };
  const [wood, eel] = [line('Firewood', { source_entry_id: 'firewood' }), line('Eel', { item_data: { food: 'fresh' } })];
  const picture = `picture-${key}`;
  world.tables.picture_shows.push({ id: `show-${key}`, campaign_id: campaign, group_number: 1, asset_id: picture, shown: true, undone: false, replaced: false });
  return { key, campaign, pack, reed, sedge, moss, wood, eel, picture };
}

/** What each call answers when it is sent again: 'same', 'refused', or what else came. */
async function sentAgain(which: (call: Call) => boolean, argsOf: (call: Call) => Row = (call) => call.args): Promise<Row> {
  const said: Row = {};
  for (const call of calls.filter(which)) {
    world.signInAs(call.by);
    const before = world.tables.events.length;
    const { data, error } = await send(call.fn, argsOf(call), call.request);
    said[call.fn] = world.tables.events.length !== before ? 'applied again' : error ? (error.code === '42501' ? 'refused' : error.message) : JSON.stringify(idsOf(data)) === JSON.stringify(call.ids) ? 'same' : JSON.stringify(data);
  }
  return said;
}
const everyOne = (word: string, which: (call: Call) => boolean = () => true) => Object.fromEntries(calls.filter(which).map((call) => [call.fn, word]));
const leave = (person: string) => {
  world.tables.members = world.tables.members.filter((m) => !(m.campaign_id === home.campaign && m.user_id === person));
};

beforeEach(async () => {
  world = createFakeDb();
  [gm, sam, ola] = [world.addPerson('priya@lantern.example', 'Priya'), world.addPerson('sam@lantern.example', 'Sam'), world.addPerson('ola@lantern.example', 'Ola')];
  home = makeCampaign('Ash');
  second = makeCampaign('Fen');
  calls = [];
  const ok = async (fn: string, args: Row, request?: string) => {
    const { data, error } = await send(fn, args, request);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return idsOf(data);
  };
  const lost: Record<string, string> = {};
  world.signInAs(gm);
  for (const c of [home, second]) {
    await ok('start_expedition', { campaign: c.campaign, mode_id: 'trek' });
    await ok('start_travel_day', { campaign: c.campaign, group_no: 1, day: 0, total: 12, pace: 'foot', gm_per_day: null });
    lost[c.key] = (await ok('set_lost', { campaign: c.campaign, group_no: 1, day: 0 }))[0]!;
  }
  const first = async (fn: string, by: string, args: (c: typeof home) => Row, asks: Pick<Call, 'group' | 'character'> = {}) => {
    world.signInAs(by);
    const request = crypto.randomUUID();
    const ids = await ok(fn, args(home), request);
    calls.push({ fn, by, args: args(home), elsewhere: args(second), request, ids, ...asks });
    return ids[0]!;
  };
  const camps: Record<string, string> = {};
  const camp = (c: typeof home) => ({ campaign: c.campaign, group_no: 1, day: 0, quick: false, fire_type_id: 'fire', fire_name: 'Campfire', fuel_item: 'firewood' });
  world.signInAs(sam);
  camps.Fen = (await ok('open_camp', camp(second)))[0]!;
  camps.Ash = await first('open_camp', sam, camp, { group: true });
  const both = { group: true, character: true } as const;
  await first('add_camp_fuel', sam, (c) => ({ camp: camps[c.key], actor: c.reed, line: c.wood, qty: 1, seconds_each: 3600 }), both);
  await first('cook_at_camp', sam, (c) => ({ camp: camps[c.key], cook: c.reed, ingredients: [{ line: c.eel, qty: 1 }], portions: 2 }), both);
  await first('camp_talk', sam, (c) => ({ camp: camps[c.key], actor: c.reed, outcome: 'worked' }), both);
  await first('eat_at_camp', sam, (c) => ({ camp: camps[c.key], actor: c.reed, from_pot: false, line: c.eel }), both);
  await first('set_camp_watches', sam, (c) => ({ camp: camps[c.key], actor: c.reed, watches: [[c.reed], [c.moss]] }), both);
  await first('camp_sleep', sam, (c) => ({ camp: camps[c.key], actor: c.reed, outcome: 'good' }), both);
  await first('apply_activity', sam, (c) => ({ campaign: c.campaign, group_no: 1, activity_id: 'forage', activity_name: 'Forage', actors: [c.reed], finder: null, rolls: [], outcome: 'worked', spend: 1 }), both);
  await first('force_march', sam, (c) => ({ campaign: c.campaign, group_no: 1, added: 2 }), { group: true });
  await first('enter_lost_roll', sam, (c) => ({ lost: lost[c.key], roll: '4' }), { group: true });
  await first('call_rest', sam, (c) => ({ actor: c.reed }), { character: true });
  await first('answer_group_rest', sam, (c) => ({ campaign: c.campaign, group_no: 1, answer: 'rest' }), { group: true });
  await first('request_sheet_change', sam, (c) => ({ actor: c.reed, field: 'level', label: 'Level', to_value: 3 }), { character: true });
  await first('call_scene_vote', sam, (c) => ({ campaign: c.campaign }));
  await first('send_scene_suggestion', sam, (c) => ({ actor: c.sedge, what: { kind: 'wait', wait: 'hour' } }));
  await first('switch_character', sam, (c) => ({ campaign: c.campaign, actor: c.sedge }));
  await first('put_picture_away', sam, (c) => ({ campaign: c.campaign, players_copy: c.picture }));
  await first('write_player_notes', sam, (c) => ({ campaign: c.campaign, body: 'Ask the ferrywarden.' }));
  await first('put_notice_away', sam, (c) => ({ campaign: c.campaign, notice_kind: 'rest', notice_about: 'evening' }));
  const trip = world.tables.expeditions.find((x) => x.campaign_id === home.campaign)!.id;
  world.tables.group_places.push({ id: 'stands-Ash', campaign_id: home.campaign, expedition_id: trip, group_number: 1, place_id: null, shown: false, moved_on: false, undone: false });
  await first('set_turn_action', sam, (c) => ({ actor: c.reed, action_id: 'listen', action_name: 'Listen' }), { character: true });
  await first('send_hook', gm, (c) => ({ campaign: c.campaign, pack: c.pack, hook_key: 'drowned-bell', body: 'A bell rings.', pays: '' }));
  await first('give_rumour', gm, (c) => ({ campaign: c.campaign, pack: c.pack, table_key: 'fen-talk', row_min: 1, row_max: 2 }));
  await first('set_shop_stock', gm, (c) => ({ campaign: c.campaign, service: 'chandler', item: 'rope', on_day: 1, answer: 'in' }));
});

describe('a repeated request gets the same access check as the first (#2487)', () => {
  // Purpose: the check changes nothing for a person who may act: the same answer, applied once.
  it('gives the same answer, and applies once', async () => {
    expect(await sentAgain(() => true)).toEqual(everyOne('same'));
  });

  // Purpose: the repeat asks for the membership of the campaign its answer belongs to.
  it('asks for the campaign', async () => {
    leave(sam);
    leave(gm);
    expect(await sentAgain(() => true)).toEqual(everyOne('refused'));
    expect(await sentAgain(() => true, (call) => call.elsewhere)).toEqual(everyOne('refused'));
  });

  // Purpose: where the first check asks for the group, so does the repeat; elsewhere a move changes nothing.
  it('asks for the group where the first does', async () => {
    world.signInAs(sam);
    expect((await send('choose_party_group', { actor: home.reed, to_group: null })).error).toBeNull();
    expect((await send('choose_party_group', { actor: home.sedge, to_group: 2 })).error).toBeNull();
    const bySam = (call: Call) => call.by === sam;
    expect(await sentAgain(bySam)).toEqual({ ...everyOne('same', bySam), ...everyOne('refused', (call) => call.group === true) });
  });

  // Purpose: where the first check asks for the character, so does the repeat.
  it('asks for the character where the first does', async () => {
    world.tables.actors.find((a) => a.id === home.reed)!.owner_user_id = ola;
    const asked = (call: Call) => call.character === true;
    expect(await sentAgain(asked)).toEqual(everyOne('refused', asked));
  });

  // Purpose: the player's roll follows the campaign's rule for getting lost, for the repeat too.
  it('asks for the rule on getting lost where the first does', async () => {
    Object.assign(world.tables.campaigns.find((c) => c.id === home.campaign)!, { settings: { gettingLost: 'secret', caller: home.reed } });
    const roll = (call: Call) => call.fn === 'enter_lost_roll';
    expect(await sentAgain(roll)).toEqual(everyOne('refused', roll));
  });

  // Purpose: a vote called for a named character follows the same rule, with the refusal of that form.
  it('asks the same of a vote called for a named character', async () => {
    world.signInAs(sam);
    const request = crypto.randomUUID();
    const call = (args: Row) => send('call_scene_vote', args, request);
    const vote = (await call({ campaign: second.campaign, actor: second.reed })).data;
    expect(vote).toMatchObject({ campaign_id: second.campaign });
    expect(idsOf((await call({ campaign: second.campaign, actor: second.reed })).data)).toEqual(idsOf(vote));
    expect((await call({ campaign: home.campaign, actor: home.reed })).error).toMatchObject({ code: '42501', message: "You don't have permission to do that." });
    expect((await call({ campaign: home.campaign })).error).toMatchObject({ code: '42501', message: 'Only the caller can call a vote.' });
  });

  // Purpose: only who asks is checked again, never the state: a late repeat still gets its answer.
  it('still answers when the thing is over', async () => {
    const { tables } = world;
    for (const camp of tables.camps) camp.applied_at = 100;
    for (const lost of tables.group_lost) lost.found_day = 1;
    for (const trip of tables.expeditions) trip.ended_at = '2026-12-29T00:00:00Z';
    expect(await sentAgain(() => true)).toEqual(everyOne('same'));
  });
});
