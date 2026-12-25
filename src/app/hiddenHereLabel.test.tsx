// @vitest-environment jsdom
// What Hidden here stores when the GM shows a way (#1962, after its review; DT3, #949): the words kept with the way
// (`way_reveals.label`, and the log's line made from it) are the readable ones, never a field the pack keeps for the GM
// (hard rule 5). The sheet itself, the GM's alone, names the far place whole (hiddenHere.test.tsx). Invented tower and
// rooms (hard rule 2), on the stand-in database.
import { expect, it } from 'vitest';
import { loadHiddenHere } from '../modules/expedition/hiddenHere.ts';
import { createFakeDb } from '../testing/fakeDb.ts';

// Purpose: the number the pack keeps for the GM is not in the words `way.reveal` stores.
it('gives way.reveal the far place’s readable name, without a number kept for the GM', async () => {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Gull Tower', gm);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gm, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('location', 'gate', 'Gate hall', { key: '1' });
  entry('location', 'store', 'Hidden store', {});
  world.tables.library_entry_secrets.push({ id: 'entry-store', pack_id: 'pack-gull', data: { gmOnly: ['key'], key: '5' } });
  entry('route', 'gate-store', 'gate-store', { from: 'gate', to: 'store', hidden: true, type: 'secret', travel: { value: 1, unit: 'turn' } });
  world.signInAs(gm);
  const found = await loadHiddenHere(world.db, campaign, { id: 'place-gate', packId: 'pack-gull', entryId: 'gate' });
  expect(found!.routes.map((route) => route.label)).toEqual(['Hidden store']);
});
