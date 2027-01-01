// The tests' reads of the pop-up from the button (page 92 part 2, ⚑ 10, 92-8): its reason is the bold line of a status,
// and it stays until the next tap. On a button that tap also acts (#2755), but the button that opened it does not open the
// same words again in that tap, so a test that waits for them again closes them with Escape first.
import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** The pop-up from the button that says `text` (its bold reason), once it shows. */
export async function tipSays(text: string | RegExp): Promise<HTMLElement> {
  return screen.findByText(text, { selector: '[role="status"] > strong' });
}

/** Closes the pop-up from the button with Escape, so the next tap on its own button can open it again. */
export async function closeTip(user: UserEvent): Promise<void> {
  await user.keyboard('{Escape}');
}
