// @vitest-environment jsdom
// The find card's hold on the tabs off the Pack (`useTabFindCard`, FindCardHost.tsx; p45-19, FD10b): what moves the page
// and what does not. jsdom lays nothing out, so the test says where the parts stand: a page whose first part stands
// 100 px down, the card at its top, the tab's first row under the card. Purposes:
//   1. A draw that comes after the reader scrolled, before the scroll event is heard, leaves her scroll alone (#1849: it
//      put the page back where it was, at its top).
//   2. A card that grows while she is scrolled down scrolls the page by its growth, so the row stays under her eye, also
//      when she scrolled just before it; a card that goes scrolls it back by as much.
//   3. The same when the browser cuts the scroll in the middle of the draw, to a part of it or to the very top, as
//      WebKit does while the card's rows are swapped (#1849).
//   4. At the very top a card that grows scrolls nothing: it pushes the page down where she sees it (FD10b).
import { cleanup, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { useTabFindCard } from './FindCardHost.tsx';
import type { PlayerFinds } from './packFinds.ts';

vi.mock('./services.ts', () => ({ db: null, missingSettings: [], registry: {} }));

const TOP = 100;
/** The page's scroll, and the card's height as the page shows it now. */
let scroll = 0;
let shownCard = 0;

beforeEach(() => {
  scroll = 0;
  shownCard = 0;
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
    return new DOMRect(0, TOP - scroll + (this.id === 'row' ? shownCard : 0), 300, 40);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'scrollingElement');
});

const finds = { entries: [], names: new Map(), coinWords: () => '', when: () => '', readAt: '2026-01-01T00:00:00Z', character: 'wren' } as unknown as PlayerFinds;

/** The browser's part of a draw: the card takes its new height, and the scroll is cut to at most `cutTo`. */
function Browser({ card, cutTo }: { card: number; cutTo: number }) {
  useLayoutEffect(() => {
    shownCard = card;
    scroll = Math.min(scroll, cutTo);
  });
  return null;
}

function Tab({ card = 0, cutTo = Infinity }: { card?: number; cutTo?: number }) {
  const shown = useTabFindCard({ db: {} as Db, user: {} as CurrentUser, finds, onSeen: () => undefined, onOpenPack: () => undefined });
  return (
    <div>
      {/* As the Player screen draws it: the card's own parent is a wrapper with no box. */}
      <div style={{ display: 'contents' }}>
        <Browser card={card} cutTo={cutTo} />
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
  const page = render(<Tab card={101} />);
  scroll = 193;
  const was = rowTop();
  page.rerender(<Tab card={193} />);
  expect(scroll).toBe(285);
  expect(rowTop()).toBe(was);
  page.rerender(<Tab card={0} />);
  expect(scroll).toBe(92);
  expect(rowTop()).toBe(was);
});

it('the row keeps its place when the browser cuts the scroll in the middle of the draw', () => {
  const page = render(<Tab card={101} />);
  for (const [at, cutTo] of [
    [193, 148],
    [35, 0],
  ] as const) {
    page.rerender(<Tab card={101} />);
    scroll = at;
    const was = rowTop();
    page.rerender(<Tab card={193} cutTo={cutTo} />);
    expect(rowTop()).toBe(was);
    expect(scroll).toBe(at + 92);
  }
});

it('at the very top a card that grows scrolls nothing', () => {
  const page = render(<Tab />);
  page.rerender(<Tab card={101} />);
  expect(scroll).toBe(0);
});
