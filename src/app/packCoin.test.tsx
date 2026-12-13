// @vitest-environment jsdom
// The coin line and the coin's sheets on the Pack tab (K9, K10; December step 6, piece c; pu-1 to pu-6, pu-8; mockup
// pack/07 PC1 to PC5, approved 2026-11-13). Invented coins and names only (hard rule 2). Purposes:
//   1. The coin sits on the Purse tile, after the load and above the lists (LR-6, 85-A1; it was the coin line): the
//      amounts in the setting's own coin names, in its order, a coin at none left out; its Purse button names them.
//   2. With nothing in the purse the line reads "No coin" and still opens the sheet.
//   3. The coin's sheet is "Wren's coin": every coin the setting names (a 0 shown as 0), then Spend… and Give to…,
//      with no sentence under them.
//   4. Spend names the amount on its one accent; spent, the sheet shuts, the line shows the new amount, and the toast
//      says it in the log line's words, with Undo putting the coin back.
//   5. More than she has is refused under that coin's row with the warning sign, nothing spent, the button still a
//      button; nothing typed is refused with "Say how many: a whole number, 1 or more."
//   6. Give to lists the stash, then the people by name only (no one's coin); the accent names the receiver and the
//      amount ("Give Moss 5 herons"; "Put in 10 herons" to the stash); the toast says it, and Undo takes it back.
//   7. Hidden means hidden: another player's Pack shows only their own coin, and a player's Pack never asks the
//      database for a purse that isn't its own player's (and the database sends a player no other living purse).
//  10. The GM, on a character's Pack (K15, PC7 and PC8), sees that character's coin line in the same place; its sheet
//      offers "Give coin…" and "Take coin…" in place of Spend… and Give to….
//  11. The GM gives coin ("Give Wren 40 herons"), and takes it ("Take 10 herons"), each with one accent, a toast in
//      the log line's words, a log line, and Undo putting the purse back; more than she has is refused under the row.
//   8. Coin weighs nothing: the load's figure is the same with a purse full of coin.
//   9. The sheets draw no "›", " · " or "▲", and no button in them is disabled.
//  12. The Pack tab in its approved dress (K29; PK1 to PK13, PC1 to PC10): the whole tab, the stash's screen and every
//      pop-up opened from them are in the book's type; a thing's sheet takes its name as the entry's red heading (PK8),
//      and an action's sheet, the coin's among them, keeps the app's plain title (psw-4, PC3).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { watchMarks } from '../testing/markScan.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let tess = '';
let wren = '';
let moss = '';
type User = ReturnType<typeof userEvent.setup>;
let marks: ReturnType<typeof watchMarks> | null = null;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  marks = watchMarks('section.pack, [role="dialog"], .toast');
});

afterEach(() => {
  marks?.stop();
  cleanup();
  vi.restoreAllMocks();
});

/** Wren (Sam's) and Moss (Tess's) in a campaign whose invented rules name three coins; each purse holds `coins`. */
async function coinWorld(coins: { wren?: Record<string, number>; moss?: Record<string, number>; stash?: Record<string, number> } = {}) {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', moss);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }], overMax: 'Stuck in the mud' } },
      currency: [
        { key: 'crown', label: 'crowns', valueInBase: 100 },
        { key: 'heron', label: 'herons', valueInBase: 10 },
        { key: 'bit', label: 'bits', valueInBase: 1 },
      ],
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.tables.inventory_lines.push({
    id: 'line-coil',
    campaign_id: campaign,
    actor_id: wren,
    location_id: null,
    library_entry_id: null,
    name: 'Coil of reed rope',
    category: 'gear',
    weight_coin: 50,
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
    created_at: '2026-10-23T10:00:00Z',
  });
  // The purse rows are made on the first read; then each holds what the test gives it.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.actor_id === wren)!.coins = coins.wren ?? {};
  world.tables.purses.find((p) => p.actor_id === moss)!.coins = coins.moss ?? {};
  world.tables.purses.find((p) => p.location_id !== null)!.coins = coins.stash ?? {};
  world.signInAs(sam);
}

async function openPack(name = 'Wren'): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  // A name ending in "s" takes the mark alone ("Moss’ pack"; Home One audit of #50 round 3, finding 1).
  expect(await screen.findByRole('heading', { name: /s$/.test(name) ? `${name}’ pack` : `${name}’s pack` })).toBeTruthy();
  return user;
}

/** The Purse tile's button (LR-6, 85-A1, which replaced the coin line): named "Purse: <the coin's words>"; it opens the coin's sheet. */
const coinRow = () => screen.findByRole('button', { name: /^Purse: / });
/** The coin's words as the Purse tile says them: its button's name without "Purse: " and its tags. */
const coinWords = async () => (await coinRow()).getAttribute('aria-label')!.replace(/^Purse: /, '').replace(/(, new)?(, waiting)?$/, '');
/** The Purse tile's figure (the first coin), its fade's span first. */
const coinFigure = async () => (await coinRow()).closest('.tile')!.querySelector('.tile__figure')!;
const purseOf = (actorId: string) => world.tables.purses.find((p) => p.actor_id === actorId)!.coins as Record<string, number>;
const sheet = () => screen.getByRole('dialog');

describe('the coin on its Purse tile (K9; LR-6, 85-A1)', () => {
  it('sits on the Purse tile after the load and above the lists, in the setting’s coin names and order, a coin at none left out', async () => {
    await coinWorld({ wren: { bit: 4, crown: 12 } });
    await openPack();
    const line = await coinRow();
    expect(line.getAttribute('aria-label')).toBe('Purse: 12 crowns, 4 bits');
    const tile = line.closest('.tile')!;
    expect(tile.querySelector('.tile__label')!.textContent).toBe('Purse');
    expect(tile.querySelector('.tile__figure')!.textContent).toBe('12 crowns');
    expect(tile.querySelector('.tile__line')!.textContent).toBe('4 bits');
    const pack = screen.getByRole('region', { name: 'Wren’s pack' });
    const load = pack.querySelector('.pack-tiles__load')!;
    const firstGroup = pack.querySelector('.pack__list')!;
    expect(load.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.compareDocumentPosition(firstGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // In the book's type, as creation is.
    expect(line.closest('.book-type')).toBeTruthy();
  });

  it('reads "No coin" with nothing in the purse, and still opens the sheet', async () => {
    await coinWorld();
    const user = await openPack();
    const line = await coinRow();
    expect(await coinWords()).toBe('No coin');
    await user.click(line);
    expect(within(sheet()).getByRole('heading', { name: 'Wren’s coin' })).toBeTruthy();
  });
});

describe('the coin’s sheet (K10)', () => {
  it('is "Wren’s coin": every coin the setting names, a 0 shown as 0, then Spend… and Give to… with no sentence under them', async () => {
    await coinWorld({ wren: { crown: 12, bit: 4 } });
    const user = await openPack();
    await user.click(await coinRow());
    const lines = [...sheet().querySelectorAll('.book-line')].map((l) => l.textContent);
    expect(lines).toEqual(['Crowns 12', 'Herons 0', 'Bits 4']);
    const rows = [...sheet().querySelectorAll('.list-row')].map((r) => r.textContent);
    expect(rows).toEqual(['Spend…', 'Give to…']);
    expect(sheet().querySelector('.list-row__sub')).toBeNull();
    // No accent: the sheet only leads on.
    expect(sheet().querySelector('.button-primary')).toBeNull();
  });

  it('Spend names the amount; spent, the sheet shuts, the line shows the new amount, the toast says the log line, and Undo puts it back', async () => {
    await coinWorld({ wren: { crown: 12, heron: 30, bit: 4 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    expect(within(sheet()).getByRole('heading', { name: 'Spend' })).toBeTruthy();
    expect(within(sheet()).getByRole('button', { name: '‹ Wren’s coin' })).toBeTruthy();
    expect(within(sheet()).getByText('Wren has 30.')).toBeTruthy();
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '2');
    await user.type(within(sheet()).getByRole('textbox', { name: 'What for' }), 'a room at the Eel and Lantern');
    // Stacked: the set's coin icon over the words (ic-1; the lead, 2026-11-14).
    const spend = within(sheet()).getByRole('button', { name: 'Spend 2 herons' });
    expect(spend.classList.contains('stacked-button')).toBe(true);
    expect(spend.querySelector('svg')).toBeTruthy();
    await user.click(spend);
    expect(await screen.findByText('Wren spent 2 herons: a room at the Eel and Lantern')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(async () => expect(await coinWords()).toBe('12 crowns, 28 herons, 4 bits'));
    expect(purseOf(wren)).toEqual({ crown: 12, heron: 28, bit: 4 });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(purseOf(wren)).toEqual({ crown: 12, heron: 30, bit: 4 }));
    await waitFor(async () => expect(await coinWords()).toBe('12 crowns, 30 herons, 4 bits'));
  });

  it('Spend with nothing said for what: the toast is "Wren spent 2 herons"; two coins at once are named in the setting’s order', async () => {
    await coinWorld({ wren: { crown: 12, heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '2');
    await user.type(within(sheet()).getByRole('textbox', { name: 'Crowns' }), '1');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend 1 crowns, 2 herons' }));
    expect(await screen.findByText('Wren spent 1 crowns, 2 herons')).toBeTruthy();
  });

  it('refuses more than she has under that coin’s row, with the warning sign, the button still a button, nothing spent', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '45');
    const button = within(sheet()).getByRole('button', { name: 'Spend 45 herons' });
    await user.click(button);
    const refusal = within(sheet()).getByRole('alert');
    expect(refusal.textContent).toBe('Wren has 30 herons.');
    expect(refusal.querySelector('.warning-sign')).toBeTruthy();
    // Under the herons row: the row holding the box comes just before it.
    expect(refusal.previousElementSibling!.querySelector('input')!.getAttribute('aria-label') ?? refusal.previousElementSibling!.textContent).toMatch(/Herons/);
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(purseOf(wren)).toEqual({ heron: 30 });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('refuses nothing typed: "Say how many: a whole number, 1 or more."', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Spend' }));
    expect(within(sheet()).getByRole('alert').textContent).toBe('Say how many: a whole number, 1 or more.');
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '2.5');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend' }));
    expect(within(sheet()).getByRole('alert').textContent).toBe('Say how many: a whole number, 1 or more.');
    expect(purseOf(wren)).toEqual({ heron: 30 });
  });

  it('Give to lists the stash then the people by name only; "Give Moss 5 herons"; the toast says it; Undo takes it back', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { crown: 7 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give to…' }));
    expect(within(sheet()).getByRole('heading', { name: 'Give to' })).toBeTruthy();
    const choices = within(sheet()).getAllByRole('radio').map((r) => r.textContent);
    expect(choices).toEqual(['Party stash', 'Moss']);
    // Nothing of Moss's coin is shown.
    expect(sheet().textContent).not.toMatch(/7|crowns?\s*7/);
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '5');
    await user.click(within(sheet()).getByRole('radio', { name: 'Moss' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Give Moss 5 herons' }));
    expect(await screen.findByText('Wren gave Moss 5 herons')).toBeTruthy();
    expect(purseOf(wren)).toEqual({ heron: 25 });
    expect(purseOf(moss)).toEqual({ crown: 7, heron: 5 });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(purseOf(moss)).toEqual({ crown: 7 }));
    expect(purseOf(wren)).toEqual({ heron: 30 });
  });

  it('to the stash the accent is "Put in 10 herons" and the toast "Wren put 10 herons in the stash"', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give to…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '10');
    await user.click(within(sheet()).getByRole('radio', { name: 'Party stash' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Put in 10 herons' }));
    expect(await screen.findByText('Wren put 10 herons in the stash')).toBeTruthy();
    expect(world.tables.purses.find((p) => p.location_id !== null)!.coins).toEqual({ heron: 10 });
  });

  it('the way back returns to the coin’s sheet, and the sheets draw no forbidden mark and no disabled button', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give to…' }));
    expect(sheet().querySelector('button[disabled]')).toBeNull();
    await user.click(within(sheet()).getByRole('button', { name: '‹ Wren’s coin' }));
    expect(within(sheet()).getByRole('heading', { name: 'Wren’s coin' })).toBeTruthy();
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    expect(sheet().querySelector('button[disabled]')).toBeNull();
    // "‹" is the back link's own mark (fl-1); the standard forbids "›", " · " and "▲".
    expect([...marks!.found]).toEqual([]);
  });
});

/** The GM opens Wren's pack from the Players page (the "Pack" button on her row). */
async function openAsGm(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: "Open Wren’s pack" }));
  expect(await screen.findByRole('region', { name: 'Wren’s pack' })).toBeTruthy();
  return user;
}

/** The newest log line's type, and how many purse lines there are. */
const purseEvents = () => world.tables.events.filter((e) => String(e.type).startsWith('purse.'));

describe('the GM’s coin on a character’s Pack (K15)', () => {
  it('shows the character’s coin line in the same place, and the sheet offers Give coin… and Take coin…', async () => {
    await coinWorld({ wren: { crown: 12, heron: 30 } });
    const user = await openAsGm();
    const line = await coinRow();
    expect(await coinWords()).toBe('12 crowns, 30 herons');
    const pack = screen.getByRole('region', { name: 'Wren’s pack' });
    expect(pack.querySelector('.pack-tiles__load')!.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(line);
    expect(within(sheet()).getByRole('heading', { name: 'Wren’s coin' })).toBeTruthy();
    expect([...sheet().querySelectorAll('.book-line')].map((l) => l.textContent)).toEqual(['Crowns 12', 'Herons 30', 'Bits 0']);
    expect([...sheet().querySelectorAll('.list-row')].map((r) => r.textContent)).toEqual(['Give coin…', 'Take coin…']);
    expect(sheet().querySelector('.button-primary')).toBeNull();
  });

  it('gives: "Give Wren 40 herons", one accent, the toast in the log line’s words, a log line, and Undo takes it back', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openAsGm();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give coin…' }));
    expect(within(sheet()).getByRole('heading', { name: 'Give coin' })).toBeTruthy();
    expect(within(sheet()).getByRole('button', { name: '‹ Wren’s coin' })).toBeTruthy();
    expect(within(sheet()).getByText('Wren has 30.')).toBeTruthy();
    // No list of receivers: the GM gives to the character whose pack this is.
    expect(within(sheet()).queryAllByRole('radio')).toEqual([]);
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '40');
    const give = within(sheet()).getByRole('button', { name: 'Give Wren 40 herons' });
    expect(sheet().querySelectorAll('.button-primary')).toHaveLength(1);
    expect(give.classList.contains('stacked-button')).toBe(true);
    // Coins into a hand, Delapouite's receive-money (Francis, 2026-11-18); the player's Give to… keeps the open hand.
    expect(give.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['receive-money'].d);
    await user.click(give);
    // On the GM's own screen she reads "You" (#229, sb4-14).
    expect(await screen.findByText('You gave Wren 40 herons')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(purseOf(wren)).toEqual({ heron: 70 });
    await waitFor(async () => expect(await coinWords()).toBe('70 herons'));
    expect(purseEvents().map((e) => e.type)).toEqual(['purse.add']);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 30 }));
    await waitFor(async () => expect(await coinWords()).toBe('30 herons'));
  });

  // Purpose (#711): the toast's Undo reverses the give on Wren's purse, not the GM's later give of the same kind to Moss.
  it('Undo on Wren’s give leaves a later give of the same kind to Moss', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { heron: 5 } });
    const user = await openAsGm();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give coin…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '40');
    await user.click(within(sheet()).getByRole('button', { name: 'Give Wren 40 herons' }));
    expect(await screen.findByText('You gave Wren 40 herons')).toBeTruthy();
    // Meanwhile the GM gives Moss coin too (another screen, the same kind of change), after Wren's.
    const { runCommand } = await import('../core/commands.ts');
    const { createAppRegistry } = await import('./commandRegistry.ts');
    const { addCoin } = await import('../modules/inventory/purse.ts');
    const toMoss = { campaignId: campaign, actorId: moss, locationId: null, ownerUserId: tess, archived: false };
    expect(await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, addCoin, { to: toMoss, coins: { heron: 7 } })).toMatchObject({ ok: true });
    expect(purseOf(moss)).toEqual({ heron: 12 });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 30 }));
    expect(purseOf(moss)).toEqual({ heron: 12 });
  });

  it('takes: "Take 10 herons", the toast "You took 10 herons from Wren" (⚑ 11), a log line, and Undo puts it back', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openAsGm();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Take coin…' }));
    expect(within(sheet()).getByRole('heading', { name: 'Take coin' })).toBeTruthy();
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '10');
    expect(sheet().querySelectorAll('.button-primary')).toHaveLength(1);
    // A grabbing hand, Lorc's grab (Francis, 2026-11-18), not Spend's coins.
    const take = within(sheet()).getByRole('button', { name: 'Take 10 herons' });
    expect(take.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.grab.d);
    await user.click(take);
    expect(await screen.findByText('You took 10 herons from Wren')).toBeTruthy();
    expect(purseOf(wren)).toEqual({ heron: 20 });
    // Out of play: no other purse gains it.
    expect(world.tables.purses.filter((p) => p.actor_id !== wren).every((p) => Object.keys(p.coins as object).length === 0)).toBe(true);
    expect(purseEvents().map((e) => e.type)).toEqual(['purse.remove']);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 30 }));
  });

  it('refuses taking more than she has under the row, "Wren has 30 herons.", the button still a button, nothing taken', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openAsGm();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Take coin…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '45');
    const button = within(sheet()).getByRole('button', { name: 'Take 45 herons' });
    await user.click(button);
    expect(within(sheet()).getByRole('alert').textContent).toBe('Wren has 30 herons.');
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(purseOf(wren)).toEqual({ heron: 30 });
    expect(sheet().querySelector('button[disabled]')).toBeNull();
    expect([...marks!.found]).toEqual([]);
  });

  it('the player still gets Spend… and Give to… on their own coin (the GM’s acts are the GM’s alone)', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    expect([...sheet().querySelectorAll('.list-row')].map((r) => r.textContent)).toEqual(['Spend…', 'Give to…']);
  });
});

describe('hidden means hidden, and coin weighs nothing', () => {
  it('another player’s Pack shows only their own coin, and the Pack asks for no purse but its own player’s', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { crown: 7 } });
    world.signInAs(tess);
    const asked: unknown[] = [];
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never);
      if (table !== 'purses') return query;
      const eq = query.select.bind(query);
      return Object.assign(query, {
        select: (...args: unknown[]) => {
          const chain = (eq as (...a: unknown[]) => { eq: (c: string, v: unknown) => unknown })(...args);
          const realEq = chain.eq.bind(chain);
          chain.eq = (column: string, value: unknown) => {
            if (column === 'actor_id') asked.push(value);
            return realEq(column, value);
          };
          return chain;
        },
      });
    }) as never);
    await openPack('Moss');
    expect(await coinWords()).toBe('7 crowns');
    expect(document.body.textContent).not.toMatch(/30 herons/);
    expect(asked.every((id) => id === moss)).toBe(true);
    // On the campaign store (perf P5, #729) the Pack asks by no character: its one read of the coin carries every purse
    // the read rule gives her, Moss's and never Wren's.
    const { data } = await world.db.rpc('pack_for_players', { campaign });
    const purses = (data as { parts: { purses: { actor_id: string | null }[] } }).parts.purses.map((p) => p.actor_id);
    expect(purses).toContain(moss);
    expect(purses).not.toContain(wren);
  });

  it('the database sends a player no other living character’s purse, whatever the Pack asks', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { crown: 7 } });
    world.signInAs(tess);
    const { data } = await world.db.from('purses').select('actor_id, coins');
    const actors = (data ?? []).map((p) => p.actor_id);
    expect(actors).toContain(moss);
    expect(actors).not.toContain(wren);
  });

  it('a purse full of coin adds nothing to the load', async () => {
    await coinWorld({ wren: { crown: 999, heron: 999, bit: 999 } });
    await openPack();
    await coinRow();
    // Only the rope's 50 counts.
    expect(screen.getByRole('region', { name: 'Wren’s pack' }).querySelector('.pack-tiles__load .tile__line')!.textContent).toMatch(/^50 of 1,200 coins/);
  });
});

/** Sam opens Wren's Pack, then the Party stash's own screen (K11) from its row. */
async function openStashCoin(): Promise<User> {
  const user = await openPack();
  await user.click(await screen.findByRole('button', { name: /^Party stash/ }));
  await screen.findByRole('region', { name: 'Party stash' });
  return user;
}

/** A silver ewer in the stash, so its lists show. */
function ewerInStash() {
  const coil = world.tables.inventory_lines.find((l) => l.id === 'line-coil')!;
  world.tables.inventory_lines.push({ ...coil, id: 'line-ewer', actor_id: null, location_id: world.tables.purses.find((p) => p.location_id !== null)!.location_id, name: 'Silver ewer', weight_coin: 30 });
}

const stashPurse = () => world.tables.purses.find((p) => p.location_id !== null)!.coins as Record<string, number>;

describe('coin in the stash (K13, PC6, PC6b, PK4)', () => {
  // The stash's own screen keeps the coin row (`CoinLine`, "Coin: …"); only the character's pack moved it to a tile.
  const coinRow = () => screen.findByRole('button', { name: /^Coin: / });
  const coinWords = async () => (await coinRow()).textContent;
  // Purpose: the stash's coin is the same row as a character's coin line, first above the stash's lists, with the
  // amounts and a chevron and no button of its own; nought coins read "No coin".
  it('is the coin row first above the lists: the amounts, a chevron, no button on it; "No coin" with none', async () => {
    await coinWorld({ stash: { bit: 12, heron: 40 } });
    ewerInStash();
    await openStashCoin();
    const line = await coinRow();
    expect(line.textContent).toBe('40 herons, 12 bits');
    const stash = screen.getByRole('region', { name: 'Party stash' });
    expect(line.compareDocumentPosition(stash.querySelector('.pack__group')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stash.querySelector('.stash__facts')!.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.querySelectorAll('button')).toHaveLength(0);
    expect(line.querySelector('svg')).toBeTruthy();
    cleanup();
    world.tables.purses.find((p) => p.location_id !== null)!.coins = {};
    await openStashCoin();
    expect(await coinWords()).toBe('No coin');
  });

  // Purpose: its sheet is "Party stash's coin": every coin the setting names, nought as 0, then one row, Take….
  it('opens "Party stash’s coin": every coin the setting names, a 0 shown as 0, and one row Take…, no accent', async () => {
    await coinWorld({ stash: { heron: 40, bit: 12 } });
    const user = await openStashCoin();
    await user.click(await coinRow());
    expect(within(sheet()).getByRole('heading', { name: 'Party stash’s coin' })).toBeTruthy();
    expect([...sheet().querySelectorAll('.book-line')].map((l) => l.textContent)).toEqual(['Crowns 0', 'Herons 40', 'Bits 12']);
    expect([...sheet().querySelectorAll('.list-row')].map((r) => r.textContent)).toEqual(['Take…']);
    expect(sheet().querySelector('.button-primary')).toBeNull();
  });

  // Purpose: Take coin says what the stash has under each coin, names the amount on its one accent, moves the coin into
  // the taker's own purse through purse.take (one log line), says it in the log line's words, and Undo puts it back.
  it('takes: "The stash has 40.", "Take 10 herons", the toast in the log line’s words, one log line, and Undo puts it back', async () => {
    await coinWorld({ wren: { heron: 3 }, stash: { heron: 40, bit: 12 } });
    const user = await openStashCoin();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Take…' }));
    expect(within(sheet()).getByRole('heading', { name: 'Take coin' })).toBeTruthy();
    expect(within(sheet()).getByRole('button', { name: '‹ Party stash’s coin' })).toBeTruthy();
    expect(within(sheet()).getByText('The stash has 40.')).toBeTruthy();
    expect(within(sheet()).getByText('The stash has 0.')).toBeTruthy();
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '10');
    const before = purseEvents().length;
    await user.click(within(sheet()).getByRole('button', { name: 'Take 10 herons' }));
    expect(await screen.findByText('Wren took 10 herons from the stash')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stashPurse()).toEqual({ heron: 30, bit: 12 });
    expect(purseOf(wren)).toEqual({ heron: 13 });
    // One take, logged on both purses under one request (the stash's and Wren's).
    const taken = purseEvents().slice(before);
    expect(taken.map((e) => e.type)).toEqual(['purse.take', 'purse.take']);
    expect(taken[0]!.request_id).toBeTruthy();
    expect(new Set(taken.map((e) => e.request_id)).size).toBe(1);
    await waitFor(async () => expect(await coinWords()).toBe('30 herons, 12 bits'));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(stashPurse()).toEqual({ heron: 40, bit: 12 }));
    expect(purseOf(wren)).toEqual({ heron: 3 });
    await waitFor(async () => expect(await coinWords()).toBe('40 herons, 12 bits'));
  });

  // Purpose: more than the stash holds is refused in words under that coin's row, with the warning sign; the button
  // stays a button and nothing moves.
  it('refuses more than the stash has: "The stash has 40 herons." under the row, the button still a button, nothing moved', async () => {
    await coinWorld({ stash: { heron: 40 } });
    const user = await openStashCoin();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Take…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '55');
    const button = within(sheet()).getByRole('button', { name: 'Take 55 herons' });
    await user.click(button);
    const refusal = within(sheet()).getByRole('alert');
    expect(refusal.textContent).toBe('The stash has 40 herons.');
    expect(refusal.querySelector('.warning-sign')).toBeTruthy();
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(stashPurse()).toEqual({ heron: 40 });
  });

  // Purpose: offline, a tap on the stash coin's Take… opens the blocked-action pop-up (BlockedSheet) saying why it waits,
  // not a toast; the coin sheet stays open under it and nothing moves (⚑ 7, re-ruled "A" 25 Nov).
  it('offline, Take… opens the blocked-action pop-up, not a toast; nothing moves (⚑ 7 A)', async () => {
    await coinWorld({ stash: { heron: 40 } });
    const user = await openStashCoin();
    await coinRow();
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      window.dispatchEvent(new Event('offline'));
      await user.click(await coinRow());
      await user.click(within(sheet()).getByRole('button', { name: 'Take…' }));
      const why = within(await screen.findByRole('dialog', { name: 'You’re offline' }));
      expect(why.getByText('Taking from the stash needs the party’s latest, so it waits until you’re back.')).toBeTruthy();
      expect(document.querySelector('.toast')).toBeNull();
      expect(screen.getByRole('dialog', { name: 'Party stash’s coin' })).toBeTruthy();
      expect(stashPurse()).toEqual({ heron: 40 });
    } finally {
      offline.mockRestore();
    }
  });

  // Purpose: offline (the network dropped while the Take coin sheet was open), its accent stays a button and a tap opens
  // the same blocked-action pop-up as Take…, not a toast; the sheet stays open under it and no coin moves (Home Two's
  // audit of #66, finding 1, picked by Francis 2026-11-26).
  it('offline, the Take coin sheet’s accent opens the blocked-action pop-up, not a toast; nothing moves (⚑ 7 A)', async () => {
    await coinWorld({ wren: { heron: 3 }, stash: { heron: 40 } });
    const user = await openStashCoin();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Take…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '10');
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      window.dispatchEvent(new Event('offline'));
      await user.click(screen.getByRole('button', { name: 'Take 10 herons' }));
      const why = within(await screen.findByRole('dialog', { name: 'You’re offline' }));
      expect(why.getByText('Taking from the stash needs the party’s latest, so it waits until you’re back.')).toBeTruthy();
      expect(document.querySelector('.toast')).toBeNull();
      expect(screen.getByRole('dialog', { name: 'Take coin' })).toBeTruthy();
      expect(stashPurse()).toEqual({ heron: 40 });
      expect(purseOf(wren)).toEqual({ heron: 3 });
    } finally {
      offline.mockRestore();
    }
  });
});

describe('the Pack tab in its approved dress (K29)', () => {
  // Purpose: the whole tab, not only the coin line, is drawn in the book's type: the load, the coin line, the stash's row
  // and the lists all sit in it, with the tab's own sizes and gaps (`.pack-dress`).
  it('the tab whole sits in the book’s type and the dress: the load, the coin line, the stash’s row, the lists', async () => {
    await coinWorld({ wren: { crown: 12 } });
    await openPack();
    const pack = screen.getByRole('region', { name: 'Wren’s pack' });
    for (const part of [pack, document.querySelector('.pack-tiles__load')!, await coinRow(), screen.getByRole('button', { name: /^Party stash/ }), pack.querySelector('.pack__group-title')!]) {
      expect(part.closest('.book-type')).not.toBeNull();
      expect(part.closest('.pack-dress')).not.toBeNull();
    }
  });

  // Purpose: a thing's sheet reads as the entry it is, its name the red heading (PK8), while the coin's sheet, which is
  // not an entry, keeps the app's own title (PC3, psw-4); both are drawn in the book's type though placed outside the tab.
  it('a thing’s sheet: its name the entry’s red heading; the coin’s sheet: the plain title; both in the book’s type', async () => {
    await coinWorld({ wren: { crown: 12 } });
    const user = await openPack();
    await user.click(screen.getByRole('button', { name: /^Coil of reed rope/ }));
    const thing = within(sheet()).getByRole('heading', { name: 'Coil of reed rope' });
    expect(thing.classList.contains('book-heading')).toBe(true);
    // The frame's look (PK8: no grey panel, 16 px rows) is marked on the Pack's thing sheet only (finding 1).
    expect(sheet().querySelector('.pack__sheet--thing')).not.toBeNull();
    expect(thing.closest('.book-type')).not.toBeNull();
    await user.click(within(sheet()).getByRole('button', { name: /^Close/ }));
    await user.click(await coinRow());
    const coin = within(sheet()).getByRole('heading', { name: 'Wren’s coin' });
    expect(coin.classList.contains('book-heading')).toBe(false);
    expect(coin.closest('.book-type')).not.toBeNull();
  });

  // Purpose: the stash's own screen (#66, K11) and its pop-ups take the same dress as the pack it opens from.
  it('the stash’s screen and its coin’s sheet sit in the book’s type and the dress', async () => {
    await coinWorld({ stash: { heron: 40 } });
    ewerInStash();
    const user = await openStashCoin();
    const stash = screen.getByRole('region', { name: 'Party stash' });
    expect(stash.closest('.book-type')).not.toBeNull();
    expect(stash.closest('.pack-dress')).not.toBeNull();
    await user.click(await screen.findByRole('button', { name: /^Coin: / }));
    expect(within(sheet()).getByRole('heading', { name: 'Party stash’s coin' }).closest('.book-type')).not.toBeNull();
  });
});

describe('the Pack tab’s dress on a landscape tablet (K29’s review, finding 6)', () => {
  /** A window 1024 px wide, so the Pack puts its summary, Add item and the stash's room in the side column. */
  beforeEach(() => {
    window.matchMedia = ((query: string) => {
      const min = /min-width:\s*(\d+)px/.exec(query);
      const max = /max-width:\s*(\d+)px/.exec(query);
      const matches = (!min || 1024 >= Number(min[1])) && (!max || 1024 <= Number(max[1])) && Boolean(min || max);
      return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
    }) as typeof window.matchMedia;
  });
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  const dressed = (el: Element | null) => {
    expect(el).not.toBeNull();
    expect(el!.closest('.book-type')).not.toBeNull();
    expect(el!.closest('.pack-dress')).not.toBeNull();
  };

  // Purpose: what the Pack places in the tablet's side column (the summary with the load, Add item, the stash's room)
  // is drawn in the book's type and the dress, though it sits outside the tab's page; an action's sheet (Take), placed
  // over the whole page, is drawn in the book's type (the dress's class does not reach a pop-up: the Pack's sizes are
  // for its lists, and a thing's own sheet is marked by `PackDressScope`).
  it('puts the side column’s summary, Add item and the stash’s room, and the Take sheet, in the book’s type and the dress', async () => {
    await coinWorld({ wren: { crown: 12 } });
    const coil = world.tables.inventory_lines.find((l) => l.id === 'line-coil')!;
    const stashId = world.tables.purses.find((p) => p.location_id !== null)!.location_id;
    world.tables.inventory_lines.push({ ...coil, id: 'line-reeds', actor_id: null, location_id: stashId, name: 'Bundle of reeds', weight_coin: 1, qty: 5, stack: 10 });
    const user = await openPack();
    const pack = screen.getByRole('region', { name: 'Wren’s pack' });
    // The summary is beside the pack, not in it. (The shown one: the Player tab stays drawn, hidden, SB-5.)
    const shownLoad = () => [...document.querySelectorAll('.pack-tiles__load')].find((el) => !el.closest('[hidden]')) ?? null;
    const load = shownLoad();
    expect(pack.contains(load)).toBe(false);
    dressed(load);
    // Add item opens in the side column.
    await user.click(within(pack).getByRole('button', { name: /^Add item/ }));
    await waitFor(() => expect(shownLoad()).toBeNull());
    dressed(screen.getByRole('searchbox'));
    // The stash's screen: the taker's room in the side column, and a stack's Take sheet.
    cleanup();
    const again = await openPack();
    await again.click(await screen.findByRole('button', { name: /^Party stash/ }));
    const stash = await screen.findByRole('region', { name: 'Party stash' });
    const room = screen.getByRole('region', { name: 'Wren’s room' });
    expect(stash.contains(room)).toBe(false);
    dressed(room);
    await again.click(within(stash).getByRole('button', { name: 'Take Bundle of reeds' }));
    expect((await screen.findByRole('dialog', { name: 'Take' })).closest('.book-type')).not.toBeNull();
  });
});

describe('a name ending in s takes the mark alone (Home Two audit of #50, finding 7; #108 audit, finding 6)', () => {
  // Purpose: a character whose name ends in s gets the mark alone on the coin's sheet and on its way back from Spend.
  it('reads "Lantern Wardens’ coin" on the coin’s sheet and "‹ Lantern Wardens’ coin" on Spend', async () => {
    await coinWorld({ wren: { heron: 3 } });
    world.tables.actors.find((a) => a.id === wren)!.name = 'Lantern Wardens';
    const user = await openPack('Lantern Wardens');
    await user.click(await coinRow());
    const title = within(sheet()).getByRole('heading', { name: /coin$/ });
    expect(title.textContent).toBe('Lantern Wardens’ coin');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    const back = within(sheet()).getByRole('button', { name: /^‹ / });
    expect(back.textContent).toBe('‹ Lantern Wardens’ coin');
  });

  // Purpose: a character whose name ends in s gets the mark alone on the Add item sheet's button.
  it('reads "Add to Lantern Wardens’ pack" on the Add item sheet', async () => {
    await coinWorld();
    world.tables.actors.find((a) => a.id === wren)!.name = 'Lantern Wardens';
    const user = await openPack('Lantern Wardens');
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    await user.type(await screen.findByLabelText('Search items'), 'Reed whistle');
    await user.click(screen.getByRole('button', { name: /^Not listed\?/ }));
    const add = await screen.findByRole('button', { name: /^Add to / });
    expect(add.textContent).toBe('Add to Lantern Wardens’ pack');
  });

  // Purpose: a character whose name ends in s gets the mark alone on the Party stash's way back to the pack.
  it('the Party stash’s way back reads "Lantern Wardens’ pack"', async () => {
    await coinWorld();
    world.tables.actors.find((a) => a.id === wren)!.name = 'Lantern Wardens';
    const user = await openPack('Lantern Wardens');
    await user.click(await screen.findByRole('button', { name: /^Party stash/ }));
    await screen.findByRole('region', { name: 'Party stash' });
    const back = screen.getByRole('button', { name: /^Back to / });
    expect(back.getAttribute('aria-label') ?? back.textContent).toBe('Back to Lantern Wardens’ pack');
  });

  // Purpose: a character whose name ends in s gets the mark alone on the stash's room for the taker, its region and
  // its heading.
  it('the Party stash’s room reads "Lantern Wardens’ room"', async () => {
    await coinWorld();
    world.tables.actors.find((a) => a.id === wren)!.name = 'Lantern Wardens';
    const user = await openPack('Lantern Wardens');
    await user.click(await screen.findByRole('button', { name: /^Party stash/ }));
    await screen.findByRole('region', { name: 'Party stash' });
    const room = screen.getByRole('region', { name: 'Lantern Wardens’ room' });
    expect(within(room).getByRole('heading', { name: 'Lantern Wardens’ room' })).toBeTruthy();
  });
});

describe('a spend shown at once on the store (perf P7b, #730; page 71, A4, B1)', () => {
  /** Holds the database's answer to the next spend until the test lets it go. */
  function holdSpend() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    const sent: string[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'purse_spend') return rpc(name, args);
      sent.push(name);
      // The real request, with its headers and signal, sent once the gate opens.
      const real = rpc(name, args) as PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown; abortSignal?: (s: AbortSignal) => unknown };
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader(key, value), builder),
        abortSignal: (signal: AbortSignal) => (real.abortSignal?.(signal), builder),
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    return { release, sent };
  }

  // Purpose (⚑ 16, sitting B): on the store, a typed amount over what she has is still refused under its row in the
  // sheet, the sheet stays, nothing is sent and no toast shows; only the database's refusal becomes the error toast.
  it('keeps the inline alert for the typed amount, sends nothing and shows no toast', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    const held = holdSpend();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '45');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend 45 herons' }));
    expect(within(sheet()).getByRole('alert').textContent).toBe('Wren has 30 herons.');
    expect(held.sent).toEqual([]);
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose: the spend shows before the database answers: the sheet shuts, the line drops and the toast with Undo shows
  // at once; after a second still waiting, the dashed "waiting" tag stands after the coin (pst-2); saved, it goes.
  it('shows the spend at once, the waiting tag after a second, and nothing more once saved', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    const held = holdSpend();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '4');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend 4 herons' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Wren spent 4 herons')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    await waitFor(async () => expect((await coinFigure()).firstChild!.textContent).toBe('26 herons'));
    expect((await coinFigure()).querySelector('.sync-tag')).toBeNull();
    await waitFor(async () => expect((await coinFigure()).querySelector('.sync-tag--waiting')!.textContent).toBe('waiting'), { timeout: 2000 });
    expect((await coinRow()).getAttribute('aria-label')).toBe('Purse: 26 herons, waiting');
    held.release();
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 26 }));
    await waitFor(async () => expect((await coinFigure()).querySelector('.sync-tag')).toBeNull());
    expect((await coinFigure()).querySelector('.value-return')).toBeNull();
  });

  // Purpose (pst-1, pst-8; ⚑ 1 of P7b, C): refused because the purse holds less by then, the coin comes back with the
  // fade, and the toast turns into the error toast saying so and what it holds now, with no Undo and no Try again.
  it('turns the toast into "Someone changed this first. It’s 8 herons now." and brings the coin back with the fade', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Spend…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '12');
    // Spent elsewhere meanwhile: the database holds 8, the screen still 30.
    purseOf(wren).heron = 8;
    await user.click(within(sheet()).getByRole('button', { name: 'Spend 12 herons' }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toBe("Problem: Someone changed this first. It's 8 herons now.");
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    const line = await coinRow();
    expect(line.closest('.tile')!.querySelector('.tile__figure')!.firstChild!.textContent).toBe('30 herons');
    expect(line.closest('.tile')!.querySelector('.value-return')).toBeTruthy();
    expect(purseOf(wren)).toEqual({ heron: 8 });
    // The fade is once: the coin line drawn again later (after the stash's screen) does not fade again.
    await user.click(screen.getByRole('button', { name: /^Party stash/ }));
    await screen.findByRole('region', { name: 'Party stash' });
    // The stash's screen keeps its way back in words (mpd-6): back to the pack.
    await user.click(screen.getByRole('button', { name: /’s pack$/ }));
    expect((await coinFigure()).querySelector('.value-return')).toBeNull();
  });
});

describe('a give shown at once on the store (DC7, #892)', () => {
  /** Holds the database's answer to the next give until the test lets it go. */
  function holdGive() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'purse_give') return rpc(name, args);
      const real = rpc(name, args) as PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown; abortSignal?: (s: AbortSignal) => unknown };
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader(key, value), builder),
        abortSignal: (signal: AbortSignal) => (real.abortSignal?.(signal), builder),
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    return { release };
  }

  // Purpose: Put in shows before the database answers: the sheet shuts, the coin line drops and the toast with Undo
  // shows at once, with the waiting tag after a second; saved, the purse holds it; Undo then puts it back.
  it('shuts the sheet, drops the coin line and shows the toast before the answer; Undo puts the coin back', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    const held = holdGive();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give to…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '10');
    await user.click(within(sheet()).getByRole('radio', { name: 'Party stash' }));
    await user.click(within(sheet()).getByRole('button', { name: 'Put in 10 herons' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Wren put 10 herons in the stash')).toBeTruthy();
    await waitFor(async () => expect((await coinFigure()).firstChild!.textContent).toBe('20 herons'));
    expect(purseOf(wren)).toEqual({ heron: 30 });
    await waitFor(async () => expect((await coinFigure()).querySelector('.sync-tag--waiting')).toBeTruthy(), { timeout: 2000 });
    held.release();
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 20 }));
    await waitFor(async () => expect((await coinFigure()).querySelector('.sync-tag')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await coinFigure()).firstChild!.textContent).toBe('30 herons'));
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 30 }));
    expect(world.tables.purses.find((p) => p.location_id !== null)!.coins).toEqual({});
  });

  // Purpose (pst-1, pst-8): a give refused because the purse holds less by then brings the coin back with the fade, and
  // the toast turns into the error toast with what it holds now, with no Undo.
  it('turns the toast into "Someone changed this first. It’s 8 herons now." and brings the coin back with the fade', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await user.click(within(sheet()).getByRole('button', { name: 'Give to…' }));
    await user.type(within(sheet()).getByRole('textbox', { name: 'Herons' }), '12');
    await user.click(within(sheet()).getByRole('radio', { name: 'Moss' }));
    purseOf(wren).heron = 8;
    await user.click(within(sheet()).getByRole('button', { name: 'Give Moss 12 herons' }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toBe("Problem: Someone changed this first. It's 8 herons now.");
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const line = await coinRow();
    expect(line.closest('.tile')!.querySelector('.tile__figure')!.firstChild!.textContent).toBe('30 herons');
    expect(line.closest('.tile')!.querySelector('.value-return')).toBeTruthy();
    expect(purseOf(moss)).toEqual({});
  });
});
