// @vitest-environment jsdom
// The find card's hold on the tabs off the Pack (`useTabFindCard`, FindCardHost.tsx; p45-19, FD10b): what moves the page
// and what does not. jsdom lays nothing out, so the test says where the parts stand: a holder whose top is 100 px down
// the page, the card at its top, the tab's first row under the card. Purposes:
//   1. A draw that comes after the reader scrolled, before the scroll event is heard, leaves her scroll alone (#1849: it
//      put the page back where it was, at its top).
//   2. A card that grows while she is scrolled down scrolls the page by its growth, so the row stays under her eye, also
//      when she scrolled just before it; a card that goes scrolls it back by as much.
//   3. At the very top a card that grows scrolls nothing: it pushes the page down where she sees it (FD10b).
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { useTabFindCard } from './FindCardHost.tsx';
import type { PlayerFinds } from './packFinds.ts';

vi.mock('./services.ts', () => ({ db: null, missingSettings: [], registry: {} }));

const HOLDER_TOP = 100;
let scroll = 0;
let card = 0;

beforeEach(() => {
  scroll = 0;
  card = 0;
  Object.defineProperty(document, 'scrollingElement', {
    configurable: true,
    value: {
      get scrollTop() {
        return scroll;
      },
      set scrollTop(to: number) {
        scroll = to;
      },
    },
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    // A `display: contents` wrapper has no box: every browser reads it as all zeros, wherever the page is scrolled to.
    if (getComputedStyle(this).display === 'contents') return new DOMRect(0, 0, 0, 0);
    const top = HOLDER_TOP - scroll + (this.id === 'row' ? card : 0);
    return new DOMRect(0, top, 300, 40);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'scrollingElement');
});

const finds = { entries: [], names: new Map(), coinWords: () => '', when: () => '', readAt: '2026-01-01T00:00:00Z', character: 'wren' } as unknown as PlayerFinds;

function Tab() {
  const shown = useTabFindCard({ db: {} as Db, user: {} as CurrentUser, finds, onSeen: () => undefined, onOpenPack: () => undefined });
  return (
    <div>
      {/* As the Player screen draws it: the card's own parent is a wrapper with no box. */}
      <div style={{ display: 'contents' }}>
        {shown}
        <p id="row">Hit points</p>
      </div>
    </div>
  );
}

const rowTop = () => document.getElementById('row')!.getBoundingClientRect().top;

it('a draw after a scroll whose event is not heard yet leaves the scroll alone', () => {
  const page = render(<Tab />);
  scroll = 35;
  page.rerender(<Tab />);
  expect(scroll).toBe(35);
});

it('a card that grows while she is scrolled down scrolls by its growth, and back when it goes', () => {
  card = 101;
  const page = render(<Tab />);
  scroll = 35;
  const was = rowTop();
  card = 193;
  page.rerender(<Tab />);
  expect(scroll).toBe(127);
  expect(rowTop()).toBe(was);
  card = 0;
  scroll = 300;
  const before = HOLDER_TOP - scroll + 193;
  page.rerender(<Tab />);
  expect(scroll).toBe(107);
  expect(rowTop()).toBe(before);
});

it('at the very top a card that grows scrolls nothing', () => {
  const page = render(<Tab />);
  card = 101;
  page.rerender(<Tab />);
  expect(scroll).toBe(0);
});
