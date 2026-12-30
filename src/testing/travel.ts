// What the tests of the GM's Travel share (#1681): the campaign's time as the app has it with no setting pack (turns of
// 10 minutes), the props `MoveOnWiring` takes beside the test's own, and a row's button by its place and its way.
import { screen } from '@testing-library/react';
import { DEFAULT_TIME } from '../core/campaignSettings.ts';
import { timeUnits } from '../modules/expedition/clock.ts';
import { noCaller } from './noCaller.ts';

export const TEST_UNITS = timeUnits(DEFAULT_TIME);

export const travelProps = { group: 1, mode: 'dungeon', units: TEST_UNITS, callerNow: noCaller, onNoTime: () => undefined, onElsewhere: () => undefined } as const;

/** A row's button by its name, read whole: `travelRow('2. The Islet', 'rowing, 10 minutes')`; with no words, any way there. */
export const travelRow = (place: string, words?: string): RegExp => {
  const plain = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${plain(place)} – ${words === undefined ? '' : `${plain(words)}$`}`);
};

/** The first row of a place, tappable or not (a way not open yet is no button), once Travel shows it. */
export const travelLine = async (place: string): Promise<HTMLElement> => (await screen.findAllByText(place, { selector: '.travel-row__name' }))[0]!.closest<HTMLElement>('.travel-row')!;

/** Move on's list, once it is open. */
export const travelList = (): Promise<HTMLElement> => screen.findByRole('dialog', { name: 'Move on' });
