// @vitest-environment jsdom
// The picture pass's fixes of notices-for-the-gm (review of c6ad5cef, P1 and P3), on the parts themselves:
//   * P1: in the player's Urgent pop-up the weather's Enter roll is one plain button with the dice, the card's whole
//     width (92-11), never the accent; in the notices box it stays the box's one accent (row C1);
//   * P3: an encounter panel's Done alone (no run to start) is no accent in a pop-up (92-5, 92-P2), and stays the accent
//     on the place page (F-059, Francis's ruling); after a run Resolve encounter is the accent in both (97-G81).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EncounterPanel, type EncounterPanelLoop } from './EncounterPanel.tsx';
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

describe("the encounter panel's last button in a pop-up (P3)", () => {
  const ran: EncounterPanelLoop = { results: [{ step: 'Surprise', words: 'Lurkers surprised' }], onStart: () => undefined, onAgain: () => undefined, onResolve: () => undefined, ended: 0 };
  const last = (name: string) => screen.getByRole('button', { name }).className;
  const inPopUp = (popUp: boolean, loop: EncounterPanelLoop | null) =>
    render(
      <InPopUpContext.Provider value={popUp}>
        <EncounterPanel name="Bog lurkers" more={null} creatures={[]} treasure={null} loop={loop} onDone={() => undefined} />
      </InPopUpContext.Provider>,
    );

  // Purpose: with no run to start, Done is secondary in a pop-up and the accent on the place page.
  it('Done alone: secondary in a pop-up, the accent on the place page', () => {
    inPopUp(true, null);
    expect(last('Done')).toBe('button-secondary');
    cleanup();
    inPopUp(false, null);
    expect(last('Done')).toBe('button-primary');
  });

  // Purpose: after a run Resolve encounter is the accent in a pop-up too (97-G81).
  it('after a run: Resolve encounter the accent in a pop-up and on the place page', () => {
    inPopUp(true, ran);
    expect(last('Resolve encounter')).toBe('button-primary');
    cleanup();
    inPopUp(false, ran);
    expect(last('Resolve encounter')).toBe('button-primary');
  });
});
