// The pure part of db:backup (scripts/db-backup.mjs), tested in db-backup-lib.test.mjs: the backup dumps whichever
// project the Supabase CLI resolves and names its files main-…, so it goes on only when that is the main project.
//
// How the CLI picks the project for `db dump --remote` (read in its source: supabase/cli v2.119.0, review of #414, and
// v3.4.0, the version in package.json, #547, where a bare --remote is the linked project, as the old --linked was): the
// --project-ref flag, then the SUPABASE_PROJECT_ID environment variable, then the link file below, found by searching
// upward from the folder it runs in. So the link file alone isn't proof: the backup also checks that the dump script
// the CLI prints (--dry-run) names the main project, in its database host (db.<ref>.supabase.co) or, through the
// pooler, its user (<role>.<ref>).

/** The main project's ref, the same one db:push:test refuses (scripts/db-push-test.mjs). */
export const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';

/** Where the CLI keeps the linked project's ref (written by `supabase link`). */
export const LINKED_REF_FILE = 'supabase/.temp/project-ref';

/** The folder the backup saves into, from its arguments: backups/, or `--into=<folder>`; { error } for anything else. */
export function backupFolder(argv) {
  if (argv.length === 0) return { folder: 'backups' };
  const into = argv.length === 1 ? /^--into=(.+)$/s.exec(argv[0])?.[1] : undefined;
  return into ? { folder: into } : { error: 'it takes no argument but --into=<folder>.' };
}

/** Why the backup must stop, from the linked ref's text (undefined or null when there is no link), or null to go on. */
export function linkedProjectProblem(refText) {
  const ref = String(refText ?? '').trim();
  if (ref === '') {
    return `the Supabase CLI isn't linked to a project in this folder (no ${LINKED_REF_FILE}). Link the main project here first (\`npx supabase link\`; docs/testing.md, Backups).`;
  }
  if (ref !== MAIN_PROJECT_REF) return `the Supabase CLI is linked to ${ref}, not the main project. Link the main project first (docs/testing.md, Backups).`;
  return null;
}

/**
 * The value the dump script gives a connection variable, from its own `export NAME="value"` line (the CLI's dump
 * scripts start with one each, e.g. `export PGHOST="$PGHOST"`, filled in on --dry-run); the last one wins, as in
 * bash; undefined when there is none.
 */
function exportedValue(text, name) {
  const lines = [...text.matchAll(new RegExp(`^[ \\t]*export[ \\t]+${name}=(["']?)([^"'\\s]*)\\1[ \\t]*\\r?$`, 'gm'))];
  return lines.at(-1)?.[2];
}

/**
 * True when the script could set its host or user some way the reader above doesn't see (review of #438): a
 * `PGHOST=` or `PGUSER=` outside a plain export line, a `-h` or `--host` flag, or a connection URL. The CLI's own
 * dump scripts (v2.119.0, pkg/migration/scripts/dump_*.sh, and v3.4.0) have none of these.
 */
function hostSetElsewhere(text, ...names) {
  for (const name of names) {
    const all = text.match(new RegExp(`\\b${name}=`, 'g'))?.length ?? 0;
    const read = text.match(new RegExp(`^[ \\t]*export[ \\t]+${name}=(["']?)([^"'\\s]*)\\1[ \\t]*\\r?$`, 'gm'))?.length ?? 0;
    if (all !== read) return true;
  }
  return /(^|\s)-h(\s|$)|--host\b|:\/\//m.test(text);
}

/**
 * Why the backup must stop, from the dump script the CLI printed (`db dump --remote --dry-run`), or null to go on. The
 * main project counts only where it names the target (#429): the whole host is db.<ref>.supabase.co, or, through the
 * pooler, the user is <role>.<ref>. The ref anywhere else (a password, a database name, a comment) does not. It holds
 * short-lived connection details, so the reason never repeats the script or any value in it.
 */
export function dumpTargetProblem(scriptText) {
  const text = String(scriptText ?? '');
  const notMain = `the dump the Supabase CLI would run is not the main project's, though the link file names it. Check that SUPABASE_PROJECT_ID isn't set to another project (it wins over the link), then try again.`;
  if (hostSetElsewhere(text, 'PGHOST', 'PGUSER')) return notMain;
  const host = exportedValue(text, 'PGHOST') ?? '';
  if (host === `db.${MAIN_PROJECT_REF}.supabase.co`) return null;
  const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
  if (pooler && new RegExp(`^[a-z0-9_]+\\.${MAIN_PROJECT_REF}$`).test(exportedValue(text, 'PGUSER') ?? '')) return null;
  return notMain;
}
