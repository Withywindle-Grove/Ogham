// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { goersOf, useTownPicks } from './townPicks.ts';

const wren = { id: 'wren' };
const moss = { id: 'moss' };
const picksOf = (user = 'gm', campaign = 'c1', town = 't1') => renderHook(() => useTownPicks(user, campaign, town));

// Purpose: a circle picked on the map is picked on the page behind it at once, and a second tap lets it go on both.
it('shares the picks of a town between its screens', () => {
  const [map, page] = [picksOf(), picksOf()];
  act(() => map.result.current.toggle('wren'));
  expect([...page.result.current.picked]).toEqual(['wren']);
  act(() => page.result.current.toggle('wren'));
  expect(map.result.current.picked.size).toBe(0);
});

// Purpose: a page opened after the pick has it, and another town, campaign or person on the same device does not.
it('keeps the picks for one person, campaign and town', () => {
  const first = picksOf('gm', 'c2', 't2');
  act(() => first.result.current.toggle('moss'));
  first.unmount();
  expect([...picksOf('gm', 'c2', 't2').result.current.picked]).toEqual(['moss']);
  for (const other of [picksOf('gm', 'c2', 't3'), picksOf('gm', 'c3', 't2'), picksOf('player', 'c2', 't2')]) expect(other.result.current.picked.size).toBe(0);
});

// Purpose: after a move nobody is picked, so the next move does not take the last one's characters.
it('is empty after a move', () => {
  const picks = picksOf('gm', 'c4', 't4');
  act(() => picks.result.current.toggle('wren'));
  act(() => picks.result.current.toggle('moss'));
  act(() => picks.result.current.clear());
  expect(picks.result.current.picked.size).toBe(0);
});

// Purpose: with circles picked only they go; with none, or only one who can't go picked, everybody who can goes.
it('says who goes', () => {
  expect(goersOf([wren, moss], new Set(['moss']))).toEqual([moss]);
  expect(goersOf([wren, moss], new Set())).toEqual([wren, moss]);
  expect(goersOf([wren], new Set(['moss']))).toEqual([wren]);
});
