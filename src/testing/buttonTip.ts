// The tests' reads of the pop-up from the button (page 92 part 2, ⚑ 10, 92-8): its reason is the bold line of a status,
// and it stays until the next tap, which closes it and does nothing else; a test that taps on after it closes it with
// Escape first, so its next tap acts.
import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** The pop-up from the button that says `text` (its bold reason), once it shows. */
export async function tipSays(text: string | RegExp): Promise<HTMLElement> {
  return screen.findByText(text, { selector: '[role="status"] > strong' });
}

/** Closes the pop-up from the button with Escape, so the next tap acts. */
export async function closeTip(user: UserEvent): Promise<void> {
  await user.keyboard('{Escape}');
}
