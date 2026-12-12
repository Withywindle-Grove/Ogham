// @vitest-environment jsdom
// "This tab is shown" (SB-5, #883; ui/tabShown.ts) on the Dialog. Invented names only. The log's version and the store
// hook (purposes 2 and 3) are in src/app/tabShownReads.test.tsx, because they import src/app (cs-11). What it checks,
// in plain words:
//   1. A Dialog outside a kept tab stays open as before; in a tab that hides, it closes through its own onClose, and
//      leaves the same state as a close by ✕.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog.tsx';
import { TabShown } from './tabShown.ts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A row that opens a sheet, as a tab's parts do; the sheet's state is the row's own. */
function Row() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Coil of reed rope
      </button>
      <p>{open ? 'sheet open' : 'sheet closed'}</p>
      {open && (
        <Dialog label="Coil of reed rope" onClose={() => setOpen(false)}>
          <p>Fifty feet, a little damp.</p>
        </Dialog>
      )}
    </>
  );
}

describe('a Dialog and the tab it was opened on (SB-5)', () => {
  // Purpose 1, outside a kept tab.
  it('stays open outside a kept tab, as before', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Row />);
    await user.click(screen.getByRole('button', { name: 'Coil of reed rope' }));
    rerender(<Row />);
    expect(screen.getByRole('dialog', { name: 'Coil of reed rope' })).toBeTruthy();
    expect(screen.getByText('sheet open')).toBeTruthy();
  });

  // Purpose 1, in a tab that hides.
  it('closes through its own onClose when its tab hides, leaving the state a close by ✕ leaves', async () => {
    const user = userEvent.setup();
    const tab = (shown: boolean) => (
      <TabShown.Provider value={shown}>
        <Row />
      </TabShown.Provider>
    );
    // Closed by ✕.
    const { rerender } = render(tab(true));
    await user.click(screen.getByRole('button', { name: 'Coil of reed rope' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const byClose = screen.getByText(/^sheet /).textContent;
    // Closed by the tab hiding.
    await user.click(screen.getByRole('button', { name: 'Coil of reed rope' }));
    expect(screen.getByRole('dialog', { name: 'Coil of reed rope' })).toBeTruthy();
    rerender(tab(false));
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
    expect(screen.getByText(/^sheet /).textContent).toBe(byClose);
    // Shown again, it is still closed.
    rerender(tab(true));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
