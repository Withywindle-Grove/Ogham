// Moves a character one place in the marching order through "Edit marching order" (97-P4), as a person with a keyboard or
// a screen reader does, and closes the list. Shared by the tests that need a move and not a drag.
import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

export async function moveInList(user: UserEvent, name: string, way: 'forward' | 'back'): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Edit marching order' }));
  const list = await screen.findByRole('dialog', { name: 'Marching order' });
  await user.click(within(list).getByRole('button', { name: `Move ${name} ${way}` }));
  await user.click(within(list).getByRole('button', { name: 'Close' }));
}
