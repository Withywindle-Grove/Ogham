// @vitest-environment jsdom
// Figures typed in Edit, shown on the sheet (#1846, #1057; docs/specs/player-tab.md, PLT11; page 99, 99-P35, Q21), as the
// player and the GM use them in the app. The layout at each width is tests/layout/playerTyped.spec.ts's. Invented names.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addParts } from '../../testing/layoutPlayerPage.ts';
import { openFullSheetFromMenu } from '../../testing/openFullSheet.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A tablet on its side, 1180 px.
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const actor = () => world.tables.actors.find((a) => a.id === brannoch)!;
const fields = () => actor().fields as Record<string, unknown>;

async function as(who: string) {
  cleanup();
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  return user;
}
type User = Awaited<ReturnType<typeof as>>;
const mire = () => screen.findByRole('button', { name: /^Mire/ });
const heard = async () => (await mire()).getAttribute('aria-label');
/** A breakdown's rows as they read, in the pop-up open now. */
const rowsIn = (dialog: HTMLElement) => [...dialog.querySelectorAll('.breakdown__row')].map((r) => [...r.children].map((c) => c.textContent));
const step = async (user: User, button: string) => {
  await user.click(await screen.findByRole('button', { name: 'Character options' }));
  await user.click(await screen.findByRole('button', { name: 'Edit' }));
  const edit = within(await screen.findByRole('dialog', { name: 'Edit' }));
  await user.click(edit.getByRole('button', { name: 'Figures' }));
  await user.click(edit.getByRole('button', { name: button }));
  await user.click(edit.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());
};

describe('a save typed in Edit (99-P35)', () => {
  beforeEach(async () => {
    brannoch = await addP1Character(world, { gm, sam, fenPack });
  });

  // Purpose: the player's typed save is the tile's figure, with the setting's in the small line, and the pop-up says it
  // was typed, then the class and level the setting's comes from; put back, the tile is as it was.
  it('stands on the tile over the setting’s, and its pop-up says so', async () => {
    const user = await as(sam);
    expect(await heard()).toBe('Mire 11: where it comes from');
    await step(user, 'Less Save vs mire');
    await waitFor(async () => expect(await heard()).toBe('Mire 10, setting 11: where it comes from'));
    expect((await mire()).textContent).toContain('setting 11');
    await user.click(await mire());
    const dialog = await screen.findByRole('dialog', { name: 'Mire' });
    expect(rowsIn(dialog)).toEqual([['Typed in Edit', '10'], ['Lantern Warden, level 3', '11']]);
    await user.keyboard('{Escape}');
    await step(user, 'More Save vs mire');
    await waitFor(async () => expect(await heard()).toBe('Mire 11: where it comes from'));
    expect(actor().edited_fields).toEqual([]);
  });

  // Purpose: creation stores the rules' figure in the same field. Left there at a new level, with no mark, it is nobody's
  // typing: the tile follows the setting and never says "setting 11" of a figure nobody typed.
  it('is not a figure that creation stored', async () => {
    actor().fields = { ...fields(), saveMire: 12 };
    await as(sam);
    expect(await heard()).toBe('Mire 11: where it comes from');
  });

  // Purpose: the GM's typing counts as the player's does, on the player's own tab.
  it('stands on the player’s tile when the GM typed it', async () => {
    const user = await as(gm);
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `More for ${P1_CHARACTER}` }));
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('form', { name: `Edit ${P1_CHARACTER}` }));
    await user.click(form.getByRole('button', { name: /^Save vs mire: 11\./ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Save vs mire' }));
    const box = sheet.getByLabelText('Save vs mire');
    await user.clear(box);
    await user.type(box, '7');
    await user.click(sheet.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(actor().edited_fields).toEqual(['saveMire']));
    await as(sam);
    expect(await heard()).toBe('Mire 7, setting 11: where it comes from');
  });
});

describe('a skill and the title typed in Edit', () => {
  beforeEach(async () => {
    brannoch = await addP1Character(world, { gm, sam, fenPack });
    addParts(world, { character: brannoch, fenPack, flag: '1' });
  });

  // Purpose: the skill's page shows the typed chance and, under it, the setting's.
  it('shows the typed skill, with the setting’s on its page', async () => {
    const user = await as(sam);
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Skills' }));
    const book = await screen.findByRole('dialog', { name: 'Skills' });
    await user.click(within(book).getByRole('button', { name: 'Hark' }));
    // 4 or more on d6, over the setting's own.
    expect(book.querySelector('.book-page__chance')!.textContent).toBe('50% or lower');
    const rows = rowsIn(book);
    expect(rows[0]).toEqual(['Typed in Edit', '50%']);
    expect(rows[1]![0]).toBe('Your setting');
    expect(rows[1]![1]).toMatch(/^\d+%$/);
    expect(rows[1]![1]).not.toBe('50%');
  });

  // Purpose: the full sheet says the typed title, and a tap opens the setting's own under it.
  it('shows the typed title, with the setting’s a tap away', async () => {
    window.history.replaceState(null, '', '/');
    delete (window as { matchMedia?: unknown }).matchMedia;
    const user = await as(sam);
    await openFullSheetFromMenu(user);
    await user.click(await screen.findByRole('button', { name: "Title Beacon Keeper: how it's worked out" }));
    expect(rowsIn(await screen.findByRole('dialog', { name: 'Title' }))).toEqual([['Typed in Edit', 'Beacon Keeper'], ['Lantern Warden, level 3', 'Warden']]);
  });
});
