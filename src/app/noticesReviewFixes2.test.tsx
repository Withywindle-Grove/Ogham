// @vitest-environment jsdom
// The picture pass's fixes of notices-for-the-gm (review of c6ad5cef, P1 and P3), on the parts themselves:
//   * P1: in the player's Urgent pop-up the weather's Enter roll is one plain button with the dice, the card's whole
//     width (92-11), never the accent; in the notices box it stays the box's one accent (row C1);
//   * P3: an encounter card's Done alone (no run to start) is no accent in a pop-up (92-5, 92-P2), and stays the accent
//     on the place page's tile (F-059, Francis's ruling); after a run Done is the accent in both.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EncounterButtons } from './EncounterMetCard.tsx';
import type { EncounterCardLoop } from './EncounterWaiting.tsx';
import { InPopUpContext } from './inPopUp.ts';
import { RollForm } from './WeatherCard.tsx';
import { ICON_SET } from '../ui/iconSet.ts';

afterEach(cleanup);

const enter = async () => true;

describe("the weather's Enter roll (P1)", () => {
  // Purpose: in the Urgent pop-up Enter roll is a plain, card-wide stacked button with the dice, no accent.
  it('in the Urgent pop-up: plain, card-wide, with the dice', () => {
    render(<RollForm label="Weather due: roll d6" inUrgent onEnter={enter} />);
    const button = screen.getByRole('button', { name: 'Enter roll' });
    expect(button.className).toContain('button-secondary');
    expect(button.className).toContain('stacked-button--wide');
    expect(button.className).not.toContain('button-primary');
    expect(button.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['rolling-dices'].d);
    expect(screen.getByLabelText('Weather due: roll d6')).toBeTruthy();
  });

  // Purpose: in the notices box Enter roll stays the box's one accent (row C1), unchanged.
  it('in the notices box: still the accent', () => {
    render(<RollForm label="Weather due: roll d6" inNotice onEnter={enter} />);
    expect(screen.getByRole('button', { name: 'Enter roll' }).className).toBe('button-primary');
  });
});

describe("an encounter card's Done in a pop-up (P3)", () => {
  const ran: EncounterCardLoop = { results: [{ step: 'Surprise', words: 'Lurkers surprised' }] as EncounterCardLoop['results'], onStart: () => undefined, onAgain: () => undefined };
  const done = () => screen.getByRole('button', { name: 'Done' }).className;
  const inPopUp = (popUp: boolean, loop: EncounterCardLoop | null) =>
    render(
      <InPopUpContext.Provider value={popUp}>
        <EncounterButtons loop={loop} onDone={() => undefined} />
      </InPopUpContext.Provider>,
    );

  // Purpose: with no run to start, Done is secondary in a pop-up and the accent on the place page's tile.
  it('Done alone: secondary in a pop-up, the accent on the tile', () => {
    inPopUp(true, null);
    expect(done()).toBe('button-secondary waiting-encounter__done');
    cleanup();
    inPopUp(false, null);
    expect(done()).toBe('button-primary waiting-encounter__done');
  });

  // Purpose: after a run Done is the accent in a pop-up too (F-059's second tier).
  it('after a run: Done the accent in a pop-up and on the tile', () => {
    inPopUp(true, ran);
    expect(done()).toBe('button-primary waiting-encounter__done');
    cleanup();
    inPopUp(false, ran);
    expect(done()).toBe('button-primary waiting-encounter__done');
  });
});
