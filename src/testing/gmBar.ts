// The GM's Menu bar as a unit test reaches it (#1169; mpd-1, mpd-7): jsdom has no media queries, so a unit test is a
// tablet, where the campaign's name is in the bar's middle (a tap that renames it, unless the campaign is retired) and
// there is no heading row.
import { screen, waitFor } from '@testing-library/react';

/** The campaign's name in the GM's Menu bar, once it reads `name`. */
export async function findCampaignTitle(name: string): Promise<HTMLElement> {
  return waitFor(() => {
    const title = [...document.querySelectorAll<HTMLElement>('.top-row--menu-bar .top-row__title')].find((el) => el.textContent === name);
    if (!title) throw new Error(`The Menu bar does not name "${name}"`);
    return title;
  });
}

/** The bar's rename tap (mpd-7): "Rename <campaign> and change its sigil". */
export const findRenameTap = (name: string) => screen.findByRole('button', { name: `Rename ${name} and change its sigil` });
