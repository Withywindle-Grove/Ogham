// @vitest-environment jsdom
// The item's sheet and the container's sheet (spec pack-tab-lists-and-rules, An item's sheet, A container's sheet;
// pt-8, pt-17, pt-18, pt-19, pt-39, pt-49; frames 85-B1, 85-B2; LR-7, #1028). Seam B. Purposes, in plain words:
//   1. Move to is radio rows (ff-7; frames 94-7C, 94-P3) of this character's places, the one the thing is in first
//      and chosen, each with what it holds at the right ("3 things", "empty"; a container is its own box, counted in
//      neither Worn nor Carried loose); no "Put in" row; no Party Stash (F-070): Give to still lists it.
//   2. One tap on a container moves the whole thing there at once (the built move command), with Undo in the toast,
//      and the toast's Undo is the log's Undo of that move on the row it answered.
//   3. A container that cannot take it stays tappable (never disabled) and says why in a pop-up; nothing is sent.
//   4. Worn puts armour on (the built put-on command), with Undo in the toast.
//   5. Give to, Use a charge and Drop sit on one row in the leaving fill; Drop removes it at once with Undo.
//   6. A container's sheet says what it holds and weighs empty, draws the fill bar, lists its things, moves only to
//      Worn (never Carried loose or the Party Stash), and Empty puts all in it into Carried loose at once, no question,
//      with Undo in the toast.
//   7. A plain ✕ closes the sheet.
// Invented names and numbers only (hard rule 2); whole numbers (hard rule 8).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { combineEncumbrance } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { ItemSheet, useItemSheetState } from './ItemSheet.tsx';

const sent = vi.hoisted(() => [] as { name: string; input: Record<string, unknown> }[]);
const undone = vi.hoisted(() => [] as { type: string; row: unknown }[]);
vi.mock('./services.ts', () => ({ db: null, missingSettings: [], registry: {} }));
vi.mock('../core/commands.ts', async (original) => {
  const real = await original<typeof import('../core/commands.ts')>();
  return {
    ...real,
    runCommand: (_registry: unknown, _db: unknown, _user: unknown, command: { name: string }, input: Record<string, unknown>) => {
      sent.push({ name: command.name, input });
      return Promise.resolve({ ok: true, value: null, target: { key: `answered-${command.name}`, version: 2 } });
    },
  };
});
// The class's rules and the setting's warnings let everything on here (their own tests are EquipWarning's).
vi.mock('./EquipWarning.tsx', async (original) => {
  const real = await original<typeof import('./EquipWarning.tsx')>();
  return { ...real, checkEquip: () => Promise.resolve({ blocked: [], blocks: [], stopsCasting: null, warnings: [], skipped: [] }) };
});
vi.mock('../core/undo.ts', async (original) => {
  const real = await original<typeof import('../core/undo.ts')>();
  return {
    ...real,
    undoLatest: (_registry: unknown, _db: unknown, _user: unknown, _campaign: string, type: string, row: unknown) => {
      undone.push({ type, row });
      return Promise.resolve({ kind: 'undone', result: { ok: true, value: null } });
    },
  };
});

beforeEach(() => {
  sent.length = 0;
  undone.length = 0;
});
afterEach(cleanup);

const RULES = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Unhurried', max: 1000 }] } }]);
const WENNA = { actorId: 'wenna', locationId: null, name: 'Wenna Rook', ownerUserId: 'sam', campaignId: 'fen' } as unknown as NamedCarrier;
const STASH = { actorId: null, locationId: 'stash-1', name: 'Party Stash', campaignId: 'fen' } as unknown as NamedCarrier;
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

const backpack = line('Backpack', { weightCoin: 20, equipped: true, details: { slot: 'worn', container: { capacityCoin: 400 } } });
const pouch = line('Belt pouch', { weightCoin: 1, details: { container: { capacityCoin: 50 } } });
const quiver = line('Quiver', { weightCoin: 5, details: { container: { capacityCount: 24, holds: ['ammunition'] } } });
const rope = line('Coil of rope', { weightCoin: 25, containerLineId: backpack.id, details: { description: 'Fifty feet of tarred hemp.' } });
const rations = line('Dry rations', { weightCoin: 20, qty: 3, stack: 7, containerLineId: backpack.id });
const skin = line('Waterskin', { weightCoin: 10, containerLineId: backpack.id });
const coat = line('Quilted coat', { weightCoin: 100, details: { slot: 'armour' } });
const wand = line('Willow wand', { weightCoin: 5, chargesLeft: 4, details: { charges: { dice: '1d6' } } });
const PACK = [backpack, pouch, quiver, rope, rations, skin, coat, wand];

function Sheet({ item, onClose = () => undefined, attack = null }: { item: InventoryLine; onClose?: () => void; attack?: string | null }) {
  const state = useItemSheetState(item);
  return (
    <ItemSheet
      {...(attack ? { weapon: attack, weaponRows: [{ label: 'Class at level 1', value: attack }] } : {})}
      onClose={onClose}
      state={state}
      db={null as unknown as Db}
      user={SAM}
      campaign={CAMPAIGN}
      line={item}
      carrier={WENNA}
      lines={PACK}
      mode="coin"
      rules={RULES}
      others={[STASH]}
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
      onNote={() => undefined}
    />
  );
}

const draw = (item: InventoryLine, onClose?: () => void) => render(<ToastHost>{<Sheet item={item} {...(onClose ? { onClose } : {})} />}</ToastHost>);
const moveTo = () => screen.getByRole('radiogroup', { name: /^Move/ });
const buttonWords = (root: HTMLElement) => within(root).getAllByRole('button').map((b) => b.textContent?.trim());
const placeNames = (root: HTMLElement) => within(root).getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
/** What a row says it holds, as a screen reader hears it (its description). */
const holds = (row: HTMLElement) => document.getElementById(row.getAttribute('aria-describedby') ?? '')?.textContent;

describe("the item's sheet: Move to (85-B1; ff-7 radio rows)", () => {
  it('is radio rows of this character’s places, the backpack first and chosen, each with what it holds; no Put in row, no Party Stash', () => {
    draw(rope);
    const group = moveTo();
    expect(placeNames(group)).toEqual(['Backpack', 'Carried loose', 'Belt pouch', 'Quiver']);
    expect(within(group).getAllByRole('radio').map(holds)).toEqual(['3 things', '2 things', 'empty', 'empty']);
    expect(within(group).getByRole('radio', { name: 'Backpack' }).getAttribute('aria-checked')).toBe('true');
    expect(within(group).getByRole('radio', { name: 'Belt pouch' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: /Put in/ })).toBeNull();
  });

  it('says "empty" for Worn on the coat’s sheet: the worn backpack is its own box, not a thing worn', () => {
    draw(coat);
    expect(holds(within(moveTo()).getByRole('radio', { name: 'Worn' }))).toBe('empty');
  });

  it('moves the rope into the pouch at once, and the toast’s Undo takes back that move', async () => {
    draw(rope);
    await userEvent.click(within(moveTo()).getByRole('radio', { name: 'Belt pouch' }));
    expect(sent).toEqual([{ name: 'inventory.move', input: expect.objectContaining({ containerLineId: pouch.id, qty: 1, of: 1, to: WENNA }) }]);
    expect(await screen.findByText('Moved Coil of rope to the Belt pouch')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(undone).toEqual([{ type: 'inventory.move', row: { key: 'answered-inventory.move', version: 2 } }]);
  });

  it('moves the rations, all three, to Carried loose at once', async () => {
    draw(rations);
    await userEvent.click(within(moveTo()).getByRole('radio', { name: 'Carried loose' }));
    expect(sent).toEqual([{ name: 'inventory.move', input: expect.objectContaining({ qty: 3, of: 3, to: WENNA }) }]);
    expect(sent[0]!.input.containerLineId).toBeUndefined();
    expect(await screen.findByText('Moved all Dry rations ×3 to Carried loose')).toBeTruthy();
  });

  // Purpose (page 92 part 2, 92-8): a place that cannot take it says why in the pop-up from the tapped row, not a
  // centred pop-up; nothing is sent.
  it('keeps the quiver tappable for a rope and says why in the pop-up from its row; nothing is sent', async () => {
    draw(rope);
    const q = within(moveTo()).getByRole('radio', { name: 'Quiver' });
    expect(q.hasAttribute('disabled')).toBe(false);
    await userEvent.click(q);
    expect((await screen.findByRole('status')).textContent).toContain('The Quiver can’t take Coil of rope');
    expect(screen.queryByRole('dialog', { name: 'The Quiver can’t take Coil of rope' })).toBeNull();
    expect(sent).toEqual([]);
  });

  // Purpose (page 92 part 2, 92-7): put on with nothing put away and no casting stopped is a result the row shows, so
  // no toast; the log keeps its Undo.
  it('puts the coat on from Worn, with no toast', async () => {
    draw(coat);
    expect(placeNames(moveTo())).toEqual(['Carried loose', 'Worn', 'Backpack', 'Belt pouch', 'Quiver']);
    await userEvent.click(within(moveTo()).getByRole('radio', { name: 'Worn' }));
    await vi.waitFor(() => expect(sent.map((s) => s.name)).toContain('inventory.equip'));
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull());
    expect(screen.queryByText('Quilted coat worn')).toBeNull();
  });

  // Purpose (F-070; 97-G27, #1672): the Party Stash left Move to; the Give sheet sends there with a button of its own,
  // never as one of the people.
  it('has no Party Stash in Move to, and the Give sheet has Send to party stash', async () => {
    draw(rope);
    expect(within(moveTo()).queryByRole('radio', { name: 'Party Stash' })).toBeNull();
    await userEvent.click(within(screen.getByRole('group', { name: 'Out of the pack' })).getByRole('button', { name: 'Give to' }));
    const give = within(await screen.findByRole('dialog', { name: /Give/ }));
    expect(give.getByRole('button', { name: 'Send to party stash' })).toBeTruthy();
    expect(give.queryByRole('radio', { name: /stash/i })).toBeNull();
  });
});

describe("the item's sheet: the leaving fill (pt-17, pt-39)", () => {
  it('puts Give to, Use a charge and Drop on one row in the leaving fill', () => {
    draw(wand);
    const row = screen.getByRole('group', { name: 'Out of the pack' });
    expect(buttonWords(row)).toEqual(['Give to', 'Use a charge', 'Drop']);
    for (const b of within(row).getAllByRole('button')) expect(b.className).toContain('button-secondary--leaving');
  });

  it('drops the rope at once, with Undo in the toast', async () => {
    draw(rope);
    await userEvent.click(within(screen.getByRole('group', { name: 'Out of the pack' })).getByRole('button', { name: 'Drop' }));
    expect(sent).toEqual([{ name: 'inventory.remove', input: expect.objectContaining({ qty: 1, of: 1 }) }]);
    expect(await screen.findByText('Dropped Coil of rope')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(undone.map((u) => u.type)).toEqual(['inventory.remove']);
  });

  it('closes with a plain ✕', async () => {
    const onClose = vi.fn();
    draw(rope, onClose);
    await userEvent.click(screen.getByRole('button', { name: /Close/ }));
    expect(onClose).toHaveBeenCalled();
  });
});

// The feedback fixes on the item's sheet (FB-4, #1370). Purposes, in plain words:
//   10. A weapon whose Attack row shows has no "Bonus" row: the Attack line holds both numbers (F-038).
//   11. The sheet has no "Hide from At hand" row; a thing already hidden keeps "Show in At hand", its way back (F-071).
describe("the item's sheet: FB-4's removals", () => {
  const cutlass = line('Sea cutlass', { weightCoin: 30, details: { category: 'weapon', slot: 'hand', bonus: 1, weapon: { damage: '1d6', magicBonus: 1 } } });

  it('shows no Bonus row on a weapon with its Attack row, and keeps the Attack row', () => {
    render(<ToastHost>{<Sheet item={cutlass} attack="+1, 1d6+1" />}</ToastHost>);
    const sheet = screen.getByRole('region', { name: 'Sea cutlass' });
    expect([...sheet.querySelectorAll('.book-label')].map((l) => l.textContent?.trim())).not.toContain('Bonus');
    expect(screen.getByRole('button', { name: /^Attack/ })).toBeTruthy();
  });

  // Purpose (review of PR 1381, nit 4): only the bare number the Attack line holds leaves; a bonus in words stays.
  it('keeps a bonus in words beside the Attack row, and drops only the bare number', () => {
    const charmed = line('Charmed cutlass', { weightCoin: 30, details: { category: 'weapon', slot: 'hand', bonus: '+1 to saves', weapon: { damage: '1d6', magicBonus: 1 } } });
    render(<ToastHost>{<Sheet item={charmed} attack="+1, 1d6+1" />}</ToastHost>);
    const sheet = screen.getByRole('region', { name: 'Charmed cutlass' });
    expect(sheet.textContent).toContain('+1 to saves');
    const bonusRows = [...sheet.querySelectorAll('.book-label')].filter((l) => l.textContent?.trim() === 'Bonus');
    expect(bonusRows).toHaveLength(1);
  });

  it('keeps the Bonus row on a weapon whose sheet draws no Attack row', () => {
    draw(cutlass);
    const sheet = screen.getByRole('region', { name: 'Sea cutlass' });
    expect(sheet.textContent).toContain('Bonus');
  });

  it('has no Hide from At hand row; a hidden thing keeps Show in At hand, which shows it again', async () => {
    const lantern = line('Storm lantern', { equipped: true, details: { slot: 'hand' } });
    draw(lantern);
    expect(screen.queryByRole('button', { name: /Hide from At hand/ })).toBeNull();
    cleanup();
    draw({ ...lantern, atHandHidden: true });
    await userEvent.click(screen.getByRole('button', { name: 'Show in At hand' }));
    expect(sent).toEqual([{ name: 'inventory.atHand', input: expect.objectContaining({ hidden: false }) }]);
  });
});

describe("the container's sheet (85-B2)", () => {
  it('says what it holds and weighs empty, draws the fill bar and lists its things', () => {
    draw(backpack);
    const sheet = screen.getByRole('region', { name: 'Backpack' });
    expect(sheet.textContent).toContain('Holds 95 of 400 coins’ weight, weighs 20 empty');
    expect(sheet.querySelector('.load-bar')).not.toBeNull();
    const inIt = screen.getByRole('group', { name: 'In it, 3 things' });
    expect([...inIt.querySelectorAll('.list-row__title')].map((r) => r.textContent)).toEqual(['Coil of rope', 'Dry rations ×3', 'Waterskin']);
  });

  it('moves only to Worn (here), never Carried loose or the Party Stash', () => {
    draw(backpack);
    const group = screen.getByRole('radiogroup', { name: 'Move the Backpack and all in it to' });
    expect(placeNames(group)).toEqual(['Worn']);
  });

  it('empties all in it into Carried loose at once, no question, with Undo in the toast', async () => {
    draw(backpack);
    const row = screen.getByRole('group', { name: 'Out of the pack' });
    expect(buttonWords(row)).toEqual(['Empty', 'Give to', 'Drop']);
    expect(within(row).getByRole('button', { name: 'Empty' }).className).not.toContain('button-secondary--leaving');
    await userEvent.click(within(row).getByRole('button', { name: 'Empty' }));
    expect(sent).toEqual([{ name: 'inventory.empty', input: expect.objectContaining({ to: 'carried' }) }]);
    expect(screen.queryByRole('dialog', { name: /Empty/ })).toBeNull();
    expect(await screen.findByText('Emptied the Backpack: 3 things to Carried loose')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(undone.map((u) => u.type)).toEqual(['inventory.empty']);
  });
});

// The fewer toasts of the Pack (page 92 part 2, 92-T; ticket #1338). Purposes, in plain words:
//   8. "One fewer" at one says why in the pop-up from that button, not a toast; nothing is sent.
//   9. The move sheet's main button with nothing chosen says why in the pop-up from that button, not a toast; nothing
//      is confirmed.
describe('refusals as the pop-up from the button (page 92 part 2, 92-8)', () => {
  it('One fewer at one says "One is the fewest." in the pop-up from the button, with no toast and nothing sent', async () => {
    draw(line('Dry rations', { weightCoin: 20, qty: 1, stack: 7, containerLineId: backpack.id }));
    await userEvent.click(screen.getByRole('button', { name: 'One fewer Dry rations' }));
    const tip = await screen.findByRole('status');
    expect(tip.textContent).toContain('One is the fewest.');
    expect(tip.textContent).toContain('To be rid of it, Drop it.');
    expect(document.querySelector('.toast')).toBeNull();
    expect(sent).toEqual([]);
  });

  it('Put in with nothing chosen says "Choose where it goes." in the pop-up from the button, with no toast', async () => {
    const { MoveSheet } = await import('./ItemMoves.tsx');
    // Carried loose already, with no container: nowhere to put it.
    const badge = line('Lantern Warden badge');
    const confirmed = vi.fn();
    render(
      <ToastHost>
        <MoveSheet action="put" line={badge} lines={[badge]} mode="coin" busy={false} onClose={() => undefined} onConfirm={confirmed} />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Put in' }));
    expect((await screen.findByRole('status')).textContent).toContain('Choose where it goes.');
    expect(document.querySelector('.toast')).toBeNull();
    expect(confirmed).not.toHaveBeenCalled();
  });
});
