// The GM opens a campaign with ten dungeon levels, in the request counter's run (#2105): the GM's device sends the doors of
// each level the database is owed them for (src/app/CampaignDoors.tsx). Counted last, on the GM's device alone: the open
// just after ten levels were made, all owed, and the open after that, none owed. What the second open sends is what the
// GM's Scene costs; the first may send only `SEND_TARGET` more. The counted phases before have no such level, so without
// this the counter could not see one request a level come back. Used by scripts/perf-dungeon.mjs.
import { readsWords, tally } from './perf-count.mjs';
import { REOPEN } from './perf-shown.mjs';

/** Requests more on the open that sends ten levels' doors than on the next, measured on GitHub on 24 Dec 2026 (Actions run
 *  51486931920): 11 for the doors (src/app/campaignDoors.test.tsx counts them too), and 3 as the doors kept tick the
 *  campaign once, so the GM's Scene reads once more. It may go down, never up. */
export const SEND_TARGET = 14;
/** Requests for the doors on an open with nothing owed: which levels are owed. */
export const LOOK_TARGET = 1;

const LEVELS = Array.from({ length: 10 }, (_, i) => `weir-${i}-floor`);
const GRID = { width: 10, height: 8, feet: 5, pixels: 70 };
const DOOR = { line: [[3, 0], [3, 1]], squares: [[2, 0], [3, 0]], closed: true };
const DOOR_CALLS = /^rpc (door_levels|door_shape|send_door_ties|send_doors_of_levels)$/;

const must = (result, what) => {
  if (result.error) throw new Error(`Couldn't ${what}: ${result.error.message}`);
  return result.data;
};

/** Ten dungeons of one level in an invented pack, each with a map file and a hidden way, made with the secret key. */
async function makeLevels({ admin, campaignId, people }) {
  const gm = people[0].id;
  const pack = must(await admin.from('packs').insert({ name: 'The Ten Weirs', kind: 'adventure', format_version: 4, owner_user_id: gm, created_by: gm }).select('id').single(), 'make the pack');
  const entry = (kind, id, name, data) => ({ pack_id: pack.id, kind, pack_entry_id: id, name, data });
  const entries = LEVELS.flatMap((id, i) => [
    entry('location', `weir-${i}`, `Weir ${i}`, { type: 'area' }),
    entry('location', id, `Sluice floor ${i}`, { type: 'floor', parentId: `weir-${i}`, vtt: { file: `maps/weir-${i}.uvtt` } }),
    entry('route', `${id}-way`, `Eel gate ${i}`, { from: id, to: id, type: 'secret', hidden: true, door: { x: 3, y: 0.5 }, travel: { value: 1, unit: 'turn' } }),
  ]);
  must(await admin.from('library_entries').insert(entries), "write the pack's levels");
  must(await admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack.id, pack_name: 'The Ten Weirs', created_by: gm }), 'attach the pack');
  const map = must(await admin.from('assets').insert({ campaign_id: campaignId, kind: 'map', name: 'A weir plan', visibility: 'gm', created_by: gm }).select('id').single(), "make the levels' map");
  const places = must(await admin.from('places').insert(LEVELS.map((id) => ({ campaign_id: campaignId, name: id, pack_id: pack.id, pack_entry_id: id }))).select('id'), "make the levels' places");
  must(await admin.from('level_grids').insert(places.map((p) => ({ campaign_id: campaignId, place_id: p.id, asset_id: map.id, ...GRID, doors: [DOOR] }))), "keep the levels' grids");
}

/** How many of the campaign's levels the database holds the doors of. */
const doorsKept = async ({ admin, campaignId }) => must(await admin.from('level_door_ties').select('grid_id').eq('campaign_id', campaignId).neq('ties', '[]'), 'read the doors kept').length;

/**
 * The two opens, each from the tap on the campaign until the GM's device is quiet, with the levels made while the device
 * is on the campaign list: in the campaign it would send their doors at once. `made(make)` makes them and waits until their
 * log lines have passed: one that comes just after the open has the whole Scene read twice (65 requests more, not 14, in
 * the first run on GitHub, 24 Dec 2026). Gives back their times, or why they could not be counted.
 */
export async function doorOpens(gm, quiet, made, world, campaign) {
  const list = async () => {
    await gm.goto(new URL('/', gm.url()).href);
    await gm.getByRole('button', { name: campaign }).first().waitFor({ timeout: 30_000 });
    await quiet('the campaign list', 'gm');
  };
  const open = async () => {
    const at = Date.now();
    await gm.getByRole('button', { name: campaign }).first().click();
    await REOPEN['gm-scene'].shown(gm).first().waitFor({ timeout: 30_000 });
    await quiet('the campaign opening', 'gm');
    return { at, end: Date.now() };
  };
  try {
    await list();
    await made(() => makeLevels(world));
    const first = await open();
    const kept = await doorsKept(world);
    if (kept !== LEVELS.length) throw new Error(`the doors of ${kept} levels were sent, not of ${LEVELS.length}`);
    await list();
    return { first, later: await open() };
  } catch (error) {
    return { error: String(error?.message ?? error).split('\n')[0] };
  }
}

/** The two opens' tallies of the GM's device; `before(end)` gives the records that started before `end`. */
export function doorsResult(before, doors) {
  if (!doors || doors.error) return doors;
  const of = ({ at, end }) => tally(before(end), { at, devices: ['gm'] }).devices.gm;
  return { first: of(doors.first), later: of(doors.later) };
}

const lookedUp = (reads) => Object.entries(reads).reduce((sum, [name, count]) => sum + (DOOR_CALLS.test(name) ? count : 0), 0);

/** What fails the gate, one line each. Opens that could not be counted fail too: the counter would see nothing. */
export function doorsFails(doors) {
  if (!doors) return [];
  if (doors.error) return [`gm: the open with ten dungeon levels was not counted (${doors.error})`];
  const [sent, looked] = [doors.first.count - doors.later.count, lookedUp(doors.later.reads)];
  return [
    ...(sent > SEND_TARGET ? [`gm: ${sent} requests to send the doors of ten levels, target ${SEND_TARGET} or fewer`] : []),
    ...(looked > LOOK_TARGET ? [`gm: ${looked} requests for the doors with none owed, target ${LOOK_TARGET} or fewer`] : []),
  ];
}

/** The report's lines for the two opens. */
export function doorsLines(doors) {
  if (!doors) return [];
  const head = ['', 'The GM opens a campaign with ten dungeon levels (#2105):'];
  if (doors.error) return [...head, `not measured (${doors.error}).`];
  const { first, later } = doors;
  return [
    ...head,
    `- their doors owed: ${first.count} requests, ${first.count - later.count} more than with none owed (target ${SEND_TARGET} or fewer): ${readsWords(first.reads)}`,
    `- none owed: ${later.count} requests, ${lookedUp(later.reads)} of them for the doors (target ${LOOK_TARGET}): ${readsWords(later.reads)}`,
  ];
}
