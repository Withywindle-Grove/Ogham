// @vitest-environment jsdom
// A11 (ruled 2026-10-25): messages are pop-ups, not boxes in the page. A screen's error shows as an error toast
// (announced at once), a confirmation as a plain one; neither leaves anything in the page itself.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toastSeconds } from './parts.tsx';
import { BookToasts, ErrorToast, NoticeToast, SAVED_DELAY_MS, ToastHost, useSavedToast, useToast } from './ToastHost.tsx';

afterEach(cleanup);

describe('message toasts', () => {
  it('an error shows as an alert toast above the page, and the page itself holds nothing', () => {
    render(
      <ToastHost>
        <main>
          <ErrorToast message="That name is taken." />
        </main>
      </ToastHost>,
    );
    const toast = screen.getByRole('alert');
    // A screen reader hears "Problem" first, then the words (tr-13).
    expect(toast.textContent).toBe('Problem: That name is taken.');
    expect(toast.closest('main')).toBeNull();
  });

  it('a confirmation shows as a polite toast; no message shows nothing', () => {
    const { rerender } = render(
      <ToastHost>
        <NoticeToast message={null} />
      </ToastHost>,
    );
    expect(screen.queryByRole('status')).toBeNull();
    rerender(
      <ToastHost>
        <NoticeToast message="Moved Oath." />
      </ToastHost>,
    );
    expect(screen.getByRole('status').textContent).toBe('Moved Oath.');
  });
});

// Ruled 2026-10-26 (amends B23): settings screens say "Saved" once, about 1.5 seconds after the last change.
function Settings({ onReady }: { onReady: (saved: () => void) => void }) {
  onReady(useSavedToast());
  return null;
}

describe('the delayed Saved toast', () => {
  afterEach(() => vi.useRealTimers());

  it('a run of changes gets one "Saved", 1.5 seconds after the last one', () => {
    vi.useFakeTimers();
    let saved = () => undefined as void;
    render(
      <ToastHost>
        <Settings onReady={(s) => (saved = s)} />
      </ToastHost>,
    );
    act(() => saved());
    act(() => vi.advanceTimersByTime(SAVED_DELAY_MS - 500));
    act(() => saved());
    act(() => vi.advanceTimersByTime(SAVED_DELAY_MS - 1));
    expect(screen.queryByRole('status')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('Saved');
  });

  it('leaving the screen before then still says "Saved"', () => {
    vi.useFakeTimers();
    let saved = () => undefined as void;
    const { rerender } = render(
      <ToastHost>
        <Settings onReady={(s) => (saved = s)} />
      </ToastHost>,
    );
    act(() => saved());
    rerender(<ToastHost>{null}</ToastHost>);
    expect(screen.getByRole('status').textContent).toBe('Saved');
  });
});

describe('how long a toast lasts', () => {
  afterEach(() => vi.useRealTimers());

  // Purpose: a toast is app-wide 3 seconds (page 92 part 2, ⚑ 8, 2026-12-17; was 5, tr-2): still there at 2.9, gone at 3.
  it('is still there at 2.9 seconds and gone at 3', () => {
    vi.useFakeTimers();
    render(
      <ToastHost>
        <NoticeToast message="Moved Oath." />
      </ToastHost>,
    );
    act(() => vi.advanceTimersByTime(2900));
    expect(screen.getByRole('status').textContent).toBe('Moved Oath.');
    act(() => vi.advanceTimersByTime(100));
    expect(screen.queryByRole('status')).toBeNull();
  });
});

// Page 92 part 2, ⚑ 9 (2026-12-17): any tap elsewhere, or a swipe on it, closes the toast; it has no close button.
describe('how a toast closes early', () => {
  let undone = 0;
  let tapped = 0;
  function Page() {
    const show = useToast();
    useEffect(() => show({ text: 'Dropped 3 torches', onUndo: () => (undone += 1) }), [show]);
    return (
      <button type="button" onClick={() => (tapped += 1)}>
        Rope, 50 ft
      </button>
    );
  }
  const toast = () => document.querySelector('.toast') as HTMLElement | null;
  const start = () => {
    undone = 0;
    tapped = 0;
    render(
      <ToastHost>
        <Page />
      </ToastHost>,
    );
  };

  // Purpose: a tap anywhere outside the toast closes it at once, and that tap still does what it does.
  it('closes at a tap elsewhere, and the tap still acts', async () => {
    start();
    await userEvent.click(screen.getByRole('button', { name: 'Rope, 50 ft' }));
    expect(toast()).toBeNull();
    expect(tapped).toBe(1);
  });

  // Purpose: a tap on the toast's own words or on its Undo is not a tap elsewhere: the words keep it, Undo runs once.
  it('stays at a tap on its words, and its Undo runs', async () => {
    start();
    await userEvent.click(toast()!.querySelector('.toast__text')!);
    expect(toast()).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undone).toBe(1);
    expect(toast()).toBeNull();
  });

  // Purpose: a swipe on the toast (a press moved a tap's width or more, any way) closes it; a smaller move is still a
  // hold, so a finger that trembles keeps it.
  it('closes at a swipe on it, and not at a small move', () => {
    start();
    const words = toast()!.querySelector('.toast__text')!;
    fireEvent.pointerDown(words, { pointerType: 'touch', clientX: 100, clientY: 20 });
    fireEvent.pointerMove(words, { pointerType: 'touch', clientX: 120, clientY: 24 });
    expect(toast()).not.toBeNull();
    fireEvent.pointerMove(words, { pointerType: 'touch', clientX: 180, clientY: 24 });
    expect(toast()).toBeNull();
    expect(undone).toBe(0);
  });
});

// tr-2, tr-7, tr-15, tr-22 (plan dec-17 T1): the hold. While a mouse pointer is over the toast, a finger is down on its
// body, or focus is inside it, the timer stops; when the last of those ends it goes on with the time it had left.
describe('a held toast', () => {
  afterEach(() => vi.useRealTimers());

  let undone = 0;
  function Shows({ text = 'Dropped 3 torches', error = false }: { text?: string; error?: boolean }) {
    const show = useToast();
    useEffect(() => show({ text, error, onUndo: () => (undone += 1) }), [show, text, error]);
    return null;
  }
  const toast = () => document.querySelector('.toast') as HTMLElement;
  const words = () => toast().querySelector('.toast__text') as HTMLElement;
  // act runs a plain callback at once; what it gives back is not waited on.
  const at = (ms: number) => {
    void act(() => vi.advanceTimersByTime(ms));
  };
  const focusUndo = (on: boolean) => {
    const undo = screen.getByRole('button', { name: 'Undo' });
    void act(() => (on ? undo.focus() : undo.blur()));
  };
  const start = (props: { text?: string; error?: boolean } = {}) => {
    vi.useFakeTimers();
    undone = 0;
    return render(
      <ToastHost>
        <Shows {...props} />
      </ToastHost>,
    );
  };

  // Purpose: a pointer over the toast holds it as long as it stays; moved away, the toast goes after the 2 seconds it
  // had left, not a fresh 3.
  it('waits under a pointer and goes on with the time left', () => {
    start();
    at(1000);
    fireEvent.pointerOver(toast(), { pointerType: 'mouse' });
    at(18000);
    expect(toast()).not.toBeNull();
    fireEvent.pointerOut(toast(), { pointerType: 'mouse' });
    at(1900);
    expect(toast()).not.toBeNull();
    at(100);
    expect(toast()).toBeNull();
  });

  // Purpose: focus on Undo holds the toast; focus leaving lets it go on with the time left.
  it('waits while focus is on its Undo', () => {
    start();
    at(1000);
    focusUndo(true);
    at(18000);
    expect(toast()).not.toBeNull();
    focusUndo(false);
    at(1900);
    expect(toast()).not.toBeNull();
    at(100);
    expect(toast()).toBeNull();
  });

  // Purpose: a finger held on the words holds the toast, as a touch (tr-15); lifted, cancelled or slid off, the hold
  // ends and the time goes on, so no hold is left stuck.
  // (React hears a pointer leaving through `pointerout`, so the slide off is sent as one from the toast.)
  for (const end of ['pointerUp', 'pointerCancel', 'pointerOut'] as const) {
    it(`a finger on its words holds it, and ${end} lets it go on`, () => {
      start();
      at(1000);
      fireEvent.pointerDown(words(), { pointerType: 'touch' });
      at(18000);
      expect(toast()).not.toBeNull();
      fireEvent[end](end === 'pointerOut' ? toast() : words(), { pointerType: 'touch' });
      at(1900);
      expect(toast()).not.toBeNull();
      at(100);
      expect(toast()).toBeNull();
    });
  }

  // Purpose: a finger on Undo is that button's own press (tr-22): it holds nothing, and lifted there it is a tap on Undo.
  it('a finger on Undo holds nothing, and its tap runs Undo once', () => {
    start();
    at(2000);
    const undo = screen.getByRole('button', { name: 'Undo' });
    fireEvent.pointerDown(undo, { pointerType: 'touch' });
    expect(toast().classList.contains('toast--held')).toBe(false);
    fireEvent.pointerUp(undo, { pointerType: 'touch' });
    fireEvent.click(undo);
    expect(undone).toBe(1);
    expect(toast()).toBeNull();
    at(10000);
    expect(undone).toBe(1);
  });

  // Purpose: two holds at once; the toast waits until the last of them ends.
  it('waits until the last of two holds ends', () => {
    start();
    at(2000);
    focusUndo(true);
    fireEvent.pointerOver(toast(), { pointerType: 'mouse' });
    fireEvent.pointerOut(toast(), { pointerType: 'mouse' });
    at(10000);
    expect(toast()).not.toBeNull();
    focusUndo(false);
    at(3000);
    expect(toast()).toBeNull();
  });

  // Purpose: a held toast is still replaced by a new one (tr-7), and the new one runs its own 3 seconds, not held.
  it('is still replaced by a new one, which runs its own 3 seconds', () => {
    const { rerender } = start();
    fireEvent.pointerOver(toast(), { pointerType: 'mouse' });
    at(2000);
    rerender(
      <ToastHost>
        <Shows text="Gave 2 rations to Bram" />
      </ToastHost>,
    );
    expect(words().textContent).toBe('Gave 2 rations to Bram');
    expect(toast().classList.contains('toast--held')).toBe(false);
    at(2900);
    expect(toast()).not.toBeNull();
    at(100);
    expect(toast()).toBeNull();
  });

  // Purpose: the bar stops while held: the toast carries the held class the bar's paused rule reads, and loses it after.
  it('marks itself held for the bar, and not after', () => {
    start();
    fireEvent.pointerOver(toast(), { pointerType: 'mouse' });
    expect(toast().classList.contains('toast--held')).toBe(true);
    fireEvent.pointerOut(toast(), { pointerType: 'mouse' });
    expect(toast().classList.contains('toast--held')).toBe(false);
  });
});

// Page 92 part 2, ⚑ 8 (2026-12-17), keeping tr-15 and tr-16: an error stays 3 seconds, or 6 when its words take more
// than two lines, never more; its lines are counted once, when it appears.
describe('an error’s seconds', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // Purpose: the rule itself: 3 for one or two lines, 6 for three, six or sixty, and 3 for an ordinary toast of six lines.
  it('gives 3 up to two lines and 6 over, never more, and only to an error', () => {
    expect(toastSeconds({ lines: 1, error: true })).toBe(3);
    expect(toastSeconds({ lines: 2, error: true })).toBe(3);
    expect(toastSeconds({ lines: 3, error: true })).toBe(6);
    expect(toastSeconds({ lines: 6, error: true })).toBe(6);
    expect(toastSeconds({ lines: 60, error: true })).toBe(6);
    expect(toastSeconds({ lines: 6, error: false })).toBe(3);
  });

  const wait = (ms: number) => {
    void act(() => vi.advanceTimersByTime(ms));
  };

  /** The words laid out as `lines` lines of 24 px (jsdom lays nothing out). */
  function laidOut(lines: () => number) {
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('toast__words') ? ({ height: lines() * 24 } as DOMRect) : real.call(this);
    });
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const read = style(el, pseudo);
      return (el as HTMLElement).classList?.contains('toast__words') ? ({ ...read, lineHeight: '24px' } as CSSStyleDeclaration) : read;
    });
  }

  // Purpose: an error laid out at four lines is still there at 5.9 seconds and gone at 6; held at 2 and let go, it goes
  // on with the 4 it had left.
  it('stays 6 seconds over two lines, and a hold keeps the time left', () => {
    laidOut(() => 4);
    vi.useFakeTimers();
    render(
      <ToastHost>
        <ErrorToast message="Couldn't swap your patron's garb. Check your connection and try again." />
      </ToastHost>,
    );
    wait(5900);
    expect(screen.getByRole('alert')).not.toBeNull();
    wait(100);
    expect(screen.queryByRole('alert')).toBeNull();

    cleanup();
    render(
      <ToastHost>
        <ErrorToast message="Couldn't swap your patron's garb. Check your connection and try again." />
      </ToastHost>,
    );
    wait(2000);
    fireEvent.pointerOver(screen.getByRole('alert'), { pointerType: 'mouse' });
    wait(30000);
    fireEvent.pointerOut(screen.getByRole('alert'), { pointerType: 'mouse' });
    wait(3900);
    expect(screen.getByRole('alert')).not.toBeNull();
    wait(100);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Purpose: the lines are counted once (tr-16): measured at three lines, the error keeps its 6 seconds when its words
  // are laid out again at two while it shows.
  it('keeps the seconds it was given when its words are laid out again', () => {
    let lines = 3;
    laidOut(() => lines);
    vi.useFakeTimers();
    render(
      <ToastHost>
        <ErrorToast message="Couldn't mark it seen. Check your connection and try again." />
      </ToastHost>,
    );
    lines = 2;
    void act(() => window.dispatchEvent(new Event('resize')));
    wait(5900);
    expect(screen.getByRole('alert')).not.toBeNull();
    wait(100);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// tr-9, tr-13, la-6: the mark in its disc. An error has the ✕ on a danger disc, an ordinary toast the ink mark; the
// mark is never a button and is hidden from the accessibility tree. No toast has a close ✕ (tr-8).
describe('the toast’s mark and words', () => {
  // Purpose: an error's mark is the danger disc and "Problem" is read first; an ordinary toast's is the ink mark and
  // nothing is read before its words; neither mark is a button or heard; no toast has a ✕ to close it.
  it('marks an error with the danger disc and reads "Problem" first; an ordinary toast does not', () => {
    render(
      <ToastHost>
        <ErrorToast message="Couldn't mark it seen." />
      </ToastHost>,
    );
    const error = screen.getByRole('alert');
    expect(error.textContent!.startsWith('Problem: ')).toBe(true);
    const mark = error.querySelector('.toast__mark')!;
    expect(mark.classList.contains('toast__mark--error')).toBe(true);
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    expect(mark.closest('button')).toBeNull();
    expect(within(error).queryAllByRole('button')).toHaveLength(0);
    cleanup();
    render(
      <ToastHost>
        <NoticeToast message="Saved" />
      </ToastHost>,
    );
    const done = screen.getByRole('status');
    expect(done.textContent).toBe('Saved');
    expect(done.querySelector('.toast__mark--done')).not.toBeNull();
    expect(within(done).queryAllByRole('button')).toHaveLength(0);
  });

  // Purpose: Undo is the small secondary button on every toast, the stash's Take too (la-6, one shape for Undo).
  it('draws Undo as the small button', () => {
    function Take() {
      const show = useToast();
      useEffect(() => show({ text: 'Wren took the silver ewer.', onUndo: () => undefined }), [show]);
      return null;
    }
    render(
      <ToastHost>
        <Take />
      </ToastHost>,
    );
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo.className).toContain('button-secondary--small');
    expect(undo.className).not.toContain('stacked-button');
  });

  // Purpose: the second line, where or to whom, is its own muted line under the bold words (la-6, pp-33).
  it('puts the detail on its own line under the words', () => {
    function Gave() {
      const show = useToast();
      useEffect(() => show({ text: 'Gave the eel knife', detail: 'To Tamsin Reed', onUndo: () => undefined }), [show]);
      return null;
    }
    render(
      <ToastHost>
        <Gave />
      </ToastHost>,
    );
    const toast = screen.getByRole('status');
    expect(toast.querySelector('.toast__text')!.textContent).toBe('Gave the eel knife');
    expect(toast.querySelector('.toast__detail')!.textContent).toBe('To Tamsin Reed');
  });
});

// K22d (pick 10; page 33, K22i 3): over an open pop-up that asks for it, on a phone, the toast sits just above the
// sheet's top edge; elsewhere, and on a tablet, at the screen's foot as before.
describe('the toast over an open pop-up', () => {
  function Sheet({ asks }: { asks: boolean }) {
    return (
      <div role="dialog" aria-modal="true" className="dialog dialog--sheet">
        {asks && <p data-toast-above>Bronze ring, in Wren’s pack</p>}
      </div>
    );
  }
  const host = () => screen.getByRole('status').closest('.toast-host') as HTMLElement;
  afterEach(() => vi.restoreAllMocks());

  it('on a phone it is lifted above a sheet that asks for it, and not above one that does not', async () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(375);
    const { rerender } = render(
      <ToastHost>
        <Sheet asks />
        <NoticeToast message="Told Wren: the Bronze ring is cursed." />
      </ToastHost>,
    );
    expect(host().classList.contains('toast-host--lifted')).toBe(true);
    expect(host().style.getPropertyValue('--toast-lift-top')).toMatch(/^\d+px$/);
    rerender(
      <ToastHost>
        <Sheet asks={false} />
        <NoticeToast message="Told Wren: the Bronze ring is cursed." />
      </ToastHost>,
    );
    // The host watches the page for pop-ups opening and closing (a change it hears a moment later).
    await act(async () => undefined);
    expect(host().classList.contains('toast-host--lifted')).toBe(false);
  });

  // Purpose: on a phone, a sheet that asks for the toast above gives up the toast's own height at its top while the
  // toast shows, so a long list can never push the sheet up under the toast and its title and ✕ out of sight (Home
  // Two's audit of #50, finding 1).
  it('on a phone the sheet that asks for it leaves the toast’s height free at its top', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(375);
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('toast') ? ({ x: 0, y: 0, top: 0, left: 0, width: 343, height: 140, right: 343, bottom: 140, toJSON: () => ({}) } as DOMRect) : real.call(this);
    });
    render(
      <ToastHost>
        <Sheet asks />
        <NoticeToast message="Told Wren of the Lantern Wardens everything about The Old Lantern of the Drowned and of the Nine Tides." />
      </ToastHost>,
    );
    expect(screen.getByRole('dialog').style.getPropertyValue('--toast-above-height')).toBe('140px');
  });

  it('on a tablet it stays at the screen’s foot', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1180);
    render(
      <ToastHost>
        <Sheet asks />
        <NoticeToast message="Told Wren: the Bronze ring is cursed." />
      </ToastHost>,
    );
    expect(host().classList.contains('toast-host--lifted')).toBe(false);
  });

  // Purpose: the toast rises over a page's Add item (#807, frame 71-A4) only while no pop-up hides that page; with a
  // pop-up open the page's button is covered, so the toast stays at the screen's foot (docs/06, Toast).
  it('rises over the page’s Add item only while no pop-up is open over the page', async () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1180);
    const box = (top: number, bottom: number) => ({ x: 0, y: top, top, left: 0, width: 343, height: bottom - top, right: 343, bottom, toJSON: () => ({}) }) as DOMRect;
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('toast')) return box(700, 760);
      if (this.hasAttribute('data-toast-clear')) return box(720, 764);
      return real.call(this);
    });
    const page = (popUp: boolean) => (
      <ToastHost>
        <button type="button" data-toast-clear>
          Add item
        </button>
        {popUp && <Sheet asks={false} />}
        <NoticeToast message="Added the Bronze ring." />
      </ToastHost>
    );
    const { rerender } = render(page(false));
    expect(host().classList.contains('toast-host--clear')).toBe(true);
    rerender(page(true));
    // The host hears the pop-up open a moment later.
    await act(async () => undefined);
    expect(host().classList.contains('toast-host--clear')).toBe(false);
  });
});

// The Pack tab's dress (K29; frame PK4b draws its toasts in the book's text face).
describe('toasts in the book’s faces', () => {
  it('a toast shown from inside BookToasts is drawn in the book’s faces; one shown from elsewhere keeps the app’s', () => {
    // Purpose: the Pack tab's toasts take the book's faces as its screens do, while every other screen's toast is unchanged.
    render(
      <ToastHost>
        <BookToasts>
          <NoticeToast message="Wren took the silver ewer." />
        </BookToasts>
      </ToastHost>,
    );
    expect(screen.getByRole('status').closest('.book-faces')).not.toBeNull();
    cleanup();
    render(
      <ToastHost>
        <NoticeToast message="Moved Oath." />
      </ToastHost>,
    );
    expect(screen.getByRole('status').closest('.book-faces')).toBeNull();
  });
});
