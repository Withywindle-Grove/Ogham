// @vitest-environment jsdom
// ⋯ and Edit on the new Player tab (#1844; docs/specs/player-tab.md, PLT11; page 99, 99-P27 to P29, Q16, Q17), as the
// player uses them in the app. The layout at each width is tests/layout/playerEdit.spec.ts's. Invented names only.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addPoints } from '../../testing/layoutPlayerPage.ts';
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

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  setWidth(1180);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function setUp({ points }: { points?: '1' | 'messy' } = {}) {
  brannoch = await addP1Character(world, { gm, sam, fenPack });
  if (points) addPoints(world, { character: brannoch, flag: points });
}

async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

type User = Awaited<ReturnType<typeof asSam>>;
const actor = () => world.tables.actors.find((a) => a.id === brannoch)!;
const lines = (type: string) => world.tables.events.filter((e) => e.type === type);
const requests = () => world.tables.sheet_changes.map((c) => [c.field, c.to_value, c.status]);
const menuRow = async (user: User, name: string) => {
  await user.click(await screen.findByRole('button', { name: 'Character options' }));
  await user.click(await screen.findByRole('button', { name }));
};
const book = () => screen.findByRole('dialog', { name: 'Edit' });
const openEdit = async (user: User) => {
  await menuRow(user, 'Edit');
  return within(await book());
};
/** A row's figure between − and +, as it is read aloud. */
const figure = (name: string) => within(screen.getByRole('group', { name })).getByRole('status').textContent;

describe('⋯ on the new Player tab (#1844)', () => {
  // Purpose: a player's ⋯ has its two rows and no other, and every row it had before is under ≡, Messages included.
  it('holds Edit and Your characters, and the menu ≡ holds the rest', async () => {
    await setUp();
    const user = await asSam();
    const dots = await screen.findByRole('button', { name: 'Character options' });
    await user.click(dots);
    const panel = document.getElementById(dots.getAttribute('aria-controls')!)!;
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual(['Edit', 'Your characters']);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const drawer = within(await screen.findByRole('navigation', { name: 'Menu' }));
    await user.click(drawer.getByRole('button', { name: /App settings, sign out/ }));
    for (const row of [/^Messages/, 'Your characters', 'Setting rules', /Rules library/, /About this app/, 'Sign out']) expect(drawer.getByRole('button', { name: row }), String(row)).toBeTruthy();
    expect(drawer.getByText('Theme')).toBeTruthy();
    expect(drawer.getByText('Text size')).toBeTruthy();
    await user.click(drawer.getByRole('button', { name: /^Messages/ }));
    expect(await screen.findByRole('dialog', { name: /Messages/ })).toBeTruthy();
  });

  // Purpose: Messages has its button in the bar on every other tab, so ≡ has no second one there.
  it('has no Messages row in ≡ on the Pack tab', async () => {
    await setUp();
    const user = await asSam();
    await openTab(user, /Pack/);
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    expect(within(await screen.findByRole('navigation', { name: 'Menu' })).queryByRole('button', { name: /^Messages/ })).toBeNull();
  });

  // Purpose: Your characters is the built page, with every character, until its pop-up is built (#1847).
  it('opens Your characters', async () => {
    await setUp();
    const user = await asSam();
    await menuRow(user, 'Your characters');
    expect(await screen.findByRole('button', { name: '+ Make another character' })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Edit ${P1_CHARACTER}` })).toBeTruthy();
  });

  // Purpose: the GM's view keeps its own rows and has no Edit: the GM edits on the GM's own form.
  it('has today’s rows and no Edit in the GM’s view', async () => {
    await setUp({ points: '1' });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
    await user.click(await screen.findByRole('button', { name: 'Character options' }));
    const more = within(await screen.findByRole('dialog', { name: 'More' }));
    expect(more.getByRole('button', { name: /^Messages/ })).toBeTruthy();
    expect(more.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});

describe('Edit, Skills (99-P28)', () => {
  // Purpose: one skill down and one up are one change in the log, the figures before struck through until Done; the
  // toast's Undo puts both back.
  it('moves points in one change on Done, with Undo', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    expect(edit.getByRole('heading', { name: 'Skills' })).toBeTruthy();
    expect(edit.getByText(/points left/).textContent).toBe('0 points left');
    await user.click(edit.getByRole('button', { name: 'Less points on Climb a mast' }));
    expect(edit.getByText(/point left/).textContent).toBe('1 point left');
    await user.click(edit.getByRole('button', { name: 'More points on Move unheard' }));
    expect(figure('points on Climb a mast')).toBe('was 4-in-6 3-in-6');
    expect(figure('points on Move unheard')).toBe('was 2-in-6 3-in-6');
    expect(figure('points on Hark')).toBe('2-in-6');
    expect(actor().expertise).toEqual({ HK: 1, MU: 1, CM: 3, RW: 1 });
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());
    expect(actor().expertise).toEqual({ HK: 1, MU: 2, CM: 2, RW: 1 });
    expect(lines('character.movePoints')).toHaveLength(1);
    const toast = (await screen.findByText('Expertise: Move unheard 3-in-6, Climb a mast 3-in-6.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(actor().expertise).toEqual({ HK: 1, MU: 1, CM: 3, RW: 1 }));
    // Opened again, it starts from the points as they are now.
    await openEdit(user);
    await waitFor(() => expect(figure('points on Climb a mast')).toBe('4-in-6'));
  });

  // Purpose: a step that can't be taken says why and changes nothing, whatever stops it: no point left, none to take
  // back, the skill at its best with points left over.
  it('says why at each limit', async () => {
    await setUp({ points: '1' });
    actor().expertise = { CM: 4, HK: 2 };
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'More points on Hark' }));
    // The tap after a reason closes it and does nothing else (ButtonTip.tsx).
    const heading = edit.getByRole('heading', { name: 'Skills' });
    expect(await screen.findByText('All 6 points spent: take one back first.')).toBeTruthy();
    await user.click(heading);
    await user.click(edit.getByRole('button', { name: 'Less points on Swim in mail' }));
    expect(await screen.findByText('Swim in mail has no points to take back.')).toBeTruthy();
    await user.click(heading);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'More points on Climb a mast' }));
    expect(await screen.findByText('Climb a mast is at its best: 5-in-6.')).toBeTruthy();
    expect(figure('points on Climb a mast')).toBe('5-in-6');
  });

  // Purpose: ✕ saves nothing, and Done with nothing changed writes nothing.
  it('writes nothing on ✕, or on Done with nothing changed', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'Close' }));
    edit = await openEdit(user);
    expect(figure('points on Hark')).toBe('2-in-6');
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull();
    expect(lines('character.movePoints')).toHaveLength(0);
  });

  // Purpose: points moved on another device meanwhile are never overwritten: Done says so, and the rows show the latest.
  it('says when the points changed elsewhere, and shows the latest', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    actor().expertise = { MU: 2, CM: 3, RW: 1 };
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
    await waitFor(() => expect(figure('points on Move unheard')).toBe('3-in-6'));
    expect(actor().expertise).toEqual({ MU: 2, CM: 3, RW: 1 });
  });

  // Purpose: a class with no points rule has no Skills part: the book opens on Scores.
  it('has no Skills part without a points rule', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    const contents = within(edit.getByRole('navigation', { name: 'Contents' }));
    expect(contents.getAllByRole('button').map((b) => b.textContent)).toEqual(['Scores', 'Hit points', 'Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory']);
    expect(edit.getByRole('heading', { name: 'Scores' })).toBeTruthy();
  });
});

describe('Edit, Scores (99-P29)', () => {
  // Purpose: a changed score is the built request to the GM, the sheet keeps its figure, and the row still says it waits
  // when Edit is opened again; stepped back to the sheet's figure, the request is taken back.
  it('asks the GM for a score, says it waits, and takes it back', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    let edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    expect(edit.queryByText('Waits for the GM')).toBeNull();
    await user.click(edit.getByRole('button', { name: 'More Muscle' }));
    expect(figure('Muscle')).toBe('was 15 16');
    expect(edit.getAllByText('Waits for the GM')).toHaveLength(1);
    expect(edit.queryByText(/points left/)).toBeNull();
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['MUS', 16, 'waiting']]));
    expect((actor().fields as Record<string, unknown>).MUS).toBe(15);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull());

    edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    await waitFor(() => expect(figure('Muscle')).toBe('was 15 16'));
    expect(edit.getAllByText('Waits for the GM')).toHaveLength(1);
    await user.click(edit.getByRole('button', { name: 'Less Muscle' }));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['MUS', 16, 'withdrawn']]));
  });

  // Purpose: one Done saves both parts: the points at once, the score as a request.
  it('saves the points and the score with one Done', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'Scores' }));
    await user.click(edit.getByRole('button', { name: 'Less Wit' }));
    await user.click(edit.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(requests()).toEqual([['WIT', 9, 'waiting']]));
    expect(actor().expertise).toEqual({ MU: 1, CM: 3, RW: 1 });
  });

  // Purpose: when the GM can't be asked, the book stays open with the change on it and says why.
  it('stays open and says why when a request is refused', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'More Muscle' }));
    (actor().fields as Record<string, unknown>).MUS = 16;
    await user.click(edit.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText("That's the figure already.")).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Edit' })).toBeTruthy();
    expect(requests()).toEqual([]);
  });
});

describe('Edit, the parts that open today’s form until #1845', () => {
  // Purpose: a part not built yet opens the form that holds it, and the way back is the character's own tab.
  it('opens today’s form, and comes back to the tab', async () => {
    await setUp();
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Backstory' }));
    const form = within(await screen.findByRole('form', { name: `Edit ${P1_CHARACTER}` }));
    expect(form.getByRole('button', { name: /^Backstory/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: `Back to ${P1_CHARACTER}` })).toBeTruthy();
    await user.click(form.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  });

  // Purpose: a change not saved yet is never lost by leaving for the form: the tap says to save it first.
  it('keeps a change not saved yet, and says to tap Done first', async () => {
    await setUp({ points: '1' });
    const user = await asSam();
    const edit = await openEdit(user);
    await user.click(edit.getByRole('button', { name: 'Less points on Hark' }));
    await user.click(edit.getByRole('button', { name: 'Hit points' }));
    expect(await screen.findByText('Tap Done first, so your changes are kept.')).toBeTruthy();
    expect(figure('points on Hark')).toBe('was 2-in-6 1-in-6');
  });

  // Purpose: before the GM approves a character nothing waits, so Edit is today's form, which saves at once.
  it('is today’s form for a character not approved yet', async () => {
    await setUp({ points: '1' });
    actor().approval = 'pending';
    const user = await asSam();
    await menuRow(user, 'Edit');
    expect(await screen.findByRole('form', { name: `Edit ${P1_CHARACTER}` })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Edit' })).toBeNull();
  });
});
