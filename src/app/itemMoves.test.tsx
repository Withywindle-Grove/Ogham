// @vitest-environment jsdom
// The Give and Move to sheets' main button when nothing can be chosen yet (#1133, review finding 2 of PR 1261): no
// "…" in a button's words (Francis, 11 Dec 2026), so it reads "Give" or "Put in" alone until a place is chosen. And
// their stacked foot (#1535; page 96): Not now above the main button, in one foot that ends the sheet.
// Invented items only (hard rule 2).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { MoveSheet } from './ItemMoves.tsx';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-reedmouth',
  actorId: 'actor-wren',
  locationId: null,
  libraryEntryId: null,
  name,
  category: 'gear',
  weightCoin: null,
  slots: 1,
  stack: 1,
  qty: 1,
  containerLineId: null,
  version: 1,
  equipped: false,
  howGot: 'found',
  cost: '',
  notes: '',
  details: {},
  sourcePackId: null,
  sourceEntryId: null,
  chargesLeft: null,
  chargesHidden: false,
  chargesUsed: 0,
  spentShown: false,
  pinned: false,
  atHandHidden: false,
  approval: 'approved',
  perUnits: 1,
  baseArmourId: null,
  ...extra,
});

function sheet(action: 'give' | 'put', item: InventoryLine, lines: InventoryLine[]) {
  render(
    <ToastHost>
      <MoveSheet action={action} line={item} lines={lines} recipients={[]} mode="slot" busy={false} onClose={() => undefined} onConfirm={() => undefined} />
    </ToastHost>,
  );
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('the move sheets with nothing chosen (#1133)', () => {
  // Purpose: with every container full, no place is chosen, and the main button reads "Put in" with no "…".
  it('Move to: every container full, the main button reads "Put in"', () => {
    const sack = line('Reed sack', { details: { container: { capacitySlots: 1 } } });
    const inside = line('Bog lantern', { containerLineId: sack.id });
    const item = line('Lantern Warden badge');
    sheet('put', item, [sack, inside, item]);
    expect(screen.getAllByRole('button', { name: 'Put in' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /…/ })).toBeNull();
  });

  // Purpose: with room in a container, the main button names it, as before.
  it('Move to: a container with room is chosen, and the button names it', () => {
    const sack = line('Reed sack', { details: { container: { capacitySlots: 2 } } });
    const item = line('Lantern Warden badge');
    sheet('put', item, [sack, item]);
    expect(screen.getAllByRole('button', { name: 'Put in Reed sack' }).length).toBeGreaterThan(0);
  });

  // Purpose: with no one to give to yet, the main button reads "Give" with no "…".
  it('Give: no one chosen, the main button reads "Give"', () => {
    const item = line('Lantern Warden badge');
    sheet('give', item, [item]);
    expect(screen.getAllByRole('button', { name: 'Give' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /…/ })).toBeNull();
  });
});

describe('the stacked foot (page 96, #1535)', () => {
  // Purpose: the Give sheet has one main button, in one foot at the sheet's end, with Not now above it: no top button
  // and no phone bar of its own (96-1B, 96-P1).
  it('Give: Not now, then the main button, in one foot that ends the sheet', () => {
    const item = line('Lantern Warden badge');
    sheet('give', item, [item]);
    expect(screen.getAllByRole('button', { name: 'Give' })).toHaveLength(1);
    const dialog = screen.getByRole('dialog', { name: 'Give Lantern Warden badge' });
    const foot = dialog.lastElementChild!;
    expect(foot.classList.contains('action-bar--stacked')).toBe(true);
    expect([...foot.children].map((b) => b.textContent)).toEqual(['Not now', 'Give']);
    expect(foot.children[0]!.classList.contains('button-secondary')).toBe(true);
    expect(foot.children[1]!.classList.contains('button-primary')).toBe(true);
    expect(dialog.querySelector('.top-action, .bottom-action, .action-bar')).toBeNull();
  });

  // Purpose: Move to takes the same foot, its main button naming the container.
  it('Move to: the same foot, the main button names the container', () => {
    const sack = line('Reed sack', { details: { container: { capacitySlots: 2 } } });
    const item = line('Lantern Warden badge');
    sheet('put', item, [sack, item]);
    const foot = screen.getByRole('dialog').lastElementChild!;
    expect([...foot.children].map((b) => b.textContent)).toEqual(['Not now', 'Put in Reed sack']);
  });

  // Purpose: a blocked tap still explains why (the reasons are unchanged): every container full, the main button in
  // the foot opens "Choose where it goes."
  it('a tap on the main button with nothing chosen still says why', () => {
    const sack = line('Reed sack', { details: { container: { capacitySlots: 1 } } });
    const inside = line('Bog lantern', { containerLineId: sack.id });
    const item = line('Lantern Warden badge');
    sheet('put', item, [sack, inside, item]);
    fireEvent.click(screen.getByRole('button', { name: 'Put in' }));
    expect(screen.getByText('Choose where it goes.')).toBeTruthy();
  });
});
