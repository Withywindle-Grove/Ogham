// The arrival in a town for the layout checks (#2252; docs/specs/town.md, TWN6; mockups M103 to M105): only with
// ?arrival=…, with ?as=gm or ?as=player. The party is on a road, and comes to an invented lake town when the page opens;
// `wait` holds it back until `window.__arrive()`. Invented names, words and pictures only (hard rule 2).
//   ?arrival=art | light | dark | busy   the town's picture: a drawn town, white, black, or black and white squares;
//   ?arrival=skyline   the town has none;
//   &name=long         the town's name of 72 characters, and a long region; &name=word: one long word;
//   &size=hamlet | city | none   its size (a small town if not said); none: a word that is no size;
//   &region=none       it lies in no region;
//   &calendar=none     the setting has no calendar: "Day 14" alone;
//   &wait=1           the party comes when `window.__arrive()` is called;
//   &late=1            the GM's picture comes when `window.__pictureComes()` is called;
//   &refuse=1          Not now is refused;
//   &split=1           the party is split: Group 2 stays on the road;
//   &start=1           no road: the campaign's first expedition starts in the town (#2844).
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { startExpedition } from '../modules/expedition/play.ts';
import { ARRIVAL_ART } from './arrivalPictures.ts';
import type { FakeWorld } from './fakeDb.ts';
import { pngOf } from './shownPictures.ts';

const PACK = 'pack-shore';
const NAMES: Readonly<Record<string, string>> = {
  long: 'Sallowmere-under-the-Seven-Lanterns, Where the Old Causeway Meets the Lake',
  word: 'Sallowmerewaterlanding',
};

declare global {
  interface Window {
    __arrive?: () => Promise<void>;
    __pictureComes?: () => void;
  }
}

export async function addTownArrival(world: FakeWorld, { campaign, gm }: { campaign: string; gm: string }, query: URLSearchParams): Promise<void> {
  const signed = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const registry = createAppRegistry();
  const art = ARRIVAL_ART[query.get('arrival')!];
  const size = query.get('size') ?? 'small town';
  const shore = { id: 'shore', name: query.get('name') === 'long' ? 'The Pale Shore of the Drowned Kings and their Seven Daughters' : 'The Pale Shore', type: 'region' };
  const town = {
    id: 'shore-town',
    name: NAMES[query.get('name') ?? ''] ?? 'Sallowmere',
    type: 'area',
    ...(query.get('region') === 'none' ? {} : { parentId: 'shore' }),
    settlement: { size: size === 'none' ? 'ferry stop' : size, ...(art ? { arrival: 'shore-art' } : {}) },
  };
  const road = { id: 'shore-road', name: 'The Long Causeway', type: 'location', ...(query.get('region') === 'none' ? {} : { parentId: 'shore' }) };
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'The Pale Shore', version: '0.1', kind: 'setting', format_version: 4, source: 'Invented for layout checks', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: `campaign-${PACK}`, campaign_id: campaign, pack_id: PACK, option_choices: {}, overrides: {}, priority: 20 });
  for (const data of [shore, town, road]) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind: 'location', pack_entry_id: data.id, name: data.name, data });
  if (query.get('calendar') !== 'none') {
    const months = ['Reedmonth', 'Highsun', 'Hayfall'].map((name) => ({ name, days: 30 }));
    world.tables.library_entries.push({ id: 'entry-shore-reckoning', pack_id: PACK, kind: 'calendar', pack_entry_id: 'shore-reckoning', name: 'Reckoning of the shore', data: { id: 'shore-reckoning', name: 'Reckoning of the shore', months, defaultStart: { month: 1, day: 1 } } });
  }

  const was = (await world.db.auth.getUser()).data.user?.id;
  const goTo = async (data: { id: string; name: string }, group = 1) => {
    world.signInAs(gm);
    const moved = await runCommand(registry, world.db, signed, setPlace, { campaignId: campaign, group, name: '', packEntry: { packId: PACK, packEntryId: data.id, name: data.name, data } });
    if (was) world.signInAs(was);
    if (!moved.ok) throw new Error(moved.message);
  };
  world.signInAs(gm);
  if (art) await world.db.storage.from('pack-files').upload(`${PACK}/shore-art`, await pngOf(art));
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  if (!world.tables.expeditions.some((e) => e.campaign_id === campaign && e.ended_at === null && !e.undone)) await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const first = query.get('start') === '1';
  if (first) {
    for (const trip of world.tables.expeditions) if (trip.campaign_id === campaign) trip.undone = true;
    const started = await runCommand(registry, world.db, signed, startExpedition, { campaignId: campaign, mode: 'wilderness', packEntry: { packId: PACK, packEntryId: town.id, name: town.name, data: town } });
    if (was) world.signInAs(was);
    if (!started.ok) throw new Error(started.message);
  } else await goTo(road);
  if (query.get('split') === '1') {
    const last = world.tables.actors.filter((a) => a.campaign_id === campaign && a.kind === 'pc' && a.approval === 'approved' && a.status === 'active').at(-1)!;
    world.tables.party_groups.push({ id: 'group-shore-2', campaign_id: campaign, number: 2 });
    const member = world.tables.party_group_members.find((m) => m.actor_id === last.id);
    if (member) member.group_number = 2;
    else world.tables.party_group_members.push({ id: last.id, actor_id: last.id, campaign_id: campaign, group_number: 2, version: 1 });
    await goTo(road, 2);
  }
  // The group was shown something on the road, so its players know the region by name; at a first start they know none yet.
  const onRoad = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === road.id);
  const then = '2026-10-18T12:00:00Z';
  if (onRoad) world.tables.place_row_shows.push({ id: 'show-shore-road', campaign_id: campaign, place_id: onRoad.id, group_number: 1, row_id: 'stones', table_row: null, words: { blocks: [{ p: 'White stones mark the way.' }] }, book_order: 1, shown: true, shown_at: then, created_at: then, updated_at: then, stands_on: [], stands_only: false, carried: false, undone: false, replaced: false, replaced_at: null });
  if (query.get('wait') === '1') window.__arrive = () => goTo(town);
  else if (!first) await goTo(town);
  if (art && was !== gm && query.get('wait') !== '1' && query.get('late') !== '1') await copyForPlayers(world, { campaign, gm }, art);

  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = (first ? 0 : 13 * 86_400) + 9 * 3600;

  if (query.get('refuse') === '1') {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name === 'arrival_not_now' ? Promise.resolve({ data: null, error: { message: 'No answer from the server. Try again.' } }) : rpc(name, args)) });
  }
  if (query.get('late') === '1') {
    const held = new Promise<void>((done) => (window.__pictureComes = done));
    const from = world.db.storage.from.bind(world.db.storage) as unknown as (bucket: string) => Record<string, unknown>;
    Object.assign(world.db.storage, {
      from: (bucket: string) => {
        const files = from(bucket);
        return bucket !== 'pack-files' ? files : { ...files, download: async (...args: unknown[]) => (await held, (files.download as (...a: unknown[]) => unknown)(...args)) };
      },
    });
  }
}

/** The players' copy made and tied to the arrival, as the GM's device does it, for a page opened as a player. */
export async function copyForPlayers(world: FakeWorld, { campaign, gm }: { campaign: string; gm: string }, art: string): Promise<void> {
  const { addPictureCopy } = await import('../modules/expedition/pictureShows.ts');
  const { addArrivalPicture } = await import('../modules/expedition/townArrival.ts');
  const signed = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const registry = createAppRegistry();
  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm);
  await world.db.rpc('scene_for_gm' as never, { campaign } as never);
  const copy = await runCommand(registry, world.db, signed, addPictureCopy, { campaignId: campaign, image: await pngOf(art) });
  if (!copy.ok) throw new Error(copy.message);
  const tied = await runCommand(registry, world.db, signed, addArrivalPicture, { campaignId: campaign, arrivalId: String(world.tables.town_arrivals!.at(-1)!.arrival_id), copyId: copy.value });
  if (!tied.ok) throw new Error(tied.message);
  if (was) world.signInAs(was);
}
