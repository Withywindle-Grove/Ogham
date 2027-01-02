// @vitest-environment jsdom
// Page 92 part 2, ⚑ 10 (2026-12-17; frames 92-8, 92-P3; hr10-1): a refusal the app knows at once is a pop-up from the
// tapped button, not a toast and not a centred pop-up. It stays until the next tap anywhere, which closes it; on another
// button that tap also does what the button says (Francis, 2026-12-31, #2755); Escape closes it; it goes when its button
// leaves the page.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBlockedSheet } from './BlockedSheet.tsx';
import { ButtonAsk } from './ButtonAsk.tsx';
import { ButtonTip } from './ButtonTip.tsx';
import { controlAt, tappedButton } from './onScreen.ts';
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

  // Purpose (#2755): one tap on another button closes it and does what that button says, once.
  it('closes at a tap on another button, which also acts', async () => {
    rested = 0;
    render(<Camp />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rest' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(rested).toBe(1);
  });

  // Purpose (#2755): a tap on empty space only closes it: what lies there does not hear the tap.
  it('closes at a tap on empty space, which does nothing else', async () => {
    const heard = vi.fn();
    render(
      <div data-testid="page" onClick={heard}>
        <Camp />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    heard.mockClear();
    await userEvent.click(screen.getByTestId('page'));
    expect(screen.queryByRole('status')).toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });

  // Purpose (#2755): a tap on the button that opened it closes it and does not open it again; the tap after that does.
  it('closes at a tap on its own button, and does not open again in the same tap', async () => {
    render(<Camp />);
    const cook = screen.getByRole('button', { name: 'Cook' });
    await userEvent.click(cook);
    await userEvent.click(cook);
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(cook);
    expect(screen.getByRole('status')).not.toBeNull();
  });

  // Purpose (#2755): a tap on its own button also does what that button says now: a second try that goes through is made
  // at once; one that is refused in other words says those; one that fails again after a wait says so again.
  it('lets its own button act in the closing tap', async () => {
    const answers = ['Nothing to cook.', 'Nothing to cook.', 'The fire is out.', null, 'later', 'later'];
    let fail = () => {};
    const cooked = vi.fn();
    function Pot() {
      const { sheet, explain } = useBlockedSheet();
      const cook = async (button: Element) => {
        const answer = answers.shift();
        if (answer === null) return cooked();
        if (answer !== 'later') return explain(answer!, '', button);
        // Until the test lets the save fail: a timer could run out before the test looks.
        await new Promise<void>((done) => (fail = done));
        explain('Couldn’t save that. Try again.', '', button);
      };
      return (
        <>
          <button type="button" onClick={(e) => void cook(e.currentTarget)}>
            Cook
          </button>
          {sheet}
        </>
      );
    }
    render(<Pot />);
    const cook = screen.getByRole('button', { name: 'Cook' });
    const says = () => screen.queryByRole('status')?.textContent ?? null;
    const seen: (string | null)[] = [];
    for (let tap = 0; tap < 2; tap += 1) {
      await userEvent.click(cook);
      seen.push(says());
    }
    expect(seen).toEqual(['Nothing to cook.', null]);
    await userEvent.click(cook);
    expect(says()).toBe('The fire is out.');
    await userEvent.click(cook);
    expect([says(), cooked.mock.calls.length]).toEqual([null, 1]);
    await userEvent.click(cook);
    act(() => fail());
    expect(await screen.findByText('Couldn’t save that. Try again.')).not.toBeNull();
    await userEvent.click(cook);
    expect(says()).toBeNull();
    act(() => fail());
    expect(await screen.findByText('Couldn’t save that. Try again.')).not.toBeNull();
  });

  // Purpose (#2755): the label of a box counts as the box: a tap on it does not open the same words again.
  it('does not open again at a tap on the label of the box it points at', async () => {
    function Torch() {
      const { sheet, explain } = useBlockedSheet();
      return (
        <>
          <label>
            Torch
            <input type="checkbox" checked={false} onChange={(e) => explain('One at a time.', '', e.currentTarget)} />
          </label>
          {sheet}
        </>
      );
    }
    render(<Torch />);
    await userEvent.click(screen.getByText('Torch'));
    expect(screen.getByRole('status')).not.toBeNull();
    await userEvent.click(screen.getByText('Torch'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose (#2755): Enter in a form's field sends the form while the pop-up stands at the form's button.
  it('lets Enter in a field send the form', async () => {
    const user = userEvent.setup();
    const sent: string[] = [];
    function Invite() {
      const { sheet, explain } = useBlockedSheet();
      const button = useRef<HTMLButtonElement>(null);
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sent.push('sent');
            if (sent.length === 1) explain('Couldn’t save that. Try again.', '', button.current);
          }}
        >
          <input aria-label="Name" />
          <button ref={button} type="submit">
            Invite
          </button>
          {sheet}
        </form>
      );
    }
    render(<Invite />);
    await user.type(screen.getByLabelText('Name'), 'Odo{Enter}');
    expect(screen.getByRole('status')).not.toBeNull();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('status')).toBeNull();
    expect(sent).toHaveLength(2);
  });

  // Purpose (#2755): an error that comes back while a finger is down on a button stays: that tap's click does not close
  // what nobody has read yet.
  it('stays when it opens in the middle of a tap', () => {
    const onClose = vi.fn();
    render(<Camp />);
    const rest = screen.getByRole('button', { name: 'Rest' });
    fireEvent.pointerDown(rest);
    render(<ButtonTip title="Couldn’t save that. Try again." why="" anchor={screen.getByRole('button', { name: 'Cook' })} onClose={onClose} />);
    fireEvent.pointerUp(rest);
    fireEvent.click(rest, { detail: 1 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(rest);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose (#2755): by the keyboard it is the same: Enter or Space on another button closes it and acts; on its own
  // button Enter closes it, and Enter held down there neither closes it nor opens it again and again.
  it('follows the same rule by the keyboard', async () => {
    rested = 0;
    const user = userEvent.setup();
    render(<Camp />);
    const cook = screen.getByRole('button', { name: 'Cook' });
    cook.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('status')).not.toBeNull();
    expect(fireEvent.keyDown(cook, { key: 'Enter', repeat: true })).toBe(false);
    expect(screen.getByRole('status')).not.toBeNull();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('status')).toBeNull();
    for (const [at, press] of ['{Enter}', ' '].entries()) {
      cook.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('status')).not.toBeNull();
      await user.tab();
      await user.keyboard(press);
      expect(screen.queryByRole('status')).toBeNull();
      expect(rested).toBe(at + 1);
    }
  });

  // Purpose (#2755): a scroll or a drag that starts on another button closes it and presses nothing, and the button hears
  // its press as always, so a drag from there starts; the next tap acts.
  it('closes at a scroll that starts on another button, which is not pressed', () => {
    rested = 0;
    const pressed = vi.fn();
    render(
      <div onPointerDown={pressed}>
        <Camp />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cook' }));
    const rest = screen.getByRole('button', { name: 'Rest' });
    expect(fireEvent.pointerDown(rest)).toBe(true);
    fireEvent.pointerCancel(rest);
    expect(screen.queryByRole('status')).toBeNull();
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(rested).toBe(0);
    fireEvent.click(rest);
    expect(rested).toBe(1);
  });

  // Purpose (#2755): a scroll, or a drag let go elsewhere, that starts on its own button closes it too and presses nothing.
  it.each(['pointerCancel', 'pointerUp'] as const)('closes at a press on its own button that is no tap (%s)', (end) => {
    const cooked = vi.fn();
    render(<button onClick={cooked}>Cook</button>);
    const cook = screen.getByRole('button', { name: 'Cook' });
    const onClose = vi.fn();
    render(<ButtonTip title="Nothing to cook." why="" anchor={cook} onClose={onClose} />);
    fireEvent.pointerDown(cook);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent[end](end === 'pointerUp' ? document.body : cook);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cooked).not.toHaveBeenCalled();
  });

  // Purpose (#2547, #2755): a pop-up that took the focus gives it back to its button when Escape closes it, but not when
  // the key press that closed it was on another button: that one keeps it.
  it('gives the focus back to its button, but never takes it from another button that was pressed', async () => {
    function Pot() {
      const [at, setAt] = useState<Element | null>(null);
      const close = useCallback(() => setAt(null), []);
      return (
        <>
          <button onClick={(e) => setAt(e.currentTarget)}>Cook</button>
          <button>Rest</button>
          {at && <ButtonTip title="Pick these first." why="Wood and water" anchor={at} onClose={close} takeFocus />}
        </>
      );
    }
    const user = userEvent.setup();
    render(<Pot />);
    const cook = screen.getByRole('button', { name: 'Cook' });
    const rest = screen.getByRole('button', { name: 'Rest' });
    await user.click(cook);
    expect(document.activeElement).toBe(screen.getByRole('status').closest('[data-side]'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(cook);
    await user.click(cook);
    act(() => rest.focus());
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(rest);
  });

  // Purpose (#2755): two pop-ups at one button both close at a tap on it, and neither opens again in that tap.
  it('closes two pop-ups of one button, and opens neither again', async () => {
    function Pot() {
      const first = useBlockedSheet();
      const second = useBlockedSheet();
      return (
        <>
          <button
            type="button"
            onClick={(e) => {
              first.explain('Nothing to cook.', '', e.currentTarget);
              second.explain('The fire is out.', '', e.currentTarget);
            }}
          >
            Cook
          </button>
          {first.sheet}
          {second.sheet}
        </>
      );
    }
    render(<Pot />);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    expect(screen.getAllByRole('status')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Cook' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Purpose (#2755): a link in words and a box that opens in place count as buttons for the closing tap, but a refusal
  // with no button given still never points at them.
  it('counts a link and a summary as buttons for the closing tap only', () => {
    render(
      <>
        <span role="link" tabIndex={0}>
          Torch
        </span>
        <details>
          <summary tabIndex={0}>More</summary>
        </details>
      </>,
    );
    for (const it of [screen.getByRole('link'), screen.getByText('More')]) {
      expect(controlAt(it)).toBe(it);
      it.focus();
      expect(document.activeElement).toBe(it);
      expect(tappedButton()).toBeNull();
    }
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
      // Empty space: the tap that is taken from the page.
      act(() => {
        fireEvent.pointerDown(document.body);
      });
      fireEvent.pointerUp(document.body);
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
  // first tap after the wait acts. On empty space, whose tap is taken (#2755).
  it('takes a late click within the wait, and lets the first tap after the wait act', () => {
    vi.useFakeTimers();
    try {
      rested = 0;
      render(<Camp />);
      const cook = screen.getByRole('button', { name: 'Cook' });
      const rest = screen.getByRole('button', { name: 'Rest' });
      fireEvent.click(cook);
      act(() => {
        fireEvent.pointerDown(document.body);
      });
      fireEvent.pointerUp(document.body);
      vi.advanceTimersByTime(300);
      // The late click finds a button that has come to the finger since: it is not pressed.
      fireEvent.mouseDown(rest);
      fireEvent.mouseUp(rest);
      fireEvent.click(rest);
      expect(screen.queryByRole('status')).toBeNull();
      expect(rested).toBe(0);
      // A press the browser took over (a scroll) brought no click: after the wait, the next tap acts.
      fireEvent.click(cook);
      act(() => {
        fireEvent.pointerDown(document.body);
      });
      fireEvent.pointerCancel(document.body);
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

  // Purpose (#2544): a field or its label that the pop-up would cover above the button sends it below; one beside it or
  // higher up does not, and with no room below it stays above.
  it('stands below the button rather than over a field, where it fits there', () => {
    const at = { button: box(400, 24, 327, 56), tip: { width: 343, height: 90 }, view: { width: 375, height: 812 }, margin: 16, gap: 12 };
    const name = box(320, 40, 295, 44);
    expect(tipPlace(at).side).toBe('above');
    expect(tipPlace({ ...at, clear: [name] })).toMatchObject({ side: 'below', top: 400 + 56 + 12 });
    expect(tipPlace({ ...at, clear: [box(200, 40, 295, 44)] }).side).toBe('above');
    expect(tipPlace({ ...at, clear: [box(320, 365, 10, 44)] }).side).toBe('above');
    expect(tipPlace({ ...at, view: { width: 375, height: 560 }, clear: [name] }).side).toBe('above');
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

  // Purpose (#2544): only the pop-up of a blocked button keeps clear of its form's fields. The question from the button,
  // which shares its place, stands above the same button in the same form, as before.
  it("keeps clear of its form's fields; the question from the button keeps its place", () => {
    const at = (rect: ReturnType<typeof box>) => ({ ...rect, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect;
    const form = document.createElement('form');
    const field = form.appendChild(document.createElement('input'));
    const button = form.appendChild(document.createElement('button'));
    document.body.append(form);
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue(at(box(330, 24, 300, 44)));
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(at(box(400, 24, 120, 44)));
    const side = () => document.querySelector('[data-side]')!.getAttribute('data-side');
    // jsdom lays nothing out: the pop-up's own box.
    const real = HTMLDivElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLDivElement) {
      return this.classList.contains('button-tip') ? at(box(0, 0, 280, 80)) : real.call(this);
    });
    render(<ButtonTip title="Name it first." why="" anchor={button} onClose={() => undefined} />);
    expect(side()).toBe('below');
    cleanup();
    render(<ButtonAsk title="Both hands full." question="Which do you replace?" answers={[]} anchor={button} onPick={() => undefined} onClose={() => undefined} />);
    expect(side()).toBe('above');
    form.remove();
  });
});
