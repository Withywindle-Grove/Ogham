// Move on's wiring, its data and rules (piece 5b-0; dec-4 pieces b and d; pt-f2, pt-f3): the ways from here, what
// players know of each far end, each way's time in turns, the split party's refusal, and the GM's read through the
// stand-in database. Invented places, links and people only.
import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import type { Barrier, Route } from '../library/routes.ts';
import { loadWaysOn } from '../library/waysOn.ts';
import { timeUnits } from './clock.ts';
import { FALLBACK_MODES, pointToPoint } from './modes.ts';
import { areaSections, destinationsOf, PLAYERS_READ_WORDS, wayMoveOf } from './moveOnRows.ts';
import { loadReadablePlaceEntry } from './placePlay.ts';
import { farEntryOf, loadMoveOnChecked } from './moveOnOpen.ts';
import { loadMoveOn, moveBlocked, openRoutes, moveTime, shownOf, SPLIT_PARTY_WORDS, stepUnitHere, stepUnitOfWays, waysFrom, type MoveOnRead } from './moveOnWays.ts';

const route = (id: string, from: string, to: string, extra: Partial<Route> = {}): Route => ({ id, from, to, hidden: false, oneWay: false, ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }], ...extra });
const plain = (r: Route) => ({ route: r, barrier: null as Barrier | null });

describe('the ways from here', () => {
  // Purpose: a link from here leads to its far end, a link to here leads back to its start, and a one-way link to here
  // is not a way on (pt-f3).
  it('lists a link from either end, a one-way link only from its start', () => {
    const ways = waysFrom([plain(route('a', 'jetty', 'islet')), plain(route('b', 'cave', 'jetty')), plain(route('c', 'sluice', 'jetty', { oneWay: true })), plain(route('d', 'islet', 'cave'))], 'jetty');
    expect(ways.map((w) => [w.route.id, w.farEnd])).toEqual([
      ['a', 'islet'],
      ['b', 'cave'],
    ]);
  });

  // Purpose: a link that gives no time has no way to tap, and a link from a place to itself goes nowhere: neither is listed.
  it('leaves out a link with no time and a link to itself', () => {
    expect(waysFrom([plain(route('a', 'jetty', 'islet', { ways: [] })), plain(route('b', 'jetty', 'jetty'))], 'jetty')).toEqual([]);
  });

  // Purpose: the GM's line under a destination says "hidden" for a hidden link whatever was shown, else whether a piece
  // of the far end has been shown to the players.
  it('marks a hidden link hidden, else shown or not yet shown', () => {
    expect(shownOf(true, true)).toBe('hidden');
    expect(shownOf(false, true)).toBe('shown');
    expect(shownOf(false, false)).toBe('unshown');
  });
});

// Point to point (plan scene-point-to-point, piece B8; p2p-6, ruled 2026-11-18): one step is one unit of the ways
// leaving the party's place.
describe('the unit of a step in point to point (p2p-6)', () => {
  const way = (by: string, value: number, unit: string) => ({ by, name: by, value, unit });

  // Purpose: where every way leaving the place is timed in the same unit, that unit is the step's, however many ways
  // and links there are and whatever their amounts.
  it('is the unit the place’s ways share', () => {
    expect(stepUnitOfWays([way('row', 1, 'turn'), way('swim', 3, 'turn')])).toBe('turn');
    expect(stepUnitOfWays([way('sail', 2, 'hour'), way('ride', 5, 'Hour ')])).toBe('hour');
    const links = waysFrom([plain(route('a', 'jetty', 'islet', { ways: [way('sail', 1, 'day')] })), plain(route('b', 'cave', 'jetty', { ways: [way('ride', 2, 'day'), way('walk', 4, 'day')] }))], 'jetty');
    expect(stepUnitHere({ ways: links })).toBe('day');
  });

  // Purpose: where the place's ways are timed in different units, or it has no way on at all, the step is the
  // campaign's turn, the unit Move on counts every way in (not ruled: the builder's stand-in until it is).
  it('is a turn where the ways disagree or there are none', () => {
    expect(stepUnitOfWays([way('row', 1, 'turn'), way('walk', 1, 'hour')])).toBe('turn');
    expect(stepUnitOfWays([way('sail', 1, 'day'), way('walk', 6, 'hour')])).toBe('turn');
    expect(stepUnitOfWays([])).toBe('turn');
    expect(stepUnitHere({ ways: [] })).toBe('turn');
  });

  // Purpose (EB8): a way not open yet stands on the GM's list but can't be taken, so its unit has no say in the step's,
  // as the players' own read, which never has it, reads the step.
  it('leaves out a way not open yet', () => {
    const [open, shut] = waysFrom([plain(route('a', 'jetty', 'islet', { ways: [way('sail', 1, 'day')] })), plain(route('b', 'jetty', 'crypt', { ways: [way('climb', 2, 'turn')] }))], 'jetty');
    expect(stepUnitHere({ ways: [open!, { ...shut!, closed: true }] })).toBe('day');
  });

  // Purpose: a way whose unit is blank says nothing about the unit: the other ways decide, and where every way's unit
  // is blank the step is a turn, as with no way at all.
  it('passes over a way with a blank unit', () => {
    expect(stepUnitOfWays([way('drift', 1, ''), way('sail', 2, 'hour')])).toBe('hour');
    expect(stepUnitOfWays([way('drift', 1, '   '), way('sail', 2, 'hour'), way('ride', 1, 'hour')])).toBe('hour');
    expect(stepUnitOfWays([way('drift', 1, ''), way('float', 4, '  ')])).toBe('turn');
  });

  // Purpose: the unit doesn't depend on how long a way takes: a way that takes no time (0) and a very long one (999)
  // give their unit like any other, and still disagree with a way timed in another unit.
  it('reads the unit whatever the way’s amount, 0 and 999 included', () => {
    expect(stepUnitOfWays([way('step', 0, 'hour')])).toBe('hour');
    expect(stepUnitOfWays([way('voyage', 999, 'day')])).toBe('day');
    expect(stepUnitOfWays([way('step', 0, 'hour'), way('voyage', 999, 'hour')])).toBe('hour');
    expect(stepUnitOfWays([way('step', 0, 'hour'), way('voyage', 999, 'day')])).toBe('turn');
    const links = waysFrom([plain(route('a', 'jetty', 'islet', { ways: [way('step', 0, 'day')] })), plain(route('b', 'jetty', 'cave', { ways: [way('voyage', 999, 'day')] }))], 'jetty');
    expect(stepUnitHere({ ways: links })).toBe('day');
  });

  // Purpose: the unit read from the ways is the unit of the mode's step, so Next turn moves the clock by it.
  it('makes point to point’s step', () => {
    const links = waysFrom([plain(route('a', 'jetty', 'islet', { ways: [way('sail', 2, 'hour')] }))], 'jetty');
    expect(pointToPoint(FALLBACK_MODES, stepUnitHere({ ways: links })).step).toEqual({ value: 1, unit: 'hour' });
  });
});

describe('a way’s time in the campaign’s turns', () => {
  const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24, turnsPerHour: 6 });

  // Purpose: a way counted in turns keeps its turns, and an obstacle's extra turns are added (the database takes the
  // move as whole turns and the same in seconds).
  it('adds an obstacle’s extra turns', () => {
    expect(moveTime({ value: 2, unit: 'turn' }, 2, units)).toEqual({ turns: 4, seconds: 2400 });
  });

  // Purpose: a way counted in hours becomes turns at the campaign's turn length (an hour is 6 ten-minute turns).
  it('turns an hour into turns', () => {
    expect(moveTime({ value: 1, unit: 'hour' }, 0, units)).toEqual({ turns: 6, seconds: 3600 });
  });

  // Purpose: a way that takes no time, or a time that isn't whole turns, is refused in words, never sent.
  it('refuses no time and part of a turn', () => {
    expect(moveTime({ value: 0, unit: 'turn' }, 0, units)).toEqual({ refusal: expect.stringMatching(/at least 1 turn/) });
    expect(moveTime({ value: 3, unit: 'round' }, 0, units)).toEqual({ refusal: expect.stringMatching(/whole number of turns/) });
  });
});

describe('rows under their Areas (sf-9; WT1)', () => {
  // Purpose (⚑ 8; WT1): rows of no Area first, then the first-named Area, the others in the order their first row comes,
  // the last-named last; each section keeps its rows' order; one section only has no heading.
  it('orders the sections and heads them only where there are two or more', () => {
    const rows = [
      { id: 'a', k: 'beach' },
      { id: 'b', k: null },
      { id: 'c', k: 'out' },
      { id: 'd', k: 'harbour' },
      { id: 'e', k: 'beach' },
    ];
    const sections = areaSections(rows, (r) => r.k, { first: 'harbour', last: 'out' });
    expect(sections.map((s) => [s.heading, s.rows.map((r) => r.id).join('')])).toEqual([
      [null, 'b'],
      ['harbour', 'd'],
      ['beach', 'ae'],
      ['out', 'c'],
    ]);
    expect(areaSections([{ k: 'harbour' }, { k: 'harbour' }], (r) => r.k).map((s) => s.heading)).toEqual([null]);
  });
});

describe('a split party', () => {
  // Purpose: while the party is in two groups, Move on gives the ruled refusal (pt-f3 point 3) for its pop-up; one
  // group moves.
  it('is refused with the ruled words; one group goes', () => {
    expect(moveBlocked(2)).toBe(SPLIT_PARTY_WORDS);
    expect(SPLIT_PARTY_WORDS).toBe('Join the party up first: for now a move between linked places takes the whole party.');
    expect(moveBlocked(1)).toBeNull();
  });
});

/**
 * The database as a slow network answers it (FB-3, #1369): every request waits the same time, so a chain of requests
 * each sent after the one before answered shows as its round trips in a row. `depth()` is the longest such chain since
 * the last `reset()` (the speed kit's chain depth, `chainDepth` in scripts/perf-count.mjs); `count()` the requests sent.
 */
function rounds(db: Db) {
  let deepestAnswered = 0;
  let deepest = 0;
  let sent = 0;
  const later = <T,>(depth: number, answer: PromiseLike<T>): Promise<T> =>
    Promise.resolve(answer).then((value) => new Promise<T>((done) => setTimeout(() => {
      deepestAnswered = Math.max(deepestAnswered, depth);
      done(value);
    }, 2)));
  const start = () => {
    sent += 1;
    const depth = deepestAnswered + 1;
    deepest = Math.max(deepest, depth);
    return depth;
  };
  type Query = Record<string | symbol, unknown> & PromiseLike<unknown>;
  const wrap = (query: Query): Query => {
    const proxy: Query = new Proxy(query, {
      get(target, prop) {
        if (prop === 'then') return (done: (value: unknown) => unknown, fail?: (reason: unknown) => unknown) => later(start(), target).then(done, fail);
        const value = target[prop];
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          const out: unknown = (value as (...a: unknown[]) => unknown).apply(target, args);
          return out === target ? proxy : out && typeof out === 'object' && 'then' in out ? wrap(out as Query) : out;
        };
      },
    });
    return proxy;
  };
  const slow = new Proxy(db, {
    get: (target, prop) => {
      if (prop === 'from') return (table: string) => wrap(target.from(table as never) as unknown as Query);
      if (prop === 'rpc') return (...args: unknown[]) => wrap((target.rpc as (...a: unknown[]) => unknown)(...args) as Query);
      return Reflect.get(target, prop);
    },
  });
  return {
    db: slow,
    depth: () => deepest,
    count: () => sent,
    reset: () => {
      [deepestAnswered, deepest, sent] = [0, 0, 0];
    },
  };
}

/**
 * The database as a real one answers: a read with no range returns at most `max` rows (Supabase's max_rows), so a
 * reader that doesn't page loses the rest. A range asks for its own page and is answered whole.
 */
function capped(db: Db, max = 1000): Db {
  type Query = Record<string | symbol, unknown> & PromiseLike<{ data: unknown; error: unknown }>;
  const wrap = (query: Query): Query => {
    let ranged = false;
    const proxy: Query = new Proxy(query, {
      get(target, prop) {
        if (prop === 'then') {
          return (done: (value: unknown) => unknown, fail?: (reason: unknown) => unknown) =>
            target.then((r) => done(ranged || !Array.isArray(r.data) ? r : { ...r, data: r.data.slice(0, max) }), fail);
        }
        const value = target[prop];
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (prop === 'range') ranged = true;
          const out: unknown = (value as (...a: unknown[]) => unknown).apply(target, args);
          return out === target ? proxy : out;
        };
      },
    });
    return proxy;
  };
  return new Proxy(db, { get: (target, prop) => (prop === 'from' ? (table: string) => wrap(target.from(table as never) as unknown as Query) : Reflect.get(target, prop)) });
}

/** A campaign at the Jetty of an invented adventure pack, its links, and a GM (Priya) and a player (Sam). */
async function mere({ jettyShown = true }: { jettyShown?: boolean } = {}) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.tables.packs.push({ id: 'pack-mere', owner_user_id: gm, campaign_id: null, name: 'Mere Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-14T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-mere', campaign_id: campaign, pack_id: 'pack-mere', pack_name: 'Mere Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-mere', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('location', 'jetty', 'The Jetty', { key: '1' });
  entry('location', 'islet', 'The Islet', { key: '2' });
  entry('location', 'cave', 'The Sea Cave', { key: '3' });
  entry('location', 'weir', 'The Weir', { key: '4', encounterCheck: { name: 'Eel check', chance: { die: 'd6', on: [1, 2] } } });
  entry('location', 'tower', 'The Tower', { key: '5' });
  entry('route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }] });
  entry('route', 'cave-jetty', 'cave-jetty', { from: 'cave', to: 'jetty', travel: { value: 2, unit: 'turn' }, barrier: { name: 'the weir’s gap', extraTurns: 2, needsApproval: true, through: 'weir', note: 'Only at slack water.' } });
  entry('route', 'jetty-tower', 'jetty-tower', { from: 'jetty', to: 'tower', hidden: true, travel: { value: 1, unit: 'turn' } });
  entry('route', 'tower-jetty-back', 'tower-jetty-back', { from: 'islet', to: 'jetty', oneWay: true, travel: { value: 1, unit: 'turn' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  const place = (id: string, entryId: string, name: string) =>
    world.tables.places.push({
      id, campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
    });
  place('place-jetty', 'jetty', 'The Jetty');
  place('place-islet', 'islet', 'The Islet');
  const visit = (id: string, placeId: string, group: number, movedOn = false) =>
    world.tables.group_places.push({ id, campaign_id: campaign, expedition_id: expedition, group_number: group, place_id: placeId, shown: true, created_at: `2026-11-14T00:0${world.tables.group_places.length}:00Z`, undone: false, moved_on: movedOn });
  // The party was at the Islet, where a piece was shown, and is at the Jetty now.
  visit('visit-islet', 'place-islet', 1, true);
  world.tables.place_pieces.push({ id: 'piece-islet', place_id: 'place-islet', campaign_id: campaign, kind: 'description', body: 'Reeds and a cold firepit.', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', version: 1, undone: false, created_at: '2026-11-14T00:00:00Z', asset_id: null });
  world.tables.piece_shows.push({ id: 'show-islet', campaign_id: campaign, group_place_id: 'visit-islet', piece_id: 'piece-islet', shown: true, shown_at: '2026-11-14T00:00:00Z', undone: false });
  visit('visit-jetty', 'place-jetty', 1);
  // Something of the Jetty has been shown to the party here (mc-28b: without it, players get no ways at all).
  if (jettyShown) {
    world.tables.place_pieces.push({ id: 'piece-jetty', place_id: 'place-jetty', campaign_id: campaign, kind: 'description', body: 'Tarred posts and a bell.', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', version: 1, undone: false, created_at: '2026-11-14T00:00:00Z', asset_id: null });
    world.tables.piece_shows.push({ id: 'show-jetty', campaign_id: campaign, group_place_id: 'visit-jetty', piece_id: 'piece-jetty', shown: true, shown_at: '2026-11-14T00:00:00Z', undone: false });
  }
  return { world, gm, sam, campaign, expedition, visit };
}

describe('the GM’s read', () => {
  // Purpose: the GM reads the ways from where the party is, each far end with its name and number, whether the
  // campaign has made it and whether it was shown; a hidden link is marked and a one-way link to here is left out.
  it('reads the ways on, their far ends and what players know', async () => {
    const t = await mere();
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.here).toEqual({ placeId: 'place-jetty', packId: 'pack-mere', entryId: 'jetty', name: 'The Jetty' });
    expect(read.groups).toBe(1);
    const rows = destinationsOf(read);
    expect(rows.map((r) => [r.number, r.name, r.shown])).toEqual([
      ['2', 'The Islet', 'shown'],
      ['3', 'The Sea Cave', 'unshown'],
      ['5', 'The Tower', 'hidden'],
    ]);
    expect(rows[0]!.ways.map((w) => [w.word, w.time])).toEqual([
      ['Rowing', '1 turn'],
      ['Swimming', '3 turns'],
    ]);
    // A link that names no way says Move on its button; its obstacle is the row's warning.
    expect(rows[1]!.ways.map((w) => w.word)).toEqual(['Move']);
    expect(rows[1]!.obstacle).toBe('An obstacle, the weir’s gap: 2 turns more; you decide.');
    // Not made yet: the move makes it from the pack first.
    expect(read.farEnds.get('cave')!.placeId).toBeNull();
    expect(read.farEnds.get('islet')!.placeId).toBe('place-islet');
  });

  // Purpose (F5, G-229; #311): a route that opens after a visit is not offered until a group of the campaign has been
  // at that place (a visit not undone), and is offered after.
  it('offers a route that opens after a visit only once that place has been visited', async () => {
    const t = await mere();
    t.world.tables.library_entries.push({ id: 'entry-route-jetty-loft', pack_id: 'pack-mere', kind: 'route', pack_entry_id: 'jetty-loft', name: 'jetty-loft', data: { id: 'jetty-loft', from: 'jetty', to: 'loft', opensAfter: 'cave', travel: { value: 1, unit: 'turn' } } });
    t.world.tables.library_entries.push({ id: 'entry-location-loft', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'loft', name: 'The Net Loft', data: { id: 'loft', name: 'The Net Loft', key: '6' } });
    const farEnds = async () => [...((await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead).ways.map((w) => w.farEnd)];
    expect(await farEnds()).not.toContain('loft');
    // A visit to the cave that was undone does not count.
    const placeRow = { ...t.world.tables.places.find((p) => p.id === 'place-islet')!, id: 'place-cave', pack_entry_id: 'cave', name: 'The Sea Cave' };
    t.world.tables.places.push(placeRow);
    t.world.tables.group_places.push({ id: 'visit-cave-undone', campaign_id: t.campaign, expedition_id: t.expedition, group_number: 1, place_id: 'place-cave', shown: true, created_at: '2026-11-13T00:00:00Z', undone: true, moved_on: true });
    expect(await farEnds()).not.toContain('loft');
    t.world.tables.group_places.push({ id: 'visit-cave', campaign_id: t.campaign, expedition_id: t.expedition, group_number: 1, place_id: 'place-cave', shown: true, created_at: '2026-11-13T00:00:00Z', undone: false, moved_on: true });
    expect(await farEnds()).toContain('loft');
  });

  // Purpose (R3 of spec A's review): a campaign with more visits than one read returns (the database's 1000 rows) still
  // opens a route whose place was visited last: the read starts from the places routes wait for, not every visit.
  it('opens a route after a visit even past the 1000-row cap of one read', async () => {
    const t = await mere();
    const cavePlace = { ...t.world.tables.places.find((p) => p.id === 'place-islet')!, id: 'place-cave', pack_entry_id: 'cave', name: 'The Sea Cave' };
    t.world.tables.places.push(cavePlace);
    for (let i = 0; i < 1001; i += 1) t.visit(`visit-a-${String(i).padStart(4, '0')}`, 'place-islet', 1, true);
    t.visit('visit-z-cave', 'place-cave', 1, true);
    const route: Route = { id: 'jetty-loft', from: 'jetty', to: 'loft', hidden: false, oneWay: false, ways: [{ by: '', name: '', value: 1, unit: 'turn' }], opensAfter: 'cave' };
    const closed: Route = { ...route, id: 'jetty-attic', opensAfter: 'tower' };
    const open = await openRoutes(capped(t.world.db as unknown as Db), t.campaign, 'pack-mere', [{ route }, { route: closed }], new Map());
    expect(open?.map((r) => r.route.id)).toEqual(['jetty-loft']);
  });

  // Purpose (EB1, #798): a way that waits for the GM to open it (`onlyAfter`) is not among the GM's open routes, with or
  // without another route waiting for a visit; the routes beside it are as built.
  it('keeps a way that waits for the GM closed', async () => {
    const t = await mere();
    const plain: Route = { id: 'jetty-loft', from: 'jetty', to: 'loft', hidden: false, oneWay: false, ways: [{ by: '', name: '', value: 1, unit: 'turn' }] };
    const waits: Route = { ...plain, id: 'jetty-crypt', to: 'crypt', onlyAfter: { note: 'Once the bell is rung.' } };
    const visit: Route = { ...plain, id: 'jetty-attic', opensAfter: 'islet' };
    const db = t.world.db as unknown as Db;
    expect((await openRoutes(db, t.campaign, 'pack-mere', [{ route: plain }, { route: waits }], new Map()))?.map((r) => r.route.id)).toEqual(['jetty-loft']);
    expect((await openRoutes(db, t.campaign, 'pack-mere', [{ route: waits }, { route: visit }], new Map()))?.map((r) => r.route.id)).not.toContain('jetty-crypt');
  });

  // Purpose (EB8, elb-7 A): once the GM has opened that way in this campaign it is open for every reader of the GM's,
  // the way out's included (which reads the opened ways itself); an opening undone, or one in another campaign or pack,
  // keeps it closed.
  it('opens a way that waits for the GM once the GM opened it in this campaign', async () => {
    const t = await mere();
    const waits: Route = { id: 'jetty-crypt', from: 'jetty', to: 'crypt', hidden: false, oneWay: false, ways: [{ by: '', name: '', value: 1, unit: 'turn' }], onlyAfter: { note: 'Once the bell is rung.' } };
    const db = t.world.db as unknown as Db;
    const state = (id: string, extra: Record<string, unknown>) => t.world.tables.way_states.push({ id, campaign_id: t.campaign, pack_id: 'pack-mere', route_entry_id: 'jetty-crypt', state: 'opened', label: null, undone: false, ...extra });
    state('ws-undone', { undone: true });
    state('ws-other-pack', { pack_id: 'pack-other' });
    state('ws-other-campaign', { campaign_id: 'campaign-other' });
    state('ws-lock', { state: 'open' });
    expect(await openRoutes(db, t.campaign, 'pack-mere', [{ route: waits }], new Map())).toEqual([]);
    state('ws-opened', {});
    expect((await openRoutes(db, t.campaign, 'pack-mere', [{ route: waits }], new Map()))?.map((r) => r.route.id)).toEqual(['jetty-crypt']);
  });

  // Purpose (Q1, F1 a): the GM's "Where to?" rows are in the Locations' order: a far end with no map number first, in
  // the pack's order of its links, then by number as numbers (0 before 2, 2 before 10).
  it('orders the GM’s rows by map number, those with none first', async () => {
    const t = await mere();
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    read.farEnds.get('islet')!.number = '10';
    read.farEnds.get('cave')!.number = null;
    read.farEnds.get('tower')!.number = '0';
    expect(destinationsOf(read).map((r) => [r.number, r.name])).toEqual([
      [null, 'The Sea Cave'],
      ['0', 'The Tower'],
      ['10', 'The Islet'],
    ]);
  });

  // Purpose (B16; pf-25): each way's button is given the way's short id, which its picture is read from, and the icon
  // the pack names where it names one; a link that names no way has no id and no icon.
  it('passes each way’s short id, and the icon its pack names, to its button', async () => {
    const t = await mere();
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(destinationsOf(read)[0]!.ways.map((w) => [w.by, 'icon' in w])).toEqual([['row', false], ['swim', false]]);
    expect(destinationsOf(read)[1]!.ways.map((w) => [w.by, 'icon' in w])).toEqual([['', false]]);
    read.ways.find((w) => w.farEnd === 'islet')!.route.ways[1]!.icon = 'water-splash';
    expect(destinationsOf(read)[0]!.ways.map((w) => [w.by, w.icon])).toEqual([['row', undefined], ['swim', 'water-splash']]);
  });

  // Purpose: a way's step says how long with the obstacle, and the check after it with the chance of the place the
  // crossing passes, which has its own check (frame 13). Its title is the way's word and where to, numbered as the map's
  // key has it ("Row to 1. The Jetty", page 24 WY1a), so there is no Where line; a link that names no way says Move.
  it('words a way’s step, the passing place’s chance in its Then line', async () => {
    const t = await mere();
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    const key = destinationsOf(read)[1]!.ways[0]!.key;
    const move = wayMoveOf(read, 'cave', key, { name: 'Lurkers', chance: { die: 'd6', on: [1] } });
    expect(move.title).toBe('Move to 3. The Sea Cave');
    expect('where' in move).toBe(false);
    expect(wayMoveOf(read, 'islet', destinationsOf(read)[0]!.ways[0]!.key, null).title).toBe('Rowing to 2. The Islet');
    expect(move.takes).toBe('2 turns, and 2 more for the obstacle: 4 turns.');
    expect(move.then).toBe('Lurkers, with the Weir’s chance: 2 in 6.');
    expect(move.obstacle).toEqual({ name: 'the weir’s gap', extra: '2 turns more.', note: 'Only at slack water.', needsApproval: true });
  });

  // Purpose (B10; p2p-22, p2p-31): the read says whether the pack marks the place the party is at a way out, so Move
  // on's list ends with End expedition only there; only a plain true on that Location counts.
  it('reads the way-out mark on the place the party is at', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    expect(((await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead).wayOut).toBe(false);
    const jetty = t.world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty')!;
    jetty.data = { ...(jetty.data as Record<string, unknown>), wayOut: 'yes' };
    expect(((await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead).wayOut).toBe(false);
    jetty.data = { ...(jetty.data as Record<string, unknown>), wayOut: true };
    expect(((await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead).wayOut).toBe(true);
  });

  // Purpose: while nothing of the place the party is in has been shown, players get no ways at all (mc-28b), so no
  // GM row may say the players know a far end, even one shown on an earlier visit.
  it('says no far end is shown while nothing of here has been shown', async () => {
    const t = await mere({ jettyShown: false });
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(destinationsOf(read).map((r) => r.shown)).toEqual(['unshown', 'unshown', 'hidden']);
  });

  // Purpose (#805's ⚑ 1, ruled A, 9 Dec 2026): a hidden way that waits for the GM (`onlyAfter`) reads "hidden" while
  // closed; once the GM opens it the players are sent it, so the row no longer says hidden; its Undo makes it hidden again.
  it('stops calling an opened `onlyAfter` way hidden, as campaign_ways_on sends it', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    const tower = t.world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty-tower')!;
    tower.data = { ...(tower.data as Record<string, unknown>), onlyAfter: {} };
    const towerRow = async () => destinationsOf((await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead).find((r) => r.name === 'The Tower')!;
    expect((await towerRow()).shown).toBe('hidden');
    const opened = { id: 'state-tower', campaign_id: t.campaign, pack_id: 'pack-mere', route_entry_id: 'jetty-tower', state: 'opened', label: '5. The Tower', undone: false };
    t.world.tables.way_states.push(opened);
    expect((await towerRow()).shown).toBe('unshown');
    opened.undone = true;
    expect((await towerRow()).shown).toBe('hidden');
  });

  // Purpose: a piece shown during an expedition that was later undone doesn't count, as campaign_ways_on has it.
  it('doesn’t count a far end shown only in an undone expedition', async () => {
    const t = await mere();
    t.world.tables.expeditions.push({ ...t.world.tables.expeditions.find((x) => x.id === t.expedition)!, id: 'expedition-undone', undone: true });
    const islet = t.world.tables.group_places.find((g) => g.id === 'visit-islet')!;
    islet.expedition_id = 'expedition-undone';
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(destinationsOf(read)[0]!.shown).toBe('unshown');
  });

  // Purpose: the read counts the party's groups, so Move on knows the party is split before it sends anything. A group
  // counts while someone in play is in it: one that joined up again, or whose only member is out of play, keeps its last
  // visit open and is not counted (#2179); where the groups can't be read, there is no read.
  it('counts a split party’s groups, each with someone in it', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    const groups = async () => (await loadMoveOn(db, t.campaign, t.expedition))?.groups;
    const moss = t.world.addCharacter(t.campaign, 'Moss');
    await t.world.db.rpc('choose_party_group', { actor: moss });
    t.visit('visit-g2', 'place-islet', 2);
    expect(await groups()).toBe(2);
    expect(moveBlocked(2)).toBe(SPLIT_PARTY_WORDS);
    const row = t.world.tables.actors.find((a) => a.id === moss)!;
    row.status = 'dead';
    expect(await groups()).toBe(1);
    row.status = 'active';
    expect(await groups()).toBe(2);
    await t.world.db.rpc('join_party_groups', { campaign: t.campaign, from_group: 2, into_group: 1 });
    expect(t.world.tables.group_places.find((g) => g.id === 'visit-g2')).toMatchObject({ moved_on: false, undone: false });
    expect(await groups()).toBe(1);
    const real = db.from.bind(db);
    vi.spyOn(db, 'from').mockImplementation(((name: string) => (name === 'party_group_members' ? { select: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'offline' } }) }) } : real(name as never))) as never);
    expect(await groups()).toBeUndefined();
  });

  // Purpose (#2179): counting only the groups someone is in changes the count, not the rows: a far end that only a group
  // that has since joined up was shown still reads "Shown" to the GM.
  it('keeps "Shown" on what a group that has joined up again was shown', async () => {
    const t = await mere();
    const { tables } = t.world;
    const moss = t.world.addCharacter(t.campaign, 'Moss');
    await t.world.db.rpc('choose_party_group', { actor: moss });
    tables.places.push({ ...tables.places.find((p) => p.id === 'place-islet')!, id: 'place-cave', name: 'The Sea Cave', pack_entry_id: 'cave' });
    t.visit('visit-cave-g2', 'place-cave', 2, true);
    t.visit('visit-jetty-g2', 'place-jetty', 2);
    for (const visit of ['visit-cave-g2', 'visit-jetty-g2']) tables.piece_shows.push({ ...tables.piece_shows[0]!, id: `show-${visit}`, group_place_id: visit });
    const read = async () => (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    const split = await read();
    expect([split.groups, split.farEnds.get('cave')!.shown]).toEqual([2, true]);
    await t.world.db.rpc('join_party_groups', { campaign: t.campaign, from_group: 2, into_group: 1 });
    const joined = await read();
    expect([joined.groups, joined.farEnds.get('cave')!.shown]).toEqual([1, true]);
  });

  // Purpose (#2179): the party's own group, group 1, always counts, as the database's check has it: with nobody left in
  // play there and the others in Group 2, the move is still refused before it is sent.
  it('counts the party’s own group though nobody in play is in it', async () => {
    const t = await mere();
    const moss = t.world.addCharacter(t.campaign, 'Moss');
    await t.world.db.rpc('choose_party_group', { actor: moss });
    t.visit('visit-g2', 'place-jetty', 2);
    t.world.tables.actors.find((a) => a.name === 'Wren')!.status = 'dead';
    expect((await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition))!.groups).toBe(2);
  });

  // Purpose (sf-9, F22, finding 21; WT1 A): under a place not shown, the GM's row says what the party's players read,
  // from their own read: "3. Unexplored" in a pack with no Areas; nothing under a place shown or a hidden way.
  it('says under a place not shown what its players read', async () => {
    const t = await mere();
    const rows = destinationsOf((await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead);
    expect(rows.map((r) => [r.name, r.players, r.area])).toEqual([
      ['The Islet', null, null],
      ['The Sea Cave', '3. Unexplored', null],
      ['The Tower', null, null],
    ]);
  });

  // Purpose (sf-9; WT1 A, ⚑ 8, sf-19): where the ways lead into two Areas, the GM's rows stand under each Area's name,
  // the party's own first; a place in an Area the players have not been to reads "Unexplored, under “Elsewhere”", one
  // in theirs "4. Unexplored".
  it('heads the GM’s rows by Area, the party’s first, and says Elsewhere where the players read it', async () => {
    const t = await mere();
    const entries = t.world.tables.library_entries;
    const setParent = (id: string, parentId: string) => {
      const e = entries.find((x) => x.kind === 'location' && x.pack_entry_id === id)!;
      e.data = { ...(e.data as Record<string, unknown>), parentId };
    };
    entries.push({ id: 'entry-location-beach', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'beach', name: 'The Shingle Beach', data: { id: 'beach', name: 'The Shingle Beach', type: 'area' } });
    entries.push({ id: 'entry-location-harbour', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'harbour', name: 'The Drowned Harbour', data: { id: 'harbour', name: 'The Drowned Harbour', type: 'area' } });
    entries.push({ id: 'entry-route-jetty-weir', pack_id: 'pack-mere', kind: 'route', pack_entry_id: 'jetty-weir', name: 'jetty-weir', data: { id: 'jetty-weir', from: 'jetty', to: 'weir', travel: [{ by: 'walk', name: 'Walking', value: 2, unit: 'turn' }] } });
    for (const id of ['jetty', 'islet', 'weir', 'tower']) setParent(id, 'harbour');
    setParent('cave', 'beach');
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.hereArea).toBe('harbour');
    expect(destinationsOf(read).map((r) => [r.area, r.number, r.name, r.players])).toEqual([
      ['The Drowned Harbour', '2', 'The Islet', null],
      ['The Drowned Harbour', '4', 'The Weir', '4. Unexplored'],
      ['The Drowned Harbour', '5', 'The Tower', null],
      ['The Shingle Beach', '3', 'The Sea Cave', PLAYERS_READ_WORDS.elsewhere],
    ]);
    expect(PLAYERS_READ_WORDS.elsewhere).toBe('Unexplored, under “Elsewhere”');
    expect(PLAYERS_READ_WORDS.eye).toBe('Not shown yet. Players read:');
  });

  // Purpose (review nit 4): a far end whose parent the pack doesn't have gets no Area heading, never the parent's raw id.
  it('gives no heading for a parent the pack does not have', async () => {
    const t = await mere();
    const cave = t.world.tables.library_entries.find((x) => x.kind === 'location' && x.pack_entry_id === 'cave')!;
    cave.data = { ...(cave.data as Record<string, unknown>), parentId: 'gone-area' };
    const rows = destinationsOf((await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead);
    expect(rows.find((r) => r.name === 'The Sea Cave')?.area).toBeNull();
    expect(JSON.stringify(rows)).not.toContain('gone-area');
  });

  // Purpose (cs-22): when the players' own read fails, the GM's read still comes back, says that read failed, and its
  // lines go by the far end's number.
  it('says when the players’ read failed, and goes by the number', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    const real = db.rpc.bind(db);
    vi.spyOn(db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'campaign_ways_on' ? Promise.resolve({ data: null, error: { message: 'offline' } }) : real(name as never, args))) as never);
    const read = (await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.playersUnread).toBe(true);
    expect(destinationsOf(read).map((r) => r.players)).toEqual([null, '3. Unexplored', null]);
  });

  // Purpose: while the players have no ways (nothing of here shown yet), the GM's line says the far end by its number,
  // as they will read it in a known Area, and never fails the read.
  it('says a far end by its number while the players have no ways yet', async () => {
    const t = await mere({ jettyShown: false });
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.playersUnread).toBe(false);
    expect(destinationsOf(read).map((r) => r.players)).toEqual(['2. Unexplored', '3. Unexplored', null]);
  });

  // Purpose: a player's device gets no ways from this read: routes are the GM's (pt-f3), so the far ends and the
  // obstacle's note never reach it.
  it('gives a player nothing of the routes', async () => {
    const t = await mere();
    t.world.signInAs(t.sam);
    const read = await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition);
    expect(read === null || read.ways.length === 0).toBe(true);
    expect(JSON.stringify(read ?? {})).not.toMatch(/slack water|weir’s gap|The Tower/);
  });
});

describe('a place made before its entry was renamed (#315 part c)', () => {
  /** The pack after an Update that renames a location: the new id, the old one kept in `replaces`, routes naming the new (or still the old). */
  const rename = (t: Awaited<ReturnType<typeof mere>>, old: string, now: string, routesToo = true) => {
    const entry = t.world.tables.library_entries.find((e) => e.kind === 'location' && e.pack_entry_id === old)!;
    entry.pack_entry_id = now;
    entry.data = { ...(entry.data as Record<string, unknown>), id: now, replaces: [old] };
    if (!routesToo) return;
    for (const route of t.world.tables.library_entries.filter((e) => e.kind === 'route')) {
      const data = route.data as Record<string, unknown>;
      route.data = { ...data, ...(data.from === old ? { from: now } : {}), ...(data.to === old ? { to: now } : {}), ...(data.opensAfter === old ? { opensAfter: now } : {}) };
    }
  };

  // Purpose: after an Update renames the Jetty and the Islet, the GM's Move on at the Jetty (made under its old id) still
  // reads the ways leaving it, by the entry's new id, and knows the Islet's place made under its old id; nothing stored
  // changes.
  it('reads the ways on from the renamed entry and finds a far end made under its old id', async () => {
    const t = await mere();
    rename(t, 'jetty', 'jetty-landing');
    rename(t, 'islet', 'islet-camp');
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.here).toEqual({ placeId: 'place-jetty', packId: 'pack-mere', entryId: 'jetty-landing', name: 'The Jetty' });
    expect(destinationsOf(read).map((r) => [r.number, r.name, r.shown])).toEqual([
      ['2', 'The Islet', 'shown'],
      ['3', 'The Sea Cave', 'unshown'],
      ['5', 'The Tower', 'hidden'],
    ]);
    expect(read.farEnds.get('islet-camp')!.placeId).toBe('place-islet');
    expect(t.world.tables.places.map((p) => p.pack_entry_id)).toEqual(['jetty', 'islet']);
  });

  // Purpose (#905, arch2-7): a route that still names a renamed far end by its old id shows that far end by its name and
  // number, read from the renamed entry.
  it('names a far end a route still names by its old id', async () => {
    const t = await mere();
    rename(t, 'islet', 'islet-camp', false);
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(destinationsOf(read).find((r) => r.name === 'The Islet')?.number).toBe('2');
  });

  // Purpose: a route that opens after a visit to a renamed place opens on a visit to the place made under its old id.
  it('opens a route after a visit to a place made under the old id', async () => {
    const t = await mere();
    t.world.tables.library_entries.push({ id: 'entry-route-jetty-loft', pack_id: 'pack-mere', kind: 'route', pack_entry_id: 'jetty-loft', name: 'jetty-loft', data: { id: 'jetty-loft', from: 'jetty', to: 'loft', opensAfter: 'islet', travel: { value: 1, unit: 'turn' } } });
    t.world.tables.library_entries.push({ id: 'entry-location-loft', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'loft', name: 'The Net Loft', data: { id: 'loft', name: 'The Net Loft', key: '6' } });
    rename(t, 'islet', 'islet-camp');
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    expect(read.ways.map((w) => w.farEnd)).toContain('loft');
  });

  // Where the pack's routes still name a renamed place by its old id (#546): the GM's Move on lists the ways the players'
  // own read (`campaign_ways_on`) sends, but the hidden ones, which are the GM's alone.
  const loft = (t: Awaited<ReturnType<typeof mere>>, opensAfter: string) => {
    t.world.tables.library_entries.push({ id: 'entry-route-jetty-loft', pack_id: 'pack-mere', kind: 'route', pack_entry_id: 'jetty-loft', name: 'jetty-loft', data: { id: 'jetty-loft', from: 'jetty', to: 'loft', opensAfter, travel: { value: 1, unit: 'turn' } } });
    t.world.tables.library_entries.push({ id: 'entry-location-loft', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'loft', name: 'The Net Loft', data: { id: 'loft', name: 'The Net Loft', key: '6' } });
  };
  /** The GM's read, and the ways (by route) the GM and the players are given, the GM's hidden ones left out. */
  const bothRead = async (t: Awaited<ReturnType<typeof mere>>) => {
    const read = (await loadMoveOn(t.world.db as unknown as Db, t.campaign, t.expedition)) as MoveOnRead;
    const sent = (await t.world.db.rpc('campaign_ways_on', { campaign: t.campaign })).data as { route_id: string }[];
    return { read, gm: read.ways.filter((w) => !w.route.hidden).map((w) => w.route.id).sort(), players: sent.map((r) => r.route_id.replace('entry-route-', '')).sort() };
  };

  // Purpose (#546): a way whose `opensAfter` names an old id opens for the GM once the place is visited under its new id,
  // and stays shut before that visit.
  it('opens a way that waits for an old id once the place is visited under its new id', async () => {
    const t = await mere();
    loft(t, 'cave');
    rename(t, 'cave', 'tide-cave', false);
    const before = await bothRead(t);
    expect(before.gm).not.toContain('jetty-loft');
    expect(before.gm).toEqual(before.players);
    t.world.tables.places.push({ ...t.world.tables.places.find((p) => p.id === 'place-islet')!, id: 'place-cave', pack_entry_id: 'tide-cave', name: 'The Sea Cave' });
    t.visit('visit-cave', 'place-cave', 1, true);
    const after = await bothRead(t);
    expect(after.gm).toContain('jetty-loft');
    expect(after.gm).toEqual(after.players);
  });

  // Purpose: an old id still one of the pack's places, or claimed by two, is no rename: a visit to the place that lists it
  // opens nothing that waits for the old id.
  it.each([
    ['still in the pack', { id: 'cave-mouth' }],
    ['claimed by two places', { id: 'cave-pool', replaces: ['cave-mouth'] }],
  ])('keeps a way shut that waits for an old id %s', async (_, other) => {
    const t = await mere();
    loft(t, 'cave-mouth');
    const islet = t.world.tables.library_entries.find((e) => e.pack_entry_id === 'islet')!;
    islet.data = { ...(islet.data as Record<string, unknown>), replaces: ['cave-mouth'] };
    expect((await bothRead(t)).gm).toContain('jetty-loft');
    t.world.tables.library_entries.push({ id: `entry-location-${other.id}`, pack_id: 'pack-mere', kind: 'location', pack_entry_id: other.id, name: 'The Cave Mouth', data: { name: 'The Cave Mouth', ...other } });
    const ways = await bothRead(t);
    expect(ways.gm).not.toContain('jetty-loft');
    expect(ways.gm).toEqual(ways.players);
  });

  // Purpose: a way that leads to a place by its old id is listed under that place, with its name, its number and the
  // place the campaign made, never as the old id.
  it('names a far end the route gives by its old id', async () => {
    const t = await mere();
    rename(t, 'islet', 'islet-camp', false);
    const { read, gm, players } = await bothRead(t);
    expect(destinationsOf(read).map((r) => [r.number, r.name, r.shown])).toEqual([
      ['2', 'The Islet', 'shown'],
      ['3', 'The Sea Cave', 'unshown'],
      ['5', 'The Tower', 'hidden'],
    ]);
    expect(read.farEnds.get('islet-camp')!.placeId).toBe('place-islet');
    expect(gm).toEqual(players);
  });

  // Purpose: at a place made under its old id, the ways whose routes start from (or lead back to) that old id are listed.
  // At one first made under its new id they are not, as the players' own read has it.
  it('lists the ways that leave the place by the id it was made with', async () => {
    const t = await mere();
    rename(t, 'jetty', 'jetty-landing', false);
    const made = await bothRead(t);
    expect(made.gm).toEqual(['cave-jetty', 'jetty-islet']);
    expect(made.gm).toEqual(made.players);
    t.world.tables.places.find((p) => p.id === 'place-jetty')!.pack_entry_id = 'jetty-landing';
    const later = await bothRead(t);
    expect(later.gm).toEqual([]);
    expect(later.players).toEqual([]);
  });
});

describe('a hidden way the GM shows (DT3, way.reveal; #949)', () => {
  // Purpose (stories 34, 36, 37): a hidden route never reaches a player's Move on until the GM shows it; once shown it
  // does, and the GM's own row no longer marks it hidden; hidden again, it is gone from the players' read once more.
  it('reaches the players’ Move on only while the GM shows it', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    const playersSee = async () => {
      t.world.signInAs(t.sam);
      const ways = await loadWaysOn(db, t.campaign);
      t.world.signInAs(t.gm);
      return (ways ?? []).map((w) => w.routeId);
    };
    const gmRow = async () => destinationsOf((await loadMoveOn(db, t.campaign, t.expedition)) as MoveOnRead).find((r) => r.name === 'The Tower')?.shown;
    expect(await playersSee()).not.toContain('entry-route-jetty-tower');
    expect(await gmRow()).toBe('hidden');
    const shown = await db.rpc('reveal_way', { campaign: t.campaign, pack: 'pack-mere', route: 'jetty-tower', shown: true, label: '5. The Tower' });
    expect(shown.error).toBeNull();
    expect(await playersSee()).toContain('entry-route-jetty-tower');
    expect(await gmRow()).toBe('unshown');
    expect((await db.rpc('reveal_way', { campaign: t.campaign, pack: 'pack-mere', route: 'jetty-tower', shown: false })).error).toBeNull();
    expect(await playersSee()).not.toContain('entry-route-jetty-tower');
    expect(await gmRow()).toBe('hidden');
  });
});

// FB-3 (#1369; F-061): Move on is the slowest tap in the app. Its read waits as few round trips in a row as it can, so
// the sheet opens sooner on a slow network, and reads the same as before.
describe('how long Move on’s read waits (FB-3)', () => {
  /** The Jetty's fixture with Areas over its places and a locked way whose key the party carries. */
  async function deep() {
    const t = await mere();
    const rows = t.world.tables.library_entries;
    const set = (id: string, data: Record<string, unknown>) => Object.assign(rows.find((r) => r.pack_entry_id === id && r.kind === 'location')!.data as Record<string, unknown>, data);
    rows.push({ id: 'entry-location-shore', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'shore', name: 'The Shore', data: { id: 'shore', name: 'The Shore', parentId: 'mere' } });
    rows.push({ id: 'entry-location-mere', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'mere', name: 'The Mere', data: { id: 'mere', name: 'The Mere' } });
    for (const id of ['jetty', 'islet', 'cave', 'tower']) set(id, { parentId: 'shore' });
    rows.push({ id: 'entry-location-vault', pack_id: 'pack-mere', kind: 'location', pack_entry_id: 'vault', name: 'The Vault', data: { id: 'vault', name: 'The Vault', key: '7', parentId: 'shore' } });
    rows.push({ id: 'entry-route-jetty-vault', pack_id: 'pack-mere', kind: 'route', pack_entry_id: 'jetty-vault', name: 'jetty-vault', data: { id: 'jetty-vault', from: 'jetty', to: 'vault', locked: { keyItemId: 'brass-key' }, travel: { value: 1, unit: 'turn' } } });
    rows.push({ id: 'entry-item-brass-key', pack_id: 'pack-mere', kind: 'item', pack_entry_id: 'brass-key', name: 'Brass key', data: { id: 'brass-key', name: 'Brass key' } });
    const wren = String(t.world.tables.actors.find((a) => a.name === 'Wren')!.id);
    t.world.tables.inventory_lines.push({ id: 'line-brass-key', campaign_id: t.campaign, actor_id: wren, source_pack_id: 'pack-mere', source_entry_id: 'brass-key', name: 'Brass key', qty: 1, approval: 'approved' });
    return t;
  }
  /** The GM's Scene's slice of Move on's campaign rows (ST3c), as public.scene_for_gm sends them. */
  const sliceOf = (t: Awaited<ReturnType<typeof mere>>) => ({
    visits: t.world.tables.group_places.filter((v) => v.campaign_id === t.campaign && !v.undone && !v.moved_on).sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(b.created_at).localeCompare(String(a.created_at))),
    places: t.world.tables.places.filter((p) => p.campaign_id === t.campaign),
    wayStates: t.world.tables.way_states.filter((w) => w.campaign_id === t.campaign && !w.undone),
  });

  // Purpose: Move on's read waits at most 7 round trips in a row read afresh (12 before FB-3) and 5 from the GM's
  // Scene's slice (10 before); with Areas over its places and a lock whose key the party carries, 10 and 8 (16 and 14
  // before). It sends no more requests than before (36 and 65), so the per-tap count the speed gate holds stays.
  it('waits fewer round trips in a row, with no more requests', async () => {
    for (const [make, fresh, fromSlice, requests] of [[mere, 7, 5, 36], [deep, 10, 8, 65]] as const) {
      const t = await make();
      const slow = rounds(t.world.db as unknown as Db);
      expect(await loadMoveOn(slow.db, t.campaign, t.expedition)).not.toBeNull();
      expect([slow.depth(), slow.count()]).toEqual([fresh, requests]);
      slow.reset();
      expect(await loadMoveOnChecked(slow.db, t.campaign, t.expedition, sliceOf(t))).not.toBeNull();
      expect([slow.depth(), slow.count()]).toEqual([fromSlice, requests]);
    }
  });

  // Purpose: read from the slice, Move on answers exactly as its fresh read does: the same ways, far ends, chains,
  // keys and players' lines.
  it('reads from the slice what it reads afresh', async () => {
    const t = await deep();
    const db = t.world.db as unknown as Db;
    const fresh = await loadMoveOn(db, t.campaign, t.expedition);
    expect(fresh).not.toBeNull();
    expect(fresh!.keys.get('brass-key')).toEqual({ name: 'Brass key', carriers: ['Wren'] });
    expect(destinationsOf(fresh!).map((d) => d.name)).toContain('The Vault');
    expect(await loadMoveOnChecked(db, t.campaign, t.expedition, sliceOf(t))).toEqual(fresh);
  });

  // Purpose: a slice not yet answered after a change (the party moved on, or a way was opened) is never trusted: the
  // read goes by the fresh rows, and lists the ways from where the party is now.
  it('reads afresh where the slice is behind', async () => {
    const t = await mere();
    const db = t.world.db as unknown as Db;
    const behind = sliceOf(t);
    // The party moves on to the Islet; the slice still has it at the Jetty.
    t.world.tables.group_places.find((v) => v.id === 'visit-jetty')!.moved_on = true;
    t.visit('visit-islet-2', 'place-islet', 1);
    const now = await loadMoveOnChecked(db, t.campaign, t.expedition, behind);
    expect(now!.here.entryId).toBe('islet');
    expect(now).toEqual(await loadMoveOn(db, t.campaign, t.expedition));
    // A way opened since the slice answered.
    const later = await deep();
    const stale = sliceOf(later);
    later.world.tables.way_states.push({ id: 'state-vault', campaign_id: later.campaign, pack_id: 'pack-mere', route_entry_id: 'jetty-vault', state: 'open', undone: false });
    const opened = await loadMoveOnChecked(later.world.db as unknown as Db, later.campaign, later.expedition, stale);
    expect(opened!.ways.find((w) => w.route.id === 'jetty-vault')!.locked).toBeUndefined();
  });

  // Purpose (F-065): a move to a place the campaign has not made yet makes it from the entry Move on read, the same
  // entry the strip would read from the pack, so the move waits for no read of its own.
  it('gives the move the pack entry the strip would read', async () => {
    const t = await deep();
    // The cave has a GM-only field (review of PR 1381, nit 7): the move's entry, like the strip's, leaves it out.
    const cave = t.world.tables.library_entries.find((e) => e.pack_id === 'pack-mere' && e.pack_entry_id === 'cave')!;
    cave.data = { ...(cave.data as Record<string, unknown>), gmOnly: ['lair'], lair: 'A drowned bell under the shingle.' };
    const db = t.world.db as unknown as Db;
    const read = (await loadMoveOn(db, t.campaign, t.expedition))!;
    expect(read.farEnds.get('cave')!.placeId).toBeNull();
    for (const id of ['cave', 'vault']) expect(farEntryOf(read, id)).toEqual(await loadReadablePlaceEntry(db, 'pack-mere', id));
    expect(farEntryOf(read, 'cave')!.data).not.toHaveProperty('lair');
    expect(farEntryOf(read, 'cave')!.data).not.toHaveProperty('gmOnly');
    expect(farEntryOf(read, 'nowhere')).toBeNull();
  });
});
