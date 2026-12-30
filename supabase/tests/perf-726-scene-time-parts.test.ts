// The Scene's time part in the players' one read (Perf P3a, #726; docs/specs/performance-store.md, The read functions,
// Moving the screens and Seam 1; rulings pa-1, pa-5, pa-9; sitting B ⚑ 6, ⚑ 17; hard rule 5). Tested on what the
// DATABASE sends, never on what a screen draws. TEST project or CI's local database; invented names and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), a session and an expedition under way,
// the party split in two travel groups, and a row of each table the time part reads, for one player or both (a
// reminder the GM keeps to himself, a status kept secret, a call sent to each player and one seen). What it checks:
//   * each player's time parts equal, part by part, what today's reads give that player (each read as the screen made
//     it), and between the two players every part sends real rows;
//   * the two player functions it adds (encounter_check_for_players, revealed_words) equal their own reads, the GM's
//     reading as a player included;
//   * the GM reading as a player gets none of the time part's table reads (they would be his rows, not the player's,
//     ⚑ 17); reading as himself he gets his own, more than a player's;
//   * a player never gets another player's marks or the GM's private reminder;
//   * seven callers at once: the slowest time is printed (the stop rule is measured at P3b, #727).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { campTalk, openCamp } from '../../src/modules/expedition/campPlay.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { showCheckWords } from '../../src/modules/expedition/reminderPlay.ts';
import { smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let tripId = '';
let campId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const PRIVATE_REMINDER = 'The GM’s own: the sluice opens at dusk';
const SEEN_BY_A = 'A call to the reed-cutters’ hall';
const REVEALED = 'Two grey shapes rise from the weed.';

/** The time part's table reads, each named as the answer names it (the scene's own reads are one object). */
const TABLE_PARTS = [
  'scene_time',
  'reminders',
  'character_lights',
  'actor_names',
  'party_group_members',
  'marchers',
  'character_rests',
  'camps',
  'camp_entries',
  'travel_groups',
  'group_lost',
  'weather_rolls',
  'carrier_loads',
  'character_statuses',
  'hook_sends',
  'calls_seen',
] as const;
/** The player functions it adds, each a part as P1's are. */
const FUNCTION_PARTS = ['encounter_check_for_players', 'revealed_words'] as const;

interface Answer {
  role: string;
  as_player: string | null;
  parts: Record<string, unknown>;
}
const sceneOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('scene_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** Rows in a stable order (by id, or by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key = 'id') => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
const one = (rows: unknown) => ((rows ?? []) as unknown[])[0] ?? null;

/** What today's reads give this person, one read each, as the screen made them (src/modules/expedition/*). */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  const c = campaignId;
  const open = must(await db.from('expeditions').select('*').eq('campaign_id', c).is('ended_at', null).eq('undone', false).maybeSingle()) as { id: string };
  const camps = must(await db.from('camps').select('*').eq('campaign_id', c).eq('expedition_id', open.id).eq('undone', false)) as { id: string }[];
  return {
    scene_time: {
      clock: (await db.from('campaign_clocks').select('*').eq('campaign_id', c).maybeSingle()).data,
      session: (await db.from('sessions').select('*').eq('campaign_id', c).is('ended_at', null).eq('undone', false).maybeSingle()).data,
      expedition: open,
      latest_session: one(must(await db.from('sessions').select('started_at, number').eq('campaign_id', c).eq('undone', false).order('started_at', { ascending: false }).limit(1))),
      last_expedition: one(must(await db.from('expeditions').select('mode').eq('campaign_id', c).eq('undone', false).order('created_at', { ascending: false }).limit(1))),
    },
    reminders: sorted(must(await db.from('reminders').select('*').eq('campaign_id', c).eq('undone', false).order('created_at', { ascending: true }))),
    character_lights: sorted(must(await db.from('character_lights').select('*').eq('campaign_id', c))),
    actor_names: sorted(must(await db.from('actors').select('id, name').eq('campaign_id', c))),
    party_group_members: sorted(must(await db.from('party_group_members').select('actor_id, group_number').eq('campaign_id', c)), 'actor_id'),
    marchers: sorted(
      must(
        await db
          .from('actors')
          .select('id, campaign_id, name, kind, owner_user_id, approval, status, level, hp_current, hp_max, classes, portrait_asset_id, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at')
          .eq('campaign_id', c)
          .in('kind', ['pc', 'hireling'])
          .eq('approval', 'approved'),
      ),
    ),
    character_rests: sorted(must(await db.from('character_rests').select('*').eq('campaign_id', c))),
    camps: sorted(camps),
    camp_entries: sorted(must(await db.from('camp_entries').select('*').in('camp_id', camps.map((x) => x.id)).eq('undone', false).order('created_at'))),
    travel_groups: sorted(must(await db.from('travel_groups').select('*').eq('campaign_id', c).eq('expedition_id', open.id).eq('undone', false))),
    group_lost: sorted(must(await db.from('group_lost').select('*').eq('campaign_id', c).eq('expedition_id', open.id).eq('undone', false).is('found_day', null))),
    weather_rolls: sorted(must(await db.from('weather_rolls').select('*').eq('expedition_id', open.id).eq('undone', false))),
    carrier_loads: sorted(must(await db.from('carrier_loads').select('actor_id, tier').eq('campaign_id', c)), 'actor_id'),
    character_statuses: sorted(must(await db.from('character_statuses').select('*').eq('campaign_id', c).is('ended_at', null).eq('undone', false).order('created_at', { ascending: true }))),
    hook_sends: sorted(must(await db.from('hook_sends').select('id, campaign_id, actor_id, player_user_id, body, pays, kind, created_at').eq('campaign_id', c).eq('undone', false))),
    calls_seen: sorted(must(await db.from('calls_seen').select('send_id, seen_at').eq('campaign_id', c).eq('player_user_id', person.id)), 'send_id'),
  };
}

/** The answer's time parts in the same stable order. */
function timeParts(answer: Answer): Record<string, unknown> {
  const keyOf: Record<string, string> = { party_group_members: 'actor_id', carrier_loads: 'actor_id', calls_seen: 'send_id' };
  return Object.fromEntries(TABLE_PARTS.map((name) => [name, name === 'scene_time' ? answer.parts[name] : sorted(answer.parts[name], keyOf[name] ?? 'id')]));
}

const insert = async (table: string, row: Record<string, unknown>, by: Person | null = null) => {
  const made = await (by ? by.db : world.admin).from(table).insert({ campaign_id: campaignId, ...row }).select('id').single();
  if (made.error) throw new Error(`${table}: ${made.error.message}`);
  return made.data.id as string;
};
/** A character's own row (one per character: its light, its rest, its load), made or kept. */
const characterRow = async (table: string, row: Record<string, unknown>) =>
  must(await world.admin.from(table).upsert({ campaign_id: campaignId, ...row }, { onConflict: 'actor_id' }).select('actor_id'));

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  must(await world.admin.from('sessions').insert({ campaign_id: campaignId, number: 1 }).select('id'));
  tripId = (await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), startExpedition, { campaignId, mode: 'dungeon' }))).id;
  // Player B's Ash goes to a travel group of its own.
  await ok(runCommand(registry, asDb(world.playerB), await userOf(world.playerB), chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));

  await insert('reminders', { label: 'Wandering eels', every_value: 2, every_unit: 'turn', is_public: true });
  await insert('reminders', { label: PRIVATE_REMINDER, every_value: 1, every_unit: 'turn', is_public: false });
  for (const actor of [world.wrenId, world.ashId]) {
    await characterRow('character_lights', { actor_id: actor });
    await characterRow('character_rests', { actor_id: actor });
  }
  // Statuses are put on by the GM (a trigger checks it).
  await insert('character_statuses', { actor_id: world.wrenId, name: 'Damp to the bone' }, world.gm);
  await insert('character_statuses', { actor_id: world.ashId, name: 'Reed-pollen sneeze' }, world.gm);
  await insert('character_statuses', { actor_id: world.ashId, name: 'Marked by the eel-wife', secret: true }, world.gm);
  // No weather row: one needs a setting's weather table (a trigger checks it); its part is compared empty.
  for (const group of [1, 2]) await insert('travel_groups', { expedition_id: tripId, group_number: group, day: 0, total: 8 });
  await insert('group_lost', { expedition_id: tripId, group_number: 2, since_day: 0 });
  await characterRow('carrier_loads', { actor_id: world.wrenId, tier: 'Light' });
  await characterRow('carrier_loads', { actor_id: world.ashId, tier: 'Heavy' });
  // The camp and its talk by their commands: the database takes no other (#1727).
  campId = (await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), openCamp, { target: { campaignId, group: 1, mine: false }, day: 0 }))).id;
  await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), campTalk, { campId, actor: { campaignId, id: world.wrenId, ownerUserId: world.playerA.id }, outcome: 'worked' }));
  const pack = crypto.randomUUID();
  const toA = await insert('hook_sends', { pack_id: pack, hook_key: 'reed-hall', name: 'The reed hall', body: SEEN_BY_A, actor_id: world.wrenId, player_user_id: world.playerA.id });
  await insert('hook_sends', { pack_id: pack, hook_key: 'eel-fair', name: 'The eel fair', body: 'A fair on the ice.', actor_id: world.ashId, player_user_id: world.playerB.id });
  await insert('calls_seen', { send_id: toA, player_user_id: world.playerA.id });
  // A hit the GM shows the players in words (sf-7a), for revealed_words.
  const hit = await insert('check_results', { expedition_id: tripId, check_key: 'weir', name: 'Encounter check', outcome: 'hit' });
  await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), showCheckWords, { campaignId, resultId: hit, words: REVEALED }));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the Scene's time part in the players' one read (P3a)", () => {
  // Purpose (#2318, #2336): the two small reads give each reader these same parts, at the same tick, less exactly eight.
  it('#2318:gives each player and the GM the same parts in the two small reads', async () => {
    for (const person of [world.playerA, world.playerB, world.gm]) await smallReadsAsTheWhole(person, campaignId);
  });

  // Purpose: each player's time parts equal, part by part, what today's reads give that player, and between the two
  // players every table part sends real rows.
  it("gives each player, part by part, exactly today's reads", async () => {
    const answers: Answer[] = [];
    for (const player of [world.playerA, world.playerB]) {
      const answer = await sceneOf(player);
      for (const name of [...TABLE_PARTS, ...FUNCTION_PARTS]) expect(Object.keys(answer.parts), name).toContain(name);
      const today = await todaysReads(player);
      const parts = timeParts(answer);
      for (const name of TABLE_PARTS) expect(parts[name], name).toEqual(today[name]);
      answers.push(answer);
    }
    // Not the weather (no row, above) or the lost groups: a player reads them only while the setting's getting-lost rule
    // is open (its read rule), which this fixture has not; the GM's own answer below carries the row.
    for (const name of TABLE_PARTS.filter((n) => n !== 'scene_time' && n !== 'weather_rolls' && n !== 'group_lost')) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
  });

  // Purpose: the two player functions the answer adds equal their own reads, for each player and for the GM reading as
  // that player; the revealed words send the GM's words to both players. (The check sends a real row in P1's test,
  // perf-723-scene-for-players.test.ts, whose jetty carries one.)
  it('gives the check and the revealed words as their own reads give them', async () => {
    for (const player of [world.playerA, world.playerB]) {
      for (const name of FUNCTION_PARTS) {
        const today = must(await player.db.rpc(name, { campaign: campaignId }));
        expect((await sceneOf(player)).parts[name], name).toEqual(today);
        expect((await sceneOf(world.gm, player.id)).parts[name], `${name} as the player`).toEqual(today);
      }
      expect(JSON.stringify((await sceneOf(player)).parts.revealed_words)).toContain(REVEALED);
    }
  });

  // Purpose (⚑ 17): the GM reading as a player gets none of the time part's table reads (they would be his own rows,
  // not the player's); reading as himself he gets his own, the private reminder included.
  it('leaves the time part out for the GM reading as a player, and gives the GM his own', async () => {
    const asA = await sceneOf(world.gm, world.playerA.id);
    for (const name of TABLE_PARTS) expect(Object.keys(asA.parts), name).not.toContain(name);
    const his = await sceneOf(world.gm);
    expect(timeParts(his)).toEqual(await todaysReads(world.gm));
    expect(JSON.stringify(his.parts.reminders)).toContain(PRIVATE_REMINDER);
    expect((his.parts.group_lost as unknown[]).length).toBe(1);
  });

  // Purpose (#1697): a trap's alerts are the reader's own, as their own read gives them, and the GM reading as a player
  // gets no such part: he is caught by nothing, and it would be his own answer, not the player's. (The alerts' rows and
  // what they name: the shared scenario trapAlert.)
  it("sends the reader's own trap alerts, and none to the GM reading as a player", async () => {
    for (const player of [world.playerA, world.playerB]) {
      expect((await sceneOf(player)).parts.trap_alerts).toEqual(must(await player.db.rpc('trap_alerts_for_me', { campaign: campaignId })));
      expect(Object.keys((await sceneOf(world.gm, player.id)).parts)).not.toContain('trap_alerts');
    }
  });

  // Purpose (hard rule 5): a player never gets the GM's private reminder or the other player's marks; each gets their
  // own call's mark only. (The secret status is checked by the equality with today's read above.)
  it("never sends a player the GM's private rows or the other player's marks", async () => {
    const a = await sceneOf(world.playerA);
    const b = await sceneOf(world.playerB);
    for (const answer of [a, b]) expect(JSON.stringify(answer.parts.reminders)).not.toContain(PRIVATE_REMINDER);
    expect((a.parts.calls_seen as unknown[]).length).toBe(1);
    expect(b.parts.calls_seen).toEqual([]);
  });

  // Purpose: the time of the read with seven callers at once is printed, now with the time part (the stop rule is
  // measured at P3b, #727).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const callers = [world.playerA, world.playerB, world.gm, world.playerA, world.playerB, world.playerA, world.playerB];
    const times = await Promise.all(
      callers.map(async (person) => {
        const started = performance.now();
        expect((await sceneOf(person)).parts.scene_time).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`scene_for_players with the time part: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});
