// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SectionNav } from '../ui/SectionNav.tsx';
import { TopRow } from './TopRow.tsx';

afterEach(cleanup);

const tabs = (
  <SectionNav
    label="Main"
    variant="bar"
    tabs={[
      { id: 'player', name: 'Player', icon: 'crown' },
      { id: 'scene', name: 'Scene', icon: 'scene' },
      { id: 'pack', name: 'Pack', icon: 'sack' },
    ]}
    current="player"
    onSelect={() => undefined}
  />
);

describe('the top row’s tabs (mpa-2, mpa-3; #1167)', () => {
  // Purpose: the screen's tabs stand first in the top bar, in their own group (the one with the hairline after it),
  // and the back link follows them.
  it('places the tabs first in the standard bar, before the back link', () => {
    const { container } = render(<TopRow standard worded back="The Storm Lantern Road" title="Brannoch Fenward" onBack={() => undefined} tabs={tabs} />);
    const lead = container.querySelector('.top-row__lead');
    expect(lead?.classList.contains('top-row__lead--tabs')).toBe(true);
    const group = lead?.firstElementChild;
    expect(group?.className).toBe('top-row__tabs');
    expect(group?.querySelector('nav')).toBe(screen.getByRole('navigation', { name: 'Main' }));
    expect(group?.nextElementSibling).toBe(screen.getByRole('button', { name: 'Back to The Storm Lantern Road' }));
  });

  // Purpose: the plain top row (the GM's campaign screen's) takes the tabs the same way: first, then the back link.
  it('places the tabs first in the plain top row too', () => {
    const { container } = render(<TopRow back="Your campaigns" onBack={() => undefined} tabs={tabs} />);
    const lead = container.querySelector('.top-row__lead--tabs');
    expect(lead?.firstElementChild?.className).toBe('top-row__tabs');
    expect(lead?.lastElementChild?.textContent).toBe('‹ Your campaigns');
  });

  // Purpose: a screen that gives no tabs keeps its top row as it was, with no empty group.
  it('draws no tab group without tabs', () => {
    const { container } = render(<TopRow standard worded back="The Storm Lantern Road" onBack={() => undefined} />);
    expect(container.querySelector('.top-row__tabs')).toBeNull();
    expect(container.querySelector('.top-row__lead--tabs')).toBeNull();
  });
});
