// @vitest-environment jsdom
// The full-screen panel and its first row (#2506). Purposes, in plain words:
//   A page can put its buttons in the panel's first row, before the ✕; a page that puts none there keeps the older row.
//   The row is the page's also while it has nothing to put there (Messages while it loads, #2507).
//   In both, the ✕, Escape and a long drag from the top close the panel, and focus moves into it on opening.
//   A finger that starts on a button in the row never drags the panel; one that starts on words in it does.
//   Tab goes through the row's buttons and stays inside the panel.
//   A pop-up open over the panel has both keys to itself: Tab goes round the pop-up, Escape closes it alone, and then the
//   focus is back on its opener and the keys are the panel's again (#2566).
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../ui/Dialog.tsx';
import { LogPanel, PanelFirstRow } from './LogPanel.tsx';

afterEach(cleanup);

function open(filled: boolean) {
  const onClose = vi.fn();
  render(
    <LogPanel label="Ledger" onClose={onClose}>
      {filled && (
        <PanelFirstRow>
          <button type="button">Write a line</button>
          <h2>The ferry</h2>
        </PanelFirstRow>
      )}
      <button type="button">A line of the page</button>
    </LogPanel>,
  );
  return onClose;
}

const drag = (from: HTMLElement) => {
  fireEvent.pointerDown(from, { clientY: 20, pointerId: 1 });
  fireEvent.pointerMove(from, { clientY: 200, pointerId: 1 });
  fireEvent.pointerUp(from, { clientY: 200, pointerId: 1 });
};

describe.each([
  { page: 'a page that fills the row', filled: true },
  { page: 'a page that does not', filled: false },
])('the panel with $page', ({ filled }) => {
  it('takes the focus and has its name', () => {
    open(filled);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Ledger' }));
  });

  it('closes by the ✕, by Escape and by a long drag from its top', async () => {
    const onClose = open(filled);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    drag(screen.getByTestId('log-sheet-handle'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('stays open when the drag starts on the page itself', () => {
    const onClose = open(filled);
    drag(document.querySelector<HTMLElement>('.log-panel__body')!);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('the first row', () => {
  it('holds what the page puts there, before the ✕, and nothing where the page puts nothing', () => {
    open(true);
    const top = screen.getByTestId('log-sheet-handle');
    expect([...top.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Write a line', 'Close']);
    cleanup();
    open(false);
    expect(document.querySelector('.log-panel__first')?.childElementCount).toBe(0);
  });

  it("is the page's also with nothing in it, until the page leaves", () => {
    const page = (row: boolean) => (
      <LogPanel label="Ledger" onClose={() => undefined}>
        {row && <PanelFirstRow />}
      </LogPanel>
    );
    const { rerender } = render(page(true));
    const panel = screen.getByRole('dialog', { name: 'Ledger' });
    expect(panel.classList.contains('log-panel--row')).toBe(true);
    rerender(page(false));
    expect(panel.classList.contains('log-panel--row')).toBe(false);
  });

  it('is dragged by its words, never by a button in it', () => {
    const onClose = open(true);
    drag(screen.getByRole('button', { name: 'Write a line' }));
    expect(onClose).not.toHaveBeenCalled();
    drag(screen.getByRole('heading', { name: 'The ferry' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is first in the order of Tab, which stays inside the panel', async () => {
    open(true);
    const names = [];
    for (let i = 0; i < 4; i++) {
      await userEvent.tab();
      names.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent);
    }
    expect(names).toEqual(['Write a line', 'Close', 'A line of the page', 'Write a line']);
  });
});

/** A page with a button that opens a pop-up of two buttons over the panel; `opened`: it is open from the start. */
function PageWithPopUp({ opened = false }: { opened?: boolean }) {
  const [up, setUp] = useState(opened);
  return (
    <>
      <button type="button" onClick={() => setUp(true)}>
        Open the list
      </button>
      {up && (
        // flushSync: gone at once, as in a browser, where React draws between two listeners of one key.
        <Dialog label="Boats" onClose={() => flushSync(() => setUp(false))}>
          <button type="button">The ferry</button>
          <button type="button">The punt</button>
        </Dialog>
      )}
    </>
  );
}

describe('a pop-up over the panel (#2566)', () => {
  function openPage(opened: boolean) {
    const onClose = vi.fn();
    render(
      <LogPanel label="Ledger" onClose={onClose}>
        <PageWithPopUp opened={opened} />
      </LogPanel>,
    );
    return onClose;
  }

  it.each([
    ['Tab', false],
    ['Shift and Tab', true],
  ])('keeps the focus in it with %s', async (_keys, shift) => {
    openPage(false);
    await userEvent.click(screen.getByRole('button', { name: 'Open the list' }));
    const popUp = screen.getByRole('dialog', { name: 'Boats' });
    const seen = new Set<Element | null>();
    for (let i = 0; i < 4; i++) {
      await userEvent.tab({ shift });
      expect(popUp.contains(document.activeElement)).toBe(true);
      seen.add(document.activeElement);
    }
    // Its ✕ and its two buttons.
    expect(seen.size).toBe(3);
  });

  // A pop-up that is open as the panel opens hears Escape first, and is off the page before the panel hears it.
  it.each([
    ['opened by a tap', false],
    ['open as the panel opens', true],
  ])('closes alone on Escape, and the panel on the next: %s', async (_how, opened) => {
    const onClose = openPage(opened);
    if (!opened) await userEvent.click(screen.getByRole('button', { name: 'Open the list' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Boats' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives the focus back to its opener, and Tab goes round the panel again', async () => {
    openPage(false);
    const opener = screen.getByRole('button', { name: 'Open the list' });
    await userEvent.click(opener);
    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(opener);
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
  });
});
