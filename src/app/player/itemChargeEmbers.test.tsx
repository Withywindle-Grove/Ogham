// @vitest-environment jsdom
// An item's charges as embers (LSC-7, #1351; lsc-6 round 3; page 91, frames 91-F3, 91-F4 and 91-FP, approved
// 2026-12-17). Against the shared P1-like character (Brannoch) with `units`: a Glow wand 3 of 5, a Rum bottle 2 of 3
// portions, a Rum flask with a hidden count. Invented names only.
// Purposes:
//   The item's pop-up on the Player tab shows its count as plain embers, an ember a portion left and a ring a portion used,
//   beside its words, "2 of 3 portions". (The row's marks are playerPage/playerPageLeft.test.tsx's.)
//   The GM's view of a hidden count draws its embers, then "(hidden)", heard once.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { ChargeCount } from '../ItemSheet.tsx';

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

async function brannoch() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, head: 'units' });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

/** The marks inside an element, in order: "ember" for a charge left, "ring" for one used. */
const marks = (el: Element) => [...el.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

describe('an item’s charges as embers (LSC-7, 91-F3, 91-F4)', () => {
  it('shows the pop-up’s count as embers beside its words', async () => {
    const { user } = await brannoch();
    await user.click(await waitFor(() => screen.getByRole('button', { name: /^Rum bottle/ })));
    const dialog = await screen.findByRole('dialog', { name: 'Rum bottle' });
    const count = dialog.querySelector<HTMLElement>('.thing-popup__left')!;
    expect(marks(count)).toEqual(['ember', 'ember', 'ring']);
    expect(count.textContent?.trim()).toBe('2 of 3 portions');  });

  it('gives the GM’s view of a hidden count its embers then "(hidden)", heard once', () => {
    render(
      <p>
        <ChargeCount shown={{ left: 2, spent: 1, hidden: true }} said="2 left (hidden)" />
      </p>,
    );
    const p = document.querySelector('p')!;
    expect(marks(p)).toEqual(['ember', 'ember', 'ring']);
    expect(p.querySelector('.visually-hidden')?.textContent).toBe('2 left');
    expect(p.textContent).toBe('2 left (hidden)');
  });
});
