// The stand-in's copy of where a player's ways lead on the map they are shown (#2390). The map and the ways are the
// stand-in's own two reads, as the database's are its two; held to the database by
// src/testing/scenarios/mapWays.scenario.ts. The copy, checked by the function-lineage check:
// mirrors: public.map_ways_for_players from 20270102002230_town_2751_stayers_map_and_eyes.sql

type Row = Record<string, unknown>;
type Tables = Record<'assets' | 'places' | 'library_entries' | 'library_entry_secrets' | 'campaign_packs', Row[]>;

const idOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const onPicture = (value: unknown): boolean => typeof value === 'number' && value >= 0 && value <= 100;

export interface MapWaysParts {
  /** public.map_for_players and public.campaign_ways_on, as the person asking. */
  shownMaps: (campaign: unknown, asPlayer: unknown) => Row[];
  waysOn: (campaign: unknown, asPlayer: unknown) => Row[];
  currentVisit: (campaign: unknown, group: number) => Row | undefined;
  entryNow: (pack: unknown, entryId: unknown) => unknown;
  /** private.place_shown. */
  placeShown: (campaign: unknown, group: number, place: unknown) => boolean;
}

export function mapWays(tables: Tables, { shownMaps, waysOn, currentVisit, entryNow, placeShown }: MapWaysParts) {
  const wholeOf = (entry: Row): Row => ({ ...((entry.data ?? {}) as Row), ...((tables.library_entry_secrets.find((s) => s.id === entry.id)?.data ?? {}) as Row) });
  return ({ campaign, as_player }: Row): Row[] => {
    const ways = waysOn(campaign, as_player);
    return shownMaps(campaign, as_player).flatMap((shown) => {
      // The ways are the group's: the map of one who stays in a town has none (#2751).
      if (shown.town) return [];
      const copy = tables.assets.find((a) => a.id === shown.asset_id);
      const map = tables.library_entries.find((e) => e.id === copy?.map_entry_id && e.kind === 'map');
      const here = map && tables.places.find((p) => p.id === currentVisit(campaign, Number(shown.group_number))?.place_id && p.pack_id === map.pack_id && !p.undone);
      const pins = map && wholeOf(map).pins;
      if (!map || !here || !Array.isArray(pins)) return [];
      // No spot where the pack keeps for the GM what the place lies in.
      const keptIn = (named: unknown) => tables.library_entries.some((e) => e.pack_id === map.pack_id && e.kind === 'location' && [named, entryNow(map.pack_id, named)].includes(e.pack_entry_id) && 'parentId' in ((tables.library_entry_secrets.find((s) => s.id === e.id)?.data ?? {}) as Row));
      const pinOf = (named: unknown) => keptIn(named) ? undefined : (pins as (Row | null)[]).find((p) => !!p && [named, entryNow(map.pack_id, named)].includes(idOf(p.locationId)) && onPicture(p.x) && onPicture(p.y));
      const hereNow = entryNow(here.pack_id, here.pack_entry_id);
      const entries = tables.library_entries.filter((e) => e.pack_id === map.pack_id && e.kind === 'location' && [here.pack_entry_id, hereNow].includes(e.pack_entry_id));
      const open = entries.length > 0 && !entries.some((e) => 'parentId' in ((tables.library_entry_secrets.find((s) => s.id === e.id)?.data ?? {}) as Row));
      const attached = tables.campaign_packs.some((l) => l.campaign_id === campaign && l.pack_id === map.pack_id);
      const own = attached && open && placeShown(campaign, Number(shown.group_number), here.id) ? pinOf(here.pack_entry_id) : undefined;
      const ownRow = own ? [{ group_number: shown.group_number, route_id: null, x: own.x, y: own.y }] : [];
      const wayRows = ways.flatMap((way) => {
        const route = tables.library_entries.find((e) => e.id === way.route_id && e.pack_id === map.pack_id);
        if (way.group_number !== shown.group_number || way.elsewhere || !route) return [];
        const { from, to } = wholeOf(route);
        const pin = pinOf([here.pack_entry_id, hereNow].includes(idOf(from)) ? idOf(to) : idOf(from));
        return pin ? [{ group_number: way.group_number, route_id: way.route_id, x: pin.x, y: pin.y }] : [];
      });
      return [...ownRow, ...wayRows];
    });
  };
}
