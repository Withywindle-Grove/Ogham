// @vitest-environment jsdom
// A tab that hides (SB-5, #883; the review of PR 906, findings 3 and 4, and its nit on the held value). Invented names
// only. What it checks, in plain words:
//   1. A pop-up whose ✕ is not "leave" (a run's ✕ skips a step) leaves through its own way out when its tab hides, as
//      Escape and a tap outside do, never through ✕.
//   2. The toast keeps clear of Add item when Add item comes into view by a tab change (a `hidden` flips; no node is
//      added).
//   3. A value held while hidden draws once when it moves while shown; hidden, it holds; shown again, it moves on.
//   4. A part's own fold left open on a tab ("N more" on the sheet's spells) is folded again when the tab shows again, as
//      when a tab change unmounted the tab.
//   5. A remembered value that decides what a part shows (the Pack's load tier, for its "is now" toast) starts again
//      when the tab shows, so a change made on another tab shows no "is now" on return, as when a tab change
//      unmounted the tab (the delta review of PR 906, finding 1).
//   6. Back on the tab with nothing changed meanwhile, that remembered value is read again, so the next real change
//      shows its "is now" (the review of the first fix round, finding 1: off the store, the GM's own character).
//   7. A part knows how many times its tab has shown again (0 outside a kept tab), so a part off the store reads again
//      on each showing and seeds what it remembers only from that read (the review of PR 906's second fix round,
//      finding 1; the Pack's own check is in src/app/keptTabMemory.test.tsx, purpose 4).
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MagicRow } from '../modules/characters/magic.ts';
import { Dialog } from './Dialog.tsx';
import { MAGIC_FOLD, MagicBlock } from './MagicBlock.tsx';
import { TabShown, useHeldWhileHidden, useTabRef, useTabShowings } from './tabShown.ts';
import { ToastHost, useToast } from './ToastHost.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a tab that hides', () => {
  // Purpose 1.
  it('leaves a pop-up through its own way out, never through a ✕ that is not "leave"', () => {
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
  it('keeps the toast clear of Add item when a tab change shows it', async () => {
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
  it('draws once when a held value moves while shown; holds while hidden; moves on when shown again', () => {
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
  it('folds the sheet’s spells’ "N more" again when its tab hides and shows', async () => {
    const rows = Array.from({ length: MAGIC_FOLD + 1 }, (_, i) => ({ key: `s${i}`, name: `Mire lamp ${i}`, facts: '', times: 1, given: false, choice: {} as MagicRow['choice'], keys: [] }));
    const at = (shown: boolean) => (
      <TabShown.Provider value={shown}>
        <MagicBlock magic={{ kind: null, perDay: [], tabs: [{ id: 'book', title: 'Spell book', rows, empty: '' }] }} onOpen={vi.fn()} />
      </TabShown.Provider>
    );
    const view = render(at(true));
    await userEvent.setup().click(screen.getByRole('button', { name: '1 more' }));
    expect(screen.queryByRole('button', { name: '1 more' })).toBeNull();
    view.rerender(at(false));
    view.rerender(at(true));
    expect(screen.getByRole('button', { name: '1 more' })).toBeTruthy();
  });

  // Purpose 5.
  it('starts the load tier it last saw again when its tab shows, so a change made elsewhere shows no "is now"', () => {
    // The Pack's pattern (PackScreen.tsx): a tier read while its tab is hidden is held, and shows on return.
    function Tier({ tier }: { tier: string }) {
      const shownTier = useHeldWhileHidden(tier);
      const lastTierRef = useTabRef<string | null>(null);
      const [toast, setToast] = useState<string | null>(null);
      useEffect(() => {
        const was = lastTierRef.current;
        lastTierRef.current = shownTier;
        if (was !== null && was !== shownTier) setToast(`Wren is now ${shownTier}`);
      }, [shownTier, lastTierRef]);
      return <p data-testid="toast">{toast ?? ''}</p>;
    }
    const at = (shown: boolean, tier: string) => (
      <TabShown.Provider value={shown}>
        <Tier tier={tier} />
      </TabShown.Provider>
    );
    const view = render(at(true, 'Light'));
    // Shown, a change of tier says so.
    view.rerender(at(true, 'Laden'));
    expect(screen.getByTestId('toast').textContent).toBe('Wren is now Laden');
    view.unmount();
    // Hidden, the tier changes on another tab; shown again, nothing says "is now".
    const quiet = render(at(true, 'Light'));
    quiet.rerender(at(false, 'Light'));
    quiet.rerender(at(false, 'Burdened'));
    quiet.rerender(at(true, 'Burdened'));
    expect(screen.getByTestId('toast').textContent).toBe('');
  });

  // Purpose 6.
  it('reads the load tier again when its tab shows unchanged, so the next real change shows "is now"', () => {
    // The Pack's pattern again (PackScreen.tsx): the remembered tier is in the effect's deps, as the lint asks.
    function Tier({ tier }: { tier: string }) {
      const shownTier = useHeldWhileHidden(tier);
      const lastTierRef = useTabRef<string | null>(null);
      const [toast, setToast] = useState<string | null>(null);
      useEffect(() => {
        const was = lastTierRef.current;
        lastTierRef.current = shownTier;
        if (was !== null && was !== shownTier) setToast(`Wren is now ${shownTier}`);
      }, [shownTier, lastTierRef]);
      return <p data-testid="toast">{toast ?? ''}</p>;
    }
    const at = (shown: boolean, tier: string) => (
      <TabShown.Provider value={shown}>
        <Tier tier={tier} />
      </TabShown.Provider>
    );
    const view = render(at(true, 'Light'));
    view.rerender(at(false, 'Light'));
    view.rerender(at(true, 'Light'));
    expect(screen.getByTestId('toast').textContent).toBe('');
    // Shown again, the tier changes on this tab: it says so.
    view.rerender(at(true, 'Laden'));
    expect(screen.getByTestId('toast').textContent).toBe('Wren is now Laden');
  });

  // Purpose 7.
  it('counts each time its tab shows again, and stays at 0 outside a kept tab', () => {
    function Count() {
      return <p data-testid="showings">{useTabShowings()}</p>;
    }
    const at = (shown: boolean) => (
      <TabShown.Provider value={shown}>
        <Count />
      </TabShown.Provider>
    );
    const view = render(at(true));
    expect(screen.getByTestId('showings').textContent).toBe('0');
    view.rerender(at(false));
    expect(screen.getByTestId('showings').textContent).toBe('0');
    view.rerender(at(true));
    view.rerender(at(true));
    expect(screen.getByTestId('showings').textContent).toBe('1');
    view.rerender(at(false));
    view.rerender(at(true));
    expect(screen.getByTestId('showings').textContent).toBe('2');
    view.unmount();
    render(<Count />);
    expect(screen.getByTestId('showings').textContent).toBe('0');
  });
});
