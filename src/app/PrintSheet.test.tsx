// @vitest-environment jsdom
// The Print pop-up's own part (PrintSheet.tsx, #1979): what a person reads and can tap in each state, with the page
// making (makePrint.test.ts) and the giving of the file (giveFile.test.ts) left out. Its look and its sizes are checked
// in a real browser (tests/layout/printSheet.spec.ts).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { Print } from './makePrint.ts';
import { PrintSheet } from './PrintSheet.tsx';

/** The calls for a print, in order: each is answered by hand. */
let asked: { character: { id: string }; signal: AbortSignal; onSheet: (papers: ('a4' | 'letter')[]) => void; answer: (print: Print) => void; fail: (problem: Error) => void }[];
let given: string[];
let giving: 'shared' | 'failed';
vi.mock('./makePrint.ts', () => ({
  makePrint: (_db: unknown, _userId: string, character: { id: string }, { signal, onSheet }: { signal: AbortSignal; onSheet: (papers: ('a4' | 'letter')[]) => void }) =>
    new Promise<Print>((answer, fail) => asked.push({ character, signal, onSheet, answer, fail })),
}));
vi.mock('./giveFile.ts', () => ({
  giveFile: async (file: File) => {
    given.push(file.name);
    return giving;
  },
}));

let addresses: Set<string>;
beforeEach(() => {
  asked = [];
  given = [];
  giving = 'shared';
  addresses = new Set();
  let made = 0;
  URL.createObjectURL = () => {
    const address = `blob:page-${(made += 1)}`;
    addresses.add(address);
    return address;
  };
  URL.revokeObjectURL = (address) => void addresses.delete(address);
});
afterEach(cleanup);

const made = (pages: number, name = 'Moss'): Print => ({ kind: 'made', name, file: new File(['%PDF'], `${name}.pdf`), pages: Array.from({ length: pages }, () => ({ picture: new Blob(['page']), paper: 'a4' as const })) });
const answer = (print: Print) => act(async () => asked.at(-1)!.answer(print));
const open = (more: { shownTo?: string; onClose?: () => void } = {}) => render(<PrintSheet db={{} as Db} userId="sam" character={{ id: 'moss', campaignId: 'marsh' }} onClose={() => {}} {...more} />);
const popUp = () => screen.getByRole('dialog', { name: 'Print' });
const buttons = () => within(popUp()).getAllByRole('button').map((button) => button.textContent || button.getAttribute('aria-label'));

describe('the Print pop-up', () => {
  // Purpose: it opens at once with as many empty pages as the sheet has, says that it makes them, and offers no button
  // for a file that is not there yet.
  it('opens with empty pages while the pages are made', async () => {
    open();
    expect(within(popUp()).getByRole('status').textContent).toBe('Making the pages');
    expect(popUp().querySelectorAll('.print-sheet__page--a4')).toHaveLength(2);
    await act(async () => asked[0]!.onSheet(['letter']));
    expect(popUp().querySelectorAll('.print-sheet__page')).toHaveLength(1);
    expect(popUp().querySelectorAll('.print-sheet__page--letter')).toHaveLength(1);
    expect(within(popUp()).queryByText('Print or save')).toBeNull();
  });

  // Purpose: each page is a picture that says which page of whose sheet it is, also for a name that ends with an s; and
  // the one button gives the file.
  it('shows each page with its number, and gives the file', async () => {
    open();
    await answer(made(2));
    const region = within(popUp()).getByRole('region', { name: 'Pages' });
    expect(within(region).getAllByRole('img').map((page) => page.getAttribute('alt'))).toEqual(['Page 1 of 2, Moss’ sheet', 'Page 2 of 2, Moss’ sheet']);
    fireEvent.click(within(popUp()).getByRole('button', { name: 'Print or save' }));
    await waitFor(() => expect(given).toEqual(['Moss.pdf']));
    expect(within(region).getAllByRole('img')).toHaveLength(2);
  });

  // Purpose: the GM reads what the paper shows; the player's own pop-up, and one with no player's name, have no such line.
  it('tells the GM what the paper shows, and only the GM', async () => {
    open({ shownTo: 'Sam' });
    await answer(made(2));
    expect(within(popUp()).getByText('The sheet shows what Sam knows.')).toBeTruthy();
    cleanup();
    open();
    await answer(made(2));
    expect(within(popUp()).queryByText(/The sheet shows/)).toBeNull();
  });

  // Purpose: each failure has its own words, and Try again only where it can help.
  it.each([
    ['not-loaded', 'The sheet did not load. Check your connection, then try again.', true],
    ['no-pages', 'The sheet’s pages are missing. The GM can import the setting’s .zip again.', false],
    ['not-made', 'The pages could not be made. Try again.', true],
  ] as const)('says %s in its own words', async (kind, words, again) => {
    open();
    await answer({ kind });
    expect(within(popUp()).getByRole('alert').textContent).toBe(words);
    expect(buttons().includes('Try again')).toBe(again);
    expect(buttons()).not.toContain('Print or save');
  });

  // Purpose: Try again makes the pages again, and the keyboard's place stays in the pop-up when its button goes away.
  it('tries again', async () => {
    open();
    await answer({ kind: 'not-loaded' });
    const button = within(popUp()).getByRole('button', { name: 'Try again' });
    button.focus();
    fireEvent.click(button);
    expect(within(popUp()).getByRole('status').textContent).toBe('Making the pages');
    expect(popUp().contains(document.activeElement)).toBe(true);
    expect(asked).toHaveLength(2);
    await answer(made(2));
    expect(within(popUp()).getAllByRole('img')).toHaveLength(2);
  });

  // Purpose: a file that no way of giving could give is not passed over in silence.
  it('says so when the file could not be given', async () => {
    giving = 'failed';
    open();
    await answer(made(1));
    fireEvent.click(within(popUp()).getByRole('button', { name: 'Print or save' }));
    expect((await within(popUp()).findByRole('alert')).textContent).toBe('The pages could not be made. Try again.');
  });

  // Purpose: a fault that the page making did not foresee ends with words and Try again, not with empty pages for ever.
  it('says so when the page making breaks off', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    open();
    await act(async () => asked[0]!.fail(new Error('a kept copy of another shape')));
    expect(within(popUp()).getByRole('alert').textContent).toBe('The pages could not be made. Try again.');
    vi.restoreAllMocks();
  });

  // Purpose: closing stops the work and lets the pages' memory go, also when the answer comes after it.
  it('stops and tidies up when it closes', async () => {
    const page = open();
    await answer(made(3));
    expect(addresses.size).toBe(3);
    page.unmount();
    expect(asked[0]!.signal.aborted).toBe(true);
    expect(addresses.size).toBe(0);
    open().unmount();
    await answer(made(3));
    expect(addresses.size).toBe(0);
  });
});
