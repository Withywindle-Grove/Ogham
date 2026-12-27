// Posts a pull request's or an issue's text after the pull request text scan (retro of 6 Dec): one command in place
// of scan-then-post, so a text that fails the scan never reaches GitHub. Ogham is public (scripts/pr-text-scan.mjs).
//
// Usage: npm run pr-text:post -- <number> <file> [--append <heading> [--full] | --replace]
// - Plain: the file becomes the body, unless the body on GitHub holds an appended section (a "## #<n>" heading, as
//   `--append "#<n>"` writes, or "## Open flags") that the file does not: then it refuses and posts nothing, since the
//   post would wipe a ticket's status (retro of encounter loop B, finding 7: a spec's text was blank for a minute at
//   sitting C). A file that keeps every such heading (the whole body, edited) posts as before.
// - Plain and --replace: footer lines after the file's first one are dropped before the scan (the harness adds one
//   after each post, so a body copied back holds two; retro of Magic 9a, finding 3), as --append keeps the body's.
// - --replace: the file becomes the body, whatever the body holds.
// - --append <heading>: the current body is fetched, "## <heading>" and the file are added at its end, and every
//   "Gallery pictures expected to change:" line is joined into one on the first one's place (the CI reads one;
//   scripts/ci-redraws.mjs). The section goes before the body's first footer line, and the file's own footer is
//   dropped (the harness adds one after each post). The file's "Not done" [ticket] items must name their filed issue
//   first, "[ticket] #<n>: …" (findUnfiledTickets; retro of the clock-step loop, finding 5). A gallery line with
//   words that are neither picture names nor "none" is refused, never joined into "none". The joined body above its footer lines is scanned (the footer
//   lines are already on GitHub, and there are two of them: the attribution and the harness's) for what holds for a
//   whole body (a local path, a private name, a second gallery line or footer: BODY_WIDE_KINDS), and the appended file
//   for every rule; a section's shape rules (departures, Screens affected, Undrawn lines, Not done tags) are not run again on the
//   sections already posted, since a rule added later would refuse them (retro of the level-up loop, finding 4).
//   Then all is posted.
//   Each item under the file's "⚑ for Francis" heading (a ticket's "### 5."), "None." aside, is copied by its first
//   line (cut at 200 characters) into one list at the top, "## Open flags", made just before the body's first "##"
//   or extended where it stands, each line led by the heading: "- <heading>: <flag>"; a line already there is not
//   added twice (retro of the fixes loop, 6 Dec: #671's flags lay in its sections, out of sight).
// - --append "#<n>" (a ticket, the form the driver uses): a summary of the file goes in, not the whole text: its
//   title (first heading, any level) and the paragraph under it, a link to the newest comment on #<n> holding the
//   title as a line (the whole text, posted there first), and the sections named Not done, Migrations, ⚑ for
//   Francis, Manual checks, Departures, Open flags, Screens affected or Pictures, and each gallery line. What's built,
//   Tests and the rest stay on the ticket. The whole text goes in instead, with one line saying why, when no comment
//   holds the title, when gh fails on that lookup, or when no Departures section can be read. The file is scanned
//   whole as well as the body. --full appends the whole file, as any other heading does. Why: PR 1051's text reached
//   106,844 characters, read whole by the reviewer twice, the fix worker and the CI review, which quoted a stale line
//   from it (retro of the look of the app, finding 5; review of part D, #1113).
// A missing private names list refuses too, in a cloud session or not: a post must not go out unchecked.
// It refuses, printing the scan's findings and exiting 1, when any finding remains. It posts through `gh api` (REST,
// the issues endpoint, which holds a pull request's body too); GraphQL is refused in this project's sessions.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ANNOUNCE_LINE, PICTURE, announcedPictures } from './ci-redraws.mjs';
import { BODY_WIDE_KINDS, findUnfiledTickets, formatProblem, isFooterLine, loadNames, scanText } from './pr-text-scan.mjs';

const USAGE = 'Usage: npm run pr-text:post -- <number> <file> [--append <heading> [--full] | --replace]   (the file must exist)';

/** The one place this script calls `gh`: its arguments, and text for its standard input. Returns its output. */
function realGh(args, input) {
  return execFileSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

const isAnnouncing = (line) => line.toLowerCase().includes(ANNOUNCE_LINE.toLowerCase());

/**
 * The gallery lines holding a word that is neither a picture name nor "none" (marks such as `, **, a list's "-" or a
 * closing full stop aside). The CI could not read such a word, and a join would lose it.
 */
export function unreadGalleryLines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .filter(isAnnouncing)
    .filter((line) => {
      const rest = line.slice(line.toLowerCase().indexOf(ANNOUNCE_LINE.toLowerCase()) + ANNOUNCE_LINE.length);
      return rest
        .split(/[\s,;]+/)
        .map((word) => word.replace(/^[`'"([*]+/, '').replace(/[`'")\]*:.]+$/, ''))
        .some((word) => word !== '' && word.toLowerCase() !== 'none' && !PICTURE.test(word));
    });
}

/**
 * Joins every gallery line into one, on the first one's place, keeping what stood before the words there: the union
 * of the picture names in the order first seen, or "none" when there are none. One line, or none, is left as it is.
 */
export function joinGalleryLines(text) {
  const lines = text.split('\n');
  const found = lines.filter(isAnnouncing);
  if (found.length <= 1) return text;
  const unread = unreadGalleryLines(found.join('\n'));
  if (unread.length > 0) throw new Error(`a gallery line has words that are neither picture names nor "none": ${unread[0].trim()}`);
  const names = [...announcedPictures(found.join('\n'))];
  const first = found[0];
  const at = first.toLowerCase().indexOf(ANNOUNCE_LINE.toLowerCase());
  const before = first.slice(0, at);
  const bold = first.slice(at + ANNOUNCE_LINE.length).startsWith('**') ? '**' : '';
  const joined = `${before}${ANNOUNCE_LINE}${bold} ${names.length > 0 ? names.join(', ') : 'none'}`;
  let placed = false;
  return lines
    .flatMap((line) => {
      if (!isAnnouncing(line)) return [line];
      if (placed) return [];
      placed = true;
      return [joined];
    })
    .join('\n');
}

const FLAG_MARK = '⚑ for Francis';
const FLAG_LIMIT = 200;
const HEADING = /^#{1,6}\s/;
const LIST_ITEM = /^ {0,3}(\d+[.)]|[-*+])\s+\S/;
/** "None.", "None:", "None new…" or "None from this ticket.", with or without a list's mark or bold: no flag. */
const isNone = (words) => /^none\b/i.test(words.replace(/[*_`]/g, '').replace(/^\s*(\d+[.)]|[-*+])\s+/, '').trim());
const cut = (line) => (line.length > FLAG_LIMIT ? `${line.slice(0, FLAG_LIMIT - 1)}…` : line);

/**
 * The open flags of a ticket's text: each list item, numbered or bulleted, under a heading holding "⚑ for Francis"
 * (the "### 5." of a ticket's pr-text) up to the next heading, by its first line cut at 200 characters with "…". An
 * inline "5. **⚑ for Francis.** <words>" line gives its words as one flag. "None." (or "- None new…") is no flag.
 */
export function openFlags(text) {
  const flags = [];
  let under = false;
  let indent = -1;
  for (const line of String(text ?? '').replace(/\r\n/g, '\n').split('\n')) {
    if (HEADING.test(line)) {
      under = line.includes(FLAG_MARK);
      indent = -1;
      continue;
    }
    if (under) {
      if (!LIST_ITEM.test(line)) continue;
      const here = line.length - line.trimStart().length;
      if (indent < 0) indent = here;
      if (here === indent && !isNone(line)) flags.push(cut(line.trim()));
      continue;
    }
    if (/^\s*\d+[.)]\s+\**⚑ for Francis/.test(line)) {
      const words = line.slice(line.indexOf(FLAG_MARK) + FLAG_MARK.length).replace(/^[.:*_\s]+/, '');
      if (words && !isNone(words)) flags.push(cut(words));
    }
  }
  return flags;
}

/**
 * The body with the flags listed under "## Open flags", each as "- <heading>: <flag>": the list is extended at its
 * end when it is there, or made just before the body's first "##" (after the title block) when it is not. A flag
 * already listed is not added twice; no flag leaves the body as it is.
 */
export function addOpenFlags(body, heading, flags) {
  const lines = String(body ?? '').split('\n');
  const listed = new Set(lines);
  const fresh = [...new Set(flags.map((flag) => `- ${heading}: ${flag}`))].filter((line) => !listed.has(line));
  if (fresh.length === 0) return lines.join('\n');
  const at = lines.findIndex((line) => /^##\s+Open flags\s*$/i.test(line));
  if (at >= 0) {
    const next = lines.findIndex((line, i) => i > at && HEADING.test(line));
    let end = next < 0 ? lines.length : next;
    while (end > at + 1 && lines[end - 1].trim() === '') end -= 1;
    lines.splice(end, 0, ...fresh);
    return lines.join('\n');
  }
  const first = lines.findIndex((line) => /^##/.test(line));
  const place = first < 0 ? lines.length : first;
  lines.splice(place, 0, '## Open flags', '', ...fresh, '');
  return lines.join('\n');
}

/** A text cut at its first footer line: { main, footer } (footer '' when it has none). */
function splitFooter(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(isFooterLine);
  if (at < 0) return { main: lines.join('\n'), footer: '' };
  return { main: lines.slice(0, at).join('\n'), footer: lines.slice(at).join('\n') };
}

/**
 * The text with its footer lines after the first one taken out, each with a "---" rule and blank lines just before it
 * (retro of Magic 9a, finding 3: the harness adds a footer after each post, so a body copied back for the next plain
 * post holds two, and the scan refuses a second footer). Text with one footer line or none is left as it is.
 */
export function collapseFooters(text) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let seen = false;
  for (const line of lines) {
    if (!isFooterLine(line)) {
      out.push(line);
      continue;
    }
    if (!seen) {
      seen = true;
      out.push(line);
      continue;
    }
    while (out.length > 0 && /^\s*(?:-{3,})?\s*$/.test(out[out.length - 1])) out.pop();
  }
  const joined = out.join('\n');
  return seen && /\n$/.test(text) && !joined.endsWith('\n') ? `${joined}\n` : joined;
}

/**
 * The appended body in two parts: `main`, everything above the body's first footer line with "## <heading>" and the
 * file's text (its own footer dropped) added, the gallery lines joined into one and the file's open flags gathered at
 * the top, which is what gets scanned; and
 * `footer`, the body's footer lines as GitHub holds them, kept at the end (the harness adds one after each post).
 */
function appendParts(body, heading, text, shown = text) {
  const { main, footer } = splitFooter(String(body ?? ''));
  const top = main.replace(/\n+$/, '');
  const own = splitFooter(shown).main.replace(/\n+$/, '');
  const joined = joinGalleryLines(`${top ? `${top}\n\n` : ''}## ${heading}\n\n${own}\n`);
  return { main: addOpenFlags(joined, heading, openFlags(splitFooter(text).main)), footer };
}

/**
 * The sections a ticket's summary keeps (a heading, other than the title, whose words name one). Not done, Frames (the review brief copies it), Manual
 * checks and Migrations stay because REVIEW.md, docs/testing.md (rvw-12) and the driver read them in the pull
 * request's own text; what goes is the long middle: What's built, Tests, One number and the commit message.
 */
const SUMMARY_KEEPS = /Departures|Frames|⚑ for Francis|Open flags|Screens affected|Pictures|Gallery|Not done|Manual checks|Migrations/i;
/** A heading line, as pr-text-scan.mjs reads one: Markdown, a numbered item opening in bold, or a bold line alone. */
const ANY_HEADING = /^(?:#{1,6}\s|\d+\.\s+\*\*|\*\*[^*]+\*\*:?\s*$)/;
/** A heading's depth: its #s, or 7 for a bold form (inside a Markdown section of any depth). */
const depth = (line) => /^(#{1,6})\s/.exec(line)?.[1].length ?? 7;

/**
 * A ticket's summary for a spec's pull request text, or null when the text has no Departures section (then the
 * whole text goes in: a shape this cannot read must not lose a departure). The summary: the text's first heading
 * (its title, at any level) and the paragraph under it, "Full status: <link>.", each section SUMMARY_KEEPS names, at
 * any level, up to the next heading of the same or a higher level, and each gallery line outside those. Lines in a
 * fenced code block are never headings. The footer is dropped.
 */
export function ticketSummary(text, link) {
  const lines = splitFooter(String(text ?? '')).main.split('\n');
  let fence = false;
  const isHeading = lines.map((line) => {
    if (/^\s*```/.test(line)) fence = !fence;
    return !fence && ANY_HEADING.test(line);
  });
  const first = isHeading.indexOf(true);
  const out = [];
  if (first >= 0) {
    out.push(lines[first], '');
    let i = first + 1;
    while (i < lines.length && lines[i].trim() === '') i += 1;
    while (i < lines.length && lines[i].trim() !== '' && !isHeading[i]) out.push(lines[i++]);
    out.push('');
  }
  out.push(`Full status: ${link}.`, '');
  let keep = false;
  let level = 0;
  let departures = false;
  lines.forEach((line, i) => {
    if (i === first) return;
    if (isHeading[i]) {
      if (keep && depth(line) > level) return void out.push(line);
      level = depth(line);
      keep = SUMMARY_KEEPS.test(line);
      if (keep) out.push('', line);
      if (keep && /Departures/i.test(line)) departures = true;
      return;
    }
    if (keep) out.push(line);
    else if (isAnnouncing(line)) out.push('', line);
  });
  return departures ? `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n` : null;
}

/** The first heading of a ticket's text (its title), trimmed, or undefined. */
const titleOf = (text) => splitFooter(String(text ?? '')).main.split('\n').find((line) => ANY_HEADING.test(line))?.trim();

/**
 * The URL of the newest comment on the ticket with a line equal to `title`, or null when none has one. Throws when
 * `gh` fails. Reads the ticket's first 100 comments.
 */
function statusComment(gh, ticket, title) {
  const query = `[.[] | select(.body | split("\\n") | map(rtrimstr("\\r") | ltrimstr(" ") | rtrimstr(" ")) | index(${JSON.stringify(title)}))] | last | .html_url // ""`;
  const url = gh(['api', `repos/{owner}/{repo}/issues/${ticket}/comments?per_page=100`, '--jq', query]).trim();
  return /^https:\/\/\S+$/.test(url) ? url : null;
}

/** The body with "## <heading>" and the file's text added before its first footer line (at its end with none). */
export function appendSection(body, heading, text) {
  const { main, footer } = appendParts(body, heading, text);
  return footer ? `${main}\n${footer}` : main;
}

/**
 * The headings of a body's appended sections: "## #<n>…" (as `--append "#<n>"` writes them) and "## Open flags".
 * A plain post refuses to drop one (retro of encounter loop B, finding 7).
 */
export function appendedSections(body) {
  return String(body ?? '')
    .split(/\r?\n/)
    .filter((line) => /^##\s+(?:#\d+|Open flags\s*$)/i.test(line))
    .map((line) => line.trim());
}

/**
 * Reads the arguments: { number, file, heading, replace } (heading undefined without --append, replace true with
 * --replace), or null on a wrong call.
 */
function parseArgs(argv) {
  const [number, file, flag, heading, ...rest] = argv;
  const full = flag === '--append' && rest.length === 1 && rest[0] === '--full';
  if (!/^\d+$/.test(number ?? '') || !file || !existsSync(file) || (rest.length > 0 && !full)) return null;
  if (flag === undefined) return { number, file, replace: false };
  if (flag === '--replace' && heading === undefined) return { number, file, replace: true };
  if (flag !== '--append' || !heading?.trim()) return null;
  return { number, file, heading: heading.trim(), replace: false, full };
}

/**
 * Runs the command. `deps` stand in for the world in tests: gh(args, input), names() as loadNames returns, log and
 * error. Returns the exit code: 0 posted, 1 refused or gh failed, 2 a wrong call.
 */
export function run(argv, deps = {}) {
  const { gh = realGh, names: getNames = loadNames, log = console.log, error = console.error } = deps;
  const args = parseArgs(argv);
  if (!args) {
    error(USAGE);
    return 2;
  }
  const { names, error: namesError, warning } = getNames();
  if (namesError) {
    error(namesError);
    return 1;
  }
  if (warning) {
    error(`${warning} pr-text:post posts only a checked text: put the private names list in place (GRIMOIRE_NAMES or the denylist file) and run it again; nothing was posted.`);
    return 1;
  }
  const endpoint = `repos/{owner}/{repo}/issues/${args.number}`;
  try {
    const read = readFileSync(args.file, 'utf8');
    // A plain post or --replace sends the file whole: its repeated footer lines collapse to one first.
    const text = args.heading === undefined ? collapseFooters(read) : read;
    let body = text;
    let scanned = text;
    if (args.heading !== undefined) {
      const current = gh(['api', endpoint, '--jq', '.body // ""']);
      const unread = unreadGalleryLines(`${current}\n${text}`);
      if (unread.length > 0) {
        for (const line of unread) error(`pr-text:post: a gallery line has words that are neither picture names nor "none": ${line.trim()}`);
        error('Write the line as picture names or "none"; nothing was posted.');
        return 1;
      }
      const ticket = /^#(\d+)$/.exec(args.heading)?.[1];
      let shown = text;
      if (ticket && !args.full) {
        // The whole text goes in, with one line saying why, whenever the summary could lose something.
        const title = titleOf(text);
        let url = null;
        try {
          url = title ? statusComment(gh, ticket, title) : null;
        } catch (failure) {
          error(`pr-text:post: the ticket's comments could not be read (${String(failure?.stderr || failure?.message || failure).trim()}).`);
        }
        const summary = url ? ticketSummary(text, `[the comment on #${ticket}](${url})`) : null;
        if (summary) shown = summary;
        else if (!url)
          log(`pr-text:post: no comment on #${ticket} holds the line "${title ?? ''}", so the whole text goes in. Post the status as a comment on the ticket first for a summary.`);
        else log('pr-text:post: the text has no Departures section this can read, so the whole text goes in.');
      }
      const { main, footer } = appendParts(current, args.heading, text, shown);
      scanned = main;
      body = footer ? `${main}\n${footer}` : main;
    }
    const appending = args.heading !== undefined;
    // Appending: the joined body for what holds for a whole body; the file (above its own footer, which is dropped),
    // whole or summed up, for every rule, and its [ticket] items carry their filed issue's number (findUnfiledTickets).
    const problems = appending ? scanText(scanned, names).filter(({ kind }) => BODY_WIDE_KINDS.has(kind)) : scanText(scanned, names);
    const fileProblems = appending ? [...scanText(splitFooter(text).main, names), ...findUnfiledTickets(text)].sort((a, b) => a.line - b.line) : [];
    if (problems.length > 0 || fileProblems.length > 0) {
      const label = appending ? `the joined body of #${args.number}` : args.file;
      for (const problem of problems) error(formatProblem(label, problem));
      for (const problem of fileProblems) error(formatProblem(args.file, problem));
      error('Fix these before posting; nothing was posted.');
      return 1;
    }
    if (args.heading === undefined && !args.replace) {
      const kept = new Set(appendedSections(text));
      const sections = appendedSections(gh(['api', endpoint, '--jq', '.body // ""'])).filter((heading) => !kept.has(heading));
      if (sections.length > 0) {
        error(`pr-text:post: the body of #${args.number} holds appended sections the file drops (${sections.join(', ')}); a plain post would wipe them.`);
        error('Add a section with --append <heading>, or give --replace to replace the whole body; nothing was posted.');
        return 1;
      }
    }
    gh(['api', '-X', 'PATCH', endpoint, '--input', '-'], JSON.stringify({ body }));
    log(`pr-text:post: clean, posted to #${args.number}.`);
    return 0;
  } catch (failure) {
    error(`pr-text:post: gh failed, so nothing more was posted: ${String(failure?.stderr || failure?.message || failure).trim()}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(run(process.argv.slice(2)));
