// The town as a player knows it, from two parts of the players' reads (#2247; docs/specs/town.md, "What each player may
// read"; supabase/migrations/20270102000270_town_2247_players_read.sql): `town`, where the reader's own characters are, which
// each change sends; and `town_known`, the lists of the town, which only the larger reads send. The database decides what is
// sent: a place with nothing open to the reader has no id here, and nothing says that more exists. The open words of both
// parts are among the Scene's own (`PlayersScene.bookRows`), by the same place's id.
import { readShopAsks, type ShopAsk } from '../requests/townOrders.ts';
import { serviceAsksIn, type ServiceAsk } from '../requests/townServiceAsks.ts';
import { saleAsksIn, type SaleAsk } from '../requests/townSell.ts';
import { readPlayersRules, type PlayersRule } from './placeRules.ts';
import { readPlayersArrivals, type PlayersArrival } from './townArrival.ts';
import { readTownNames, type TownName } from './townNames.ts';
import { readWhereabouts, type Whereabouts } from './townWhere.ts';

/** The place where one of the reader's own characters is: the town's own page, or a place in the town. */
export interface PlaceInTown {
  /** The campaign's place, which the open words name too; null: nothing there is open to the reader. */
  placeId: string | null;
  /** Its name for players, also with nothing open there (#2248); null: no name to tell, or an answer kept from before. */
  name: string | null;
  /** Its rules, narrowest first; none while nothing there is open. */
  rules: Omit<PlayersRule, 'group'>[];
}

export interface PlayersTown {
  /** The characters in the towns where one of the reader's own is, by character; null: not read yet since a change. */
  where: Map<string, Whereabouts> | null;
  /** What the reader can name in each of those towns, by the town's id (a town with none is not in the map); null: as `where`. */
  names: Map<string, TownName[]> | null;
  /** Where each of the reader's own characters in a town is, by character. */
  here: Map<string, PlaceInTown>;
  /** What the reader's own characters asked for, were offered or ordered at the shops of the town they are in (#2261), the first asked first. */
  orders: ShopAsk[];
  /** What they asked the shops of that town to buy, and were offered for it (#2263), the first asked first. */
  sales: SaleAsk[];
  /** The services that they asked for in that town, and were offered (#2680), the first asked first. */
  services: ServiceAsk[];
  /** The arrivals that wait for the GM's answer, of the groups that the reader's own characters are in (#2252). */
  arrivals: PlayersArrival[];
}

type Row = Record<string, unknown>;
const rowsOf = (part: unknown, name: string): Row[] => {
  const rows = part && typeof part === 'object' ? (part as Row)[name] : null;
  return Array.isArray(rows) ? (rows as Row[]) : [];
};

/** The two parts as sent, turned into what the page draws from; an answer without them reads as no town. Pure. */
export function playersTownOf(part: unknown, known: unknown): PlayersTown {
  const waits = (name: string) => known === null || (typeof known === 'object' && (known as Row)[name] === null);
  const names = rowsOf(known, 'names');
  return {
    where: waits('where') ? null : readWhereabouts(rowsOf(known, 'where')),
    names: waits('names')
      ? null
      : new Map([...new Set(names.map((n) => String(n.town_id)))].map((town) => [town, readTownNames(names.filter((n) => String(n.town_id) === town).map((n) => ({ ...n, group_number: 0 }))).get(0) ?? []])),
    here: new Map(
      rowsOf(part, 'here').map((row) => [
        String(row.actor_id),
        { placeId: row.place_id ? String(row.place_id) : null, name: row.place_name ? String(row.place_name) : null, rules: readPlayersRules(rowsOf(row, 'rules')).map(({ placeName, name, blocks, button }) => ({ placeName, name, blocks, button })) },
      ]),
    ),
    orders: readShopAsks(rowsOf(part, 'orders')),
    sales: saleAsksIn(rowsOf(part, 'orders')),
    services: serviceAsksIn(rowsOf(part, 'orders')),
    arrivals: readPlayersArrivals(rowsOf(part, 'arrival')),
  };
}

/** The open words that the two parts hold, in the shape of public.scene_place_rows. Pure. */
export const townRowsOf = (part: unknown, known: unknown): Row[] => [...rowsOf(part, 'rows'), ...rowsOf(known, 'rows')];

const markOf = (part: unknown) => (part && typeof part === 'object' ? (part as Row).mark : undefined);
/**
 * What a page may keep of the larger read's parts under a newer small answer, until the next larger one. `town_known`: gone
 * when its mark is not the small answer's, since something of it is not the reader's to read any more, or there is more; and
 * the places it told of go from the visited places with it. After a change of the place, who is where waits: nobody stands
 * where they left. Null: nothing changes, and all of it may stay. Pure.
 */
export function townUnder(before: Row, small: Row, placeChanged: boolean): Row | null {
  const known = before.town_known;
  if (markOf(known) !== markOf(small.town)) {
    const told = new Set(townRowsOf(before.town, known).map((r) => r.place_id));
    return { town_known: null, visited_place_names: rowsOf(before, 'visited_place_names').filter((r) => !told.has(r.place_id)) };
  }
  return placeChanged && known && typeof known === 'object' ? { town_known: { ...known, where: null } } : null;
}
