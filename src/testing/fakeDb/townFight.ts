// The stand-in's copy of who is in an encounter of a town (#2278; …_town_2278_who_is_in_it.sql). Held to the database by
// townFightHidden.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.who_is_in_encounter from 20270102001490_town_2278_who_is_in_it.sql
// mirrors: private.who_reads_hit from 20270102001490_town_2278_who_is_in_it.sql
// mirrors: private.who_reads_party_xp from 20270102001490_town_2278_who_is_in_it.sql
type Row = Record<string, unknown>;
interface Tables {
  waiting_encounters: Row[];
  actors: Row[];
}

/** The players of the characters picked for an encounter; null with nobody picked. */
const readersOf = (tables: Tables, card: Row | undefined): string[] | null =>
  Array.isArray(card?.who) ? [...new Set(tables.actors.filter((a) => (card.who as unknown[]).includes(a.id) && a.owner_type === 'user' && a.owner_user_id).map((a) => String(a.owner_user_id)))] : null;

export const readersOfHit = (tables: Tables, hit: unknown): string[] | null =>
  readersOf(tables, tables.waiting_encounters.filter((w) => w.check_result_id === hit && Array.isArray(w.who)).at(-1));

export const readersOfPartyXp = (tables: Tables, line: Row): string[] | null => (line.from_kind === 'encounter' ? readersOf(tables, tables.waiting_encounters.find((w) => w.id === line.from_ref)) : null);

/** Who reads the Log's line of an answer or of an encounter's XP, where characters were picked; null: as any such line. */
export function fightLine(tables: Tables, table: string, row: Row): { audience: 'group'; readers: string[]; owner: null } | null {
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
