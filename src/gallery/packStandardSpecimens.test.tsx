// @vitest-environment jsdom
// The gallery's Pack pictures (plan m5b-players-screens-standard C). Purpose: the specimens draw (the load line, the
// rows with their chevron and the pinned star, the fold rows, the waiting card, the foot, the item's sheet with its
// star), with no middle dot, angle quote or plain ▲, and one accent button in the Pack picture.
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PackStandardSpecimens } from './PackStandardSpecimens.tsx';

afterEach(cleanup);

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <figure>
      <figcaption>{name}</figcaption>
      <div className="stage">{children}</div>
    </figure>
  );
}

describe('the gallery’s Pack on the standard', () => {
  it('draws every piece, with no middle dot, angle quote or ▲, and one accent button on the Pack', () => {
    render(<PackStandardSpecimens Specimen={Specimen} />);
    const stages = [...document.querySelectorAll('.stage')];
    for (const stage of stages) expect(stage.textContent).not.toMatch(/ · |[‹›▲]/);
    const pack = within(screen.getByRole('region', { name: 'Wren’s pack, in the gallery' }));
    const atHand = within(pack.getByRole('region', { name: 'At hand' }));
    expect(atHand.getByRole('button', { name: /^Lantern pinned/ })).toBeTruthy();
    expect(atHand.getByRole('button', { name: 'Light Lantern' })).toBeTruthy();
    expect(atHand.getByRole('button', { name: 'Fire Reed arrows' })).toBeTruthy();
    expect(atHand.getByRole('button', { name: 'Drink Moss draught' })).toBeTruthy();
    expect(atHand.getByRole('button', { name: 'Attack with Reed spear' })).toBeTruthy();
    expect(pack.getByRole('region', { name: 'At hand' }).querySelector('.pack__chevron')).toBeNull();
    expect(screen.getByRole('button', { name: 'Put out Lantern' })).toBeTruthy();
    expect(pack.getByRole('button', { name: /2 items waiting for the GM/ })).toBeTruthy();
    expect([...stages[0]!.querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Add item']);
    expect(screen.getByRole('button', { name: 'Use a charge of Glow wand' })).toBeTruthy();
    // Not allowed takes its own line with the sign; the row's line sits under it, never run together (Design on #552).
    const chain = pack.getByRole('button', { name: /^Chain shirt/ });
    expect(chain.querySelector('.pack__not-allowed')!.textContent).toBe('Not allowed');
    expect(chain.querySelector('.pack__not-allowed .warning-sign')).toBeTruthy();
    // The weight sits at the right of the name's line, not in the row's line (pir-1).
    expect(chain.querySelector('.pack__not-allowed + .pack__sub')!.textContent).toBe('Worn');
    expect(chain.querySelector('.pack__weight')!.textContent).toBe('200 coins');
    // A fold's list ends with the ellipsis alone; "Not counted for speed" is its second line.
    const gear = screen.getByText('Gear', { selector: '.creation-fold__label' }).closest('details')!;
    expect(gear.querySelector('.creation-fold__note')!.textContent).toMatch(/…$/);
    expect(gear.querySelector('.creation-fold__detail')!.textContent).toBe('Not counted for speed');
    expect(screen.getByRole('button', { name: 'Pin to top' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Unpin' }).getAttribute('aria-pressed')).toBe('true');
  });

  // Purpose: the Pack and the item's sheet never write three typed dots (the Gear fold's "Dry rations ×3…"; Design on
  // #552), and the sheet's buttons have no "…" at all: "Give to" and "Move to" (LR-7, #1028; a "…" button has no text).
  it('writes no "...", and no "·" at all on the sheet; the sheet’s Give to has no "…"', () => {
    render(<PackStandardSpecimens Specimen={Specimen} />);
    const stages = [...document.querySelectorAll('.stage')];
    for (const stage of stages) expect(stage.textContent).not.toContain('...');
    for (const sheet of stages.slice(2)) expect(sheet.textContent).not.toContain('·');
    expect(screen.getAllByRole('button', { name: 'Give to' }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /^(Give to|Put in)…/ })).toEqual([]);
  });

  // Purpose (FX2-8, #749; frames 72-B4, B5): the item's sheet shows its fields as the book's labelled lines, with no
  // raw Slot row: the Lantern's "Weight 30 coins".
  // Since page 85 (85-B1; review of PR 1053, finding 3) the Weight leads the sheet in its facts line.
  it('shows the Lantern’s Weight in its facts line, and no Slot row', () => {
    render(<PackStandardSpecimens Specimen={Specimen} />);
    const lantern = screen.getByRole('region', { name: 'Lantern' });
    expect(lantern.querySelector('.pack__facts')?.textContent).toContain('Weight 30 coins');
    expect(lantern.querySelector('dt')).toBeNull();
    expect(lantern.textContent).not.toContain('Slot');
  });
});
