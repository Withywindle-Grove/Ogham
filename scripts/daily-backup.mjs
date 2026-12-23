// The daily locked copy of the MAIN database, on Francis's PC, into a private Google Drive folder (#1782;
// docs/testing.md, Backups). Never run it in a test or in a cloud session: `run` reads the main database.
//
//   node scripts/daily-backup.mjs setup --folder=<Drive folder> [--at=13:00]   asks for the password; sets the tasks
//   node scripts/daily-backup.mjs run                                          makes one copy (the daily task)
//   node scripts/daily-backup.mjs check                                        a notice when the newest copy is old or unlocked files are left
//   node scripts/daily-backup.mjs open --file=<copy> [--to=<folder>]           asks for the password; opens a copy
//   node scripts/daily-backup.mjs remove                                       takes the tasks and unlocked leftovers away; copies stay
//
// The settings, the log and the short-lived unlocked files are in ~/.tome-backup, outside the repository. The unlocked
// files never go to backups/, so a daily run never counts as the fresh backup a push to main needs.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { keysWhole, lock, newKeys, openWithFileKey, openWithPassword } from './backup-lock.mjs';
import { copyName, dumpFailure, dumpProblem, filesToDelete, KINDS, newestCopy, noticeScript, parseArgs, registerTasksScript, removeTasksScript, staleProblem, startTime, windowsFault } from './daily-backup-lib.mjs';
import { LINKED_REF_FILE, linkedProjectProblem } from './db-backup-lib.mjs';

const SCRIPT = fileURLToPath(import.meta.url);
const REPO = dirname(dirname(SCRIPT));
const HOME = join(homedir(), '.tome-backup');
const MINUTE = 60_000;
const TRIES = 3;
const MIN_PASSWORD = 12;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function powershell(script) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { encoding: 'utf8', windowsHide: true, timeout: 2 * MINUTE });
  if (res.status !== 0) throw new Error(`Windows PowerShell failed: ${windowsFault(res.stderr) || res.error?.message || 'no reason given'}`);
}

/** Runs db:backup into a folder. */
function dumpMain(into) {
  const res = spawnSync(process.execPath, [join(REPO, 'scripts', 'db-backup.mjs'), `--into=${into}`], { cwd: REPO, encoding: 'utf8', windowsHide: true, timeout: 15 * MINUTE });
  if (res.status !== 0) throw new Error(dumpFailure(res.stderr));
}

/** Why this folder can't be the task's fixed folder, or null. */
export function fixedFolderProblem(repo) {
  const git = join(repo, '.git');
  if (!existsSync(git) || !statSync(git).isDirectory()) return 'The daily backup runs from its own fixed clone of Ogham, never from a worktree.';
  const link = join(repo, LINKED_REF_FILE);
  return linkedProjectProblem(existsSync(link) ? readFileSync(link, 'utf8') : null);
}

function readSettings(home) {
  const file = join(home, 'settings.json');
  if (!existsSync(file)) throw new Error('The daily backup is not set up on this computer. Run its setup first.');
  let settings;
  try {
    settings = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    settings = null;
  }
  if (typeof settings?.folder !== 'string' || !keysWhole(settings.keys)) throw new Error('The backup settings are damaged. Delete settings.json in .tome-backup and run the setup again.');
  return settings;
}

function listFolder(folder) {
  if (!existsSync(folder)) throw new Error('The Google Drive folder is not there. Is Google Drive running on this PC?');
  return readdirSync(folder);
}

/** Deletes a folder of unlocked files. Windows can hold a new file for a moment, so it tries again. */
function deleteWork(outside, path) {
  try {
    outside.erase(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    record(outside, `Unlocked files could not be deleted: ${words(error)}`);
  }
}

/** The folders of unlocked files that are there now; none when the home folder can't be read (reading the settings says so). */
function workFolders(home) {
  try {
    return readdirSync(home).filter((name) => name.startsWith('work-')).map((name) => join(home, name));
  } catch {
    return [];
  }
}

/**
 * Unlocked files a killed run left behind. Two hours: the task's own time limit, so a run still going is not touched.
 * `works` gets each folder it tried to delete.
 */
function sweepWork(outside, works) {
  for (const path of workFolders(outside.home)) {
    let made;
    try {
      made = outside.look(path).mtimeMs;
    } catch {
      // Another run is deleting its own folder just now: Windows says "not there" or "access denied". So it is not old.
      continue;
    }
    if (outside.clock().getTime() - made <= 120 * MINUTE) continue;
    works.push(path);
    deleteWork(outside, path);
  }
}

/**
 * Makes one copy: dumps, locks each half, writes it to the folder under a `.part` name, reads it back, opens it and
 * compares it with the dump. Both halves get their final names only after both passed.
 * `works` gets the folder of the unlocked files, which goes at the end.
 */
function makeCopy(settings, outside, works) {
  const { home, dump, read } = outside;
  listFolder(settings.folder);
  const work = mkdtempSync(join(home, 'work-'));
  works.push(work);
  try {
    dump(work);
    const written = KINDS.map((kind) => {
      const file = readdirSync(work).find((name) => name.endsWith(`-${kind}.sql`));
      const stamp = /^main-(\d{8}-\d{4})-/.exec(file ?? '')?.[1];
      if (!stamp) throw new Error(`db:backup made no ${kind} file.`);
      const plain = readFileSync(join(work, file));
      const problem = dumpProblem(kind, plain.toString('utf8'));
      if (problem) throw new Error(problem);
      const { locked, fileKey } = lock(plain, settings.keys);
      const path = join(settings.folder, copyName(stamp, kind));
      writeFileSync(`${path}.part`, locked);
      let back = null;
      try {
        back = openWithFileKey(read(`${path}.part`), fileKey);
      } catch {
        // Not readable is the same fault as not equal, said below.
      }
      if (!back?.equals(plain)) throw new Error(`The ${kind} copy in the Google Drive folder does not match the backup.`);
      return path;
    });
    for (const path of written) renameSync(`${path}.part`, path);
  } finally {
    deleteWork(outside, work);
  }
}

const words = (error) => (error instanceof Error ? error.message : String(error));

/** Every outside part of a run, so a test can give its own. */
const REAL = {
  home: HOME,
  repo: REPO,
  dump: dumpMain,
  read: readFileSync,
  erase: rmSync,
  look: statSync,
  removeTasks: () => powershell(removeTasksScript()),
  notice: (title, body) => powershell(noticeScript(title, body)),
  wait: sleep,
  clock: () => new Date(),
  log: console.log,
};

/** Writes a line to the log. A log that can't be written (a full disk, a held file) never stops a copy or a notice. */
function record({ home, clock, log }, line) {
  log(line);
  try {
    mkdirSync(home, { recursive: true });
    appendFileSync(join(home, 'log.txt'), `${clock().toISOString()} ${line}\n`);
  } catch (error) {
    log(`The log could not be written: ${words(error)}`);
  }
}

/** Says a problem in the log and in a Windows notice; a notice that can't be shown is in the log too. */
function report(outside, title, body) {
  record(outside, `${title}: ${body}`);
  try {
    outside.notice(title, body);
  } catch (error) {
    record(outside, `The notice could not be shown: ${words(error)}`);
  }
}

/** What to say about the newest copy's age; a folder that can't be read is a problem too. */
function ageProblem({ home, clock }) {
  try {
    return staleProblem(newestCopy(listFolder(readSettings(home).folder), clock()), clock());
  } catch (error) {
    return words(error);
  }
}

/** What to say when some of these folders are still there, by name: another one can be a run's that still goes on. */
function unlockedLeft(works) {
  const left = works.filter((work) => existsSync(work)).map((work) => basename(work));
  return left.length === 0 ? null : `Unlocked files are left. In .tome-backup in your user folder, delete ${left.join(', ')}.`;
}

/** The daily run: up to three tries, five minutes apart (after a wake, the network or Google Drive can be late). */
export async function runDaily(outside = REAL) {
  const { home, repo, wait, clock } = outside;
  const works = [];
  try {
    sweepWork(outside, works);
    const problem = fixedFolderProblem(repo);
    if (problem) throw new Error(problem);
    const settings = readSettings(home);
    for (let attempt = 1; ; attempt += 1) {
      try {
        makeCopy(settings, outside, works);
        break;
      } catch (error) {
        if (attempt === TRIES) throw error;
        record(outside, `Try ${attempt} failed: ${words(error)}`);
        await wait(5 * MINUTE);
      }
    }
    const old = filesToDelete(listFolder(settings.folder), clock());
    for (const name of old) rmSync(join(settings.folder, name));
    record(outside, `Copy made, read back and opened. Old files deleted: ${old.length}. Google Drive uploads it on its own; this script can't see the upload.`);
    const left = unlockedLeft(works);
    if (!left) return 0;
    report(outside, 'Tome backup left unlocked files', `The new copy is good. ${left}`);
    return 1;
  } catch (error) {
    report(outside, 'Tome backup failed', [words(error), ageProblem(outside), unlockedLeft(works)].filter((text, i, all) => text && all.indexOf(text) === i).join(' '));
    return 1;
  }
}

/** The second task: says when the newest copy is old, or when unlocked files can't be deleted. It first gives a run started at the same time an hour. */
export async function runCheck(outside = REAL) {
  const works = [];
  sweepWork(outside, works);
  for (let minute = 0; minute < 60 && ageProblem(outside); minute += 1) await outside.wait(MINUTE);
  const old = ageProblem(outside);
  const problems = [old, unlockedLeft(works)].filter(Boolean);
  if (problems.length === 0) return 0;
  report(outside, old ? 'Tome backup is old' : 'Tome backup left unlocked files', problems.join(' '));
  return 1;
}

/** Asks for a password without showing it. Only at a terminal: a password never comes from a chat or a command line. */
function askPassword(question) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Type this command yourself in a terminal window: it asks for the backup password.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();
  return new Promise((done, fail) => {
    let typed = '';
    const end = (finish) => {
      stdin.off('data', read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      finish();
    };
    const read = (chunk) => {
      for (const letter of chunk) {
        if (letter === '\r' || letter === '\n') return end(() => done(typed));
        if (letter === '\u0003') return end(() => fail(new Error('Stopped.')));
        if (letter === '\u007f' || letter === '\b') typed = [...typed].slice(0, -1).join('');
        else typed += letter;
      }
    };
    stdin.on('data', read);
  });
}

async function setup({ folder, at: newTime }) {
  if (process.platform !== 'win32') throw new Error('The setup works on Windows only.');
  const problem = fixedFolderProblem(REPO);
  if (problem) throw new Error(problem);
  const file = join(HOME, 'settings.json');
  const before = existsSync(file) ? readSettings(HOME) : null;
  const target = folder ? resolve(folder) : before?.folder;
  if (!target) throw new Error('Name the Google Drive folder: --folder=<path>.');
  listFolder(target);
  const at = startTime(newTime, before?.at);
  let keys = before?.keys;
  if (!keys) {
    const password = await askPassword('New backup password (it is not shown): ');
    if ([...password].length < MIN_PASSWORD) throw new Error(`The password needs at least ${MIN_PASSWORD} characters.`);
    if ((await askPassword('The same password again: ')) !== password) throw new Error('The two passwords differ. Nothing was saved.');
    keys = newKeys(password);
    const proof = Buffer.from('proof');
    if (!openWithPassword(lock(proof, keys).locked, password).equals(proof)) throw new Error('The new key does not open its own test. Nothing was saved.');
  }
  mkdirSync(HOME, { recursive: true });
  writeFileSync(file, `${JSON.stringify({ folder: target, at, keys }, null, 2)}\n`, { mode: 0o600 });
  powershell(registerTasksScript({ node: process.execPath, script: SCRIPT, at }));
  REAL.notice('Tome backup is set up', 'This is a test. A notice like this one shows when a backup fails.');
  console.log(`Set up: a copy each day at ${at}, or as soon as the PC is back.${before ? ' The password is the same as before.' : ''}`);
  console.log('Keep the password in your password manager. Without it, nobody can open a copy.');
}

async function open({ file, to = join(REPO, 'backups', 'opened') }) {
  const locked = readFileSync(file);
  const plain = openWithPassword(locked, await askPassword('Backup password (it is not shown): '));
  mkdirSync(to, { recursive: true });
  const target = join(to, `${basename(file).replace(/(\.sql)?\.locked$/, '')}.sql`);
  writeFileSync(target, plain, { mode: 0o600 });
  console.log(`Opened: ${target}`);
  console.log('This file is not locked. It holds emails and sign-in tokens: delete it when you are done.');
}

/** Takes the tasks away, and the unlocked files with them: no later run comes to delete those. */
export function removeTasks(outside = REAL) {
  try {
    outside.removeTasks();
  } finally {
    sweepWork(outside, []);
    const left = unlockedLeft(workFolders(outside.home));
    if (left) outside.log(`${left} If a backup is running now, wait until it ends.`);
  }
  outside.log('The daily backup is off. The copies and the settings are still there.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { command, options, error } = parseArgs(process.argv.slice(2));
  if (error) {
    console.error(error);
    process.exitCode = 2;
  } else {
    const commands = { setup, open, remove: () => removeTasks(), run: () => runDaily(), check: () => runCheck() };
    try {
      process.exitCode = (await commands[command](options)) ?? 0;
    } catch (problem) {
      console.error(words(problem));
      process.exitCode = 1;
    }
  }
}
