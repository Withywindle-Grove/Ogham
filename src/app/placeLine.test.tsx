// @vitest-environment jsdom
// A player's town line (`TownLine`; invented words only): nothing before the GM shows a place in town; then the town's
// name with the shown places, in the order the database gives them, each open or closed. (The old PlaceLine that this file
// tested went with the old place card, #1693: a player's place is `PlayersPlaceCard`, playersPlaceCard.test.tsx.)
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SceneTown } from '../modules/expedition/townPlaces.ts';
import { TownLine } from './TownScreen.tsx';

afterEach(() => {
  cleanup();
});

const town = (names: string[]): SceneTown => ({ group: 1, name: 'Reedmouth', places: names.map((name, i) => ({ key: `place:${i}`, name, kind: '', open: i === 0 })) });

describe('TownLine', () => {
  // Purpose: with nothing shown a player reads no line at all (no words that say more exists); then the name and only
  // the places shown, in their order.
  it('shows nothing before the GM shows a place, then the name with the shown places in order', () => {
    const { container, rerender } = render(<TownLine town={null} rules={null} named />);
    expect(container.innerHTML).toBe('');
    rerender(<TownLine town={town([])} rules={null} named />);
    expect(container.innerHTML).toBe('');
    rerender(<TownLine town={town(['The Eel and Lantern', 'The net loft'])} rules={null} named />);
    expect(screen.getByRole('heading', { name: 'Reedmouth' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual(['The Eel and Lantern', 'The net loft']);
    expect(screen.getAllByRole('listitem').map((li) => /Open$/.test(li.textContent ?? ''))).toEqual([true, false]);
  });
});
