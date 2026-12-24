// Ticket #1609 (hardening study S10): the database refuses a pack over a limit, on import and on every save over a stored
// pack: 25 MB the whole pack, 20,000 entries, 256 KB one entry (Francis, 22 Dec 2026), a rules set apart, which only the
// whole pack's limit holds (23 Dec 2026). Sizes are the database's own
// (pg_column_size), so each test pads an entry's notes to land on a limit exactly; the padding is one letter repeated, so
// a size taken after compression would pass far over the limit. CI's local database, or the TEST project (there
// without the whole pack's limit); invented content. Each test's purpose is its first comment line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { jsonbBytes } from '../../scripts/pack-entry-size.mjs';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { isHosted } from './testProject.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const MAX_PACK = 25 * 1024 * 1024;
const MAX_ENTRIES = 20_000;
const MAX_ENTRY = 256 * 1024;
const TOO_LARGE = 'GR413';
/** What library_entries' own check answers for a kind it does not know: the call got past the limits. */
const PAST_THE_LIMITS = '23514';

interface Entry {
  kind: string;
  pack_entry_id: string;
  name: string;
  data: { id: string; name: string; notes: string };
}
type Meta = Record<string, unknown> & { name: string; version: string };

let world: World;

/** The entry `reed-<n>`; n has six digits, so every entry is the same size but for its notes. */
const reed = (n: number, notes = '', kind = 'item'): Entry => {
  const id = `reed-${String(100_000 + n)}`;
  return { kind, pack_entry_id: id, name: `Reed ${String(100_000 + n)}`, data: { id, name: 'Reed', notes } };
};
/** The database's size of this value, as import_pack measures it. */
const sizeOf = (value: unknown): number =>
  Number((JSON.parse(runSql(sqlTarget(), `select pg_column_size($j$${JSON.stringify(value)}$j$::jsonb) as bytes`)) as { bytes: number }[])[0]?.bytes);

/** What an entry weighs besides its notes: measured with notes long enough that no short form is used. */
let entryRest = 0;
/** The entry n, padded to exactly this many bytes. */
const padded = (n: number, bytes: number) => reed(n, 'x'.repeat(bytes - entryRest));

/** Entries that, with this meta, make a pack of exactly the whole limit. */
function fullPack(meta: Meta): Entry[] {
  const each = 250 * 1024;
  let left = MAX_PACK - sizeOf(meta);
  const entries: Entry[] = [];
  while (left > 0) {
    // The last two share what is left, so neither is over an entry's own limit nor too small to pad.
    const bytes = left > 2 * each ? each : left > each ? Math.floor(left / 2) : left;
    entries.push(padded(entries.length, bytes));
    left -= bytes;
  }
  return entries;
}

const save = (meta: Meta, entries: Entry[], replacePackId?: string) =>
  world.gm.db.rpc('import_pack', { meta, entries, ...(replacePackId ? { replace_pack_id: replacePackId } : {}) });
const packsNamed = async (name: string) => must(await world.admin.from('packs').select('id').eq('owner_user_id', world.gm.id).eq('name', name)) as { id: string }[];
const stored = async (packId: string) =>
  must(await world.admin.from('library_entries').select('pack_entry_id, removed').eq('pack_id', packId).order('pack_entry_id')) as { pack_entry_id: string; removed: boolean }[];
const idsOf = (entries: Entry[]) => entries.map((e) => e.pack_entry_id).sort();

beforeAll(async () => {
  world = await buildWorld();
  entryRest = sizeOf(reed(0, 'x'.repeat(1000))) - 1000;
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 300_000);

describe('one entry’s limit (#1609)', () => {
  it('takes an entry of exactly 256 KB', async () => {
    // Purpose: the limit is the largest size allowed, not the first refused.
    const entry = padded(0, MAX_ENTRY);
    expect(sizeOf(reed(0, 'x'.repeat(5000)))).toBe(entryRest + 5000);
    const id = must(await save({ name: 'One full reed', version: '1' }, [entry])) as string;
    expect(await stored(id)).toEqual([{ pack_entry_id: entry.pack_entry_id, removed: false }]);
  }, 60_000);

  it('refuses an entry one byte over, and saves nothing of its pack', async () => {
    // Purpose: one huge entry can't freeze the device that downloads it, though the pack is small.
    const name = 'One reed too many';
    const done = await save({ name, version: '1' }, [reed(1), padded(0, MAX_ENTRY + 1)]);
    expect(done.error?.code).toBe(TOO_LARGE);
    expect(await packsNamed(name)).toEqual([]);
  }, 60_000);

  it('names the entry it refuses: a map of many numbers, not a longer text beside it', async () => {
    // Purpose: a number takes the database about five times its text, so only the database can say which entry is over.
    const shapes = Array.from({ length: 4_800 }, (_, n) => [n % 90, n % 60, 3, 2]);
    const map = { ...reed(1), data: { ...reed(1).data, shapes } };
    const prose = reed(2, 'x'.repeat(100 * 1024));
    expect(JSON.stringify(map).length).toBeLessThan(JSON.stringify(prose).length);
    expect((await save({ name: 'A map of many reeds', version: '1' }, [prose, map])).error).toMatchObject({ code: TOO_LARGE, details: `item/${map.pack_entry_id}` });
  }, 60_000);

  it('measures an entry as the pack checker does (scripts/pack-entry-size.mjs)', () => {
    // Purpose: the checker works out the database's own size, so a pack that passes it is not refused here: numbers of
    // every length, letters of more than one byte, empty and nested parts, and keys the database puts in its own order.
    const numbers = [0, 7, -7, 42, 9_999, 10_000, 12_345, 100_000_000, 123_456_789, 0.5, 1.5, 12.0625, 0.0001, 0.00001, 1e21, 1.25e-7];
    const values = [
      { filler: 'x'.repeat(200), numbers },
      { filler: 'é'.repeat(200), b: { z: [], a: {}, long: [null, true, false, 'reed'] }, aa: 'x', c: 3 },
      { filler: 'x'.repeat(201), numbers: numbers.map((n) => ({ n, word: 'mist' })), empty: '' },
      Array.from({ length: 60 }, (_, n) => [n, 'r'.repeat(n % 5), { at: n / 4 }]),
    ];
    expect(values.map(jsonbBytes)).toEqual(values.map(sizeOf));
  }, 60_000);

  it('takes a rules set of 900 KB with its reference panels inside it, on an import and on an Update', async () => {
    // Purpose: a rules set holds the pack's reference panels (07 `gmReference`), so an entry's limit is not asked of it;
    // an item of that size beside it is refused, and so is one an Undo writes back as kept.
    const panels = (word: string) => Array.from({ length: 30 }, (_, n) => ({ id: `panel-${n}`, title: `Panel ${n}`, entries: [{ heading: 'Reeds', text: word.repeat((30 * 1024) / word.length) }] }));
    const rules = (word: string): Entry => ({ ...reed(0, '', 'rulesSet'), data: { ...reed(0).data, gmReference: panels(word) } as Entry['data'] });
    // Its text is measured here: it is too long to hand to the command `sizeOf` runs.
    expect(JSON.stringify(rules('x')).length).toBeGreaterThan(900 * 1024);
    const meta: Meta = { name: 'Reeds with panels', version: '1' };
    const id = must(await save(meta, [rules('x'), reed(1)])) as string;
    must(await save({ ...meta, version: '2' }, [rules('y'), reed(1)], id));
    const row = must(await world.admin.from('library_entries').select('data').eq('pack_id', id).eq('kind', 'rulesSet').single()) as { data: unknown };
    expect(JSON.stringify(row.data)).toContain('yyyy');
    expect(JSON.stringify(row.data)).not.toContain('xxxx');

    const large = padded(2, 900 * 1024);
    expect((await save({ ...meta, version: '3' }, [rules('y'), large], id)).error).toMatchObject({ code: TOO_LARGE, message: expect.stringContaining('256 KB') });
    const kept = { ...meta, version: '3', restore_kept: [{ kind: 'item', pack_entry_id: large.pack_entry_id }] };
    expect((await save(kept, [rules('y'), large], id)).error).toMatchObject({ code: TOO_LARGE, message: expect.stringContaining('256 KB') });
  }, 60_000);

  it('names the entry one byte over to the person importing, in the app’s own words (#2059)', async () => {
    // Purpose: the refusal reaches the screen by the path every failed import takes, never as the database's words, and
    // says which entry to make smaller.
    const user = await loadCurrentUser(world.gm.db as unknown as Db);
    const entry = padded(0, MAX_ENTRY + 1);
    const pack = {
      meta: { name: 'Told in our words', version: '1', kind: 'setting' as const, formatVersion: 2 as const, source: '', notes: '', extra: {} },
      entries: [{ kind: 'item' as const, packEntryId: entry.pack_entry_id, name: entry.name, data: { ...entry.data } }],
      counts: {},
      warnings: [],
      problems: [],
    };
    const done = await runCommand(createAppRegistry(), world.gm.db as unknown as Db, user, importPack, { pack });
    expect(done).toMatchObject({ ok: false, message: `"${entry.name}" is too large to save. One entry can be at most 256 KB. Nothing was saved.` });
  }, 60_000);
});

describe('the limit on the number of entries (#1609)', () => {
  // A local database can take longer than its 8 seconds to write 20,000 entries, so the first entry here is of a kind the
  // library does not know: the answer says which check stopped the call, and nothing is written.
  const many = (count: number) => Array.from({ length: count }, (_, n) => reed(n, '', n === 0 ? 'no-such-kind' : 'item'));

  it('lets 20,000 entries past the limit', async () => {
    // Purpose: the limit is the largest number allowed; the call goes on to the library's own check.
    expect((await save({ name: 'Many reeds', version: '1' }, many(MAX_ENTRIES))).error?.code).toBe(PAST_THE_LIMITS);
  }, 60_000);

  it('refuses 20,001 entries, however small', async () => {
    // Purpose: a pack of tiny entries, well under the whole pack's size, is still bounded.
    expect((await save({ name: 'Many reeds', version: '1' }, many(MAX_ENTRIES + 1))).error?.code).toBe(TOO_LARGE);
  }, 60_000);

  it('counts the entries an Undo writes back as kept apart from the file’s', async () => {
    // Purpose: an Update of a pack of 20,000 entries that kept one can be undone; one entry more in the file is refused.
    const id = must(await save({ name: 'Reeds kept', version: '1' }, [reed(1)])) as string;
    const kept = [{ kind: 'item', pack_entry_id: reed(MAX_ENTRIES + 5).pack_entry_id }];
    const meta = { name: 'Reeds kept', version: '1', restore_kept: kept };
    expect((await save(meta, [...many(MAX_ENTRIES), reed(MAX_ENTRIES + 5)], id)).error?.code).toBe(PAST_THE_LIMITS);
    expect((await save(meta, [...many(MAX_ENTRIES + 1), reed(MAX_ENTRIES + 5)], id)).error?.code).toBe(TOO_LARGE);
  }, 120_000);
});

// Never on a hosted project: each of these sends about 25 MB, and one took the test project's database down (24 Dec 2026).
describe.skipIf(isHosted())('the whole pack’s limit (#1609)', () => {
  it('takes a pack of exactly 25 MB, updates it, and undoes that Update', async () => {
    // Purpose: a pack at the limit is not stuck there: an Update's own lists (`keep`), and the kept entries its Undo
    // writes back, are not counted as the file's.
    const meta: Meta = { name: 'All the reeds', version: '1' };
    const entries = fullPack(meta);
    const id = must(await save(meta, entries)) as string;
    expect(await stored(id)).toHaveLength(entries.length);

    // The Update leaves the last entry out, and something still uses it: it is kept, marked removed. Another entry of the
    // same size takes its place, so the file is at the limit again and the `keep` list alone would put it over.
    const last = entries.at(-1)!;
    const rest = entries.slice(0, -1);
    const spare = padded(500, jsonbBytes(last));
    expect(entries.reduce((sum, e) => sum + jsonbBytes(e), jsonbBytes(meta))).toBe(MAX_PACK);
    expect(jsonbBytes(spare)).toBe(jsonbBytes(last));
    must(await save({ ...meta, version: '2', keep: [{ kind: 'item', pack_entry_id: last.pack_entry_id }] }, [...rest, spare], id));
    expect(await stored(id)).toContainEqual({ pack_entry_id: last.pack_entry_id, removed: true });

    // An Undo to the full first version, with an entry that was kept before the Update written back beside it.
    const before = padded(900, 200 * 1024);
    must(await save({ ...meta, restore_kept: [{ kind: 'item', pack_entry_id: before.pack_entry_id }] }, [...entries, before], id));
    const after = await stored(id);
    expect(after.map((e) => e.pack_entry_id)).toEqual(idsOf([...entries, before]));
    expect(after.filter((e) => e.removed).map((e) => e.pack_entry_id)).toEqual([before.pack_entry_id]);
  }, 180_000);

  it('refuses a new pack one byte over, and saves nothing', async () => {
    // Purpose: many entries, each within its own limit, can't fill the database together; the pack's own words count.
    const name = 'A reed too far';
    const entries = fullPack({ name, version: '1' });
    const done = await save({ name, version: '1.' }, entries);
    expect(done.error?.code).toBe(TOO_LARGE);
    expect(await packsNamed(name)).toEqual([]);
  }, 120_000);

  it('counts a rules set in the 25 MB', async () => {
    // Purpose: with no limit of its own, a rules set is still held by the pack's: one byte over is refused.
    const rulesOf = (bytes: number): Entry => ({ ...padded(0, bytes), kind: 'rulesSet' });
    const rulesRest = sizeOf(rulesOf(5_000 + entryRest)) - 5_000 - entryRest;
    const meta: Meta = { name: 'One great rules set', version: '1' };
    const room = MAX_PACK - sizeOf(meta) - rulesRest;
    const over = await save(meta, [rulesOf(room + 1)]);
    expect(over.error).toMatchObject({ code: TOO_LARGE, message: expect.stringContaining('25 MB') });
    expect(await packsNamed(meta.name)).toEqual([]);
    must(await save(meta, [rulesOf(room)]));
    expect(await packsNamed(meta.name)).toHaveLength(1);
  }, 120_000);

  it('refuses an Update over the limit and leaves the stored pack as it was', async () => {
    // Purpose: a save over a stored pack is held to the same limit, so a small pack can't grow past it.
    const id = must(await save({ name: 'Small reeds', version: '1' }, [reed(1), reed(2)])) as string;
    const meta: Meta = { name: 'Small reeds', version: '2' };
    const done = await save({ ...meta, version: '2.' }, fullPack(meta), id);
    expect(done.error?.code).toBe(TOO_LARGE);
    expect(await stored(id)).toEqual(idsOf([reed(1), reed(2)]).map((entry) => ({ pack_entry_id: entry, removed: false })));
    expect(must(await world.admin.from('packs').select('version').eq('id', id).single())).toEqual({ version: '1' });
  }, 120_000);

  it('gives no room for kept entries to a new import, nor more than the same limit to an Update', async () => {
    // Purpose: calling entries "kept" is no way round the limit: a new pack has none, and an Undo's are bounded too.
    const meta: Meta = { name: 'Reeds in disguise', version: '1' };
    const entries = fullPack(meta);
    const extra = padded(900, 200 * 1024);
    const named = (list: Entry[]) => list.map((e) => ({ kind: e.kind, pack_entry_id: e.pack_entry_id }));
    expect((await save({ ...meta, restore_kept: named([extra]) }, [...entries, extra])).error?.code).toBe(TOO_LARGE);
    const id = must(await save(meta, [reed(1)])) as string;
    expect((await save({ ...meta, restore_kept: named([...entries, extra]) }, [reed(1000), ...entries, extra], id)).error?.code).toBe(TOO_LARGE);
  }, 120_000);
});
