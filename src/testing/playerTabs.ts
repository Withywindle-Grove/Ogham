// The player's tabs and the campaign's menu, as a test reaches them on any width (#1168, mpd-1, mpd-2): on a phone
// (and a phone on its side) the tab row, "Main"; on a tablet and a PC (the Menu bar; jsdom has no media queries, so a
// unit test is a tablet) the ≡ drawer's Sections rows. The drawer closes itself once a row is tapped.
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

type User = Pick<UserEvent, 'click'>;

/** The tab row: the player's "Main", or the GM's "Campaign sections" (its tabs move to the drawer with #1169). */
const ROW = /^(Main|Campaign sections)$/;

/** A tab's name as a pattern: "Pack" matches "Pack" and "Pack, 1 new" (what waits on it, kept in words). */
const tabName = (name: string | RegExp) => (typeof name === 'string' ? new RegExp(`^${name}(,|$)`) : name);

/** The Menu bar's ≡, or null where the screen has none (a phone, a sub-screen). */
export function barMenu(): HTMLElement | null {
  const bar = document.querySelector<HTMLElement>('.top-row--menu-bar');
  return bar ? within(bar).queryByRole('button', { name: 'Menu' }) : null;
}

/** Waits for the screen's tabs: the tab row "Main", or the Menu bar's ≡ once it holds the tabs. */
async function tabsReady(): Promise<'row' | 'bar'> {
  return waitFor(() => {
    if (screen.queryByRole('navigation', { name: ROW })) return 'row' as const;
    // The Menu bar is drawn only once the screen has opened, with its tabs (while it opens the top row is the standard one).
    if (barMenu()) return 'bar' as const;
    throw new Error('Neither the tab row "Main" nor the Menu bar with its sections is on screen');
  });
}

/** Opens the drawer from ≡ and gives its Sections group. */
export async function openSections(user: User) {
  await user.click(barMenu()!);
  const drawer = screen.getAllByRole('dialog').at(-1)!;
  return within(await within(drawer).findByRole('region', { name: 'Sections' }));
}

/**
 * The tab to tap, by its name. On the tab row: its button. On the Menu bar: opens the drawer and gives its row; a tap
 * on the row closes the drawer.
 */
export async function findTab(user: User, name: string | RegExp): Promise<HTMLElement> {
  if ((await tabsReady()) === 'row') return within(screen.getByRole('navigation', { name: ROW })).findByRole('button', { name: tabName(name) });
  return (await openSections(user)).findByRole('button', { name: tabName(name) });
}

/** Taps the tab named `name` (see `findTab`). */
export async function openTab(user: User, name: string | RegExp): Promise<void> {
  await user.click(await findTab(user, name));
}

/** The tab now shown: the row's current tab, or (on the Menu bar) the drawer's current row, the drawer closed again. */
export async function currentTab(user: User): Promise<string> {
  if ((await tabsReady()) === 'row') {
    const nav = screen.getByRole('navigation', { name: ROW });
    return nav.querySelector('[aria-current="page"]')?.textContent ?? '';
  }
  const sections = await openSections(user);
  const words = sections.getAllByRole('button').find((b) => b.getAttribute('aria-current') === 'page')?.textContent ?? '';
  await user.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Close' }));
  return words;
}

/** Opens the log: the bar's Log on a phone, the drawer's Log row on the Menu bar. */
export async function openLog(user: User): Promise<void> {
  if ((await tabsReady()) === 'row') return user.click(screen.getByRole('button', { name: 'Log' }));
  await user.click((await openSections(user)).getByRole('button', { name: 'Log' }));
}

/** Opens the campaign's menu: ≡'s drawer where the screen has one, else its ⋯. The Player tab has both (#1844). */
export async function openCampaignMenu(user: User): Promise<void> {
  const [first] = await screen.findAllByRole('button', { name: /^(Menu|Character options)$/ });
  await user.click(screen.queryByRole('button', { name: 'Menu' }) ?? first!);
}

/** Opens the campaign's menu and taps its item `name`. */
export async function openMenuItem(user: User, name: string | RegExp): Promise<void> {
  await openCampaignMenu(user);
  const opened = screen.getAllByRole('dialog').at(-1)!;
  await user.click(await within(opened).findByRole('button', { name }));
}
