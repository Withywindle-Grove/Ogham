// @vitest-environment jsdom
// cef-9 (creation-entry-format, sitting A, 2026-12-06; frame 70-F4), seam 2: an Option row whose entry has nothing
// beyond its short line shows no ⓘ; the entry pop-up's empty line reads the same function. Invented content only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntryPanel, PickRow } from './creation.tsx';
import { BookTypeScope } from './Dialog.tsx';

afterEach(cleanup);

const empty = { headings: [] };
const full = { headings: [{ label: 'Rules', text: 'Mends any net by dusk.' }] };

function rows(onPick = vi.fn(), onOpen = vi.fn()) {
  render(
    <BookTypeScope.Provider value>
      <PickRow name="Fen courier" blurb="Carried the post across the fens." picked={false} onPick={() => {}} onOpen={() => {}} entry={full} />
      <PickRow name="Net mender" blurb="Knots, and the gossip that goes with them." picked={false} onPick={onPick} onOpen={onOpen} entry={empty} />
    </BookTypeScope.Provider>,
  );
  return { onPick, onOpen };
}

const rowOf = (name: string) => screen.getByRole('checkbox', { name: `Pick ${name}` }).closest('.pick-row') as HTMLElement;

describe('a row whose entry has nothing more (cef-9)', () => {
  it('shows no ⓘ, and its name is not a button', () => {
    // Purpose: a player sees no ⓘ to tap for nothing, and a screen reader hears no "open" action.
    rows();
    const row = rowOf('Net mender');
    expect(row.querySelector('button.pick-row__body')).toBeNull();
    expect(screen.queryByRole('button', { name: /Net mender/ })).toBeNull();
    expect(row.querySelector('.pick-row__name')!.textContent).toBe('Net mender');
    expect(row.querySelector('.pick-row__name .icon')).toBeNull();
    // Its only button is Pick.
    expect(row.querySelectorAll('button')).toHaveLength(1);
  });

  it('picks with Pick, and a tap on its name or lines opens nothing', async () => {
    // Purpose: picking works as on any row, and the text no longer opens an empty pop-up.
    const { onPick, onOpen } = rows();
    const user = userEvent.setup();
    const row = rowOf('Net mender');
    await user.click(row.querySelector('.pick-row__name')!);
    await user.click(screen.getByText('Knots, and the gossip that goes with them.'));
    expect(onOpen).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
    await user.click(screen.getByRole('checkbox', { name: 'Pick Net mender' }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('a row whose entry has more keeps its ⓘ and opens its entry', async () => {
    // Purpose: cef-9 drops the ⓘ only where there is nothing to read.
    const onOpen = vi.fn();
    render(
      <BookTypeScope.Provider value>
        <PickRow name="Eel smoker" blurb="Smoke and salt." picked={false} onPick={() => {}} onOpen={onOpen} entry={full} />
      </BookTypeScope.Provider>,
    );
    const name = screen.getByRole('button', { name: /Eel smoker/ });
    // The ⓘ stands right after the name it explains (Francis, 2026-12-29; #2396).
    expect(name.querySelector('.pick-row__name')!.lastElementChild!.classList.contains('icon')).toBe(true);
    expect(name.querySelector('.pick-row__name')!.firstChild!.textContent).toBe('Eel smoker');
    await userEvent.setup().click(name);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('a closed row keeps its ⓘ even with an empty entry: its entry says why and asks the GM', async () => {
    // Purpose: a not-allowed row (cw-8) still opens to explain itself.
    const onOpen = vi.fn();
    render(<PickRow name="Marsh Chaplain" fit={[{ text: 'Not open to stone kin', warn: true }]} picked={false} closed onPick={() => {}} onOpen={onOpen} entry={empty} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Marsh Chaplain/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('a row given no entry keeps its ⓘ as before', () => {
    // Purpose: a caller that passes no entry sees no change.
    render(<PickRow name="Eel smoker" picked={false} onPick={() => {}} onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: /Eel smoker/ }).querySelector('.icon')).not.toBeNull();
  });
});

describe('the entry pop-up and the row agree (cef-9)', () => {
  it('says "nothing more" exactly for the entry the row shows no ⓘ for', () => {
    // Purpose: the pop-up's empty line and the row read the one function, in the book type and out of it.
    for (const book of [true, false]) {
      const { unmount } = render(
        <BookTypeScope.Provider value={book}>
          <EntryPanel name="Net mender" source="Fen Rules, p. 31" headings={[]} onClose={() => {}} asSheet />
          <EntryPanel name="Eel smoker" headings={full.headings} onClose={() => {}} asSheet />
        </BookTypeScope.Provider>,
      );
      expect(screen.getByText('Your setting says nothing more about Net mender.')).toBeTruthy();
      expect(screen.queryByText('Your setting says nothing more about Eel smoker.')).toBeNull();
      unmount();
    }
  });
});
