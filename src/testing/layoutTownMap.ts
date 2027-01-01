// The big map of the lake town for the layout checks (#2250; layoutTownPage.ts, its settings beside that file's own):
//   &places=many      21 places in the town in place of three, one with a long name;
//   &people=spread    the characters in three places of the town; `crowd`: eight at the inn, the player's own one more;
//                     `others`: all at the inn but the player's first, who stays on the town's own page; `none`: no
//                     character plays any more;
//   &own=two          the player has two characters;
//   &key=open         the eye of the key is open.
// The numbers stand where src/gallery/invented-town-map.svg draws them. Invented names only (hard rule 2).
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { showTownKey } from '../modules/expedition/townNames.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import type { createAppRegistry } from '../app/commandRegistry.ts';
import type { FakeWorld } from './fakeDb.ts';

const MORE: [string, string][] = [
  ['1', 'Lantern Square'],
  ['2', 'The Salt Steps'],
  ['4', 'The Reeve’s House'],
  ['6', 'Glass Row'],
  ['8', 'The Eel Market'],
  ['9', 'The Toll Pole'],
  ['10', 'Bargemen’s Hall'],
  ['11', 'The Bell Loft'],
  ['12', 'The Drowned Garden'],
  ['13', 'Net Menders’ Yard'],
  ['14', 'The Old Causeway and the Gate of the Seventh Lantern'],
  ['15', 'The Weigh House'],
  ['16', 'Candle Lane'],
  ['17', 'The Ropewalk'],
  ['18', 'The Boathouse'],
  ['19', 'The Quiet Chapel'],
  ['20', 'Fishwives’ Bridge'],
  ['21', 'The Far Landing'],
];
const FIRST: Record<string, string> = { 3: 'lake-inn', 5: 'lake-smithy', 7: 'lake-stair' };
const idOf = (number: string) => FIRST[number] ?? `lake-place-${number}`;
const SPOTS: Record<string, [number, number]> = { 1: [88.6, 15.0], 2: [10.7, 70.5], 3: [70.7, 70.4], 4: [52.8, 54.5], 5: [22.1, 33.4], 6: [40.3, 54.6], 7: [85.5, 75.5], 8: [51.8, 74.6], 9: [7.5, 30.8], 10: [26.7, 74.5], 11: [26.0, 54.0], 12: [70.3, 56.2], 13: [39.7, 37.4], 14: [8.9, 12.0], 15: [52.4, 36.2], 16: [81.7, 32.4], 17: [55.0, 12.7], 18: [84.6, 54.9], 19: [36.6, 14.1], 20: [22.3, 12.7], 21: [43.5, 73.4] };

/** The town's other places, with `places=many`. */
export const morePlaces = (query: URLSearchParams) => (query.get('places') === 'many' ? MORE.map(([key, name]) => ({ id: idOf(key), name, key, type: 'location', parentId: 'lake-town', gm: { text: { blocks: [{ id: 'about', p: 'A place like any other here, with wet steps.' }] } } })) : []);
export const TOWN_PINS = Object.entries(SPOTS).map(([number, [x, y]]) => ({ locationId: idOf(number), x, y }));

type Row = Record<string, unknown>;
const inPlay = (a: Row, campaign: string) => a.campaign_id === campaign && a.owner_user_id && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';

/** More characters, before the expedition starts, so that all of them go on it. */
export function addTownPeople(world: FakeWorld, campaign: string, query: URLSearchParams): void {
  const like = world.tables.actors.find((a) => inPlay(a, campaign) && String(a.name).startsWith('Wren'))!;
  const add = (id: string, name: string, owner: unknown) => world.tables.actors.push({ ...like, id, name, owner_user_id: owner, portrait_asset_id: null });
  if (query.get('own') === 'two') add('town-ash', 'Ash of the Reeds', like.owner_user_id);
  const others = [...new Set(world.tables.actors.filter((a) => inPlay(a, campaign)).map((a) => a.owner_user_id))].filter((id) => id !== like.owner_user_id);
  if (query.get('people') === 'crowd') ['Brannoc', 'Cobb', 'Dunstan', 'Ermengarde', 'Fenn', 'Gorse', 'Hob the Lesser'].forEach((name, i) => add(`town-${i}`, name, others[0] ?? like.owner_user_id));
}

/** Who stands where, once the expedition has ended in the town, and the key's eye. */
export async function setTownMap(world: FakeWorld, made: { campaign: string; signed: CurrentUser; registry: ReturnType<typeof createAppRegistry> }, query: URLSearchParams): Promise<void> {
  const { campaign, signed, registry } = made;
  const run = async (command: Parameters<typeof runCommand>[3], input: unknown) => {
    const done = await runCommand(registry, world.db, signed, command, input as never);
    if (!done.ok) throw new Error(done.message);
  };
  if (query.get('key') === 'open') await run(showTownKey, { campaignId: campaign, place: toPlace(world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === 'lake-town' && !p.undone)!, null), shown: true });
  const how = query.get('people');
  if (!how) return;
  const people = world.tables.actors.filter((a) => inPlay(a, campaign));
  if (how === 'none') return people.forEach((person) => Object.assign(person, { status: 'retired' }));
  for (const [i, person] of people.entries()) {
    if (how === 'others' && String(person.name).startsWith('Wren')) continue;
    const at = how === 'crowd' || how === 'others' ? 'lake-inn' : ['lake-inn', 'lake-stair', 'lake-inn', 'lake-smithy'][i % 4];
    await run(moveInTown, { campaignId: campaign, who: [{ id: String(person.id), campaignId: campaign, ownerUserId: String(person.owner_user_id) }], to: `place:${at}` });
  }
}
