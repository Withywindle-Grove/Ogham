// @vitest-environment jsdom
// Start expedition opened on the Scene before the campaign's rules are read (#1227; scene-build SB2, #1695), against the
// stand-in database with the read of the rules failing until the test lets it through. Invented rules only. What it
// checks, in plain words: no way of exploring shows and Start says why, never the app's own plain ways; the tap asks for
// the rules again, and once they are read the row shows for the place already picked and Start works.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDepart, WHERE } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

const rules = vi.hoisted(() => ({ read: false }));

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
vi.mock('./campaignSetting.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./campaignSetting.ts')>();
  return { ...real, loadCampaignSetting: (...args: Parameters<typeof real.loadCampaignSetting>) => (rules.read ? real.loadCampaignSetting(...args) : Promise.resolve(null)) };
});

let world: FakeWorld;

beforeEach(() => {
  rules.read = false;
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

// Purpose (#1227): before the rules are read the Scene hands the sheet no modes, so no way shows and nothing starts;
// Start's tap reads them again, and the row and Start then work.
it("shows no way of exploring before the campaign's rules are read, and reads them again on Start", async () => {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', exploration: { modes: [{ id: 'trek', name: 'Fen trek', step: { value: 1, unit: 'day' }, procedure: [], checks: [] }] } },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  const sheet = await openDepart(user);
  await typePlace(user, 'Bog Ford', WHERE, sheet);
  await sheet.findByRole('button', { name: 'Where: Bog Ford' });
  await user.click(sheet.getByRole('button', { name: 'Start' }));
  expect((await screen.findByRole('status')).textContent).toContain("The campaign's rules aren't read yet.");
  expect(sheet.queryByRole('group', { name: 'Way of exploring' })).toBeNull();
  expect(world.tables.expeditions).toEqual([]);
  // The next tap finds the rules.
  await user.keyboard('{Escape}');
  rules.read = true;
  await user.click(sheet.getByRole('button', { name: 'Start' }));
  await user.keyboard('{Escape}');
  const row = within(await sheet.findByRole('group', { name: 'Way of exploring' }));
  expect(row.getByRole('button', { pressed: true }).textContent).toBe('Wilderness');
  await user.click(sheet.getByRole('button', { name: 'Start' }));
  await waitFor(() => expect(world.tables.expeditions).toMatchObject([{ mode: 'trek' }]));
  // No tap on the row, so no way of the GM's is kept for the place.
  expect(world.tables.exploration_choices).toEqual([]);
});
