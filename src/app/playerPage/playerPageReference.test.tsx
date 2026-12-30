// @vitest-environment jsdom
// The new Player tab's Reference (#1840; page 99, 99-P15 to P17), on the app's own page, as a player and the GM use it.
// What stands in which chapter: characterReference.test.ts; the layout: tests/layout/playerPageReference.spec.ts.
// Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addReference, REFERENCE_GM_WORDS, REFERENCE_UNUSED_WORDS } from '../../testing/layoutReference.ts';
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

async function openReference({ as = 'sam', pins = [] }: { as?: 'sam' | 'gm'; pins?: { kind: string; key: string }[] } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'details' });
  addReference(world, { gm, campaign: String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id), flag: '1' });
  world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins = pins;
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await user.click(await screen.findByRole('button', { name: 'Rules' }));
  await user.click(screen.getByRole('button', { name: 'Reference' }));
  return { user, gm, sam, book: await screen.findByRole('dialog', { name: 'Reference' }) };
}

const contents = (book: HTMLElement) => within(book).getByRole('navigation', { name: 'Contents' });
const chapter = (book: HTMLElement, name: string) => within(contents(book)).getByRole('button', { name });
const chapters = (book: HTMLElement) => within(contents(book)).getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
const names = (book: HTMLElement) =>
  within(contents(book))
    .queryAllByRole('list')
    .map((list) => within(list).getAllByRole('listitem').map((item) => item.textContent));
const page = (book: HTMLElement) => within(book).getByRole('article');

describe('the Reference book (99-P15 to P17)', () => {
  // Purpose: it opens at the first chapter and its first section, whole, with its book and page; the supplement's
  // section stands apart, under its name (99-P16).
  it('opens at the first section of the first chapter', async () => {
    const { book } = await openReference();
    expect(chapters(book).map((b) => [b.textContent, b.getAttribute('aria-expanded')])).toEqual([['Your character', 'true'], ['Classes', 'false'], ['Races', 'false'], ['Rising in level', 'false']]);
    expect(names(book)).toEqual([['Making a character', 'Scores', 'Languages', 'Hit points', 'Outlook', 'Trades'], ['Marsh childhoods']]);
    expect(within(contents(book)).getByRole('list', { name: 'The Eel Market, issue 2' })).toBeTruthy();
    expect(within(page(book)).getByRole('heading', { name: 'Making a character' })).toBeTruthy();
    expect(page(book).textContent).toMatch(/Take a clean sheet.*Poor scores.*Reedmarsh setting, Your character, p\. 8$/);
  });

  // Purpose: one chapter is open at a time and a second tap closes it; the page that is read stays as it is.
  it('opens one chapter at a time, and keeps the page', async () => {
    const { user, book } = await openReference();
    await user.click(chapter(book, 'Classes'));
    expect(chapters(book).filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.textContent)).toEqual(['Classes']);
    expect(names(book).at(-1)).toEqual(['Bog Alchemist', 'Punt Pirate']);
    expect(page(book).textContent).toContain('Take a clean sheet');
    await user.click(chapter(book, 'Classes'));
    expect(names(book)).toEqual([]);
    expect(page(book).textContent).toContain('Take a clean sheet');
  });

  // Purpose: the character's own level is marked in their own class's table (99-P15), and in no other class's (99-P17).
  it('marks the character’s own level for their own class alone', async () => {
    const { user, book } = await openReference();
    await user.click(chapter(book, 'Classes'));
    await user.click(within(contents(book)).getByRole('button', { name: 'Lantern Warden' }));
    expect(within(page(book)).getByRole('table', { name: 'Advancement' }).querySelector('.book-table__marked')!.textContent).toMatch(/^3, your level/);
    expect(page(book).textContent).toContain('Reedmarsh setting, Classes, p. 18');
    await user.click(within(contents(book)).getByRole('button', { name: 'Punt Pirate' }));
    expect(within(page(book)).getByRole('table', { name: 'Advancement' }).querySelector('.book-table__marked')).toBeNull();
    expect(page(book).textContent).toContain('The Eel Market, issue 2, p. 14');
  });

  // Purpose: a rule the campaign's options switch off is there to read, and says that it is off.
  it('says that a switched-off rule is off', async () => {
    const { user, book } = await openReference();
    expect(page(book).textContent).not.toContain('Off in this campaign');
    await user.click(chapter(book, 'Rising in level'));
    await user.click(within(contents(book)).getByRole('button', { name: 'Hard winters' }));
    expect(page(book).textContent).toMatch(/^Hard wintersOff in this campaignEach winter/);
    await user.click(chapter(book, 'Classes'));
    await user.click(within(contents(book)).getByRole('button', { name: 'Bog-kin' }));
    expect(page(book).textContent).toContain('Off in this campaign');
  });

  // Purpose: the star before a name pins that section, which stands at the right; its tap opens the book at that page,
  // with its chapter open.
  it('pins a section, whose tile opens the book at its page', async () => {
    const { user, book } = await openReference();
    await user.click(chapter(book, 'Classes'));
    await user.click(within(contents(book)).getByRole('button', { name: /^Pin Punt Pirate/ }));
    await waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins).toEqual([{ kind: 'reference', key: 'pack-p1-eel:class:punt-pirate' }]));
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Punt Pirate' }));
    const again = await screen.findByRole('dialog', { name: 'Reference' });
    expect(within(again).getByRole('article', { name: 'Punt Pirate' })).toBeTruthy();
    expect(chapter(again, 'Classes').getAttribute('aria-expanded')).toBe('true');
  });

  // Purpose: a link in the words opens its entry over the book, which stays open under it.
  it('opens a link over the book', async () => {
    const { user, book } = await openReference({ pins: [] });
    await user.click(chapter(book, 'Classes'));
    await user.click(within(contents(book)).getByRole('button', { name: 'Lantern Warden' }));
    await user.click(await within(book).findByRole('link', { name: 'storm lantern' }));
    expect((await screen.findByRole('dialog', { name: 'Storm lantern' })).textContent).toContain('Horn panes');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Reference' })).toBe(book);
  });
});

/** The Abilities book at Steady flame, whose words name the rule "Deep dark" (#2373). `edit` changes the world first. */
async function openSteadyFlame({ as = 'sam', edit }: { as?: 'sam' | 'gm'; edit?: () => void } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'details' });
  addReference(world, { gm, campaign: String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id), flag: '1' });
  edit?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Abilities' }));
  const book = await screen.findByRole('dialog', { name: 'Abilities' });
  await user.click(await within(book).findByRole('button', { name: 'Steady flame' }));
  return { user, book };
}
const panelData = (id: string) => world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === id)!.data as Record<string, unknown>;

describe('a link to a rule in an ability (#2373)', () => {
  // Purpose: the tap opens the rule whole over the book, its heading, list and table with it, then its book and page; a
  // link inside it opens in the same way, and says that a rule switched off is off.
  it('opens the rule whole, and a link inside it', async () => {
    const { user, book } = await openSteadyFlame();
    await user.click(await within(book).findByRole('link', { name: 'Deep dark' }));
    const rule = await screen.findByRole('dialog', { name: 'Deep dark' });
    expect(within(rule).getByRole('heading', { name: 'A light in it' })).toBeTruthy();
    expect(within(rule).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['A lamp shows half as far.', 'A candle shows only the hand that holds it.']);
    expect(within(rule).getByRole('table', { name: 'What a light shows' }).textContent).toContain('999 paces');
    expect(rule.textContent).toMatch(/Reedmarsh setting, The dark, p\.\s40$/);
    expect(rule.textContent).not.toContain('Off in this campaign');
    await user.click(within(rule).getByRole('link', { name: 'Winter nights' }));
    expect((await screen.findByRole('dialog', { name: 'Winter nights' })).textContent).toContain('Off in this campaignA lamp burns for half its time.');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Deep dark' })).toBe(rule);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Abilities' })).toBe(book);
  });

  // Purpose (hard rule 5): the pack keeps the rule for the GM: a player reads the link's words and nothing to tap, and
  // the GM still has the link.
  it.each(['sam', 'gm'] as const)('is plain words to a player when the rule is the GM’s, and a link to the GM (%s)', async (as) => {
    const { user, book } = await openSteadyFlame({ as, edit: () => (panelData('deep-dark').gmOnly = true) });
    if (as === 'gm') {
      await user.click(await within(book).findByRole('link', { name: 'Deep dark' }));
      expect(await screen.findByRole('dialog', { name: 'Deep dark' })).toBeTruthy();
      return;
    }
    expect(await within(book).findByText(/See Deep dark\./)).toBeTruthy();
    expect(within(book).queryByRole('link', { name: 'Deep dark' })).toBeNull();
    expect(document.body.textContent).not.toContain('Eyes that see at night');
  });
});

/** Everything the device keeps between visits, as one text. */
const kept = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);

describe('what a player never finds in Reference (hard rule 5)', () => {
  // Purpose: a rule the GM keeps in the middle of a chapter leaves no word on any page, no pin, no line in the log, and
  // nothing in what the player's device is sent or keeps; nor does a supplement the campaign does not use.
  it('has no word of the GM’s rule on the screen, in the log or in the store', async () => {
    const { user, book } = await openReference({ pins: [{ kind: 'reference', key: 'pack-p1-fen:drowned' }] });
    const never = [...REFERENCE_GM_WORDS, ...REFERENCE_UNUSED_WORDS, 'drowned'];
    const clean = () => {
      for (const words of never) expect(document.body.textContent).not.toContain(words);
    };
    clean();
    for (const heading of ['Rising in level', 'Races', 'Classes', 'Your character']) {
      await user.click(chapter(book, heading));
      for (const button of within(contents(book)).getAllByRole('button').filter((b) => b.classList.contains('open-book__entry'))) {
        await user.click(button);
        clean();
      }
    }
    await user.click(within(contents(book)).getByRole('button', { name: /^Pin Scores/ }));
    await waitFor(() => expect(JSON.stringify(world.tables.character_play)).toContain('pack-p1-fen:scores'));
    const { data } = await world.db.from('library_entries').select('*').eq('pack_id', 'pack-p1-fen');
    const { data: log } = await world.db.from('events').select('*');
    for (const words of REFERENCE_GM_WORDS) {
      expect(JSON.stringify(data)).not.toContain(words);
      expect(JSON.stringify(log)).not.toContain(words);
      expect(kept()).not.toContain(words);
    }
  });

  // Purpose (pg32-3): the GM's view is the player's own page: the same sections, and not the one the GM keeps.
  it('gives the GM’s view the player’s sections', async () => {
    const { book } = await openReference({ as: 'gm' });
    expect(names(book)[0]).toEqual(['Making a character', 'Scores', 'Languages', 'Hit points', 'Outlook', 'Trades']);
    expect(document.body.textContent).not.toContain(REFERENCE_GM_WORDS[0]);
  });
});
