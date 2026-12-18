// @vitest-environment jsdom
// The speed tile (lsc-5; docs/specs/light-speed-charge.md, "The speed tile"; page 91, frames 91-P and 91-S2s,
// approved 2026-12-17; ticket #1323). Against the shared P1-like character (Brannoch, as the layout page's ?p1=1 makes
// him: 120 paces, 40 paces in a fight). Invented names only. Purposes:
//   1. The Player tab's Movement card holds two boxes, "In a fight" then "Out of a fight", each its figure and "paces"
//      under it; the card's tap and its accessible name stay as built.
//   2. The full sheet's own page (the GM's view of a character draws the same card, lsc-b2) shows the same two boxes.
//   3. The speed's sheet (the card's tap) names every figure the boxes leave out, on the full sheet too.
//   4. Messy figures: 999 and 9999 read "999" and "9,999"; a speed in words ("Can't move") is the figure alone, with no
//      unit; a speed typed by hand with its own unit ("35 ft") keeps that unit; with no fight figure, one box.
//   5. A figure of five characters or more ("9,999") marks the card long, so a narrow box shrinks its figures rather
//      than break the number (review of PR 1349, finding 4); words ("Can't move") and short figures do not.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { type SpeedBox, SpeedBoxes, speedBoxes } from './CharacterSheet.tsx';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** Brannoch, as the layout page's ?p1=1 makes him. */
async function brannoch() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

/** Each box of a speed card as one line: its words, its figure and its unit. */
const boxesOf = (card: HTMLElement) =>
  [...card.querySelectorAll('.sheet__speed')].map((box) =>
    [...box.children].map((part) => part.textContent).join(' / '),
  );

describe('the speed tile (lsc-5)', () => {
  // Purpose 1.
  it('shows "In a fight" and "Out of a fight" in two boxes on the Player tab, the tap and its name as built', async () => {
    await brannoch();
    const speed = await screen.findByRole('button', { name: /^Speed 120.*: how it's worked out$/ });
    expect(boxesOf(speed)).toEqual(['In a fight / 40 / paces', 'Out of a fight / 120 / paces']);
    // No line under the boxes: the old "Speed, 40 paces in a fight" is gone.
    expect(speed.querySelector('.auth__meta')).toBeNull();
  });

  // Purpose 2 and 3.
  it('shows the same two boxes on the full sheet, and its tap names the figures the boxes leave out', async () => {
    const { user } = await brannoch();
    await openFullSheetFromMenu(user);
    const movement = await screen.findByRole('region', { name: 'Movement' });
    const speed = within(movement).getByRole('button', { name: /: how it's worked out$/ });
    expect(boxesOf(speed)).toEqual(['In a fight / 40 / paces', 'Out of a fight / 120 / paces']);
    await user.click(speed);
    const sheet = await screen.findByRole('dialog');
    // Every other figure the full sheet's card used to name (Exploring, Overland…) is now on its sheet.
    expect(sheet.textContent).toMatch(/Exploring: /);
  });

  // Purpose 4.
  it('groups big figures, keeps words alone and a typed unit, and draws one box when there is no fight figure', () => {
    const row = (key: string, value: string) => ({ key, label: key, value, lines: [] });
    expect(speedBoxes([row('movement.speed', '9999'), row('movement.combat', '999 paces')], 'paces')).toEqual([
      { label: 'In a fight', figure: '999', unit: 'paces' },
      { label: 'Out of a fight', figure: '9,999', unit: 'paces' },
    ]);
    expect(speedBoxes([row('movement.speed', "Can't move")], 'paces')).toEqual([
      { label: 'Out of a fight', figure: "Can't move", unit: '' },
    ]);
    expect(speedBoxes([row('movement.speed', '35 ft'), row('movement.combat', '—')], '')).toEqual([
      { label: 'Out of a fight', figure: '35', unit: 'ft' },
    ]);
  });

  // Purpose 5.
  it('marks the card long only when a figure has five characters or more, never for words', () => {
    const cardOf = (boxes: SpeedBox[]) => render(<SpeedBoxes boxes={boxes} />).container.querySelector('.sheet__speeds')!;
    const box = (figure: string) => ({ label: 'Out of a fight', figure, unit: 'paces' });
    expect(cardOf([box('999'), box('9,999')]).classList.contains('sheet__speeds--long')).toBe(true);
    cleanup();
    expect(cardOf([box('40'), box('1,200')]).classList.contains('sheet__speeds--long')).toBe(true);
    cleanup();
    expect(cardOf([box('40'), box('120')]).classList.contains('sheet__speeds--long')).toBe(false);
    cleanup();
    expect(cardOf([box("Can't move")]).classList.contains('sheet__speeds--long')).toBe(false);
  });
});
