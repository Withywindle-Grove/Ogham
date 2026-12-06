// The tables whose every change writes a log line: the database's `log_change` trigger runs there after insert, update
// and delete, on every column. A screen part may name only these as the tables it reloads for (`useLogVersion`,
// src/app/campaignLog.tsx; performance review 2026-12-06, fix A1). Elsewhere some change brings no line (a table
// logged on update only, or on some columns only, or not at all), so a part that reads such a table names no tables
// and reloads for everything. `loggedTables.test.ts` checks this list against the migrations.
// prettier-ignore
export const LOGGED_TABLES = [
  'actor_secrets', 'actors', 'assets', 'campaign_packs', 'campaigns', 'character_alignments', 'character_layouts',
  'character_play', 'companies', 'company_invitations', 'expeditions', 'field_definitions', 'inventory_line_secrets',
  'inventory_lines', 'invites', 'library_entries', 'library_entry_secrets', 'members', 'notes', 'reminders', 'sessions',
] as const;

/** A table whose every change is logged. */
export type LoggedTable = (typeof LOGGED_TABLES)[number];
