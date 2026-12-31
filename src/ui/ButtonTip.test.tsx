// @vitest-environment jsdom
// Page 92 part 2, ⚑ 10 (2026-12-17; frames 92-8, 92-P3; hr10-1): a refusal the app knows at once is a pop-up from the
// tapped button, not a toast and not a centred pop-up. It stays until the next tap anywhere, which closes it and does
// nothing else; Escape closes it; it goes when its button leaves the page.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBlockedSheet } from './BlockedSheet.tsx';
import { ButtonTip } from './ButtonTip.tsx';
import { tappedButton } from './onScreen.ts';
import { tipPlace } from './useAnchored.ts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let rested = 0;
function Camp({ withButton = true, shown = true }: { withButton?: boolean | 'tapped'; shown?: boolean }) {
  const { sheet, explain } = useBlockedSheet();
  return (
    <>
      {shown && (
        <button
          type="button"
          aria-disabled="true"
          onClick={(e) => (withButton === 'tapped' ? explain('Only someone in the camp can cook.', 'Odo is on watch outside it.', tappedButton()) : explain('Only someone in the camp can cook.', 'Odo is on watch outside it.', withButton ? e.currentTarget : null))}
        >
          Cook
        </button>
      )}
      <button type="button" onClick={() => (rested += 1)}>
        Rest
      </button>
      {sheet}
    </>
  );
}

describe('the pop-up from the button', () => {
  // Purpose: given the tapped button, explain says the refusal beside it as a status (heard at once): the reason in bold,
  // then the second line; no centred pop-up opens, and the button that is only blocked keeps its tap (aria-disabled).
  it('says the refusal beside the button as a status, not as a centred pop-up', async () => {
    render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    const tip = screen.getByRole('status');
    expect(tip.querySelector('strong')!.textContent).toBe('Only someone in the camp can cook.');
    expect(tip.textContent).toBe('Only someone in the camp can cook.Odo is on watch outside it.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: with `null` for the button, explain opens the centred pop-up as before.
  it('opens the centred pop-up when null is given for the button', async () => {
    render(<Camp withButton={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    expect(screen.getByRole('dialog', { name: 'Only someone in the camp can cook.' })).not.toBeNull();
  });

  // Purpose (review Important 5, #1357): from a part that passes no event, `tappedButton()` finds the control just
  // tapped and explain says the refusal beside it, not as a centred pop-up.
  it('says the refusal beside the control `tappedButton()` finds when no event is passed', async () => {
    render(<Camp withButton="tapped" />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    expect(screen.getByRole('status').querySelector('strong')!.textContent).toBe('Only someone in the camp can cook.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: the next tap anywhere closes it, and that tap does not act (Rest is not run).
  it('closes at the next tap, which does nothing else', async () => {
    rested = 0;
    render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rest' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(rested).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Rest' }));
    expect(rested).toBe(1);
  });

  // Purpose: a tap on the pop-up itself is a tap too: it closes it.
  it('closes at a tap on itself', async () => {
    render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    await userEvent.click(screen.getByRole('status'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose: Escape closes it.
  it('closes at Escape', async () => {
    render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose: when its button leaves the page, it goes too (it never points at nothing).
  it('goes when its button leaves the page', async () => {
    const { rerender } = render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    expect(screen.getByRole('status')).not.toBeNull();
    // The page drops the button without a tap (a change from elsewhere); the pop-up hears it a moment later.
    rerender(<Camp shown={false} />);
    await act(async () => undefined);
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose (#1537): a tap that closes it leaves no timer behind, while the pop-up is open, after it closes and after
  // it is unmounted, so nothing of it can run once the page is gone.
  it('leaves no timer behind when a tap closes it or it is unmounted', () => {
    vi.useFakeTimers();
    try {
      render(<Camp />);
      fireEvent.click(screen.getByRole('button', { name: 'Cook' }));
      expect(screen.getByRole('status')).not.toBeNull();
      // The opening click's own turn ends (`tappedButton()` forgets it), so only timers set from here are counted.
      vi.runOnlyPendingTimers();
      expect(vi.getTimerCount()).toBe(0);
      const rest = screen.getByRole('button', { name: 'Rest' });
      act(() => {
        fireEvent.pointerDown(rest);
      });
      fireEvent.pointerUp(rest);
      expect(screen.queryByRole('status')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
      cleanup();
      expect(vi.getTimerCount()).toBe(0);
      // Its click comes after the unmount and takes the swallow down, so it does not reach the next test.
      fireEvent.click(document.body);
    } finally {
      vi.useRealTimers();
    }
  });

  // Purpose (#1537): with no timer, the wait still holds: a touch screen's late click within the wait is taken, and the
  // first tap after the wait acts.
  it('takes a late click within the wait, and lets the first tap after the wait act', () => {
    vi.useFakeTimers();
    try {
      rested = 0;
      render(<Camp />);
      fireEvent.click(screen.getByRole('button', { name: 'Cook' }));
      const rest = screen.getByRole('button', { name: 'Rest' });
      act(() => {
        fireEvent.pointerDown(rest);
      });
      fireEvent.pointerUp(rest);
      vi.advanceTimersByTime(300);
      fireEvent.mouseDown(rest);
      fireEvent.mouseUp(rest);
      fireEvent.click(rest);
      expect(rested).toBe(0);
      // A press the browser took over (a scroll) brought no click: after the wait, the next tap acts.
      fireEvent.click(screen.getByRole('button', { name: 'Cook' }));
      act(() => {
        fireEvent.pointerDown(rest);
      });
      fireEvent.pointerCancel(rest);
      vi.advanceTimersByTime(700);
      fireEvent.mouseDown(rest);
      fireEvent.mouseUp(rest);
      fireEvent.click(rest);
      expect(rested).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  // Purpose: a reason with no second line is the bold reason alone, with no empty line under it.
  it('draws the reason alone when there is no second line', () => {
    const one = document.createElement('button');
    document.body.append(one);
    render(<ButtonTip title="Pick one first." why="" anchor={one} onClose={() => undefined} />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('Pick one first.');
    one.remove();
  });
});

describe('where the pop-up stands', () => {
  const box = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width });

  // Purpose: above the button when there is room above, as 92-8 draws it (Cook at the foot of the screen).
  it('stands above the button when there is room', () => {
    const at = tipPlace({ button: box(700, 24, 120, 44), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.side).toBe('above');
    expect(at.top).toBe(700 - 12 - 80);
    expect(at.left).toBe(24);
  });

  // Purpose (#2401): given the part of the page it is opened from, it stays inside that part's sides, and ends where the
  // button there ends; without it, inside the screen's margins only.
  it("keeps inside the sides of the page's part it is opened from", () => {
    const at = { button: box(700, 1016, 132, 56), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 };
    expect(tipPlace({ ...at, within: { left: 32, right: 1148 } }).left).toBe(1148 - 280);
    expect(tipPlace({ ...at, button: box(700, 24, 132, 56), within: { left: 32, right: 1148 } }).left).toBe(32);
    expect(tipPlace(at).left).toBe(1180 - 16 - 280);
  });

  // Purpose: below the button when there is no room above (a button near the screen's top), whichever side has room.
  it('stands below the button when there is no room above', () => {
    const at = tipPlace({ button: box(40, 24, 120, 44), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.side).toBe('below');
    expect(at.top).toBe(40 + 44 + 12);
  });

  // Purpose: it never runs off the right edge: a button at the right keeps the pop-up inside the margin, and its point
  // still aims at the button's middle.
  it('keeps inside the screen at the right, pointing at the button', () => {
    const at = tipPlace({ button: box(700, 1100, 64, 44), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.left).toBe(1180 - 16 - 280);
    expect(at.point).toBe(1100 + 32 - at.left);
  });

  // Purpose (#2080): a button narrower than the pop-up is always aimed at, even close to the pop-up's edge; only a
  // wider one may be pointed at from the pop-up's own middle.
  it('aims at a small button at the right edge of the screen', () => {
    const at = tipPlace({ button: box(700, 1150, 24, 44), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.left).toBe(884);
    expect(at.point).toBe(278);
  });

  // Purpose (#2080; docs/06, Pop-up from the button): on a button a little wider than itself the button's middle is still under the pop-up, so its
  // point aims there, not at the pop-up's own middle.
  it("aims at the button's middle while that is under the pop-up", () => {
    const at = tipPlace({ button: box(700, 48, 358, 44), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.left).toBe(48);
    expect(at.point).toBe(179);
  });

  // Purpose (#1671): on a button whose middle is past the pop-up (a place's box of words) its point stands at the
  // pop-up's own middle; aimed at the button's middle it stood outside the pop-up, or on its round corner.
  it("points from its own middle when the button's middle is past it, or under its round corner", () => {
    const corner = tipPlace({ button: box(700, 48, 524, 84), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(corner.point).toBe(140);
    const at = tipPlace({ button: box(700, 48, 612, 84), tip: { width: 280, height: 80 }, view: { width: 1180, height: 820 }, margin: 16, gap: 12 });
    expect(at.left).toBe(48);
    expect(at.point).toBe(140);
  });

  // Purpose: the live part reads the button's place: a button low on the screen gets the pop-up above it.
  it('the part itself stands above a button low on the screen', () => {
    const button = document.createElement('button');
    document.body.append(button);
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ ...box(700, 24, 120, 44), x: 24, y: 700, toJSON: () => ({}) } as DOMRect);
    render(<ButtonTip title="Pick one first." why="" anchor={button} onClose={() => undefined} />);
    expect(screen.getByRole('status').closest('[data-side]')!.getAttribute('data-side')).toBe('above');
    fireEvent.scroll(window);
    button.remove();
  });
});
