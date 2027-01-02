// The stand-in's copy of the names of a town (#2243; …_town_2243_names.sql): the town a group is in, the eyes that name its
// places, the key of its map, and the setting's common shops and services. Held to the database by
// src/testing/scenarios/townNames.scenario.ts and townNamesRules.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.town_of_group from 20270102001710_town_2243_names.sql
// mirrors: private.town_services from 20270102001990_town_middle_repairs.sql
// mirrors: private.town_common_rows from 20270102001810_town_2266_money_changer.sql
// mirrors: private.coin_changing from 20270102001810_town_2266_money_changer.sql
// mirrors: private.has_stored_place from 20270102001810_town_2266_money_changer.sql
// mirrors: private.town_names from 20270102001710_town_2243_names.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import { readTown, type TownService } from '../../modules/expedition/town.ts';
import { mapKeyOf, offersOf, readStoredPlaces, stackedList, type StoredPlace } from '../../modules/expedition/townFields.ts';
import { campaignChoices, entryInPlay } from './entriesInPlay.ts';

type Row = Record<string, unknown>;

export interface TownNameParts {
  /** private.town_visit. */
  townVisit(campaign: unknown, group: number): Row | undefined;
  /** private.place_chain_whole. */
  chain(pack: unknown, entryId: unknown): Row[];
  /** private.location_now. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  /** private.town_place_name, by the key of the place. */
  nameOf(town: Row, key: string, listed: string): { name: string; mapNumber: string | null } | null;
  plainText(words: string): string;
}

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const same = (a: string, b: string) => a !== '' && a.toLowerCase() === b.toLowerCase();
/** An eye that is neither true nor false is not set. */
const eyeOf = (value: unknown): boolean | undefined => (String(value) === 'true' ? true : String(value) === 'false' ? false : undefined);
const isOn = (value: unknown) => value !== undefined && value !== null && value !== false;

export function townNames(tables: Record<string, Row[]>, parts: TownNameParts) {
  const secretsOf = (entry: Row): Row => (tables.library_entry_secrets!.find((s) => s.id === entry.id)?.data ?? {}) as Row;
  const wholeOf = (entry: Row): Row => ({ ...(entry.data as Row), ...secretsOf(entry) });
  const idNow = (pack: unknown, entryId: unknown) => parts.entryNow(pack, entryId)?.pack_entry_id;

  const townOfGroup = (campaign: unknown, group: number): Row | undefined => {
    const visit = parts.townVisit(campaign, group);
    const here = visit && tables.places!.find((p) => p.id === visit.place_id && !p.undone);
    if (!here) return undefined;
    const around = here.pack_id ? parts.chain(here.pack_id, here.pack_entry_id).slice(1) : [];
    const towns = [
      here,
      ...around.flatMap((entry) => tables.places!.filter((t) => t.campaign_id === campaign && t.pack_id === here.pack_id && !t.undone && t.id !== here.id && idNow(t.pack_id, t.pack_entry_id) === entry.pack_entry_id)),
    ];
    return towns.find((t) => !!t.settlement) ?? towns.find((t) => !!t.safety);
  };

  const setsOf = (campaign: unknown): Row[] => {
    const homebrew = (cp: Row) => (tables.packs!.find((p) => p.id === cp.pack_id)?.kind === 'homebrew' ? 1 : 0);
    return tables.campaign_packs!
      .filter((cp) => cp.campaign_id === campaign)
      .sort((x, y) => homebrew(x) - homebrew(y) || Number(x.priority ?? 0) - Number(y.priority ?? 0))
      .flatMap((cp) => tables.library_entries!.filter((e) => e.pack_id === cp.pack_id && e.kind === 'rulesSet'));
  };
  const coinChanging = (campaign: unknown): boolean => readBetweenAdventures(setsOf(campaign).map(wholeOf), campaignChoices(tables, campaign)).coinChanging;
  /** A stored place that the pack keeps for the GM is none here. */
  const storedPlace = (campaign: unknown): StoredPlace | undefined => {
    const marked = setsOf(campaign).map((e): Row => {
      const downtime = wholeOf(e).downtime as { storedPlaces?: Row[] } | undefined;
      return Array.isArray(downtime?.storedPlaces) ? { ...wholeOf(e), downtime: { storedPlaces: downtime.storedPlaces.map((s) => ({ ...s, kept: 'downtime' in secretsOf(e) })) } } : wholeOf(e);
    });
    const storedPlaces = stackedList(marked, 'downtime', 'storedPlaces').filter((s) => !s.kept);
    return readStoredPlaces([{ downtime: { storedPlaces } }], campaignChoices(tables, campaign))[0];
  };

  /** private.town_services; `shown`: its eye is open; `written`: its price as the pack has it. */
  const servicesOf = (town: Row): (TownService & { shown: boolean; written: unknown })[] => {
    const sets = setsOf(town.campaign_id);
    const raw = stackedList(sets.map(wholeOf), 'settlement', 'services');
    const kept = new Set(sets.filter((e) => 'settlement' in secretsOf(e)).flatMap((e) => ((wholeOf(e).settlement as { services?: Row[] }).services ?? []).map((s) => words(s.id))));
    const size = words((town.settlement as Row | null)?.size).toLowerCase();
    const state = (town.town ?? {}) as Record<string, { shown?: boolean }>;
    return (readTown(sets.map(wholeOf), campaignChoices(tables, town.campaign_id))?.services ?? [])
      .filter((s) => s.kind !== 'other' && !kept.has(s.id))
      .filter((s) => !size || !s.sizes?.length || s.sizes.some((z) => z.toLowerCase() === size))
      .filter((s) => s.kind !== 'change' || coinChanging(town.campaign_id) || !!storedPlace(town.campaign_id))
      .map((s) => ({ ...s, shown: eyeOf(state[`service:${s.id}`]?.shown) ?? town.common_shut !== true, written: raw.find((r) => words(r.id) === s.id)?.price }));
  };
  const commonRows = (town: Row): Row[] =>
    servicesOf(town)
      .filter((s) => s.shown)
      .map((s) => {
        const shop = s.kind === 'buy' || s.kind === 'sell';
        return { entry_key: `service:${s.id}`, name: parts.plainText(s.name), map_number: null, in_key: false, listed: true, shop, service: !shop, common: true };
      });

  /** The places and the bare lines that the key's eye names: by the id a place has now, its mark where it has no number. */
  const inKey = (town: Row, ownIds: unknown[], eyes: ReadonlyMap<string, unknown>): { may: Map<string, string | null>; bare: { mark: string; name: string }[] } => {
    const may = new Map<string, string | null>();
    if (town.key_shown !== true || !town.pack_id || !tables.campaign_packs!.some((cp) => cp.campaign_id === town.campaign_id && cp.pack_id === town.pack_id)) return { may, bare: [] };
    const made = (entryId: unknown) => tables.places!.filter((m) => m.campaign_id === town.campaign_id && m.pack_id === town.pack_id && !m.undone && m.pack_entry_id === entryId);
    const playersName = (e: Row) => words(((e.data as Row).playerView as Row | undefined)?.name);
    const all = tables.library_entries!
      .filter((e) => e.pack_id === town.pack_id && e.kind === 'location' && !ownIds.includes(e.pack_entry_id))
      .map((e) => {
        const whole = wholeOf(e);
        const nameKept = 'name' in secretsOf(e) && !playersName(e) && !made(e.pack_entry_id).some((m) => words(m.players_name));
        return { e, whole, id: String(e.pack_entry_id), child: ownIds.includes(words(whole.parentId)), number: words(whole.key), hidden: isOn(whole.hiddenUntilSearched) || isOn(whole.hidden) || nameKept };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
    const asked = new Map<string, string | null>(all.filter((p) => p.child && p.number).map((p) => [p.id, null]));
    const lines = tables.library_entries!
      .filter((m) => m.pack_id === town.pack_id && m.kind === 'map' && Array.isArray((m.data as Row).locationIds) && ((m.data as Row).locationIds as unknown[]).some((id) => ownIds.includes(id)) && entryInPlay(tables, town.campaign_id, m))
      .flatMap((m) => mapKeyOf(m.data));
    const bare: { mark: string; name: string }[] = [];
    for (const line of lines) {
      const met = all.filter((p) => (p.child && p.number === line.mark) || same(line.name, words(p.whole.name)) || same(line.name, words((p.whole.playerView as Row | undefined)?.name)));
      const first = met.find((p) => p.child) ?? met[0];
      if (!first) {
        if (!bare.some((b) => b.mark === line.mark && same(b.name, line.name))) bare.push(line);
      } else if (!asked.has(first.id)) asked.set(first.id, line.mark);
    }
    for (const [id, mark] of asked) {
      const place = all.find((p) => p.id === id)!;
      const insideHidden = !place.child && parts.chain(town.pack_id, id).slice(1).some((up) => all.some((p) => p.e === up && p.hidden && !eyes.has(p.id)));
      if (!eyes.has(id) && (place.hidden || insideHidden)) continue;
      if (entryInPlay(tables, town.campaign_id, place.e, made(id).length > 0)) may.set(id, mark);
    }
    return { may, bare };
  };

  const namesOf = (town: Row): Row[] => {
    const here = town.pack_id ? parts.entryNow(town.pack_id, town.pack_entry_id) : undefined;
    const claims = here ? (((wholeOf(here).replaces as unknown[] | undefined) ?? []).map(words)) : [];
    const ownIds = [town.pack_entry_id, here?.pack_entry_id, ...claims].filter(Boolean);
    const shown = Object.entries((town.town ?? {}) as Record<string, { name: string; kind?: string; shown?: boolean }>).filter(([, e]) => e.shown === true);
    const eyes = new Map<string, { name: string; kind?: string }>();
    const handMade: Row[] = [];
    for (const [key, entry] of shown.sort(([a], [b]) => a.localeCompare(b))) {
      if (key.startsWith('place:') && town.pack_id) {
        const stored = key.slice('place:'.length);
        const id = String(idNow(town.pack_id, stored) ?? stored);
        if (!eyes.has(id) || id === stored) eyes.set(id, entry);
      } else if (!/^(service|lodging):/.test(key)) {
        handMade.push({ entry_key: key, name: parts.plainText(entry.name), map_number: null, in_key: false, listed: true, shop: entry.kind === 'shop', service: false, common: false });
      }
    }
    const { may, bare } = inKey(town, ownIds, eyes);
    const placed = [...new Set([...eyes.keys(), ...may.keys()])].flatMap((id): Row[] => {
      const eye = eyes.get(id);
      const entry = parts.entryNow(town.pack_id, id);
      const read = parts.nameOf(town, `place:${id}`, eye?.name ?? words((entry?.data as Row | undefined)?.name));
      const number = read?.mapNumber ?? may.get(id) ?? null;
      if (!read?.name || (!eye && !number)) return [];
      const offers = entry ? offersOf(entry.data as Row) : [];
      const says = !!entry && 'offers' in wholeOf(entry);
      return [{
        entry_key: `place:${id}`, name: parts.plainText(read.name), map_number: number, in_key: !!number && may.has(id), listed: !!eye,
        shop: !!eye && (says ? offers.includes('shop') : eye.kind === 'shop'), service: !!eye && offers.includes('service'), common: false,
      }];
    });
    const printed = bare.map((l): Row => ({ entry_key: `key:${l.mark}:${l.name.toLowerCase()}`, name: parts.plainText(l.name), map_number: l.mark, in_key: true, listed: false, shop: false, service: false, common: false }));
    return [...placed, ...printed, ...handMade, ...commonRows(town)].sort(
      (a, b) => Number(a.common) - Number(b.common) || String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()) || String(a.entry_key).localeCompare(String(b.entry_key)),
    );
  };

  /** The rows of public.town_names_for_players for these groups. */
  const forGroups = (campaign: unknown, groups: readonly number[]): Row[] =>
    groups.flatMap((group) => {
      const town = townOfGroup(campaign, group);
      return town ? namesOf(town).map((row) => ({ group_number: group, ...row })) : [];
    });
  return { forGroups, townOfGroup, namesOf, servicesOf, coinChanging, storedPlace };
}
