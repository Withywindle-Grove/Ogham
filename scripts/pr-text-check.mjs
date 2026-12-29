// Checks that a spec's pull request text holds a section for each ticket it closes (retro of Magic 9b, finding 6).
// PR 1320's text held `Closes #989` and `Closes #990` with no `## #989` or `## #990` section, so MP-2's three
// departures were only on the #990 comment, and two Important review findings were this paperwork.
//
// Usage: npm run pr-text:check -- <pr>
// - Reads each issue the text closes (a GitHub closing word, close/fix/resolve in any form, before "#<n>"; fenced
//   code blocks left out) and each "## #<n>" heading, as `npm run pr-text:post -- <pr> <file> --append "#<n>"`
//   writes it (appendedSections, scripts/pr-text-post.mjs).
// - Each closed issue with no section is listed, unless its title starts "Spec:": that is the spec's parent, which
//   has no section. Only the titles of the issues with no section are read; an issue GitHub does not hold (404) is
//   listed too. A ticket the text neither closes nor has a section for is not seen.
// - Lists each duty from ticket to ticket that is bounced or late and not settled (#2231; the marks and the `[settled
//   #<n>]` line: scripts/handoffs.mjs), read from the text and from the comments of the tickets it closes. This run cannot
//   read the private briefs or fix-lines, so there a done duty needs its settled line.
// Exit 0: every closed ticket has its section, and no duty is bounced or late. Exit 1: one or more have none (each named),
// a duty is bounced or late, or the text closes nothing. Exit 2: not checked (a wrong call, or GitHub could not be read).
// The driver runs it before the review brief and before the `ready` label; CI's `local-review` job runs it
// (.claude/agents/driver.md). It reads through `gh api` (REST); GraphQL is refused in this project's sessions.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { duties, NEVER, settledLine } from './handoffs.mjs';
import { appendedSections } from './pr-text-post.mjs';

const USAGE = 'Usage: npm run pr-text:check -- <pr>';
const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)\b/gi;

/** The one place this script calls `gh`: its arguments. Returns its output. */
function realGh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

/** The lines of a Markdown text outside its fenced code blocks. */
function unfencedLines(text) {
  let fence = false;
  return String(text ?? '')
    .split(/\r?\n/)
    .filter((line) => {
      if (/^\s*```/.test(line)) {
        fence = !fence;
        return false;
      }
      return !fence;
    });
}

/** The issue numbers a text closes, each once, in the order first seen. */
export function closedIssues(text) {
  const seen = new Set();
  for (const line of unfencedLines(text)) for (const m of line.matchAll(CLOSING)) seen.add(Number(m[1]));
  return [...seen];
}

/** The ticket numbers with an appended "## #<n>" section in the text. */
export function ticketSections(text) {
  return new Set(appendedSections(text).flatMap((heading) => /^##\s+#(\d+)/.exec(heading)?.[1] ?? []).map(Number));
}

/** The closed issues with no section, in order (the parent among them: `run` leaves it out by its title). */
export function missingSections(text) {
  const sections = ticketSections(text);
  return closedIssues(text).filter((n) => !sections.has(n));
}

/** A `gh` failure saying GitHub holds no such issue (HTTP 404), as against one that could not reach it. */
const notFound = (failure) => /\b404\b|Not Found/.test(String(failure?.stderr || failure?.message || failure));
const why = (failure) => String(failure?.stderr || failure?.message || failure).trim().split('\n')[0];

/** The bounced and late duties of a pull request that no line settles. */
function openDuties(pr, body, closed, gh) {
  const comments = closed.flatMap((ticket) => {
    const texts = [];
    for (let page = 1; ; page++) {
      let batch;
      try {
        batch = JSON.parse(gh(['api', `repos/{owner}/{repo}/issues/${ticket}/comments?per_page=100&page=${page}`, '--jq', '[.[] | {body: (.body // ""), created_at}]']));
      } catch (failure) {
        if (notFound(failure)) return []; // A mistyped number: the section check names it.
        throw failure;
      }
      texts.push(...batch.map((comment) => ({ ticket, ...comment })));
      if (batch.length < 100) return texts;
    }
  });
  const closedAt = (n) => {
    try {
      return gh(['api', `repos/{owner}/{repo}/issues/${n}`, '--jq', '.closed_at // ""']).trim() || null;
    } catch (failure) {
      if (notFound(failure)) return NEVER;
      throw failure;
    }
  };
  return duties({ pr, body, comments, closedAt }).filter((one) => !one.settled && (one.bounced || one.late()));
}

/**
 * Runs the command. `deps` stand in for the world in tests: gh(args), log and error. Returns the exit code: 0 clean,
 * 1 a section missing, a duty bounced or late, or nothing closed, 2 not checked.
 */
export function run(argv, deps = {}) {
  const { gh = realGh, log = console.log, error = console.error } = deps;
  const [pr, ...rest] = argv;
  if (!/^\d+$/.test(pr ?? '') || rest.length > 0) {
    error(USAGE);
    return 2;
  }
  let body;
  try {
    body = gh(['api', `repos/{owner}/{repo}/issues/${pr}`, '--jq', '.body // ""']);
  } catch (failure) {
    error(`Not checked: the text of #${pr} could not be read (${why(failure)}).`);
    return 2;
  }
  const closed = closedIssues(body);
  if (closed.length === 0) {
    error(`#${pr}: the text has no "Closes #<n>" line. A spec's pull request closes each ticket and the parent.`);
    return 1;
  }
  const missing = [];
  for (const n of missingSections(body)) {
    let title;
    try {
      title = gh(['api', `repos/{owner}/{repo}/issues/${n}`, '--jq', '.title']).trim();
    } catch (failure) {
      // A mistyped number must not make every run "not checked" (exit 2, a warning in CI): it is a finding.
      if (notFound(failure)) {
        missing.push({ n, title: 'GitHub holds no such issue' });
        continue;
      }
      error(`Not checked: the title of #${n} could not be read (${why(failure)}).`);
      return 2;
    }
    if (!/^Spec:/i.test(title)) missing.push({ n, title });
  }
  if (missing.length > 0) {
    for (const { n, title } of missing) error(`- #${n} (${title}): the text of #${pr} closes it, but holds no "## #${n}" section.`);
    error(`Add each with npm run pr-text:post -- ${pr} <its pr-text file> --append "#<n>", or reword a line that does not mean to close it.`);
  }
  let open;
  try {
    open = openDuties(pr, body, closed, gh);
  } catch (failure) {
    error(`Not checked: the duties between the tickets of #${pr} could not be read (${why(failure)}).`);
    return missing.length > 0 ? 1 : 2;
  }
  if (open.length > 0) {
    for (const one of open) error(`- [hand-off #${one.ticket}] ${one.duty}: ${one.bounced ? 'bounced' : 'late'} (from ${one.from})`);
    error(`Nobody will do these by themselves. Do each, or say why it is not needed, then add its line to the text of #${pr}:`);
    for (const one of open) error(`  ${settledLine(one)}`);
  }
  if (missing.length > 0 || open.length > 0) return 1;
  const tickets = [...ticketSections(body)].filter((n) => closed.includes(n)).sort((a, b) => a - b);
  log(`#${pr}: every closed ticket has its section (${tickets.map((n) => `#${n}`).join(', ') || 'none besides the parent'}), and no duty is bounced or late.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(run(process.argv.slice(2)));
