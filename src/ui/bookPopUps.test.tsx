// @vitest-environment jsdom
// The Player tab's pop-ups in the book's format (tfb-1, 2026-11-19; plan test-feedback-2026-11-19 row C8; page M2,
// approved 2026-11-19 with fixes; "Got it" gone from it, onp-5, 2026-12-24). Invented words. Purposes, in plain words:
//   1. A pop-up you only read takes the book's red heading and has no "Got it" and no foot: its ✕, Escape and a tap
//      outside close it. It opens with the focus on the card, so the keyboard can scroll it, and each way of closing it
//      gives the focus back to what opened it.
//   2. A pop-up you act in, opened from the Player tab, takes the red heading and keeps its own buttons.
//   3. The same pop-up opened anywhere else has the same red heading (std-5, #2321); its card is not the book's.
//   4. A figure's pop-up (the breakdown sheet) is a pop-up to read wherever it opens, the full sheet's page too.
//   5. The red heading reads on the pop-up's ground at the figures measured: 5.35 to 1 in light (page M2), 6.10 to 1
//      in dark (the rose brick, cef-11, page 70; both over 4.5).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookPopUpScope, Dialog } from './Dialog.tsx';
import { BreakdownSheet } from './BreakdownSheet.tsx';

afterEach(cleanup);

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const tokensCss = fs.readFileSync('./src/ui/tokens.css', 'utf8');

function colours(theme: 'light' | 'dark'): Record<string, string> {
  const read = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
  if (theme === 'light') return read(tokensCss.slice(tokensCss.indexOf(':root {'), tokensCss.indexOf('/* Spacing scale')));
  const darkAt = tokensCss.indexOf(":root[data-theme='dark'] {");
  return read(tokensCss.slice(darkAt, tokensCss.indexOf('}', darkAt)));
}

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const hitPoints = (onClose = () => {}) => (
  <Dialog label="Hit points" onClose={onClose}>
    <div className="dialog__actions">
      <button type="button" className="button-primary">
        Set
      </button>
      <button type="button" className="button-secondary">
        Cancel
      </button>
    </div>
  </Dialog>
);

describe('the book format of the Player tab’s pop-ups', () => {
  it('a pop-up you only read has the red heading and no "Got it"; ✕, Escape and a tap outside close it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Dialog label="Weapon skills" onClose={onClose} reading>
        <p>Reed spear.</p>
      </Dialog>,
    );
    const pop = screen.getByRole('dialog', { name: 'Weapon skills' });
    expect(within(pop).getByRole('heading', { name: 'Weapon skills' }).className).toBe('dialog__title');
    expect(within(pop).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close']);
    expect(pop.querySelector('.dialog__actions')).toBeNull();
    expect(document.activeElement).toBe(pop);
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(pop.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('a pop-up you only read gives the focus back to the button that opened it, closed by ✕, Escape or a tap outside', async () => {
    const user = userEvent.setup();
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Weapon skills
          </button>
          {open && (
            <Dialog label="Weapon skills" onClose={() => setOpen(false)} reading>
              <p>Reed spear.</p>
            </Dialog>
          )}
        </>
      );
    }
    render(<Opener />);
    const opener = screen.getByRole('button', { name: 'Weapon skills' });
    const ways = [
      (pop: HTMLElement) => user.click(within(pop).getByRole('button', { name: 'Close' })),
      () => user.keyboard('{Escape}'),
      (pop: HTMLElement) => user.click(pop.parentElement!),
    ];
    for (const close of ways) {
      await user.click(opener);
      const pop = screen.getByRole('dialog', { name: 'Weapon skills' });
      expect(document.activeElement).toBe(pop);
      await close(pop);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(opener);
    }
  });

  it('a pop-up you act in, from the Player tab, has the red heading and its own buttons, no "Got it"', () => {
    render(<BookPopUpScope.Provider value>{hitPoints()}</BookPopUpScope.Provider>);
    const pop = screen.getByRole('dialog', { name: 'Hit points' });
    expect(pop.classList.contains('dialog--book')).toBe(true);
    expect(within(pop).getByRole('heading', { name: 'Hit points' }).className).toBe('dialog__title');
    expect(within(pop).queryByRole('button', { name: 'Got it' })).toBeNull();
    expect(within(pop).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Set', 'Cancel']);
  });

  it('the same pop-up opened elsewhere has the same red heading, on a card that is not the book’s', () => {
    render(hitPoints());
    const pop = screen.getByRole('dialog', { name: 'Hit points' });
    expect(pop.classList.contains('dialog--book')).toBe(false);
    expect(within(pop).getByRole('heading', { name: 'Hit points' }).className).toBe('dialog__title');
  });

  it('a figure’s pop-up is a pop-up to read wherever it opens, the full sheet’s page too', () => {
    render(<BreakdownSheet title="Ward" figure="16" figureHead rule={['A save halves the wound.']} source="Fen sample" onClose={() => {}} />);
    const pop = screen.getByRole('dialog', { name: 'Ward' });
    expect(within(pop).getByRole('heading', { name: 'Ward' }).className).toBe('dialog__title');
    expect(within(pop).queryByRole('button', { name: 'Got it' })).toBeNull();
    // The figure keeps its place beside the title (tfb-3).
    expect(pop.querySelector('.dialog__head .dialog__figure')?.textContent).toBe('16');
  });

  it('the red heading reads on the pop-up’s ground: 5.35 to 1 in light, 6.10 to 1 in dark', () => {
    const light = colours('light');
    const dark = colours('dark');
    expect(contrast(light['book-label']!, light.popup!)).toBeCloseTo(5.35, 2);
    expect(contrast(dark['book-label']!, dark.popup!)).toBeCloseTo(6.1, 2);
  });
});
