// The stand-in's copy of a map's title as players read it (#2037; …_scene_2037_map_titles.sql), and of the app's one read
// of the maps and handouts a person may see. Held to the database by src/testing/scenarios/mapTitles.scenario.ts. The
// copies, checked by the function-lineage check:
// mirrors: private.place_known from 20261226010115_scene_2037_map_titles.sql
// mirrors: private.told_title from 20261226010115_scene_2037_map_titles.sql
// mirrors: private.title_is_told from 20261226010115_scene_2037_map_titles.sql
// mirrors: public.shown_images from 20261226010115_scene_2037_map_titles.sql

type Row = Record<string, unknown>;

/** What the copy asks of the stand-in it is part of. */
export interface MapTitleParts {
  me(): unknown;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** private.group_read_as, for each group: the numbers the reader (or the player the GM reads as) has a character in. */
  readersGroups(campaign: unknown, asPlayer: unknown): number[];
  placeShown(campaign: unknown, group: number, place: unknown): boolean;
  visits(campaign: unknown, group: number, place: unknown): Row[];
  /** private.known_entry_name: what the group reads as the name of a pack's place, or null while it does not know it. */
  knownName(campaign: unknown, group: number, pack: unknown, entry: Row): string | null;
  plain(value: string): string;
}

const trimmed = (value: unknown): string => String(value ?? '').trim();

export function mapTitles(tables: { assets: Row[]; places: Row[]; members: Row[]; library_entries: Row[]; campaign_packs: Row[] }, of: MapTitleParts) {
  /** private.place_known: one of the groups came to the place on a visit that stands, or something of it is shown to it. */
  const isKnown = (campaign: unknown, groups: readonly number[], place: unknown): boolean => groups.some((n) => of.visits(campaign, n, place).length > 0 || of.placeShown(campaign, n, place));
  /** private.told_title: the map's title as these groups may read it; `here`, the place they are at. '' for none. */
  const toldTitle = (campaign: unknown, map: Row, groups: readonly number[], here?: unknown): string => {
    const title = String(map.name ?? '');
    const live = tables.places.filter((p) => p.campaign_id === campaign);
    const ofIt = live
      .filter((p) => !p.undone && (p.id === here || p.map_asset_id === map.id))
      .map((p) => ({
        id: String(p.id),
        own: trimmed(p.name),
        told: trimmed(p.players_name),
        atIt: here !== undefined && p.id === here,
        known: isKnown(campaign, groups, p.id),
        lastAt: groups.flatMap((n) => of.visits(campaign, n, p.id).map((v) => String(v.created_at))).sort().at(-1) ?? '',
      }));
    const holds = (name: string) => name !== '' && title.toLowerCase().includes(name.toLowerCase());
    const same = (one: unknown, other: unknown) => trimmed(one).toLowerCase() === trimmed(other).toLowerCase();
    const renamed = (own: unknown, told: unknown) => trimmed(told) !== '' && !same(own, told);
    const packs = [...live.filter((p) => ofIt.some((o) => o.id === p.id)), ...tables.campaign_packs.filter((cp) => cp.campaign_id === campaign)].map((p) => p.pack_id);
    const madeFrom = (entry: Row) => live.some((m) => !m.undone && m.pack_id === entry.pack_id && m.pack_entry_id === entry.pack_entry_id);
    const playersNameOf = (entry: Row) => (((entry.data ?? {}) as Row).playerView as Row | undefined)?.name;
    // The places of those packs that the GM has not made and whose name the title holds.
    const unmade = tables.library_entries.filter((e) => e.kind === 'location' && packs.includes(e.pack_id) && holds(trimmed(e.name)) && !madeFrom(e));
    // The places whose name is the whole title, each with whether they know it: the title is told when they know one.
    const named = [
      ...live.filter((p) => same(p.name, title)).map((p) => p.id === here || isKnown(campaign, groups, p.id)),
      ...unmade.filter((e) => same(e.name, title)).map((e) => groups.some((n) => of.knownName(campaign, n, e.pack_id, e) !== null)),
    ];
    const hidden =
      ofIt.some((p) => holds(p.own) && (renamed(p.own, p.told) || !(p.atIt || p.known))) ||
      live.some((p) => renamed(p.name, p.players_name) && holds(trimmed(p.name))) ||
      unmade.some((e) => renamed(e.name, playersNameOf(e))) ||
      (named.length > 0 && !named.includes(true));
    if (!hidden) return of.plain(title);
    const [known] = ofIt.filter((p) => p.atIt || p.known).sort((a, b) => Number(b.atIt) - Number(a.atIt) || b.lastAt.localeCompare(a.lastAt) || a.id.localeCompare(b.id));
    return of.plain(known ? known.told || known.own : '');
  };
  return {
    toldTitle,
    /** private.title_is_told: whether the map's stored title is the one the reader is told. */
    titleIsTold: (map: Row): boolean => toldTitle(map.campaign_id, map, of.readersGroups(map.campaign_id, null)) === map.name,
    /** public.shown_images. */
    shownImages: (campaign: unknown, asPlayer: unknown): Row[] => {
      const allowed = asPlayer == null ? of.isMember(campaign) : of.isGm(campaign) && tables.members.some((m) => m.campaign_id === campaign && m.user_id === asPlayer);
      if (!allowed) return [];
      const gm = asPlayer == null && of.isGm(campaign);
      const person = asPlayer ?? of.me();
      const groups = of.readersGroups(campaign, asPlayer);
      return tables.assets
        .filter((a) => a.campaign_id === campaign && (a.kind === 'map' || a.kind === 'handout'))
        .filter((a) => gm || a.visibility === 'all' || (a.visibility === 'users' && ((a.visible_to as unknown[] | undefined) ?? []).includes(person)))
        // Made in one instant, as rows of a test here can be: in the order made (the database goes by id).
        .sort((x, y) => String(x.created_at ?? '').localeCompare(String(y.created_at ?? '')))
        .map((a) =>({ id: a.id, name: gm ? a.name : a.kind === 'map' ? toldTitle(campaign, a, groups) : of.plain(String(a.name ?? '')), kind: a.kind }));
    },
  };
}
