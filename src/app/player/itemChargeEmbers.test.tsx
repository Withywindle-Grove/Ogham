// @vitest-environment jsdom
// An item's charges as embers (LSC-7, #1351; lsc-6 round 3; page 91, frames 91-F3, 91-F4 and 91-FP, approved
// 2026-12-17). Against the shared P1-like character (Brannoch) with `units`: a Glow wand 3 of 5, a Rum bottle 2 of 3
// portions, a Rum flask with a hidden count. Invented names only.
// Purposes:
//   An At hand row shows its count as plain embers alone, no unit word: an ember a charge left, a ring a charge used.
//   A screen reader hears the count's words in the row's name ("Rum bottle … 2 of 3 portions").
//   A hidden count stays words on its row ("Portions: ?").
//   The item's pop-up shows the unit's label ("Portions") with the embers beside it, in place of "2 of 3 left".
//   The GM's view of a hidden count draws its embers, then "(hidden)", heard once.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
  it('draws an At hand row’s count as embers alone, heard in words, and keeps a hidden count in words', async () => {
    await brannoch();
    const wand = await waitFor(() => screen.getByRole('button', { name: /^Glow wand.*3 of 5 charges/ }));
    expect(marks(wand)).toEqual(['ember', 'ember', 'ember', 'ring', 'ring']);
    const rum = screen.getByRole('button', { name: /^Rum bottle.*2 of 3 portions/ });
    expect(marks(rum)).toEqual(['ember', 'ember', 'ring']);
    // No unit word and no "x of y" on screen: the words are the visually hidden ones only.
    const seen = rum.cloneNode(true) as HTMLElement;
    for (const hidden of seen.querySelectorAll('.visually-hidden')) hidden.remove();
    expect(seen.textContent).not.toMatch(/portion|of 3/);
    const flask = screen.getByRole('button', { name: /^Rum flask/ });
    expect(marks(flask)).toEqual([]);
    expect(flask.textContent).toContain('Portions: ?');
  });

  it('shows the pop-up’s count as its label and the embers beside it', async () => {
    const { user } = await brannoch();
    await user.click(await waitFor(() => screen.getByRole('button', { name: /^Rum bottle/ })));
    const dialog = await screen.findByRole('dialog', { name: 'Rum bottle' });
    const fact = within(dialog).getByText('Portions', { exact: false }).closest('p')!;
    expect(marks(fact)).toEqual(['ember', 'ember', 'ring']);
    expect(fact.textContent).toContain('2 of 3 left');
    expect(fact.querySelector('.visually-hidden')?.textContent).toBe('2 of 3 left');
  });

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
