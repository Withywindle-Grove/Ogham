// @vitest-environment jsdom
// Page 92 part 2, ⚑ 10 (2026-12-17; frames 92-8, 92-P3; hr10-1): a refusal the app knows at once is a pop-up from the
// tapped button, not a toast and not a centred pop-up. It stays until the next tap anywhere, which closes it and does
// nothing else; Escape closes it; it goes when its button leaves the page.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBlockedSheet } from './BlockedSheet.tsx';
import { ButtonTip, tipPlace } from './ButtonTip.tsx';
import { tappedButton } from './onScreen.ts';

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
