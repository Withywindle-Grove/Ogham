// @vitest-environment jsdom
// The band's heading at Start (st-1, st-2; DG1; la-15): the band's heading names the mode and the count, never the
// place (the place card names it). So from the first frame the expedition shows, the heading reads the mode's name,
// and no frame ever puts the picked place in it, not even after the start place is read back (an older heading
// jumped from the mode's name to the place: the fault behind townSwitches.test.tsx's intermittent hang). Invented rules only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ANY_PLACE, departModes, openDepart, startExpedition } from '../testing/depart.ts';
import { pickListedPlace } from '../testing/pickPlace.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

/** A GM and invented rules: a market town counted a day at a time. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-quay-rules',
    pack_id: 'pack-quay',
    kind: 'rulesSet',
    pack_entry_id: 'quay-rules',
    name: 'Quay rules',
    data: {
      id: 'quay-rules',
      name: 'Quay rules',
      exploration: { modes: [{ id: 'quay', name: 'In the quay', step: { value: 1, unit: 'day' }, procedure: [], checks: [] }] },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
  return { gm };
}

describe('the band heading at Start', () => {
  // Purpose (la-15): the heading reads the mode's name and count once the expedition starts, and never names the place the GM picked.
  it('reads the mode name, never the picked place', async () => {
    const { gm } = table();
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1.');
    await user.click((await departModes(user)).getByRole('button', { name: 'In the quay' }));
    // Every heading text the screen shows from the Start tap on, however briefly.
    const seen = new Set<string>();
    const note = () => document.querySelectorAll('h1, h2, h3').forEach((h) => seen.add(h.textContent ?? ''));
    const watch = new MutationObserver(note);
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    try {
      await startExpedition(user);
      await screen.findByRole('heading', { name: /^In the quay, day 1/ });
      note();
    } finally {
      watch.disconnect();
    }
    expect([...seen].filter((t) => t.includes(ANY_PLACE) && /day 1/.test(t))).toEqual([]);
  });

  // Purpose (#1064, review nit 6; la-15): a place picked from the list, not typed, never names the heading either.
  it('reads the mode name for a place picked from Recently visited, never the place', async () => {
    const { gm } = table();
    const campaign = String(world.tables.campaigns.at(-1)!.id);
    world.tables.expeditions.push({ id: 'old-trip', campaign_id: campaign, session_id: null, mode: 'quay', started_at: 0, ended_at: 3600, who_went: [], summary: null, started_by: gm, undone: false, version: 2 });
    world.tables.places.push({ id: 'moth', campaign_id: campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false });
    world.tables.place_notes.push({ id: 'moth', campaign_id: campaign, traps: '', puzzles: '', encounters: '', treasure: '', doors: '', version: 1 });
    world.tables.group_places.push({ id: 'old-visit', campaign_id: campaign, expedition_id: 'old-trip', group_number: 1, place_id: 'moth', shown: false, moved_on: false, undone: false, created_at: '2026-11-01T12:00:00Z' });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1.');
    await user.click((await departModes(user)).getByRole('button', { name: 'In the quay' }));
    await pickListedPlace(user, /The Moth Gallery/, /^Where\?:/, await openDepart(user));
    const seen = new Set<string>();
    const note = () => document.querySelectorAll('h1, h2, h3').forEach((h) => seen.add(h.textContent ?? ''));
    const watch = new MutationObserver(note);
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    try {
      await startExpedition(user);
      await screen.findByRole('heading', { name: /^In the quay, day 1/ });
      note();
    } finally {
      watch.disconnect();
    }
    expect([...seen].filter((t) => /The Moth Gallery/.test(t) && /day 1/.test(t))).toEqual([]);
  });
});
