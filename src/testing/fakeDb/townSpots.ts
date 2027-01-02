// The stand-in's copy of where the places that a player can name stand on the town's map they are shown (#2250). The map,
// the town and the names are the stand-in's own three reads, as the database's are its three; held to the database by
// src/testing/scenarios/townSpots.scenario.ts. The copy, checked by the function-lineage check:
// mirrors: public.town_spots_for_players from 20270102002230_town_2751_stayers_map_and_eyes.sql

type Row = Record<string, unknown>;
type Tables = Record<'assets' | 'places' | 'library_entries' | 'library_entry_secrets', Row[]>;

const onPicture = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 100;

export interface TownSpotsParts {
  /** public.map_for_players, as the person asking. */
  shownMaps: (campaign: unknown, asPlayer: unknown) => Row[];
  /** private.town_of_group. */
  townOfGroup: (campaign: unknown, group: number) => Row | undefined;
  /** private.town_names_to, for the person asking or the player the GM reads as. */
  namesTo: (town: Row, asPlayer: unknown) => Row[];
  /** private.town_key_now. */
  keyNow: (town: Row, key: string) => string;
}

export function townSpots(tables: Tables, { shownMaps, townOfGroup, namesTo, keyNow }: TownSpotsParts) {
  return ({ campaign, as_player }: Row): Row[] =>
    shownMaps(campaign, as_player).flatMap((shown) => {
      const copy = tables.assets.find((a) => a.id === shown.asset_id);
      const map = tables.library_entries.find((e) => e.id === copy?.map_entry_id && e.kind === 'map');
      // The town of the group, or the one where the reader's character stays (#2751).
      const town = shown.town ? tables.places.find((p) => p.id === shown.town) : townOfGroup(campaign, Number(shown.group_number));
      if (!map || !town || town.pack_id !== map.pack_id) return [];
      const { pins } = { ...((map.data ?? {}) as Row), ...((tables.library_entry_secrets.find((s) => s.id === map.id)?.data ?? {}) as Row) };
      const pinned = (Array.isArray(pins) ? (pins as (Row | null)[]) : []).flatMap((pin) =>
        pin && typeof pin.locationId === 'string' && onPicture(pin.x) && onPicture(pin.y) ? [{ key: keyNow(town, `place:${pin.locationId.trim()}`), x: pin.x, y: pin.y }] : [],
      );
      return namesTo(town, as_player)
        .filter((name) => name.common !== true)
        .map((name) => String(name.entry_key))
        .sort()
        .flatMap((key) => {
          const pin = pinned.find((p) => p.key === key);
          return pin ? [{ group_number: shown.group_number, entry_key: key, x: pin.x, y: pin.y, stays_in: shown.town ?? null }] : [];
        });
    });
}
