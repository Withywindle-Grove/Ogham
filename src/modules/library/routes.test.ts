// An adventure pack's `routes` are kept on import as a GM-only kind, `route`, and read with either shape of `travel`
// (December step 4, piece a; docs/plans/dec-4-point-travel.md; ruled pt-f1 and pt-f3, 2026-11-11). Invented packs only.
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { MODES_READ, MODES_WRITTEN } from '../../testing/wayModeCases.ts';
import { packFile } from './exportPack.ts';
import { comparePacks, PLAYER_FACING, readPackJson } from './packFile.ts';
import sceneFixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { obstacleOf, readBarrier, readRoute, ROUTE_UNITS, routeOpen, routeWays } from './routes.ts';
import { readWaysOn } from './waysOn.ts';

const jettyIslet = {
  id: 'mt-jetty-islet', from: 'mt-jetty', to: 'mt-islet', type: 'river', hidden: false, oneWay: false,
  travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }],
};
const isletSluice = { id: 'mt-islet-sluice', from: 'mt-islet', to: 'mt-sluice', type: 'secret', hidden: true, oneWay: true, travel: { value: 2, unit: 'turn' }, notes: 'Floods at high tide.' };

const adventure = (routes: unknown[] = [jettyIslet, isletSluice]) =>
  JSON.stringify({
    format: 'tabletop-pack',
    meta: { name: 'Mire Tower', version: '0.1', kind: 'adventure' },
    locations: [{ id: 'mt-jetty', name: 'The jetty' }, { id: 'mt-islet', name: 'The reed islet' }, { id: 'mt-sluice', name: 'The sluice' }],
    routes,
  });

const read = (text: string) => {
  const result = readPackJson(text);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

describe('importing an adventure pack’s routes', () => {
  // Purpose: routes import as entries of kind route, kept whole, without the "isn't a part" note.
  it('imports them as route entries, kept whole, with no "isn\'t a part" note', () => {
    const pack = read(adventure());
    expect(pack.warnings).not.toContain(`"routes" isn't a part ${BRAND.appName} knows; it was left out.`);
    expect(pack.entries.filter((e) => e.kind === 'route')).toEqual([
      { kind: 'route', packEntryId: 'mt-jetty-islet', name: 'mt-jetty-islet', data: jettyIslet },
      { kind: 'route', packEntryId: 'mt-islet-sluice', name: 'mt-islet-sluice', data: isletSluice },
    ]);
    expect(pack.counts.route).toBe(2);
  });

  // Purpose: both shapes of travel read: a list gives each way with its own time; one amount gives one unnamed way.
  it('reads both shapes of travel, and the hidden and one-way flags', () => {
    const [list, one] = read(adventure()).entries.filter((e) => e.kind === 'route').map((e) => readRoute(e.packEntryId, e.data));
    expect(list).toEqual({ id: 'mt-jetty-islet', from: 'mt-jetty', to: 'mt-islet', hidden: false, oneWay: false, ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }] });
    expect(one).toEqual({ id: 'mt-islet-sluice', from: 'mt-islet', to: 'mt-sluice', hidden: true, oneWay: true, ways: [{ by: '', name: '', value: 2, unit: 'turn' }] });
  });

  // Purpose: the reader never guesses: a way without an id or a whole-number time is left out, a repeated way keeps
  // its first, a way without a name shows its id, and a route without both places isn't a route.
  it('leaves out what it can’t read, and never guesses', () => {
    expect(routeWays([{ by: 'row', value: 1, unit: 'turn' }, { by: 'row', name: 'Again', value: 2, unit: 'turn' }, { name: 'Wading', value: 2, unit: 'turn' }, { by: 'swim', value: 1.5, unit: 'turn' }, { by: 'fly', value: 1 }, 'walk'])).toEqual([
      { by: 'row', name: 'row', value: 1, unit: 'turn' },
    ]);
    expect(routeWays(undefined)).toEqual([]);
    expect(routeWays({ value: -1, unit: 'turn' })).toEqual([]);
    expect(routeWays({ value: 0, unit: 'turn' })).toEqual([{ by: '', name: '', value: 0, unit: 'turn' }]);
    // Only the clock's units (the list pack:check uses; review of #634): a league or a made-up unit is no time.
    expect(ROUTE_UNITS).toEqual(['round', 'turn', 'hour', 'day', 'week']);
    expect(routeWays({ value: 2, unit: 'league' })).toEqual([]);
    expect(routeWays([{ by: 'row', value: 1, unit: 'turns' }, { by: 'swim', value: 3, unit: 'hour' }])).toEqual([{ by: 'swim', name: 'swim', value: 3, unit: 'hour' }]);
    expect(readRoute('mt-loose', { from: 'mt-jetty' })).toBeNull();
    expect(readRoute('mt-loose', { from: 'mt-jetty', to: 'mt-islet', hidden: 'yes' })).toEqual({ id: 'mt-loose', from: 'mt-jetty', to: 'mt-islet', hidden: false, oneWay: false, ways: [] });
  });
});

describe('a route’s barrier, the obstacle (pf-12; mc-28a, dp-5)', () => {
  const gap = { name: 'the weir’s gap', extraTurns: 2, needsApproval: true, through: 'mt-weir', note: 'The weir takes a boat only at slack water; otherwise a roll you make.' };

  // Purpose: the GM reads a barrier whole, its name included (pf-12f); a missing name is none, a missing extra time
  // is none, and a broken extra time leaves the barrier out.
  it('gives the GM the barrier whole, and never guesses', () => {
    expect(readBarrier(gap, 'gm')).toEqual(gap);
    expect(readBarrier({ note: ' Slippery stones. ' }, 'gm')).toEqual({ name: null, extraTurns: 0, needsApproval: false, through: null, note: 'Slippery stones.' });
    expect(readBarrier({ name: '  ', note: 'x' }, 'gm')?.name).toBeNull();
    expect(readBarrier({ extraTurns: 1.5, note: 'x' }, 'gm')).toBeNull();
    expect(readBarrier({ extraTurns: -1, note: 'x' }, 'gm')).toBeNull();
    expect(readBarrier('a wall', 'gm')).toBeNull();
    expect(readBarrier(undefined, 'gm')).toBeNull();
  });

  // Purpose: as a player, the reader gives nothing of a barrier: not its note, not its need for the GM's approval, not
  // its extra time or the place it passes, and not its name (a player learns that only after a No, dp-5, from 4b's
  // record), whatever the pack says.
  it('gives a player nothing of it', () => {
    const seen = readBarrier(gap, 'player');
    expect(seen).toBeNull();
    expect(JSON.stringify(seen ?? {})).not.toMatch(/slack water|needsApproval|extraTurns|mt-weir|weir’s gap/);
  });

  // Purpose: the stand-in database, like the real one, never sends a player a route with a barrier, so the note and the
  // approval never reach a player's device; the GM reads them.
  it('the stand-in database keeps a barrier’s note from a player', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const me = world.addPerson('wren@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, me, 'player');
    world.tables.packs.push({ id: 'pack-mire', owner_user_id: gm, campaign_id: null, name: 'Mire Tower', version: '0.1', kind: 'adventure', format_version: 2, source: '', notes: '', updated_at: '2026-11-11T12:00:00Z', extra_meta: {} });
    world.tables.library_entries.push({ id: 'entry-gap', pack_id: 'pack-mire', kind: 'route', pack_entry_id: 'mt-jetty-islet', name: 'mt-jetty-islet', data: { ...jettyIslet, barrier: gap } });
    world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaign, pack_id: 'pack-mire', pack_name: 'Mire Tower', option_choices: {}, overrides: {}, priority: 1 });
    const read = async () => {
      const { data, error } = await world.db.from('library_entries').select('*');
      // The read succeeded: an empty answer means nothing was sent, not that the read failed (review of #755).
      expect(error).toBeNull();
      return (data ?? []) as { kind: string }[];
    };
    world.signInAs(me);
    const mine = await read();
    expect(mine.filter((e) => e.kind === 'route')).toEqual([]);
    expect(JSON.stringify(mine)).not.toMatch(/slack water|needsApproval|extraTurns|weir’s gap/);
    world.signInAs(gm);
    expect(JSON.stringify(await read())).toMatch(/slack water/);
  });
});

describe('routes are the GM’s, and an Update and an export keep them', () => {
  // Purpose: route isn't a kind players read.
  it('is not a kind players may read', () => {
    expect(PLAYER_FACING).not.toContain('route');
  });

  // Purpose: re-importing the same file matches every route as unchanged; a changed time is a change.
  it('an Update with the same file keeps them; a changed time is listed as changed', () => {
    const before = read(adventure()).entries;
    expect(comparePacks(before, read(adventure()).entries)).toMatchObject({ added: [], changed: [], removed: [] });
    const slower = { ...jettyIslet, travel: [{ by: 'row', name: 'Rowing', value: 2, unit: 'turn' }] };
    expect(comparePacks(before, read(adventure([slower, isletSluice])).entries).changed).toEqual([{ kind: 'route', packEntryId: 'mt-jetty-islet', name: 'mt-jetty-islet' }]);
  });

  // Purpose: exporting writes the routes back as they came, with no name added.
  it('exporting the pack writes them back as `routes`, as written', () => {
    const pack = read(adventure());
    expect(packFile(pack.meta, pack.entries).file.routes).toEqual([jettyIslet, isletSluice]);
  });

  // Purpose: the stand-in database, like the real one, keeps routes from a player in the campaign; the GM reads them.
  it('the stand-in database gives routes to the GM and never to a player', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const me = world.addPerson('wren@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.addMember(campaign, me, 'player');
    world.tables.packs.push({ id: 'pack-mire', owner_user_id: gm, campaign_id: null, name: 'Mire Tower', version: '0.1', kind: 'adventure', format_version: 2, source: '', notes: '', updated_at: '2026-11-11T12:00:00Z', extra_meta: {} });
    for (const route of [jettyIslet, isletSluice]) world.tables.library_entries.push({ id: `entry-${route.id}`, pack_id: 'pack-mire', kind: 'route', pack_entry_id: route.id, name: route.id, data: route });
    world.tables.library_entries.push({ id: 'entry-jetty', pack_id: 'pack-mire', kind: 'class', pack_entry_id: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden' } });
    world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaign, pack_id: 'pack-mire', pack_name: 'Mire Tower', option_choices: {}, overrides: {}, priority: 1 });
    const kindsSeen = async () => ((await world.db.from('library_entries').select('kind')).data ?? []).map((e) => (e as { kind: string }).kind).sort();
    world.signInAs(me);
    expect(await kindsSeen()).toEqual(['class']);
    world.signInAs(gm);
    expect(await kindsSeen()).toEqual(['class', 'route', 'route']);
  });
});

describe('a route that opens after a visit, and ways only some can use (F5, F6; #311)', () => {
  // Purpose: a route's `opensAfter` is read as the place it waits for; a route without one waits for nothing.
  it('reads opensAfter', () => {
    expect(readRoute('mt-a', { from: 'mt-jetty', to: 'mt-islet', opensAfter: ' mt-sluice ', travel: { value: 1, unit: 'turn' } })?.opensAfter).toBe('mt-sluice');
    expect(readRoute('mt-a', { from: 'mt-jetty', to: 'mt-islet', travel: { value: 1, unit: 'turn' } })).not.toHaveProperty('opensAfter');
    expect(readRoute('mt-a', { from: 'mt-jetty', to: 'mt-islet', opensAfter: 7, travel: { value: 1, unit: 'turn' } })).not.toHaveProperty('opensAfter');
  });

  // Purpose: a pack without `opensAfter` reads exactly as it did before #311: the route has its six keys and no
  // seventh (the CI failure on supplement-format, dec-4a-route-kind, compared the whole route), an `opensAfter` that is
  // blank or not words adds nothing either, and such a route is open.
  it('adds no opensAfter key when the pack gives none', () => {
    const before = { id: 'mt-a', from: 'mt-jetty', to: 'mt-islet', hidden: false, oneWay: false, ways: [{ by: '', name: '', value: 1, unit: 'turn' }] };
    for (const opensAfter of [undefined, null, '', '   ', 7, ['mt-sluice']]) {
      const route = readRoute('mt-a', { from: 'mt-jetty', to: 'mt-islet', travel: { value: 1, unit: 'turn' }, ...(opensAfter === undefined ? {} : { opensAfter }) })!;
      expect(Object.keys(route).sort()).toEqual(Object.keys(before).sort());
      expect(route).toStrictEqual(before);
      expect(routeOpen(route, new Set())).toBe(true);
    }
  });

  // Purpose: a route that opens after a visit is closed until that place has been visited, and open after; a route
  // without one is always open.
  it('is open only once its place has been visited', () => {
    const closed = readRoute('mt-a', { from: 'mt-jetty', to: 'mt-islet', opensAfter: 'mt-sluice', travel: { value: 1, unit: 'turn' } })!;
    const plain = readRoute('mt-b', { from: 'mt-jetty', to: 'mt-islet', travel: { value: 1, unit: 'turn' } })!;
    expect(routeOpen(closed, new Set())).toBe(false);
    expect(routeOpen(closed, new Set(['mt-jetty']))).toBe(false);
    expect(routeOpen(closed, new Set(['mt-sluice']))).toBe(true);
    expect(routeOpen(plain, new Set())).toBe(true);
  });

  // Purpose (EB1, #798): a `locked` route is read with its key and its note, or with neither; a `locked` that isn't an
  // object, and a route without one, read as not locked; a key that isn't words reads as no key.
  it('reads a lock with and without a key', () => {
    const at = { from: 'mt-jetty', to: 'mt-strongroom', travel: { value: 1, unit: 'turn' } };
    expect(readRoute('mt-a', { ...at, locked: { keyItemId: ' iron-key ', note: ' The strongroom door. ' } })?.locked).toEqual({ keyItemId: 'iron-key', note: 'The strongroom door.' });
    expect(readRoute('mt-a', { ...at, locked: {} })?.locked).toEqual({ keyItemId: null, note: '' });
    expect(readRoute('mt-a', { ...at, locked: { keyItemId: 7, note: 'Barred.' } })?.locked).toEqual({ keyItemId: null, note: 'Barred.' });
    for (const locked of [undefined, true, 'iron-key', ['iron-key']]) expect(readRoute('mt-a', { ...at, ...(locked === undefined ? {} : { locked }) })).not.toHaveProperty('locked');
  });

  // Purpose (#1795): the import keeps the test pack's stuck door as the pack wrote it, and says nothing about it.
  it('keeps the test pack’s stuck door through the import', () => {
    const pack = read(sceneFixture);
    const door = pack.entries.find((e) => e.kind === 'route' && e.packEntryId === 'sl-swollen-door')!;
    expect(door.data.stuck).toBe(true);
    expect(readRoute('sl-swollen-door', door.data)?.stuck).toBe(true);
    expect(pack.warnings.filter((w) => /stuck|swollen/i.test(w))).toEqual([]);
  });

  // Purpose (G-314, pts-18; #1791): only a plain `stuck: true` on a door or a secret way reads as stuck; another word, or
  // the mark on another type of route, reads as none, so the door is open.
  it('reads a door the book calls stuck', () => {
    const at = { from: 'mt-jetty', to: 'mt-strongroom', travel: { value: 1, unit: 'turn' } };
    for (const type of ['door', 'secret', ' Door ']) expect(readRoute('mt-a', { ...at, type, stuck: true })?.stuck, type).toBe(true);
    for (const raw of [{ type: 'door' }, { type: 'door', stuck: 'true' }, { type: 'door', stuck: false }, { type: 'stairs', stuck: true }]) expect(readRoute('mt-a', { ...at, ...raw })).not.toHaveProperty('stuck');
  });

  // Purpose (EB1): a route with both an obstacle and a lock reads as one the GM decides, whatever the obstacle's own
  // needsApproval says; an unlocked route's obstacle is as read, and a lock alone adds no obstacle (its block is EB8's).
  it('makes a locked route’s obstacle one the GM decides', () => {
    const at = { from: 'mt-jetty', to: 'mt-strongroom', travel: { value: 1, unit: 'turn' } };
    const barrier = readBarrier({ name: 'Rubble', extraTurns: 2, needsApproval: false, note: 'Fallen stone.' }, 'gm');
    const locked = readRoute('mt-a', { ...at, locked: { keyItemId: 'iron-key' } })!;
    const plain = readRoute('mt-b', at)!;
    expect(obstacleOf(locked, barrier)).toEqual({ ...barrier, needsApproval: true });
    expect(obstacleOf(plain, barrier)).toEqual(barrier);
    expect(obstacleOf(locked, null)).toBeNull();
  });

  // Purpose (EB1): `onlyAfter` is read with and without its words; such a route is closed on the GM's read until the
  // GM opens it (its id among the opened ones, EB8), and a visit opens it no more; one with no `onlyAfter` is as built.
  it('reads onlyAfter, and keeps the route closed until opened', () => {
    const at = { from: 'mt-jetty', to: 'mt-crypt', travel: { value: 1, unit: 'turn' } };
    const worded = readRoute('mt-a', { ...at, onlyAfter: { note: ' Once the bell is rung. ' } })!;
    const bare = readRoute('mt-b', { ...at, onlyAfter: {} })!;
    expect(worded.onlyAfter).toEqual({ note: 'Once the bell is rung.' });
    expect(bare.onlyAfter).toEqual({ note: '' });
    expect(readRoute('mt-c', { ...at, onlyAfter: 'bell' })).not.toHaveProperty('onlyAfter');
    expect(routeOpen(worded, new Set(['mt-crypt', 'mt-jetty']))).toBe(false);
    expect(routeOpen(worded, new Set(), new Set(['mt-a']))).toBe(true);
    expect(routeOpen(bare, new Set(), new Set(['mt-a']))).toBe(false);
  });

  // Purpose: a `fly` way is read like any other way, and a way's `requires` is kept as its word; one that isn't words
  // is left out, never guessed.
  it('reads a fly way and a way’s requires', () => {
    expect(routeWays([
      { by: 'fly', name: 'Flying', value: 1, unit: 'turn', requires: ' wings ' },
      { by: 'climb', name: 'Climbing', value: 3, unit: 'turn', requires: 5 },
    ])).toEqual([
      { by: 'fly', name: 'Flying', value: 1, unit: 'turn', requires: 'wings' },
      { by: 'climb', name: 'Climbing', value: 3, unit: 'turn' },
    ]);
  });
});

describe('the mode a way’s time is for (pf G-308; #1661)', () => {
  // Purpose: one of the three words, written exactly so, is kept, and anything else is left out: by the GM's read of the
  // pack's route, and by the players' read of what the database sends (src/testing/wayModeCases.ts; the scenario of the
  // suggestions holds the database to the same cases).
  it('is kept by both readers for the three words alone', () => {
    expect(routeWays(MODES_WRITTEN)).toEqual(MODES_READ);
    expect(readWaysOn([{ group_number: 1, route_id: 'route-mill', to_place_id: null, to_name: null, ways: MODES_WRITTEN }])[0]?.ways).toEqual(MODES_READ);
  });
});

describe('the lines of the book that describe a way (07 §3 `rows`; BT7, #2437)', () => {
  // Purpose: each end's line is read by itself, without its blanks; what is no id is left out, and a route with none reads
  // exactly as before, with no `rows` key.
  it('reads a line’s id at either end, and nothing else', () => {
    const at = { from: 'sm-wheel', to: 'sm-sluice', travel: { value: 1, unit: 'turn' } };
    const read = (rows: unknown) => readRoute('sm-race', { ...at, rows });
    expect(read({ from: ' gap ', to: 'steps' })?.rows).toEqual({ from: 'gap', to: 'steps' });
    expect(read({ from: 'gap' })?.rows).toEqual({ from: 'gap' });
    expect(read({ to: 'steps', from: 4 })?.rows).toEqual({ to: 'steps' });
    for (const none of [undefined, null, {}, 'gap', ['gap'], { from: ' ', to: null }]) expect(read(none), JSON.stringify(none)).not.toHaveProperty('rows');
  });
});

describe('a link the Pack Creator added (lb-21; spec adventure-format, B2, #373)', () => {
  // Purpose: a route marked `added: true` reads as added; a route without the mark, or with any other value ("yes",
  // false), reads exactly as before, with no `added` key, so the book's own links are unchanged.
  it('reads added: true, and nothing else, into the route', () => {
    const at = { from: 'sm-wheel', to: 'sm-sluice', travel: { value: 1, unit: 'turn' } };
    expect(readRoute('sm-race', { ...at, added: true })?.added).toBe(true);
    for (const added of [undefined, false, 'yes', 1, 'true']) {
      expect(readRoute('sm-race', { ...at, ...(added === undefined ? {} : { added }) })).not.toHaveProperty('added');
    }
  });
});
