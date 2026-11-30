// The fake database hides one custom field of an item as the database does (G-70, `gmOnly: ["fields.<label>"]`;
// supabase/migrations/20261130200000_g70_one_hidden_field.sql; hard rule 5). Invented content only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack, loadPackEntries } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb } from './fakeDb.ts';

const WHERE = 'Under the third flagstone of the drowned chapel';

async function world() {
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
      meta: { name: 'Fen Library', version: '1', kind: 'setting' },
      items: [{ id: 'eel-psalter', name: 'The eel psalter', category: 'gear', weightCoin: 30, fields: { Author: 'Brother Mudwick', Where: WHERE }, gmOnly: ['fields.Where'] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const made = await runCommand(registry, fake.db, (await loadCurrentUser(fake.db)) as CurrentUser, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  const attached = await runCommand(registry, fake.db, (await loadCurrentUser(fake.db)) as CurrentUser, attachPack, { campaignId: campaign, packId: made.value });
  if (!attached.ok) throw new Error(attached.message);
  return { fake, gm, player, packId: made.value };
}

describe('the fake database and one hidden field of an item', () => {
  // Purpose: as a player, the item shows every custom field but the hidden one; as the GM, all of them come back.
  it('a player reads every field but the hidden one; the GM reads all of them', async () => {
    const { fake, gm, player, packId } = await world();
    fake.signInAs(player);
    const seen = ((await fake.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId)).data ?? []) as { data: Record<string, unknown> }[];
    expect(seen[0]?.data.fields).toEqual({ Author: 'Brother Mudwick' });
    expect(JSON.stringify(seen)).not.toContain(WHERE);
    expect(JSON.stringify((await fake.db.from('library_entry_secrets').select('data').eq('pack_id', packId)).data ?? [])).not.toContain(WHERE);
    fake.signInAs(gm);
    const entries = await loadPackEntries(fake.db, packId);
    expect(entries?.[0]?.data.fields).toEqual({ Author: 'Brother Mudwick', Where: WHERE });
  });

  // Purpose: a patch changing the hidden field is the GM's alone; a patch on another of the item's fields reaches the
  // player.
  it("a patch on the hidden field is the GM's; one on another field is everyone's", async () => {
    const { fake, gm, player, packId } = await world();
    const patch = (id: string, change: Record<string, unknown>) =>
      fake.tables.library_entries.push({ id: `entry-patch-${id}`, pack_id: packId, kind: 'patch', pack_entry_id: id, name: id, data: { match: { kind: 'item', ids: ['eel-psalter'] }, change } });
    patch('psalter-moved', { 'fields.Where': 'In the hut' });
    patch('psalter-author', { 'fields.Author': 'Brother Reed' });
    const patchesSeen = async () =>
      (((await fake.db.from('library_entries').select('kind, pack_entry_id')).data ?? []) as { kind: string; pack_entry_id: string }[])
        .filter((e) => e.kind === 'patch')
        .map((e) => e.pack_entry_id)
        .sort();
    fake.signInAs(player);
    expect(await patchesSeen()).toEqual(['psalter-author']);
    fake.signInAs(gm);
    expect(await patchesSeen()).toEqual(['psalter-author', 'psalter-moved']);
  });
});
