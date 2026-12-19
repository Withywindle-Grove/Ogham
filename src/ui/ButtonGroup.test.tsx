// @vitest-environment jsdom
// The button group (la-4; LA2 of docs/specs/look-of-the-app.md; page 79, 79-4 G2). Seam B: the drawn part, read as a
// person reads it. Equal widths and one height are a real browser's to measure (tests/layout/buttonGroup.spec.ts).
// Invented words only. In plain words:
//   1. The buttons stand in one group, in the order given, and keep their own names and taps.
//   2. A count or a note stands in the row but outside the group, after it.
//   3. When a button's words don't fit its share of the row, the group becomes the list, in reading order.
//   4. The list goes back to the row once the words change and fit.
//   5. J2, the track (pt-38; page 85, 85-J): a named variant for a choice; a ✓ only where several can be chosen; the
//      default group keeps la-4's look.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ButtonGroup } from './ButtonGroup.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const three = (onPiece = vi.fn()) => (
  <>
    <button type="button" className="button-secondary button-secondary--small" onClick={onPiece}>+ Piece</button>
    <button type="button" className="button-secondary button-secondary--small">+ Picture</button>
    <button type="button" className="button-secondary button-secondary--small">Hide all</button>
  </>
);

const names = (el: Element) => [...el.querySelectorAll('button')].map((b) => b.textContent);

// jsdom draws nothing: a button whose words are wider than the button is faked by its two widths.
function overflowing(words: (b: HTMLElement) => boolean) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON' && words(this) ? 120 : 80;
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON' ? 80 : 300;
  });
}

describe('the button group', () => {
  it('draws the buttons as one group, in the order given, each keeping its own name and tap', () => {
    const onPiece = vi.fn();
    const { container } = render(<ButtonGroup>{three(onPiece)}</ButtonGroup>);
    const group = container.querySelector('.button-group')!;
    expect(names(group)).toEqual(['+ Piece', '+ Picture', 'Hide all']);
    expect(group.classList.contains('button-group--list')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '+ Piece' }));
    expect(onPiece).toHaveBeenCalledTimes(1);
  });

  it('puts a count or a note after the group, outside it', () => {
    const { container } = render(<ButtonGroup note="4 of 4 shown">{three()}</ButtonGroup>);
    const line = container.querySelector('.button-group-line')!;
    const group = line.querySelector('.button-group')!;
    const note = screen.getByText('4 of 4 shown');
    expect(group.contains(note)).toBe(false);
    expect(line.contains(note)).toBe(true);
    expect(group.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('becomes the list, in reading order, when a button’s words do not fit its share of the row', () => {
    overflowing((b) => b.textContent === '+ Picture');
    const { container } = render(<ButtonGroup>{three()}</ButtonGroup>);
    const group = container.querySelector('.button-group')!;
    expect(group.classList.contains('button-group--list')).toBe(true);
    expect(names(group)).toEqual(['+ Piece', '+ Picture', 'Hide all']);
  });

  it('goes back to the row once the words change and fit', () => {
    overflowing((b) => (b.textContent ?? '').length > 20);
    const long = <button type="button" className="button-secondary">Ask the Lantern Wardens again</button>;
    const short = <button type="button" className="button-secondary">Ask again</button>;
    const { container, rerender } = render(<ButtonGroup>{long}<button type="button" className="button-secondary">Leave</button></ButtonGroup>);
    const group = () => container.querySelector('.button-group')!;
    expect(group().classList.contains('button-group--list')).toBe(true);
    rerender(<ButtonGroup>{short}<button type="button" className="button-secondary">Leave</button></ButtonGroup>);
    expect(group().classList.contains('button-group--list')).toBe(false);
    expect(names(group())).toEqual(['Ask again', 'Leave']);
  });
});

describe('J2, the track', () => {
  const types = (onGear = vi.fn()) => (
    <>
      <button type="button" className="button-secondary button-secondary--small" aria-pressed="true">All</button>
      <button type="button" className="button-secondary button-secondary--small" aria-pressed="false" onClick={onGear}>Gear</button>
      <button type="button" className="button-secondary button-secondary--small" aria-pressed="false">Weapons</button>
    </>
  );

  it('keeps la-4’s look when no variant is named', () => {
    const { container } = render(<ButtonGroup>{three()}</ButtonGroup>);
    const group = container.querySelector('.button-group')!;
    expect(group.classList.contains('button-group--track')).toBe(false);
    expect(group.classList.contains('button-group--several')).toBe(false);
  });

  it('draws the track for a choice of one, with no ✓ mark, the buttons keeping their names, states and taps', () => {
    const onGear = vi.fn();
    const { container } = render(<ButtonGroup variant="track">{types(onGear)}</ButtonGroup>);
    const group = container.querySelector('.button-group')!;
    expect(group.classList.contains('button-group--track')).toBe(true);
    expect(group.classList.contains('button-group--several')).toBe(false);
    expect(names(group)).toEqual(['All', 'Gear', 'Weapons']);
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Gear' }));
    expect(onGear).toHaveBeenCalledTimes(1);
  });

  it('marks a group where several can be chosen, so each chosen one takes its ✓', () => {
    const { container } = render(<ButtonGroup variant="track" several>{types()}</ButtonGroup>);
    const group = container.querySelector('.button-group')!;
    expect(group.classList.contains('button-group--track')).toBe(true);
    expect(group.classList.contains('button-group--several')).toBe(true);
  });

  it('keeps the track on the group, not on the row, when a note stands beside it', () => {
    const { container } = render(<ButtonGroup variant="track" note="3 found">{types()}</ButtonGroup>);
    expect(container.querySelector('.button-group-line')!.classList.contains('button-group--track')).toBe(false);
    expect(container.querySelector('.button-group')!.classList.contains('button-group--track')).toBe(true);
  });
});
