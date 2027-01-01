// The GM's Scene in one read (speed table ST3a, #1200; docs/specs/speed-table.md, ST3 and Testing Decisions, seam 3;
// rulings spd-0, spd-5, pa-1, pa-9; hard rule 5). Tested on what the DATABASE sends, never on what a screen draws. TEST
// project or CI's local database; invented names and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), a session and an expedition under way
// with a row of each table the GM's Scene reads on its own (a secret status, a place the party stands at, where the
// expedition started, a rule switch, a way state, a recharging line beside a plain one, a pin, a waiting card and its
// hit, a reveal, a dismissal undone beside one that stands); and the GM's other campaign between expeditions, with an
// ended expedition, its start and its last places. What it checks:
//   * the GM gets, part by part, exactly what today's reads give him (each read as the screen makes it), under way and
//     between expeditions, and every GM part sends real rows under way;
//   * the parts the players' Scene shares are what the players' read gives the GM reading as himself;
//   * a player, and someone outside the campaign, get {"refused": true} and nothing else;
//   * seven callers at once: the slowest time is printed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { dismissCheck } from '../../src/modules/expedition/encounterSteps.ts';
import { CLOCK_MOVES, endExpedition, setTime, startExpedition, toClock } from '../../src/modules/expedition/play.ts';
import { PLACE_COLUMNS } from '../../src/modules/expedition/placePlay.ts';
import { showCheckWords } from '../../src/modules/expedition/reminderPlay.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let otherId = '';
let tripId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
const clockOf = async (campaign: string) => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaign).single()));
const latestEvent = async (campaign: string, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;

const REVEALED = 'A heron lifts from the reeds.';
const HIDDEN_TRAP = 'The third plank drops into the eel pit.';
const HIDDEN_PIECE = 'An oar is cut with nine notches.';
const TAKEN_OFF = 'A rope that nobody tied.';
let earlierVisit = '';
/** A campaign whose GM is the outsider. */
let theirCampaign = '';

/** The parts the players' Scene shares, each as its own read names it. */
const SHARED_PARTS = [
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
  'requests',
  'party',
  'group_exploration',
] as const;
/** The GM's own parts. */
const GM_PARTS = [
  'status_secrets',
  'clock_moves',
  'group_places',
  'places_here',
  'place_notes',
  'place_pieces',
  'piece_shows',
  'groups_meeting',
  'recent_places',
  'expedition_places',
  'start_place',
  'rule_switches',
  'way_states',
  'trap_states',
  'recharging',
  'table_pins',
  'waiting_encounters',
  'encounter_hits',
  'met_places',
  'check_reveals',
  'undone_dismissals',
  'weather_people',
  'actor_classes',
  'who_went',
  'town',
] as const;
/** The words and the eyes of the places the groups stand at (#2300). */
const PLACE_PARTS = ['place_notes', 'place_pieces', 'piece_shows', 'groups_meeting'] as const;
/** Parts the fixture cannot fill under way: a card made at a place needs a pack's pieces (en2-encounter-commands). */
const EMPTY_UNDER_WAY = new Set(['met_places']);

interface Answer {
  role?: string;
  refused?: boolean;
  tick: number;
  campaign: Record<string, unknown>;
  parts: Record<string, unknown>;
}
const gmSceneOf = async (person: Person, campaign = campaignId) => must(await person.db.rpc('scene_for_gm', { campaign })) as Answer;

/** Rows in a stable order (by id, or by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key = 'id') => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a[key] ?? JSON.stringify(a)).localeCompare(String(b[key] ?? JSON.stringify(b))));
const KEY_OF: Record<string, string> = { piece_shows: 'piece_id', groups_meeting: 'group_number', expedition_places: 'created_at', rule_switches: 'rule_id', way_states: 'route_entry_id', trap_states: 'row_id', weather_people: 'user_id' };
const ARRAYS = new Set<string>(GM_PARTS.filter((p) => p !== 'clock_moves' && p !== 'start_place' && p !== 'town'));

/** What today's reads give the GM, one read each, as the screen makes them (src/modules/expedition/*, src/app/*). */
async function todaysGmReads(person: Person, c: string): Promise<Record<string, unknown>> {
  const db = person.db;
  const open = (await db.from('expeditions').select('id').eq('campaign_id', c).is('ended_at', null).eq('undone', false).maybeSingle()).data as { id: string } | null;
  const newest = must(await db.from('expeditions').select('id, who_went').eq('campaign_id', c).eq('undone', false).order('created_at', { ascending: false }).limit(1)) as { id: string; who_went: string[] }[];
  // clockHasMoved (play.ts), its database facts.
  const started = must(await db.from('expeditions').select('id').eq('campaign_id', c).eq('undone', false).limit(1));
  const moves = must(await db.from('events').select('id').eq('campaign_id', c).in('type', [...CLOCK_MOVES])) as { id: string }[];
  const reverted = moves.length ? (must(await db.from('events').select('reverts_event_id').in('reverts_event_id', moves.map((m) => m.id))) as { reverts_event_id: string }[]) : [];
  // readPlaceRulesNow, loadRegionNow, loadMoveOn, loadLastPlaces: the newest expedition's visits, then their places.
  const visits = newest[0]
    ? (must(
        await db
          .from('group_places')
          .select('id, campaign_id, expedition_id, group_number, place_id, shown, created_at')
          .eq('campaign_id', c)
          .eq('expedition_id', newest[0].id)
          .eq('undone', false)
          .eq('moved_on', false)
          .order('group_number')
          .order('created_at', { ascending: false }),
      ) as { place_id: string | null }[])
    : [];
  const visitIds = (visits as unknown as { id: string }[]).map((v) => v.id);
  const placeIds = [...new Set(visits.flatMap((v) => (v.place_id ? [v.place_id] : [])))];
  const waiting = open
    ? (must(await db.from('waiting_encounters').select('*').eq('campaign_id', c).eq('expedition_id', open.id).eq('state', 'waiting').eq('undone', false).order('created_at', { ascending: false })) as { check_result_id: string | null; place_id: string | null }[])
    : [];
  const hitIds = waiting.flatMap((w) => (w.check_result_id ? [w.check_result_id] : []));
  const metIds = waiting.flatMap((w) => (!w.check_result_id && w.place_id ? [w.place_id] : []));
  const lines = must(await db.from('inventory_lines').select('*').eq('campaign_id', c)) as { item_data: Record<string, unknown> | null }[];
  const members = must(await db.from('members').select('user_id, base_role, profiles!members_user_id_fkey(display_name)').eq('campaign_id', c)) as unknown as {
    user_id: string;
    base_role: string;
    profiles: { display_name: string | null } | null;
  }[];
  const whoWent = newest[0]?.who_went ?? [];
  return {
    status_secrets: must(await db.from('status_secrets').select('*').eq('campaign_id', c)),
    clock_moves: { expedition: started.length > 0, move: moves.some((m) => !reverted.some((r) => r.reverts_event_id === m.id)) },
    group_places: visits,
    places_here: placeIds.length ? must(await db.from('places').select(PLACE_COLUMNS).in('id', placeIds)) : [],
    // loadGroupPlaces and loadMeeting (placePlay.ts; #2300).
    place_notes: placeIds.length ? must(await db.from('place_notes').select('id, traps, puzzles, encounters, treasure, doors, version').in('id', placeIds)) : [],
    // Without position and created_at: the part comes in their order, which gmPlaces.scenario.ts checks.
    place_pieces: placeIds.length
      ? must(
          await db
            .from('place_pieces')
            .select('id, place_id, kind, body, lead, gm_value, gm_trigger, gm_stat_line, version, asset_id')
            .in('place_id', placeIds)
            .eq('undone', false),
        )
      : [],
    piece_shows: visitIds.length ? must(await db.from('piece_shows').select('group_place_id, piece_id, shown, shown_at').in('group_place_id', visitIds).eq('undone', false)) : [],
    groups_meeting: must(await db.rpc('groups_meeting', { campaign: c })),
    recent_places: must(await db.from('places').select(`${PLACE_COLUMNS}, updated_at`).eq('campaign_id', c).eq('undone', false).order('updated_at', { ascending: false }).limit(8)),
    expedition_places: must(await db.from('expedition_places').select('expedition_id, name, mode, created_at').eq('campaign_id', c).eq('undone', false).order('created_at', { ascending: false }).limit(50)),
    start_place: open ? (await db.from('expedition_places').select('name, mode').eq('expedition_id', open.id).eq('undone', false).maybeSingle()).data : null,
    rule_switches: must(await db.from('place_rule_switches').select('pack_id, entry_id, rule_id, which, value').eq('campaign_id', c).eq('undone', false).order('updated_at', { ascending: false }).order('id')),
    way_states: must(await db.from('way_states').select('pack_id, route_entry_id, state').eq('campaign_id', c).eq('undone', false)),
    // No read of today's: each trap's newest change that stands, but an armed one (#1796).
    trap_states: [
      ...new Map((must(await db.from('trap_changes').select('place_id, row_id, state').eq('campaign_id', c).eq('undone', false).order('created_at')) as { place_id: string; row_id: string; state: string }[]).map((t) => [`${t.place_id} ${t.row_id}`, t])).values(),
    ].filter((t) => t.state !== 'armed'),
    recharging: lines.filter((l) => !!l.item_data && typeof l.item_data.recharge === 'object' && l.item_data.recharge !== null && !Array.isArray(l.item_data.recharge)),
    table_pins: must(await db.rpc('table_pins_now', { campaign: c })),
    // A card for its group names nobody: the read leaves the column out (#2278), so it is what it was before the column.
    waiting_encounters: waiting.map((w) => Object.fromEntries(Object.entries(w).filter(([key, value]) => key !== 'who' || value !== null))),
    encounter_hits: hitIds.length ? must(await db.from('check_results').select('*').in('id', hitIds).eq('undone', false)) : [],
    met_places: metIds.length ? must(await db.from('places').select('id, name, pack_key').in('id', metIds)) : [],
    check_reveals: must(await db.from('check_reveals').select('*').eq('campaign_id', c).eq('taken_back', false).order('shown_at', { ascending: false })),
    undone_dismissals: (must(await db.from('check_dismissals').select('id, undone').eq('campaign_id', c)) as { id: string; undone: boolean }[]).filter((d) => d.undone).map((d) => d.id),
    weather_people: members.map((m) => ({ user_id: m.user_id, base_role: m.base_role, display_name: m.profiles?.display_name ?? null })),
    actor_classes: must(await db.from('actors').select('id, classes').eq('campaign_id', c)),
    who_went: whoWent.length
      ? must(
          await db
            .from('actors')
            .select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, classes, race_ref, hp_current, hp_max, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at')
            .in('id', whoWent),
        )
      : [],
    // The party is in no town here (#2246): the full part is townGmPage.scenario.ts's.
    town: { where: must(await db.rpc('town_whereabouts', { campaign: c })), here: [], shops: [], orders: [], rooms: [], arrival: null, encounters: [] },
  };
}

/** Each part in a stable order (the arrays sorted; the two single values as they are). */
function stable(parts: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    GM_PARTS.map((name) => {
      const value = parts[name];
      if (!ARRAYS.has(name)) return [name, value ?? null];
      if (name === 'undone_dismissals') return [name, [...((value ?? []) as string[])].sort()];
      return [name, sorted(value, KEY_OF[name] ?? 'id')];
    }),
  );
}

const insert = async (table: string, row: Record<string, unknown>, campaign = campaignId) => {
  const made = await world.admin.from(table).insert({ campaign_id: campaign, ...row }).select('id').single();
  if (made.error) throw new Error(`${table}: ${made.error.message}`);
  return made.data.id as string;
};

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  otherId = world.otherCampaignId;
  must(await world.admin.from('sessions').insert({ campaign_id: campaignId, number: 1 }).select('id'));
  tripId = (await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), startExpedition, { campaignId, mode: 'dungeon' }))).id;
  await insert('expedition_places', { expedition_id: tripId, name: 'The eel weir', mode: 'dungeon' });
  // A secret status, with its secret timer (the GM's alone). Statuses are put on by the GM (a trigger checks it).
  const secret = must(await world.gm.db.from('character_statuses').insert({ campaign_id: campaignId, actor_id: world.ashId, name: 'Marked by the eel-wife', secret: true }).select('id').single()).id as string;
  must(await world.admin.from('status_secrets').upsert({ id: secret, campaign_id: campaignId, ends_at: 3600, total_seconds: 3600 }).select('id'));
  // The party stands at a place; a second place named before.
  const weir = await insert('places', { name: 'Weir-keeper’s hut', region_id: 'reed-marsh' });
  await insert('places', { name: 'Heron stones' });
  const visit = await insert('group_places', { expedition_id: tripId, group_number: 1, place_id: weir });
  // The weir's words and eyes (#2300): the GM's notes, a piece shown, one hidden, one taken off; and an earlier visit,
  // moved on from, whose eye is not this visit's.
  await insert('place_notes', { id: weir, traps: HIDDEN_TRAP });
  const lamp = await insert('place_pieces', { place_id: weir, kind: 'description', body: 'A green lamp swings.', position: 1 });
  const oar = await insert('place_pieces', { place_id: weir, kind: 'clue', body: HIDDEN_PIECE, position: 2 });
  // A new piece always stands (its insert rule), so it is taken off after.
  const rope = await insert('place_pieces', { place_id: weir, kind: 'other', body: TAKEN_OFF, position: 3 });
  must(await world.admin.from('place_pieces').update({ undone: true }).eq('id', rope).select('id'));
  await insert('piece_shows', { group_place_id: visit, piece_id: lamp, group_number: 1 });
  earlierVisit = await insert('group_places', { expedition_id: tripId, group_number: 1, place_id: weir });
  must(await world.admin.from('group_places').update({ moved_on: true }).eq('id', earlierVisit).select('id'));
  await insert('piece_shows', { group_place_id: earlierVisit, piece_id: oar, group_number: 1 });
  // A campaign whose GM is somebody else.
  must(await world.admin.from('campaigns').insert({ name: 'The Heron Table', created_by: world.outsider.id }).select('id'));
  const theirs = must(await world.admin.from('campaigns').select('id').eq('created_by', world.outsider.id).single()).id as string;
  must(await world.admin.from('members').upsert({ campaign_id: theirs, user_id: world.outsider.id, base_role: 'gm' }, { onConflict: 'campaign_id,user_id' }).select('user_id'));
  theirCampaign = theirs;
  const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reed rules', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'eel-weir', name: 'Eel weir', data: { id: 'eel-weir', name: 'Eel weir' } }).select('id'));
  await insert('place_rule_switches', { pack_id: pack, entry_id: 'eel-weir', rule_id: 'night-check', which: 'eye', value: true });
  await insert('way_states', { pack_id: pack, route_entry_id: 'weir-to-stones', state: 'open' });
  // Traps (#1796): one disarmed once it sprang, one armed again, one whose last change was undone.
  for (const [row_id, state, undone] of [['net', 'sprung', false], ['net', 'disarmed', false], ['plank', 'disarmed', false], ['plank', 'armed', false], ['beam', 'sprung', true]] as const) {
    await insert('trap_changes', { place_id: weir, row_id, state, trap_name: 'The loose plank', undone });
  }
  // Two lines: one that recharges on a timer, one that does not.
  for (const [name, item_data] of [
    ['Heron-feather wand', { recharge: { every: 1, unit: 'day', amount: 1 } }],
    ['Coil of rope', {}],
  ] as const)
    await insert('inventory_lines', { actor_id: world.wrenId, name, category: 'gear', weight_coin: 1, stack: 1, qty: 1, how_got: 'found', item_data });
  await insert('table_pins', { table_id: 'reed-things' });
  // A hit, its waiting card, and the words the GM showed of it.
  const hit = await insert('check_results', { expedition_id: tripId, check_key: 'weir', name: 'Encounter check', outcome: 'hit' });
  await insert('waiting_encounters', { expedition_id: tripId, check_result_id: hit });
  await ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), showCheckWords, { campaignId, resultId: hit, words: REVEALED }));
  // A dismissal undone (its Undo), and one that stands.
  await ok(as(world.gm, dismissCheck, { campaignId, checkKey: 'check:mode:night', name: 'Night check' }));
  await ok(as(world.gm, undoChange, { campaignId, eventId: await latestEvent(campaignId, 'check.dismiss'), authorUserId: world.gm.id }));
  await ok(as(world.gm, dismissCheck, { campaignId, checkKey: 'check:mode:day', name: 'Day check' }));
  // The other campaign, between expeditions: one ended, with where it started and where its group last stood.
  const ended = await ok(as(world.gm, startExpedition, { campaignId: otherId, mode: 'wilderness' }));
  await insert('expedition_places', { expedition_id: ended.id, name: 'The ferry steps', mode: 'wilderness' }, otherId);
  const steps = await insert('places', { name: 'The ferry steps' }, otherId);
  await insert('group_places', { expedition_id: ended.id, group_number: 1, place_id: steps }, otherId);
  await ok(as(world.gm, endExpedition, { campaignId: otherId, expedition: ended }));
  // A move of the clock that stands here; there, one taken back (an Undo reverts it).
  await ok(as(world.gm, setTime, { campaignId, clock: await clockOf(campaignId), to: 600 }));
  await ok(as(world.gm, setTime, { campaignId: otherId, clock: await clockOf(otherId), to: 600 }));
  await ok(as(world.gm, undoChange, { campaignId: otherId, eventId: await latestEvent(otherId, 'time.set'), authorUserId: world.gm.id }));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the GM's Scene in one read (ST3a)", () => {
  // Purpose: under way, the GM gets, part by part, exactly what today's reads give him, and every GM part but the card
  // made at a place sends real rows.
  it("gives the GM, part by part, exactly today's reads, under way", async () => {
    const answer = await gmSceneOf(world.gm);
    expect(answer.role).toBe('gm');
    for (const name of [...SHARED_PARTS, ...GM_PARTS]) expect(Object.keys(answer.parts), name).toContain(name);
    expect(stable(answer.parts)).toEqual(stable(await todaysGmReads(world.gm, campaignId)));
    for (const name of GM_PARTS.filter((n) => ARRAYS.has(n) && !EMPTY_UNDER_WAY.has(n) && n !== 'who_went')) {
      expect([name, ((answer.parts[name] as unknown[]) ?? []).length > 0]).toEqual([name, true]);
    }
    expect(answer.parts.start_place).toEqual({ name: 'The eel weir', mode: 'dungeon' });
    expect(answer.parts.clock_moves).toEqual({ expedition: true, move: true });
    // The recharging line only, never the plain one; the undone dismissal only.
    expect(JSON.stringify(answer.parts.recharging)).toContain('Heron-feather wand');
    expect(JSON.stringify(answer.parts.recharging)).not.toContain('Coil of rope');
    expect((answer.parts.undone_dismissals as unknown[]).length).toBe(1);
    expect(JSON.stringify(answer.parts.check_reveals)).toContain(REVEALED);
  });

  // Purpose: between expeditions (the GM's other campaign), the GM gets today's reads too: no start place, the ended
  // expedition's last places and where it started.
  it("gives the GM today's reads between expeditions", async () => {
    const answer = await gmSceneOf(world.gm, otherId);
    expect(stable(answer.parts)).toEqual(stable(await todaysGmReads(world.gm, otherId)));
    expect(answer.parts.start_place).toBeNull();
    expect((answer.parts.group_places as unknown[]).length).toBe(1);
    expect(JSON.stringify(answer.parts.places_here)).toContain('The ferry steps');
    expect(JSON.stringify(answer.parts.expedition_places)).toContain('The ferry steps');
    expect(answer.parts.waiting_encounters).toEqual([]);
    // The clock's one move was taken back: only the ended expedition says it has moved.
    expect(answer.parts.clock_moves).toEqual({ expedition: true, move: false });
  });

  // Purpose: the parts the two Scenes share are exactly what the players' read gives the GM reading as himself, and the
  // tick and the campaign's columns are the same.
  it("shares its common parts with the players' read, for the GM", async () => {
    const mine = await gmSceneOf(world.gm);
    const players = (must(await world.gm.db.rpc('scene_for_players', { campaign: campaignId })) as Answer).parts;
    for (const name of SHARED_PARTS) {
      const keyed = name === 'party_group_members' || name === 'carrier_loads' ? 'actor_id' : 'id';
      expect(name === 'scene_time' ? mine.parts[name] : sorted(mine.parts[name], keyed), name).toEqual(name === 'scene_time' ? players[name] : sorted(players[name], keyed));
    }
    const tick = must(await world.gm.db.from('campaign_ticks').select('tick').eq('campaign_id', campaignId).is('user_id', null).maybeSingle()) as { tick: number };
    expect(mine.tick).toBe(tick.tick);
    expect(mine.campaign).toMatchObject({ mode: expect.any(String) });
  });

  // Purpose (hard rule 5): a player, and someone outside the campaign, get {"refused": true} and nothing else.
  it('refuses a player and an outsider, and sends them nothing', async () => {
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect(await gmSceneOf(person), person.email).toEqual({ refused: true });
    }
  });

  // Purpose (#2300, hard rule 5): the words and the eyes of the place the party stands at are in the GM's answer; a
  // player, somebody outside, and the GM of another campaign get the refusal and none of them.
  it("sends the place's words and eyes to its own GM, and to no other GM and no player", async () => {
    const sent = JSON.stringify((await gmSceneOf(world.gm)).parts);
    for (const words of [HIDDEN_TRAP, HIDDEN_PIECE]) expect(sent).toContain(words);
    // A piece taken off, and an eye of an earlier visit, are not sent to the GM either.
    expect(sent).not.toContain(TAKEN_OFF);
    expect(sent).not.toContain(earlierVisit);
    // The outsider is a GM, of a campaign of their own.
    expect((await gmSceneOf(world.outsider, theirCampaign)).role).toBe('gm');
    for (const person of [world.playerA, world.playerB, world.outsider]) expect(await gmSceneOf(person), person.email).toEqual({ refused: true });
    expect(await gmSceneOf(world.gm, theirCampaign)).toEqual({ refused: true });
  });

  // Purpose (#2300, hard rule 5): the place's parts read past the tables' own rules, so each asks for the GM itself:
  // called straight in the database as a player, or as another campaign's GM, each gives an empty list.
  it("gives an empty list from each of the place's parts to anyone but the campaign's GM", () => {
    const asked = (person: Person) =>
      JSON.parse(
        runSql(
          sqlTarget(),
          `with me as materialized (select set_config('request.jwt.claims', '{"sub":"${person.id}","role":"authenticated"}', true) as claims)
           select ${PLACE_PARTS.map((part) => `jsonb_array_length((select private.gm_scene_part_${part}('${campaignId}') where me.claims is not null)) as ${part}`).join(', ')} from me`,
        ),
      ) as Record<string, number>[];
    expect(asked(world.gm)).toEqual([{ place_notes: 1, place_pieces: 2, piece_shows: 1, groups_meeting: 1 }]);
    for (const person of [world.playerA, world.outsider]) expect(asked(person), person.email).toEqual([{ place_notes: 0, place_pieces: 0, piece_shows: 0, groups_meeting: 0 }]);
  });

  // Purpose: the time of the read with seven callers at once is printed (the speed budgets are ST1's).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const times = await Promise.all(
      Array.from({ length: 7 }, async () => {
        const started = performance.now();
        expect((await gmSceneOf(world.gm)).parts.scene_time).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`scene_for_gm: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});
