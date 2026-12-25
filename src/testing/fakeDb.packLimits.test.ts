// The stand-in refuses a pack over a limit as the database does (#1609; the database's own checks, exact to the byte:
// supabase/tests/db-1609-pack-size-limit.test.ts). Invented content only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Json } from '../core/database.types.ts';
import { createFakeDb } from './fakeDb.ts';
import { MAX_ENTRY_BYTES, MAX_PACK_BYTES, MAX_PACK_ENTRIES } from './fakeDb/packLimits.ts';

const TOO_LARGE = 'GR413';
const reed = (n: number, notes = '', kind = 'item') => ({ kind, pack_entry_id: `reed-${n}`, name: `Reed ${n}`, data: { id: `reed-${n}`, name: `Reed ${n}`, notes } });
type Entry = ReturnType<typeof reed>;

let fake: ReturnType<typeof createFakeDb>;
const save = (meta: Record<string, Json>, entries: Entry[], replacePackId?: string) =>
  fake.db.rpc('import_pack', { meta: { name: 'The reeds', version: '1', ...meta }, entries, ...(replacePackId ? { replace_pack_id: replacePackId } : {}) });

beforeEach(() => {
  fake = createFakeDb();
  fake.signInAs(fake.addPerson('priya@lantern.example', 'Priya'));
});

describe('the stand-in and a pack over a limit (#1609)', () => {
  // Purpose: one entry too large refuses the import with the database's code and that entry's key, and nothing of the pack is stored.
  it('refuses an entry over 256 KB, names it and stores nothing', async () => {
    expect((await save({}, [reed(1), reed(2, 'x'.repeat(MAX_ENTRY_BYTES))])).error).toMatchObject({ code: TOO_LARGE, details: 'item/reed-2' });
    expect(fake.tables.packs).toEqual([]);
    expect((await save({}, [reed(1), reed(2, 'x'.repeat(MAX_ENTRY_BYTES - 1000))])).error).toBeNull();
  });

  // Purpose: a rules set holds the pack's reference panels, so only the whole pack's limit is asked of it.
  it('takes a rules set over 256 KB, and counts it in the 25 MB', async () => {
    expect((await save({}, [reed(1), reed(2, 'x'.repeat(900 * 1024), 'rulesSet')])).error).toBeNull();
    expect((await save({}, [reed(1), reed(2, 'x'.repeat(900 * 1024))])).error?.message).toContain('256 KB');
    expect((await save({}, [reed(2, 'x'.repeat(MAX_PACK_BYTES), 'rulesSet')])).error?.message).toContain('25 MB');
  });

  // Purpose: too many small entries are refused by their number; the limit itself is let past (the first entry's unknown
  // kind stops the call after the limits, so no 20,000 rows are written).
  it('refuses 20,001 entries and lets 20,000 past the limit', async () => {
    const many = (count: number) => Array.from({ length: count }, (_, n) => reed(n, '', n === 0 ? 'no-such-kind' : 'item'));
    expect((await save({}, many(MAX_PACK_ENTRIES + 1))).error?.code).toBe(TOO_LARGE);
    expect((await save({}, many(MAX_PACK_ENTRIES))).error?.message).toBe('invalid kind');
  });

  // Purpose: entries each within their own limit are refused together, on an Update too, which leaves the pack as it was;
  // the entries an Undo writes back as kept count apart from the file's, but not on a new import.
  it('refuses more than 25 MB, counting the kept entries an Undo writes back apart', async () => {
    const each = 250 * 1024;
    const full = Array.from({ length: Math.floor(MAX_PACK_BYTES / (each + 200)) }, (_, n) => reed(n, 'x'.repeat(each)));
    const extra = reed(900, 'x'.repeat(each));
    const kept = { restore_kept: [{ kind: 'item', pack_entry_id: extra.pack_entry_id }] };
    expect((await save({}, [...full, extra])).error?.code).toBe(TOO_LARGE);
    expect((await save(kept, [...full, extra])).error?.code).toBe(TOO_LARGE);
    const id = (await save({}, [reed(1)])).data as string;
    expect((await save({ version: '2' }, [...full, extra], id)).error?.code).toBe(TOO_LARGE);
    expect(fake.tables.packs.map((pack) => pack.version)).toEqual(['1']);
    expect((await save({ version: '2', ...kept }, [...full, extra], id)).error).toBeNull();
    expect(fake.tables.library_entries.filter((entry) => entry.removed).map((entry) => entry.pack_entry_id)).toEqual([extra.pack_entry_id]);
  });

  // Purpose: a file that names one entry twice is refused with the database's code, new or over a stored pack, and leaves
  // the pack as it was; two entries with one id of different kinds are not the same entry.
  it('refuses an entry named twice', async () => {
    expect((await save({}, [reed(1), reed(2), reed(1, 'again')])).error?.code).toBe('21000');
    expect(fake.tables.packs).toEqual([]);
    const id = (await save({}, [reed(1), reed(1, '', 'spell')])).data as string;
    expect((await save({ version: '2' }, [reed(1), reed(1)], id)).error?.code).toBe('21000');
    expect(fake.tables.packs.map((pack) => pack.version)).toEqual(['1']);
  });
});
