// The daily locked copy of the main database (scripts/daily-backup.mjs and its library, #1782). No test runs a database
// command, PowerShell or db:backup: the dump, the notice, the clock, the wait, the read-back, the look, the delete and the tasks' removal are
// injected, and all data is invented.
// Purposes:
//   1. A run leaves one locked copy that the password opens to the same text, and no unlocked file.
//   2. A run that fails (no Drive folder, a copy that reads back wrong, an empty dump) leaves no file under a final name,
//      deletes no old copy, shows a notice with the reason and the newest copy's age, and tries three times first.
//   3. The newest copy of each of the last 14 days and 12 months that have one stays; the newest good copy always stays.
//   4. Only the script's own files are ever deleted: a backup made by hand, any other file and a future stamp stay.
//   5. The age check speaks when the newest good copy is more than 3 days old or missing, after it waited for a run.
//   6. The run works only from a fixed clone linked to the main project, never from a worktree.
//   7. The daily run's files never count as the fresh backup a push to the main project needs.
//   8. The Windows tasks start daily and after a missed start, a path with an apostrophe can't break their command, and
//      a task that can't start Node does not look successful.
//   9. pg_dump's own words (a host, a role) never reach the notice or the log; this repository's own sentences do.
//  10. Unlocked files a killed run left are deleted by the next run or check, even when the settings are damaged; the
//      files of a run still going are not. A run or a check that can't delete unlocked files
//      names their folder in a notice; a folder it can't look at stops neither. Taking the tasks away cleans up too.
//  11. A log that can't be written stops neither the copy nor a notice.
//  12. A second setup that names no time keeps the saved one.
//  13. When Windows PowerShell refuses something, its reason is said in plain text, not its progress lines or XML.
//  14. The tasks' start is set with no UTC mark, before they are registered, so it is the PC's own time.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newKeys, openWithPassword } from './backup-lock.mjs';
import { copyName, dumpFailure, dumpProblem, filesToDelete, newestCopy, noticeScript, parseArgs, registerTasksScript, removeTasksScript, staleProblem, startTime, TASKS, windowsFault } from './daily-backup-lib.mjs';
import { fixedFolderProblem, removeTasks, runCheck, runDaily } from './daily-backup.mjs';
import { backupFolder, LINKED_REF_FILE, MAIN_PROJECT_REF } from './db-backup-lib.mjs';
import { freshBackup } from './guard-db-push.mjs';

const PASSWORD = 'invented password';
const KEYS = newKeys(PASSWORD);
const NOW = new Date('2026-12-22T18:00:00Z');
const STAMP = '20261222-1800';
const TEXT = { structure: 'CREATE TABLE IF NOT EXISTS "public"."lanterns" ();\n', data: 'COPY "public"."lanterns" ("id") FROM stdin;\nBog lurker\n\\.\n' };

const pair = (stamp) => [copyName(stamp, 'structure'), copyName(stamp, 'data')];
const stampOf = (time) => time.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
const daysAgo = (days) => stampOf(new Date(NOW.getTime() - days * 24 * 60 * 60_000));

describe('a daily run', () => {
  let root;
  let drive;
  let outside;
  let notices;
  let waits;

  const dumpOf = (text) => (into) => {
    for (const [kind, words] of Object.entries(text)) writeFileSync(join(into, `main-${STAMP}-${kind}.sql`), words);
  };
  const unlocked = () => readdirSync(outside.home).filter((name) => name.startsWith('work-'));
  /** A folder of unlocked files, as a run that started so many minutes ago left it. */
  const leave = (name, minutesAgo) => {
    const folder = join(outside.home, name);
    mkdirSync(folder);
    writeFileSync(join(folder, 'main-data.sql'), TEXT.data);
    const then = new Date(NOW.getTime() - minutesAgo * 60_000);
    utimesSync(folder, then, then);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'daily-backup-'));
    drive = join(root, 'drive');
    const repo = join(root, 'repo');
    const home = join(root, 'home');
    for (const folder of [drive, home, join(repo, '.git'), join(repo, 'supabase', '.temp')]) mkdirSync(folder, { recursive: true });
    writeFileSync(join(repo, LINKED_REF_FILE), MAIN_PROJECT_REF);
    writeFileSync(join(home, 'settings.json'), JSON.stringify({ folder: drive, keys: KEYS }));
    notices = [];
    waits = [];
    outside = {
      home,
      repo,
      dump: dumpOf(TEXT),
      read: readFileSync,
      erase: rmSync,
      look: statSync,
      notice: (title, body) => notices.push(`${title}: ${body}`),
      wait: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
      clock: () => NOW,
      log: () => {},
    };
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('leaves one locked copy the password opens, and no unlocked file', async () => {
    expect(await runDaily(outside)).toBe(0);
    expect(readdirSync(drive).sort()).toEqual(pair(STAMP).sort());
    for (const kind of ['structure', 'data']) {
      expect(openWithPassword(readFileSync(join(drive, copyName(STAMP, kind))), PASSWORD).toString()).toBe(TEXT[kind]);
    }
    expect(unlocked()).toEqual([]);
    expect(notices).toEqual([]);
    expect(readFileSync(join(outside.home, 'log.txt'), 'utf8')).not.toContain('lurker');
  });

  it('deletes the old copies only after a good one, and never a file that is not its own', async () => {
    const old = pair('20241103-1200');
    const byHand = 'main-20241103-1200-data.sql';
    for (const name of [...old, byHand]) writeFileSync(join(drive, name), 'x');
    for (let month = 1; month <= 11; month += 1) {
      for (const name of pair(`2026${String(month).padStart(2, '0')}15-1200`)) writeFileSync(join(drive, name), 'x');
    }
    const working = outside.dump;
    outside.dump = () => {
      throw new Error('no network');
    };
    expect(await runDaily(outside)).toBe(1);
    expect(existsSync(join(drive, old[0]))).toBe(true);

    outside.dump = working;
    // 11 months and today are 12 months, and 12 days with a copy: the 13th, from 2024, is still one of the newest 14 days.
    expect(await runDaily(outside)).toBe(0);
    expect(existsSync(join(drive, old[0]))).toBe(true);
    for (const stamp of [daysAgo(1), daysAgo(2)]) for (const name of pair(stamp)) writeFileSync(join(drive, name), 'x');
    expect(await runDaily(outside)).toBe(0);
    for (const name of old) expect(existsSync(join(drive, name)), name).toBe(false);
    expect(existsSync(join(drive, byHand))).toBe(true);
  });

  it('tries three times, then shows a notice with the reason and the newest copy’s age', async () => {
    for (const name of pair(daysAgo(5))) writeFileSync(join(drive, name), 'x');
    let tries = 0;
    outside.dump = () => {
      tries += 1;
      throw new Error('db:backup stopped: an invented reason.');
    };
    expect(await runDaily(outside)).toBe(1);
    expect(tries).toBe(3);
    expect(waits).toEqual([300_000, 300_000]);
    expect(notices).toEqual(['Tome backup failed: db:backup stopped: an invented reason. The newest good copy is 5 days old.']);
    expect(unlocked()).toEqual([]);
  });

  it('succeeds on a later try with no notice', async () => {
    let tries = 0;
    outside.dump = (into) => {
      tries += 1;
      if (tries === 1) throw new Error('no network');
      dumpOf(TEXT)(into);
    };
    expect(await runDaily(outside)).toBe(0);
    expect(notices).toEqual([]);
  });

  it('keeps no half copy when one dump is empty', async () => {
    outside.dump = dumpOf({ ...TEXT, data: 'RESET ALL;\n' });
    expect(await runDaily(outside)).toBe(1);
    expect(readdirSync(drive).filter((name) => !name.endsWith('.part'))).toEqual([]);
    expect(notices[0]).toMatch(/data backup holds no table/);
    expect(unlocked()).toEqual([]);
  });

  it('gives no final name to a copy that reads back changed or cut short', async () => {
    for (const spoil of [(bytes) => bytes.subarray(0, -1), (bytes) => Buffer.concat([bytes, Buffer.from('x')]), () => Buffer.alloc(0)]) {
      outside.read = (path) => spoil(readFileSync(path));
      notices.length = 0;
      expect(await runDaily(outside)).toBe(1);
      expect(readdirSync(drive).filter((name) => !name.endsWith('.part'))).toEqual([]);
      expect(notices[0]).toMatch(/does not match the backup/);
    }
  });

  it('says so when Google Drive is not there, and does not make the folder', async () => {
    rmSync(drive, { recursive: true });
    expect(await runDaily(outside)).toBe(1);
    expect(notices).toEqual(['Tome backup failed: The Google Drive folder is not there. Is Google Drive running on this PC?']);
    expect(existsSync(drive)).toBe(false);
  });

  it('stops when the settings are damaged, before it dumps', async () => {
    writeFileSync(join(outside.home, 'settings.json'), JSON.stringify({ folder: drive, keys: { ...KEYS, publicKey: newKeys(PASSWORD).publicKey } }));
    outside.dump = () => {
      throw new Error('dumped');
    };
    expect(await runDaily(outside)).toBe(1);
    expect(notices[0]).toMatch(/settings are damaged/);
    expect(waits).toEqual([]);
  });

  it('deletes unlocked files a killed run left, with damaged settings too, and leaves a run still going alone', async () => {
    leave('work-killed', 121);
    leave('work-going', 119);
    writeFileSync(join(outside.home, 'settings.json'), 'not settings');
    await runDaily(outside);
    expect(unlocked()).toEqual(['work-going']);

    leave('work-killed', 121);
    await runCheck(outside);
    expect(unlocked()).toEqual(['work-going']);
  });

  it('says so in a notice when a later run or check can’t delete what a killed run left', async () => {
    leave('work-killed', 121);
    outside.erase = (path, options) => {
      if (path.endsWith('work-killed')) throw new Error('the file is in use');
      rmSync(path, options);
    };
    expect(await runDaily(outside)).toBe(1);
    expect(readdirSync(drive).sort()).toEqual(pair(STAMP).sort());
    expect(notices).toEqual([expect.stringMatching(/^Tome backup left unlocked files: The new copy is good/)]);

    // Only the folder that would not go is named: the other one can be a run's that still goes on.
    notices.length = 0;
    leave('work-going', 5);
    expect(await runCheck(outside)).toBe(1);
    expect(notices).toEqual(['Tome backup left unlocked files: Unlocked files are left. In .tome-backup in your user folder, delete work-killed.']);

    notices.length = 0;
    for (const name of readdirSync(drive)) rmSync(join(drive, name));
    expect(await runCheck(outside)).toBe(1);
    expect(notices).toEqual([expect.stringMatching(/^Tome backup is old: There is no good copy yet\. Unlocked files are left/)]);
  });

  it('goes on when a folder can’t be looked at, or the home folder can’t be listed', async () => {
    leave('work-going', 121);
    outside.look = () => {
      throw new Error('access denied');
    };
    expect(await runDaily(outside)).toBe(0);
    expect(await runCheck(outside)).toBe(0);
    expect(unlocked()).toEqual(['work-going']);

    outside.home = join(root, 'a file, no folder');
    writeFileSync(outside.home, '');
    expect(await runCheck(outside)).toBe(1);
    expect(notices).toEqual([expect.stringMatching(/not set up on this computer/)]);
  });

  it('cleans up when the tasks are taken away, also when Windows refuses, and says what is left', () => {
    const said = [];
    outside.log = (line) => said.push(line);
    outside.removeTasks = () => {};
    leave('work-killed', 121);
    removeTasks(outside);
    expect(unlocked()).toEqual([]);
    expect(said).toEqual([expect.stringMatching(/^The daily backup is off/)]);

    said.length = 0;
    outside.removeTasks = () => {
      throw new Error('refused');
    };
    leave('work-killed', 121);
    leave('work-going', 5);
    expect(() => removeTasks(outside)).toThrow('refused');
    expect(unlocked()).toEqual(['work-going']);
    expect(said).toEqual([expect.stringMatching(/^Unlocked files are left/)]);
  });

  it('says so in a notice when the copy is good but its unlocked files could not be deleted', async () => {
    const asked = [];
    outside.erase = (path, options) => {
      asked.push(options);
      throw new Error('the file is in use');
    };
    expect(await runDaily(outside)).toBe(1);
    // Windows can hold a new file for a moment, so the delete must try again by itself.
    expect(asked).toEqual([expect.objectContaining({ recursive: true, maxRetries: 10, retryDelay: 200 })]);
    expect(readdirSync(drive).sort()).toEqual(pair(STAMP).sort());
    expect(notices).toEqual([expect.stringMatching(/^Tome backup left unlocked files: The new copy is good/)]);
    expect(waits).toEqual([]);
  });

  it('still says so when the files left are an earlier try’s, and in the notice of a run that failed', async () => {
    let tries = 0;
    outside.dump = (into) => {
      tries += 1;
      if (tries === 1) throw new Error('no network');
      dumpOf(TEXT)(into);
    };
    outside.erase = (...args) => {
      if (tries === 1) throw new Error('the file is in use');
      rmSync(...args);
    };
    expect(await runDaily(outside)).toBe(1);
    expect(notices).toEqual([expect.stringMatching(/^Tome backup left unlocked files: The new copy is good/)]);

    notices.length = 0;
    outside.dump = dumpOf({});
    tries = 1;
    expect(await runDaily(outside)).toBe(1);
    expect(notices).toEqual([expect.stringMatching(/^Tome backup failed: .*Unlocked files are left/)]);
  });

  it('shows the notice, and still makes the copy, when the log can’t be written', async () => {
    mkdirSync(join(outside.home, 'log.txt'));
    expect(await runDaily(outside)).toBe(0);
    expect(readdirSync(drive).sort()).toEqual(pair(STAMP).sort());

    outside.dump = dumpOf({});
    expect(await runDaily(outside)).toBe(1);
    expect(notices).toEqual([expect.stringMatching(/^Tome backup failed: /)]);

    notices.length = 0;
    for (const name of readdirSync(drive)) rmSync(join(drive, name));
    expect(await runCheck(outside)).toBe(1);
    expect(notices).toEqual(['Tome backup is old: There is no good copy yet.']);
  });

  it('puts a notice Windows would not show in the log', async () => {
    outside.dump = dumpOf({});
    outside.notice = () => {
      throw new Error('no notices here');
    };
    expect(await runDaily(outside)).toBe(1);
    expect(readFileSync(join(outside.home, 'log.txt'), 'utf8')).toMatch(/Tome backup failed: .*\n.*notice could not be shown: no notices here/);
  });

  it('runs only from a fixed clone linked to the main project', async () => {
    expect(fixedFolderProblem(outside.repo)).toBeNull();
    writeFileSync(join(outside.repo, LINKED_REF_FILE), 'abcdefghijklmnopqrst');
    expect(fixedFolderProblem(outside.repo)).toMatch(/not the main project/);
    rmSync(join(outside.repo, '.git'), { recursive: true });
    writeFileSync(join(outside.repo, '.git'), 'gitdir: elsewhere');
    expect(fixedFolderProblem(outside.repo)).toMatch(/never from a worktree/);
    expect(await runDaily(outside)).toBe(1);
    expect(readdirSync(drive)).toEqual([]);
  });

  it('checks the age: silent when fresh, a notice when old, and it waits for a run that is still going', async () => {
    for (const name of pair(daysAgo(4))) writeFileSync(join(drive, name), 'x');
    expect(await runCheck(outside)).toBe(1);
    expect(waits.length).toBe(60);
    expect(notices).toEqual(['Tome backup is old: The newest good copy is 4 days old.']);

    notices.length = 0;
    outside.wait = () => {
      for (const name of pair(daysAgo(0))) writeFileSync(join(drive, name), 'x');
      return Promise.resolve();
    };
    expect(await runCheck(outside)).toBe(0);
    expect(notices).toEqual([]);
  });
});

describe('which copies stay', () => {
  it('keeps the newest copy of each of the last 14 days and 12 months that have one', () => {
    const stamps = Array.from({ length: 500 }, (_, day) => daysAgo(day));
    const gone = new Set(filesToDelete(stamps.flatMap(pair), NOW));
    const kept = stamps.filter((stamp) => !gone.has(copyName(stamp, 'data')));
    expect(kept.slice(0, 14)).toEqual(stamps.slice(0, 14));
    // December's copy is among the 14 days; the other 11 months each keep their last day.
    expect(kept.slice(14).map((stamp) => stamp.slice(0, 8))).toEqual([
      '20261130', '20261031', '20260930', '20260831', '20260731', '20260630', '20260531', '20260430', '20260331', '20260228', '20260131',
    ]);
  });

  it('keeps only the newest of two copies on one day', () => {
    expect(filesToDelete([...pair('20261221-0900'), ...pair('20261221-1500')], NOW)).toEqual(pair('20261221-0900'));
  });

  it('keeps old copies when nothing newer exists: a long break never empties the folder', () => {
    expect(filesToDelete(pair('20240101-0000'), NOW)).toEqual([]);
  });

  it('leaves alone a backup made by hand, any other file, a future stamp and a half still being written', () => {
    const names = ['main-20200101-0000-data.sql', 'notes.txt', 'tome-daily-20200101-0000-data.sql.locked (1)', copyName('20990101-0000', 'data'), `${copyName(daysAgo(0), 'data')}.part`];
    expect(filesToDelete([...names, ...pair(daysAgo(0))], NOW)).toEqual([]);
    expect(newestCopy(names, NOW)).toBeNull();
  });

  it('clears the halves of a broken run after a day, and never counts them as a copy', () => {
    const halves = [copyName(daysAgo(2), 'structure'), `${copyName(daysAgo(2), 'data')}.part`];
    expect(filesToDelete([...halves, ...pair(daysAgo(9))], NOW)).toEqual(halves);
    expect(newestCopy([...halves, ...pair(daysAgo(9))], NOW)).toBe(daysAgo(9));
  });

  it('calls a copy old only past 3 days', () => {
    expect(staleProblem(daysAgo(3), NOW)).toBeNull();
    expect(staleProblem(daysAgo(3), new Date(NOW.getTime() + 60_000))).toMatch(/3 days old/);
    expect(staleProblem(null, NOW)).toMatch(/no good copy/);
  });
});

describe('the push rule', () => {
  it('never takes the daily run’s files for a fresh backup', () => {
    expect(freshBackup(pair(STAMP), NOW)).toBeNull();
    expect(freshBackup([`main-${STAMP}-structure.sql`, `main-${STAMP}-data.sql`], NOW)).toBe(STAMP);
  });

  it('saves to backups/ when typed by hand, and elsewhere only when told', () => {
    expect(backupFolder([])).toEqual({ folder: 'backups' });
    expect(backupFolder(['--into=C:\\Users\\someone\\a folder'])).toEqual({ folder: 'C:\\Users\\someone\\a folder' });
    for (const wrong of [['--into='], ['elsewhere'], ['--into=a', '--into=b']]) expect(backupFolder(wrong).error).toMatch(/no argument/);
  });
});

describe('the commands and the Windows side', () => {
  it('reads each command’s own options and refuses the rest without repeating a value', () => {
    expect(parseArgs(['setup', '--folder=G:\\My Drive\\a = b', '--at=07:30'])).toEqual({ command: 'setup', options: { folder: 'G:\\My Drive\\a = b', at: '07:30' } });
    expect(parseArgs(['run'])).toEqual({ command: 'run', options: {} });
    expect(parseArgs([]).error).toMatch(/Name what to do/);
    expect(parseArgs(['toString']).error).toMatch(/Name what to do/);
    expect(parseArgs(['setup', '--at=25:00']).error).toMatch(/takes a time/);
    expect(parseArgs(['open']).error).toMatch(/Name the copy/);
    expect(parseArgs(['setup', '--password=hunter']).error).toBe('setup does not take --password.');
  });

  it('refuses a dump with no table, and never repeats a line of it', () => {
    expect(dumpProblem('data', TEXT.data)).toBeNull();
    expect(dumpProblem('structure', TEXT.structure)).toBeNull();
    expect(dumpProblem('data', 'Bog lurker')).not.toMatch(/lurker/);
  });

  it('repeats this repository’s own reasons and never pg_dump’s words', () => {
    const raw = 'The data backup failed: connection to server at "db.invented.example" (192.0.2.7) failed for user "invented_role"';
    expect(dumpFailure(`${raw}\n`)).toBe('The data backup failed: pg_dump stopped. Type `npm run db:backup` to see why.');
    expect(dumpFailure('invented line with a secret')).toBe('db:backup failed. Type `npm run db:backup` to see why.');
    expect(dumpFailure(undefined)).toMatch(/^db:backup failed\./);
    expect(dumpFailure('noise\r\ndb:backup stopped: an invented reason.\r\n')).toBe('db:backup stopped: an invented reason.');
    const login = 'The structure backup failed: the Supabase CLI gave no dump script. Check the network and the login (`npx supabase login`).';
    expect(dumpFailure(login)).toBe(login);
    // The sentence db-backup.mjs really prints, so a change there can't quietly hide the reason.
    expect(readFileSync(new URL('./db-backup.mjs', import.meta.url), 'utf8')).toContain('backup failed: the Supabase CLI gave no dump script.');
  });

  it('keeps the saved time when a second setup names none', () => {
    expect(startTime('07:30', '20:00')).toBe('07:30');
    expect(startTime(undefined, '20:00')).toBe('20:00');
    expect(startTime(undefined, undefined)).toBe('13:00');
  });

  it('sets both tasks to start daily and after a missed start, as the signed-in user', () => {
    const script = registerTasksScript({ node: 'C:\\node\\node.exe', script: "C:\\O'Dell\\daily-backup.mjs", at: '13:00' });
    expect(script).toContain('-StartWhenAvailable');
    expect(script).toContain("-Daily -At '13:00'");
    expect(script).toContain('-LogonType Interactive');
    for (const task of Object.values(TASKS)) {
      expect(script).toContain(`-TaskName '${task}'`);
      expect(removeTasksScript()).toContain(`'${task}'`);
    }
    // The path is a literal inside a literal, so its one apostrophe is doubled twice.
    expect(script).toContain("''C:\\O''''Dell\\daily-backup.mjs'' run; exit $LASTEXITCODE");
    // With no Node at the path nothing else sets the exit code, so it starts at 1.
    expect(script).toContain("-Command \"$global:LASTEXITCODE = 1; & ''C:\\node\\node.exe''");
  });

  it('starts the tasks at the PC’s own time, not at a time saved in UTC', () => {
    const script = registerTasksScript({ node: 'node.exe', script: 'daily-backup.mjs', at: '07:30' });
    const set = script.indexOf("$trigger.StartBoundary = ([datetime]'07:30').ToString('s')");
    expect(set).toBeGreaterThan(script.indexOf('$trigger = New-ScheduledTaskTrigger'));
    expect(set).toBeLessThan(script.indexOf('Register-ScheduledTask'));
  });

  it('says why Windows PowerShell refused, past its progress lines and without its XML', () => {
    // The shape Windows PowerShell 5.1 really gives (seen on the PC): the progress lines alone are over 500 letters.
    const progress = `<Obj S="progress" RefId="0"><MS><PR N="Record"><AV>${'Preparing modules for first use. '.repeat(20)}</AV></PR></MS></Obj>`;
    const fault = '<S S="Error">Register-ScheduledTask : Access to &lt;Bog &amp; lurker&gt; is _x000D__x000A_</S><S S="Error">denied._x000D__x000A_</S>';
    expect(windowsFault(`#< CLIXML\r\n<Objs Version="1.1.0.1">${progress}${fault}</Objs>`)).toBe('Register-ScheduledTask : Access to <Bog & lurker> is denied.');
    expect(windowsFault(`#< CLIXML\r\n<Objs Version="1.1.0.1">${progress}</Objs>`)).toBe('');
    expect(windowsFault('a plain reason\r\n')).toBe('a plain reason');
    expect(windowsFault(undefined)).toBe('');
  });

  it('puts a notice’s words in as plain text, curly quotes too: PowerShell ends a text at one', () => {
    expect(noticeScript('Title', 'Dana\u2019s $(evil)')).toContain("CreateTextNode('Dana\u2019\u2019s $(evil)')");
    expect(noticeScript('Title', "it's $(evil)")).toContain("CreateTextNode('it''s $(evil)')");
  });
});
