// @vitest-environment jsdom
// The Magic section's look and taps (sr-4): plain embers per level (lsc-6), a tab per kind, rows opening entries, the fold. Invented data.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MagicBlock } from './MagicBlock.tsx';
import { magicOf } from '../modules/characters/magic.ts';
import type { SpellEntry } from '../modules/characters/firstSpells.ts';

const spells = Array.from({ length: 10 }, (_, i) => ({ packEntryId: `s${i}`, name: `Charm ${i}`, data: { range: 'touch' } }));
const lists: SpellEntry[] = [
  { packEntryId: 'book-list', name: 'Lamp lore', data: { levels: [{ level: 1, spells: spells.map((s) => s.packEntryId) }] } },
  { packEntryId: 'glamours', name: 'Glamours', data: { levels: [{ level: 1, spells: ['hush'] }] } },
];
const klass: SpellEntry = { packEntryId: 'warden', name: 'Lantern Warden', data: { spellcasting: { listId: 'book-list', type: 'book', fromLevel: 1, firstSpells: { given: ['s0'] } } } };
const all = [...spells, { packEntryId: 'hush', name: 'Heron hush', data: {} }];
const magic = (book: string[], slots = [3, 2]) => magicOf({ klass, race: null, level: 3, book, prepared: [], slots, spells: all, lists })!;

describe('MagicBlock', () => {
  afterEach(cleanup);

  // Purpose (sr-4; lsc-6): the spells a day show as plain embers per level, the app's one uses mark, never numbers; a
  // screen reader hears the list "Spells a day", then "Level 1, 3 a day", the embers hidden.
  it('shows the spells a day as plain embers per level, not numbers; a screen reader hears the list "Spells a day", then "Level 1, 3 a day"', () => {
    render(<MagicBlock magic={magic([])} onOpen={() => {}} />);
    const levels = screen.getAllByRole('listitem').filter((li) => li.closest('.magic__levels'));
    expect(screen.getByRole('list', { name: 'Spells a day' })).toBeTruthy();
    expect(levels.map((li) => li.textContent)).toEqual(['Level 1, 3 a day', 'Level 2, 2 a day']);
    expect(levels.map((li) => li.querySelectorAll('.embers--plain .embers__ember').length)).toEqual([3, 2]);
    // The embers are hidden from a screen reader; the words say the same.
    for (const li of levels) expect(li.querySelector('.embers')!.getAttribute('aria-hidden')).toBe('true');
  });

  // Purpose (lsc-6; Francis, 2026-12-17): the spells a day's embers take the caster's kind, gold for divine and blue for
  // arcane, from the class's casting kind; a class with none is plain green.
  it('draws the spells a day in the caster’s colour: divine gold, arcane blue, else plain', () => {
    for (const [castingType, kind] of [['divine', 'divine'], ['arcane', 'arcane'], [undefined, 'plain']] as const) {
      const caster: SpellEntry = { ...klass, data: { spellcasting: { ...(klass.data.spellcasting as object), ...(castingType ? { castingType } : {}) } } };
      const { unmount } = render(<MagicBlock magic={magicOf({ klass: caster, race: null, level: 3, book: [], prepared: [], slots: [3, 2], spells: all, lists })!} onOpen={() => {}} />);
      const embers = [...document.querySelectorAll('.magic__levels .embers')];
      expect(embers).toHaveLength(2);
      for (const e of embers) expect(e.classList.contains(`embers--${kind}`)).toBe(true);
      unmount();
    }
  });

  it('leaves a spell level with no slots out ("never 1, 0, 0")', () => {
    render(<MagicBlock magic={magic([], [3, 2, 2, 0, 1, 1])} onOpen={() => {}} />);
    const levels = screen.getAllByRole('listitem').filter((li) => li.closest('.magic__levels'));
    expect(levels.map((li) => /^Level (\d)/.exec(li.textContent!)?.[1])).toEqual(['1', '2', '3', '5', '6']);
  });

  it('shows a tab per kind of magic, the first pressed; a tap on another shows its spells, and a row opens its spell', () => {
    const onOpen = vi.fn();
    render(<MagicBlock magic={magic(['s0', 'hush'])} onOpen={onOpen} />);
    expect(screen.getByRole('button', { name: 'Spell book: 1' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Charm 0/ }).textContent).toContain('given');
    fireEvent.click(screen.getByRole('button', { name: 'Glamours: 1' }));
    expect(screen.queryByRole('button', { name: /^Charm 0/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Heron hush/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ name: 'Heron hush' }));
  });

  it('says so on an empty tab rather than showing nothing', () => {
    render(<MagicBlock magic={magic([])} onOpen={() => {}} />);
    expect(screen.getByText('No spells in your book yet.')).toBeTruthy();
  });

  it('folds a tab of more than eight after eight, "2 more" showing the rest in place', () => {
    render(<MagicBlock magic={magic(spells.map((s) => s.packEntryId))} onOpen={() => {}} />);
    expect(screen.queryByRole('button', { name: /^Charm 9/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2 more' }));
    expect(screen.getByRole('button', { name: /^Charm 9/ })).toBeTruthy();
  });

  it('shows a lone kind of magic as a heading, not a one-button tab row', () => {
    const glamourOnly = magicOf({ klass: { packEntryId: 'wisp-caller', name: 'Wisp Caller', data: { spellcasting: { listId: 'glamours', fromLevel: 1 } } }, race: null, level: 1, book: ['hush'], prepared: [], slots: [], spells: all, lists })!;
    render(<MagicBlock magic={glamourOnly} onOpen={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Glamours: 1' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Kinds of magic' })).toBeNull();
  });
});
