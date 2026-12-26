// @vitest-environment jsdom
// The pin star of a row on the Pack tab (LR-6, #1027; mockup 85, frames 85-A1, 85-A2, 85-P1; page 92 part 2, 92-6).
// Invented rules and names only (hard rule 2). Purpose, in plain words:
//   Every row has a pin star; a tap pins the item at once with no toast, and a second tap unpins it.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTab } from '../testing/playerTabs.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const idOf = (name: string) => `line-${name.toLowerCase().replace(/\W+/g, '-')}`;

/** Wren in coin mode with invented tiers, and the given lines. */
function fenWorld(lines: { name: string; weight: number }[]) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Light', max: 400, movement: '40 ft' }, { label: 'Laden', max: 1000, movement: '20 ft' }], overMax: 'Stuck in the mud' } } },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: idOf(l.name),
      campaign_id: campaign,
      actor_id: wren,
      location_id: null,
      library_entry_id: null,
      name: l.name,
      category: 'gear',
      weight_coin: l.weight,
      slots: null,
      stack: 1,
      qty: 1,
      container_line_id: null,
      equipped: false,
      how_got: 'found',
      cost: '',
      notes: '',
      item_data: {},
      source_pack_id: null,
      source_entry_id: null,
      charges_left: null,
      charges_hidden: false,
      charges_used: 0,
      spent_shown: false,
      last_roll: null,
      pinned: false,
      at_hand_hidden: false,
      approval: 'approved',
      per_units: 1,
      version: 1,
      created_at: `2026-10-23T10:00:0${i}Z`,
    });
  }
  world.signInAs(sam);
}

async function openPack(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
  return user;
}

describe('the Pack tab (LR-6, 85-A1)', () => {
  const loose = [
    { name: 'Bundle of reeds', weight: 5 },
    { name: 'Anvil stone', weight: 80 },
    { name: 'Copper kettle', weight: 30 },
  ];

  // Purpose (page 92 part 2, 92-6): the pin star is an on/off control: a tap pins at once with no toast, the star
  // glows once, and a second tap unpins; each tap is its own logged pin.
  it('every row has a pin star; a tap pins at once with no toast and the star glows, and a second tap unpins', async () => {
    fenWorld(loose);
    const user = await openPack();
    const star = screen.getByRole('button', { name: 'Pin Copper kettle' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    await user.click(star);
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Copper kettle')!.pinned).toBe(true));
    const pinned = await screen.findByRole('button', { name: 'Unpin Copper kettle' });
    expect(pinned.classList.contains('reveal-glow')).toBe(true);
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(pinned);
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Copper kettle')!.pinned).toBe(false));
    expect(world.tables.events.filter((e) => e.type === 'inventory.pin')).toHaveLength(2);
  });
});
