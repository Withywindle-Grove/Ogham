// Claude Code hook (Stop; .claude/settings.json, and .claude/cloud/setup.sh for cloud threads): keeps a turn from
// ending while a run this session started is queued or running in the check slot (#2294; retro of the Magic, Player and
// Pack tabs). A cloud machine stops a few minutes after its thread's turn ends: on 27 Dec 2026 one stopped about two
// minutes into a commit's check, and nobody noticed for almost four hours.
// A run is a live scripts/check-slot.sh process, waiting for the slot or holding it, so one that has gone never blocks.
// In a cloud thread (CLAUDE_CODE_REMOTE) every run on the machine is this session's: the machine holds one thread, and
// a run whose id is missing or another must not be missed there. Elsewhere a run is this session's when it carries its id
// (CLAUDE_CODE_SESSION_ID), or was started in the worktree the session stands in (CLAUDE.md, Parallel work).
// It never loops for ever: it blocks a session MAX_BLOCKS times for one run, counted in a file, then lets the turn end. Claude
// Code's own limit (8 in a row) starts again at each tool call, so it can't be the only one. It lets the turn end
// whenever it can't tell: no /proc (Windows, macOS), a process it can't read, a count it can't write.
// Claude Code passes the event as JSON on stdin; exit code 2 keeps the turn going and shows Claude the message on
// stderr. A person's interrupt does not run it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';

/** How many times one run may keep the turn going: five waits of 10 minutes, as the message asks, outlast a full check. */
export const MAX_BLOCKS = 5;

const message = (pids) =>
  `Your run in the check slot (scripts/check-slot.sh, process ${pids.join(', ')}) is still queued or running. If the turn ends ` +
  'now, a cloud machine can stop a few minutes later and the run is lost. Wait for it first, in a foreground Bash call with ' +
  `timeout 600000, again if need be: while kill -0 ${pids.join(' ')} 2>/dev/null; do sleep 5; done. Then read its output and ` +
  `report (docs/testing.md, Git hooks). This guard holds a turn ${MAX_BLOCKS} times for one run, then lets it end.`;

/** The worktree a folder is in, as a real path; null when it is in none. */
function worktreeOf(folder) {
  try {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: folder,
      env: withoutGitVariables(process.env),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return realpathSync(top.trim());
  } catch {
    return null;
  }
}

/** Whether a command line (its words) is a shell running check-slot.sh itself, not a command that only names it. */
export function isSlotRun(words) {
  const [shell = '', script = ''] = words;
  return /(?:^|\/)(?:ba|da)?sh$/.test(shell) && /(?:^|\/)check-slot\.sh$/.test(script);
}

/**
 * The live check-slot runs on this machine, as { pid, started, session, cwd }, from /proc. `started` tells a run from a
 * later one with the same pid. A subshell of a run has the same words as the run, so one whose parent is a run is left
 * out. Empty where there is no /proc.
 */
export function slotRuns(proc = '/proc') {
  let pids;
  try {
    pids = readdirSync(proc).filter((name) => /^\d+$/.test(name));
  } catch {
    return [];
  }
  const runs = [];
  for (const pid of pids) {
    try {
      if (!isSlotRun(readFileSync(join(proc, pid, 'cmdline'), 'utf8').split('\0'))) continue;
      // Past the name in brackets, which may hold spaces: the state, the parent, …, the start time (field 22).
      const fields = readFileSync(join(proc, pid, 'stat'), 'utf8').replace(/^.*\)\s+/s, '').split(' ');
      const session = readFileSync(join(proc, pid, 'environ'), 'utf8').split('\0').find((word) => word.startsWith('CLAUDE_CODE_SESSION_ID='));
      runs.push({
        pid,
        parent: fields[1],
        started: fields[19],
        session: session?.slice('CLAUDE_CODE_SESSION_ID='.length) || null,
        cwd: readlinkSync(join(proc, pid, 'cwd')),
      });
    } catch {
      // It ended as we read it, or it is another user's: not a run we can speak for.
    }
  }
  const all = new Set(runs.map(({ pid }) => pid));
  return runs.filter(({ parent }) => !all.has(parent)).map(({ pid, started, session, cwd }) => ({ pid, started, session, cwd }));
}

/** The runs that are this session's: all of them in a cloud thread, else those with its id or in its worktree. */
export function ownRuns(runs, { session, cwd, cloud = false }, worktree = worktreeOf) {
  if (cloud) return runs;
  const here = cwd ? worktree(cwd) : null;
  return runs.filter((run) => (session && run.session === session) || (here !== null && worktree(run.cwd) === here));
}

/** Counts one more block of a session for a run, in `folder`; true within MAX_BLOCKS, false past it or when it can't count. */
function mayBlock({ pid, started }, session, folder) {
  const file = join(folder, `${String(session ?? '').replace(/[^\w-]/g, '')}-${pid}-${started}`);
  let count = 0;
  try {
    count = Number(readFileSync(file, 'utf8')) || 0;
  } catch {
    // The first block for this run.
  }
  if (count >= MAX_BLOCKS) return false;
  try {
    mkdirSync(folder, { recursive: true });
    writeFileSync(file, String(count + 1));
    return true;
  } catch {
    return false;
  }
}

/** The message that keeps the turn going, or null to let it end. */
export function decide(input, { runs = slotRuns(), folder = join(tmpdir(), 'ogham-stop-slot'), worktree = worktreeOf, cloud = Boolean(process.env.CLAUDE_CODE_REMOTE) } = {}) {
  const session = input?.session_id;
  const own = ownRuns(runs, { session, cwd: input?.cwd, cloud }, worktree).filter((run) => mayBlock(run, session, folder));
  return own.length > 0 ? message(own.map(({ pid }) => pid)) : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let stop = null;
  try {
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    stop = decide(JSON.parse(text.trim() || '{}'));
  } catch {
    process.exit(0); // It can't tell: the turn may end.
  }
  if (stop) {
    console.error(stop);
    process.exit(2);
  }
}
