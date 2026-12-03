// The pure part of db:backup (scripts/db-backup.mjs), tested in db-backup-lib.test.mjs: the backup dumps whichever
// project the Supabase CLI resolves and names its files main-…, so it goes on only when that is the main project.
//
// How the CLI picks the project for `db dump --linked` (read in its source, supabase/cli v2.119.0, the version in
// package.json; review of #414): the --project-ref flag, then the SUPABASE_PROJECT_ID environment variable, then the
// link file below, found by searching upward from the folder it runs in. So the link file alone isn't proof: the
// backup also checks that the dump script the CLI prints (--dry-run) names the main project, in its database host
// (db.<ref>.supabase.co) or, through the pooler, its user (<role>.<ref>).

/** The main project's ref, the same one db:push:test refuses (scripts/db-push-test.mjs). */
export const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';

/** Where the CLI keeps the linked project's ref (written by `supabase link`). */
export const LINKED_REF_FILE = 'supabase/.temp/project-ref';

/** Why the backup must stop, from the linked ref's text (undefined or null when there is no link), or null to go on. */
export function linkedProjectProblem(refText) {
  const ref = String(refText ?? '').trim();
  if (ref === '') {
    return `the Supabase CLI isn't linked to a project in this folder (no ${LINKED_REF_FILE}). Link the main project here first (\`npx supabase link\`; docs/testing.md, Backups).`;
  }
  if (ref !== MAIN_PROJECT_REF) return `the Supabase CLI is linked to ${ref}, not the main project. Link the main project first (docs/testing.md, Backups).`;
  return null;
}

/** The main project's ref as a whole name: not part of a longer one. */
const MAIN_REF_WORD = new RegExp(`(?<![a-z0-9])${MAIN_PROJECT_REF}(?![a-z0-9])`);

/**
 * Why the backup must stop, from the dump script the CLI printed (`db dump --linked --dry-run`), or null to go on. It
 * holds short-lived connection details, so the reason never repeats the script or any value in it.
 */
export function dumpTargetProblem(scriptText) {
  if (MAIN_REF_WORD.test(String(scriptText ?? ''))) return null;
  return `the dump the Supabase CLI would run is not the main project's, though the link file names it. Check that SUPABASE_PROJECT_ID isn't set to another project (it wins over the link), then try again.`;
}
