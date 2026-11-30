// @vitest-environment jsdom
// One rule for every pop-up off the phone (pw-1 to pw-4, 2026-11-30; loop 6, ticket #295; page 55, frames 55-2 A,
// 55-5 B and C, 55-7 A, 55-9): on a tablet, either way up, and on a desktop, every pop-up that is a card opens in the
// middle of the screen and fits its content (`.dialog--centred`, 440 to 720 px), on every screen, without any scope
// around it. Nothing places it beside the button that opened it. Wide is centred at its own 720; Full, Side, Table,
// Picture and the drawer keep their own forms; under 700 px a sheet still comes up from the bottom. jsdom draws no
// layout, so a card's place is read from what the part sets on it: the centred-and-fitted form, and no place of its
// own (no `top` or `left`), which leaves it to the dimmed page that centres it. The widths themselves are measured in
// a real browser (tests/layout/player-popups-centred.spec.ts, wide-book-popups.spec.ts, stashTake.spec.ts).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, SheetScope } from './Dialog.tsx';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

const startWidth = window.innerWidth;

/** The screen's width, as a tablet (1180, 820), a desktop (1600) or a phone (375). */
function screenWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.dispatchEvent(new Event('resize'));
}

beforeEach(() => {
  screenWidth(1180);
  // Every element has a size and a place on the page, as in a browser: the button that opens a pop-up sits near the
  // top left, where a pop-up placed beside it would show it.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 100, bottom: 144, left: 40, right: 340, width: 300, height: 44, x: 40, y: 100, toJSON: () => ({}) } as DOMRect);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  screenWidth(startWidth);
});

/** A page with a button that opens a pop-up, the pop-up given its form by `props`. */
function Opener({ props = {}, children = <p>A tin lantern with shutters on three sides.</p> }: { props?: Partial<Parameters<typeof Dialog>[0]>; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <main>
      <button type="button" onClick={() => setOpen(true)}>
        Storm lantern
      </button>
      {open && (
        <Dialog label="Storm lantern" onClose={() => setOpen(false)} {...props}>
          {children}
        </Dialog>
      )}
    </main>
  );
}

/** Taps the opener, as a finger does (the press, then the click), and gives back the pop-up. */
async function tapOpen(name = 'Storm lantern', label = 'Storm lantern'): Promise<HTMLElement> {
  const button = screen.getByRole('button', { name });
  await act(async () => {
    fireEvent.pointerDown(button, { pointerType: 'touch' });
    fireEvent.click(button);
  });
  return screen.getByRole('dialog', { name: label });
}

/** Whether the card is centred and fitted: the fitted form, and no place of its own beside a button. */
function centredAndFitted(card: HTMLElement): boolean {
  return card.classList.contains('dialog--centred') && !card.classList.contains('dialog--anchored') && card.style.top === '' && card.style.left === '';
}

describe('one rule for every pop-up off the phone (pw-1)', () => {
  // Purpose: on a tablet, a card pop-up opens centred and fitted on any screen, with no scope around it asking for it.
  it('opens a card centred and fitted on a tablet without any scope', async () => {
    render(<Opener />);
    expect(centredAndFitted(await tapOpen())).toBe(true);
  });

  // Purpose: inside what was a sheet scope (the Pack tab, creation, the full sheet, the Scene's sheets), a card pop-up
  // on a tablet opens centred too, never beside the button that opened it (55-5 B, retiring "beside its button").
  it('opens a card inside a sheet scope centred, not beside its button', async () => {
    render(
      <SheetScope.Provider value>
        <Opener />
      </SheetScope.Provider>,
    );
    const card = await tapOpen();
    expect(centredAndFitted(card)).toBe(true);
    // It is still the Sheet, for the phone's sheet from the bottom.
    expect(card.classList.contains('dialog--sheet')).toBe(true);
  });

  // Purpose: an upright tablet (820 px) and a desktop window (1600 px) keep the same rule (pw-3, pw-4; 55-2 A, 55-7 A).
  it('keeps the rule upright and on a desktop', async () => {
    for (const width of [820, 1600]) {
      screenWidth(width);
      const { unmount } = render(
        <SheetScope.Provider value>
          <Opener />
        </SheetScope.Provider>,
      );
      expect(centredAndFitted(await tapOpen()), `at ${width} px`).toBe(true);
      unmount();
    }
  });

  // Purpose: a Wide pop-up opens centred at its own width (720), never fitted to its content and never beside its button.
  it('centres a Wide card at its own width', async () => {
    render(
      <SheetScope.Provider value>
        <Opener props={{ wide: true }} />
      </SheetScope.Provider>,
    );
    const card = await tapOpen();
    expect(card.classList.contains('dialog--wide')).toBe(true);
    expect(card.classList.contains('dialog--centred')).toBe(false);
    expect(card.classList.contains('dialog--anchored')).toBe(false);
    expect(card.style.top).toBe('');
  });

  // Purpose: Full screen, Side, Table, Picture and the drawer keep their own forms: none is fitted to its content, and
  // none is placed beside its button.
  it('leaves Full, Side, Table, Picture and the drawer their own forms', async () => {
    const forms: [Partial<Parameters<typeof Dialog>[0]>, string][] = [
      [{ full: true }, 'dialog--full'],
      [{ side: true }, 'dialog--side'],
      [{ table: true }, 'dialog--table'],
      [{ picture: true }, 'dialog--picture'],
      [{ drawer: true }, 'dialog--drawer'],
    ];
    for (const [props, form] of forms) {
      const { unmount } = render(
        <SheetScope.Provider value>
          <Opener props={props} />
        </SheetScope.Provider>,
      );
      const card = await tapOpen();
      expect(card.classList.contains(form), form).toBe(true);
      expect(card.classList.contains('dialog--centred'), `${form}: not fitted`).toBe(false);
      expect(card.classList.contains('dialog--anchored'), `${form}: not beside its button`).toBe(false);
      expect(card.style.top, form).toBe('');
      unmount();
    }
  });

  // Purpose: Hit points keeps its own width, the keypad's, wherever it opens: its rule outranks the fitted card's 440 px
  // least (PlayerScreen.css), and the fitted card's rule holds only from 700 px.
  it('lets Hit points keep its own width and fits only from 700 px', () => {
    const player = fs.readFileSync('./src/app/PlayerScreen.css', 'utf8');
    const hp = player.slice(player.indexOf('.dialog:has(> .hp__keypad--fit) {'));
    expect(hp.slice(0, hp.indexOf('}'))).toContain('min-inline-size: 0');
    const dialog = fs.readFileSync('./src/ui/Dialog.css', 'utf8');
    const centred = dialog.indexOf('  .dialog--centred {');
    expect(centred).toBeGreaterThan(0);
    expect(dialog.slice(dialog.lastIndexOf('@media', centred)).startsWith('@media (min-width: 700px) {')).toBe(true);
  });

  // Purpose: on a phone (under 700 px) nothing changes: inside a sheet scope the pop-up is the sheet from the bottom
  // (55-9), never placed beside its button.
  it('keeps the sheet from the bottom on a phone', async () => {
    screenWidth(375);
    render(
      <SheetScope.Provider value>
        <Opener />
      </SheetScope.Provider>,
    );
    const card = await tapOpen();
    expect(card.classList.contains('dialog--sheet')).toBe(true);
    expect(card.parentElement!.classList.contains('dialog__backdrop--sheet')).toBe(true);
    expect(card.classList.contains('dialog--anchored')).toBe(false);
    expect(card.style.top).toBe('');
  });

  // Purpose: a pop-up opened from inside another follows the same rule, and closing it gives focus back to the button
  // inside the first one that opened it.
  it('centres a pop-up opened from inside another, and gives focus back on close', async () => {
    function Stacked() {
      const [inner, setInner] = useState(false);
      return (
        <Dialog label="Storm lantern" onClose={() => {}}>
          <button type="button" onClick={() => setInner(true)}>
            Recharge
          </button>
          {inner && (
            <Dialog label="Recharge Storm lantern" onClose={() => setInner(false)}>
              <p>Dice or a number.</p>
            </Dialog>
          )}
        </Dialog>
      );
    }
    render(
      <SheetScope.Provider value>
        <Stacked />
      </SheetScope.Provider>,
    );
    const recharge = screen.getByRole('button', { name: 'Recharge' });
    recharge.focus();
    const inner = await tapOpen('Recharge', 'Recharge Storm lantern');
    expect(centredAndFitted(inner)).toBe(true);
    expect(centredAndFitted(screen.getByRole('dialog', { name: 'Storm lantern' }))).toBe(true);
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog', { name: 'Recharge Storm lantern' })).toBeNull();
    expect(document.activeElement).toBe(recharge);
  });
});
