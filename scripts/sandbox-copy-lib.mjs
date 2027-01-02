// The parts of the sandbox copy (scripts/sandbox-copy.mjs, issue #771) that the database test and the unit tests share:
// the arguments, which project, the files, and running the copy (its table rules are in sandbox-copy-tables.mjs, its SQL in sandbox-copy-sql.mjs).
//
// The copy is one SQL statement (a DO block), so it is all or nothing: it switches off the user triggers of every table
// it writes (`alter table … disable trigger user`, ruled by the owner on 7 Dec 2026, Q1 = A), inserts the copied rows
// with new ids, writes the one log event, and switches every trigger back on before it ends. Foreign keys are still
// checked (they are system triggers). The source campaign is only read.
//
// Ids: every copied row gets a new id. One map (old id to new id) is applied to every uuid column, every uuid list
// and every id written inside text or JSON, so hidden references (marching order rows, a campaign's caller, a light's
// line, a homebrew entry an item comes from) follow too. Ids of rows that are not copied (history) map to nothing:
// a uuid column pointing at one is emptied, so nothing in the copy points back into the source.
import { randomUUID } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { copySql, DRY_RUN_MARK, isEmail, isUuid, lookSql } from './sandbox-copy-sql.mjs';
import { APP_TABLES, COPY_TABLES, HAND_TABLES, SKIP_TABLES } from './sandbox-copy-tables.mjs';

export { APP_TABLES } from './sandbox-copy-tables.mjs';
export { COPY_TABLES, DRY_RUN_MARK, HAND_TABLES, OVERRIDES, SCOPES, SKIP_TABLES, copySql, isUuid, lookSql } from './sandbox-copy-sql.mjs';

const NAME = String.raw`(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?`;
const STATEMENTS = new RegExp(
  String.raw`\bcreate\s+(?:(temp|temporary)\s+|unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NAME}` +
    String.raw`|\bdrop\s+table\s+(?:if\s+exists\s+)?([^;]+)` +
    String.raw`|\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}\s+rename\s+to\s+"?(\w+)"?`,
  'gi',
);

/** The SQL without its comments, in one pass, so the mark that comes first wins (`-- image/*` opens no block). */
const stripComments = (text) => text.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ');

/** The public tables the migrations leave, each with the file that made it (or renamed it last), in file order. */
function migrationTables(files) {
  const tables = new Map();
  const isPublic = (schema) => !schema || schema.toLowerCase() === 'public';
  for (const { name, text } of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    for (const m of stripComments(text).matchAll(STATEMENTS)) {
      if (m[3] && !m[1] && isPublic(m[2])) tables.set(m[3].toLowerCase(), name);
      else if (m[4]) {
        for (const part of m[4].replace(/\s+(cascade|restrict)\s*$/i, '').split(',')) {
          const [, schema, table] = part.trim().match(new RegExp(`^${NAME}$`)) ?? [];
          if (table && isPublic(schema)) tables.delete(table.toLowerCase());
        }
      } else if (m[6] && isPublic(m[5]) && tables.delete(m[6].toLowerCase())) tables.set(m[7].toLowerCase(), name);
    }
  }
  return tables;
}

/**
 * One plain line for each public table the migrations make (less those a later one drops) that is on none of the
 * sandbox copy's lists (#1217): a table added later must be copied or left out on purpose, and only the database test
 * would see it otherwise; and one for each APP_TABLES table that has a campaign_id. `files` is `{ name, text }` per
 * migration file.
 */
export function unlistedTables(files) {
  const listed = new Set([...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES, ...APP_TABLES]);
  const unlisted = [...migrationTables(files)]
    .filter(([table]) => !listed.has(table))
    .map(
      ([table, file]) =>
        `Table public.${table} (supabase/migrations/${file}) is on none of the sandbox copy's lists: add it to COPY_TABLES, ` +
        `HAND_TABLES or SKIP_TABLES in scripts/sandbox-copy-tables.mjs (or to APP_TABLES there if it holds no campaign's rows).`,
    );
  // APP_TABLES is a way out of the lists, so a table on it must really hold no campaign's rows: no campaign_id column,
  // made with the table or added later.
  const withCampaign = APP_TABLES.filter((table) => {
    const name = String.raw`(?:"?public"?\s*\.\s*)?"?${table}"?`;
    const made = new RegExp(String.raw`\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${name}\s*\([^;]*\bcampaign_id\b`, 'i');
    const added = new RegExp(String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${name}\s+[^;]*\badd\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?campaign_id\b`, 'i');
    return files.some(({ text }) => made.test(stripComments(text)) || added.test(stripComments(text)));
  });
  return [
    ...unlisted,
    ...withCampaign.map(
      (table) => `Table public.${table} is on APP_TABLES but has a campaign_id: move it to COPY_TABLES, HAND_TABLES or SKIP_TABLES in scripts/sandbox-copy-tables.mjs.`,
    ),
  ];
}

/** The main project's ref (as scripts/db-backup-lib.mjs and supabase/tests/testProject.ts name it). */
export const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';

/** The bucket of a campaign's pictures (<campaign id>/<asset id>) and the bucket of a pack's (<pack id>/<file>). */
export const FILES_BUCKET = 'campaign-files';
export const PACK_FILES_BUCKET = 'pack-files';

/**
 * What the command line asked for: `--source <campaign id>` and `--player <account email or user id>`, with
 * `--main` to aim at the main project and `--dry-run` to make the copy and take it back. Throws in plain words.
 */
export function parseArgs(argv) {
  const out = { source: '', player: '', main: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--main') out.main = true;
    else if (arg === '--dry-run') out.dryRun = true;
    else if (arg === '--source' || arg === '--player') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value.`);
      out[arg.slice(2)] = value.trim();
      i += 1;
    } else throw new Error(`Unknown argument: ${arg}. Use --source <campaign id> --player <email or user id> [--dry-run] [--main].`);
  }
  if (!out.source) throw new Error('Give the campaign to copy: --source <campaign id>.');
  if (!isUuid(out.source)) throw new Error('--source must be a campaign id (a uuid).');
  if (!out.player) throw new Error('Give the sandbox player account: --player <email or user id>.');
  if (!isUuid(out.player) && !isEmail(out.player)) throw new Error('--player must be an account email or a user id.');
  return out;
}

/**
 * Why a project's settings may not be used, or null. The test project unless `main` is said: its API address and
 * database address must name the same project, and never the main one. With `main`, the API address must be the main
 * project's. Both need the secret key (for the files).
 */
export function targetProblem(env, main) {
  const url = String(env.VITE_SUPABASE_URL ?? '').trim();
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(url)?.[1] ?? null;
  if (!String(env.SUPABASE_SECRET_KEY ?? '').trim()) return 'SUPABASE_SECRET_KEY is missing: the files are copied with the secret key.';
  if (main) {
    if (ref !== MAIN_PROJECT_REF) return 'With --main, VITE_SUPABASE_URL in .env must be the main project.';
    return null;
  }
  if (!ref) return 'VITE_SUPABASE_URL in .env.test must be the test project.';
  if (ref === MAIN_PROJECT_REF) return 'VITE_SUPABASE_URL in .env.test points at the main project. Use the test project, or --main.';
  const dbUrl = String(env.SUPABASE_TEST_DB_URL ?? '').trim();
  if (!dbUrl) return 'SUPABASE_TEST_DB_URL is missing from .env.test.';
  if (dbUrl.includes(MAIN_PROJECT_REF)) return 'SUPABASE_TEST_DB_URL points at the main project.';
  if (!dbUrl.includes(ref)) return 'SUPABASE_TEST_DB_URL is not the database of the project in VITE_SUPABASE_URL.';
  return null;
}

/** Why the copy can't start, from the read above, or null. */
export function lookProblem(look) {
  if (!look?.campaign) return 'No campaign has that id.';
  if (!look.gm) return 'That campaign has no GM.';
  if (!look.player) return 'No account (with a profile) matches the sandbox player.';
  if (look.player === look.gm) return "The sandbox player can't be the campaign's GM: the copy has one GM and one player.";
  return null;
}

/** Each id the script chooses itself, as old id to new id: the campaign, each picture, the homebrew pack. */
export function presetIds(source, look, newId = randomUUID) {
  const preset = { [source.toLowerCase()]: newId() };
  for (const asset of look.assets) preset[asset.id] = newId();
  if (look.homebrew) preset[look.homebrew] = newId();
  return preset;
}

/** A stored path with each id in it swapped for its new one (`<campaign>/<asset>` becomes the copy's). */
export function newPath(path, preset) {
  return path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, (id) => preset[id.toLowerCase()] ?? id);
}

/** The counts a dry run reports, read from the CLI's output (null when it isn't there). */
export function dryRunCounts(text) {
  const at = String(text).indexOf(DRY_RUN_MARK);
  if (at < 0) return null;
  const rest = String(text).slice(at + DRY_RUN_MARK.length);
  const start = rest.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < rest.length; i += 1) {
    if (rest[i] === '{') depth += 1;
    else if (rest[i] === '}') {
      depth -= 1;
      if (depth === 0) return JSON.parse(rest.slice(start, i + 1));
    }
  }
  return null;
}

const CLI = resolve('node_modules/supabase/dist/supabase.js');

/**
 * What a failed CLI run said, less its warning lines (#927): with `--db-url` the CLI 3 writes a deprecation warning
 * first, and a person took that for the fault. Only warnings: the text stays whole.
 */
export function failureText(said) {
  const text = String(said);
  const rest = text.split(/\r?\n/).filter((line) => !/^(Warning|WARN):/.test(line));
  return (rest.join('\n').trim() || text).trim();
}

/**
 * Runs SQL through the Supabase CLI from a file (a copy block is longer than a Windows command line takes), against
 * `target` (`['--local']`, `['--db-url', url]` or `['--remote=<ref>']`). Returns what it prints; throws with what it
 * said when it fails.
 */
export function runSqlFile(target, sql) {
  const file = join(tmpdir(), `sandbox-copy-${randomUUID()}.sql`);
  writeFileSync(file, sql);
  try {
    const done = spawnSync(process.execPath, [CLI, 'db', 'query', '--agent', 'no', '-o', 'json', '--yes', ...target, '--file', file], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (done.status !== 0) {
      throw new Error(failureText(done.stderr || done.stdout || done.error?.message || `the Supabase CLI ended with no message (status ${done.status})`));
    }
    return done.stdout;
  } finally {
    rmSync(file, { force: true });
  }
}

/** The rows a select printed as JSON (the CLI prints an array, or an object holding `rows`). */
export function rowsOf(printed) {
  const parsed = JSON.parse(printed);
  return Array.isArray(parsed) ? parsed : (parsed.rows ?? []);
}

/** How many names the storage service lists at a time. */
const PAGE = 1000;

/** Every file under a folder, its subfolders included, as paths below that folder (the service lists one level). */
async function listAll(storage, bucket, folder) {
  const found = [];
  for (let offset = 0; ; offset += PAGE) {
    const listed = await storage.from(bucket).list(folder, { limit: PAGE, offset });
    if (listed.error) throw new Error(`Listing ${bucket}/${folder} failed: ${listed.error.message}`);
    const page = listed.data ?? [];
    for (const entry of page) {
      if (entry.id === null) found.push(...(await listAll(storage, bucket, `${folder}/${entry.name}`)).map((path) => `${entry.name}/${path}`));
      else found.push(entry.name);
    }
    if (page.length < PAGE) return found;
  }
}

/**
 * Copies the files the copy's rows name: each picture to its new path, and the homebrew pack's files (in folders
 * too) to the new pack's folder. Returns the paths written (to take back if the copy fails) and the source files
 * that weren't there. If a copy fails, the files already written are taken back before it throws.
 */
export async function copyFiles(storage, look, preset) {
  const written = [];
  const missing = [];
  const copyOne = async (bucket, from, to) => {
    const done = await storage.from(bucket).copy(from, to);
    if (!done.error) {
      written.push({ bucket, path: to });
      return;
    }
    if (/not.?found/i.test(done.error.message ?? '')) {
      missing.push(`${bucket}/${from}`);
      return;
    }
    throw new Error(`Copying ${bucket}/${from} failed: ${done.error.message}`);
  };
  try {
    for (const asset of look.assets) {
      if (asset.path) await copyOne(FILES_BUCKET, asset.path, newPath(asset.path, preset));
    }
    if (look.homebrew) {
      for (const path of await listAll(storage, PACK_FILES_BUCKET, look.homebrew)) {
        await copyOne(PACK_FILES_BUCKET, `${look.homebrew}/${path}`, `${preset[look.homebrew]}/${path}`);
      }
    }
  } catch (error) {
    await removeFiles(storage, written);
    throw error;
  }
  return { written, missing };
}

/** Takes back the files a failed copy wrote (they are new, and nothing points at them). */
export async function removeFiles(storage, written) {
  for (const bucket of new Set(written.map((file) => file.bucket))) {
    const paths = written.filter((file) => file.bucket === bucket).map((file) => file.path);
    if (paths.length > 0) await storage.from(bucket).remove(paths);
  }
}

/**
 * The whole copy: read the source, copy its files, run the block; on a failure, take the files back. Returns the
 * new campaign's id and name, the counts (a dry run's), and the source files that weren't there. `run` runs the SQL
 * (runSqlFile; a test puts its own in).
 */
export async function copyCampaign({ target, storage, source, player, dryRun = false, run = runSqlFile }) {
  const look = rowsOf(run(target, lookSql(source, player)))[0];
  const problem = lookProblem(look);
  if (problem) throw new Error(problem);
  const preset = presetIds(source, look);
  const campaignId = preset[source.toLowerCase()];
  const name = `${look.campaign.name} (sandbox)`;
  const sql = copySql({ source, player: look.player, preset, dryRun });
  if (dryRun) {
    try {
      run(target, sql);
    } catch (error) {
      const counts = dryRunCounts(error.message);
      if (counts) return { campaignId: null, name, counts, missing: [] };
      throw error;
    }
    throw new Error('The dry run ended without its report.');
  }
  const files = await copyFiles(storage, look, preset);
  try {
    run(target, sql);
  } catch (error) {
    // The answer can be lost after the database kept the copy: its pictures are taken back only when it is not there.
    if (copyKept(run, target, campaignId) === false) await removeFiles(storage, files.written);
    else error.message += ` The copied files were kept: if no campaign has the id ${campaignId}, remove its folders by hand.`;
    throw error;
  }
  return { campaignId, name, counts: null, missing: files.missing };
}

/** Whether the database holds the copy's campaign; null when it can't be asked. */
function copyKept(run, target, campaignId) {
  try {
    const [row] = rowsOf(run(target, `select exists (select 1 from public.campaigns c where c.id = '${campaignId}'::uuid) as kept`));
    return row?.kept === true;
  } catch {
    return null;
  }
}
