// The docs merge helper (retro of the creation loop, finding 4): at a main merge, 05 and 06 conflict whenever two
// loops edit the same stretch of their long one-line table rows. Each row is one line, so the conflict resolves line by
// line: every row either side added is kept, a row only one side changed takes that change, and a row both sides
// changed differently (or one changed and the other removed, or both renamed its first cell differently) is refused,
// named by its first cell. A line that is not a table row (a bullet, a paragraph) has no name to match it by, so a
// conflict in which both sides changed such lines, not in the same way, is refused too, named by the line (review of
// #681, finding 1). A refusal names the file and the line where its conflict starts. Then the file is staged. On a
// refusal nothing is written: the file stays as git left it, for a person to merge that row.
//
// Usage, in a merge that stopped on conflicts: npm run docs:merge [-- <file> …]
// With no files: docs/05-features.md and docs/06-screens-and-design.md, those of them still in conflict.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Built, not written whole: the script reads only git's stages of these files during a merge, so a docs-only commit
// that changes them cannot break it, and it stays off docs-only.test.mjs's list of docs that code reads.
const DEFAULT_FILES = ['05-features.md', '06-screens-and-design.md'].map((name) => `docs/${name}`);
/** Longer than any run of = or < a doc line holds, so a marker is never mistaken for text. */
const MARKER = 17;

/** How much of git's output is read. Node's default is 1 MiB, and docs/06 is longer (#2861). */
const MAX_OUTPUT = 64 * 1024 * 1024;

/** What names a row: a table row's first cell ("| Lantern |"), any other line itself. */
const keyOf = (line) => {
  const cell = /^\|([^|]*)\|/.exec(line);
  return cell ? `| ${cell[1].trim()} |` : line;
};

/** Each line keyed by what names it, a repeat counted ("#2"), so blank lines and repeated rows stay apart. */
function keyed(lines) {
  const seen = new Map();
  return lines.map((line) => {
    const name = keyOf(line);
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return { key: `${name}#${n}`, name, line };
  });
}

const isRow = (r) => /^\|[^|]*\|/.test(r.line);

/**
 * What both sides changed that keying cannot match up (review of #681, finding 1), or null:
 * - lines that are not table rows have no name, so an edit is a removal and an addition: when both sides changed such
 *   lines, and not in the same way, the hunk is refused, named by the first old line either changed (or ours' first
 *   new one), so a bullet both sides edited is never kept twice;
 * - a table row both sides removed while each added a row the other lacks is a first cell both renamed differently:
 *   refused, named by the old row.
 */
function bothChanged(base, ours, theirs) {
  const keys = (rows, keep) => new Set(rows.filter(keep).map((r) => r.key));
  const changes = (side, keep) => {
    const [b, s] = [keys(base, keep), keys(side, keep)];
    return { removed: base.filter((r) => keep(r) && !s.has(r.key)), added: side.filter((r) => keep(r) && !b.has(r.key)) };
  };
  const text = (c) => [...c.removed.map((r) => `-${r.key}`), ...c.added.map((r) => `+${r.line}`)].sort().join('\n');
  const notRow = (r) => !isRow(r);
  const [o, t] = [changes(ours, notRow), changes(theirs, notRow)];
  if (text(o) && text(t) && text(o) !== text(t)) {
    const removed = [...o.removed, ...t.removed].sort((x, y) => base.indexOf(x) - base.indexOf(y));
    return (removed[0] ?? o.added[0] ?? t.added[0]).line;
  }
  const [or, tr] = [changes(ours, isRow), changes(theirs, isRow)];
  const tKeys = keys(theirs, isRow);
  const oKeys = keys(ours, isRow);
  const renamed = or.added.some((r) => !tKeys.has(r.key)) && tr.added.some((r) => !oKeys.has(r.key));
  const gone = or.removed.find((r) => tr.removed.includes(r));
  return renamed && gone ? gone.name : null;
}

/**
 * One conflict, row by row: `{ lines }` resolved, or `{ conflict }` naming the first row both sides changed differently.
 * Ours keeps its order; a row only theirs has goes after the row it follows in theirs.
 */
export function resolveHunk(base, ours, theirs) {
  const b = new Map(keyed(base).map((r) => [r.key, r.line]));
  const o = keyed(ours);
  const t = keyed(theirs);
  const oMap = new Map(o.map((r) => [r.key, r.line]));
  const tMap = new Map(t.map((r) => [r.key, r.line]));
  const pick = (key, name) => {
    const [bl, ol, tl] = [b.get(key) ?? null, oMap.get(key) ?? null, tMap.get(key) ?? null];
    if (ol === tl) return { line: ol };
    if (ol === bl) return { line: tl };
    if (tl === bl) return { line: ol };
    return { conflict: name };
  };
  for (const r of [...keyed(base), ...o, ...t]) {
    const got = pick(r.key, r.name);
    if (got.conflict) return { conflict: got.conflict };
  }
  const both = bothChanged(keyed(base), o, t);
  if (both) return { conflict: both };
  const out = o.map((r) => ({ key: r.key, line: pick(r.key).line }));
  let after = -1; // where in `out` the last theirs row that ours also has sits
  for (const r of t) {
    const at = out.findIndex((x) => x.key === r.key);
    if (at >= 0) {
      after = at;
      continue;
    }
    const { line } = pick(r.key);
    if (line === null) continue;
    out.splice(after + 1, 0, { key: r.key, line });
    after += 1;
  }
  return { lines: out.map((x) => x.line).filter((line) => line !== null) };
}

/**
 * A file merged by `git merge-file --diff3`, each conflict resolved: `{ text }`, or `{ conflict, line }` naming the row
 * and the line where its hunk starts in ours (this branch's copy).
 */
export function resolveMerged(text) {
  const lines = text.split('\n');
  const out = [];
  let oursLine = 1;
  const marker = (ch) => (line) => line.startsWith(ch.repeat(MARKER)) && line[MARKER] !== ch;
  const [start, mid, sep, end] = ['<', '|', '=', '>'].map(marker);
  for (let i = 0; i < lines.length; i += 1) {
    if (!start(lines[i])) {
      out.push(lines[i]);
      oursLine += 1;
      continue;
    }
    const part = { ours: [], base: [], theirs: [] };
    let into = 'ours';
    for (i += 1; i < lines.length && !end(lines[i]); i += 1) {
      if (mid(lines[i])) into = 'base';
      else if (sep(lines[i])) into = 'theirs';
      else part[into].push(lines[i]);
    }
    const got = resolveHunk(part.base, part.ours, part.theirs);
    if (got.conflict) return { conflict: got.conflict, line: oursLine };
    out.push(...got.lines);
    oursLine += part.ours.length;
  }
  return { text: out.join('\n') };
}

/** Runs git in the current folder; its output, or a thrown error naming the command. */
function git(args, encoding = 'utf8') {
  const r = spawnSync('git', args, { encoding, maxBuffer: MAX_OUTPUT });
  // A git that could not run, or was stopped at the limit, says nothing on stderr: Node's own error says why.
  // Output past the limit can come with status 0, cut short: `error` tells it (#2860).
  if (r.error || r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.error?.message ?? String(r.stderr).trim()}`);
  return r.stdout;
}

/** Resolves one conflicted file in the working tree and stages it; a message naming the row on a refusal, else null. */
export function mergeFile(path) {
  const stage = (n) => git(['show', `:${n}:${path}`]);
  const dir = mkdtempSync(join(tmpdir(), 'docs-merge-'));
  try {
    const [ours, base, theirs] = ['ours', 'base', 'theirs'].map((name) => join(dir, name));
    writeFileSync(ours, stage(2));
    writeFileSync(base, stage(1));
    writeFileSync(theirs, stage(3));
    const merged = spawnSync('git', ['merge-file', '-p', '--diff3', `--marker-size=${MARKER}`, ours, base, theirs], { encoding: 'utf8', maxBuffer: MAX_OUTPUT });
    // Its status is the number of conflicts, capped at 127; an error is 255 (or null when killed): nothing is written.
    if (merged.error || merged.status === null || merged.status > 127 || typeof merged.stdout !== 'string') {
      throw new Error(`git merge-file failed on ${path}: ${merged.error?.message ?? String(merged.stderr ?? '').trim()}`);
    }
    const got = resolveMerged(merged.stdout);
    if (got.conflict) {
      const what = isRow({ line: got.conflict }) ? `the row ${got.conflict}` : `the line "${got.conflict}"`;
      return `${path}, line ${got.line}: ${what} was changed differently on both sides; merge it by hand.`;
    }
    writeFileSync(path, got.text);
    git(['add', '--', path]);
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function main(args) {
  const conflicted = new Set(git(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean));
  const files = (args.length ? args : DEFAULT_FILES).filter((f) => conflicted.has(f));
  if (files.length === 0) {
    console.log('docs:merge: none of those files is in conflict; nothing to do.');
    return 0;
  }
  let failed = 0;
  for (const file of files) {
    let refused;
    try {
      refused = mergeFile(file);
    } catch (error) {
      // A plain message, not a stack trace: a stage git has not got (a file added on both sides has no base), a failed
      // git. The file is left as git left it.
      refused = `${file}: could not merge it (${error.message}); merge it by hand.`;
    }
    if (refused) {
      console.error(`docs:merge: ${refused}`);
      failed += 1;
    } else console.log(`docs:merge: ${file} merged row by row and staged.`);
  }
  return failed ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
