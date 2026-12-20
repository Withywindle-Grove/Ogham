// @vitest-environment jsdom
// The top row's host (#1461; topRowAway.ts, useTopRowAway): what a scroll, a new item waiting and an open menu do to a
// real element. The pure steps are in topRowAway.test.ts; the real screen in tests/layout/topRowAway.spec.ts.
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLD_AGAIN_AFTER } from './headerFoldRules.ts';
import { useTopRowAway } from './topRowAway.ts';
import { scrollIntoViewOwn } from '../ui/ownScroll.ts';

function Row({ alerts, open = false, menu = false }: { alerts: readonly string[]; open?: boolean; menu?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const away = useTopRowAway(row, true, alerts);
  return (
    <div ref={row} data-away={away ? 'yes' : 'no'}>
      {open && <div role="dialog" aria-label="Log" />}
      {menu && (
        <button type="button" aria-expanded="true">
          Menu
        </button>
      )}
    </div>
  );
}

function scrollTo(y: number) {
  act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  });
}

const awayNow = (view: ReturnType<typeof render>) => view.container.firstElementChild?.getAttribute('data-away');

beforeEach(() => {
  // A frame at once; its id 0 says none is waiting, as the host reads it after the step has run.
  vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => {
    step(0);
    return 0;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
});

describe('useTopRowAway', () => {
  // Purpose: what hangs below the bar (the Compact strip) goes with the row (Francis, 20 Dec, "Strip goes away too"), so a
  // menu open there holds the whole row in view like one of the bar's own.
  it('is held by a menu open in what hangs below the bar', () => {
    function WithBelow() {
      const row = useRef<HTMLDivElement>(null);
      const away = useTopRowAway(row, true, []);
      return (
        <div ref={row} data-away={away ? 'yes' : 'no'}>
          <div className="top-row__below">
            <button type="button" aria-expanded="true">
              Season
            </button>
          </div>
        </div>
      );
    }
    const view = render(<WithBelow />);
    scrollTo(900);
    expect(awayNow(view)).toBe('no');
  });

  // Purpose: while one of its menus is open (its button says so, aria-expanded), a scroll down never slides the row away.
  it('stays while one of its menus is open', () => {
    const view = render(<Row alerts={[]} menu />);
    scrollTo(900);
    scrollTo(1200);
    expect(awayNow(view)).toBe('no');
  });

  // Purpose: the app's own move of the page (scrollIntoViewOwn: a Rules group landing on its heading, 400 px up) leaves
  // the slid-away row away, where a person's scroll up as long brings it back; a person's scroll up from there does. A
  // mark whose move the person scrolled past before it was read counts for nothing. (The browser sends the move's
  // scroll event after the mark, as here.)
  it("stays away on the app's own move, and comes back on the person's next scroll up", () => {
    const view = render(<Row alerts={[]} />);
    scrollTo(900);
    expect(awayNow(view)).toBe('yes');
    const heading = document.createElement('div');
    const landsAt = (y: number) => () => Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    heading.scrollIntoView = landsAt(500);
    scrollIntoViewOwn(heading, { block: 'start' });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    expect(awayNow(view)).toBe('yes');
    scrollTo(300);
    expect(awayNow(view)).toBe('no');
    scrollTo(900);
    heading.scrollIntoView = landsAt(700);
    scrollIntoViewOwn(heading, { block: 'start' });
    scrollTo(500);
    expect(awayNow(view)).toBe('no');
  });

  // Purpose: a new item waiting brings the slid-away row back; an item going does not.
  it('comes back for a new item only', () => {
    const view = render(<Row alerts={['urgent:light']} />);
    scrollTo(900);
    expect(awayNow(view)).toBe('yes');
    view.rerender(<Row alerts={['urgent:light', 'notice:1']} />);
    expect(awayNow(view)).toBe('no');
    scrollTo(900 + FOLD_AGAIN_AFTER);
    expect(awayNow(view)).toBe('yes');
    view.rerender(<Row alerts={['notice:1']} />);
    expect(awayNow(view)).toBe('yes');
  });

  // Purpose: while a pop-up drawn inside the row is open (the Log or Reference panel, role "dialog"), a scroll down
  // never slides the row away from under it.
  it('stays while a pop-up inside it is open', () => {
    const view = render(<Row alerts={[]} open />);
    scrollTo(900);
    scrollTo(1200);
    expect(awayNow(view)).toBe('no');
    view.rerender(<Row alerts={[]} />);
    scrollTo(1200 + FOLD_AGAIN_AFTER);
    expect(awayNow(view)).toBe('yes');
  });
});
