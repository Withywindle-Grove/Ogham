// The one shared read of library entries (#844, arch2-8; spec setting-in-play, seam 2), through the test database
// stand-in: the hidden part is laid over for the GM, never for a player; a failed read gives the three-way answer.
// The database's own row-level security is tested by the database suite. Invented entries only.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { readableRow, readEntries, readEntry, rowsOf, withHiddenParts } from './entryRead.ts';

/** A GM's pack in a campaign with one player: a class whose `secret` is the GM's, and an option with no hidden part. */
function table(extraClasses = 0) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const player = world.addPerson('tam@lantern.example', 'Tam');
  const campaign = world.addCampaign('The Lantern Road', gm);
  world.addMember(campaign, player, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, kind: string, name: string, data: Record<string, unknown>, removed = false) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed });
  entry('lantern-warden', 'class', 'Lantern Warden', { hitDie: 'd6', gmOnly: ['secret'] });
  world.tables.library_entry_secrets.push({ id: 'entry-lantern-warden', pack_id: 'pack-fen', data: { secret: 'Wardens answer to the bog lurker.' } });
  entry('reed-step', 'option', 'Reed step', { default: 'off' });
  entry('old-warden', 'class', 'Old warden', { hitDie: 'd4' }, true);
  for (let n = 1; n <= extraClasses; n++) {
    entry(`fen-${n}`, 'class', `Fen walker ${n}`, { hitDie: 'd8', gmOnly: ['secret'] });
    world.tables.library_entry_secrets.push({ id: `entry-fen-${n}`, pack_id: 'pack-fen', data: { secret: `Walker ${n} knows the way.` } });
  }
  return { world, gm, player, db: world.db as unknown as Db };
}

describe('the shared read of library entries', () => {
  // Purpose: the GM who asks for the hidden part reads an entry with it laid over; a player who asks reads the same entry without it.
  it('lays the hidden part over for the GM, never for a player', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    const gm = await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'lantern-warden', hidden: true });
    expect(gm.kind === 'found' && gm.row.data.secret).toBe('Wardens answer to the bog lurker.');
    t.world.signInAs(t.player);
    const player = await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'lantern-warden', hidden: true });
    expect(player.kind).toBe('found');
    expect(player.kind === 'found' && 'secret' in player.row.data).toBe(false);
    expect(player.kind === 'found' && player.row.data.hitDie).toBe('d6');
  });

  // Purpose (retro of setting in play, 1a; #965): a read that does not ask for the hidden part gives the GM the readable
  // part only, and never asks the database for the hidden parts.
  it('gives the GM the readable part only unless asked', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    // A failing hidden-part table would fail a read that asked it: one that does not ask never touches it.
    t.world.failTable('library_entry_secrets', 'Failed to fetch');
    const one = await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'lantern-warden' });
    expect(one.kind === 'found' && one.row.data).toEqual({ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6', gmOnly: ['secret'] });
    const some = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], fields: ['secret', 'hitDie'] }));
    expect(some?.map((row) => row.data)).toEqual([{ hitDie: 'd6' }, { hitDie: 'd4' }]);
  });

  // Purpose: a whole row turned into its readable part loses the fields its gmOnly list names, as a place is made from it.
  it('turns a whole row into its readable part', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    const whole = await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'lantern-warden', hidden: true });
    expect(whole.kind).toBe('found');
    if (whole.kind !== 'found') return;
    expect(readableRow(whole.row)).toEqual({ ...whole.row, data: { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6' } });
  });

  // Purpose: a read of a few keys gets the hidden part of those keys too (for the GM), and nothing else of the data.
  it('lays the hidden part over a read of a few keys', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    const read = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], fields: ['secret'], removed: false, hidden: true }));
    expect(read?.map((row) => row.data)).toEqual([{ secret: 'Wardens answer to the bog lurker.' }]);
    t.world.signInAs(t.player);
    const players = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], fields: ['secret'], removed: false, hidden: true }));
    expect(players?.map((row) => row.data)).toEqual([{}]);
  });

  // Purpose: past a hundred entries the hidden parts are read by pack, and still land on the right entries.
  it('lays the hidden parts over a long read', async () => {
    const t = table(150);
    t.world.signInAs(t.gm);
    const rows = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], order: 'id', hidden: true }));
    expect(rows).toHaveLength(152);
    expect(rows?.find((row) => row.packEntryId === 'fen-99')?.data.secret).toBe('Walker 99 knows the way.');
    expect(rows?.find((row) => row.packEntryId === 'old-warden')?.data.secret).toBeUndefined();
  });

  // Purpose: the three answers: entries found, nothing there, and a read that failed (with its message).
  it('answers found, nothing or could not read', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    expect((await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['option'] })).kind).toBe('found');
    expect(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['spell'] })).toEqual({ kind: 'nothing' });
    expect(await readEntries(t.db, { packIds: [] })).toEqual({ kind: 'nothing' });
    expect(await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'no-such-class' })).toEqual({ kind: 'nothing' });
    const broken = { from: () => ({ select: () => broken.chain }), chain: {} as Record<string, unknown> };
    Object.assign(broken.chain, { in: () => broken.chain, order: () => broken.chain, range: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) });
    expect(await readEntries(broken as unknown as Db, { packIds: ['pack-fen'] })).toEqual({ kind: 'couldNotRead', message: 'Failed to fetch' });
    expect(rowsOf({ kind: 'couldNotRead', message: 'Failed to fetch' })).toBeNull();
    expect(rowsOf({ kind: 'nothing' })).toEqual([]);
  });

  // Purpose: when the entries are read but their hidden parts cannot be, the answer is "could not read", never the
  // entries without their hidden part (they would read as having none).
  it('answers could not read when only the hidden part fails', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    t.world.failTable('library_entry_secrets', 'Failed to fetch');
    expect(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], hidden: true })).toEqual({ kind: 'couldNotRead', message: 'Failed to fetch' });
    expect(await readEntry(t.db, { packId: 'pack-fen', kind: 'class', entryId: 'lantern-warden', hidden: true })).toEqual({ kind: 'couldNotRead', message: 'Failed to fetch' });
    expect(await withHiddenParts(t.db, [{ id: 'entry-lantern-warden', packId: 'pack-fen', data: {} }])).toBeNull();
  });

  // Purpose: a read without an order that fills its first page (1,000 rows) is read again by row id, a page at a time,
  // and loses no row.
  it('reads a long read again by row id and loses no row', async () => {
    const t = table(1100);
    t.world.signInAs(t.gm);
    const rows = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], hidden: true }));
    expect(rows).toHaveLength(1102);
    expect(new Set(rows?.map((row) => row.id)).size).toBe(1102);
    expect(rows?.find((row) => row.packEntryId === 'fen-1050')?.data.secret).toBe('Walker 1050 knows the way.');
  });

  // Purpose (review of #848, B3): a read ordered by the entry's id in its pack comes back in that order, as the database
  // sorts it, whatever order the rows were stored in.
  it('reads in the order of the entries’ ids when asked', async () => {
    const t = table();
    // Stored last, with the last row id: neither the stored order nor the row ids put it first.
    t.world.tables.library_entries.push({ id: 'entry-zz', pack_id: 'pack-fen', kind: 'class', pack_entry_id: 'ash-walker', name: 'Ash walker', data: { id: 'ash-walker' }, removed: false });
    t.world.signInAs(t.gm);
    const ids = rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], order: 'packEntryId' }))?.map((row) => row.packEntryId);
    expect(ids).toEqual(['ash-walker', 'lantern-warden', 'old-warden']);
  });

  // Purpose: entries kept, marked removed (#316), are told apart: the pack's own, the kept ones, or both.
  it('reads the pack’s own entries, the kept ones or both', async () => {
    const t = table();
    t.world.signInAs(t.gm);
    const ids = async (removed?: boolean) => rowsOf(await readEntries(t.db, { packIds: ['pack-fen'], kinds: ['class'], ...(removed === undefined ? {} : { removed }) }))?.map((row) => row.packEntryId);
    expect(await ids(false)).toEqual(['lantern-warden']);
    expect(await ids(true)).toEqual(['old-warden']);
    expect(await ids()).toEqual(['lantern-warden', 'old-warden']);
  });

  // Purpose: entries a database function sent get the same hidden part, for the GM only.
  it('lays the hidden part over entries read another way', async () => {
    const t = table();
    const sent = [{ id: 'entry-lantern-warden', packId: 'pack-fen', data: { hitDie: 'd6' } as Record<string, unknown> }];
    t.world.signInAs(t.gm);
    expect((await withHiddenParts(t.db, sent))?.[0]?.data).toEqual({ hitDie: 'd6', secret: 'Wardens answer to the bog lurker.' });
    t.world.signInAs(t.player);
    expect((await withHiddenParts(t.db, sent))?.[0]?.data).toEqual({ hitDie: 'd6' });
  });
});
