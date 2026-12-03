// The fake database keeps an item's `startsUnidentified` from players as the database does (#375; ⚑ B-3 ruled A:
// always the item's hidden part, as a patron's cult is; supabase/migrations/20261202150000_af_375_starts_unidentified.sql;
// hard rule 5). Invented content only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack, loadPackEntries } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb } from './fakeDb.ts';

describe('the fake database and an item’s startsUnidentified', () => {
  // Purpose: as a player, the Reed whistle reads without `startsUnidentified`, though the pack does not list it in
  // gmOnly; as the GM, it comes back from the hidden part.
  it('a player reads the item without startsUnidentified; the GM reads it', async () => {
    const fake = createFakeDb();
    const gm = fake.addPerson('priya@lantern.example', 'Priya');
    const player = fake.addPerson('wren@lantern.example', 'Sam');
    const campaign = fake.addCampaign('The Ash Barrows', gm);
    fake.addMember(campaign, player, 'player');
    fake.signInAs(gm);
    const registry = createAppRegistry();
    const read = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Mirefen Curios', version: '1', kind: 'setting' },
        items: [{ id: 'whistle-01', name: 'Reed whistle', category: 'curio', description: 'Calls the marsh herons.', startsUnidentified: false }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const made = await runCommand(registry, fake.db, (await loadCurrentUser(fake.db)) as CurrentUser, importPack, { pack: read.pack });
    if (!made.ok) throw new Error(made.message);
    const attached = await runCommand(registry, fake.db, (await loadCurrentUser(fake.db)) as CurrentUser, attachPack, { campaignId: campaign, packId: made.value });
    if (!attached.ok) throw new Error(attached.message);

    fake.signInAs(player);
    const seen = ((await fake.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', made.value)).data ?? []) as { data: Record<string, unknown> }[];
    expect(seen[0]?.data).toMatchObject({ description: 'Calls the marsh herons.' });
    expect(seen[0]?.data).not.toHaveProperty('startsUnidentified');
    fake.signInAs(gm);
    expect((await loadPackEntries(fake.db, made.value))?.[0]?.data).toMatchObject({ startsUnidentified: false });
  });
});
