// @vitest-environment jsdom
// The party circle (S12; page 16 T10), circles only (#1128). Purposes:
//   A circle shows the circle alone: the initials (or portrait), and no name, hit points, bar, light words or
//   statuses beside it; a screen reader hears its label, the name and what this viewer may see.
//   A lit light keeps its ring and its flame badge (#1128, point 1); a light near its end keeps the warning look.
//   A tap opens the character's details (point 3).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { PartyCircle, type CircleLight } from './PartyCircle.tsx';

afterEach(() => cleanup());

const NAME = 'Bartholomew Reedwater-Finch of the Lower Fens';
const circle = (light: CircleLight | null, onOpen = () => undefined) =>
  render(
    <PartyCircle db={{} as Db} campaignId="campaign-1" name={NAME} initials="B" portraitAssetId={null} light={light} label={`${NAME}, 0 of 999 hit points, Bog-sick. Details`} onOpen={onOpen} />,
  );

describe('the party circle, circles only', () => {
  it('shows the initials alone, and says the name and figures only to a screen reader', () => {
    const { container } = circle(null);
    const button = screen.getByRole('button', { name: `${NAME}, 0 of 999 hit points, Bog-sick. Details` });
    expect(button.textContent).toBe('B');
    expect(container.querySelector('.hp-bar')).toBeNull();
    expect(container.textContent).not.toContain('999');
    expect(container.textContent).not.toContain('Bog-sick');
    expect(container.querySelector('.party-circle__ring')).toBeNull();
    expect(container.querySelector('.party-circle__badge')).toBeNull();
  });

  it("keeps a lit light's ring and flame badge, and the warning look near its end", () => {
    const { container, unmount } = circle({ name: 'Torch', fraction: 0.5, low: false });
    expect(container.querySelector('.party-circle--lit')).not.toBeNull();
    expect(container.querySelector('.party-circle__ring')).not.toBeNull();
    expect(container.querySelector('.party-circle__badge')).not.toBeNull();
    expect(container.querySelector('.party-circle--low')).toBeNull();
    expect(container.textContent).not.toContain('Torch');
    unmount();
    const low = circle({ name: 'Torch', fraction: 0.1, low: true });
    expect(low.container.querySelector('.party-circle--low')).not.toBeNull();
  });

  it('opens the details on a tap', async () => {
    const onOpen = vi.fn();
    circle(null, onOpen);
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
