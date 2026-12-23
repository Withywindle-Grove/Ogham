// @vitest-environment jsdom
// An ability written in blocks, opened in the app (FX2-9, #750; page 72, frame 72-B2, approved 2026-12-07), on the
// layout page's invented Quell the drowned and Reed sense (layoutP1Ability.ts) in the fixture pack. Invented names only.
// Purposes, each a plain sentence:
//   A1. On the Player tab the pop-up of an ability with uses is its entry in the book format: sub-headings, the list,
//       the book table, "Uses 1 of 3 left today", the source with the ability's own page, and Got it, which closes it.
//   A2. Its dots still mark a use and give one back, and the Uses line follows at once.
//   A3. A link in it opens the thing's own entry over it, and closing that comes back to the ability.
//   A4. The same ability opened from the full sheet, which keeps its own form, says the same words and Uses line.
//   A5. An ability without uses, opened from its pinned row, draws the table its setting holds and no Uses line.
//   A6. A picked trait's power, on the full sheet, says what is left of its uses and when they come back.
//   A7. A link to a thing this player's read of the setting lacks is its label, with nothing to tap.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { HERON_CALL, QUELL, REED_SENSE } from '../testing/layoutP1Ability.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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

async function openPlayer() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head: 'abilitybook' });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

const words = (nodes: Iterable<Element>) => [...nodes].map((n) => n.textContent);
const lines = (sheet: HTMLElement) => words(sheet.querySelectorAll('.book-line'));

/** Quell's pop-up from the Player tab's list. */
async function openQuell(user: ReturnType<typeof userEvent.setup>) {
  const list = await screen.findByRole('region', { name: 'Abilities and traits' });
  await user.click(await within(list).findByRole('button', { name: new RegExp(`^${QUELL}`) }));
  return screen.findByRole('dialog', { name: QUELL });
}

describe('an ability in book format on the Player tab (72-B2)', () => {
  // Purpose A1: the whole entry, in the frame's order, and Got it closes it.
  it('opens an ability with uses as its entry in the book format, and Got it closes it', async () => {
    const user = await openPlayer();
    const sheet = await openQuell(user);
    expect(words(sheet.querySelectorAll('.book-subhead'))).toEqual(['How it is done', 'What answers']);
    expect(sheet.querySelectorAll('.book-list li')).toHaveLength(3);
    expect(within(sheet).getByRole('table', { name: 'Quelling' })).toBeTruthy();
    expect(lines(sheet)[0]).toBe('Uses 1 of 3 left today');
    expect(sheet.querySelector('.book-source')?.textContent).toBe('From your setting’s rules: Fen sample, p. 22.');
    expect(within(sheet).getByRole('button', { name: 'Unpin' })).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog', { name: QUELL })).toBeNull();
  });

  // Purpose A2: the dots mark and give back a use, the line with them.
  it('keeps its dots, which give a use back, and the Uses line follows', async () => {
    const user = await openPlayer();
    const sheet = await openQuell(user);
    await user.click(within(sheet).getAllByRole('button', { name: `Give back a use of ${QUELL}` })[0]!);
    await waitFor(() => expect(lines(screen.getByRole('dialog', { name: QUELL }))[0]).toBe('Uses 2 of 3 left today'));
    await user.click(within(screen.getByRole('dialog', { name: QUELL })).getAllByRole('button', { name: `Use ${QUELL}` })[0]!);
    await waitFor(() => expect(lines(screen.getByRole('dialog', { name: QUELL }))[0]).toBe('Uses 1 of 3 left today'));
  });

  // Purpose A3: the link opens the thing's entry over the ability; closing it leaves the ability open.
  it('opens a link’s own entry over the ability, and comes back to it', async () => {
    const user = await openPlayer();
    const sheet = await openQuell(user);
    const link = await within(sheet).findByRole('link', { name: 'storm lantern' });
    expect(within(sheet).getAllByRole('link')).toHaveLength(1);
    await user.click(link);
    const lantern = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(lantern.textContent).toContain('Stays lit in the wind.');
    await user.click(within(lantern).getByRole('button', { name: /^Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    expect(screen.getByRole('dialog', { name: QUELL })).toBeTruthy();
  });

  // Purposes A5 and A7: no uses, no Uses line; the table is the setting's own entry; the link to a thing it lacks is words.
  it('draws the setting’s table and no Uses line for an ability without uses', async () => {
    const user = await openPlayer();
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: new RegExp(`^${REED_SENSE}`) }));
    const sheet = await screen.findByRole('dialog', { name: REED_SENSE });
    expect(within(sheet).getByRole('table', { name: 'Reed signs' }).textContent).toContain('Something without a boat.');
    expect(lines(sheet).slice(0, 2)).toEqual(['Range As far as the reeds stand.', 'It fails. In a dead calm.']);
    expect(lines(sheet).filter((l) => l?.startsWith('Uses'))).toEqual([]);
    // A7: the sunken bell is no entry of this player's read.
    expect(sheet.textContent).toContain('before the sunken bell rings');
    expect(within(sheet).queryAllByRole('link')).toEqual([]);
  });
});

describe('the same ability on the full sheet (72-B2)', () => {
  // Purpose A4: the full sheet keeps its own form (06, Entry, book format), with the same words and Uses line.
  it('says the same words and Uses line on the full sheet, in its own form', async () => {
    const user = await openPlayer();
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: new RegExp(`^${QUELL}`) }));
    const sheet = await screen.findByRole('dialog', { name: QUELL });
    expect(sheet.textContent).toContain('1 of 3 left today');
    expect(within(sheet).getByText('What answers')).toBeTruthy();
    expect(within(sheet).getByText('Hold a lit light in one hand.')).toBeTruthy();
    expect(sheet.textContent).toContain('a lit storm lantern and names');
    expect(sheet.querySelector('.book-subhead')).toBeNull();
  });

  // Purpose A6: a picked trait's power says what is left of its uses and when they come back, as any ability does.
  it('says what is left of a picked trait’s power, and when its uses come back', async () => {
    const user = await openPlayer();
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: new RegExp(`^${HERON_CALL}`) }));
    const sheet = await screen.findByRole('dialog', { name: HERON_CALL });
    expect(within(sheet).getByText('2 of 3 left, back each rest')).toBeTruthy();
  });
});
