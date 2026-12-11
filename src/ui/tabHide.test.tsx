// @vitest-environment jsdom
// A tab that hides (SB-5, #883; the review of PR 906, findings 3 and 4, and its nit on the held value). Invented names
// only. What it checks, in plain words:
//   1. A pop-up whose ✕ is not "leave" (a run's ✕ skips a step) leaves through its own way out when its tab hides, as
//      Escape and a tap outside do, never through ✕.
//   2. The toast keeps clear of Add item when Add item comes into view by a tab change (a `hidden` flips; no node is
//      added).
//   3. A value held while hidden draws once when it moves while shown; hidden, it holds; shown again, it moves on.
//   4. A part's own fold left open on a tab ("N more" on a spell level) is folded again when the tab shows again, as
//      when a tab change unmounted the tab.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog.tsx';
import { SpellLevel, type ReadySpellRow } from './parts.tsx';
import { TabShown, useHeldWhileHidden } from './tabShown.ts';
import { ToastHost, useToast } from './ToastHost.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a tab that hides', () => {
  // Purpose 1.
  it.fails('leaves a pop-up through its own way out, never through a ✕ that is not "leave"', () => {
    const close = vi.fn();
    const leave = vi.fn();
    const at = (shown: boolean) => (
      <TabShown.Provider value={shown}>
        <Dialog label="Bog lurker, step 2" onClose={close} onLeave={leave}>
          <p>The lurker waits in the reeds.</p>
        </Dialog>
      </TabShown.Provider>
    );
    const view = render(at(true));
    view.rerender(at(false));
    expect(leave).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  // Purpose 2.
  it.fails('keeps the toast clear of Add item when a tab change shows it', async () => {
    const toastBox = { top: 700, bottom: 760, left: 0, right: 400, height: 60, width: 400, x: 0, y: 700 };
    const addBox = { top: 720, bottom: 764, left: 10, right: 200, height: 44, width: 190, x: 10, y: 720 };
    const none = { top: 0, bottom: 0, left: 0, right: 0, height: 0, width: 0, x: 0, y: 0 };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('[data-toast-clear]')) return (this.closest('[hidden]') ? none : addBox) as DOMRect;
      if (this.parentElement?.classList.contains('toast-host')) return toastBox as DOMRect;
      return none as DOMRect;
    });
    function Shows({ children }: { children: ReactNode }) {
      const show = useToast();
      useEffect(() => show({ text: 'Dropped 3 torches' }), [show]);
      return children;
    }
    const { container } = render(
      <ToastHost>
        <Shows>
          <div data-testid="pack" hidden>
            <button type="button" data-toast-clear>
              Add item
            </button>
          </div>
        </Shows>
      </ToastHost>,
    );
    const host = await vi.waitFor(() => {
      const found = container.querySelector('.toast-host');
      if (!found) throw new Error('no toast yet');
      return found;
    });
    expect(host.classList.contains('toast-host--clear')).toBe(false);
    // The tab change: the Pack shows; nothing is added to the page.
    await act(async () => {
      screen.getByTestId('pack').removeAttribute('hidden');
      await Promise.resolve();
    });
    expect(host.classList.contains('toast-host--clear')).toBe(true);
  });

  // Purpose 3.
  it.fails('draws once when a held value moves while shown; holds while hidden; moves on when shown again', () => {
    let draws = 0;
    function Held({ value }: { value: number }) {
      draws += 1;
      return <p data-testid="held">{useHeldWhileHidden(value)}</p>;
    }
    const at = (shown: boolean, value: number) => (
      <TabShown.Provider value={shown}>
        <Held value={value} />
      </TabShown.Provider>
    );
    const view = render(at(true, 1));
    draws = 0;
    view.rerender(at(true, 2));
    expect(draws).toBe(1);
    expect(screen.getByTestId('held').textContent).toBe('2');
    view.rerender(at(false, 2));
    view.rerender(at(false, 3));
    expect(screen.getByTestId('held').textContent).toBe('2');
    view.rerender(at(true, 3));
    expect(screen.getByTestId('held').textContent).toBe('3');
  });

  // Purpose 4.
  it.fails('folds a spell level’s "N more" again when its tab hides and shows', async () => {
    const row = (key: string, name: string): ReadySpellRow => ({ key, name, times: 1, left: 1 });
    const spells = [row('a', 'Mire lamp'), row('b', 'Reed ward')];
    const at = (shown: boolean) => (
      <TabShown.Provider value={shown}>
        <SpellLevel level={1} slots={2} fold={1} spells={spells} onOpen={vi.fn()} onCast={vi.fn()} />
      </TabShown.Provider>
    );
    const view = render(at(true));
    await userEvent.setup().click(screen.getByRole('button', { name: '1 more' }));
    expect(screen.queryByRole('button', { name: '1 more' })).toBeNull();
    view.rerender(at(false));
    view.rerender(at(true));
    expect(screen.getByRole('button', { name: '1 more' })).toBeTruthy();
  });
});
