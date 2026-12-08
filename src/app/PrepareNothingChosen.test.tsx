// @vitest-environment jsdom
// Prepare with nothing chosen (FX2-12, #753 review; page 72, 72-P6): the level line stays as built, "None chosen", not
// the frame's "0 of 3 prepared" (Francis, 7 Dec 2026: A; docs/09-new/fx2-753-prepare-list.md). Invented names: Brother
// Alder; Mire lamp, Mending hands, Candle ward.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { prepareView } from '../modules/characters/magicView.ts';
import { PrepareSheet } from './PrepareScreen.tsx';

afterEach(() => cleanup());

const NAMES = new Map([
  ['lamp', 'Mire lamp'],
  ['hands', 'Mending hands'],
  ['ward', 'Candle ward'],
]);
const nothing = () => {};

describe('Prepare with nothing chosen (72-P6, as built)', () => {
  // Purpose: a caster choosing from the whole list, with nothing chosen yet, reads "Level 1, 3 a day. None chosen",
  // never "0 of 3 prepared", and sees every spell as its own row at 0 with no name marked chosen.
  it('says "None chosen" and lists every spell at 0, none marked chosen', () => {
    const view = prepareView({ prepared: [], chosen: [] }, [3], new Map([[1, ['hands', 'ward', 'lamp']]]), undefined, { wholeList: true });
    render(
      <PrepareSheet who="Brother Alder" view={view} nameOf={(spell) => NAMES.get(spell) ?? spell} lineOf={() => ''} levelTitle={(level) => `Level ${level}`} emptyBook={false} onMore={nothing} onFewer={nothing} onPick={nothing} onOpen={nothing} onClose={nothing} />,
    );
    const prepare = within(screen.getByRole('dialog', { name: 'Prepare' }));
    const level = prepare.getByRole('region', { name: 'Level 1' });
    expect(within(level).getByText('Level 1, 3 a day. None chosen')).toBeTruthy();
    expect(prepare.queryByText(/of \d+ prepared/)).toBeNull();
    expect(within(level).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Mending hands', 'Candle ward', 'Mire lamp']);
    expect(level.querySelector('.prepare__chosen')).toBeNull();
  });
});
