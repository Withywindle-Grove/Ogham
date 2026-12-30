// The shops and services of the lake town for the layout checks (#2256; layoutTownPage.ts, its settings beside that file's own):
//   &trade=some       the setting has common ones: a jeweller, stores, a lens reader and a money changer;
//   &trade=many       with &places=many: each place of the town sells something, and ten common shops, one with a long name;
//   &trade=one        one common shop, and no place of the town sells anything;
//   &trip=1&read=names   a player's names get no answer; with `window.__namesWait = true` the next read never comes.
// Invented names only (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const service = (id: string, name: string, kind: string, more: Record<string, unknown> = {}) => ({ id, name, kind, note: '', ...more });
const STORES = service('stores', 'Stores', 'buy');
const SOME = [service('jeweller', 'Jeweller', 'sell'), STORES, service('lens', 'Lens reader', 'identify', { price: { gp: 5 } }), service('coins', 'Money changer', 'change', { fee: { share: 3, unit: 'percent' } })];
const MANY = ['Chandler', 'Cooper', 'Fishwife', 'Glass blower', 'Hatter', 'Net maker', 'Potter', 'Ropewalk stall', 'Buyer of Old Iron, Rope Ends, Broken Oars and Whatever the Lake Gives Back'].map((name, i) => service(`many-${i}`, name, i % 3 === 2 ? 'sell' : 'buy'));

/** What the setting says of towns; null without `trade`. */
export function tradeRules(query: URLSearchParams): (Record<string, unknown> & { id: string; name: string }) | null {
  const how = query.get('trade');
  if (!how) return null;
  return { id: 'lake-trade', name: 'Lake trade', settlement: { services: how === 'one' ? [STORES] : how === 'many' ? [...SOME, ...MANY] : SOME }, betweenAdventures: { coinChanging: true } };
}

/** With `trade=many` each of these places is a shop and a service. */
export const thatSell = <T extends object>(query: URLSearchParams, places: readonly T[]): (T & { offers?: string[] })[] => places.map((place) => (query.get('trade') === 'many' ? { ...place, offers: ['shop', 'service'] } : place));

/** `read=names`: the names of a town where a group stands get no answer. */
export function holdNames(world: FakeWorld, query: URLSearchParams): void {
  if (query.get('read') !== 'names') return;
  const page = window as unknown as { __namesWait?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const none = () => (page.__namesWait ? new Promise<never>(() => undefined) : Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }));
  Object.assign(world.db, { rpc: (name: string, args: unknown) => (name === 'town_names_for_players' ? none() : rpc(name, args)) });
}
