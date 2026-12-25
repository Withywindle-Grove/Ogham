// @vitest-environment jsdom
// Where a part's refusal is said from (refusal.tsx; page 92 part 2, 92-8). In plain words: a button that stays holds its
// reason beside it; an item of the ⋯ leaves with its menu, so its reason is the centred pop-up, and stays to be read.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { MoreMenu } from '../ui/MoreMenu.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { usePartRefusal } from './refusal.tsx';

afterEach(cleanup);

const WHY = 'The fen is flooded. Wait for the tide.';

function Part() {
  const refusal = usePartRefusal();
  return (
    <section onClickCapture={refusal.heard}>
      <button type="button" onClick={() => refusal.refuse(WHY)}>
        Set out
      </button>
      <MoreMenu label="Fen options">
        <button type="button" onClick={() => refusal.refuse(WHY)}>
          Cross the fen
        </button>
      </MoreMenu>
      {refusal.sheet}
    </section>
  );
}
const open = () => {
  render(
    <ToastHost>
      <Part />
    </ToastHost>,
  );
  return userEvent.setup();
};

describe('where a refusal is said from', () => {
  // Purpose (#1805): the page often changes as the menu closes. The reason of the item tapped in it is still there after.
  it('stays when a ⋯ item is refused and the page changes at once', async () => {
    const user = open();
    await user.click(screen.getByRole('button', { name: 'Fen options' }));
    await user.click(screen.getByRole('button', { name: 'Cross the fen' }));
    document.body.append(document.createElement('hr'));
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.getByRole('dialog', { name: WHY })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cross the fen' })).toBeNull();
  });

  // Purpose: a button that stays on the page has its reason beside it, with no centred pop-up over the page.
  it('is beside a button that stays', async () => {
    const user = open();
    await user.click(screen.getByRole('button', { name: 'Set out' }));
    await waitFor(() => expect(screen.getByText(WHY)).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: WHY })).toBeNull();
  });
});
