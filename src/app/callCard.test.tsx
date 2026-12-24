// @vitest-environment jsdom
// The find card's place, last in the players' prompt slot (K18d, p45-23; CallCard.tsx). The revealed result's card, in the
// same file, has its own tests (revealedCard.test.tsx). Invented words.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FindInPromptSlot } from './CallCard.tsx';

afterEach(cleanup);

const find = (
  <section className="find-card">
    <h3>New in your pack</h3>
    <button type="button">Got it: New in your pack</button>
  </section>
);
/** The slot, with a hook's tile elsewhere on the page and another button before it. */
const page = (shown: typeof find | null) => (
  <>
    <button type="button">Elsewhere</button>
    <FindInPromptSlot find={shown} />
    <button type="button" className="notice-tile__away">
      Got it: A call to adventure, for the party
    </button>
  </>
);

describe("the find card's place in the prompt slot", () => {
  // Purpose: with nothing found the live region is already on the page, empty, so the session's first find is a change
  // inside a region the screen reader already watches, and it arrives in that same element.
  it('keeps one empty live region, and the first find arrives inside it', () => {
    const { container, rerender } = render(<FindInPromptSlot find={null} />);
    const live = screen.getByRole('status');
    expect(live.textContent).toBe('');
    expect(container.querySelector('.calls-slot--empty')).toBeTruthy();
    rerender(<FindInPromptSlot find={find} />);
    expect(screen.getByRole('status')).toBe(live);
    expect(live.querySelector('.find-card')).toBeTruthy();
    expect(container.querySelector('.calls-slot--empty')).toBeNull();
  });

  // Purpose: the find's "Got it" goes with its card; focus, fallen to the page, moves to the first notice tile's button,
  // so a keyboard keeps its place (#1689).
  it('hands the focus to the first notice tile once the find goes', () => {
    const { rerender } = render(page(find));
    screen.getByRole('button', { name: 'Got it: New in your pack' }).focus();
    rerender(page(null));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Got it: A call to adventure/ }));
  });

  // Purpose: a player who has moved on elsewhere meanwhile keeps their focus.
  it('leaves the focus alone where the player has moved on', () => {
    const { rerender } = render(page(find));
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    rerender(page(null));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
});
