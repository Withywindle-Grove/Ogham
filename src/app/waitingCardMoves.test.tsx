// @vitest-environment jsdom
// Moving a waiting card between its hosts (waitingCardMoves.ts). Invented words only. In plain words:
//   A card moved into a narrow host has its button group as the list at once, before the browser can paint (#1488);
//   moved back to a wide one, the group is the row again. A move is no draw and jsdom has no ResizeObserver, so only the
//   measure at the move can change the group here.
import { act, cleanup, render } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { moveCards } from './waitingCardMoves.ts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('measures the card’s button group in its new host at the move', () => {
  const host = (width: string) => {
    const el = document.body.appendChild(document.createElement('div'));
    el.dataset.width = width;
    return el;
  };
  const [wide, narrow] = [host('900'), host('300')];
  const card = document.createElement('div');
  wide.append(card);
  const widthOf = (el: HTMLElement) => Number(el.closest<HTMLElement>('[data-width]')?.dataset.width ?? 0);
  // jsdom lays nothing out: each of two buttons has half its host, and its words need 200 px.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON' ? widthOf(this) / 2 : widthOf(this);
  });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON' ? Math.max(200, widthOf(this) / 2) : widthOf(this);
  });
  render(
    createPortal(
      <ButtonGroup>
        <button type="button">Send back</button>
        <button type="button">Approve</button>
      </ButtonGroup>,
      card,
    ),
  );
  const listed = () => card.querySelector('.button-group')!.classList.contains('button-group--list');
  expect(listed()).toBe(false);
  act(() => moveCards(card, narrow));
  expect(listed()).toBe(true);
  act(() => moveCards(card, wide));
  expect(listed()).toBe(false);
});
