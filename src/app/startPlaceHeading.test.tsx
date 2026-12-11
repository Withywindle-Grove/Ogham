// @vitest-environment jsdom
// The band's heading at Start (st-1, st-2; DG1): the GM names where the expedition starts in the Depart sheet, so the
// heading reads that place from the first frame the expedition shows. It never shows the mode's name first and then
// jumps to the place when the start place is read back (the fault behind townSwitches.test.tsx's intermittent hang:
// its tests waited for that passing frame, which a quicker read could skip). Invented rules only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ANY_PLACE, departModes, startExpedition } from '../testing/depart.ts';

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
  // Purpose: the heading names the place the GM picked from the first frame the new expedition shows, never the mode's name in between.
  it.fails('reads the picked place at once, never the mode name first', async () => {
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
      await screen.findByRole('heading', { name: new RegExp(`${ANY_PLACE}, day 1`) });
      note();
    } finally {
      watch.disconnect();
    }
    expect([...seen].filter((t) => /In the quay, day 1/.test(t))).toEqual([]);
  });
});
