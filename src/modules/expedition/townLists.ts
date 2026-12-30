// The lists of shops and of services in a town (#2256; docs/specs/town.md, TWN3 and TWN7; mockups M85 to M87, approved
// 2026-12-27). Pure: the page gives what its reader has, and draws the rows. The town's own places first, by their number
// on the map, then the common ones of the setting.
//   A player's rows are made of the names they were sent and nothing else: a hidden shop is not among them, so its list is
//   the list of a town that has none (L2, L5).
//   The GM's are made of the pack and the setting, by the rules of `private.town_services` and `private.town_names`.
import { inTownOrder, type ServiceKind, type TownRules } from './town.ts';
import type { PlaceOffer } from './townFields.ts';
import type { TownName } from './townNames.ts';

export type TownListKind = 'shops' | 'services';
export const TOWN_LISTS: readonly TownListKind[] = ['shops', 'services'];
/** What a pop-up of a town is for: a place's offer, the exchange of coins, or how a character lives there. */
export type CounterKind = PlaceOffer | 'change' | 'lifestyle';

/** What a common one of each kind is; one of kind `other` is a thing to do and stands in no list. */
const COUNTERS: Record<ServiceKind, CounterKind | null> = { buy: 'shop', sell: 'shop', identify: 'service', store: 'service', loan: 'service', change: 'change', other: null };

/** A common shop or service of the setting. */
export interface CommonOne {
  key: string;
  name: string;
  kind: ServiceKind | 'lifestyle';
  counter: CounterKind;
}

export interface TownListRow {
  /** `TownName.key`. */
  key: string;
  number: string | null;
  name: string;
  /** Null: a place of the town's own, which Move on goes to. */
  common: CommonOne | null;
}
export type TownLists = Record<TownListKind, readonly TownListRow[]>;

/** Lifestyle, the last row of Services (#2275; M98, M102): the setting's own, in every town, and no place's. It has no eye. */
export const LIFESTYLE_ROW: TownListRow = { key: 'lifestyle', number: null, name: 'Lifestyle', common: { key: 'lifestyle', name: 'Lifestyle', kind: 'lifestyle', counter: 'lifestyle' } };
export const withLifestyle = (lists: TownLists, has: boolean): TownLists => (has ? { ...lists, services: [...lists.services, LIFESTYLE_ROW] } : lists);

const listOf = (counter: CounterKind): TownListKind => (counter === 'shop' ? 'shops' : 'services');
const commonsOf = (rules: TownRules | null): CommonOne[] =>
  (rules?.services ?? []).flatMap(({ id, name, kind }) => {
    const counter = COUNTERS[kind];
    return counter ? [{ key: `service:${id}`, name, kind, counter }] : [];
  });

/** What the setting says of towns, for one that neither changes coins nor stores them: its money changer has nothing to do. */
export const withoutChanger = (rules: TownRules | null): TownRules | null => rules && { ...rules, services: rules.services.filter((s) => s.kind !== 'change') };

/** The setting's common ones that a town of this size has (`size` '': nobody said, so all). */
export function commonInTown(rules: TownRules | null, size: string): CommonOne[] {
  const has = size.trim().toLowerCase();
  const here = (rules?.services ?? []).filter(({ sizes }) => !has || !sizes?.length || sizes.some((s) => s.trim().toLowerCase() === has));
  return rules ? commonsOf({ ...rules, services: here }) : [];
}

const ordered = (rows: readonly TownListRow[]): TownListRow[] => [
  ...inTownOrder(rows.filter((row) => !row.common), (row) => row.number, (row) => row.name),
  ...inTownOrder(rows.filter((row) => row.common), () => null, (row) => row.name),
];

/** A player's lists, of the names of the town that they were sent. `rules` says what kind a common one is; one it does not know stands in no list. */
export function playersLists(names: readonly TownName[], rules: TownRules | null): TownLists {
  const kinds = new Map(commonsOf(rules).map((one) => [one.key, one]));
  const rows = (which: 'shop' | 'service') =>
    ordered(
      names.flatMap((n): TownListRow[] => {
        const common = kinds.get(n.key);
        if (!n[which] || (n.common && !common)) return [];
        return [{ key: n.key, number: n.mapNumber, name: n.name, common: n.common && common ? { ...common, name: n.name } : null }];
      }),
    );
  return { shops: rows('shop'), services: rows('service') };
}

/** The GM's lists: every place of the town that offers a shop or a service, and the common ones, whatever their eyes. */
export function gmsLists(places: readonly { key: string; number: string | null; name: string; offers: readonly PlaceOffer[] }[], common: readonly CommonOne[]): TownLists {
  const rows = (which: TownListKind, offer: PlaceOffer) =>
    ordered([
      ...places.filter((place) => place.offers.includes(offer)).map(({ key, number, name }): TownListRow => ({ key, number, name, common: null })),
      ...common.filter((one) => listOf(one.counter) === which).map((one): TownListRow => ({ key: one.key, number: null, name: one.name, common: one })),
    ]);
  return { shops: rows('shops', 'shop'), services: rows('services', 'service') };
}
