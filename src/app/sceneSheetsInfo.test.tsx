// @vitest-environment jsdom
// #1133 group e (rules 3 and 4 on the Scene's sheets and cards; Francis's pick of 19 Dec 2026, "Take your advice"):
// each button of a group draws its icon at the left of its word, and an explainer line moved behind an ⓘ is gone from
// the face and opens from the ⓘ. Every name is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { CardLine } from '../modules/expedition/card.ts';
import { HitPanel } from './ReminderCard.tsx';
import { RestChoice } from './RestRule.tsx';
import { REVEAL_GOES, RevealToPlayers } from './RevealToPlayers.tsx';

afterEach(cleanup);

const noop = () => undefined;
/** The button's drawn icon: an svg before its word. */
const iconOf = (button: HTMLElement) => button.querySelector('svg.icon');

const line = {
  key: 'check:wandering',
  group: 'procedure',
  decision: 'check',
  name: 'Wandering things',
  icon: 'encounter',
  count: 1,
  stepId: null,
  note: null,
  check: null,
  tableId: null,
  recharge: null,
  nextAt: null,
} as unknown as CardLine;

describe('#1133 group e: the Scene sheets', () => {
  // Purpose (C-7, C-41, C-42): a secret check's result card draws Done, Reveal to players and Message each with its
  // icon; "Say what happens." is gone, the fact "No table for this check." stays; while Reveal shows, its eye says the
  // players may see it, so "Players see this result." is not on the card (the driver's ruling of 19 Dec 2026).
  it('the hit card while secret: icons on Done, Reveal and Message; neither explainer line', () => {
    render(<HitPanel line={line} rowText={null} hidden onReveal={noop} onSend={noop} onClose={noop} />);
    for (const name of ['Done', 'Reveal to players', 'Message']) expect(iconOf(screen.getByRole('button', { name }))).not.toBeNull();
    expect(screen.getByText('No table for this check.')).toBeTruthy();
    expect(screen.queryByText(/Say what happens/)).toBeNull();
    expect(screen.queryByText('Players see this result.')).toBeNull();
  });

  // Purpose (C-42, the driver's ruling of 19 Dec 2026): once the result is shown (revealed, or a check never secret),
  // Reveal is gone, so "Players see this result." stays on the card to say it.
  it('the hit card once shown: no Reveal, and "Players see this result." stays', () => {
    render(<HitPanel line={line} rowText={null} hidden={false} onReveal={noop} onClose={noop} />);
    expect(screen.queryByRole('button', { name: 'Reveal to players' })).toBeNull();
    expect(screen.getByText('Players see this result.')).toBeTruthy();
  });

  // Purpose (C-9; 97-P19, #1684): the two answers to a rest each draw their icon, Rest with the accent; once one is
  // given (the GM's sheet), it has the accent and says it is the one.
  it('the two answers to a rest: each draws its icon, and the given one says so', () => {
    render(<RestChoice onAnswer={noop} />);
    const [push, rest] = ['Push on', 'Rest'].map((name) => screen.getByRole('button', { name }));
    for (const button of [push!, rest!]) expect(iconOf(button)).not.toBeNull();
    expect([push!.className, rest!.className].map((c) => c.includes('button-primary'))).toEqual([false, true]);
    cleanup();
    render(<RestChoice given="push" onAnswer={noop} />);
    expect(screen.getByRole('button', { name: 'Push on', pressed: true }).className).toContain('button-primary');
    expect(screen.getByRole('button', { name: 'Rest', pressed: false }).className).not.toContain('button-primary');
  });

  // Purpose (C-51): "Players get these words and nothing else." is gone from the Reveal pop-up's face and opens from
  // the ⓘ under the box, in a reading pop-up of its own.
  it('the Reveal pop-up: what goes opens from its ⓘ, not the face', async () => {
    render(<RevealToPlayers start="Bog lurkers, 1d4" onShow={noop} onClose={noop} />);
    const pop = within(screen.getByRole('dialog', { name: /Reveal to players/ }));
    expect(pop.queryByText(REVEAL_GOES)).toBeNull();
    await userEvent.click(pop.getByRole('button', { name: REVEAL_GOES }));
    const about = within(await screen.findByRole('dialog', { name: 'What players will see' }));
    expect(about.getByText(REVEAL_GOES)).toBeTruthy();
  });
});
