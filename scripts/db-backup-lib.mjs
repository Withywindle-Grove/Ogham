// The pure part of db:backup (scripts/db-backup.mjs), tested in db-backup-lib.test.mjs: the backup dumps whichever
// project the Supabase CLI is linked to and names its files main-…, so it goes on only when that is the main project.

/** The main project's ref, the same one db:push:test refuses (scripts/db-push-test.mjs). */
export const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';

/** Where the CLI keeps the linked project's ref (written by `supabase link`). */
export const LINKED_REF_FILE = 'supabase/.temp/project-ref';

/** Why the backup must stop, from the linked ref's text (undefined or null when there is no link), or null to go on. */
export function linkedProjectProblem(refText) {
  const ref = String(refText ?? '').trim();
  if (ref === '') return `the Supabase CLI isn't linked to a project (no ${LINKED_REF_FILE}). Link the main project first (docs/testing.md, Backups).`;
  if (ref !== MAIN_PROJECT_REF) return `the Supabase CLI is linked to ${ref}, not the main project. Link the main project first (docs/testing.md, Backups).`;
  return null;
}
