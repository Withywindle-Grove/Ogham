// Reads many git objects in one call (#2295): one git call for each remote branch made `npm run migrations:pending`
// take minutes. Used by scripts/migrations-pending.mjs.
import { execFileSync } from 'node:child_process';
import { withoutGitVariables } from './git-test-env.mjs';

/**
 * `git cat-file <flag>` over a list of object names in one call: an answer per name, in order, as { oid, content }, or
 * null for a name git lacks. With --batch-check there is no content.
 */
export function catFile(flag, names, cwd) {
  if (names.length === 0) return [];
  const out = execFileSync('git', ['cat-file', flag], {
    cwd,
    env: withoutGitVariables(process.env),
    input: `${names.join('\n')}\n`,
    maxBuffer: 1024 * 1024 * 1024,
  });
  let at = 0;
  return names.map(() => {
    const end = out.indexOf(10, at);
    const header = /^([0-9a-f]+) \w+ (\d+)$/.exec(out.toString('utf8', at, end));
    at = end + 1;
    if (!header) return null;
    if (flag === '--batch-check') return { oid: header[1] };
    const content = out.subarray(at, at + Number(header[2]));
    at += content.length + 1;
    return { oid: header[1], content };
  });
}

/** The .sql files of a git tree object, as a map of name to blob id: its entries are "<mode> <name>", a zero byte, the id. */
function sqlFilesOf(tree, idBytes) {
  const files = new Map();
  for (let at = 0; at < tree.length; ) {
    const space = tree.indexOf(32, at);
    const zero = tree.indexOf(0, space);
    const name = tree.toString('utf8', space + 1, zero);
    at = zero + 1 + idBytes;
    if (name.endsWith('.sql')) files.set(name, tree.toString('hex', zero + 1, at));
  }
  return files;
}

/**
 * The .sql files directly in one folder (`supabase/migrations/`) on many refs, in two git calls however many refs there
 * are (#2295: one call a branch took 5 minutes for 1,900 branches). Returns a map of ref to a map of file name to blob
 * id; most branches share a few folders. A ref git lacks, or one without the folder, gives an empty map.
 */
export function sqlFilesByRef(refs, folder, cwd) {
  const trees = catFile('--batch-check', refs.map((ref) => `${ref}:${folder.replace(/\/$/, '')}`), cwd).map((found) => found?.oid);
  const ids = [...new Set(trees.filter(Boolean))];
  const filesOf = new Map(catFile('--batch', ids, cwd).map(({ oid, content }) => [oid, sqlFilesOf(content, oid.length / 2)]));
  return new Map(refs.map((ref, i) => [ref, filesOf.get(trees[i]) ?? new Map()]));
}
