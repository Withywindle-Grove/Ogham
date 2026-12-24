// The stand-in's copy of who gave a sent hook, and of the GM ending one (#1728; …_hook_1728_giver_and_end.sql;
// #1951, …_hook_1951_giver_guard.sql; #2058, a person's name for players). Held to the database by src/testing/scenarios/sentHooks.scenario.ts. The copies,
// checked by the function-lineage check:
// mirrors: private.keep_send_giver from 20261226010405_scene_2058_person_box.sql
// mirrors: public.end_hook from 20261223110000_hook_1728_giver_and_end.sql
import { playersAlias } from './personNames.ts';

type Row = Record<string, unknown>;

export interface SentHookTables {
  hook_sends: Row[];
  hook_send_givers: Row[];
  hook_send_ends: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
}

/** The tables only the database's own functions write. */
export const SENT_HOOK_TABLES: readonly string[] = ['hook_send_givers', 'hook_send_ends'];

/** Their access rules: `readsSend`, whether the reader reads the row's send (hook_sends' own rule, ca-1); an undone end is the GM's. */
export const sentHookRowReadable = (row: Row, gm: boolean, readsSend: (send: Row) => boolean, sends: readonly Row[]): boolean =>
  gm || (row.undone !== true && sends.some((s) => s.id === row.send_id && readsSend(s)));

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * private.keep_send_giver. The entries' readable part alone: what a pack marks as the GM's is not copied, nor a person it
 * marks whole, nor the role of a person it has no entry of. `plain`: private.plain_link_text.
 */
export function keepSendGiver(tables: SentHookTables, send: Row, plain: (words: string) => string): void {
  const entry = (kind: string, id: unknown) => tables.library_entries.find((e) => e.pack_id === send.pack_id && e.kind === kind && e.pack_entry_id === id);
  const hook = entry('adventureHook', send.hook_key)?.data;
  const giver = isRow(hook) && isRow(hook.giver) ? hook.giver : null;
  if (!giver || typeof giver.name !== 'string') return;
  const npcId = isRow(hook) ? (hook.giverNpcId ?? null) : null;
  const person = npcId === null ? undefined : entry('npc', String(npcId));
  const mark = isRow(person?.data) ? person.data.gmOnly : undefined;
  if (mark !== undefined && mark !== false && !Array.isArray(mark)) return;
  const hidden = tables.library_entry_secrets.find((x) => x.id === person?.id)?.data;
  const hides = (field: string) => !!person && isRow(hidden) && field in hidden;
  // In characters, as Postgres's length(): an emoji is one.
  const long = (words: string) => [...words].length > 200;
  const alias = playersAlias(tables, person, plain);
  const name = alias ?? plain(giver.name).trim();
  if (!name || long(name) || (alias === null && hides('name'))) return;
  const role = typeof giver.role === 'string' && !hides('role') && (npcId === null || person) ? plain(giver.role).trim() : '';
  tables.hook_send_givers.push({ send_id: send.id, campaign_id: send.campaign_id, name, role: long(role) ? '' : role, created_at: send.created_at });
}

/** Why public.end_hook refuses this send, in its words and its order; null when it ends it. */
export function endHookRefusal(tables: SentHookTables, send: Row): string | null {
  if ((send.kind ?? 'hook') !== 'hook') return "A rumour can't be ended. Only a call to adventure can.";
  if (send.undone) return 'That call to adventure was undone, so there is nothing to end.';
  if (tables.hook_send_ends.some((e) => e.send_id === send.id && !e.undone)) return 'That call to adventure has already ended. Nothing changed.';
  return null;
}
