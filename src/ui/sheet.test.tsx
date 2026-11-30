// @vitest-environment jsdom
// The Sheet (plan m5b-creation-final-drafts A7; "pop-up" means this, ruled 2026-11-06). Where it opens on a tablet
// (centred and fitted, never beside its button: pw-1, loop 6) is tested in popupCentred.test.tsx.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreationLeave } from './creation.tsx';
import { Dialog } from './Dialog.tsx';

afterEach(cleanup);

describe('the Sheet (A7)', () => {
  // Purpose: inside creation every pop-up that isn't Full screen is a sheet; elsewhere it stays the centred card.
  it('is a sheet inside creation and the old card outside it', () => {
    const { unmount } = render(
      <CreationLeave onLeave={() => {}}>
        <Dialog label="Reed Witch" onClose={() => {}}>
          <p>Spells from the marsh.</p>
        </Dialog>
      </CreationLeave>,
    );
    expect(screen.getByRole('dialog', { name: 'Reed Witch' }).classList.contains('dialog--sheet')).toBe(true);
    unmount();
    render(
      <Dialog label="Charges" onClose={() => {}}>
        <p>Roll for it.</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Charges' }).classList.contains('dialog--sheet')).toBe(false);
  });

  // Purpose: a Full screen pop-up stays full screen in creation.
  it('leaves Full screen alone', () => {
    render(
      <CreationLeave onLeave={() => {}}>
        <Dialog label="The shop" full onClose={() => {}}>
          <p>Rows.</p>
        </Dialog>
      </CreationLeave>,
    );
    expect(screen.getByRole('dialog', { name: 'The shop' }).classList.contains('dialog--sheet')).toBe(false);
  });

  // Purpose: ✕ or a tap outside closes the sheet.
  it('closes on ✕ and on a tap outside', async () => {
    const close = vi.fn();
    const user = userEvent.setup();
    render(
      <CreationLeave onLeave={() => {}}>
        <Dialog label="Reed Witch" onClose={close}>
          <p>Spells.</p>
        </Dialog>
      </CreationLeave>,
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.pointer({ keys: '[MouseLeft]', target: document.querySelector('.dialog__backdrop--sheet')! });
    expect(close).toHaveBeenCalledTimes(2);
  });
});
