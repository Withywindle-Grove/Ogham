// The GM's Menu bar as a unit test reaches it (#1169; mpd-1, mpd-7): jsdom has no media queries, so a unit test is a
// tablet, where the campaign's name is in the bar's middle (a tap that renames it, unless the campaign is retired) and
// there is no heading row. The Scene's bar holds the session and the date instead (SB2, #1670), so a test on the Scene
// goes to Players first, where the name is.
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openTab } from './playerTabs.ts';

const titles = () => [...document.querySelectorAll<HTMLElement>('.top-row--menu-bar .top-row__title')];

/** The campaign is open on the Scene: its ⋯ menu is there. */
export const findScene = () => screen.findByRole('button', { name: 'Time options' });

/** On the Scene, goes to Players; on any other section, stays. */
async function whereNameIs(): Promise<void> {
  await waitFor(() => {
    if (titles().length === 0 && !screen.queryByRole('button', { name: 'Time options' })) throw new Error('No campaign is open');
  });
  if (titles().length === 0) await openTab(userEvent.setup(), /^Players/);
}

/** The campaign's name in the GM's Menu bar, once it reads `name` (off the Scene). */
export async function findCampaignTitle(name: string): Promise<HTMLElement> {
  await whereNameIs();
  return waitFor(() => {
    const title = titles().find((el) => el.textContent === name);
    if (!title) throw new Error(`The Menu bar does not name "${name}"`);
    return title;
  });
}

/** The bar's rename tap (mpd-7): "Rename <campaign> and change its sigil" (off the Scene). */
export async function findRenameTap(name: string): Promise<HTMLElement> {
  await whereNameIs();
  return screen.findByRole('button', { name: `Rename ${name} and change its sigil` });
}
