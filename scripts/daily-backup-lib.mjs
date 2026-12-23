// The pure part of the daily backup (scripts/daily-backup.mjs): the copies' names, which old ones go, when the newest is
// too old, and the PowerShell that sets up the Windows tasks and shows a notice.

/** A copy's two halves, as db:backup makes them. */
export const KINDS = ['structure', 'data'];
export const KEEP_DAYS = 14;
export const KEEP_MONTHS = 12;
export const STALE_DAYS = 3;
export const TASKS = { run: 'Tome daily backup', check: 'Tome backup check' };

const DAY = 24 * 60 * 60_000;
/** Only this script's own files. A backup made by hand is `main-<stamp>-…`, so it never matches. */
const OWN_FILE = /^tome-daily-(\d{8}-\d{4})-(structure|data)\.sql\.locked(\.part)?$/;

export const copyName = (stamp, kind) => `tome-daily-${stamp}-${kind}.sql.locked`;

/** The time a stamp (yyyymmdd-hhmm, UTC) names. */
function stampTime(stamp) {
  const [, y, mo, d, h, mi] = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(stamp);
  return Date.UTC(y, mo - 1, d, h, mi);
}

/** The folder's own files by stamp, oldest first; a stamp ahead of the clock is left alone, neither counted nor deleted. */
function ownFiles(names, now) {
  const byStamp = new Map();
  for (const name of names) {
    const match = OWN_FILE.exec(name);
    if (!match || stampTime(match[1]) > now.getTime()) continue;
    byStamp.set(match[1], [...(byStamp.get(match[1]) ?? []), { name, whole: !match[3] }]);
  }
  return [...byStamp].map(([stamp, files]) => ({ stamp, files })).sort((a, b) => a.stamp.localeCompare(b.stamp));
}

/** Good: both halves are there under their final names, which the script gives only after it read them back. */
const isGood = ({ files }) => files.filter((file) => file.whole).length === KINDS.length;

/** The stamp of the newest good copy, or null. */
export const newestCopy = (names, now) => ownFiles(names, now).filter(isGood).at(-1)?.stamp ?? null;

/**
 * The files to delete: good copies that are neither the newest of one of the last 14 days that have a copy nor the
 * newest of one of the last 12 such months, and halves left by a broken run more than a day ago.
 */
export function filesToDelete(names, now) {
  const copies = ownFiles(names, now);
  const good = copies.filter(isGood);
  const newestPer = (length, count) => [...new Map(good.map(({ stamp }) => [stamp.slice(0, length), stamp])).values()].slice(-count);
  const keep = new Set([...newestPer(8, KEEP_DAYS), ...newestPer(6, KEEP_MONTHS)]);
  return copies
    .filter((copy) => (isGood(copy) ? !keep.has(copy.stamp) : now.getTime() - stampTime(copy.stamp) > DAY))
    .flatMap(({ files }) => files.map((file) => file.name));
}

/** What to say about the newest good copy when it is over 3 days old, or missing; null when it is fresh enough. */
export function staleProblem(stamp, now) {
  if (stamp === null) return 'There is no good copy yet.';
  const age = now.getTime() - stampTime(stamp);
  return age > STALE_DAYS * DAY ? `The newest good copy is ${Math.floor(age / DAY)} days old.` : null;
}

/**
 * What to say when db:backup failed, from what it printed. Only this repository's own sentences are repeated: the rest
 * is pg_dump's or bash's words, which can name the host, the role or more.
 */
export function dumpFailure(stderr) {
  const lines = String(stderr ?? '').split(/\r?\n/);
  const own = lines.find((line) => /^(db:backup stopped: |pg_dump not found |The (structure|data) backup failed: the Supabase CLI gave no dump script\.)/.test(line));
  if (own) return own;
  const kind = lines.map((line) => /^The (structure|data) backup failed: /.exec(line)?.[1]).find(Boolean);
  return `${kind ? `The ${kind} backup failed: pg_dump stopped.` : 'db:backup failed.'} Type \`npm run db:backup\` to see why.`;
}

/** Why a dump is not worth keeping, or null. It never repeats a line of the dump. */
export function dumpProblem(kind, text) {
  const expected = kind === 'data' ? /^COPY /m : /^CREATE TABLE /m;
  return expected.test(text) ? null : `The ${kind} backup holds no table, so it was not kept.`;
}

/** The command and its options, or { error }. */
export function parseArgs([command, ...rest]) {
  const options = {};
  const allowed = { setup: ['folder', 'at'], run: [], check: [], open: ['file', 'to'], remove: [] };
  if (!Object.hasOwn(allowed, command ?? '')) return { error: 'Name what to do: setup, run, check, open or remove (docs/testing.md, Backups).' };
  for (const arg of rest) {
    const match = /^--([a-z]+)=(.+)$/s.exec(arg);
    if (!match || !allowed[command].includes(match[1])) return { error: `${command} does not take ${arg.split('=')[0]}.` };
    options[match[1]] = match[2];
  }
  if (options.at !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(options.at)) return { error: '--at takes a time such as 13:00.' };
  if (command === 'open' && !options.file) return { error: 'Name the copy to open: --file=<path>.' };
  return { command, options };
}

/** The daily time: the one typed now, else the one saved by an earlier setup, else 13:00. */
export const startTime = (typed, saved) => typed ?? saved ?? '13:00';

/** Text as a PowerShell literal. PowerShell takes the curly single quotes for a plain one, so each is doubled too. */
const quoted = (text) => `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`;

/**
 * The words of a Windows PowerShell fault, from its error output. With an encoded command that output is XML that starts
 * with progress lines ("Preparing modules…"), so the reason comes late in it: only its error lines are taken.
 */
export function windowsFault(stderr) {
  const text = String(stderr ?? '');
  const lines = [...text.matchAll(/<S S="Error">(.*?)<\/S>/gs)].map((match) => match[1]);
  const marks = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
  const plain = lines
    .join('')
    .replace(/_x([0-9A-F]{4})_/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => marks[name]);
  return (text.startsWith('#< CLIXML') ? plain : text).replace(/\s+/g, ' ').trim().slice(0, 500);
}

/**
 * The PowerShell that registers both tasks (again, if they exist). They run as the signed-in user, only while signed
 * in: the Supabase login, the Google Drive folder and a notice all need that. `StartWhenAvailable` is the missed start.
 */
export function registerTasksScript({ node, script, at }) {
  const register = (task, command) => {
    // The code starts at 1: when Node is no longer at this path nothing sets it, and the task must not look successful.
    const line = `-NoProfile -WindowStyle Hidden -Command "$global:LASTEXITCODE = 1; & ${quoted(node)} ${quoted(script)} ${command}; exit $LASTEXITCODE"`;
    return [
      `$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ${quoted(line)}`,
      `Register-ScheduledTask -Force -TaskName ${quoted(task)} -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null`,
    ];
  };
  return [
    "$ErrorActionPreference = 'Stop'",
    `$trigger = New-ScheduledTaskTrigger -Daily -At ${quoted(at)}`,
    // Windows PowerShell saves that time in UTC, which moves the run by an hour when the clocks change; this is the PC's own time.
    `$trigger.StartBoundary = ([datetime]${quoted(at)}).ToString('s')`,
    '$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)',
    '$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\\$env:USERNAME" -LogonType Interactive -RunLevel Limited',
    ...register(TASKS.run, 'run'),
    ...register(TASKS.check, 'check'),
  ].join('\n');
}

export const removeTasksScript = () =>
  [
    "$ErrorActionPreference = 'Stop'",
    ...Object.values(TASKS).map((task) => `Get-ScheduledTask | Where-Object TaskName -eq ${quoted(task)} | Unregister-ScheduledTask -Confirm:$false`),
  ].join('\n');

/** The PowerShell that shows a Windows notice, which also stays in the notification centre. */
export function noticeScript(title, body) {
  return [
    "$ErrorActionPreference = 'Stop'",
    '$manager = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]',
    '$xml = $manager::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
    "$lines = $xml.GetElementsByTagName('text')",
    `$lines.Item(0).AppendChild($xml.CreateTextNode(${quoted(title)})) | Out-Null`,
    `$lines.Item(1).AppendChild($xml.CreateTextNode(${quoted(body)})) | Out-Null`,
    // A notice needs an app Windows knows; this is Windows PowerShell's own id.
    "$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
    '$manager::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))',
  ].join('\n');
}
