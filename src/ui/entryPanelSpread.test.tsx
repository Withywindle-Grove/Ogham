// @vitest-environment jsdom
// A class's or kindred's entry in creation as the book's spread (FX2-11b, #758; frame 72-B7; one page that scrolls,
// #2118): `EntryPanel` with `spread`, beside the list (the side panel) and as a sheet (a phone). What stays in view as
// it scrolls needs a real browser (tests/layout/fx2-spread-creation.spec.ts). Invented text only (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { EntryPanel } from './creation.tsx';
import { SpreadReader } from './SpreadReader.tsx';

const BLOCKS: RuleBlock[] = [
  { kind: 'lead', lead: 'Requirements', text: 'Grit 9 or more' },
  { kind: 'lead', lead: 'Languages', text: 'Reed-speech' },
  { kind: 'p', text: 'The Bog folk live on stilts above the deep fen.' },
  { kind: 'table', title: 'Bog folk advancement', die: null, columns: ['Level', 'Experience'], rows: [['1', '0'], ['2', '1,500']] },
];
const spread = (foot: ReactNode) => <SpreadReader name="Bog folk" blocks={BLOCKS} source="Fen sample, p. 7" foot={foot} />;
const HEADINGS = [{ label: 'Requirements', text: 'Needs Grit 9, you have 15' }];

afterEach(cleanup);

describe("creation's entry as the book's spread (FX2-11b)", () => {
  // Purpose: beside the list, an entry with a spread opens whole in the side panel, its source line reading the pack's
  // pages and Pick at its foot (plain: Next keeps the accent, R3-9); a tap on Pick picks it. No row of a level table is
  // bold in creation, and the step's own headings give way to the spread.
  it('opens whole in the side panel, Pick at the foot, no bold row', async () => {
    const onPick = vi.fn();
    render(<EntryPanel name="Bog folk" headings={HEADINGS} spread={spread} onPick={onPick} onClose={() => {}} asSheet={false} />);
    const panel = screen.getByRole('complementary', { name: 'Bog folk' });
    expect(within(panel).getByText('The Bog folk live on stilts above the deep fen.')).toBeTruthy();
    expect(within(panel).getByRole('table', { name: 'Bog folk advancement' })).toBeTruthy();
    expect(within(panel).getByText('From your setting’s rules: Fen sample, p. 7.')).toBeTruthy();
    expect(within(panel).queryByText('Needs Grit 9, you have 15')).toBeNull();
    expect(panel.querySelector('tr.book-table__marked')).toBeNull();
    const pick = within(panel).getByRole('button', { name: 'Pick Bog folk' });
    expect(pick.closest('.spread-reader__foot')).toBeTruthy();
    expect(pick.className).toContain('button-secondary');
    await userEvent.click(pick);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  // Purpose: the side panel is one element for every entry, so another entry opened in it starts at its top, however far
  // the one before was scrolled.
  it('opens the next entry at its top after one was scrolled', () => {
    const panelOf = (name: string) => (
      <div className="creation-step__side">
        <EntryPanel name={name} headings={HEADINGS} spread={(foot) => <SpreadReader key={name} name={name} blocks={BLOCKS} source="" foot={foot} />} onPick={() => {}} onClose={() => {}} asSheet={false} />
      </div>
    );
    const { rerender } = render(panelOf('Bog folk'));
    const panel = screen.getByRole('complementary', { name: 'Bog folk' });
    panel.scrollTop = 300;
    rerender(panelOf('Reed folk'));
    expect(screen.getByRole('complementary', { name: 'Reed folk' })).toBe(panel);
    expect(panel.scrollTop).toBe(0);
  });

  // Purpose: on a phone the entry is a sheet, the spread in it with Pick its one accent at the foot.
  it('is a sheet with Pick the accent on a phone', () => {
    render(<EntryPanel name="Bog folk" headings={HEADINGS} spread={spread} onPick={() => {}} onClose={() => {}} asSheet />);
    const sheet = screen.getByRole('dialog', { name: 'Bog folk' });
    const pick = within(sheet).getByRole('button', { name: 'Pick Bog folk' });
    expect(pick.closest('.spread-reader__foot')).toBeTruthy();
    expect(pick.className).toContain('button-primary');
  });

  // Purpose: a closed class keeps its sign and why above the spread, and Ask the GM to allow it at the foot, no Pick.
  it('keeps a closed entry’s why and its ask', async () => {
    const onAsk = vi.fn();
    render(<EntryPanel name="Bog folk" headings={HEADINGS} spread={spread} closed={{ why: 'Not open to Stone kin', note: 'The GM may allow it.', onAsk }} onClose={() => {}} asSheet={false} />);
    const panel = screen.getByRole('complementary', { name: 'Bog folk' });
    expect(within(panel).getByText('Not open to Stone kin')).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: /^Pick/ })).toBeNull();
    const ask = within(panel).getByRole('button', { name: 'Ask the GM to allow it' });
    expect(ask.closest('.spread-reader__foot')).toBeTruthy();
    await userEvent.click(ask);
    expect(onAsk).toHaveBeenCalledTimes(1);
  });

  // Purpose: an entry with no spread keeps today's panel, unchanged (fx2-28, B2): its headings, no reader.
  it('keeps today’s panel without a spread', () => {
    const { container } = render(<EntryPanel name="Stone kin" headings={HEADINGS} onPick={() => {}} onClose={() => {}} asSheet={false} />);
    expect(screen.getByText('Needs Grit 9, you have 15')).toBeTruthy();
    expect(container.querySelector('.spread-reader')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pick Stone kin' }).closest('.entry-panel__foot')).toBeTruthy();
  });
});
