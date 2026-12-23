// Region on the GM's Scene page (#1742; 97-G67, 97-G68): the tile under Rules, unfolded when it is not on the page, and
// the sheet it opens, turned to a tab.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

/** Region's tile, Rules unfolded. */
export async function regionTile(): Promise<HTMLElement> {
  const tiles = within(await screen.findByRole('group', { name: 'Where to' }));
  if (!screen.queryByRole('group', { name: 'Rules' })) await userEvent.click(tiles.getByRole('button', { name: 'Rules' }));
  return within(screen.getByRole('group', { name: 'Rules' })).getByRole('button', { name: 'Region' });
}

/** Taps Region until its sheet opens (a tap while the pack is still read says so), and turns it to `tab`. */
export async function openRegion(tab: 'Knowledge' | 'Rules' = 'Knowledge'): Promise<HTMLElement> {
  await vi.waitFor(async () => {
    await userEvent.click(await regionTile());
    screen.getByRole('dialog', { name: 'Region' });
  });
  const sheet = screen.getByRole('dialog', { name: 'Region' });
  await userEvent.click(within(sheet).getByRole('button', { name: tab }));
  return sheet;
}
