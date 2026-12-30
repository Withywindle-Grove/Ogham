// @vitest-environment jsdom
// The full-screen panel and its first row (#2506). Purposes, in plain words:
//   A page can put its buttons in the panel's first row, before the ✕; a page that puts none there keeps the older row.
//   The row is the page's also while it has nothing to put there (Messages while it loads, #2507).
//   In both, the ✕, Escape and a long drag from the top close the panel, and focus moves into it on opening.
//   A finger that starts on a button in the row never drags the panel; one that starts on words in it does.
//   Tab goes through the row's buttons and stays inside the panel.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
