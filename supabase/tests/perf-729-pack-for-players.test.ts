// The Pack tab's one read (Perf P5, #729; docs/specs/performance-store.md, The read functions and Seam 1; rulings
// pa-1, pa-5, pa-9; sitting B ⚑ 4, ⚑ 6, ⚑ 14, ⚑ 17; hard rule 5). Tested on what the DATABASE sends, never on what a
// screen draws. TEST project or CI's local database; invented names, words and coin only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash, the party stash), coin in Wren's, Ash's
// and the stash's purses, Wren's Carrying treasure switch on, and a charged item on Wren whose total the GM keeps hidden.
// What it checks:
//   * each player's parts equal, part by part, what today's reads give that player (the switches as the Pack read
//     them, the purses as the coin line and the stash's coin read them), and between the two players every part sends
//     real rows;
//   * the four access cases, as P1's: a player as themselves; a player naming themselves (as themselves); the GM naming
//     a player (no part: they would be his rows, ⚑ 17); a refusal (someone outside, a player naming another, the GM
//     naming someone not in the campaign) is the plain marker with no data (⚑ 6);
//   * a player never gets the other player's coin, and nobody's answer carries the GM's hidden charge total (hard rule 5);
//   * the time of the read with seven callers at once is printed (the stop rule is read from the request counter in CI).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let stashId = '';
let wrenPurse = '';
let ashPurse = '';
let stashPurse = '';

/** The parts, each named as the answer names it. */
const PARTS = ['treasure_switches', 'purses'] as const;

/** Distinctive amounts, so a leak shows in the answer's text. */
const WREN_COIN = { glint: 3137 };
const ASH_COIN = { glint: 4159 };
const STASH_COIN = { glint: 2653 };
/** The hidden charge total the GM keeps on Wren's lamp. */
const HIDDEN_TOTAL = 58979;

interface Answer {
  role: string;
  as_player: string | null;
  tick: number;
  parts: Record<string, unknown>;
}
const packOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('pack_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** Rows in a stable order (by id), so two reads with no order of their own compare. */
const sorted = (rows: unknown) => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a.id).localeCompare(String(b.id)));

/** What today's reads give this person, one read each, as the Pack made them (the purses with what picks them). */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  return {
    treasure_switches: sorted(must(await db.from('actors').select('id, carrying_treasure').eq('campaign_id', campaignId))),
    purses: sorted(must(await db.from('purses').select('id, actor_id, location_id, coins').eq('campaign_id', campaignId))),
  };
}

const partsOf = (answer: Answer): Record<string, unknown> => Object.fromEntries(PARTS.map((name) => [name, sorted(answer.parts[name])]));

const purseIds = (answer: Answer) => (answer.parts.purses as { id: string }[]).map((p) => p.id);

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  stashId = (must(await world.admin.from('locations').select('id').eq('campaign_id', campaignId).eq('kind', 'stash').single()) as { id: string }).id;
  const purseOf = async (column: 'actor_id' | 'location_id', id: string, coins: Record<string, number>) =>
    (must(await world.admin.from('purses').update({ coins }).eq(column, id).select('id').single()) as { id: string }).id;
  wrenPurse = await purseOf('actor_id', world.wrenId, WREN_COIN);
  ashPurse = await purseOf('actor_id', world.ashId, ASH_COIN);
  stashPurse = await purseOf('location_id', stashId, STASH_COIN);
  must(await world.admin.from('actors').update({ carrying_treasure: true }).eq('id', world.wrenId).select('id'));
  const lamp = must(
    await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: world.wrenId, name: 'Marsh lamp', qty: 1, how_got: 'given', charges_hidden: true }).select('id').single(),
  ) as { id: string };
  must(await world.admin.from('inventory_line_secrets').insert({ id: lamp.id, campaign_id: campaignId, charges_total: HIDDEN_TOTAL }).select('id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the Pack tab's one read (P5)", () => {
  // Purpose: each player's parts equal, part by part, what today's reads give that player, and between the two players
  // every part sends real rows.
  it("gives each player, part by part, exactly today's reads, with their role and the tick", async () => {
    const answers: Answer[] = [];
    for (const player of [world.playerA, world.playerB]) {
      const answer = await packOf(player);
      expect(answer.role).toBe('player');
      expect(answer.as_player).toBeNull();
      expect(typeof answer.tick).toBe('number');
      expect(Object.keys(answer.parts).sort()).toEqual([...PARTS].sort());
      expect(partsOf(answer)).toEqual(await todaysReads(player));
      answers.push(answer);
    }
    for (const name of PARTS) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
    // The coin line's and the stash's coin, as the screen picks them.
    const wrenRows = answers[0]!.parts.purses as { actor_id: string | null; location_id: string | null; coins: unknown }[];
    expect(wrenRows.find((p) => p.actor_id === world.wrenId)?.coins).toEqual(WREN_COIN);
    expect(wrenRows.find((p) => p.location_id === stashId)?.coins).toEqual(STASH_COIN);
    expect((answers[0]!.parts.treasure_switches as { id: string; carrying_treasure: boolean | null }[]).find((a) => a.id === world.wrenId)?.carrying_treasure).toBe(true);
  });

  // Purpose: a player naming themselves reads as themselves (nobody is named).
  it('reads a player naming themselves as that player', async () => {
    const named = await packOf(world.playerA, world.playerA.id);
    expect(named.as_player).toBeNull();
    expect(partsOf(named)).toEqual(partsOf(await packOf(world.playerA)));
  });

  // Purpose (⚑ 17): the GM reading as a player gets no part (they would be his own rows, not the player's); his role
  // stays the GM's. Reading as himself he gets his own: every purse, as his own read gives it.
  it('gives the GM naming a player no part, and the GM his own', async () => {
    const asA = await packOf(world.gm, world.playerA.id);
    expect(asA.role).toBe('gm');
    expect(asA.as_player).toBe(world.playerA.id);
    expect(asA.parts).toEqual({});
    const own = await packOf(world.gm);
    expect(own.role).toBe('gm');
    expect(purseIds(own)).toEqual(expect.arrayContaining([wrenPurse, ashPurse, stashPurse]));
    expect(partsOf(own)).toEqual(await todaysReads(world.gm));
  });

  // Purpose (⚑ 6): a refusal is a plain marker with no data and no error: someone outside, a player naming another,
  // the GM naming someone not in the campaign.
  it('refuses with a plain marker and no data', async () => {
    for (const [person, asPlayer] of [
      [world.outsider, undefined],
      [world.playerA, world.playerB.id],
      [world.gm, world.outsider.id],
    ] as const) {
      const { data, error } = await person.db.rpc('pack_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId });
      expect(error).toBeNull();
      expect(data).toEqual({ refused: true });
    }
  });

  // Purpose (hard rule 5): a player never gets the other player's coin; each gets their own and the stash's.
  it("never sends a player the other player's coin", async () => {
    const a = await packOf(world.playerA);
    const b = await packOf(world.playerB);
    expect(purseIds(a)).toEqual(expect.arrayContaining([wrenPurse, stashPurse]));
    expect(purseIds(a)).not.toContain(ashPurse);
    expect(purseIds(b)).toEqual(expect.arrayContaining([ashPurse, stashPurse]));
    expect(purseIds(b)).not.toContain(wrenPurse);
    const coinsIn = (answer: Answer) => (answer.parts.purses as { coins: unknown }[]).map((p) => p.coins);
    expect(coinsIn(a)).not.toContainEqual(ASH_COIN);
    expect(coinsIn(b)).not.toContainEqual(WREN_COIN);
  });

  // Purpose (hard rule 5, the hidden charges): the total the GM keeps hidden on a player's item reaches no answer, the
  // item's own player's included; the read has no part for it at all.
  it("carries the GM's hidden charge total in nobody's answer", async () => {
    // Every value in the answer, ids aside (a hex id could hold the figure's digits by chance).
    const values = (answer: unknown): unknown[] =>
      Array.isArray(answer) ? answer.flatMap(values) : answer && typeof answer === 'object' ? Object.entries(answer).flatMap(([key, v]) => (/(^|_)id$/.test(key) ? [] : values(v))) : [answer];
    for (const person of [world.playerA, world.playerB, world.gm]) {
      const answer = await packOf(person);
      expect(Object.keys(answer.parts).sort()).toEqual([...PARTS].sort());
      expect(values(answer)).not.toContain(HIDDEN_TOTAL);
      expect(values(answer).map(String)).not.toContain(String(HIDDEN_TOTAL));
    }
    expect(values(await packOf(world.gm, world.playerA.id))).not.toContain(HIDDEN_TOTAL);
  });

  // Purpose: the time of the read with seven callers at once is printed (the stop rule is read from the request counter
  // in CI, #727).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const callers = [world.playerA, world.playerB, world.gm, world.playerA, world.playerB, world.playerA, world.playerB];
    const times = await Promise.all(
      callers.map(async (person) => {
        const started = performance.now();
        expect((await packOf(person)).parts.purses).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`pack_for_players: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});
