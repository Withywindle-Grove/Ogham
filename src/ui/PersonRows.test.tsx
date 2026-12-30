// @vitest-environment jsdom
// The row to pick (page 105, 105-6; std-16; #2325). Its colours, columns and wrapping are checked in a real browser
// (tests/layout/giveSheet1672.spec.ts, hooksRumours1685.spec.ts). Invented people only. Purposes, each a plain sentence:
//   1. A row is a radio that says whether it is picked; a tap picks it.
//   2. Every row stands on the shared tile surface, so its look has one home.
//   3. The quiet second line is read after the name, with a space between; without one, nothing is drawn for it.
//   4. A row with no mark is words alone.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonRow, PersonRows } from './PersonRows.tsx';

afterEach(cleanup);

function draw() {
  const onPick = vi.fn();
  render(
    <PersonRows label="Who gets it">
      <PersonRow name="Wren of the Lantern Wardens" mark="W" checked onPick={() => undefined} />
      <PersonRow name="Old Tam, ferryman" line="Hireling" dashed mark="O" checked={false} onPick={onPick} />
    </PersonRows>,
  );
  return onPick;
}

describe('the row to pick', () => {
  // Purpose 1: the group has its name, each row says whether it is picked, and a tap asks for that row.
  it('is a radio that says whether it is picked', async () => {
    const onPick = draw();
    expect(screen.getByRole('radiogroup', { name: 'Who gets it' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    await userEvent.click(screen.getByRole('radio', { name: /Old Tam/ }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  // Purpose 2: picked or not, a row carries the shared surface's class.
  it('stands on the shared tile surface', () => {
    draw();
    expect(screen.getAllByRole('radio').every((r) => r.classList.contains('tile-surface'))).toBe(true);
  });

  // Purpose 3: the second line joins the spoken name as a word of its own, and a row without one draws none.
  it('reads the second line after the name, and draws none where there is none', () => {
    draw();
    expect(screen.getByRole('radio', { name: 'Old Tam, ferryman Hireling' }).querySelector('.person-row__line')?.textContent).toBe('Hireling');
    expect(screen.getByRole('radio', { name: 'Wren of the Lantern Wardens' }).querySelector('.person-row__line')).toBeNull();
  });

  // Purpose 4 (#2381): a row for a thing with no face, such as a month, is words alone, with no empty circle.
  it('draws no circle for a row with no mark', () => {
    render(<PersonRow name="Frostwane" line="winter" checked={false} onPick={() => undefined} />);
    expect(screen.getByRole('radio', { name: 'Frostwane winter' }).querySelector('.person-row__circle')).toBeNull();
  });
});
