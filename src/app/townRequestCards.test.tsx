// @vitest-environment jsdom
// The town's request cards, #1133 rules 3 and 4 (group d, la-1133c-d). Invented names only (hard rule 2). In plain words:
//   1. The GM's stay card draws Yes with its tick and Not available with its cross, each left of the word (R3-48).
//   2. The GM's town activity card draws Yes and No with their icons (R3-48); its note's how-to opens from an ⓘ beside the
//      note field, and "Money is in words until purses" is gone (R4-51).
//   3. The player's sale offer card draws Accept with the two coins and Decline with the cross (R3-49).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Request } from '../modules/requests/requests.ts';
import { GmStayCard, GmTownActivityCard, NOTE_GOES_WITH_ANSWER, PricedAnswerCard } from './TownRequestCards.tsx';

afterEach(cleanup);

const request = (extra: Partial<Request>): Request => ({
  id: 'req-1',
  campaignId: 'c',
  expeditionId: null,
  group: null,
  requesterId: 'p',
  actorId: 'a',
  kind: 'lodging',
  direction: 'playerAsks',
  text: 'A bed at the Lantern Rest',
  costText: '',
  prompt: {},
  entry: null,
  status: 'waiting',
  answerKind: 'yesNo',
  answer: null,
  answeredAt: null,
  reply: null,
  createdAt: '2026-12-19T10:00:00Z',
  version: 1,
  ...extra,
});

/** The icon a button draws (decorative, so found by its svg). */
const iconOf = (button: HTMLElement) => button.querySelector('svg');

describe('the town request cards (#1133 group d)', () => {
  // Purpose (R3-48): the GM's stay card's Yes and Not available each draw an icon left of the word.
  it('draws Yes and Not available with their icons on the stay card', () => {
    render(
      <ul>
        <GmStayCard request={request({ prompt: { name: 'The Lantern Rest', town: 'Quay Gate' } })} who="Wren" onAnswer={() => {}} />
      </ul>,
    );
    for (const name of ['Yes', 'Not available']) {
      const button = screen.getByRole('button', { name });
      expect(iconOf(button)).toBeTruthy();
      expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });

  // Purpose (R3-48, R4-51): the town activity card's Yes and No draw icons; the note's how-to is gone from the face and
  // opens from the ⓘ; "Money is in words until purses" is gone everywhere.
  it('draws Yes and No with icons, and keeps the note’s how-to behind ⓘ', async () => {
    const user = userEvent.setup();
    render(
      <ul>
        <GmTownActivityCard request={request({ kind: 'askGm', prompt: { townActivity: 'carousing', name: 'A night of carousing' } })} who="Wren" onAnswer={() => {}} />
      </ul>,
    );
    for (const name of ['Yes', 'No']) expect(screen.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(screen.queryByText(/Tell them what comes of it/)).toBeNull();
    expect(screen.queryByText(/until purses/)).toBeNull();
    expect(screen.getByLabelText('A note for them')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: NOTE_GOES_WITH_ANSWER }));
    const pop = screen.getByRole('dialog', { name: 'A note for them' });
    expect(within(pop).getByText('Tell them what comes of it: your note goes with the answer.')).toBeTruthy();
  });

  // Purpose (R3-49): the player's sale offer card's Accept and Decline each draw an icon left of the word.
  it('draws Accept and Decline with their icons on a sale offer', () => {
    render(
      <PricedAnswerCard
        request={request({ kind: 'sell', status: 'answered', answerKind: 'offer', answer: { kind: 'offer', price: '4 gp', note: '' }, text: 'A dented lantern' })}
        words="Offers 4 gp"
        onReply={() => {}}
      />,
    );
    for (const name of ['Accept', 'Decline']) expect(screen.getByRole('button', { name }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
  });
});
