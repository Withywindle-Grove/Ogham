// How scripts/guard-test-shell.mjs reads `git apply` and `git am` (#2054): whether a patch they name holds a test file.
import { posix, resolve } from 'node:path';
import { pathOf, programOf, segments } from './guard-shell-words.mjs';

/** An option of `git apply` or `git am` whose value may be the next word. */
const PATCH_VALUE = /^(?:-p|-C|--directory|--include|--exclude|--whitespace|--build-fake-ancestor|--patch-format)$/;

/**
 * The words of a part, up to a `#` comment. A quoted value stays one word with the key it is joined to (`body="a b"`),
 * and `quoted` lists each word that holds quotes; but double quotes with a
 * `$(` or a backtick in them run what they hold, so those words are read one by one.
 */
function wordsOf(part) {
  const out = [];
  const quoted = new Set();
  for (const [word, whole] of part.matchAll(/((?:[^\s"']|"(?:\\.|(?!\$\()[^"\\`])*"|'[^']*')+)|\S+/g)) {
    if (word.startsWith('#')) break;
    if (whole !== undefined && /["']/.test(word)) quoted.add(out.length);
    out.push(whole === undefined ? word : word.replace(/["']/g, ''));
  }
  out.quoted = quoted;
  return out;
}

/** The files a patch's text names: its `diff --git`, `---`, `+++`, rename and copy lines. */
function patchedFiles(text) {
  const files = [];
  for (const line of text.split(/\r?\n/)) {
    const both = /^diff --git (.+)$/.exec(line);
    if (both) files.push(...both[1].split(' '));
    const one = /^(?:---|\+\+\+|(?:rename|copy) (?:from|to)) ([^\t]+)/.exec(line);
    if (one) files.push(one[1]);
  }
  return files.map((file) => file.replace(/^"|"$/g, ''));
}

/** The words of an apply that name a patch: no option, no option's value, and nothing of a `>` redirect. */
function patchWords(rest) {
  const isOutput = (x) => /^(?:\d*|&)>/.test(x ?? '');
  return rest.filter((x, i) => !x.startsWith('-') && !isOutput(x) && !/^(?:\d*|&)>{1,2}\|?$/.test(rest[i - 1] ?? '') && !PATCH_VALUE.test(rest[i - 1] ?? ''));
}

/** Whether a part of the command names the file `name`, as a whole word or after a sign (`>x`, `--output=x`, `/tmp/x`). */
const namesFile = (segment, name) => new RegExp(`(?<![\\w.-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.-])`).test(segment);

/**
 * Whether `git apply` or `git am` (`sub`), with the words `rest` after it, changes a test file, or may do so unread.
 * `before` are the command's parts before this one, which may write the patch; `bases` the folders it may run in, the
 * last one where it ends up; `isTestWord` says whether a path is a test file's.
 */
function patchesTest(sub, rest, { bases, world, before, isTestWord }) {
  const has = (...names) => rest.some((x) => names.includes(x));
  if (sub === 'apply' && has('--stat', '--numstat', '--summary', '--check') && !has('--apply')) return false;
  if (sub === 'am' && (has('--abort', '--quit', '--skip', '--continue', '--resolved', '-r') || rest.some((x) => x.startsWith('--show-current-patch')))) return false;
  const patches = patchWords(rest);
  if (patches.length === 0 || has('-')) return true;
  const joined = rest.find((x) => x.startsWith('--directory='))?.slice('--directory='.length);
  const folder = pathOf(joined ?? (has('--directory') ? (rest[rest.indexOf('--directory') + 1] ?? '') : ''));
  return patches.some((patch) => {
    const name = pathOf(patch);
    // `git format-patch` names the files it writes by itself.
    if (before.some((segment) => /\bgit\s.*\bformat-patch\b/.test(segment))) return true;
    if (before.some((segment) => namesFile(segment, posix.basename(name)))) return true;
    return bases.some((base, at) => {
      let text;
      try {
        text = world.read(resolve(base, name));
      } catch {
        return at === bases.length - 1;
      }
      // `a/` and `b/`, or whatever `-p<n>` takes off: each shorter path counts.
      return patchedFiles(text).some((file) => file.split('/').some((_, from, parts) => isTestWord(posix.join(folder, ...parts.slice(from)))));
    });
  });
}

/**
 * The command without the text of its here-documents, which no shell runs, but for one fed to a shell (`bash <<EOF`). A
 * `<<` whose closing word never comes opens none.
 */
function withoutNotes(command) {
  const lines = command.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]);
    const opened = /(?<!<)<<-?\s*(["']?)([\w-]+)\1/.exec(lines[i]);
    // `check-slot.sh` names a script: only `sh`, `bash` and the like as a word of their own read the text as commands.
    if (!opened || /(?<![\w.-])(?:ba|z|da|k)?sh\b/.test(lines[i])) continue;
    const end = lines.findIndex((line, at) => at > i && line.trim() === opened[2]);
    if (end > 0) i = end;
  }
  return out.join('\n');
}

/** A read or apply of a patch that writes no file, so no patch file either. */
const WRITES_NO_PATCH = /^\s*git\s+(?:-C\s+\S+\s+)?(?:apply|am)\s[^>]*$/;

/**
 * Whether a shell command runs `git apply` or `git am` of a patch that holds a test file, or that cannot be read. Git is
 * looked for at each word (`if git …`, `timeout 60 git …`, `(git …`), but not in a part that prints or searches.
 */
export function appliesTestPatch(command, { bases, world, isTestWord }) {
  const lines = withoutNotes(command);
  const parts = segments(lines.replace(/\\\r?\n/g, ' '));
  return parts.some((part, index) => {
    const w = wordsOf(part);
    if (/^(?:echo|printf|e?grep|rg)$/.test(programOf(w[0] ?? ''))) return false;
    const before = parts.slice(0, index).filter((segment) => !WRITES_NO_PATCH.test(segment.replace(/(?:\d*|&)>{1,2}\s*(?:&\d|\/dev\/null)/g, '')));
    return w.some((word, verb) => {
      if (w.quoted.has(verb) || programOf(word.replace(/^.*[({&`]/, '')) !== 'git') return false;
      let at = verb + 1;
      let from = bases;
      while (at < w.length && w[at].startsWith('-')) {
        if (w[at] === '-C' && w[at + 1]) from = from.map((base) => resolve(base, pathOf(w[at + 1])));
        at += /^(?:-C|-c|--git-dir|--work-tree|--namespace)$/.test(w[at]) ? 2 : 1;
      }
      const sub = pathOf(w[at] ?? '');
      return (sub === 'apply' || sub === 'am') && patchesTest(sub, w.slice(at + 1), { bases: from, world, before, isTestWord });
    });
  });
}
