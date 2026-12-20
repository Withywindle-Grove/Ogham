// @vitest-environment jsdom
// The Pack in the GM's view as the player (page 32, M3g, M3g2; pg32-3, pg32-4; approved 2026-11-21; row C15e of
// plans/test-feedback-2026-11-19.md), on the stand-in database. Invented names and figures.
//   Purpose:
//   1. In the view a cursed item's sheet shows the player's words and no "Hidden from players" group, then the GM's
//      line (the closed eye and the hidden facts, its lead-in "Only you see this:" gone: fxl-2, ⚑ 7 B; SB-7) and
//      eye rows (MG-5, 85-F2) above Give to; an item with nothing hidden shows neither.
//   2. A blade whose only hidden thing is its figure (a magic bonus of −1) carries it in the GM's line, "the true figure
//      is …", with no eye row (nothing on the GM's sheet to reveal); the player's own figure in the view leaves out the
//      −1: the sheet's words, the GM's line aside, are Sam's own sheet's.
//   3. A cursed blade (its curse a hidden field) reads as M3g2 does, less its lead-in: "The true figure is d20 −1,
//      cursed.", with the curse's eye row.
//   4. The Pack's list in the view shows nothing the player does not see: a hidden charge count reads as the player's
//      "Charges: ?"; its sheet's GM line gives the count.
//   5. A tap on a fact's eye tells it, logged as his (MG-5; once the Reveal pop-up, k22-8).
//   6. Outside the view (Players › Inventory › Whose pack) the GM's item sheet keeps the "Hidden from players" group's
//      lines without their buttons, no GM line, and the eye rows (k22-8, pick 13; MG-5).
//   6b. From the pack's door a made thing's Approve and Send back give the Notices toast and its Undo; offline, each
//      says why it waits and writes nothing (#1456; delta review of PR 1060, finding 3).
//   7. What the GM adds in the view is logged as his, and no charges prompt follows it there (it does outside).
//   8. In armour mode the view's Pack has no treasure switch; the GM's own pack keeps it.
//   9. The GM's line's words, and a weapon's hidden figures (the pure parts).
//  10. (Audit fix 6) The GM's line names only what is really hidden from the player: a −1 the player's own copy of the
//      sword already shows ("Magic bonus -1") is no secret, so a sword whose only secret it was has no GM line, and a
//      cursed one whose −1 Sam's copy shows names the curse alone.
//  11. (Audit fix 7) The GM's line sits under the item's figures, after its details, as M3g2 draws it.
//  12. (Audit 3, A; MG-5) An eye tapped from the keyboard keeps focus on that eye, which reads its new state (the
//      Reveal pop-up, whose ✕ gave focus back to "Reveal", is gone with MG-5).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { hiddenFigures } from './CarrierItems.tsx';
import { gmLineWords } from './ItemSheet.tsx';
import { ChargesDialog } from './ChargesDialog.tsx';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { HIDDEN_FROM_PLAYER, type AttackRoll } from '../modules/characters/play.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

/** An inventory line on Wren, with the stand-in database's defaults. */
function line(name: string, extra: Record<string, unknown> = {}) {
  world.tables.inventory_lines.push({
    id: `line-${name.toLowerCase().replace(/\W+/g, '-')}`,
    campaign_id: campaign,
    actor_id: wren,
    location_id: null,
    library_entry_id: null,
    name,
    category: 'gear',
    weight_coin: null,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: {},
    source_pack_id: null,
    source_entry_id: null,
    charges_left: null,
    charges_hidden: false,
    charges_used: 0,
    spent_shown: false,
    last_roll: null,
    pinned: false,
    at_hand_hidden: false,
    approval: 'approved',
    per_units: 1,
    version: 1,
    created_at: `2026-10-23T10:00:0${world.tables.inventory_lines.length}Z`,
    ...extra,
  });
}

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Reed Marches', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  // Invented rules: wands' charges hidden from their holders.
  entry('rulesSet', 'fen-rules', 'Fen rules', { magicItems: { charges: { wand: '2d10', hidden: true, rechargeable: false } } });
  entry('item', 'rope', 'Coil of rope', { category: 'gear', weightCoin: 50 });
  // A ring whose curse only the GM reads (a hidden field).
  entry('item', 'moon-ring', 'Moon ring', { category: 'ring', description: 'A plain band of old bronze.', fields: { Curse: 'Cold at the full moon' }, gmOnly: ['fields'] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  line('Moon ring', { library_entry_id: 'entry-moon-ring', source_pack_id: 'pack-fen', source_entry_id: 'moon-ring', category: 'ring', item_data: { id: 'moon-ring', name: 'Moon ring', category: 'ring', description: 'A plain band of old bronze.' } });
  line('Coil of rope', { library_entry_id: 'entry-rope', source_pack_id: 'pack-fen', source_entry_id: 'rope' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

/** The GM opens Wren's Pack from the Players row: the view, on its Pack tab. */
async function openWrensPack(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: "Open Wren’s pack" }));
  await waitFor(() => expect(screen.getByRole('note').getAttribute('aria-label')).toBe('Sam’s view of Wren. What you do here is logged as yours.'));
  return user;
}

describe("the Pack in the GM's view (C15e; M3g, M3g2)", () => {
  it("a cursed item's sheet is the player's, plus the GM's line and the eye rows above Give to; a plain item shows neither", async () => {
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Moon ring/ }));
    const sheet = within(screen.getByRole('region', { name: 'Moon ring' }));
    expect(sheet.getByText('A plain band of old bronze.')).toBeTruthy();
    // The GM's line words the facts still hidden (K22e): its curse field says both that it's cursed and how.
    // Its lead-in is gone (fxl-2, ⚑ 7 B): the closed eye, then the facts, with a capital first letter (SB-7).
    expect(sheet.getByText('Cursed, Cold at the full moon.')).toBeTruthy();
    expect(sheet.queryByText(/Only you see this/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Moon ring' }).querySelector('.gm-line svg')).toBeTruthy();
    // No GM tool on the player's sheet: the hidden group's facts are the eye rows (MG-5).
    expect(sheet.queryByRole('group', { name: 'Hidden from players' })).toBeNull();
    // Give to sits in the leaving fill under the rows (LR-7, #1028).
    const all = [...screen.getByRole('region', { name: 'Moon ring' }).querySelectorAll('button')];
    const firstEye = all.findIndex((b) => b.getAttribute('role') === 'switch');
    expect(firstEye).toBeGreaterThanOrEqual(0);
    expect(firstEye).toBeLessThan(all.findIndex((b) => b.textContent === 'Give to'));
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: /^Coil of rope/ }));
    const rope = within(screen.getByRole('region', { name: 'Coil of rope' }));
    expect(rope.queryByText(/Only you see this/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Coil of rope' }).querySelector('.gm-line')).toBeNull();
    expect(rope.queryByRole('switch')).toBeNull();
  });

  it("a −1 that Sam's own copy shows is no secret: no GM line, no eye rows; the sheet is exactly Sam's own", async () => {
    line('Old bronze sword', { category: 'weapon', item_data: { category: 'weapon', weapon: { damage: '1d8', magicBonus: -1 } } });
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Old bronze sword/ }));
    const region = screen.getByRole('region', { name: 'Old bronze sword' });
    const sheet = within(region);
    // The copy's bonus, in words (FX2-8): "Bonus −1", never the raw "Magic bonus".
    expect(sheet.getByText('Bonus')).toBeTruthy();
    expect(region.textContent).toContain('Bonus −1');
    expect(sheet.queryByText(/Only you see this/)).toBeNull();
    expect(sheet.queryByRole('switch')).toBeNull();
    // The player's words: everything on the sheet but the GM's line. No GM figure joins them (no "the true figure", no
    // hidden part); what they show of the item's own copy is Sam's (the scope check on #34: the copy's raw bonus).
    const playersWords = (el: HTMLElement) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelector('.gm-line')?.remove();
      return copy.textContent ?? '';
    };
    const inView = playersWords(region);
    expect(inView).not.toMatch(/true figure|hidden from the player|Only you see this/);
    // Sam's own sheet for the same sword reads exactly the same.
    cleanup();
    world.signInAs(sam);
    const samUser = userEvent.setup();
    render(<Root db={world.db} />);
    await samUser.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(samUser, 'Pack');
    await samUser.click(await screen.findByRole('button', { name: /^Old bronze sword/ }));
    expect(playersWords(screen.getByRole('region', { name: 'Old bronze sword' }))).toBe(inView);
  });

  it('a cursed blade whose −1 Sam\'s copy shows names the curse alone: "Cursed.", with its eye row', async () => {
    world.tables.library_entries.push({
      id: 'entry-bronze-sword',
      pack_id: 'pack-fen',
      kind: 'item',
      pack_entry_id: 'bronze-sword',
      name: 'Old bronze sword',
      data: { id: 'bronze-sword', name: 'Old bronze sword', category: 'weapon', weapon: { damage: '1d8', magicBonus: -1 }, cursed: true, gmOnly: ['cursed'] },
    });
    line('Old bronze sword', {
      category: 'weapon',
      library_entry_id: 'entry-bronze-sword',
      source_pack_id: 'pack-fen',
      source_entry_id: 'bronze-sword',
      item_data: { id: 'bronze-sword', name: 'Old bronze sword', category: 'weapon', weapon: { damage: '1d8', magicBonus: -1 } },
    });
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Old bronze sword/ }));
    const sheet = within(screen.getByRole('region', { name: 'Old bronze sword' }));
    // Some of it shown (the −1, in Sam's copy), some hidden (the curse): the line names only the hidden part.
    expect(sheet.getByText('Bonus')).toBeTruthy();
    expect(sheet.getByText('Cursed.')).toBeTruthy();
    expect(sheet.queryByText(/Only you see this/)).toBeNull();
    expect(sheet.getAllByRole('switch').map((s) => s.getAttribute('aria-label'))).toEqual(['Shown to players: That it’s cursed']);
  });

  it("puts the GM's line under the item's figures, after its details (M3g2)", async () => {
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Moon ring/ }));
    const region = screen.getByRole('region', { name: 'Moon ring' });
    const gmLine = region.querySelector('.gm-line') as HTMLElement;
    // Its figures lead the sheet in the facts line since page 85 (85-B1); a ring with no other field has no field lines.
    const details = region.querySelector('.item-fields') ?? (region.querySelector('.pack__facts') as HTMLElement);
    expect(gmLine).toBeTruthy();
    expect(details).toBeTruthy();
    expect(details.compareDocumentPosition(gmLine) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the list shows the player's \"Charges: ?\" for a hidden count; the sheet's GM line gives the count", async () => {
    line('Murky wand', { category: 'wand', charges_hidden: true, charges_used: 1 });
    world.tables.inventory_line_secrets.push({ id: 'line-murky-wand', campaign_id: campaign, charges_total: 4, spent: false });
    const user = await openWrensPack();
    const row = await screen.findByRole('button', { name: /^Murky wand/ });
    expect(row.textContent).toContain('Charges: ?');
    expect(row.textContent).not.toMatch(/hidden|left/);
    await user.click(row);
    const sheet = within(screen.getByRole('region', { name: 'Murky wand' }));
    expect(sheet.getByText('3 charges left.')).toBeTruthy();
    expect(sheet.queryByText(/Only you see this/)).toBeNull();
    expect(sheet.getByRole('switch', { name: 'Shown to players: Its charges' })).toBeTruthy();
    // The GM's Recharge sits on his own sheet; the count is told from its eye row (MG-5).
    expect(sheet.queryByRole('button', { name: 'Reveal the count' })).toBeNull();
    expect(sheet.queryByRole('button', { name: /^Recharge/ })).toBeNull();
  });

  // Purpose (MG-5): in the view a tap on a fact's eye tells it, logged as his, and the sheet stays open.
  it('a tap on an eye tells a hidden field, logged as his', async () => {
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Moon ring/ }));
    await user.click(screen.getByRole('switch', { name: 'Shown to players: Curse' }));
    await waitFor(() => expect(world.tables.inventory_lines[0]!.item_data).toMatchObject({ fields: { Curse: 'Cold at the full moon' } }));
    expect(world.tables.events.filter((e) => e.type === 'inventory.tell').map((e) => e.actor_user_id)).toEqual([gm]);
    expect(screen.getByRole('dialog', { name: 'Moon ring' })).toBeTruthy();
  });

  // Purpose (audit 3, A; MG-5): an eye tapped from the keyboard keeps focus on that eye, which reads its new state.
  it('an eye tapped from the keyboard keeps focus, and reads its new state', async () => {
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Moon ring/ }));
    screen.getByRole('switch', { name: 'Shown to players: Curse' }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Shown to players: Curse' }).getAttribute('aria-checked')).toBe('true'));
    expect(document.activeElement).toBe(screen.getByRole('switch', { name: 'Shown to players: Curse' }));
  });

  it("outside the view the GM's item sheet keeps the hidden group's lines without buttons, no GM line, and the eye rows", async () => {
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
    await user.click(await screen.findByRole('button', { name: /^Moon ring/ }));
    const hidden = within(screen.getByRole('group', { name: 'Hidden from players' }));
    expect(hidden.getByText('Cold at the full moon')).toBeTruthy();
    expect(hidden.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/Only you see this/)).toBeNull();
    expect(screen.getByRole('switch', { name: 'Shown to players: Curse' })).toBeTruthy();
  });

  it('a made thing opens the made-thing sheet from the pack’s door too, and its Approve approves it (#1456)', async () => {
    // Purpose (#1456; 85-D2): from the GM's own view of Wren's pack, a thing Sam made opens the same sheet as from
    // Notices ("Made by …", Edit, Send back and Approve), not the old Approve and Decline; Approve approves it; offline
    // it says why it waits instead (review of PR 1060, finding 7).
    line('Bone whistle', { weight_coin: 1, approval: 'pending', item_data: { description: 'Heard a mile off.' } });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
    await user.click(await screen.findByRole('button', { name: /waiting for the GM/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Waiting for the GM' })).getByRole('button', { name: /^Bone whistle/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Bone whistle' }));
    expect(await sheet.findByText(/^Made by Wren, [^.]+\. Waiting in Notices\.$/)).toBeTruthy();
    expect(sheet.getByText('Heard a mile off.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Decline' })).toBeNull();
    for (const name of ['Edit', 'Send back', 'Approve']) expect(sheet.getByRole('button', { name })).toBeTruthy();
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    try {
      await user.click(sheet.getByRole('button', { name: 'Approve' }));
      expect(await screen.findByText('Approving it waits until you’re back.')).toBeTruthy();
      expect(world.tables.inventory_lines.find((l) => l.name === 'Bone whistle')).toMatchObject({ approval: 'pending' });
      await user.keyboard('{Escape}');
    } finally {
      act(() => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
        window.dispatchEvent(new Event('online'));
      });
    }
    await user.click(sheet.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Bone whistle')).toMatchObject({ approval: 'approved' }));
    // Its toast has the Notices words and the log's Undo: the thing waits again (delta review of PR 1060, finding 3).
    expect(await screen.findByText('Approved Bone whistle')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Bone whistle')).toMatchObject({ approval: 'pending' }));
  });

  it('Send back from the pack’s door says why it waits offline, then sends it back with the Notices words and Undo', async () => {
    // Purpose (85-D2, "Undo on each"; delta review of PR 1060, finding 3 and its offline nit): from the GM's own view of
    // Wren's pack, Send back offline opens the blocked pop-up and writes nothing; online it sends the made thing back,
    // the toast reads "Sent back Bone whistle", and its Undo brings the thing back waiting.
    line('Bone whistle', { weight_coin: 1, approval: 'pending' });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
    await user.click(await screen.findByRole('button', { name: /waiting for the GM/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Waiting for the GM' })).getByRole('button', { name: /^Bone whistle/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Bone whistle' }));
    await sheet.findByText(/Waiting in Notices\.$/);
    const events = world.tables.events.length;
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    try {
      await user.click(sheet.getByRole('button', { name: 'Send back' }));
      expect(await screen.findByText('Sending it back waits until you’re back.')).toBeTruthy();
      expect(world.tables.events).toHaveLength(events);
      await user.keyboard('{Escape}');
    } finally {
      act(() => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
        window.dispatchEvent(new Event('online'));
      });
    }
    await user.click(sheet.getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Bone whistle')).toBeUndefined());
    expect(await screen.findByText('Sent back Bone whistle')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Bone whistle')).toMatchObject({ approval: 'pending' }));
  });

  it('what the GM adds in the view is logged as his, and no charges prompt follows it there', async () => {
    world.tables.library_entries.push({ id: 'entry-reed-wand', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-wand', name: 'Reed wand', data: { id: 'reed-wand', name: 'Reed wand', category: 'wand', weightCoin: 1 } });
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: 'Add item' }));
    await user.type(await screen.findByLabelText('Search items'), 'reed');
    await user.click(screen.getByRole('button', { name: 'Choose Reed wand' }));
    await user.click(screen.getByRole('button', { name: 'Add 1 Reed wand' }));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.name === 'Reed wand')).toHaveLength(1));
    expect(world.tables.events.filter((e) => e.type === 'inventory.add').map((e) => e.actor_user_id)).toEqual([gm]);
    await screen.findByRole('button', { name: /^Reed wand/ });
    expect(screen.queryByRole('dialog', { name: 'Charges of Reed wand' })).toBeNull();
  });

  it("in armour mode the view's Pack has no treasure switch; the GM's own pack keeps it", async () => {
    Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'armour' } } });
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!;
    rules.data = { ...(rules.data as object), encumbrance: { mode: 'armour', armour: { maxLoadCoin: 500, movement: [{ armour: 'none', withoutTreasure: '100 ft', withTreasure: '70 ft' }] } } };
    const user = await openWrensPack();
    await screen.findByText(/carrying treasure/i);
    expect(screen.queryByRole('button', { name: /^Switch (on|off)$/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
    expect(await screen.findByRole('button', { name: /^Switch (on|off)$/ })).toBeTruthy();
  });
});

describe('the charges pop-up keeps its own sentence (fxl-2, ⚑ 7 B)', () => {
  // Purpose: the GM's line lost its lead-in, but "Only you see this count." on the charges pop-up is another sentence
  // and stays, for a hidden count.
  it('"Only you see this count." still shows for a hidden count', () => {
    const wand = { id: 'line-murky-wand', name: 'Murky wand', category: 'wand', details: {}, chargesHidden: true } as unknown as InventoryLine;
    const carrier = { actorId: wren, locationId: null, name: 'Wren', ownerUserId: sam } as unknown as NamedCarrier;
    const rules = { hidden: true, dice: { wand: '2d6' }, rechargeable: false };
    render(<ChargesDialog db={world.db} user={{ id: gm, roles: { [campaign]: 'gm' } }} line={wand} rules={rules} campaignId={campaign} carrier={carrier} busy={false} run={async () => true} onDone={() => undefined} />);
    expect(screen.getByText('Only you see this count.')).toBeTruthy();
  });
});

describe("the GM's line's words (pure)", () => {
  // Purpose: M3g2's form less its lead-in (fxl-2, ⚑ 7 B; SB-7): the facts joined by commas, a capital first letter and a
  // closing full stop.
  it("follows M3g2's form: the true figure first, then the hidden values, then the count; null when nothing is hidden", () => {
    expect(gmLineWords([], null, [])).toBeNull();
    expect(gmLineWords([{ label: 'Cursed', value: 'Yes' }], null, ['the true figure is d20 −1'])).toBe('The true figure is d20 −1, cursed.');
    // M3g's form: the values, a yes-or-no field by its name, a "no" left out.
    expect(gmLineWords([{ label: 'True name', value: 'Ring of the Drowned Bell' }, { label: 'Fields', lines: [{ label: 'Saves', value: '+1 to saves.' }] }, { label: 'Cursed', value: 'Yes' }, { label: 'Magic', value: 'No' }], null, [])).toBe(
      'Ring of the Drowned Bell, +1 to saves, cursed.',
    );
    expect(gmLineWords([], { total: 5, spent: false, used: 2 }, [])).toBe('3 charges left.');
    expect(gmLineWords([], { total: 2, spent: false, used: 1 }, [])).toBe('1 charge left.');
    expect(gmLineWords([], { total: null, spent: false, used: 0 }, [])).toBe('Charges not set.');
    expect(gmLineWords([], { total: 2, spent: true, used: 2 }, [])).toBe('Spent.');
    // A long line of hidden facts keeps its one closing full stop and its one capital.
    expect(gmLineWords([{ label: 'Cursed', value: 'Yes' }], { total: 999, spent: false, used: 0 }, ['the true figure is d20 −1'])).toBe('The true figure is d20 −1, cursed, 999 charges left.');
  });

  it("a weapon's hidden figure is its true to-hit roll, then each hidden note; without rolls, what the hidden parts add", () => {
    const magic = {
      parts: [
        { label: `Fenblade, magic${HIDDEN_FROM_PLAYER}`, value: -1 },
        { label: 'Reed arrows, magic', value: 1 },
      ],
      hitNotes: [`+2 vs bog lurkers${HIDDEN_FROM_PLAYER}`, '+1 vs reeds'],
      damageNotes: [],
    };
    const hit = { roll: 'hit', dice: '1d20', line: 'To hit', adds: -1, which: null, againstTarget: false, lineNote: null } as unknown as AttackRoll;
    expect(hiddenFigures(magic, () => [hit])).toEqual(['the true figure is d20 −1', '+2 vs bog lurkers']);
    expect(hiddenFigures(magic, () => [])).toEqual(['the true figure adds −1', '+2 vs bog lurkers']);
    // Nothing of the figure hidden: only the hidden notes, and the rolls are never worked out.
    expect(hiddenFigures({ parts: [{ label: 'Reed arrows, magic', value: 1 }], hitNotes: [], damageNotes: [] }, () => { throw new Error('not asked'); })).toEqual([]);
  });

  // Purpose (audit fix 6): with some of a weapon's magic shown in the player's own copies and some hidden, only the
  // hidden part is named: the blade's −1 its copy shows is left out, the arrows' hidden +1 and their note stay.
  it('leaves out a part or a note the player’s own copy already shows; keeps the rest', () => {
    const magic = {
      parts: [
        { label: `Fenblade, magic${HIDDEN_FROM_PLAYER}`, value: -1 },
        { label: `Reed arrows, magic${HIDDEN_FROM_PLAYER}`, value: 1 },
      ],
      hitNotes: [`+2 vs bog lurkers${HIDDEN_FROM_PLAYER}`, `Reed arrows, +3 vs eels${HIDDEN_FROM_PLAYER}`],
      damageNotes: [],
    };
    const blade = { name: 'Fenblade', details: { weapon: { damage: '1d8', magicBonus: -1, bonusVs: [{ against: 'bog lurkers', bonus: 2 }] } } };
    const arrows = { name: 'Reed arrows', details: { weapon: {} } };
    // The blade's −1 and its note are on its copy; the arrows' copy shows nothing: the figure is still not Sam's.
    expect(hiddenFigures(magic, () => [], [blade, arrows])).toEqual(['the true figure adds +1', 'Reed arrows, +3 vs eels']);
    // Everything shown: nothing left to name.
    const told = { name: 'Reed arrows', details: { weapon: { magicBonus: 1, bonusVs: [{ against: 'eels', bonus: 3 }] } } };
    expect(hiddenFigures(magic, () => { throw new Error('not asked'); }, [blade, told])).toEqual([]);
    // No copies given: as before, every hidden part and note.
    expect(hiddenFigures(magic, () => [])).toEqual(['the true figure adds +0', '+2 vs bog lurkers', 'Reed arrows, +3 vs eels']);
  });
});

// Purpose (loop 9a, review fixes B on PR 1009; RC-10a): an item's hidden abilities are facts of their own (`ability:N`),
// so the GM's line says each one once, as a fact, and never again as a hidden "Abilities" field.
describe("an item's hidden abilities in the GM's line (RC-10a)", () => {
  it('says the hidden ability once, as a fact, not again as a hidden field', async () => {
    const ability = { name: 'Bolster courage', note: 'Casts Unmake fear', uses: { count: 1, per: 'day' } };
    world.tables.library_entries.push({
      id: 'entry-thornhilt',
      pack_id: 'pack-fen',
      kind: 'item',
      pack_entry_id: 'thornhilt',
      name: 'Thornhilt blade',
      data: { id: 'thornhilt', name: 'Thornhilt blade', category: 'gear', abilities: [ability], gmOnly: ['abilities'] },
    });
    line('Thornhilt blade', { library_entry_id: 'entry-thornhilt', source_pack_id: 'pack-fen', source_entry_id: 'thornhilt', item_data: { id: 'thornhilt', name: 'Thornhilt blade', category: 'gear' } });
    const user = await openWrensPack();
    await user.click(await screen.findByRole('button', { name: /^Thornhilt blade/ }));
    const words = screen.getByRole('region', { name: 'Thornhilt blade' }).querySelector('.gm-line')?.textContent ?? '';
    // Once, as its fact: not again as the hidden field's lines ("Casts Unmake fear, Count 1, Per day").
    expect(words).toBe('Bolster courage: Casts Unmake fear.');
  });
});
