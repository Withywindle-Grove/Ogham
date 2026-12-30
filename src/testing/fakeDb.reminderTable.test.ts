// #2209: the stand-in's edit_reminder, like the database (…_db_1273_secret_status_end_and_reminder_table.sql): an edit
// that names no table keeps the one an older reminder holds by the id of a pack that is not attached. The database's
// own test is in supabase/tests/m5-reminders.test.ts. Invented: "Reed Lantern Road".
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';

describe('an edit of an older reminder, in the stand-in', () => {
  // Purpose: an edit of the label alone keeps a table no pack in play has; an edit that names one still settles it.
  it('keeps its table when the edit names none, and gives none for a named table no pack has', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('Reed Lantern Road', gm);
    world.signInAs(gm);
    const made = await world.db.rpc('add_reminder', { campaign, label: 'Listen', kind: 'check', encounter_check: false, every_value: 2, every_unit: 'turn', is_public: false } as never);
    expect(made.error).toBeNull();
    const row = world.tables.reminders[0]!;
    row.table_id = 'isolde-at-the-weir';
    const edit = async (changes: Record<string, unknown>) => (await world.db.rpc('edit_reminder', { reminder: String(row.id), changes } as never)).error;
    expect(await edit({ label: 'Listen at the weir' })).toBeNull();
    expect(world.tables.reminders[0]).toMatchObject({ label: 'Listen at the weir', table_id: 'isolde-at-the-weir' });
    expect(await edit({ table_id: 'in-no-pack' })).toBeNull();
    expect(world.tables.reminders[0]!.table_id).toBeNull();
    // Made public, it keeps no pack's own id: players read the row (hard rule 5).
    row.table_id = 'isolde-at-the-weir';
    expect(await edit({ is_public: true })).toBeNull();
    expect(world.tables.reminders[0]!.table_id).toBeNull();
  });
});
