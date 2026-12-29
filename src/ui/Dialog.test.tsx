// @vitest-environment jsdom
// A pop-up closes with a tap outside it (the M4b re-test found the Sack's sheet had no way out), never with a tap
// inside it. It never opens the keyboard by itself (M5 gate A4): focus goes to the card, not a text field.
// It opens on the page itself, so a column that clips what it holds can't clip it (M5 gate fix).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog.tsx';

afterEach(cleanup);

describe('the pop-up', () => {
  it('closes on a tap on the dimmed page, not on one inside the card', () => {
    const onClose = vi.fn();
    render(
      <Dialog label="Sack" onClose={onClose}>
        <p>Inside the sack</p>
      </Dialog>,
    );
    fireEvent.pointerDown(screen.getByText('Inside the sack'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.querySelector('.dialog__backdrop')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose (fix-tap-through, players' feedback via Francis 2026-11-24): a finger's tap on the dimmed page only closes
  // the pop-up. The dimmed page stays through the press, so the same tap's click lands on it, not on what lies under
  // it; the click is what closes it.
  it('touch: the press on the dimmed page leaves it open, and that tap\'s click closes it', () => {
    const onClose = vi.fn();
    render(
      <Dialog label="Sack" onClose={onClose}>
        <p>Inside the sack</p>
      </Dialog>,
    );
    const backdrop = document.querySelector('.dialog__backdrop')!;
    fireEvent.pointerDown(backdrop, { pointerType: 'touch' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose: A press on the dimmed page that is cancelled does not let a later click close the pop-up.
  it('touch: a press on the dimmed page that is cancelled does not let a later click close the pop-up', () => {
    const onClose = vi.fn();
    render(
      <Dialog label="Sack" onClose={onClose}>
        <p>Inside the sack</p>
      </Dialog>,
    );
    const backdrop = document.querySelector('.dialog__backdrop')!;
    fireEvent.pointerDown(backdrop, { pointerType: 'touch' });
    fireEvent.pointerCancel(backdrop, { pointerType: 'touch' });
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });

  // One Close everywhere (tf-8): a bare ✕ at the top right named "Close"; a tap closes, and focus still starts on the content.
  it('has one Close, named Close, that closes it; focus starts on the first control, not on Close', () => {
    const onClose = vi.fn();
    render(
      <Dialog label="Sack" onClose={onClose}>
        <button type="button">Take</button>
      </Dialog>,
    );
    const close = screen.getAllByRole('button', { name: 'Close' });
    expect(close).toHaveLength(1);
    expect(close[0]!.textContent).toBe('✕');
    expect(close[0]!.closest('.dialog__head')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Take' }));
    fireEvent.click(close[0]!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose (#2321): a hidden file field that a button opens can stand before the foot. It takes no focus, so the pop-up
  // opens on the button, and Tab from the last button goes round past it to the ✕.
  it('a hidden file field takes no focus: the pop-up opens on the button after it, and Tab goes round past it', () => {
    render(
      <Dialog label="Sack" onClose={() => {}}>
        <input type="file" hidden aria-label="Choose a picture" />
        <button type="button">Add it</button>
      </Dialog>,
    );
    const add = screen.getByRole('button', { name: 'Add it' });
    expect(document.activeElement).toBe(add);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(add);
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<Dialog label="Sack" onClose={onClose}>{null}</Dialog>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Opening a pop-up with a text field doesn't put the cursor in it (A4): the card itself takes focus.
  it('opening on a text field puts focus on the card, not the field', () => {
    render(
      <Dialog label="Hit points" onClose={() => undefined}>
        <label htmlFor="typed">Current HP</label>
        <input id="typed" type="number" />
        <textarea aria-label="Note" />
        <button type="button">Set</button>
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Hit points' }));
    expect(document.activeElement).not.toBe(screen.getByLabelText('Current HP'));
  });

  // A pop-up that starts with a button or a switch still moves focus there, for keyboards and screen readers.
  it('opening on a button puts focus on that button', () => {
    render(
      <Dialog label="Recharge" onClose={() => undefined}>
        <button type="button">Recharge</button>
        <input aria-label="Charges" />
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Recharge' }));
  });

  // From the card itself, Shift+Tab goes round to the pop-up's last control instead of leaving it.
  it('Shift+Tab from the card goes to the last control', () => {
    render(
      <Dialog label="Note" onClose={() => undefined}>
        <input aria-label="Text" />
        <button type="button">Save</button>
      </Dialog>,
    );
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
  });

  it('opens on the page itself, outside the part of the screen that opened it', () => {
    render(
      <div className="column">
        <Dialog label="Sack" onClose={() => {}}>
          <p>Inside the sack</p>
        </Dialog>
      </div>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Sack' });
    expect(dialog.closest('.column')).toBeNull();
    expect(dialog.parentElement!.parentElement).toBe(document.body);
  });

  // Purpose (ruled B 2026-11-03, tf-8's scope check): a full-screen pop-up closes with the same ✕ at the top right as
  // every other pop-up, never with a Back ‹ that closes it.
  it('full screen: the ✕ at the right closes it, and there is no Back', () => {
    const onClose = vi.fn();
    render(
      <Dialog full label="Tables" meta="4 in this setting" onClose={onClose}>
        <button type="button">Abbey</button>
      </Dialog>,
    );
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close.textContent).toBe('✕');
    expect(close.closest('.dialog__bar')).toBeTruthy();
    // The ✕ is the bar's last control (top right).
    expect(close.parentElement!.lastElementChild).toBe(close);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Abbey' }));
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose: a first row takes the title's place: no title is drawn, its words stand in the head, on the ✕'s line, and the
  // spoken name stays (Francis's mark on PR 1809; #2321).
  it('a first row: no heading, the words beside the ✕, still named', () => {
    render(<Dialog label="What Reveal shows" firstRow={<p>Secret doors stay hidden.</p>} onClose={() => {}} />);
    const card = screen.getByRole('dialog', { name: 'What Reveal shows' });
    expect(card.querySelector('h2')).toBeNull();
    const head = screen.getByRole('button', { name: 'Close' }).parentElement!;
    expect(head.contains(screen.getByText('Secret doors stay hidden.'))).toBe(true);
    expect(card.querySelectorAll('p')).toHaveLength(1);
  });

  // Purpose: the gallery's preview of a first row draws what the app draws: no title there either.
  it('a first row, in preview: no heading', () => {
    render(<Dialog preview label="What Reveal shows" firstRow={<p>Secret doors stay hidden.</p>} onClose={() => {}} />);
    const card = screen.getByRole('group', { name: 'What Reveal shows (preview)' });
    expect(card.querySelector('h2')).toBeNull();
    expect(card.querySelectorAll('p')).toHaveLength(1);
  });

  // Purpose: only the first row makes room for the ✕ (std-2): what a pop-up holds under it is outside the head, so it
  // takes the full width.
  it('a first row: what comes after it stands under the head', () => {
    render(
      <Dialog label="Purse" firstRow={null} onClose={() => {}}>
        <p>12 gold</p>
      </Dialog>,
    );
    const head = screen.getByRole('button', { name: 'Close' }).closest('.dialog__head')!;
    expect(head.contains(screen.getByText('12 gold'))).toBe(false);
    expect(head.nextElementSibling).toBe(screen.getByText('12 gold'));
  });

  // Purpose: Back has one look (prt-7): the arrow and the word, for a step of a run and for a full screen alike, and it
  // stands before what is in the first row.
  it('Back is the arrow and the word, first in the head, in a pop-up and in a full screen', () => {
    const { unmount } = render(<Dialog label="Whose?" onBack={() => {}} backTo="the list" firstRow={<p>Pick one</p>} onClose={() => {}} />);
    const step = screen.getByRole('button', { name: 'Back to the list' });
    expect(step.textContent).toBe('Back');
    expect(step.closest('.dialog__head')!.firstElementChild).toBe(step);
    unmount();
    render(<Dialog full label="Abbey › Mortal" onBack={() => {}} onClose={() => {}} />);
    const bar = screen.getByRole('button', { name: 'Back' });
    expect(bar.textContent).toBe('Back');
    expect(bar.className).toBe(step.className);
    expect(bar.closest('.dialog__bar')!.firstElementChild).toBe(bar);
  });

  // Purpose: a full screen that is a step inside another (a table opened from a list) keeps Back ‹ for that step, and
  // its ✕ closes the whole thing; Escape is the ✕.
  it('full screen with a step back: Back goes back a step, the ✕ and Escape close', () => {
    const onClose = vi.fn();
    const onBack = vi.fn();
    render(
      <Dialog full label="Abbey › Mortal" onBack={onBack} onClose={onClose}>
        <p>Pilgrims</p>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
