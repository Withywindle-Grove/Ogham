// The sandbox copy's files (issue #771; review of #778, findings 3 to 5): which files it copies, and which it takes
// back when the run fails. The storage service and the database answers are faked here; the real ones are used in
// supabase/tests/sandbox-copy-771.test.ts.
import { describe, expect, it } from 'vitest';
import { copyCampaign } from './sandbox-copy-lib.mjs';

const SOURCE = '0f2b5d1e-6c7a-4b8e-9d0f-1a2b3c4d5e6f';
const PLAYER = '11111111-2222-4333-8444-555555555555';
const GM = '22222222-3333-4444-8555-666666666666';
const ASSET_ONE = 'aaaaaaaa-0000-4000-8000-000000000001';
const ASSET_TWO = 'aaaaaaaa-0000-4000-8000-000000000002';
const HOMEBREW = 'bbbbbbbb-0000-4000-8000-000000000001';

/**
 * A storage service in memory: `files` maps "<bucket>/<path>" to its text. It lists one folder level at a time (a
 * folder comes back with id null) and honours `limit` and `offset`, as the real one does; `failCopyAt` makes that
 * copy (counted from 1) fail with an error that is not "not found".
 */
function fakeStorage(files, { failCopyAt = 0 } = {}) {
  let copies = 0;
  return {
    files,
    from(bucket) {
      return {
        async copy(from, to) {
          copies += 1;
          if (copies === failCopyAt) return { error: { message: 'the storage service is unreachable' } };
          if (!(`${bucket}/${from}` in files)) return { error: { message: 'Object not found' } };
          files[`${bucket}/${to}`] = files[`${bucket}/${from}`];
          return { error: null };
        },
        async list(folder, { limit = 100, offset = 0 } = {}) {
          const prefix = `${bucket}/${folder}/`;
          const names = new Map();
          for (const key of Object.keys(files).filter((k) => k.startsWith(prefix)).sort()) {
            const [name, ...deeper] = key.slice(prefix.length).split('/');
            if (!names.has(name)) names.set(name, deeper.length > 0 ? null : `id-${name}`);
          }
          return { data: [...names].slice(offset, offset + limit).map(([name, id]) => ({ id, name })), error: null };
        },
        async remove(paths) {
          for (const path of paths) delete files[`${bucket}/${path}`];
          return { data: [], error: null };
        },
      };
    },
  };
}

const look = (homebrew = null, assets = [ASSET_ONE, ASSET_TWO]) => ({
  campaign: { id: SOURCE, name: 'The Reedmouth Delve' },
  gm: GM,
  player: PLAYER,
  assets: assets.map((id) => ({ id, path: `${SOURCE}/${id}` })),
  homebrew,
});

/** The database, faked: the read before the copy, the block (`block` runs it), then "is the copy there?" (`kept`). */
const fakeRun =
  ({ block = () => '[]', kept = false, homebrew = null, assets } = {}) =>
  (_target, sql) => {
    if (sql.startsWith('do $copy$')) return block();
    if (sql.includes('as homebrew')) return JSON.stringify([look(homebrew, assets)]);
    return JSON.stringify([{ kept }]);
  };
const dropped = () => {
  throw new Error('the connection dropped');
};

const sourceFiles = () => ({ [`campaign-files/${SOURCE}/${ASSET_ONE}`]: 'a sketch', [`campaign-files/${SOURCE}/${ASSET_TWO}`]: 'a heron' });
const keys = (storage) => Object.keys(storage.files).sort();

describe('sandbox copy: the files', () => {
  // Purpose (finding 3): when copying a later file fails, the files already copied are taken back.
  it.fails('takes back the files it copied when a later file fails', async () => {
    const storage = fakeStorage(sourceFiles(), { failCopyAt: 2 });
    await expect(copyCampaign({ target: [], storage, source: SOURCE, player: PLAYER, run: fakeRun() })).rejects.toThrow(/unreachable/);
    expect(keys(storage)).toEqual(Object.keys(sourceFiles()).sort());
  });

  // Purpose (finding 4): every homebrew file is copied, those in folders and those past the first thousand too.
  it.fails('copies every homebrew file, in folders and past a thousand', async () => {
    const files = { [`pack-files/${HOMEBREW}/maps/mill.png`]: 'the mill', [`pack-files/${HOMEBREW}/maps/deep/weir.png`]: 'the weir' };
    for (let i = 0; i < 1001; i += 1) files[`pack-files/${HOMEBREW}/f${String(i).padStart(4, '0')}.txt`] = `file ${i}`;
    const storage = fakeStorage(files);
    const done = await copyCampaign({ target: [], storage, source: SOURCE, player: PLAYER, run: fakeRun({ homebrew: HOMEBREW, assets: [] }) });
    const copied = keys(storage).filter((key) => key.startsWith('pack-files/') && !key.startsWith(`pack-files/${HOMEBREW}/`));
    expect(copied).toHaveLength(1003);
    expect(copied.filter((key) => key.endsWith('/maps/deep/weir.png'))).toHaveLength(1);
    expect(done.missing).toEqual([]);
  });

  // Purpose (finding 5): when the database's answer is lost after it kept the copy, the copy's pictures stay.
  it.fails("keeps the files of a copy the database kept, though the run failed", async () => {
    const storage = fakeStorage(sourceFiles());
    await expect(copyCampaign({ target: [], storage, source: SOURCE, player: PLAYER, run: fakeRun({ block: dropped, kept: true }) })).rejects.toThrow(/connection dropped/);
    expect(keys(storage)).toHaveLength(4);
  });

  // Purpose: when the database kept nothing, the files the run copied are taken back.
  it('takes the files back when the database kept nothing', async () => {
    const storage = fakeStorage(sourceFiles());
    await expect(copyCampaign({ target: [], storage, source: SOURCE, player: PLAYER, run: fakeRun({ block: dropped }) })).rejects.toThrow(/connection dropped/);
    expect(keys(storage)).toEqual(Object.keys(sourceFiles()).sort());
  });
});
