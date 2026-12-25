// @vitest-environment jsdom
// An ability written in blocks, opened in the app (FX2-9, #750; page 72, frame 72-B2, approved 2026-12-07), on the
// layout page's invented Quell the drowned and Reed sense (layoutP1Ability.ts) in the fixture pack. Invented names only.
// Purposes, each a plain sentence:
//   A1. In the Player tab's Abilities book (99-P10) the page of an ability with uses is its entry in the book format:
//       sub-headings, the list, the book table, "Uses per day" with its embers beside it and no other words (Francis,
//       2026-12-23), the source with the ability's own page, and ✕, which closes the book. A screen reader hears the count.
//   A2. On today's page the embers mark a use and the rings give one back, and the line follows at once.
//   A3. A link in it opens the thing's own entry over it, and closing that comes back to the ability.
//   A4. The same ability opened from the full sheet, which keeps its own form, says the same words, with the same embers.
//   A5. An ability without uses, on its page in the same book, draws the table its setting holds and no Uses line.
//   A6. A picked trait's power, on the full sheet, has its embers too, and says when they come back.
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
  window.history.replaceState(null, '', '/?new=player');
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

/** The sheet's Uses line: its words on screen (the visually hidden ones left out), and its marks in order. */
function usesLine(sheet: HTMLElement) {
  const line = [...sheet.querySelectorAll('.embers')].map((m) => m.closest<HTMLElement>('.book-line, .entry-panel__section, p, div'))[0]!;
  const shown = line.cloneNode(true) as HTMLElement;
  shown.querySelectorAll('.visually-hidden').forEach((n) => n.remove());
  return {
    words: [...shown.children].map((part) => part.textContent?.trim()).filter(Boolean),
    marks: [...line.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring')),
  };
}

const bookPage = () => document.querySelector<HTMLElement>('.open-book__page')!;

/** An ability's page in the Player tab's Abilities book, from the Character tile. */
async function openPage(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Abilities' }));
  await user.click(within(await screen.findByRole('dialog', { name: 'Abilities' })).getByRole('button', { name }));
  expect(within(bookPage()).getByRole('heading', { name })).toBeTruthy();
  return bookPage();
}

describe('an ability in book format on the Player tab (72-B2)', () => {
  // Purpose A1: the whole entry, in the frame's order, and ✕ closes the book.
  it('opens an ability with uses as its page in the book format, and ✕ closes the book', async () => {
    const user = await openPlayer();
    const sheet = await openPage(user, QUELL);
    expect(words(sheet.querySelectorAll('.book-subhead'))).toEqual(['How it is done', 'What answers']);
    expect(sheet.querySelectorAll('.book-list li')).toHaveLength(3);
    expect(within(sheet).getByRole('table', { name: 'Quelling' })).toBeTruthy();
    expect(usesLine(sheet)).toEqual({ words: ['Uses per day'], marks: ['ember', 'ring', 'ring'] });
    expect(within(sheet).getByText('1 of 3 left').className).toBe('visually-hidden');
    expect(sheet.querySelector('.book-source')?.textContent).toBe('Fen sample, Lantern Warden, p. 22');
    const book = within(screen.getByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: 'Back to Abilities' }));
    expect(book.getByRole('button', { name: `Unpin ${QUELL}` })).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose A2: the rings give a use back and the embers mark one, the line with them. On today's page: the new one has
  // nothing that gives a use back (#1848's status, for the join and #1850).
  it('gives a use back by its rings and marks one by its embers', async () => {
    window.history.replaceState(null, '', '/');
    const user = await openPlayer();
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await user.click(await within(list).findByRole('button', { name: new RegExp(`^${QUELL}`) }));
    const sheet = await screen.findByRole('dialog', { name: QUELL });
    await user.click(within(sheet).getByRole('button', { name: `Give back a use of ${QUELL}` }));
    await waitFor(() => expect(usesLine(screen.getByRole('dialog', { name: QUELL })).marks).toEqual(['ember', 'ember', 'ring']));
    await user.click(within(screen.getByRole('dialog', { name: QUELL })).getByRole('button', { name: `Use ${QUELL}` }));
    await waitFor(() => expect(usesLine(screen.getByRole('dialog', { name: QUELL })).marks).toEqual(['ember', 'ring', 'ring']));
  });

  // Purpose A3: the link opens the thing's entry over the ability; closing it leaves the ability open.
  it('opens a link’s own entry over the ability, and comes back to it', async () => {
    const user = await openPlayer();
    const sheet = await openPage(user, QUELL);
    const link = await within(sheet).findByRole('link', { name: 'storm lantern' });
    expect(within(sheet).getAllByRole('link')).toHaveLength(1);
    await user.click(link);
    const lantern = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(lantern.textContent).toContain('Stays lit in the wind.');
    await user.click(within(lantern).getByRole('button', { name: /^Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    expect(within(bookPage()).getByRole('heading', { name: QUELL })).toBeTruthy();
  });

  // Purposes A5 and A7: no uses, no Uses line; the table is the setting's own entry; the link to a thing it lacks is words.
  it('draws the setting’s table and no Uses line for an ability without uses', async () => {
    const user = await openPlayer();
    const sheet = await openPage(user, REED_SENSE);
    expect(within(sheet).getByRole('table', { name: 'Reed signs' }).textContent).toContain('Something without a boat.');
    expect(lines(sheet).slice(0, 2)).toEqual(['Range As far as the reeds stand.', 'It fails. In a dead calm.']);
    expect(lines(sheet).filter((l) => l?.startsWith('Uses'))).toEqual([]);
    // A7: the storm lantern's link shows the setting has been read; the sunken bell is no entry of this player's read.
    expect(await within(sheet).findByRole('link', { name: 'storm lantern' })).toBeTruthy();
    expect(sheet.textContent).toContain('before the sunken bell rings');
    expect(within(sheet).getAllByRole('link')).toHaveLength(1);
  });
});

describe('the same ability on the full sheet (72-B2)', () => {
  // Purpose A4: the full sheet keeps its own form (06, Entry, book format), with the same words and embers.
  it('says the same words, with the same embers, on the full sheet, in its own form', async () => {
    const user = await openPlayer();
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: new RegExp(`^${QUELL}`) }));
    const sheet = await screen.findByRole('dialog', { name: QUELL });
    expect(usesLine(sheet).marks).toEqual(['ember', 'ring', 'ring']);
    expect(within(sheet).getByText('1 of 3 left').className).toBe('visually-hidden');
    expect(within(sheet).getByText('Uses per day')).toBeTruthy();
    expect(within(sheet).getByText('What answers')).toBeTruthy();
    expect(within(sheet).getByText('Hold a lit light in one hand.')).toBeTruthy();
    expect(sheet.textContent).toContain('a lit storm lantern and names');
    expect(sheet.querySelector('.book-subhead')).toBeNull();
  });

  // Purpose A6: a picked trait's power has its embers, under a label that says when they come back.
  it('draws a picked trait’s power’s embers, labelled with when they come back', async () => {
    const user = await openPlayer();
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    await user.click(within(abilities).getByRole('button', { name: new RegExp(`^${HERON_CALL}`) }));
    const sheet = await screen.findByRole('dialog', { name: HERON_CALL });
    expect(usesLine(sheet).marks).toEqual(['ember', 'ember', 'ring']);
    expect(within(sheet).getByText('2 of 3 left').className).toBe('visually-hidden');
    expect(within(sheet).getByText('Uses per rest')).toBeTruthy();
  });
});
