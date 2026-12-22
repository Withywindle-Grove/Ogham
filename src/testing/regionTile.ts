// The Region tile's two on the GM's Scene page (#1669; 97-G22): Knowledge and Rules, unfolded when they are not on the page.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

export async function regionTile(name: 'Knowledge' | 'Rules'): Promise<HTMLElement> {
  if (!screen.queryByRole('button', { name })) await userEvent.click(await screen.findByRole('button', { name: 'Region' }));
  return screen.getByRole('button', { name });
}
