// @vitest-environment jsdom
// An unidentified item hides its count's unit (piece D of docs/specs/dec5-gaps.md, #191; dg-7, hard rule 5), on the
// holder's Player screen through the real app on the stand-in database. The face the database gives an unidentified
// line keeps `charges` as an empty block (…_fix_1995_face_charges.sql; supabase/tests tests that part); a tell brings them
// back. Invented names only (hard rule 2). Purposes:
//   The holder's pinned row says "2 charges left", never the full count, on an unidentified flask whose pack names its
//     unit "dose".
//   After the GM tells its true name, the holder's row says "2 of 3 doses".
//   An unidentified flask whose count is hidden reads "Charges: ?"; after the GM tells its charges, "2 of 3 doses".
//   In a setting that shows charges, a flask's count not set yet (#1995): the holder can't roll it and is told no dice; the
//     GM's sheet and the prompt on handing out ask for it from the GM's copy, and keep it for the GM; the true name then
//     shows it to the holder.
//   With its entry gone, the GM rolls from the charges the line keeps for the GM; so too with an entry that has no charges
//     any more, and the true name brings them to the line.
//   A GM's recharge of a flask whose holder sees the count (left from before the fix) adds to that count; its roll is the
//     GM's alone, and neither the line nor its log says the dice.
//   The GM's Recharge prompt on an unidentified item starts from its entry's own dice, which its line does not hold (#2047).
//   The GM's own sheet of an unidentified item still says what it does (its entry's `blurb`), once, also when the pack keeps
//     that for the GM; the holder's sheet and the GM's view as the player do not (#2047).
//   With its entry gone, the GM's sheet says what it does and its Recharge prompt has its dice, from what the line keeps for
//     the GM (#2047).
//   The GM's Recharge prompt starts empty where the pack keeps the dice for the GM (#2047).
//   A recharge of an unidentified item whose holder sees the count adds to the count; its dice are on the GM's roll alone,
//     not on the line (#2047).
//   The GM's view as the player does not name the condition an unidentified weapon puts on someone; once it is told, the
//     view does (#2047).
//   A pack's own empty charges block, on an identified item, still takes its category's dice.
//   The GM's own screens read the GM's copy's unit on that flask (#197's review P3; piece C): the eye row "Its doses",
//   the GM's line "…, 2 doses left.", and the roll prompts "Doses".
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { chargesOf } from '../modules/inventory/charges.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ChargesDialog } from './ChargesDialog.tsx';
import { registry } from './services.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

const FLASK = {
  id: 'salt-sleep',
  name: 'Draught of Salt Sleep',
  category: 'draught',
  appearsAs: 'Grey flask',
  charges: { initial: 3, unit: 'dose' },
};

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push(
    { id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', itemCategories: [{ id: 'draught', name: 'Draughts', singular: 'Draught', unidentified: true }] } },
    { id: 'entry-salt-sleep', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'salt-sleep', name: FLASK.name, data: FLASK },
  );
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The flask as the database stores it unidentified: its face, whose charges are an empty block (#1995). */
function flaskLine(extra: Record<string, unknown> = {}) {
  world.tables.inventory_lines.push({
    id: 'line-flask', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-salt-sleep', name: 'Grey flask',
    category: 'draught', weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
    item_data: { id: 'salt-sleep', category: 'draught', charges: {} }, source_pack_id: 'pack-fen', source_entry_id: 'salt-sleep',
    charges_left: 2, charges_hidden: false, charges_used: 1, spent_shown: false, last_roll: null, pinned: true, at_hand_hidden: false,
    approval: 'approved', per_units: 1, version: 1, identified: false, appears_as: 'Grey flask', noticed: '', revealed_fields: [],
    created_at: '2026-11-18T10:00:00Z', ...extra,
  });
}

/** The GM tells a fact of the flask straight through the command, as the Reveal pop-up does. */
async function tell(fact: string) {
  world.signInAs(gm);
  const line = world.tables.inventory_lines.find((l) => l.id === 'line-flask')!;
  const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
    line: { id: 'line-flask', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, version: Number(line.version) },
    fact: fact as never,
  });
  expect(told.ok).toBe(true);
}

/** Sam opens the Player tab; its pinned rows. */
async function pinnedAsSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return within(await screen.findByRole('region', { name: 'Pinned' }));
}

describe('an unidentified item hides its unit (dec5-gaps D, dg-7)', () => {
  it('the holder reads "charges" and no full count until the true name is told, then the unit', async () => {
    flaskLine();
    let pinned = await pinnedAsSam();
    expect(await pinned.findByText('2 charges left')).toBeTruthy();
    expect(screen.queryByText(/dose/)).toBeNull();
    cleanup();
    await tell('name');
    pinned = await pinnedAsSam();
    expect(await pinned.findByText('2 of 3 doses')).toBeTruthy();
  });

  it('a hidden count reads "Charges: ?" until its charges are told, then "2 of 3 doses"', async () => {
    flaskLine({ charges_hidden: true, charges_left: null });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: 3, spent: false });
    let pinned = await pinnedAsSam();
    expect(await pinned.findByText('Charges: ?')).toBeTruthy();
    cleanup();
    await tell('charges');
    pinned = await pinnedAsSam();
    expect(await pinned.findByText('2 of 3 doses')).toBeTruthy();
  });
});

/** The GM opens Wren's Pack from the Players row: the view as the player, on its Pack tab. */
async function inViewAsGm() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
  await screen.findByRole('note');
  return user;
}

/** The GM's own Pack screen for Wren, outside the view (Players › Inventory › Whose pack). */
async function outsideAsGm() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
  return user;
}

describe('a count not set yet on an unidentified item is the GM’s (#1995)', () => {
  it('the holder is told no dice and gets no roll prompt', async () => {
    flaskLine({ charges_left: null, charges_used: 0 });
    const user = userEvent.setup();
    const pinned = await pinnedAsSam();
    await user.click(await pinned.findByRole('button', { name: /^Grey flask/ }));
    expect((await screen.findByRole('dialog', { name: 'Grey flask' })).textContent).toContain('Charges not set');
    expect(screen.queryByText(/enter the roll/)).toBeNull();
    expect(screen.queryByText(/dose/i)).toBeNull();
  });

  it('the GM’s own sheet asks for it and keeps it for the GM; the true name then shows it', async () => {
    flaskLine({ charges_left: null, charges_used: 0 });
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    await user.type(await screen.findByLabelText('Doses (3): enter the roll'), '3{Enter}');
    await waitFor(() => expect(world.tables.inventory_line_secrets[0]).toMatchObject({ id: 'line-flask', charges_total: 3 }));
    expect(world.tables.inventory_lines[0]).toMatchObject({ charges_hidden: true, charges_left: null });
    cleanup();
    await tell('name');
    const pinned = await pinnedAsSam();
    expect(await pinned.findByText('3 of 3 doses')).toBeTruthy();
  });

  it('with the entry gone, the GM rolls from the charges the line keeps for the GM', async () => {
    flaskLine({ charges_left: null, charges_used: 0, library_entry_id: null, source_entry_id: 'gone' });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: null, spent: false, charges: { initial: '2d7' } });
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    expect(await screen.findByText('Charges (2d7): enter the roll')).toBeTruthy();
  });

  it('with no charges on the entry any more, the GM rolls from those the line keeps, and the true name brings them', async () => {
    const { id, name, category, appearsAs } = FLASK;
    Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!, { data: { id, name, category, appearsAs } });
    flaskLine({ charges_left: null, charges_used: 0 });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: null, spent: false, charges: { initial: '2d7' } });
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    expect(await screen.findByText('Charges (2d7): enter the roll')).toBeTruthy();
    cleanup();
    await tell('name');
    expect(world.tables.inventory_lines[0]).toMatchObject({ item_data: { charges: { initial: '2d7' } } });
  });

  it('a recharge where its holder sees the count adds to that count, and keeps the dice the GM’s', async () => {
    flaskLine();
    world.tables.campaigns.find((c) => c.id === campaign)!.settings = { rechargeableItems: true };
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    await user.click(await screen.findByRole('button', { name: /^Recharge/ }));
    await user.type(await screen.findByLabelText('Dice or a number'), '2d7');
    await user.type(await screen.findByLabelText('Recharge (2d7): enter the roll'), '6{Enter}');
    await waitFor(() => expect(world.tables.inventory_lines[0]).toMatchObject({ charges_left: 8, last_roll: null }));
    expect(world.tables.rolls).toMatchObject([{ expression: '2d7', result: 6, gm_only: true }]);
    // What the log line says, not its ids: a random request id can hold "2d7".
    const said = world.tables.events.map(({ type, before, after, reason }) => ({ type, before, after, reason }));
    expect(said).toEqual([{ type: 'inventory.recharge', before: { charges_left: 2 }, after: { charges_left: 8 }, reason: null }]);
  });

  it('the prompt on handing out rolls the GM’s copy’s dice, for the GM alone', async () => {
    const line = { id: 'line-flask', name: 'Grey flask', category: 'draught', details: { charges: {} }, chargesHidden: false, identified: false } as unknown as InventoryLine;
    const entry = { packId: 'pack-fen', packEntryId: 'salt-sleep', kind: 'item', name: FLASK.name, data: FLASK } as unknown as ResolvedEntry;
    const props = { db: world.db, user: { id: gm, roles: { [campaign]: 'gm' } }, line, entry, rules: { dice: {}, hidden: false }, campaignId: campaign, carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false, name: 'Wren' }, busy: false, run: async () => null, onDone: () => undefined } as const;
    render(<ChargesDialog {...(props as unknown as Parameters<typeof ChargesDialog>[0])} />);
    expect(await screen.findByText('Doses (3): enter the roll')).toBeTruthy();
    expect(screen.getByText('Only you see this count.')).toBeTruthy();
  });

  it('the GM’s Recharge prompt on an unidentified item starts from its entry’s dice, which its line does not hold (#2047)', async () => {
    flaskLine();
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, recharge: { amount: '2d7', every: 'day' } };
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    await user.click(await screen.findByRole('button', { name: /^Recharge/ }));
    expect(await screen.findByDisplayValue('2d7')).toBeTruthy();
  });

  it('what an unidentified item does is on the GM’s own sheet, never on the holder’s nor in the GM’s view as the player (#2047)', async () => {
    flaskLine();
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, blurb: 'Sends its drinker to sleep.' };
    let user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    expect(await screen.findByText('Sends its drinker to sleep.')).toBeTruthy();
    cleanup();
    user = await inViewAsGm();
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    await screen.findByRole('region', { name: 'Grey flask' });
    expect(screen.queryByText('Sends its drinker to sleep.')).toBeNull();
    cleanup();
    await pinnedAsSam();
    user = userEvent.setup();
    await openTab(user, 'Pack');
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    await screen.findByRole('region', { name: 'Grey flask' });
    expect(screen.queryByText('Sends its drinker to sleep.')).toBeNull();
  });

  it('a line on what it does that the pack keeps for the GM is on the GM’s sheet once, with the hidden parts (#2047)', async () => {
    flaskLine();
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, blurb: 'Sends its drinker to sleep.', gmOnly: ['blurb'] };
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    const sheet = within(await screen.findByRole('region', { name: 'Draught of Salt Sleep' }));
    expect(sheet.getAllByText('Sends its drinker to sleep.')).toHaveLength(1);
    expect(within(sheet.getByRole('group', { name: 'Hidden from players' })).getByText('Sends its drinker to sleep.')).toBeTruthy();
  });

  it('with the entry gone, the GM’s sheet still says what it does and how it recharges, from what the line keeps for the GM (#2047)', async () => {
    flaskLine();
    world.tables.library_entries.splice(world.tables.library_entries.findIndex((e) => e.id === 'entry-salt-sleep'), 1);
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: null, spent: false, charges: FLASK.charges, kept: { blurb: 'Sends its drinker to sleep.', recharge: { amount: '2d7' } } });
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    expect(await screen.findByText('Sends its drinker to sleep.')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: /^Recharge/ }));
    expect(await screen.findByDisplayValue('2d7')).toBeTruthy();
  });

  it('the GM’s Recharge prompt does not start from dice the pack keeps for the GM, whose words a shown roll would give away (#2047)', async () => {
    flaskLine({ revealed_fields: ['charges'] });
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, recharge: { amount: '2d7' }, gmOnly: ['recharge'] };
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    await user.click(await screen.findByRole('button', { name: /^Recharge/ }));
    expect((await screen.findByLabelText<HTMLInputElement>('Dice or a number')).value).toBe('');
  });

  it('a recharge of an unidentified item whose holder sees the count adds to it, and its dice stay the GM’s (#2047)', async () => {
    flaskLine();
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, recharge: { amount: '2d7', every: 'day' } };
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    await user.click(await screen.findByRole('button', { name: /^Recharge/ }));
    const prompt = within(await screen.findByRole('dialog', { name: /^Recharge/ }));
    await user.type(prompt.getByLabelText(/enter the roll$/), '5{Enter}');
    const line = () => world.tables.inventory_lines.find((l) => l.id === 'line-flask')!;
    await waitFor(() => expect(line().charges_left).toBe(7));
    expect(line().last_roll).toBeNull();
    expect(world.tables.rolls).toHaveLength(1);
    expect(world.tables.rolls[0]).toMatchObject({ expression: '2d7', result: 5, gm_only: true });
  });

  it('what a weapon puts on someone is named in the GM’s view as the player only once the weapon is told (#2047)', async () => {
    flaskLine({ category: 'weapon', equipped: true, item_data: { id: 'salt-sleep', category: 'weapon', slot: 'hand', weapon: { damage: '1d4' } }, charges_left: null, charges_used: 0 });
    world.tables.library_entries.find((e) => e.id === 'entry-salt-sleep')!.data = { ...FLASK, category: 'weapon', charges: undefined, slot: 'hand', weapon: { damage: '1d4' }, applies: { conditionId: 'salt-doze' } };
    world.tables.library_entries.push({ id: 'entry-salt-doze', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'salt-doze', name: 'Salt doze', data: { id: 'salt-doze', name: 'Salt doze', notes: 'Asleep' } });
    let user = await inViewAsGm();
    await openTab(user, 'Player');
    const openFlask = async () => {
      const inHand = await screen.findByRole('region', { name: 'Weapon in hand' });
      await user.click(within(inHand).getByRole('button', { name: /^Grey flask/ }));
      return screen.findByRole('dialog', { name: 'Grey flask' });
    };
    expect((await openFlask()).textContent).not.toContain('Inflicts');
    // Told whole, the line holds it again, and the view reads it from there.
    cleanup();
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-flask')!, { identified: true, item_data: { id: 'salt-sleep', category: 'weapon', slot: 'hand', weapon: { damage: '1d4' }, applies: { conditionId: 'salt-doze' } } });
    user = await inViewAsGm();
    await openTab(user, 'Player');
    expect((await openFlask()).textContent).toContain('Inflicts Salt doze');
  });

  it('an empty block withholds the charges only on an item that is unidentified', () => {
    const wand = { category: 'wand', details: { charges: {} } };
    const rules = { dice: { wand: '2d7' }, hidden: false, rechargeable: null };
    expect(chargesOf(wand, rules)?.dice).toBe('2d7');
    expect(chargesOf({ ...wand, identified: false }, rules)?.dice).toBeNull();
    expect(chargesOf({ ...wand, identified: true }, rules)?.dice).toBe('2d7');
  });
});

describe('the GM reads the unit from the GM’s copy (dec5-gaps C; #197’s review P3)', () => {
  // Purpose: on an unidentified flask whose line's copy has no unit, the GM's eye row says "Its doses", from the GM's
  // copy of the entry (the holder's "Charges: ?" is the test above); telling it shows no toast (page 92 part 2, 92-6:
  // the eye opens in place, the tell's Undo is the log's; MG-5).
  it('the eye row says "doses", and telling it shows no toast', async () => {
    flaskLine({ charges_hidden: true, charges_left: null });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: 3, spent: false });
    const user = await inViewAsGm();
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    expect(screen.getByText('2 of 3 left')).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Shown to players: Its doses' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Shown to players: Its doses' }).getAttribute('aria-checked')).toBe('true'));
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose: in the view as the player, the GM's own line on that flask counts in the GM's copy's unit ("2 doses left"),
  // while the player's own count label beside it stays the line's ("Charges").
  it('the GM’s line says "2 doses left"', async () => {
    flaskLine({ charges_hidden: true, charges_left: null });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: 3, spent: false });
    const user = await inViewAsGm();
    await user.click(await screen.findByRole('button', { name: /^Grey flask/ }));
    expect(await screen.findByText('Draught of Salt Sleep, 2 doses left.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Doses' })).toBeNull();
  });

  // Purpose: the GM's roll prompt for a hidden count never set, on the GM's own sheet, is named "Doses", and the count's
  // label there is "Doses" too.
  it('the roll prompt on the GM’s own sheet says "Doses"', async () => {
    flaskLine({ charges_hidden: true, charges_left: null, charges_used: 0 });
    world.tables.inventory_line_secrets.push({ id: 'line-flask', campaign_id: campaign, charges_total: null, spent: false });
    const user = await outsideAsGm();
    await user.click(await screen.findByRole('button', { name: /^Draught of Salt Sleep/ }));
    expect(await screen.findByText('Doses (3): enter the roll')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Doses' })).toBeTruthy();
  });

  // Purpose: the charges prompt when the GM hands the flask out is named in the GM's copy's unit ("Doses of Grey flask"),
  // and with no entry, in the line's ("Charges").
  it('the charges prompt on handing out says "Doses"', async () => {
    const line = { id: 'line-flask', name: 'Grey flask', category: 'draught', details: { charges: { initial: 3 } }, chargesHidden: true } as unknown as InventoryLine;
    const entry = { packId: 'pack-fen', packEntryId: 'salt-sleep', kind: 'item', name: FLASK.name, data: FLASK } as unknown as ResolvedEntry;
    const props = { db: world.db, user: { id: gm, roles: { [campaign]: 'gm' } }, line, rules: { dice: {}, hidden: true }, campaignId: campaign, carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false, name: 'Wren' }, busy: false, run: async () => null, onDone: () => undefined } as const;
    render(<ChargesDialog {...(props as unknown as Parameters<typeof ChargesDialog>[0])} entry={entry} />);
    expect(await screen.findByRole('dialog', { name: 'Doses of Grey flask' })).toBeTruthy();
    cleanup();
    render(<ChargesDialog {...(props as unknown as Parameters<typeof ChargesDialog>[0])} />);
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Charges of Grey flask' })).toBeTruthy());
  });
});
