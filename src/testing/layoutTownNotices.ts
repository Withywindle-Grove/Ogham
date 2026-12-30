// What stands over the card of a town's page in the layout checks (layoutTownPage.ts; #2273, #2274, #2680). What the database
// would send is made here; the rules behind it are tested on the stand-in (src/app/townPagesRest.test.tsx). Invented names.
//   &rest=resting|waking   on the player's page: they rest until a dawn, or wake after a night and a full day;
//   &asks=two|long         on the GM's page: two asks for a service, by a line's name and in the player's own words, or one
//                          with a long name and long words.
import type { FakeWorld } from './fakeDb.ts';

const DAY = 86400;
const DAWN = 6 * 3600;

const ask = (actor: string, more: Record<string, unknown>) => ({
  id: 'ask-map', version: 1, actor_id: actor, name: 'A map copied', words: null, state: 'waiting', price: null, thing: false, on_item: false,
  key: 'place:lake-inn', place: 'The Drowned Bell', ref: 'service:bell:map', town_id: 'town-lake', note: 'Drawn by lamplight; the ink takes a night to dry.', per: 'each', ask: { from: { sp: 2 }, to: { sp: 9 } }, ...more,
});

/** The setting's coins, so that the answer to an ask has a box for each. */
export const LAKE_COINS = { id: 'lake-coins', name: 'Lake coins', currency: [{ key: 'gp', label: 'heron', valueInBase: 100 }, { key: 'sp', label: 'perch', valueInBase: 10 }, { key: 'cp', label: 'smelt', valueInBase: 1 }] };

/** Puts these answers in the place of the database's, for the character `actor`. */
export function townNotices(world: FakeWorld, actor: string, query: URLSearchParams): void {
  const [rest, asks] = [query.get('rest'), query.get('asks')];
  if (!rest && !asks) return;
  const own = ask(actor, { id: 'ask-words', name: '', words: asks === 'long' ? 'Somebody who can read the letters on the inside of a drowned bell, and who will swear before the Reeve never to tell what they say' : 'A poem for my sister', ref: '', note: '', per: '', ask: null });
  const answers: Record<string, unknown> = {
    ...(rest === 'resting' ? { town_rest_for_players: { mine: { id: 'rest-1', kind: 'day', began: 14 * DAY, ends: 15 * DAY + DAWN }, sleep: null, day: null } } : {}),
    ...(rest === 'waking' ? { town_rest_for_players: { mine: null, sleep: null, day: null }, town_waking: { hp: 18, max: 24, heals: [{ id: 'n1', what: 'night', at: 15 * DAY + DAWN, heal: 1 }, { id: 'd1', what: 'day', at: 15 * DAY + DAWN, heal: '1d3', least: 1, most: 3 }], prepare: false } } : {}),
    ...(asks === 'two' ? { service_asks_for_gm: [ask(actor, {}), own] } : {}),
    ...(asks === 'long' ? { service_asks_for_gm: [own] } : {}),
  };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name in answers ? Promise.resolve({ data: answers[name], error: null }) : rpc(name, args)) });
}
