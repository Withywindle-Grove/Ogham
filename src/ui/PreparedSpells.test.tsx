// @vitest-environment jsdom
// The prepared spells' list (specs/magic-tab.md, MGT6, #2141; page 104, 104-A1 to A7). Invented spells only. What a
// screen shows of it (widths, colours, targets) is checked in tests/layout/magic-tab.spec.ts. Purposes:
//   1. Two cards, the left one filled first, so an odd spell stands at the left; one spell makes one card.
//   2. A row's spoken name holds its castings and its line; a spell that never runs out has no count and no ember.
//   3. A tap on the row opens the spell and a tap on Cast casts it: never both. The row's own star is a third button.
//   4. A blocked row's Cast looks unavailable, and still answers.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreparedSpells, type PreparedSpell } from './PreparedSpells.tsx';

afterEach(cleanup);

const spell = (name: string, more: Partial<PreparedSpell> = {}): PreparedSpell => ({ key: name, name, line: 'Level 1, Touch', embers: { left: 1, spent: 0 }, blocked: false, ...more });

function draw(spells: PreparedSpell[]) {
  const onOpen = vi.fn();
  const onCast = vi.fn();
  render(<PreparedSpells spells={spells} kind="arcane" star={(key) => <button type="button">Pin {key}</button>} onOpen={onOpen} onCast={onCast} />);
  return { onOpen, onCast };
}
const cards = () => screen.getAllByRole('list').map((card) => within(card).getAllByRole('listitem').map((row) => row.querySelector('.prepared-spell__name')!.textContent));

describe('the prepared spells', () => {
  it('fill the left card first', () => {
    draw(['Glimmer', 'Hush', 'Mire lamp'].map((name) => spell(name)));
    expect(cards()).toEqual([['Glimmer', 'Hush'], ['Mire lamp']]);
  });

  it('make one card of one spell', () => {
    draw([spell('Glimmer')]);
    expect(cards()).toEqual([['Glimmer']]);
  });

  it('say their castings and their line; one that never runs out has no count and no ember', () => {
    draw([spell('Glimmer', { embers: { left: 1, spent: 2 } }), spell('Reed whistle', { line: 'Glimmer, at will', embers: null })]);
    expect(screen.getByRole('button', { name: 'Glimmer, 1 of 3 left today, Level 1, Touch' }).querySelectorAll('.embers__spent')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Reed whistle, Glimmer, at will' }).querySelector('.embers')).toBeNull();
  });

  it('open from the row and cast from Cast, never both, with the star a button of its own', async () => {
    const user = userEvent.setup();
    const { onOpen, onCast } = draw([spell('Glimmer')]);
    await user.click(screen.getByRole('button', { name: /^Glimmer, / }));
    expect([onOpen.mock.calls, onCast.mock.calls]).toEqual([[['Glimmer']], []]);
    await user.click(screen.getByRole('button', { name: 'Cast Glimmer' }));
    await user.click(screen.getByRole('button', { name: 'Pin Glimmer' }));
    expect([onOpen.mock.calls, onCast.mock.calls]).toEqual([[['Glimmer']], [['Glimmer']]]);
  });

  it('keep a blocked row’s Cast tappable, though it looks unavailable', async () => {
    const { onCast } = draw([spell('Hush', { embers: { left: 0, spent: 1 }, blocked: true }), spell('Glimmer')]);
    const cast = screen.getByRole('button', { name: 'Cast Hush' });
    expect(cast.getAttribute('aria-disabled')).toBe('true');
    expect(cast.hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Cast Glimmer' }).hasAttribute('aria-disabled')).toBe(false);
    await userEvent.setup().click(cast);
    expect(onCast).toHaveBeenCalledWith('Hush');
  });
});
