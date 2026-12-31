// The stand-in's copy of who is in an encounter of a town (#2278; …_town_2278_who_is_in_it.sql). Held to the database by
// townFightHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.who_is_in_encounter from 20270102001490_town_2278_who_is_in_it.sql
// mirrors: private.who_reads_hit from 20270102001620_town_last_repairs.sql
// mirrors: private.check_result_untold_to from 20270102001620_town_last_repairs.sql
// mirrors: private.who_reads_party_xp from 20270102001620_town_last_repairs.sql
import { madeAt, type ReturnTables, tripOfXp, tripUntold } from './townReturn.ts';

type Row = Record<string, unknown>;
interface Tables {
  waiting_encounters: Row[];
  actors: Row[];
}

/** The players of the characters picked for an encounter; null with nobody picked. */
const readersOf = (tables: Tables, card: Row | undefined): string[] | null =>
  Array.isArray(card?.who) ? [...new Set(tables.actors.filter((a) => (card.who as unknown[]).includes(a.id) && a.owner_type === 'user' && a.owner_user_id).map((a) => String(a.owner_user_id)))] : null;

/** By the encounter that stands; with none, by the last one undone that had characters picked. */
export const readersOfHit = (tables: Tables, hit: unknown): string[] | null => {
  const cards = tables.waiting_encounters.filter((w) => w.check_result_id === hit);
  return readersOf(tables, cards.filter((w) => !w.undone).at(-1) ?? cards.filter((w) => Array.isArray(w.who)).at(-1));
};

/** private.check_result_untold_to: with characters picked for its encounter, for all but their players; else, one of a trip that this reader, whose characters all stay, has not heard of yet. */
export function resultUntold(tables: ReturnTables, result: Row | undefined, reader: unknown): boolean {
  if (!result) return false;
  const readers = readersOfHit(tables, result.id);
  return readers ? !readers.includes(String(reader)) : tripUntold(tables, result.campaign_id, tables.expeditions.find((x) => x.id === result.expedition_id), madeAt(tables, result.id), reader);
}

/** A line on such a result, or on the words that the GM showed for it (private.event_readable). */
export function resultLineUntold(tables: ReturnTables & { check_results: Row[]; check_reveals: Row[] }, line: Row, reader: unknown): boolean {
  const id = line.target_table === 'check_results' ? line.target_id : line.target_table === 'check_reveals' ? tables.check_reveals.find((r) => r.id === line.target_id)?.check_result_id : undefined;
  return resultUntold(tables, id === undefined ? undefined : tables.check_results.find((r) => r.id === id), reader);
}

export const readersOfPartyXp = (tables: ReturnTables, line: Row): string[] | null => {
  const trip = tripOfXp(tables, line);
  if (!trip) return line.from_kind === 'encounter' ? readersOf(tables, tables.waiting_encounters.find((w) => w.id === line.from_ref)) : null;
  // Of a trip: with one who stays and has not heard of it, the others are named.
  const players = tables.members.filter((m) => m.campaign_id === trip.campaign_id && m.base_role !== 'gm').map((m) => String(m.user_id));
  const told = players.filter((player) => !tripUntold(tables, trip.campaign_id, trip, 0, player));
  return told.length < players.length ? told : null;
};

/** Who reads the Log's line of an answer or of an encounter's XP, where characters were picked; null: as any such line. */
export function fightLine(tables: ReturnTables, table: string, row: Row): { audience: 'group'; readers: string[]; owner: null } | null {
  const readers =
    table === 'party_xp_lines' ? readersOfPartyXp(tables, row) : table === 'encounter_answers' && row.kind !== 'reaction' ? readersOf(tables, tables.waiting_encounters.find((w) => w.id === row.encounter_id)) : null;
  return readers && { audience: 'group', readers, owner: null };
}

/** What private.waiting_encounter_rules keeps of the characters picked, once each: null for none said, or its refusal. */
export function pickedFor(tables: Tables, campaign: unknown, who: unknown): { who: string[] | null } | { refused: string } {
  if (!Array.isArray(who)) return { who: null };
  if (who.length === 0) return { refused: 'Pick who is in it.' };
  const inPlay = (id: unknown) => tables.actors.some((a) => a.id === id && a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && a.approval === 'approved' && (a.status ?? 'active') === 'active');
  return who.every(inPlay) ? { who: [...new Set(who.map(String))] } : { refused: 'Only a character in play in this campaign can be in it.' };
}

/** A card as the GM's part of the Scene sends it: `who` only where somebody was picked. */
export function cardInScene(card: Row): Row {
  const { who, ...rest } = card;
  return Array.isArray(who) ? card : rest;
}
