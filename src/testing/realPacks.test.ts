// The real-pack loader: the tests that read real packs read one folder, the newest-pack folder, never the build
// folders (7c-12 d; spec pack-creation-skill, #490). Invented paths and packs only (no game content).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findPackFolder, packIdOf, packsById, readNewestPacks, versionOf } from './realPacks.ts';

const pack = (id: string | null) => JSON.stringify({ meta: id === null ? { name: 'Unnamed' } : { id } });

type Node = {
  fs: { mkdtempSync: (p: string) => string; writeFileSync: (p: string, s: string) => void; mkdirSync: (p: string) => void; rmSync: (p: string, o: object) => void };
  os: { tmpdir: () => string };
};
const node = async (): Promise<Node> => ({
  fs: (await import(/* @vite-ignore */ 'node:fs' as string)) as Node['fs'],
  os: (await import(/* @vite-ignore */ 'node:os' as string)) as Node['os'],
});

describe('findPackFolder', () => {
  // Purpose: the folder named by PACKS_DIR wins; else the newest-pack folder under the checkout, else under the main
  // checkout when this is a worktree; never a build folder.
  it('looks in PACKS_DIR, then packs/_current here, then in the main checkout', () => {
    const only = (...there: string[]) => (p: string) => there.includes(p);
    expect(findPackFolder('/elsewhere/fen', '/x', only('/elsewhere/fen', '/x/packs/_current'))).toBe('/elsewhere/fen');
    expect(findPackFolder(undefined, '/x', only('/x/packs/_current'))).toBe('/x/packs/_current');
    expect(findPackFolder(undefined, '/x/.claude/worktrees/w', only('/x/.claude/worktrees/w/../../../packs/_current'))).toBe('/x/.claude/worktrees/w/../../../packs/_current');
    expect(findPackFolder('', 'C:\\x', only('C:/x/packs/_current'))).toBe('C:/x/packs/_current');
  });

  // Purpose: where the folder is missing (GitHub), there is no folder, so the real-pack tests skip.
  it('finds nothing where the folder is missing, even when PACKS_DIR names a folder that is not there', () => {
    expect(findPackFolder('/gone', '/x', () => false)).toBeNull();
  });
});

describe('packsById', () => {
  it('reads the version from a pack file name, and from an old candidate name', () => {
    expect(versionOf('/x/packs/_current/bog-lurkers-0.10.2.pack.json')).toEqual([0, 10, 2]);
    expect(versionOf('/x/packs/_current/candidate-0.6.1.pack.json')).toEqual([0, 6, 1]);
    expect(versionOf('/x/packs/_current/add-on.pack.json')).toEqual([0]);
  });

  // Purpose: one file per meta.id, the newer version when two share an id, listed in meta.id order.
  it('keeps one pack per meta.id, the newest version, whatever the file is called, in meta.id order', () => {
    const files = {
      '/x/packs/_current/lantern-wardens-0.3.2.pack.json': pack('lantern-wardens'),
      '/x/packs/_current/wardens-renamed-0.3.10.pack.json': pack('lantern-wardens'),
      '/x/packs/_current/bog-lurkers-0.6.2.pack.json': pack('bog-lurkers'),
      '/x/packs/_current/add-on.pack.json': pack(null),
    };
    expect(packsById(files).map(({ id, path }) => [id, path])).toEqual([
      ['/x/packs/_current/add-on.pack.json', '/x/packs/_current/add-on.pack.json'],
      ['bog-lurkers', '/x/packs/_current/bog-lurkers-0.6.2.pack.json'],
      ['lantern-wardens', '/x/packs/_current/wardens-renamed-0.3.10.pack.json'],
    ]);
  });

  // Purpose (7c-7 B, old and new packs side by side): two packs of one setting under different ids are both kept, so
  // a test that picks a pack by its id still finds the one it names.
  it('keeps two packs of one setting under different ids side by side', () => {
    const files = {
      '/x/packs/_current/bog-lurkers-0.6.2.pack.json': pack('bog-lurkers'),
      '/x/packs/_current/bog-lurkers-1.0.0.pack.json': pack('bog-lurkers-2'),
    };
    expect(packsById(files).map(({ id }) => id)).toEqual(['bog-lurkers', 'bog-lurkers-2']);
  });

  it('treats a file that does not read as its own pack, by path', () => {
    expect(packIdOf('/x/packs/a/b.pack.json', '{ not json')).toBe('/x/packs/a/b.pack.json');
  });
});

describe('readNewestPacks', () => {
  afterEach(() => vi.unstubAllEnvs());

  // Purpose: where the folder exists, its pack files are read (and nothing else in it); a build folder beside them is not.
  it('reads the pack files of the folder PACKS_DIR names, and no folder inside it', async () => {
    const { fs, os } = await node();
    const dir = fs.mkdtempSync(`${os.tmpdir()}/one-folder-`);
    try {
      fs.writeFileSync(`${dir}/bog-lurkers-0.6.2.pack.json`, pack('bog-lurkers'));
      fs.writeFileSync(`${dir}/notes.json`, '{}');
      fs.mkdirSync(`${dir}/build`);
      fs.writeFileSync(`${dir}/build/bog-lurkers-candidate-0.7.0.pack.json`, pack('mire-candidate'));
      vi.stubEnv('PACKS_DIR', dir);
      expect((await readNewestPacks()).map(({ id, path }) => [id, path])).toEqual([['bog-lurkers', `${dir}/bog-lurkers-0.6.2.pack.json`]]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
