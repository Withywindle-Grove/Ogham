// Hand-offs between tickets (retro of Magic 9b, finding 1). MP-2's status said what MP-3's Cast button must pass; the
// MP-3 brief did not carry it, the builder saw it and left it, and the first review of PR 1320 rated it Important.
//
// Usage: npm run handoffs -- <spec PR> --briefs <folder> [--fix-lines <file>]
// - Lists every `[hand-off #<n>] <duty>` line (one per line; a bullet, a number, a bold mark and a colon after the mark
//   allowed) in the pull request's text and in the comments of the tickets it closes (its `Closes #<n>`, `Fixes #<n>`
//   and `Resolves #<n>` lines).
// - Lists as "not read" a line that starts like a hand-off but misses the form (`[handoff …]`, `[hand-off MP-3]`, two
//   tickets in one mark, a mark behind a heading's #, a quote, a checkbox, another tag, bold, italics or backticks),
//   and any other line under a heading whose words are `Hand-offs` alone (but "None."), until a status section's
//   heading: a dropped line would let the fault through with a green tool (review of PR 1479, Important 2). Not
//   caught: a hand-off in a table cell, or written mid-sentence.
// - Marks each "in brief" when one file in the briefs folder (grimoire-notes `scratch/<loop>/briefs/`, read with its
//   subfolders) holds the ticket's number and the duty's words, else "not in brief". The words match without case,
//   spacing, backticks or a last full stop. With --fix-lines <file>, a duty that file holds (its ticket number and
//   words) is marked "in fix-lines" and counts as carried.
// - Marks a duty "bounced" when its ticket and the ticket it is from hand duties to each other that share a name in
//   backticks (#2231: #1670 and #1680 each gave the other the same line, and nobody did it), whatever a brief holds; and
//   "late" when no brief holds it and it was written after its ticket had finished: after that ticket was closed, or
//   after its first status comment. A duty that came while its ticket was being built is "not in brief": only the briefs
//   tell that one.
// - A `[settled #<n>] <the duty's first words>: <where it was done, or why it is not needed>` line in the pull request's
//   text settles a duty. It stands under the text's `### Hand-offs`, or on a line of its own at the end. The run prints
//   the line's start for each bounced or late one.
// `npm run pr-text:check` asks for the bounced and late ones too, with no briefs (GitHub's run cannot read them).
// Exit 0: every duty is carried or settled, or there is none. Exit 1: a duty is not carried, or a line is not read (put it into the ticket's brief
// as a must-do, or into the review's fix-lines.md). Exit 2: not checked (the arguments, GitHub or the folder).
// The driver runs it before each ticket thread and before the review brief (.claude/agents/driver.md).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { githubRepo } from './tip-green.mjs';

const HANDOFF = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\*\*)?\[hand-off #(\d+)\](?:\*\*)?:?\s+(.+?)\s*$/i;
/**
 * The marks a line may open with before a near-miss hand-off: a heading's #, a quote, a bullet or number, a checkbox,
 * other tags, and bold, italic or backtick marks.
 */
const LEAD = /^\s*(?:#{1,6}\s+)?(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?(?:(?:\*\*|[*_`])?\[(?!hand)[^\]]*\](?:\*\*|[*_`])?:?\s*)*(?:\*\*|[*_`])*/i;
/** A heading: a Markdown heading, a bold line alone, or a numbered item that opens in bold (as pr-text:scan reads it). */
const HEADING = /^\s*(?:#{1,6}\s+.*|\*\*[^*]+\*\*:?\s*|\d+\.\s+\*\*.*)$/;
/** A heading's own words: its marks, number and last colon left out. */
const headingWords = (line) =>
  line.replace(/^\s*(?:#{1,6}\s+)?/, '').replace(/[*_]/g, '').trim().replace(/^\d+[a-z]?[.)]\s+/i, '').replace(/:\s*$/, '').trim();
/** The status report's own sections (.claude/agents/builder.md, Status report): a bold heading that ends Hand-offs. */
const STATUS_SECTION = /^(what's built|migrations|tests|not done|hand-offs|⚑|manual checks|screens affected|pictures|departures|open flags|one number)/i;

/** A line that settles a duty: its ticket, and the rest. It is read in the pull request's text only. */
const SETTLED = /^\s*(?:[-*+]\s+)?\[settled #(\d+)\]:?\s+(.+?)\s*$/i;
/** The closing time of a ticket that GitHub does not hold: before every duty, since nobody will do one for it. */
export const NEVER = '0';
/** How much of a duty a settled line repeats. */
const STUB = 60;

/** The hand-off lines of a text, as { ticket, duty }, in order. */
export function handoffLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => HANDOFF.exec(line))
    .filter(Boolean)
    .map((m) => ({ ticket: Number(m[1]), duty: m[2] }));
}

/**
 * The lines of a text that look like hand-offs but miss the form, and the other lines under a `Hand-offs` heading
 * (but "none"), as written. A mention in the middle of a sentence is not read.
 */
export function unreadLines(text) {
  const unread = [];
  let inSection = false;
  for (const line of text.split(/\r?\n/)) {
    if (HANDOFF.test(line) || SETTLED.test(line)) continue;
    // The near-miss rule comes before the heading rule: `1. **[hand-off MP-3]** …` reads as a heading too (delta
    // review of PR 1479, Important 1).
    if (/^\[hand-?\s*offs?\b/i.test(line.replace(LEAD, ''))) {
      unread.push(line.trim());
      continue;
    }
    if (HEADING.test(line)) {
      const words = headingWords(line);
      // In the section, a bold line that names no status section is a free line, not a heading.
      if (inSection && /^none\.?$/i.test(words)) continue;
      if (inSection && !/^\s*#/.test(line) && !STATUS_SECTION.test(words)) unread.push(line.trim());
      else inSection = /^hand-?\s*offs?$/i.test(words);
      continue;
    }
    if (inSection && line.trim() && !/^(?:[-*+]\s+)?none\.?$/i.test(line.trim().replace(/[*_`]/g, ''))) unread.push(line.trim());
  }
  return unread;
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

/** The code names in a duty's backticks: `firstWay`, `at.itemKey`, `depart()`; a plain word among other code is none. */
export function codeNames(duty) {
  const names = new Set();
  for (const [, span] of duty.matchAll(/`([^`]+)`/g)) {
    const alone = /^[A-Za-z_]\w*(?:\(\))?$/.test(span);
    for (const [name] of span.matchAll(/[A-Za-z_]\w{3,}/g)) if (alone || /[a-z\d][A-Z]|_/.test(name)) names.add(name);
  }
  return names;
}

/**
 * What a settled line must start with for a duty, as words are compared: its first whole words, or all of them when
 * another duty for the same ticket starts with the same ones.
 */
export function settledStub({ ticket, duty }, all = []) {
  const whole = plain(duty);
  const stub = whole.length <= STUB ? whole : whole.slice(0, STUB).replace(/\s+\S*$/, '');
  return all.some((other) => other.ticket === ticket && plain(other.duty) !== whole && plain(other.duty).startsWith(stub)) ? whole : stub;
}

/**
 * Whether the pull request's text settles a duty: a line with its ticket, its stub (or all its words), a colon and a
 * reason. The placeholder the run prints is no reason, and neither is the rest of the duty's own words.
 */
function isSettled({ ticket, duty, stub }, body) {
  const whole = plain(duty);
  return body.split(/\r?\n/).some((line) => {
    const m = SETTLED.exec(line);
    if (!m || Number(m[1]) !== ticket) return false;
    const words = plain(m[2]);
    const start = words.startsWith(whole) ? whole : stub;
    const reason = words.startsWith(start) && /^\.?\s*:\s*(\w.{2,})$/.exec(words.slice(start.length))?.[1];
    return Boolean(reason) && !whole.slice(start.length).includes(reason);
  });
}

/** A comment that is a ticket's status report (.claude/agents/builder.md), by its first heading. */
const isStatus = (text) => /^\W*(?:\d+\.\s*)?\W*what's built/im.test(text);

/**
 * Every duty of a spec's pull request, each once per giver: { ticket, duty, from, by, at, stub, settled, bounced, late() }. `by`
 * is the ticket that hands it on (null outside a ticket's section) and `at` the time of the comment that holds it;
 * `comments` holds { ticket, body, created_at } of the tickets' comments; `closedAt(n)` gives the time GitHub closed ticket
 * n, or null while it is open.
 */
export function duties({ pr, body, comments, closedAt }) {
  const found = [];
  const add = (text, from, by, at) => {
    for (const line of handoffLines(text)) {
      const same = found.find((one) => one.ticket === line.ticket && plain(one.duty) === plain(line.duty) && (one.by === by || by === null || one.by === null));
      if (!same) found.push({ ...line, from, by, at });
      else {
        same.by ??= by;
        same.at ??= at;
      }
    }
  };
  // The text's part before the first ticket section, then each section. A later section with no ticket number counts to
  // the ticket above it.
  for (const part of body.split(/^(?=##\s+#\d+)/m)) add(part, `pull request ${pr}`, Number(/^##\s+#(\d+)/.exec(part)?.[1] ?? NaN) || null, null);
  for (const { ticket, body: text, created_at: at } of comments) add(text, `#${ticket}`, ticket, at);
  const finished = new Map();
  const finishedAt = (ticket) => {
    if (!finished.has(ticket)) {
      const status = comments.filter((comment) => comment.ticket === ticket && isStatus(comment.body)).map((comment) => comment.created_at);
      finished.set(ticket, [...status, closedAt(ticket)].filter(Boolean).sort()[0] ?? null);
    }
    return finished.get(ticket);
  };
  // With no comment that holds the duty there is no time to compare, so a finished ticket is enough.
  const isLate = ({ ticket, at }) => finishedAt(ticket) !== null && (at === null || at > finishedAt(ticket));
  const bouncesWith = (one) => (two) => two.ticket === one.by && two.by === one.ticket && [...codeNames(one.duty)].some((name) => codeNames(two.duty).has(name));
  return found.map((one) => {
    const stub = settledStub(one, found);
    const settled = isSettled({ ...one, stub }, body);
    const bounced = one.by !== null && one.by !== one.ticket && found.some(bouncesWith(one));
    return { ...one, stub, settled, bounced, late: () => one.ticket !== one.by && isLate(one) };
  });
}

/** The line that settles a duty, for the reader to complete. */
export const settledLine = ({ ticket, stub }) => `- [settled #${ticket}] ${stub}: <where it was done, or why it is not needed>`;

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

/** Reads the pull request's body, an issue's comments and its closing time from GitHub with `gh api`. */
export function githubReader({ cwd = process.cwd(), env = process.env } = {}) {
  const repo = env.GITHUB_REPOSITORY ?? githubRepo(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' }));
  const api = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }));
  return {
    pullBody: (pr) => api(`repos/${repo}/pulls/${pr}`).body ?? '',
    issueComments: (n) => {
      const bodies = [];
      for (let page = 1; ; page++) {
        const batch = api(`repos/${repo}/issues/${n}/comments?per_page=100&page=${page}`);
        bodies.push(...batch.map(({ body, created_at }) => ({ body: body ?? '', created_at })));
        if (batch.length < 100) return bodies;
      }
    },
    closedAt: (n) => {
      try {
        return api(`repos/${repo}/issues/${n}`).closed_at;
      } catch (error) {
        if (/\b404\b|Not Found/.test(String(error.stderr ?? error.message))) return NEVER; // A mistyped number.
        throw error;
      }
    },
  };
}

function parse(argv) {
  const opts = { pr: undefined, briefs: undefined, fixLines: undefined };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--briefs') opts.briefs = argv[++i];
    else if (argv[i] === '--fix-lines') opts.fixLines = argv[++i];
    else if (/^\d+$/.test(argv[i]) && !opts.pr) opts.pr = argv[i];
    else return { error: `not understood: ${argv[i]}` };
  }
  if (!opts.pr || !opts.briefs || (argv.includes('--fix-lines') && !opts.fixLines))
    return { error: 'a pull request number and --briefs <folder> are needed, and --fix-lines takes a file' };
  return opts;
}

export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log, reader } = {}) {
  const opts = parse(argv);
  if (opts.error) {
    log(`${opts.error}\nUsage: npm run handoffs -- <spec PR> --briefs <folder> [--fix-lines <file>]`);
    return 2;
  }
  let briefs;
  let fixLines = [];
  try {
    briefs = readBriefs(resolve(cwd, opts.briefs));
    if (opts.fixLines) fixLines = [{ name: basename(opts.fixLines), text: readFileSync(resolve(cwd, opts.fixLines), 'utf8') }];
  } catch (error) {
    log(`Not checked: the briefs folder or the fix-lines file could not be read (${error.message}).`);
    return 2;
  }
  const unread = [];
  let lines;
  try {
    const github = reader ?? githubReader({ cwd, env });
    const body = github.pullBody(opts.pr);
    const comments = closedTickets(body).flatMap((ticket) => github.issueComments(ticket).map((comment) => ({ ticket, ...comment })));
    unread.push(...unreadLines(body).map((line) => ({ line, from: `pull request ${opts.pr}` })));
    for (const { ticket, body: text } of comments) unread.push(...unreadLines(text).map((line) => ({ line, from: `#${ticket}` })));
    lines = duties({ pr: opts.pr, body, comments, closedAt: (n) => github.closedAt(n) }).map((line) => {
      const brief = inBrief(line, briefs);
      const fixLine = inBrief(line, fixLines);
      if (line.settled) return { ...line, mark: 'settled' };
      // Two briefs that each name the other ticket carry nothing: only the fix-lines file or a settled line ends a bounce.
      if (line.bounced && !fixLine) return { ...line, mark: 'bounced' };
      if (brief) return { ...line, mark: `in brief (${brief})` };
      if (fixLine) return { ...line, mark: `in fix-lines (${fixLine})` };
      return { ...line, mark: line.late() ? 'late' : 'not in brief' };
    });
  } catch (error) {
    // gh's own reason (404, not signed in) is on its stderr; the message's first line is only "Command failed".
    const reason = String(error.stderr ?? '').trim().split('\n')[0] || String(error.message).split('\n')[0];
    log(`Not checked: GitHub could not be read (${reason}).`);
    return 2;
  }
  let open = 0;
  const toSettle = [];
  const seen = new Set();
  for (const line of lines) {
    const { mark } = line;
    // The same duty from two givers is listed once for each mark.
    const key = `${line.ticket} ${plain(line.duty)} ${mark}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (mark === 'bounced' || mark === 'late') toSettle.push(line);
    else if (mark === 'not in brief') open++;
    log(`- [hand-off #${line.ticket}] ${line.duty}: ${mark} (from ${line.from})`);
  }
  for (const { line, from } of unread) log(`- not read: ${line} (from ${from})`);
  if (unread.length)
    log(`${unread.length} not read: write each as "[hand-off #<n>] <duty>", one ticket number per line, or remove a free line under Hand-offs that is no duty, and run it again.`);
  if (open) log(`${open} not in brief: copy each, with its ticket number, into its ticket's brief as a must-do, or into the review's fix-lines.md.`);
  if (toSettle.length) {
    log(`${toSettle.length} bounced or late: no ticket will do it by itself. Put each into the review's fix-lines.md now; when it is done, or not needed, add its line to the pull request's text:`);
    for (const line of toSettle) log(`  ${settledLine(line)}`);
  }
  if (unread.length || open || toSettle.length) return 1;
  if (lines.length === 0) {
    log(`No hand-off lines in pull request ${opts.pr} or its tickets' comments.`);
    return 0;
  }
  log('Every hand-off is in a brief or the fix-lines file, or settled.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(run(process.argv.slice(2)));
}
