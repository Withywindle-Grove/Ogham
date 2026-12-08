// @vitest-environment jsdom
// Prepare as drawn (PrepareSheet; dec-8 C, mockup magic/06): Francis's three fixes of 2026-11-18. Invented names: Wren,
// Brother Alder; Mire lamp, Mending hands, Candle ward, Still water.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { prepareView } from '../modules/characters/magicView.ts';
import { PrepareSheet } from './PrepareScreen.tsx';

afterEach(() => cleanup());

const NAMES = new Map([
  ['lamp', 'Mire lamp'],
  ['hands', 'Mending hands'],
  ['ward', 'Candle ward'],
  ['still', 'Still water'],
]);
const at = (spell: string, level: number) => ({ spell, level });
const nothing = () => {};

function draw(who: string, view: ReturnType<typeof prepareView>, emptyBook = false, firstSpellsOpen = false) {
  render(
    <PrepareSheet
      who={who}
      view={view}
      nameOf={(spell) => NAMES.get(spell) ?? spell}
      lineOf={() => ''}
      levelTitle={(level) => `Level ${level}`}
      emptyBook={emptyBook}
      firstSpellsOpen={firstSpellsOpen}
      onMore={nothing}
      onFewer={nothing}
      onPick={nothing}
      onOpen={nothing}
      onClose={nothing}
    />,
  );
  return within(screen.getByRole('dialog', { name: 'Prepare' }));
}

describe('Prepare lists every spell (FX2-12, #753; fx2-14; page 72, 72-C1 and P6)', () => {
  // Purpose (seam 2): a caster choosing from the whole list sees every spell as its own row with its stepper, in the
  // order as built (the chosen first, then the rest as given), and no folded "N more at level 1" row.
  it('every spell of the whole list is its own row with its stepper, the chosen first, and nothing folded', () => {
    const view = prepareView({ prepared: [], chosen: [at('still', 1)] }, [2], new Map([[1, ['hands', 'ward', 'still', 'lamp']]]), undefined, { wholeList: true });
    const prepare = draw('Brother Alder', view);
    const level = prepare.getByRole('region', { name: 'Level 1' });
    expect(within(level).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Still water', 'Mending hands', 'Candle ward', 'Mire lamp']);
    expect(level.querySelector('details')).toBeNull();
    expect(prepare.queryByText(/more at level/)).toBeNull();
  });

  // Purpose (seam 2, finding 12): a spell chosen once or more has its name bold; a spell not chosen does not.
  it('a chosen spell’s name is bold and an unchosen one’s is not', () => {
    const view = prepareView({ prepared: [], chosen: [at('hands', 1), at('hands', 1)] }, [2], new Map([[1, ['hands', 'ward']]]), undefined, { wholeList: true });
    const prepare = draw('Brother Alder', view);
    expect(prepare.getByText('Mending hands').closest('.prepare__chosen')).not.toBeNull();
    expect(prepare.getByText('Candle ward').closest('.prepare__chosen')).toBeNull();
  });

  // Purpose (seam 2, 72-C2 as built): − on a spell at 0 stays a button and asks for its pop-up (onFewer), never greyed.
  it('− at 0 stays tappable and asks for its pop-up', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    const view = prepareView({ prepared: [], chosen: [] }, [1], new Map([[1, ['ward']]]), undefined, { wholeList: true });
    render(
      <PrepareSheet who="Brother Alder" view={view} nameOf={(spell) => NAMES.get(spell) ?? spell} lineOf={() => ''} levelTitle={(level) => `Level ${level}`} emptyBook={false} onMore={nothing} onFewer={(step) => asked.push(step.spell)} onPick={nothing} onOpen={nothing} onClose={nothing} />,
    );
    const less = screen.getByRole('button', { name: 'Less Candle ward' });
    expect(less.hasAttribute('disabled')).toBe(false);
    await user.click(less);
    expect(asked).toEqual(['ward']);
  });
});

describe('Prepare as drawn: the three fixes of 2026-11-18', () => {

  // Purpose (fix 2): a level with slots and nothing to choose says so in one short line under its level line, with no
  // stepper and no second line; a level that has spells doesn't say it.
  it('a level with nothing to choose says so in one line', () => {
    const view = prepareView({ prepared: [], chosen: null }, [1, 1], new Map([[1, ['lamp']], [2, []]]));
    const prepare = draw('Wren', view);
    const two = prepare.getByRole('region', { name: 'Level 2' });
    expect(within(two).getByText('Level 2, 1 a day. None chosen')).toBeTruthy();
    expect(within(two).getByText('Nothing to choose at level 2.')).toBeTruthy();
    expect(within(two).queryAllByRole('group')).toEqual([]);
    expect(two.querySelectorAll('p')).toHaveLength(1);
    const one = prepare.getByRole('region', { name: 'Level 1' });
    expect(within(one).getByRole('group', { name: 'Mire lamp' })).toBeTruthy();
    expect(within(one).queryByText(/Nothing to choose/)).toBeNull();
  });

  // Purpose (fix 3): an empty spell book shows its note alone: no level line, no "Nothing to choose" line, and the
  // foot says "Saved as you go" without counting slots still empty.
  it('an empty book shows its note with no level line and no "slot still empty"', () => {
    const view = prepareView({ prepared: [], chosen: null }, [1], new Map([[1, []]]));
    const prepare = draw('Wren', view, true);
    expect(prepare.getByText('No spells in your book yet. Your GM adds one when you learn it.')).toBeTruthy();
    expect(prepare.queryByRole('region', { name: 'Level 1' })).toBeNull();
    expect(prepare.queryByText(/a day\./)).toBeNull();
    expect(prepare.queryByText(/Nothing to choose/)).toBeNull();
    expect(prepare.getByText('Saved as you go')).toBeTruthy();
    expect(prepare.queryByText(/still empty/)).toBeNull();
  });

  // Purpose (round 3's review, Important): a book emptied while a spell is still chosen never hides that spell. The
  // note shows, and under it the chosen spell's level with its stepper, so the player sees what the next rest makes
  // ready and − can take it out; a level with nothing in it is left out, as the note already says the book is empty.
  it('an empty book with a spell still chosen keeps that spell, its level line and its stepper', () => {
    const view = prepareView({ prepared: [], chosen: [at('lamp', 1)] }, [2, 1], new Map([[1, []], [2, []]]));
    const prepare = draw('Wren', view, true);
    expect(prepare.getByText('No spells in your book yet. Your GM adds one when you learn it.')).toBeTruthy();
    const one = within(prepare.getByRole('region', { name: 'Level 1' }));
    expect(one.getByText('Level 1, 2 a day. 1 chosen')).toBeTruthy();
    const stepper = within(one.getByRole('group', { name: 'Mire lamp' }));
    expect(stepper.getByText('1')).toBeTruthy();
    expect(stepper.getByRole('button', { name: 'Less Mire lamp' })).toBeTruthy();
    expect(prepare.queryByRole('region', { name: 'Level 2' })).toBeNull();
    expect(prepare.queryByText(/Nothing to choose/)).toBeNull();
  });

  // Purpose (round 3's review, nit 2; the driver's call): the foot counts only the slots of levels that have something
  // to tap, so "Nothing to choose at level 2." is never followed by "2 slots still empty".
  it('the foot leaves out the slots of a level with nothing to choose', () => {
    const levels = new Map([[1, ['lamp']], [2, []]]);
    const open = draw('Wren', prepareView({ prepared: [], chosen: null }, [1, 2], levels));
    expect(open.getByText('Nothing to choose at level 2.')).toBeTruthy();
    expect(open.getByText('Saved as you go. 1 slot still empty')).toBeTruthy();
    cleanup();
    const full = draw('Wren', prepareView({ prepared: [], chosen: [at('lamp', 1)] }, [1, 2], levels));
    expect(full.getByText('Nothing to choose at level 2.')).toBeTruthy();
    expect(full.getByText('Saved as you go')).toBeTruthy();
    expect(full.queryByText(/still empty/)).toBeNull();
  });
});

describe('Prepare while the first spells are open (fsr-9, fsr-10; page 46, 46B)', () => {
  const levels = new Map([[1, ['lamp', 'ward']], [2, []]]);

  // Purpose: the first line says a choice is ready at once, in "your" words, and the foot counts the slots still empty
  // with what to do before a cast: 2, 1 and none; a level with nothing to choose isn't counted.
  it('says the first line and the foot for 2, 1 and no slots empty', () => {
    const two = draw('Wren', prepareView({ prepared: [], chosen: null }, [2, 1], levels), false, true);
    expect(two.getByText('Until your first cast or rest, what you choose is ready at once.')).toBeTruthy();
    expect(two.queryByText(/next rest/)).toBeNull();
    expect(two.getByText('Ready as you choose. 2 slots still empty: fill them before you cast.')).toBeTruthy();
    cleanup();
    const one = draw('Wren', prepareView({ prepared: [at('lamp', 1)], chosen: null }, [2, 1], levels), false, true);
    expect(one.getByText('Ready as you choose. 1 slot still empty: fill it before you cast.')).toBeTruthy();
    cleanup();
    const none = draw('Wren', prepareView({ prepared: [at('lamp', 1), at('ward', 1)], chosen: null }, [2, 1], levels), false, true);
    expect(none.getByText('Ready as you choose')).toBeTruthy();
    expect(none.queryByText(/still empty/)).toBeNull();
  });

  // Purpose: no "Same as yesterday" while open, even with spells ready (there is no yesterday); closed, it is offered.
  it('offers no Same as yesterday while open, even with spells ready', () => {
    const view = prepareView({ prepared: [at('lamp', 1)], chosen: null }, [2], new Map([[1, ['lamp', 'ward']]]));
    expect(view.sameAsYesterday.offers).toBe(true);
    const open = draw('Wren', view, false, true);
    expect(open.queryByText('Same as yesterday')).toBeNull();
    cleanup();
    const closed = draw('Wren', view);
    expect(closed.getByText('Same as yesterday')).toBeTruthy();
  });

  // Purpose: an empty book while open counts no slot, as when closed: the foot says "Ready as you choose" alone.
  it('an empty book counts no slot while open', () => {
    const prepare = draw('Wren', prepareView({ prepared: [], chosen: null }, [1], new Map([[1, []]])), true, true);
    expect(prepare.getByText('Ready as you choose')).toBeTruthy();
    expect(prepare.queryByText(/still empty/)).toBeNull();
  });
});
