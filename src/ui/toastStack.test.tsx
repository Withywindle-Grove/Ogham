// @vitest-environment jsdom
// The stack of toasts (std-49, page 125, frame 125-8; docs/specs/motion.md, MOT10; #2830): up to three, the newest in
// front, each with its own time and its own Undo. What a person gets is checked here; where each toast stands on the
// screen is checked in a real browser (tests/layout/toastStack.spec.ts).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useState } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastHost, useToast, useToastSwap } from './ToastHost.tsx';
import { useScreenToast } from './screenToast.tsx';

type Show = ReturnType<typeof useToast>;
type Swap = ReturnType<typeof useToastSwap>;

let show: Show;
let swap: Swap;
let undone: string[];
let tapped: number;
const given = (to: { show: Show; swap: Swap }) => {
  show = to.show;
  swap = to.swap;
};

function Page({ gives }: { gives: typeof given }) {
  const toast = useToast();
  const swaps = useToastSwap();
  useEffect(() => gives({ show: toast, swap: swaps }), [gives, toast, swaps]);
  return (
    <button type="button" onClick={() => (tapped += 1)}>
      Rope, 50 ft
    </button>
  );
}

const toasts = () => [...document.querySelectorAll<HTMLElement>('.toast')];
const words = () => toasts().map((t) => t.querySelector('.toast__text')!.textContent);
const spread = () => document.querySelector('.toast-host')?.classList.contains('toast-host--spread') ?? false;
const undoOf = (text: string) => within(screen.getByText(text).closest<HTMLElement>('.toast')!).getByRole('button', { name: 'Undo' });
const drop = (what: string) => void act(() => show({ text: `Dropped ${what}`, onUndo: () => void undone.push(what) }));
const at = (ms: number) => void act(() => vi.advanceTimersByTime(ms));
/** A tap as a finger makes it: the press, then the click. */
const tap = (on: Element) => {
  fireEvent.pointerDown(on, { pointerType: 'touch' });
  fireEvent.pointerUp(on, { pointerType: 'touch' });
  fireEvent.click(on, { detail: 1 });
};

beforeEach(() => {
  undone = [];
  tapped = 0;
  render(
    <ToastHost>
      <Page gives={given} />
    </ToastHost>,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a stack of toasts', () => {
  // Purpose: two quick drops leave two toasts, the newest in front; spread, the older one's Undo undoes its own drop
  // alone, and the other toast keeps its Undo.
  it('two drops leave two Undos, and the older one undoes the older drop', async () => {
    drop('3 torches');
    drop('the eel knife');
    expect(words()).toEqual(['Dropped the eel knife', 'Dropped 3 torches']);
    await userEvent.click(screen.getByText('Dropped the eel knife'));
    expect(spread()).toBe(true);
    await userEvent.click(undoOf('Dropped 3 torches'));
    expect(undone).toEqual(['3 torches']);
    expect(words()).toEqual(['Dropped the eel knife']);
  });

  // Purpose: a fourth toast sends the oldest away and no other.
  it('a fourth toast sends the oldest away', () => {
    for (const what of ['a', 'b', 'c', 'd']) drop(what);
    expect(words()).toEqual(['Dropped d', 'Dropped c', 'Dropped b']);
  });

  // Purpose: in a folded stack only the front toast's button acts; a tap on one behind, its button too, spreads the stack.
  it('folded, a tap on a button behind spreads the stack and undoes nothing', () => {
    drop('3 torches');
    drop('the eel knife');
    tap(undoOf('Dropped 3 torches'));
    expect(undone).toEqual([]);
    expect(spread()).toBe(true);
    tap(undoOf('Dropped the eel knife'));
    expect(undone).toEqual(['the eel knife']);
  });

  // Purpose: folded, the front toast's Undo acts at the first tap.
  it('folded, the front one’s Undo acts at once', () => {
    drop('3 torches');
    drop('the eel knife');
    tap(undoOf('Dropped the eel knife'));
    expect(undone).toEqual(['the eel knife']);
    expect(words()).toEqual(['Dropped 3 torches']);
  });

  // Purpose: the front toast gone, the next one stands under the finger: the second half of a double tap on Undo does not
  // undo that one too, and a tap a moment later does.
  it('a double tap on Undo undoes one thing', () => {
    vi.useFakeTimers();
    drop('3 torches');
    drop('the eel knife');
    tap(undoOf('Dropped the eel knife'));
    at(100);
    tap(undoOf('Dropped 3 torches'));
    expect(undone).toEqual(['the eel knife']);
    at(300);
    tap(undoOf('Dropped 3 torches'));
    expect(undone).toEqual(['the eel knife', '3 torches']);
  });

  // Purpose: a tap elsewhere folds a spread stack, closes no toast, and does what it tapped.
  it('a tap elsewhere folds it, closes none, and acts', async () => {
    drop('3 torches');
    drop('the eel knife');
    await userEvent.click(screen.getByText('Dropped the eel knife'));
    await userEvent.click(screen.getByRole('button', { name: 'Rope, 50 ft' }));
    expect(spread()).toBe(false);
    expect(toasts()).toHaveLength(2);
    expect(tapped).toBe(1);
  });

  // Purpose: one toast alone has nothing to spread: a tap on it changes nothing, and the next one joins a folded stack.
  it('one alone is never spread', () => {
    drop('3 torches');
    tap(screen.getByText('Dropped 3 torches'));
    drop('the eel knife');
    expect(spread()).toBe(false);
  });

  // Purpose: a swipe closes the toast it is on, not the others, and undoes nothing.
  it('a swipe closes that one only', () => {
    drop('3 torches');
    drop('the eel knife');
    const on = screen.getByText('Dropped the eel knife');
    fireEvent.pointerDown(on, { pointerType: 'touch', clientX: 100, clientY: 20 });
    fireEvent.pointerMove(on, { pointerType: 'touch', clientX: 180, clientY: 20 });
    expect(words()).toEqual(['Dropped 3 torches']);
    expect(undone).toEqual([]);
  });
});

describe('the time of each toast in a stack', () => {
  beforeEach(() => vi.useFakeTimers());

  // Purpose: each has its own 3 seconds, so the older one goes first and the newer one stays for the rest of its own.
  it('each goes after its own time', () => {
    drop('3 torches');
    at(1000);
    drop('the eel knife');
    at(2000);
    expect(words()).toEqual(['Dropped the eel knife']);
    at(900);
    expect(toasts()).toHaveLength(1);
    at(100);
    expect(toasts()).toHaveLength(0);
  });

  // Purpose: a spread stack waits as long as it is spread, so no Undo goes under a finger; folded, each goes on with the
  // time it had left.
  it('a spread stack waits', () => {
    drop('3 torches');
    at(1000);
    drop('the eel knife');
    tap(screen.getByText('Dropped the eel knife'));
    at(60_000);
    expect(toasts()).toHaveLength(2);
    expect(toasts().every((t) => t.classList.contains('toast--held'))).toBe(true);
    tap(screen.getByRole('button', { name: 'Rope, 50 ft' }));
    at(2000);
    expect(words()).toEqual(['Dropped the eel knife']);
    at(1000);
    expect(toasts()).toHaveLength(0);
  });

  // Purpose: a held toast that is taken away while it is held leaves no hold behind: the others go on.
  it('a held toast that goes holds the others no more', () => {
    drop('3 torches');
    drop('the eel knife');
    fireEvent.pointerOver(toasts()[0]!, { pointerType: 'mouse' });
    at(5000);
    expect(toasts()).toHaveLength(2);
    tap(undoOf('Dropped the eel knife'));
    at(3000);
    expect(toasts()).toHaveLength(0);
  });
});

describe('the keyboard in a stack', () => {
  // Purpose: the focus on an Undo that lies behind spreads the stack, so Enter reaches it; the focus leaving folds it.
  it('the focus on one behind spreads it, and leaving folds it', async () => {
    drop('3 torches');
    drop('the eel knife');
    act(() => undoOf('Dropped the eel knife').focus());
    expect(spread()).toBe(false);
    act(() => undoOf('Dropped 3 torches').focus());
    expect(spread()).toBe(true);
    act(() => undoOf('Dropped 3 torches').blur());
    expect(spread()).toBe(false);
    act(() => undoOf('Dropped 3 torches').focus());
    await userEvent.keyboard('{Enter}');
    expect(undone).toEqual(['3 torches']);
  });
});

describe('a toast that changes while it stands', () => {
  // Purpose: a waiting word's answer takes its place, also behind a newer toast, and adds none to the stack.
  it('an answer takes the place of its waiting word, behind a newer toast', () => {
    let id = 0;
    act(() => void (id = swap.show({ text: 'Checking…' })));
    drop('3 torches');
    act(() => swap.replace(id, { text: 'This is the newest version.' }));
    expect(words()).toEqual(['Dropped 3 torches', 'This is the newest version.']);
  });

  // Purpose: the waiting word gone, its answer still shows, but not by sending another toast's Undo away.
  it('an answer whose waiting word has gone shows only where there is room', () => {
    let id = 0;
    act(() => void (id = swap.show({ text: 'Checking…' })));
    act(() => swap.take(id));
    for (const what of ['a', 'b', 'c']) drop(what);
    act(() => swap.replace(id, { text: 'This is the newest version.' }));
    expect(words()).toEqual(['Dropped c', 'Dropped b', 'Dropped a']);
    tap(undoOf('Dropped c'));
    act(() => swap.replace(id, { text: 'This is the newest version.' }));
    expect(words()).toEqual(['This is the newest version.', 'Dropped b', 'Dropped a']);
  });

  // Purpose: a burst of taps is one toast, its words anew at each tap; the other toasts stay.
  it('a burst of taps keeps one toast', () => {
    drop('3 torches');
    let id = 0;
    act(() => void (id = swap.show({ text: 'Took 1 damage' })));
    act(() => void (id = swap.show({ text: 'Took 2 damage' }, id)));
    expect(words()).toEqual(['Took 2 damage', 'Dropped 3 torches']);
  });

  // Purpose: a refused tap's error stands in front in its toast's place, so it is never hidden behind another.
  it('a refusal stands in front, in the place of its tap’s toast', () => {
    let id = 0;
    act(() => void (id = swap.show({ text: 'Spent 2 herons' })));
    drop('3 torches');
    act(() => swap.turn(id, { text: "Couldn't spend it.", error: true }));
    expect(words()).toEqual(["Couldn't spend it.", 'Dropped 3 torches']);
  });
});

describe('a screen’s own toasts', () => {
  // Purpose: where Undo puts back what the screen held, a new pick's toast takes the older one's place, and the toast
  // goes with the screen, as its Undo would then reach nothing.
  it('one at a time, and gone with the screen', async () => {
    cleanup();
    function Picker() {
      const say = useScreenToast();
      return (
        <>
          <button type="button" onClick={() => say({ text: 'Warden picked' })}>
            Warden
          </button>
          <button type="button" onClick={() => say({ text: 'Lurker picked' })}>
            Lurker
          </button>
        </>
      );
    }
    function Walk() {
      const [open, setOpen] = useState(true);
      return (
        <>
          {open && <Picker />}
          <button type="button" onClick={() => setOpen(false)}>
            Leave
          </button>
        </>
      );
    }
    render(
      <ToastHost>
        <Walk />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Warden' }));
    await userEvent.click(screen.getByRole('button', { name: 'Lurker' }));
    expect(words()).toEqual(['Lurker picked']);
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(toasts()).toHaveLength(0);
  });
});
