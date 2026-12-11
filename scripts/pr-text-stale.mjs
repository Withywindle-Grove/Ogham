// Stale names in a spec's pull request text (retro of the log words trial, finding 2). PR 1102 merged naming
// `registerOlderKind` 3 times, after its fix round renamed it, and the fix round's pr-text was never appended. A line
// in CLAUDE.md ("Things Claude gets wrong", #628) named this fault already and did not stop it; this check does.
//
// Usage: npm run pr-text:stale -- <pr> [--notes <folder>] [--ref <commit>]
// - Lists each backticked code name in the pull request's text that the branch's head no longer holds:
//   an identifier (camelCase, PascalCase with an inner capital, or with `_`, or written as a call; of `a.b`, each
//   part) that `git grep -w` cannot find in code (outside docs/, Markdown, pictures and this check's own files), and a
//   file path that is not there. Known misses: a name some other code file still holds (a comment), and a path git
//   ignores or a bare output file name, listed as gone. A path counts when its first folder is one at the
//   top of the repository (so a notes-repository path such as `scratch/…` is not read), or when it is a bare file
//   name with a code ending (`.mjs`, `.ts`, `.tsx`, …), looked for anywhere. Fenced code blocks and spans holding
//   spaces, `<`, `*` or `{` are not read.
// - With --notes <folder>: lists each `pr-text-<key>.md` in that folder whose first `## ` heading (the ticket
//   heading; its first heading at any level, as pr-text:post keeps it) is not a line of the pull request's text: a
//   ticket status never appended.
// - --ref: the commit to read (default: the pull request's head, which must be fetched; CI checks it out).
// Exit 0: nothing listed. Exit 1: something listed (a name meant as gone: write it without backticks). Exit 2: not
// checked (the arguments, GitHub or git could not be read).
// The driver runs it before the `ready` label; CI's `local-review` job runs it as a warning only (.claude/agents/driver.md).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { githubRepo } from './tip-green.mjs';

const CODE_ENDINGS = /\.(mjs|cjs|js|mts|ts|tsx|jsx|sql|sh|css|json|py|ya?ml)$/i;
const ANY_ENDING = /\.[A-Za-z0-9]{1,5}$/;
/** Where an identifier is looked for: code, not the docs, Markdown, pictures or this check's own files. */
const CODE_ONLY = [':!docs/', ':!*.md', ':!*.png', ':!*.jpg', ':!*.webp', ':!scripts/pr-text-stale.mjs', ':!scripts/pr-text-stale.test.mjs'];

/** The backticked spans of a Markdown text, fenced code blocks left out. */
export function backticked(markdown) {
  const withoutFences = markdown.replace(/^\s*```[\s\S]*?^\s*```/gm, '');
  return [...withoutFences.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());
}

/**
 * A span read as a code name: { kind: 'identifier' | 'path' | 'file', name }, or null when it is neither. A dotted
 * name (`a.bCall`) gives a list: each part that looks like code, so a rename of any part is seen.
 */
export function codeName(span) {
  const call = /^([A-Za-z_][\w.]*)\(.*\)$/.exec(span);
  const plain = call ? `${call[1]}()` : span;
  if (/[\s<>*{}$'"]/.test(plain) || /^(https?:|-|\.\.?\/|\/|~)/.test(plain)) return null;
  const bare = plain.replace(/:\d+(-\d+)?$/, '');
  const called = bare.endsWith('()');
  const dotted = called ? bare.slice(0, -2) : bare;
  // `registry.registerKind`: each part is read; the result is the first that looks like code.
  if (/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)+$/.test(dotted) && !CODE_ENDINGS.test(dotted)) {
    const words = dotted.split('.');
    const parts = words.map((part, i) => codeName(called && i === words.length - 1 ? `${part}()` : part)).filter(Boolean);
    return parts.length ? parts : null;
  }
  const name = dotted;
  if (/^[A-Za-z_][\w]*$/.test(name)) {
    const looksLikeCode = called || /[a-z][A-Z]/.test(name) || /\w_\w/.test(name);
    return looksLikeCode && name.length >= 4 ? { kind: 'identifier', name } : null;
  }
  if (name.includes('/') && (ANY_ENDING.test(name) || name.endsWith('/'))) return { kind: 'path', name: name.replace(/\/$/, '') };
  if (/^[\w.-]+$/.test(name) && CODE_ENDINGS.test(name)) return { kind: 'file', name };
  return null;
}

/**
 * The code names of a text that `has` says are gone, each once, in order. `has` answers for one code name:
 * true (present), false (gone) or null (not read, such as a path outside the repository's top folders).
 */
export function staleNames(markdown, has) {
  const seen = new Set();
  const stale = [];
  for (const span of backticked(markdown)) {
    for (const code of [codeName(span) ?? []].flat()) {
      if (seen.has(code.name)) continue;
      seen.add(code.name);
      if (has(code) === false) stale.push(code.name);
    }
  }
  return stale;
}

/**
 * The notes files whose ticket heading the text does not hold. `files` are { name, text }; only `pr-text-*.md`
 * count. Returns lines to print.
 */
export function missingNotes(markdown, files) {
  const lines = new Set(markdown.split(/\r?\n/).map((line) => line.trim()));
  const missing = [];
  for (const { name, text } of files) {
    if (!/^pr-text-.+\.md$/.test(name)) continue;
    // Its first heading, at any level: the title pr-text:post keeps in a ticket's summary.
    const heading = text.split(/\r?\n/).find((line) => /^#{1,6}\s/.test(line))?.trim();
    if (!heading) missing.push(`${name}: it has no ticket heading (a "#" line)`);
    else if (!lines.has(heading)) missing.push(`${name}: the pull request's text does not hold its heading "${heading}"`);
  }
  return missing;
}

/** Answers `has` for one code name at a commit, from git. */
export function gitHas(ref, cwd, env = process.env) {
  const run = (...args) => spawnSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const files = run('ls-tree', '-r', '--name-only', ref).stdout.split('\n').filter(Boolean);
  const top = new Set(files.map((file) => file.split('/')[0]));
  const folders = new Set(files.flatMap((file) => file.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
  const fileSet = new Set(files);
  return (code) => {
    // Code only: the docs can name an old name on purpose (a 09 line about the rename), this check's own files hold an
    // example, and docs/ holds most of the repository's 360 MB of pictures (review of #1114, findings 3 and 4).
    if (code.kind === 'identifier') return run('grep', '-q', '-w', '-F', '-e', code.name, ref, '--', ...CODE_ONLY).status === 0;
    if (code.kind === 'file') return files.some((file) => file === code.name || file.endsWith(`/${code.name}`));
    if (!top.has(code.name.split('/')[0])) return null;
    return fileSet.has(code.name) || folders.has(code.name);
  };
}

function parse(argv) {
  const opts = { pr: undefined, notes: undefined, ref: undefined };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--notes') opts.notes = argv[++i];
    else if (argv[i] === '--ref') opts.ref = argv[++i];
    else if (/^\d+$/.test(argv[i]) && !opts.pr) opts.pr = argv[i];
    else return { error: `not understood: ${argv[i]}` };
  }
  if (!opts.pr || (argv.includes('--notes') && !opts.notes) || (argv.includes('--ref') && !opts.ref))
    return { error: 'a pull request number is needed, and --notes and --ref each take a value' };
  return opts;
}

export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const opts = parse(argv);
  if (opts.error) {
    log(`${opts.error}\nUsage: npm run pr-text:stale -- <pr> [--notes <folder>] [--ref <commit>]`);
    return 2;
  }
  let pr;
  try {
    const repo = env.GITHUB_REPOSITORY ?? githubRepo(execFileSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' }));
    pr = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/pulls/${opts.pr}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (error) {
    log(`Not checked: the pull request could not be read from GitHub (${String(error.message).split('\n')[0]}).`);
    return 2;
  }
  const ref = opts.ref ?? pr.head.sha;
  if (spawnSync('git', ['cat-file', '-e', `${ref}^{commit}`], { cwd }).status !== 0) {
    log(`Not checked: ${ref} is not here. Fetch the pull request's branch (git fetch origin ${pr.head.ref}) or name --ref.`);
    return 2;
  }
  const text = pr.body ?? '';
  const stale = staleNames(text, gitHas(ref, cwd, env));
  let notes = [];
  if (opts.notes) {
    try {
      const folder = resolve(cwd, opts.notes);
      const names = readdirSync(folder).filter((name) => /^pr-text-.+\.md$/.test(name));
      notes = missingNotes(text, names.map((name) => ({ name, text: readFileSync(join(folder, name), 'utf8') })));
    } catch (error) {
      log(`Not checked: the notes folder could not be read (${error.message}).`);
      return 2;
    }
  }
  for (const name of stale) log(`- \`${name}\` is in the pull request's text, but not at ${ref.slice(0, 8)}: renamed or removed?`);
  for (const line of notes) log(`- ${line}`);
  if (stale.length || notes.length) {
    log('Bring the pull request text up to date (npm run pr-text:post), or write a name meant as gone without backticks.');
    return 1;
  }
  log(`Nothing stale: every code name in the text is at ${ref.slice(0, 8)}${opts.notes ? ', and every ticket status is in it' : ''}.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(run(process.argv.slice(2)));
}
