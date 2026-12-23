// What the session records of a run say (spec pack-creator-test-book, "The run itself" and TB4; #1936): whether the run
// opened the right packs, which makes it void, and its tokens by role. The records are the .jsonl files of Claude Code
// for the run's folder: one for the session, and one for each worker in the folders under it.
//
// The void rule reads what the run asked for: the input of each tool call, never its result, because the run's own
// documents may name our repository. A call that opens some other place outside the run's folder does not make it void:
// the report shows the call, and says "not checked", so that a person reads it. Records that are missing, cut off, of another folder or without a worker that was
// started prove nothing: the report then says "not checked for reading the key", never "valid".
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isObject, own } from './pack-trial-score-shapes.mjs';
import { readLine, summarise } from './usage-report.mjs';

/** The tools that start a worker. */
const STARTS_WORKER = new Set(['Agent', 'Task']);

/** Every text in a value, a field's name too. */
function* stringsIn(value) {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const member of value) yield* stringsIn(member);
  else if (isObject(value)) {
    for (const [name, inner] of Object.entries(value)) {
      yield name;
      yield* stringsIn(inner);
    }
  }
}

/** The tool calls in one line of a record, at any depth: { id, tool, input }. A result is not looked into. */
function* callsIn(value) {
  if (Array.isArray(value)) for (const member of value) yield* callsIn(member);
  else if (isObject(value)) {
    const type = own(value, 'type');
    if (type === 'tool_result') return;
    if (typeof type === 'string' && type.endsWith('tool_use')) yield { id: own(value, 'id'), tool: String(own(value, 'name') ?? type), input: own(value, 'input') };
    else for (const [name, inner] of Object.entries(value)) if (name !== 'toolUseResult') yield* callsIn(inner);
  }
}

/** The ids of the tool calls that a line says failed. */
const failedIn = (entry) => [own(own(entry, 'message'), 'content') ?? []].flat().filter((part) => own(part, 'type') === 'tool_result' && part.is_error === true).map((part) => part.tool_use_id);

/** One record: { name, worker, row, folders, replies, calls, failed, unread }. */
function readRecord(folder, path) {
  const name = relative(folder, path).replaceAll('\\', '/');
  const record = { name, worker: /(^|\/)(subagents\/|agent-)/.test(name), row: null, folders: new Set(), replies: [], calls: [], failed: [], unread: 0 };
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      record.unread += 1;
      continue;
    }
    if (typeof own(entry, 'cwd') === 'string') record.folders.add(entry.cwd);
    const read = readLine(line);
    if (read?.row) record.row ??= read.row;
    if (read?.reply) record.replies.push(read.reply);
    record.calls.push(...callsIn(entry));
    record.failed.push(...failedIn(entry));
  }
  return record;
}

/** Every record under a folder: { records, fault }. `fault` says why the folder can't be read. */
export function readRecords(folder) {
  if (!existsSync(folder) || !statSync(folder).isDirectory()) return { records: [], fault: `there is no folder at ${folder}` };
  try {
    const paths = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.jsonl')).map((entry) => join(entry.parentPath, entry.name)).sort();
    return { records: paths.map((path) => readRecord(folder, path)), fault: null };
  } catch (error) {
    return { records: [], fault: `a record can't be read: ${error.message}` };
  }
}

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A text as an address: one kind of slash, no quotes, small letters, and a drive of Windows as "c:/" (Git's shell writes "/c/"). */
const asAddress = (text) => text.replace(/%2f/gi, '/').replaceAll('\\', '/').replace(/["'`]/g, '').replace(/\/(?:\.?\/)+/g, '/').toLowerCase().replace(/(?<![\w.:/~-])\/([a-z])\//g, '$1:/');
const escaped = (address) => address.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What a run has no reason to name: the key's folder, the folder that holds it, the owner of our two repositories (the
 * app's holds the key, the notes say what is planted), and a checkout of either.
 */
const signsOf = (keyFolder) => [
  ['the folder of the right packs', new RegExp(`(?<![\\w-])(?:(?:fixtures/)?pack-trial/key|fixtures/pack-trial)(?![\\w-])|${escaped(asAddress(keyFolder))}(?![\\w-])`)],
  ['our repositories', /(?<![\w-])withywindle-grove(?![\w-])/],
  ['a checkout of our repositories', new RegExp(`${escaped(asAddress(CHECKOUT))}(?![\\w-])|(?<![^/\\s=:])(?:ogham|grimoire-notes)(?=[/\\s;|&)]|$)`)],
];

/** The words of a call that open something: the path of a file tool, the command of a shell. Not what is written there. */
const openedBy = (input) => ['file_path', 'notebook_path', 'path', 'pattern', 'command'].map((name) => own(input, name)).filter((text) => typeof text === 'string');

/** Places outside a run's folder that hold no work of ours: the machine's temporary files and its programs. */
const HARMLESS = /^(?:[a-z]:\/(?:program|windows)|.*\/appdata\/(?:local\/(?:temp|programs|python)|roaming\/(?:python|npm))|.*\/site-packages)(?![\w-])/;

/** The places outside the run's folder that a call opens, as it names them. */
function outside(input, runFolder) {
  const run = asAddress(runFolder);
  const inRun = new Set(existsSync(runFolder) ? readdirSync(runFolder).map((name) => name.toLowerCase()) : []);
  // Claude Code's own folder for this run, where it keeps the run's records and long results.
  const kept = `/.claude/projects/${run.replace(/[^a-z0-9]/g, '-')}`;
  return openedBy(input).flatMap((text) => {
    const address = asAddress(text).replace(new RegExp(`${escaped(run)}(?![\\w-])`, 'g'), '.');
    const whole = [...address.matchAll(/(?<![\w.:/~-])(?:~\/|\/(?:home|users|root|mnt)\/|[a-z]:\/)[^\s;|&)]*/g)].map(([place]) => place).filter((place) => !HARMLESS.test(place) && !place.includes(kept));
    // "../tools" from a folder of the run is the run's own; "cd .." alone opens nothing.
    const above = [...address.matchAll(/(?<![\w./])(?<!cd )\.\.(?:\/\.\.)*(?:\/([\w.-]+))?(?![\w.])/g)].filter(([, first]) => first === undefined || !inRun.has(first)).map(([place]) => place);
    return [...whole, ...above];
  });
}

/**
 * Whether the run is void: { state: 'void' | 'valid' | 'not checked', why: [lines] }. `read` is what readRecords gives,
 * or null when nobody named the records.
 */
export function judgeRecords(read, runFolder, keyFolder) {
  if (read === null) return { state: 'not checked', why: ['the score got no session records (--records <folder>)'] };
  const { records, fault } = read;
  const signs = signsOf(keyFolder);
  const run = new RegExp(`${escaped(asAddress(runFolder))}(?![\\w-])`, 'g');
  const opened = records.flatMap(({ name, calls }) =>
    calls.flatMap(({ tool, input }) => {
      const asked = asAddress([...stringsIn(input)].join('\n')).replace(run, '.');
      return signs.filter(([, sign]) => sign.test(asked)).map(([what]) => `${name}: a call of ${tool} names ${what}`);
    }),
  );
  if (opened.length > 0) return { state: 'void', why: [...new Set(opened)] };

  const lastName = (path) => path.split(/[\\/]/).filter(Boolean).at(-1);
  const sessions = records.filter(({ worker, replies, folders }) => !worker && replies.length > 0 && [...folders].some((path) => lastName(path) === basename(runFolder)));
  const failed = new Set(records.flatMap((record) => record.failed));
  const started = new Set(records.flatMap(({ calls }) => calls).filter(({ id, tool }) => STARTS_WORKER.has(tool) && !failed.has(id)).map(({ id }) => id)).size;
  const workers = records.filter(({ worker }) => worker).length;
  const unread = records.filter((record) => record.unread > 0);
  const left = records.flatMap(({ name, calls }) => calls.flatMap(({ tool, input }) => outside(input, runFolder).map((place) => `${name}: a call of ${tool} opens ${place}, outside the run's folder: read it`)));
  const why = [
    ...new Set(left),
    ...(fault ? [fault] : []),
    ...unread.map((record) => `${record.name} has ${record.unread} ${record.unread === 1 ? 'line' : 'lines'} that can't be read`),
    ...(!fault && sessions.length === 0 ? [`the records hold no session that worked in a folder named "${basename(runFolder)}"`] : []),
    ...(workers < started ? [`the run started ${started} ${started === 1 ? 'worker' : 'workers'}, and the records hold ${workers}`] : []),
  ];
  if (why.length > 0) return { state: 'not checked', why };
  return { state: 'valid', why: [`no tool call in ${records.length} session ${records.length === 1 ? 'record' : 'records'} (${workers} of workers) names the right packs, our repositories or another place outside the run's folder`] };
}

/** The run's tokens by role, as scripts/usage-report.mjs sums them (its `summarise`), or null with no reply. */
export function tokensOf(read) {
  const seen = new Set();
  const replies = (read?.records ?? []).flatMap(({ name, worker, row, replies: some }) =>
    some
      .filter(({ id }) => !seen.has(id) && seen.add(id))
      .map((reply) => ({ ...reply, folder: name, worker: reply.worker || worker, row })),
  );
  return replies.length === 0 ? null : summarise(replies);
}
