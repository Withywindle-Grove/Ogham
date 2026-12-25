// @vitest-environment jsdom
// The new Player tab's Details (#1839; page 99, 99-P12 to P14), on the app's own page, as a player and the GM use it.
// What each page says: detailPages.test.ts; the layout: tests/layout/playerPageDetails.spec.ts. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addDetails, GM_ONLY_WORDS } from '../../testing/layoutDetails.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A landscape tablet: the book's two pages.
  window.matchMedia = ((query: string) => {
    const matches = /min-width/.test(query) && !/max-|not all/.test(query);
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function openDetails({ as = 'sam', dressed = true, pins = [] }: { as?: 'sam' | 'gm'; dressed?: boolean; pins?: { kind: string; key: string }[] } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'details' });
  if (dressed) addDetails(world, { actor: brannoch, flag: '1' });
  world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins = pins;
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Details' }));
  return { user, book: await screen.findByRole('dialog', { name: 'Details' }) };
}

const contents = (book: HTMLElement) => within(book).getByRole('navigation', { name: 'Contents' });
const names = (book: HTMLElement) =>
  within(contents(book))
    .getAllByRole('list')
    .map((list) => within(list).getAllByRole('listitem').map((item) => item.textContent));

describe('the Details book (99-P12 to P14)', () => {
  // Purpose: the left lists the categories this character has, in the frame's order and the sheet's own words, then
  // under the line the player's own; and a tap shows that entry whole at the right, under its own name.
  it('lists what the character has, and reads one at the right', async () => {
    const { user, book } = await openDetails();
    expect(names(book)).toEqual([
      ['Kindred', 'Class', 'Patron', 'Leaning', 'Languages', 'Trade', 'Background'],
      ['Name', 'Looks', 'Party', 'Backstory', 'Motto', 'Debt'],
    ]);
    const page = () => within(book).getByRole('article');
    expect(within(page()).getByRole('heading', { name: 'Bog folk' })).toBeTruthy();
    expect(page().textContent).toContain('Reedmarsh setting, Races, p. 12');
    const read = async (name: string) => {
      await user.click(within(contents(book)).getByRole('button', { name }));
      return page().textContent;
    };
    expect(await read('Background')).toContain('Eel catcherYou know the channels and their moods');
    expect(await read('Trade')).toContain('You can mend a lamp, a lock or a bell in an hour.');
    expect(await read('Leaning')).toContain('Keeps the lights lit for everyone.');
    expect(await read('Languages')).toMatch(/Fen common.*Deep croak.*1 more to choose/);
    expect(await read('Party')).toContain('The Beacon Keepers');
    expect(await read('Name')).toContain(P1_CHARACTER);
    expect(await read('Backstory')).toContain('nine winters');
  });

  // Purpose: the row of the character's own level is marked, and said, in the class's level table; a patron's table
  // counts spell levels, so none of its rows is.
  it('marks the character’s own level in the level table alone', async () => {
    const { user, book } = await openDetails();
    await user.click(within(contents(book)).getByRole('button', { name: 'Class' }));
    const table = within(book).getByRole('table', { name: 'Advancement' });
    expect(table.querySelector('.book-table__marked')!.textContent).toBe('3, your level3,1003d6+11112');
    await user.click(within(contents(book)).getByRole('button', { name: 'Patron' }));
    expect(within(book).getByRole('table', { name: 'Marks' }).querySelector('.book-table__marked')).toBeNull();
  });

  // Purpose: a link in the words opens its entry over the book, which stays open under it.
  it('opens a link over the book', async () => {
    const { user, book } = await openDetails();
    await user.click(within(contents(book)).getByRole('button', { name: 'Class' }));
    await user.click(await within(book).findByRole('link', { name: 'storm lantern' }));
    expect((await screen.findByRole('dialog', { name: 'Storm lantern' })).textContent).toContain('Horn panes');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Details' })).toBe(book);
  });

  // Purpose: an entry its pack gives no `spread` still shows the text the pack has (today's fixture as it is).
  it('shows the pack’s text where there is no spread', async () => {
    const { user, book } = await openDetails({ dressed: false });
    expect(within(book).getByRole('article').textContent).toMatch(/Bog folkShort, damp and hard to drown\..*Second wind Breathes under water for a turn\./);
    await user.click(within(contents(book)).getByRole('button', { name: 'Class' }));
    expect(within(book).getByRole('article').textContent).toContain('Oath of light May never douse a light on purpose.');
  });

  // Purpose: the star before a name pins that detail, and it stands at the right with its words; its tap opens the book
  // at that page.
  it('pins a detail, whose tile opens the book at its page', async () => {
    const { user, book } = await openDetails();
    await user.click(within(contents(book)).getByRole('button', { name: /^Pin Patron/ }));
    await waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins).toEqual([{ kind: 'detail', key: 'patron' }]));
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Patron, Old Mother Sedge' }));
    expect(within(await screen.findByRole('dialog', { name: 'Details' })).getByRole('article', { name: 'Old Mother Sedge' })).toBeTruthy();
  });
});

describe('what a player never finds in Details (hard rule 5)', () => {
  // Purpose: no page has the patron's cult, its stat block or a heading with nothing under it; and a field the GM keeps
  // hidden is not among the names.
  it('shows no cult, no stat block, no hidden field and no empty heading', async () => {
    const { user, book } = await openDetails();
    for (const button of within(contents(book)).getAllByRole('button').filter((b) => !b.hasAttribute('aria-pressed'))) {
      await user.click(button);
      for (const words of [...GM_ONLY_WORDS, 'When she walks', 'Curse', 'The drowned know']) expect(document.body.textContent).not.toContain(words);
    }
  });

  // Purpose (pg32-3): the GM's view is the player's own page: the same names, and the hidden field in none of them.
  it('gives the GM’s view the player’s pages', async () => {
    const { book } = await openDetails({ as: 'gm' });
    expect(names(book)[0]).toContain('Patron');
    expect(book.textContent).not.toContain('Curse');
  });
});
