// @vitest-environment jsdom
// Drop's sheet for a stack: how many, and its stacked foot (#1535; page 96): Not now above the main button, in one foot
// that ends the sheet. Its "Put in" choice left with #1850. The Give sheet: GiveSheet.test.tsx. Invented items only
// (hard rule 2).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

afterEach(cleanup);

describe('Drop on a stack: how many', () => {
  // Purpose: Drop starts at the whole stack and its button says the number; one fewer drops that many, in one foot that
  // ends the sheet, with Not now above the main button (96-1B, 96-P1) and no way to move the stack from here (#1850).
  it('names the number dropped, in one foot, and answers with the number chosen', () => {
    const dropped = vi.fn();
    render(
      <ToastHost>
        <MoveSheet line={line('Bog torches', { stack: 6, qty: 4 })} busy={false} onClose={() => undefined} onConfirm={dropped} />
      </ToastHost>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Drop Bog torches' });
    const foot = dialog.lastElementChild!;
    expect(foot.classList.contains('action-bar--stacked')).toBe(true);
    expect([...foot.children].map((b) => b.textContent)).toEqual(['Not now', 'Drop 4']);
    expect(foot.children[1]!.classList.contains('button-primary')).toBe(true);
    expect(dialog.textContent).not.toMatch(/Move to|Put in/);
    fireEvent.click(screen.getByRole('button', { name: 'Less how many' }));
    fireEvent.click(screen.getByRole('button', { name: 'Drop 3' }));
    expect(dropped).toHaveBeenCalledExactlyOnceWith(3);
  });
});

