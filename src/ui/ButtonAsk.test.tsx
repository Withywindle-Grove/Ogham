// @vitest-environment jsdom
// The question from the button (#1876; page 100, 100-P7): a small card at the tapped button with an answer to tap. Invented
// names only.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ButtonAsk } from './ButtonAsk.tsx';

afterEach(cleanup);

let picked: string[] = [];
let rested = 0;
beforeEach(() => {
  picked = [];
  rested = 0;
});

const ANSWERS = [
  { id: 'spear', label: 'Reed spear' },
  { id: 'lantern', label: 'Storm lantern' },
];

function Hands({ shown = true }: { shown?: boolean }) {
  const [anchor, setAnchor] = useState<Element | null>(null);
  return (
    <>
      {shown && (
        <button type="button" onClick={(e) => setAnchor(e.currentTarget)}>
          In hand
        </button>
      )}
      <button type="button" onClick={() => (rested += 1)}>
        Rest
      </button>
      {anchor && <ButtonAsk title="Both hands full." question="Which do you replace?" answers={ANSWERS} anchor={anchor} onPick={(id) => picked.push(id)} onClose={() => setAnchor(null)} />}
    </>
  );
}
const NAME = 'Both hands full. Which do you replace?';
const open = async () => {
  const user = userEvent.setup();
  const view = render(<Hands />);
  await user.click(screen.getByRole('button', { name: 'In hand' }));
  return { user, view, card: screen.getByRole('dialog', { name: NAME }) };
};

describe('the question from the button', () => {
  // Purpose: it is a pop-up named by its words, it takes the focus, and a tap on an answer passes that answer's id.
  it('asks in its own words, takes the focus and passes the answer tapped', async () => {
    const { user, card } = await open();
    expect(document.activeElement).toBe(card);
    await user.click(screen.getByRole('button', { name: 'Storm lantern' }));
    expect(picked).toEqual(['lantern']);
  });

  // Purpose: the ✕, Escape and a tap outside each close it with no answer, and the focus goes back to its button.
  it.each(['the ✕', 'Escape', 'a tap outside'])('closes with %s, answers nothing and gives the focus back', async (way) => {
    const { user, card } = await open();
    if (way === 'the ✕') await user.click(screen.getByRole('button', { name: 'Close' }));
    else if (way === 'Escape') await user.keyboard('{Escape}');
    else await user.click(card.parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'In hand' }));
    expect({ picked, rested }).toEqual({ picked: [], rested: 0 });
  });

  // Purpose: a tap on the card's own words is not a tap outside.
  it('stays open for a tap on its words', async () => {
    const { user } = await open();
    await user.click(screen.getByText('Both hands full.'));
    expect(screen.queryByRole('dialog', { name: NAME })).not.toBeNull();
  });

  // Purpose: Tab goes round inside it, both ways, and never to the page under it.
  it('keeps Tab inside', async () => {
    const { user } = await open();
    const at = () => document.activeElement!.textContent || document.activeElement!.getAttribute('aria-label');
    const round = [];
    for (let i = 0; i < 4; i += 1) {
      await user.tab();
      round.push(at());
    }
    expect(round.slice(1)).toEqual(['Reed spear', 'Storm lantern', round[0]]);
    await user.tab({ shift: true });
    expect(at()).toBe('Storm lantern');
  });

  // Purpose: when its button leaves the page it goes too, for it would point at nothing.
  it('goes when its button leaves the page', async () => {
    const { view } = await open();
    view.rerender(<Hands shown={false} />);
    // The card hears that its button went a moment later.
    await act(async () => undefined);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
