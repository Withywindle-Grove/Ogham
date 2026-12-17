// @vitest-environment jsdom
// The embers as the uses mark (lsc-6, lsc-b3; spec light-speed-charge, seam 2; frames 91-E1 and 91-E2, approved
// 2026-12-17). Every count of uses in the shared parts draws the Magic tab's embers, in the plain verdigris unless the
// magic is arcane or divine. Invented names only. Purposes, each a plain sentence:
//   1. A trait chip with uses draws a plain ember a use left and a cold ring a use spent; its name for a screen reader
//      still says what is left.
//   2. The trait sheet's use dots draw an ember a use left and a cold ring a use spent, and keep their taps: a tap on an
//      ember spends one, a tap on a ring gives one back (lsc-b3).
//   3. The full sheet's spells a day draw embers in the caster's kind (plain for a caster with no kind), a screen reader
//      still hearing "Level 1, 3 a day".
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MagicBlock } from './MagicBlock.tsx';
import { TraitChips, UseDots } from './parts.tsx';
import { magicOf } from '../modules/characters/magic.ts';
import type { SpellEntry } from '../modules/characters/firstSpells.ts';

afterEach(cleanup);

const marks = (root: Element) => [...root.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

describe('the embers as the uses mark (lsc-6)', () => {
  it('draws a trait chip’s uses as plain embers, its name still saying what is left', () => {
    render(
      <TraitChips
        groups={[{ id: 'class', title: 'Calling, Lantern keeper', chips: [{ key: 'c1', name: 'Ward the light', uses: 3, spent: 2, drawback: false, laterLevel: null, label: 'Ward the light, 3 uses each rest, 1 of 3 left' }] }]}
        onOpen={() => {}}
      />,
    );
    const chip = screen.getByRole('button', { name: 'Ward the light, 3 uses each rest, 1 of 3 left: open its entry' });
    expect(marks(chip)).toEqual(['ember', 'ring', 'ring']);
    expect(chip.querySelector('.embers')!.classList.contains('embers--plain')).toBe(true);
    expect(chip.querySelector('.embers')!.getAttribute('aria-hidden')).toBe('true');
    expect(chip.textContent).not.toContain('●');
  });

  it('draws the use dots as embers and keeps their taps (lsc-b3)', () => {
    const onChange = vi.fn();
    render(<UseDots name="Ember ward" uses={3} spent={1} onChange={onChange} />);
    const group = screen.getByRole('group', { name: 'Ember ward: 2 of 3 left' });
    expect(marks(group)).toEqual(['ember', 'ember', 'ring']);
    expect(group.querySelector('.embers--plain')).not.toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Use Ember ward' })[0]!);
    expect(onChange).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Give back a use of Ember ward' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('draws the spells a day as embers in the caster’s kind, heard as "Level 1, 3 a day"', () => {
    const lists: SpellEntry[] = [{ packEntryId: 'book-list', name: 'Lamp lore', data: { levels: [{ level: 1, spells: ['s0'] }] } }];
    const klass: SpellEntry = { packEntryId: 'warden', name: 'Lantern Warden', data: { spellcasting: { listId: 'book-list', type: 'book', fromLevel: 1 } } };
    const magic = magicOf({ klass, race: null, level: 3, book: [], prepared: [], slots: [3], spells: [{ packEntryId: 's0', name: 'Charm', data: {} }], lists })!;
    const { unmount } = render(<MagicBlock magic={magic} kind="arcane" onOpen={() => {}} />);
    const level = screen.getAllByRole('listitem').find((li) => li.closest('.magic__levels'))!;
    expect(level.textContent).toBe('Level 1, 3 a day');
    expect(marks(level)).toEqual(['ember', 'ember', 'ember']);
    expect(level.querySelector('.embers--arcane')).not.toBeNull();
    unmount();
    render(<MagicBlock magic={magic} onOpen={() => {}} />);
    expect(document.querySelector('.magic__levels .embers--plain')).not.toBeNull();
  });
});
