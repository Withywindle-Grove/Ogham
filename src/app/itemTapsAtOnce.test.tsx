// @vitest-environment jsdom
// Review S3 of the device copy loop (PR 908; DC6 #891; story 30): on a player's own Pack on the campaign store, an item
// tap while another waits is sent, not dropped, as Give to… is (`giveAtOnce`). Purposes:
//   1. On the item's sheet, "One more" tapped three times while the first waits sends three changes of the count.
//   2. "Show in At hand" on a hidden thing's sheet is sent while another tap waits (Hide left the sheet, F-071).
//   3. Use on an At hand row is sent while another tap waits.
// The screens are drawn with `busy` set, as while a tap waits. Invented items and names only.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { combineEncumbrance } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { ItemRow } from './ItemRow.tsx';
import { ItemSheet, useItemSheetState } from './ItemSheet.tsx';
import { AtOnce } from './tapShown.tsx';

const sent = vi.hoisted(() => [] as string[]);
vi.mock('./services.ts', () => ({ db: null, missingSettings: [], registry: {} }));
vi.mock('../core/commands.ts', async (original) => {
  const real = await original<typeof import('../core/commands.ts')>();
  return {
    ...real,
    // Every tap waits: its answer never comes in these tests.
    runCommand: (_registry: unknown, _db: unknown, _user: unknown, command: { name: string }) => {
      sent.push(command.name);
      return new Promise(() => undefined);
    },
  };
});

beforeEach(() => {
  sent.length = 0;
});
afterEach(cleanup);

const RULES = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 500, tiers: [{ label: 'Fleet', max: 500 }] } }]);
const WREN = { actorId: 'wren', locationId: null, name: 'Wren', ownerUserId: 'sam' } as NamedCarrier;
const SAM: CurrentUser = { id: 'sam', roles: { fen: 'player' } };
const CAMPAIGN = { id: 'fen', name: 'The Reed Marches' } as unknown as OpenCampaign;
const DB = {} as Db;

const torches = {
  id: 'line-torches', actorId: 'wren', locationId: null, name: 'Reed torches', category: 'gear', slots: null, stack: 10, qty: 4, containerLineId: null, equipped: false,
  approval: 'approved', details: {}, weightCoin: 5, perUnits: 1, pinned: false, atHandHidden: false, chargesLeft: null, chargesHidden: false, chargesUsed: 0, spentShown: false,
  notes: '', libraryEntryId: null, sourcePackId: null, sourceEntryId: null, version: 1,
} as unknown as InventoryLine;

/** A lantern in hand: At hand shows it by itself; hidden from there, its sheet offers "Show in At hand". */
const lantern = { ...torches, id: 'line-lantern', name: 'Storm lantern', stack: 1, qty: 1, equipped: true, details: { slot: 'hand' } } as InventoryLine;

const onStore = (node: ReactNode) => <AtOnce.Provider value={{ db: DB, campaignId: CAMPAIGN.id }}>{node}</AtOnce.Provider>;

function Sheet({ item = torches }: { item?: InventoryLine }) {
  const state = useItemSheetState(item);
  return (
    <ItemSheet
      onClose={() => undefined}
      state={state}
      db={DB}
      user={SAM}
      campaign={CAMPAIGN}
      line={item}
      carrier={WREN}
      lines={[item]}
      mode="coin"
      rules={RULES}
      others={[]}
      may
      busy
      run={async (write) => (await write()).ok}
      entry={null}
      chargeRules={{ hidden: false, dice: {}, rechargeable: false }}
      rechargeDefault={false}
      secret={null}
      packShortName={null}
      problem={null}
      blockedEquip={null}
      onNote={() => undefined}
    />
  );
}

function Row() {
  return (
    <ItemRow
      db={DB}
      user={SAM}
      campaign={CAMPAIGN}
      line={torches}
      carrier={WREN}
      lines={[torches]}
      mode="coin"
      rules={RULES}
      others={[]}
      may
      open={false}
      onToggle={() => undefined}
      atHand
      busy
      run={async (write) => (await write()).ok}
      entry={null}
      chargeRules={{ hidden: false, dice: {}, rechargeable: false }}
      rechargeDefault={false}
      onNote={() => undefined}
      secret={null}
      packShortName={null}
      problem={null}
      castingNote={null}
      blockedEquip={null}
    />
  );
}

describe('item taps on the store while one waits (review S3)', () => {
  it('sends "One more" three times', async () => {
    render(<ToastHost>{onStore(<Sheet />)}</ToastHost>);
    const more = screen.getByRole('button', { name: 'One more Reed torches' });
    for (let i = 0; i < 3; i += 1) await userEvent.click(more);
    expect(sent).toEqual(['inventory.setQty', 'inventory.setQty', 'inventory.setQty']);
  });

  it('sends "Show in At hand"', async () => {
    render(<ToastHost>{onStore(<Sheet item={{ ...lantern, atHandHidden: true }} />)}</ToastHost>);
    await userEvent.click(screen.getByRole('button', { name: /Show in At hand/ }));
    expect(sent).toEqual(['inventory.atHand']);
  });

  it('sends Use on an At hand row', async () => {
    render(<ToastHost>{onStore(<Row />)}</ToastHost>);
    await userEvent.click(screen.getByRole('button', { name: 'Use Reed torches' }));
    expect(sent).toEqual(['item.use']);
  });
});
