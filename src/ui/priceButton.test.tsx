// The button that pays (#2259; twn-44, twn-64): the coins and the price in place of "Buy". In plain words: what it shows,
// what a screen reader hears, and that a second tap while the answer is out pays nothing.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PriceButton } from './PriceButton.tsx';
import { ICON_SET } from './iconSet.ts';

afterEach(cleanup);

describe('the button that pays', () => {
  // Purpose: the price stands in the button in place of the word, and a screen reader still hears what the tap does.
  it('shows the two coins and the price, and is named by Buy, the name, the count and the price', () => {
    render(<PriceButton name="Tarred hand net" count={2} price="16 crowns" onClick={() => {}} />);
    const button = screen.getByRole('button', { name: 'Buy Tarred hand net ×2, 16 crowns' });
    expect(button.textContent).toBe('16\u00a0crowns');
    expect(button.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['two-coins'].d);
  });

  // Purpose: a fee or a room has no count, and is paid, not bought.
  it('takes another verb, and says no count where there is none', () => {
    render(<PriceButton verb="Pay" name="the end room" price="1 crown, 5 herons" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Pay the end room, 1 crown, 5 herons' })).toBeTruthy();
  });

  // Purpose: a double tap pays once.
  it('does nothing on a tap while its request is on its way, and is never disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<PriceButton name="Net" price="1 crown" busy onClick={onClick} />);
    const button = screen.getByRole<HTMLButtonElement>('button');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(false);
    rerender(<PriceButton name="Net" price="1 crown" onClick={onClick} />);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  // Purpose: where the first tap's answer is in before the second tap of a double tap, that tap still pays nothing.
  it('pays once on a double tap with a fast answer', () => {
    const onClick = vi.fn();
    render(<PriceButton name="Net" price="1 crown" onClick={onClick} />);
    const button = screen.getByRole('button');
    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 2 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
