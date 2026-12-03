// The private setting packs for the local-only tests (hard rule 2: packs are never committed, so on GitHub, where the
// folder is missing, these tests are skipped). They read one folder, the newest-pack folder, never a build folder, so a
// broken candidate in a build folder fails no other session's tests (7c-12 d; spec pack-creation-skill, #490).
//   The folder is PACKS_DIR when set, else packs/_current in this checkout, else in the main checkout (from a worktree,
// .claude/worktrees/<name>). Only its own *.pack.json files are read. Holds no game content. Packs are told apart by
// their meta.id and listed in its order, never by folder or file name; two packs of one setting under different ids
// (old and new side by side, 7c-7 B) are both kept.

/** A pack file's version as numbers ("…-0.6.1.pack.json" gives [0, 6, 1]); [0] when its name has none. */
export const versionOf = (path: string) => (/-([\d.]+)\.pack\.json$/.exec(path)?.[1] ?? '0').split('.').map(Number);

/** A pack's meta.id from its raw text, or the path when it has none (or doesn't read), so it still stands alone. */
export function packIdOf(path: string, raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    const meta = typeof parsed === 'object' && parsed !== null && 'meta' in parsed ? parsed.meta : undefined;
    const id = typeof meta === 'object' && meta !== null && 'id' in meta ? meta.id : undefined;
    return typeof id === 'string' && id !== '' ? id : path;
  } catch {
    return path;
  }
}

const newer = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
};

export type RealPack = { id: string; path: string; raw: string };

/** One pack per meta.id (the newer version when two files share one), sorted by meta.id, each with its raw text. */
export function packsById(files: Record<string, string>): RealPack[] {
  const chosen = new Map<string, string>();
  for (const [path, raw] of Object.entries(files)) {
    const id = packIdOf(path, raw);
    const held = chosen.get(id);
    if (!held || newer(versionOf(path), versionOf(held))) chosen.set(id, path);
  }
  // The `!` is true: every path in `chosen` is a key of `files` (the loop above took it from there).
  return [...chosen.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([id, path]) => ({ id, path, raw: files[path]! }));
}

/** The newest-pack folder: PACKS_DIR, else packs/_current here, else in the main checkout; null where none is there. */
export function findPackFolder(packsDir: string | undefined, cwd: string, exists: (path: string) => boolean): string | null {
  const here = cwd.replace(/\\/g, '/');
  return [packsDir, `${here}/packs/_current`, `${here}/../../../packs/_current`].find((d): d is string => !!d && exists(d)) ?? null;
}

type Fs = { existsSync: (p: string) => boolean; readdirSync: (p: string) => string[]; readFileSync: (p: string, e: 'utf8') => string };

/** The newest-pack folder's packs, one per meta.id in its order; empty where the folder is missing (GitHub). */
export async function readNewestPacks(): Promise<RealPack[]> {
  // The casts are true, and needed: this file is type-checked with the browser's types, which have no `node:fs` and
  // no `process`; these tests only run under Vitest in Node, where both are there with the shapes named here. The
  // `as string` keeps the bundler from resolving `node:fs` for the browser build.
  const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs;
  const node =(globalThis as unknown as { process: { env: Record<string, string | undefined>; cwd: () => string } }).process;
  const dir = findPackFolder(node.env.PACKS_DIR, node.cwd(), fs.existsSync);
  if (!dir) return [];
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.pack.json'));
  return packsById(Object.fromEntries(names.map((f) => [`${dir}/${f}`, fs.readFileSync(`${dir}/${f}`, 'utf8')])));
}
