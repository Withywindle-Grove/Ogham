// @vitest-environment jsdom
// Undo after an Update from a campaign's Setting rules too (ticket #468; ruling 7 of sitting C of spec
// supplement-import, 2026-12-03): one Update has one way back wherever it ran. The same toast with Undo the Rules
// library shows (#317), and the same held-version Undo (`loadBeforeUpdate`). Invented packs only.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SettingRules } from './SettingRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
});

const SECRET = 'It hums near the drowned.';
const mireRules = (version: string, items: Record<string, unknown>[]) =>
  new File([JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Mire Rules', version, kind: 'setting' }, items })], 'mire-rules.json', {
    type: 'application/json',
  });

// Purpose: an Update run from a campaign's Setting rules shows the toast "<pack> was updated." with Undo, and a tap on
// Undo puts the pack back as it was: its version, the entry it changed, the entry it dropped (a character's, so kept,
// marked removed, its hidden note kept apart) back as before, and the entry it added gone. The Update stays logged.
// The Undo names the Update it undoes, so the places made from the pack get their old words back from its events.
it("an Update from Setting rules offers Undo, and Undo puts the pack and its kept entries back as before", async () => {
  forgetCampaignSetting();
  const world = createFakeDb();
  const gm = world.addPerson('wren@lantern.example', 'Wren');
  world.signInAs(gm);
  const campaignId = world.addCampaign('The Mire Road', gm);
  world.tables.packs.push({
    id: 'pack-mire',
    owner_user_id: gm,
    campaign_id: null,
    name: 'Mire Rules',
    version: '1',
    kind: 'setting',
    format_version: 2,
    source: '',
    notes: '',
    extra_meta: {},
    updated_at: '2026-11-01T12:00:00Z',
  });
  world.tables.campaign_packs.push({ id: 'link-mire', campaign_id: campaignId, pack_id: 'pack-mire', pack_name: 'Mire Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.library_entries.push(
    { id: 'e-rope', pack_id: 'pack-mire', kind: 'item', pack_entry_id: 'rope', name: 'Rope', data: { id: 'rope', name: 'Rope', slots: 1 }, removed: false },
    { id: 'e-bell', pack_id: 'pack-mire', kind: 'item', pack_entry_id: 'bog-bell', name: 'Bog bell', data: { id: 'bog-bell', name: 'Bog bell', gmOnly: ['notes'] }, removed: false },
  );
  world.tables.library_entry_secrets = [{ id: 'e-bell', pack_id: 'pack-mire', data: { notes: SECRET } }];
  // Fen holds a Bog bell, so an Update that leaves it out keeps it, marked removed.
  const fen = world.addCharacter(campaignId, 'Fen', { approval: 'approved' });
  world.tables.inventory_lines.push({ id: 'line-bell', campaign_id: campaignId, actor_id: fen, name: 'Bog bell', qty: 1, source_pack_id: 'pack-mire', source_entry_id: 'bog-bell' });
  const user = await loadCurrentUser(world.db);
  if (!user) throw new Error('not signed in');
  const entries = () =>
    world.tables.library_entries
      .map((e) => `${String(e.pack_entry_id)}: ${String(e.name)}${e.removed === true ? ' (kept)' : ''}`)
      .sort();
  const before = entries();

  const campaign: OpenCampaign = { id: campaignId, name: 'The Mire Road', role: 'gm', line: null, retiredAt: null };
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={user} campaignId={campaignId}>
        <SettingRules db={world.db} user={user} campaign={campaign} />
      </CampaignLog>
    </ToastHost>,
  );
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  const tap = userEvent.setup();

  await tap.upload(screen.getByLabelText('Update Mire Rules from a new file'), mireRules('2', [{ id: 'rope', name: 'Rope, tarred', slots: 2 }, { id: 'eel-trap', name: 'Eel trap' }]));
  await screen.findByRole('heading', { name: 'Update Mire Rules' });
  await tap.click(screen.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }));
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('2'));
  expect(entries()).toEqual(['bog-bell: Bog bell (kept)', 'eel-trap: Eel trap', 'rope: Rope, tarred']);
  const toast = await screen.findByText('Mire Rules was updated.');
  expect(toast).toBeTruthy();

  const sent = vi.spyOn(world.db, 'rpc');
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(world.tables.packs[0]?.version).toBe('1'));
  expect(entries()).toEqual(before);
  // The Undo names the Update it undoes (#382, review of #476): the places' old words come back from its events, not
  // from a refresh run backwards.
  expect(sent.mock.calls.find(([name]) => name === 'import_pack')?.[1]).toMatchObject({ meta: { undo_places_of: expect.stringMatching(/^[0-9a-f-]{36}$/) } });
  // The dropped entry's hidden note came back with it, kept apart as before.
  const bell = world.tables.library_entries.find((e) => e.pack_entry_id === 'bog-bell');
  expect(JSON.stringify(bell?.data)).not.toContain(SECRET);
  expect(JSON.stringify(world.tables.library_entry_secrets?.find((s) => s.id === bell?.id)?.data)).toContain(SECRET);
});
