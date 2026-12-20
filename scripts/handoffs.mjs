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
// Exit 0: every duty is carried, or there is none. Exit 1: a duty is not carried, or a line is not read (put it into the ticket's brief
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
    if (HANDOFF.test(line)) continue;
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
  const lines = [];
  const unread = [];
  const read = (text, from) => {
    lines.push(...handoffLines(text).map((line) => ({ ...line, from })));
    unread.push(...unreadLines(text).map((line) => ({ line, from })));
  };
  try {
    const github = reader ?? githubReader({ cwd, env });
    const body = github.pullBody(opts.pr);
    read(body, `pull request ${opts.pr}`);
    for (const n of closedTickets(body)) for (const comment of github.issueComments(n)) read(comment, `#${n}`);
  } catch (error) {
    // gh's own reason (404, not signed in) is on its stderr; the message's first line is only "Command failed".
    const reason = String(error.stderr ?? '').trim().split('\n')[0] || String(error.message).split('\n')[0];
    log(`Not checked: GitHub could not be read (${reason}).`);
    return 2;
  }
  const seen = new Set();
  let open = 0;
  for (const line of lines) {
    const key = `${line.ticket} ${plain(line.duty)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const brief = inBrief(line, briefs);
    const fixLine = brief ? null : inBrief(line, fixLines);
    if (!brief && !fixLine) open++;
    const mark = brief ? `in brief (${brief})` : fixLine ? `in fix-lines (${fixLine})` : 'not in brief';
    log(`- [hand-off #${line.ticket}] ${line.duty}: ${mark} (from ${line.from})`);
  }
  for (const { line, from } of unread) log(`- not read: ${line} (from ${from})`);
  if (unread.length) {
    log(`${unread.length} not read: write each as "[hand-off #<n>] <duty>", one ticket number per line, or remove a free line under Hand-offs that is no duty, and run it again.`);
    if (open) log(`${open} not in brief: copy each, with its ticket number, into its ticket's brief as a must-do, or into the review's fix-lines.md.`);
    return 1;
  }
  if (seen.size === 0) {
    log(`No hand-off lines in pull request ${opts.pr} or its tickets' comments.`);
    return 0;
  }
  if (open) {
    log(`${open} not in brief: copy each, with its ticket number, into its ticket's brief as a must-do, or into the review's fix-lines.md.`);
    return 1;
  }
  log('Every hand-off is in a brief or the fix-lines file.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(run(process.argv.slice(2)));
}
