// The other player-tab readers' parts in the players' one read (Perf P3c, #733; docs/specs/performance-store.md, The
// store (How many readers; the border) and Seam 1; rulings pa-5, pa-9; sitting B ⚑ 17; hard rule 5). Tested on what
// the DATABASE sends, never on what a screen draws. TEST project or CI's local database; invented words only. (The
// town's shown pieces, the third new part, are checked in perf-723-scene-for-players.test.ts, whose fixture shows one.)
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), with requests of each kind of reader:
// each player's own (one waiting, one answered), the party's, one taken back, and the marching order made with the
// campaign. What it checks:
//   * each player's two new parts equal, part by part, what today's reads give that player (each read as the screen
//     made it), and between the two players every part sends real rows;
//   * a player never gets the other player's own requests, nor one taken back (hard rule 5);
//   * the GM reading as a player gets neither new part (they would be his rows, not the player's, ⚑ 17); reading as
//     himself he gets his own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { answerRequest, loadRequests, sendRequest } from '../../src/modules/requests/requests.ts';
import { smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';

const WREN_ASKS = 'Wren asks to sound the weir pool.';
const WREN_ANSWERED = 'Wren asks after the ferry fare.';
const ASH_ASKS = 'Ash asks to cut reeds by the sluice.';
const PARTY_ASKED = 'Everyone rolls to slip past the eel-wife.';
const TAKEN_BACK = 'Wren asks to borrow a boat.';

/** The new parts, each named as the answer names it. */
const PARTS = ['requests', 'marching_orders'] as const;

/** loadRequests' columns (src/modules/requests/requests.ts). */
const REQUEST_COLUMNS = 'id, campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, cost_text, prompt, entry, status, answer_kind, answer, answered_at, reply, created_at, version';

interface Answer {
  parts: Record<string, unknown>;
}
const sceneOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('scene_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** What today's reads give this person, one read each, as the screens made them (the most any reader reads). */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  return {
    requests: must(await db.from('requests').select(REQUEST_COLUMNS).eq('campaign_id', campaignId).eq('undone', false).order('created_at', { ascending: false }).limit(200)),
    marching_orders: must(await db.from('marching_orders').select('*').eq('campaign_id', campaignId).order('group_number')),
  };
}

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  const user = (await loadCurrentUser(asDb(person))) as CurrentUser;
  const done = await runCommand(registry, asDb(person), user, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const latestEvent = async (type: string) =>
  (must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).order('seq', { ascending: false }).limit(1))[0] as { id: string }).id;

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  // Each made by the app's own commands (a request's status and its Undo are the database's rules', never set by hand).
  const wren = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
  const ash = { id: world.ashId, campaignId, ownerUserId: world.playerB.id };
  await as(world.playerA, sendRequest, { character: wren, kind: 'describe', text: WREN_ASKS });
  await as(world.playerA, sendRequest, { character: wren, kind: 'describe', text: WREN_ANSWERED });
  const asked = (await loadRequests(asDb(world.playerA), campaignId))!.find((r) => r.text === WREN_ANSWERED)!;
  await as(world.gm, answerRequest, { request: asked, answer: { kind: 'yesNo', yes: true, turns: 0, note: '' } });
  await as(world.playerB, sendRequest, { character: ash, kind: 'describe', text: ASH_ASKS });
  must(await world.admin.from('requests').insert({ campaign_id: campaignId, kind: 'escapeRoll', direction: 'gmAsks', text: PARTY_ASKED }).select('id'));
  await as(world.playerA, sendRequest, { character: wren, kind: 'describe', text: TAKEN_BACK });
  await as(world.playerA, undoChange, { campaignId, eventId: await latestEvent('request.send'), authorUserId: world.playerA.id });
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the other player-tab readers' parts in the players' one read (P3c)", () => {
  // Purpose (#2318, #2336): the two small reads give each reader these same parts, at the same tick, less exactly eight.
  it('#2318:gives each player and the GM the same parts in the two small reads', async () => {
    for (const person of [world.playerA, world.playerB, world.gm]) await smallReadsAsTheWhole(person, campaignId);
  });

  // Purpose: each player's new parts equal, part by part, what today's reads give that player, and between the two
  // players every part sends real rows.
  it("gives each player, part by part, exactly today's reads", async () => {
    const answers: Answer[] = [];
    for (const player of [world.playerA, world.playerB]) {
      const answer = await sceneOf(player);
      for (const name of PARTS) expect(Object.keys(answer.parts), name).toContain(name);
      const today = await todaysReads(player);
      for (const name of PARTS) expect(answer.parts[name], name).toEqual(today[name]);
      answers.push(answer);
    }
    for (const name of PARTS) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
  });

  // Purpose (hard rule 5): a player gets their own requests and the party's, never the other player's own, nor one
  // taken back.
  it("never sends a player the other player's requests, nor one taken back", async () => {
    const wrens = JSON.stringify((await sceneOf(world.playerA)).parts.requests);
    const ashs = JSON.stringify((await sceneOf(world.playerB)).parts.requests);
    for (const words of [WREN_ASKS, WREN_ANSWERED, PARTY_ASKED]) expect(wrens, words).toContain(words);
    for (const words of [ASH_ASKS, PARTY_ASKED]) expect(ashs, words).toContain(words);
    expect(wrens).not.toContain(ASH_ASKS);
    for (const words of [WREN_ASKS, WREN_ANSWERED]) expect(ashs, words).not.toContain(words);
    for (const read of [wrens, ashs]) expect(read).not.toContain(TAKEN_BACK);
  });

  // Purpose (⚑ 17): the GM reading as a player gets neither new part (they would be his own rows, not the player's);
  // reading as himself he gets his own.
  it('leaves the new parts out for the GM reading as a player, and gives the GM his own', async () => {
    const asA = await sceneOf(world.gm, world.playerA.id);
    for (const name of PARTS) expect(Object.keys(asA.parts), name).not.toContain(name);
    const his = await sceneOf(world.gm);
    const today = await todaysReads(world.gm);
    for (const name of PARTS) expect(his.parts[name], name).toEqual(today[name]);
    expect(JSON.stringify(his.parts.requests)).toContain(ASH_ASKS);
  });
});
