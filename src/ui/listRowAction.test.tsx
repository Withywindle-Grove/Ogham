// @vitest-environment jsdom
// The List row's action (ic-1, ic-2, #1130): the button at the row's end, with an icon and without. Invented names only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ICON_SET } from './iconSet.ts';
import { ListRow } from './parts.tsx';

afterEach(cleanup);

describe('the List row’s action (ic-2)', () => {
  // Purpose: an action with an icon is the shared stacked button, the icon at the left of the word, named for the thing.
  it('draws an action with an icon as the stacked button', () => {
    render(<ListRow title="Ember ward" onOpen={vi.fn()} action="Use" actionLabel="Use Ember ward" actionIcon="pointing" onAction={vi.fn()} />);
    const use = screen.getByRole('button', { name: 'Use Ember ward' });
    for (const name of ['stacked-button', 'button-secondary', 'list-row__action']) expect(use.classList.contains(name)).toBe(true);
    expect([...use.children].map((child) => child.tagName.toLowerCase())).toEqual(['svg', 'span']);
    expect(use.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.pointing.d);
    expect(use.querySelector('span')!.textContent).toBe('Use');
  });

  // Purpose: anywhere on the row but the action opens the entry; the action acts on its own.
  it('opens from the row and acts from the button, never both', async () => {
    const person = userEvent.setup();
    const onOpen = vi.fn();
    const onAction = vi.fn();
    render(<ListRow title="Ember ward" openLabel="Ember ward, 1 of 2 left" onOpen={onOpen} action="Use" actionLabel="Use Ember ward" actionIcon="pointing" onAction={onAction} />);
    await person.click(screen.getByRole('button', { name: 'Ember ward, 1 of 2 left' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
    await person.click(screen.getByRole('button', { name: 'Use Ember ward' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  // Purpose: a row with an action but no icon keeps the small word button.
  it('draws an action with no icon as the small word button', () => {
    render(<ListRow title="Ember ward" sub="1 of 2 left" onOpen={vi.fn()} action="Use" actionLabel="Use Ember ward" onAction={vi.fn()} />);
    const use = screen.getByRole('button', { name: 'Use Ember ward' });
    expect([...use.classList].sort()).toEqual(['button-secondary', 'button-secondary--small', 'list-row__action']);
    expect(use.querySelector('svg')).toBeNull();
    expect(use.textContent).toBe('Use');
  });
});
