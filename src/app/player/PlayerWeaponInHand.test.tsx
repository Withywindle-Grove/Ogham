// @vitest-environment jsdom
// The weapon in hand that is also the burning light (dec-13 C14 and C6). Against the shared P1-like character (Brannoch:
// the reed spear in hand, the eel knife pinned, the storm lantern lit). Invented names only. The weapon's tile itself is
// playerPage/playerPageLeft.test.tsx's. Purpose:
//   A burning light whose line is also the weapon in hand shows once as the weapon and once as the light's tile, and the
//   light's name opens one sheet for it, never two (dec-13 C6's second half).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** Brannoch, as the layout page's ?p1=1 makes him; `change` adjusts his tables before the screen opens. */
async function brannoch(change: () => void) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  change();
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

/** The light's tile, once the light is drawn in it. */
const lightTile = () =>
  waitFor(() => {
    const tile = document.querySelector<HTMLElement>('.player-tiles__light');
    if (!tile || tile.childElementCount === 0) throw new Error('no light tile yet');
    return tile;
  });

describe('the weapon in hand (dec-13 C14)', () => {
  // Purpose: a burning light whose line is the weapon in hand opens one sheet from the light's name, never two.
  it('opens one sheet when the lit light is also the weapon in hand', async () => {
    const { user } = await brannoch(() => {
      // The light burns on the spear's own line (in hand), not on the lantern's.
      world.tables.character_lights[0]!.line_id = 'line-p1-spear';
    });
    const block = await screen.findByRole('region', { name: 'Weapon in hand' });
    expect(within(block).getByRole('button', { name: /^Reed spear/ })).toBeTruthy();
    await user.click(within(await lightTile()).getByRole('button', { name: 'Storm lantern' }));
    await screen.findByRole('dialog', { name: 'Reed spear' });
    expect(screen.getAllByRole('dialog', { name: 'Reed spear' })).toHaveLength(1);
  });
});
