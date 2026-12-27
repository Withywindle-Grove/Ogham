// The dungeon taps in the request counter's run (review of PR 972, nit 2): after the counted phases, a world where the
// players know a level of a dungeon (their group stands on its grid, with its players' copy), then two taps counted and
// reported only: one campaign tick that touches no dungeon, and a change of squares (the party steps on). Every
// players' Scene then reads the levels it knows again (levels_for_players, a level_for_players a level, the place
// names), so the counts say what a known level costs a tick. Not gated: the counted phases' targets stay as measured.
// Used by scripts/perf-run.mjs; their tallies and report lines are here (`dungeonResult`, `dungeonLines`), on the
// counter's own tally (scripts/perf-count.mjs). After them the GM opens a campaign with ten dungeon levels, which is
// gated (scripts/perf-doors.mjs): its times and its tally travel with these.
import { readsWords, tally } from './perf-count.mjs';
import { doorOpens, doorsLines, doorsResult } from './perf-doors.mjs';
import { goTo } from './perf-shown.mjs';

/** A request's data, or the step stops with what it could not do. */
const must = (result, what) => {
  if (result.error) throw new Error(`Couldn't ${what}: ${result.error.message}`);
  return result.data;
};

/** The smallest PNG (one transparent pixel): the players' copy's file, so its link can be signed. */
const ONE_PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='), (c) => c.charCodeAt(0));

/** The level's size and the squares the party stands on and steps to (invented). */
const GRID = { width: 10, height: 8, feet: 5, pixels: 70 };

/**
 * The dungeon, made with the secret key (as the encounter card is, scripts/perf-encounter.mjs): the GM's copy of a
 * level's map (kind `map`, the GM's alone), a grid on group 1's place, the party set down on it, and group 1's players'
 * copy (kind `mapView`, with its file) tied to the grid (public.level_grid_views, HO-2). Gives back the grid's id.
 */
export async function makeDungeon({ admin, campaignId, people }) {
  const gm = people[0].id;
  const visit = must(await admin.from('group_places').select('place_id').eq('campaign_id', campaignId).eq('group_number', 1).eq('undone', false).eq('moved_on', false).limit(1).single(), "find the party's place");
  const map = must(await admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'The muster cellar plan', visibility: 'gm', created_by: gm }).select('id').single(), "make the level's map");
  const grid = must(
    await admin.from('level_grids').insert({ campaign_id: campaignId, place_id: visit.place_id, asset_id: map.id, ...GRID }).select('id').single(),
    "keep the level's grid",
  );
  must(await admin.from('grid_moves').insert({ campaign_id: campaignId, group_number: 1, grid_id: grid.id, kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 0, explored: [[1, 1]] }), 'set the party down on the level');
  const copy = must(await admin.from('assets').insert({ campaign_id: campaignId, kind: 'mapView', name: 'The players’ map', visibility: 'users', created_by: gm }).select('id').single(), "make the players' copy");
  must(await admin.storage.from('campaign-files').upload(`${campaignId}/${copy.id}`, new Blob([ONE_PIXEL], { type: 'image/png' }), { upsert: true }), "upload the players' copy");
  must(await admin.from('level_grid_views').insert({ campaign_id: campaignId, grid_id: grid.id, group_number: 1, asset_id: copy.id }), "tie the players' copy to the party");
  return grid.id;
}

/** One campaign tick that touches no dungeon: the campaign's tick row moved on, as any change of the campaign does. */
export async function tickCampaign({ admin, campaignId }) {
  const row = must(await admin.from('campaign_ticks').select('tick').eq('campaign_id', campaignId).is('user_id', null).single(), "read the campaign's tick");
  must(await admin.from('campaign_ticks').update({ tick: Number(row.tick) + 1 }).eq('campaign_id', campaignId).is('user_id', null), "move the campaign's tick on");
}

/** A change of squares: the party steps on one square, clearing two (as party.step writes it). */
export async function stepOn({ admin, campaignId }, gridId) {
  must(await admin.from('grid_moves').insert({ campaign_id: campaignId, group_number: 1, grid_id: gridId, kind: 'step', path: [[2, 1]], at_col: 2, at_row: 1, feet: GRID.feet, clock_seconds: 0, explored: [[2, 1], [3, 1]] }), 'step the party on');
}

/** How long a change made with the secret key may take to reach a device (Realtime) before it counts as reaching none. */
const REACH_MS = 10_000;

/**
 * Makes a change with the secret key and waits until every device is quiet after it. Nobody taps, so the quiet would
 * come at once: first it waits for the change to reach a device (its first request to the database, watched from
 * before the change), or REACH_MS for none to.
 */
export async function settled(devices, quiet, what, change) {
  // Handled at once: a change that throws must not leave the watch to reject unhandled (the run's tear-down follows).
  const reached = Promise.any(devices.map(({ page }) => page.waitForRequest((request) => /\/rest\/v1\//.test(request.url()), { timeout: REACH_MS }))).catch(() => undefined);
  await change();
  await reached;
  await quiet(what);
}

/** The dungeon taps, then the GM's two opens of `campaign` with ten levels (`doors`, scripts/perf-doors.mjs). */
export async function dungeonTaps(devices, quiet, world, campaign) {
  const taps = await levelTaps(devices, quiet, world);
  const made = (make) => settled(devices, quiet, 'the ten levels', make);
  return { ...taps, doors: await doorOpens(devices.find(({ id }) => id === 'gm').page, quiet, made, world, campaign) };
}

/**
 * The dungeon taps (nit 2): the dungeon made (not counted), each players' Scene opened again so it reads the level it
 * now knows (not counted: a player comes to know a level by a move only on their next read), then the tick and the
 * change of squares, each counted from its start until every device is quiet. Gives back the taps' times, or why they
 * could not be made (the run's other counts still stand).
 */
async function levelTaps(devices, quiet, world) {
  try {
    let gridId = '';
    await settled(devices, quiet, 'the dungeon made', async () => void (gridId = await makeDungeon(world)));
    for (const { id, screen, page } of devices) {
      if (screen !== 'players-scene') continue;
      await goTo(page, 'Player');
      await quiet(`${id} leaving its Scene`, id);
      await goTo(page, 'Scene');
      await quiet(`${id} reading the dungeon`, id);
    }
    const tickAt = Date.now();
    await settled(devices, quiet, 'a campaign tick', () => tickCampaign(world));
    const squaresAt = Date.now();
    await settled(devices, quiet, 'a change of squares', () => stepOn(world, gridId));
    return { tickAt, squaresAt, endAt: Date.now() };
  } catch (error) {
    return { error: String(error?.message ?? error).split('\n')[0] };
  }
}

/**
 * The dungeon taps' tallies for the result (scripts/perf-run.mjs, `resultOf`): the tick from its start to the change of
 * squares, the change from its start to the end of the taps, each per device and in all; `{ error }` when the taps
 * could not be made; null when the run made none. `doors`: the GM's opens (`doorsResult`). `before(end)` gives the
 * records that started before `end`.
 */
export function dungeonResult(before, dungeon, devices) {
  if (!dungeon) return null;
  const doors = doorsResult(before, dungeon.doors);
  if (dungeon.error) return { error: dungeon.error, doors };
  return { doors, tick: tally(before(dungeon.squaresAt), { at: dungeon.tickAt, devices }), squares: tally(before(dungeon.endAt), { at: dungeon.squaresAt, devices }) };
}

/**
 * The report's lines for the dungeon taps (after the gate's verdict, which they never change): per device, the requests
 * of a campaign tick and of a change of squares, the players knowing one level, and the players' Scenes' reads. None
 * when the run made no dungeon taps; why, when they could not be made.
 */
export function dungeonLines(result) {
  const dungeon = result.dungeon;
  if (!dungeon) return [];
  const head = ['', 'A dungeon tap, the players knowing one level (review of PR 972, nit 2; reported, not gated):'];
  if (dungeon.error) return [...head, `not measured (${dungeon.error}).`, ...doorsLines(dungeon.doors)];
  const { tick, squares } = dungeon;
  const lines = [...head, '| Device | Screen | A campaign tick | A change of squares |', '|---|---|---|---|'];
  for (const { id, screen } of result.devices) lines.push(`| ${id} | ${screen} | ${tick.devices[id].count} | ${squares.devices[id].count} |`);
  lines.push(`| In all | | ${tick.total} | ${squares.total} |`, '', 'Reads by device, the players’ Scene (a campaign tick; a change of squares):');
  for (const { id, screen } of result.devices) if (screen === 'players-scene') lines.push(`- ${id}: ${readsWords(tick.devices[id].reads)}; ${readsWords(squares.devices[id].reads)}`);
  return [...lines, ...doorsLines(dungeon.doors)];
}
