// Hand-offs between tickets (retro of Magic 9b, finding 1). MP-2's status said what MP-3's Cast button must pass; the
// MP-3 brief did not carry it, the builder saw it and left it, and the first review of PR 1320 rated it Important.
//
// Usage: npm run handoffs -- <spec PR> --briefs <folder>
// - Lists every `[hand-off #<n>] <duty>` line (one per line, a bullet or bold mark allowed) in the pull request's
//   text and in the comments of the tickets it closes (its `Closes #<n>`, `Fixes #<n>` and `Resolves #<n>` lines).
// - Marks each "in brief" when one file in the briefs folder (grimoire-notes `scratch/<loop>/briefs/`, read with its
//   subfolders) holds the ticket's number and the duty's words, else "not in brief". The words match without case,
//   spacing, backticks or a last full stop.
// Exit 0: every duty is in a brief, or there is none. Exit 1: a duty is not in a brief (put it into the ticket's brief
// as a must-do, or into the review's fix-lines.md). Exit 2: not checked (the arguments, GitHub or the folder).
// The driver runs it before each ticket thread and before the review brief (.claude/agents/driver.md).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { githubRepo } from './tip-green.mjs';

const HANDOFF = /^\s*(?:[-*+]\s+)?(?:\*\*)?\[hand-off #(\d+)\](?:\*\*)?\s+(.+?)\s*$/i;

/** The hand-off lines of a text, as { ticket, duty }, in order. */
export function handoffLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => HANDOFF.exec(line))
    .filter(Boolean)
    .map((m) => ({ ticket: Number(m[1]), duty: m[2] }));
}

/** The ticket numbers a pull request's text closes, each once, in order. */
export function closedTickets(text) {
  const numbers = [];
  for (const m of text.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)) numbers.push(Number(m[1]));
  return [...new Set(numbers)];
}

/** Words as they are compared: lower case, no backticks, single spaces, no last full stop. */
function plain(words) {
  return words.toLowerCase().replace(/`/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
}

/** The Markdown and text files of a folder and its subfolders, as { name, text }; name is relative to the folder. */
export function readBriefs(folder) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(md|txt)$/i.test(entry.name)) files.push({ name: relative(folder, path).replace(/\\/g, '/'), text: readFileSync(path, 'utf8') });
    }
  };
  walk(folder);
  return files;
}

/** The name of the first brief that holds the line's ticket number and its duty's words, or null. */
export function inBrief({ ticket, duty }, briefs) {
  const number = new RegExp(`(?<!\\d)${ticket}(?!\\d)`);
  const words = plain(duty);
  return briefs.find(({ text }) => number.test(text) && plain(text).includes(words))?.name ?? null;
}

/** Reads the pull request's body and an issue's comment bodies from GitHub with `gh api`. */
export function githubReader({ cwd = process.cwd(), env = process.env } = {}) {
  const repo = env.GITHUB_REPOSITORY ?? githubRepo(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' }));
  const api = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }));
  return {
    pullBody: (pr) => api(`repos/${repo}/pulls/${pr}`).body ?? '',
    issueComments: (n) => {
      const bodies = [];
      for (let page = 1; ; page++) {
        const batch = api(`repos/${repo}/issues/${n}/comments?per_page=100&page=${page}`);
        bodies.push(...batch.map((comment) => comment.body ?? ''));
        if (batch.length < 100) return bodies;
      }
    },
  };
}

function parse(argv) {
  const opts = { pr: undefined, briefs: undefined };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--briefs') opts.briefs = argv[++i];
    else if (/^\d+$/.test(argv[i]) && !opts.pr) opts.pr = argv[i];
    else return { error: `not understood: ${argv[i]}` };
  }
  if (!opts.pr || !opts.briefs) return { error: 'a pull request number and --briefs <folder> are needed' };
  return opts;
}

export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log, reader } = {}) {
  const opts = parse(argv);
  if (opts.error) {
    log(`${opts.error}\nUsage: npm run handoffs -- <spec PR> --briefs <folder>`);
    return 2;
  }
  let briefs;
  try {
    briefs = readBriefs(resolve(cwd, opts.briefs));
  } catch (error) {
    log(`Not checked: the briefs folder could not be read (${error.message}).`);
    return 2;
  }
  const lines = [];
  try {
    const github = reader ?? githubReader({ cwd, env });
    const body = github.pullBody(opts.pr);
    lines.push(...handoffLines(body).map((line) => ({ ...line, from: `pull request ${opts.pr}` })));
    for (const n of closedTickets(body)) {
      for (const comment of github.issueComments(n)) lines.push(...handoffLines(comment).map((line) => ({ ...line, from: `#${n}` })));
    }
  } catch (error) {
    log(`Not checked: GitHub could not be read (${String(error.message).split('\n')[0]}).`);
    return 2;
  }
  const seen = new Set();
  let open = 0;
  for (const line of lines) {
    const key = `${line.ticket} ${plain(line.duty)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const brief = inBrief(line, briefs);
    if (!brief) open++;
    log(`- [hand-off #${line.ticket}] ${line.duty}: ${brief ? `in brief (${brief})` : 'not in brief'} (from ${line.from})`);
  }
  if (seen.size === 0) {
    log(`No hand-off lines in pull request ${opts.pr} or its tickets' comments.`);
    return 0;
  }
  if (open) {
    log(`${open} not in brief: put each into its ticket's brief as a must-do, or into the review's fix-lines.md.`);
    return 1;
  }
  log('Every hand-off is in a brief.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(run(process.argv.slice(2)));
}
