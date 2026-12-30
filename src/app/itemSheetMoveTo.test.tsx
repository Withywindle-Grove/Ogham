// @vitest-environment jsdom
// The feedback fixes on the item's sheet (FB-4, #1370), kept by the one pop-up of a thing (#1887; Move to and the rest of
// the pop-up are packPage/packPopUp.test.tsx's). Seam B. Purposes, in plain words:
//   10. A weapon whose attack shows has no "Bonus" row: the attack holds both numbers (F-038).
//   11. The pop-up has no "Hide from At hand" row (F-071) and no "Show in At hand" row (#1850).
// Invented names and numbers only (hard rule 2); whole numbers (hard rule 8).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { combineEncumbrance } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { plainPart, plainPlace, plainWeapon } from '../testing/itemPopUpParts.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { ItemSheet, useItemSheetState } from './ItemSheet.tsx';

vi.mock('./services.ts', () => ({ db: null, missingSettings: [], registry: {} }));

afterEach(cleanup);

const RULES = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Unhurried', max: 1000 }] } }]);
const WENNA = { actorId: 'wenna', locationId: null, name: 'Wenna Rook', ownerUserId: 'sam', campaignId: 'fen' } as unknown as NamedCarrier;
const SAM: CurrentUser = { id: 'sam', roles: { fen: 'player' } };
const CAMPAIGN = { id: 'fen', name: 'Saltmere Fen' } as unknown as OpenCampaign;

const line = (name: string, more: Partial<InventoryLine> = {}): InventoryLine =>
  ({
    id: `line-${name}`,
    actorId: 'wenna',
    locationId: null,
    name,
    category: 'gear',
    slots: null,
    stack: 1,
    qty: 1,
    containerLineId: null,
    equipped: false,
    approval: 'approved',
    details: {},
    weightCoin: null,
    perUnits: 1,
    pinned: false,
    atHandHidden: false,
    chargesLeft: null,
    chargesHidden: false,
    chargesUsed: 0,
    spentShown: false,
    notes: '',
    libraryEntryId: null,
    sourcePackId: null,
    sourceEntryId: null,
    version: 1,
    ...more,
  }) as InventoryLine;

function Sheet({ item, attack = null }: { item: InventoryLine; attack?: string | null }) {
  const state = useItemSheetState(item);
  return (
    <ItemSheet
      page={{ ...plainPart, weapon: attack ? { ...plainWeapon, figure: attack } : null }}
      place={plainPlace}
      {...(attack ? { weapon: attack, weaponRows: [{ label: 'Class at level 1', value: attack }] } : {})}
      onClose={() => undefined}
      state={state}
      db={null as unknown as Db}
      user={SAM}
      campaign={CAMPAIGN}
      line={item}
      carrier={WENNA}
      lines={[item]}
      mode="coin"
      rules={RULES}
      others={[]}
      may
      busy={false}
      run={async (write) => (await write()).ok}
      entry={null}
      chargeRules={{ hidden: false, dice: { gear: '1d6' }, rechargeable: false }}
      rechargeDefault={false}
      secret={null}
      packShortName={null}
      problem={null}
      blockedEquip={null}
    />
  );
}

describe("the item's sheet: FB-4's removals", () => {
  const cutlass = line('Sea cutlass', { weightCoin: 30, details: { category: 'weapon', slot: 'hand', bonus: 1, weapon: { damage: '1d6', magicBonus: 1 } } });

  it('shows no Bonus row on a weapon with its Attack row, and keeps the Attack row', () => {
    render(<ToastHost>{<Sheet item={cutlass} attack="+1, 1d6+1" />}</ToastHost>);
    const sheet = screen.getByRole('dialog', { name: 'Sea cutlass' });
    expect([...sheet.querySelectorAll('.book-label')].map((l) => l.textContent?.trim())).not.toContain('Bonus');
    expect(within(sheet).getByText('+1, 1d6+1')).toBeTruthy();
  });

  // Purpose (review of PR 1381, nit 4): only the bare number the Attack line holds leaves; a bonus in words stays.
  it('keeps a bonus in words beside the Attack row, and drops only the bare number', () => {
    const charmed = line('Charmed cutlass', { weightCoin: 30, details: { category: 'weapon', slot: 'hand', bonus: '+1 to saves', weapon: { damage: '1d6', magicBonus: 1 } } });
    render(<ToastHost>{<Sheet item={charmed} attack="+1, 1d6+1" />}</ToastHost>);
    const sheet = screen.getByRole('dialog', { name: 'Charmed cutlass' });
    expect(sheet.textContent).toContain('+1 to saves');
    const bonusRows = [...sheet.querySelectorAll('.book-label')].filter((l) => l.textContent?.trim() === 'Bonus');
    expect(bonusRows).toHaveLength(1);
  });

  it('keeps the Bonus row on a weapon whose sheet draws no Attack row', () => {
    render(<ToastHost>{<Sheet item={cutlass} />}</ToastHost>);
    const sheet = screen.getByRole('dialog', { name: 'Sea cutlass' });
    expect(sheet.textContent).toContain('Bonus');
  });

  // Purpose: At hand no longer fills itself, so the sheet has no row to hide a thing there or to show it (#1850).
  it('has no row for At hand, on a thing in hand and on one hidden before', () => {
    const lantern = line('Storm lantern', { equipped: true, details: { slot: 'hand' } });
    for (const atHandHidden of [false, true]) {
      render(<ToastHost>{<Sheet item={{ ...lantern, atHandHidden }} />}</ToastHost>);
      expect(screen.getByRole('dialog', { name: 'Storm lantern' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /At hand/ })).toBeNull();
      cleanup();
    }
  });
});
