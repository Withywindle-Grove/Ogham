// @vitest-environment jsdom
// K22's screens (batch K2: rows K22c, K22d, K22e of docs/plans/k22-reveal.md; page 33, approved 2026-11-21), on the
// stand-in database. Invented names and figures: Wren's Bronze ring is the Ring of the Drowned Bell, unidentified.
//   Purpose:
//   1. "Edit what players see" shows on the unidentified ring under "Reveal", in the GM's view and outside it, and
//      not on a wand that is named with hidden charges; Sam's own sheet has neither row (K22c, pick 1).
//   2. The form opens with the line's two words; both emptied and saved, with no toast (page 92 part 2), the ring reads
//      as its category's singular name, and the log's Undo puts the old words back (K22c, k22-3).
//   3. Save with nothing changed closes, with no toast and no log line (K22c).
//   4. A tap on "That it's cursed" tells it at once: its row and "That it's magic" read "Told" and are no longer buttons,
//      the pop-up stays open, there is no toast (page 92 part 2), and the log's Undo shows both rows hidden again
//      (K22d, k22-5, k22-6, pick 6).
//   5. "Tell them everything" tells every row, the foot reads "Nothing is left hidden." with no accent; closed, the
//      sheet has no GM line, no "Reveal" and no edit row (K22d, pick 7).
//   6. Opened again after the curse was told, only what is still hidden is listed (K22e, 5).
//   7. A list of one keeps "Tell them everything"; in the Party stash the pop-up's line names "the party" (no toast).
//   8. A failed tell says "Couldn't tell Wren. Try again." above the foot, and the row stays a button (K22j).
//   9. No "Reveal the count" and no "Reveal <field>" button is left on the GM's own sheet (k22-8).
//  10. Sam's sheet of the untold ring shows its face, its look and "What you notice", and none of the truth; then each
//      told fact as K22h draws it: "Magic." alone; "Magic, cursed." and the bonus row with "What you notice" still
//      there; the true name as its heading with "What you notice" gone; everything: the description in place of the
//      look, and the source line (K22e, pick 11, his fix). An emptied "What you notice" leaves no line.
//  11. In the GM's view the GM's line lists only what is still hidden (K22g 1 to 3).
//  12. Outside the view the GM's own Pack reads the true name, row and sheet, with "Players see: Bronze ring" (K22g 4, ⚑ 10).
//  13. An item whose name starts with "The" gets toasts with no doubled article: a tell of one fact, of everything and
//      of all but its charges, and a change to what players see (review of #50, round 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import type { HiddenFact } from '../modules/inventory/hiddenFacts.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';
import { toldWords, whereOf } from './RevealPopup.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** The blocked-action pop-up's words for a count never set (Home Two's audit of #50, findings 4 and 5). */
const CHARGES_WHY = 'Its count isn’t rolled yet. Roll it under Charges on this item, from your own Pack. Then tell them.';

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

const RING = {
  id: 'drowned-bell',
  name: 'Ring of the Drowned Bell',
  category: 'ring',
  slot: 'ring',
  looks: 'A plain band of old bronze.',
  appearsAs: 'Bronze ring',
  noticed: 'Cold to the touch, even by the fire.',
  bonus: '+1 to saves',
  cursed: true,
  description: 'Cast from the bronze of a sunken bell. Its wearer is steadier against harm.',
  source: 'p. 14',
  gmOnly: ['bonus'],
};

/** An inventory line, with the stand-in database's defaults. */
function line(id: string, name: string, extra: Record<string, unknown> = {}) {
  world.tables.inventory_lines.push({
    id,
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
    identified: true,
    appears_as: '',
    noticed: '',
    revealed_fields: [],
    created_at: `2026-10-23T10:00:0${world.tables.inventory_lines.length}Z`,
    ...extra,
  });
}

/** The ring as the database stores it unidentified (K22a): its face, its look, nothing told. */
function ringLine(extra: Record<string, unknown> = {}) {
  line('line-ring', 'Bronze ring', {
    category: 'ring',
    library_entry_id: 'entry-drowned-bell',
    source_pack_id: 'pack-fen',
    source_entry_id: 'drowned-bell',
    identified: false,
    appears_as: 'Bronze ring',
    noticed: RING.noticed,
    item_data: { id: 'drowned-bell', category: 'ring', slot: 'ring', looks: RING.looks },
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
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    itemCategories: [{ id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true }],
    magicItems: { charges: { wand: '2d10', hidden: true, rechargeable: false } },
  });
  entry('item', 'drowned-bell', RING.name, RING);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  ringLine();
  line('line-wand', 'Ash wand', { category: 'wand', charges_hidden: true, charges_used: 2 });
  world.tables.inventory_line_secrets.push({ id: 'line-wand', campaign_id: campaign, charges_total: 5, spent: false });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
const ring = () => world.tables.inventory_lines.find((l) => l.id === 'line-ring')!;
/** The log's Undo (the door LogView uses) on the newest log line of one type: `undoChange` on that line's id. */
async function logUndoOfType(type: string) {
  const line = [...world.tables.events].reverse().find((e) => e.type === type && !e.reverts_event_id)!;
  return runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm });
}

/** The GM opens Wren's Pack from the Players row: the view, on its Pack tab. */
async function openInView(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: "Open Wren’s pack" }));
  await screen.findByRole('note');
  return user;
}

/** The GM's own Pack screen for Wren, outside the view (Players › Inventory › Whose pack). */
async function openOutside(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
  return user;
}

/** Sam opens his own Pack. */
async function openAsSam(): Promise<User> {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, 'Pack');
  return user;
}

/** The GM tells facts of the ring straight through the command, as his pop-up does. */
async function tell(fact: string) {
  world.signInAs(gm);
  const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
    line: { id: 'line-ring', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, version: Number(ring().version) },
    fact: fact as never,
  });
  expect(told.ok).toBe(true);
}

const rows = () => within(screen.getByRole('group', { name: 'Item actions' }));

describe('K22c: "Edit what players see" and its form', () => {
  it('shows under Reveal on the unidentified ring, in the view and out of it; not on the wand; never on Sam’s sheet', async () => {
    let user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    let words = rows().getAllByRole('button').map((b) => b.textContent);
    expect(words.indexOf('Edit what players see')).toBe(words.indexOf('Reveal') + 1);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /^Ash wand/ }));
    expect(rows().getByRole('button', { name: 'Reveal' })).toBeTruthy();
    expect(rows().queryByRole('button', { name: 'Edit what players see' })).toBeNull();
    cleanup();

    user = await openOutside();
    await user.click(await screen.findByRole('button', { name: /^Ring of the Drowned Bell/ }));
    words = rows().getAllByRole('button').map((b) => b.textContent);
    expect(words.indexOf('Edit what players see')).toBe(words.indexOf('Reveal') + 1);
    cleanup();

    user = await openAsSam();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit what players see' })).toBeNull();
  });

  // Purpose (page 92 part 2, 92-7): both words emptied and saved close the form with no toast; the ring reads as its
  // category's name, and the log's Undo puts the old words back.
  it('opens with the line’s words; both emptied and saved with no toast, the log’s Undo puts the old words back', async () => {
    const user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    await user.click(screen.getByRole('button', { name: 'Edit what players see' }));
    const form = within(await screen.findByRole('dialog', { name: 'What players see' }));
    expect((form.getByLabelText('Appears as') as HTMLTextAreaElement).value).toBe('Bronze ring');
    expect((form.getByLabelText('What you notice') as HTMLTextAreaElement).value).toBe(RING.noticed);
    // What an empty box does is behind each field's ⓘ (#1133 C-74), not on the face.
    expect(form.queryByText('Left empty, it reads as “Ring”.')).toBeNull();
    expect(form.getByRole('button', { name: 'Left empty, it reads as “Ring”.' })).toBeTruthy();
    expect(form.getByRole('button', { name: 'Left empty, players see no such line.' })).toBeTruthy();
    await user.clear(form.getByLabelText('Appears as'));
    await user.clear(form.getByLabelText('What you notice'));
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(ring()).toMatchObject({ appears_as: '', noticed: '', name: 'Ring' }));
    expect(screen.queryByRole('dialog', { name: 'What players see' })).toBeNull();
    expect(screen.queryByText('Changed what players see of the Bronze ring.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'inventory.editLook').map((e) => e.actor_user_id)).toEqual([gm]);
    expect(await logUndoOfType('inventory.editLook')).toMatchObject({ ok: true });
    await waitFor(() => expect(ring()).toMatchObject({ appears_as: 'Bronze ring', noticed: RING.noticed, name: 'Bronze ring' }));
  });

  it('Save with nothing changed closes, with no toast and no log line', async () => {
    const user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    await user.click(screen.getByRole('button', { name: 'Edit what players see' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'What players see' })).getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog', { name: 'What players see' })).toBeNull();
    expect(screen.queryByText(/Changed what players see/)).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'inventory.editLook')).toHaveLength(0);
  });

  // Purpose: a toast still up when the form opens sits above the form on a phone, as over the Reveal pop-up, so it
  // never lands on a field (Home Two's audit of #50, finding 3).
  it('the form asks the toast to sit above it', async () => {
    const user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    await user.click(screen.getByRole('button', { name: 'Edit what players see' }));
    const form = await screen.findByRole('dialog', { name: 'What players see' });
    expect(form.querySelector('[data-toast-above]')).not.toBeNull();
  });
});

describe('K22d: the Reveal pop-up', () => {
  async function openReveal(user: User, row = /^Bronze ring/) {
    await user.click(await screen.findByRole('button', { name: row }));
    await user.click(screen.getByRole('button', { name: 'Reveal' }));
    return within(await screen.findByRole('dialog', { name: 'Reveal' }));
  }

  // Purpose (page 92 part 2, 92-7): a tap tells at once with no toast (the row reads Told); the log's Undo hides both again.
  it('a tap tells at once: the row and "That it’s magic" read Told, the pop-up stays, no toast, the log’s Undo hides both again', async () => {
    const user = await openInView();
    const popup = await openReveal(user);
    expect(popup.getByText('Bronze ring, in Wren’s pack')).toBeTruthy();
    // The ring's facts in the pop-up's order (k22-4), what each is under it.
    expect(popup.getAllByRole('button', { name: /^Tell (?!them)/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Tell That it’s magic',
      'Tell Its true name: Ring of the Drowned Bell',
      'Tell Its bonus: +1 to saves',
      'Tell That it’s cursed',
    ]);
    await user.click(popup.getByRole('button', { name: 'Tell That it’s cursed' }));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic', 'cursed']));
    expect(screen.queryByText('Told Wren: the Bronze ring is cursed.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Reveal' })).toBeTruthy();
    expect(popup.queryByRole('button', { name: 'Tell That it’s cursed' })).toBeNull();
    expect(popup.queryByRole('button', { name: 'Tell That it’s magic' })).toBeNull();
    expect(popup.getAllByText('Told')).toHaveLength(2);
    expect(await logUndoOfType('inventory.tell')).toMatchObject({ ok: true });
    await waitFor(() => expect(ring().revealed_fields ?? []).toEqual([]));
    expect(await popup.findByRole('button', { name: 'Tell That it’s cursed' })).toBeTruthy();
    expect(popup.getByRole('button', { name: 'Tell That it’s magic' })).toBeTruthy();
    expect(popup.queryByText('Told')).toBeNull();
  });

  it('"Tell them everything" tells every row and the foot reads "Nothing is left hidden."; closed, no GM line and no rows', async () => {
    const user = await openInView();
    const popup = await openReveal(user);
    await user.click(popup.getByRole('button', { name: 'Tell them everything' }));
    expect(await popup.findByText('Nothing is left hidden.')).toBeTruthy();
    expect(popup.queryByRole('button', { name: 'Tell them everything' })).toBeNull();
    expect(popup.getAllByText('Told')).toHaveLength(4);
    expect(screen.queryByText('Told Wren everything about the Ring of the Drowned Bell.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(ring()).toMatchObject({ name: 'Ring of the Drowned Bell', identified: true });
    await user.click(within(screen.getByRole('dialog', { name: 'Reveal' })).getByRole('button', { name: 'Close' }));
    const sheet = within(screen.getByRole('region', { name: 'Ring of the Drowned Bell' }));
    expect(sheet.queryByText(/Only you see this/)).toBeNull();
    expect(sheet.queryByRole('button', { name: 'Reveal' })).toBeNull();
    expect(sheet.queryByRole('button', { name: 'Edit what players see' })).toBeNull();
  });

  // Purpose: charges hidden but never rolled (no count in the secret) can't be told yet, so the pop-up offers no tap that
  // would fail: "Its charges" is a quiet row reading "Not set yet", and "Tell them everything" tells every other fact.
  it('with hidden charges never set, "Its charges" is no button and "Tell them everything" tells the rest', async () => {
    Object.assign(ring(), { charges_hidden: true });
    const user = await openInView();
    const popup = await openReveal(user);
    expect(popup.queryByRole('button', { name: /^Tell Its charges/ })).toBeNull();
    expect(popup.getByText('Not set yet')).toBeTruthy();
    await user.click(popup.getByRole('button', { name: 'Tell them everything' }));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic', 'name', 'bonus', 'cursed']));
    expect(ring()).toMatchObject({ name: 'Ring of the Drowned Bell', identified: true, charges_hidden: true });
    expect(screen.queryByText('Told Wren everything about the Ring of the Drowned Bell but its charges.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(popup.queryByText(/Couldn’t tell/)).toBeNull();
    expect(popup.getAllByText('Told')).toHaveLength(4);
    expect(popup.queryByRole('button', { name: 'Tell them everything' })).toBeNull();
    expect(popup.getByText('Set its charges first, then tell them.')).toBeTruthy();
  });

  // Purpose: when the database refuses a tell, the pop-up says why in the database's own words, not "Try again".
  it('a tell the database refuses shows its own words', async () => {
    const user = await openInView();
    const popup = await openReveal(user);
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'tell_item' ? Promise.resolve({ data: null, error: { message: "Its setting rules are gone, so its name can't be told.", code: 'P0001' } }) : real(name as never, args as never)) as never);
    await user.click(popup.getByRole('button', { name: 'Tell Its true name: Ring of the Drowned Bell' }));
    expect(await popup.findByText(/Its setting rules are gone, so its name can't be told\./)).toBeTruthy();
    expect(popup.queryByText(/Try again/)).toBeNull();
  });

  // Purpose: with everything told, the list holds no button, so it takes focus itself and keeps its name, and a
  // keyboard can still scroll a long one (Home Two's audit of #50, finding 2; axe's scrollable-region-focusable).
  it('with everything told, the list can still be reached from the keyboard, by its name', async () => {
    const user = await openInView();
    const popup = await openReveal(user);
    await user.click(popup.getByRole('button', { name: 'Tell them everything' }));
    expect(await popup.findByText('Nothing is left hidden.')).toBeTruthy();
    const list = popup.getByRole('list', { name: 'What is hidden' });
    expect(list.tabIndex).toBe(0);
  });

  // Purpose: a count never set can't be told yet, but its row stays tappable (CLAUDE.md: a blocked action stays
  // tappable and explains why): a tap says why and where the count is set, and the Reveal pop-up stays under it
  // (Home Two's audit of #50, findings 4 and 5; Francis, 26 Nov).
  it('"Its charges / Not set yet" is a tap that says where to set the count, and tells nothing', async () => {
    Object.assign(ring(), { charges_hidden: true });
    const user = await openInView();
    const popup = await openReveal(user);
    await user.click(popup.getByRole('button', { name: 'Its charges: Not set yet' }));
    const why = within(await screen.findByRole('dialog', { name: 'Set its charges first' }));
    expect(why.getByText(CHARGES_WHY)).toBeTruthy();
    await user.click(why.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Set its charges first' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Reveal' })).toBeTruthy();
    expect(popup.getByRole('button', { name: 'Tell them everything' })).toBeTruthy();
    expect(ring().revealed_fields ?? []).toEqual([]);
  });

  it('opened again after the curse was told, only what is still hidden is listed', async () => {
    await tell('cursed');
    const user = await openInView();
    const popup = await openReveal(user);
    expect(popup.getAllByRole('button', { name: /^Tell (?!them)/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Tell Its true name: Ring of the Drowned Bell', 'Tell Its bonus: +1 to saves']);
    expect(popup.queryByText('Told')).toBeNull();
  });

  it('a list of one keeps "Tell them everything"; in the Party stash the line names "the party" and a tell has no toast', async () => {
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-wand')!, { actor_id: null, location_id: `location-stash-${campaign}` });
    const user = await openOutside();
    await user.click(within(screen.getByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party stash' }));
    const popup = await openReveal(user, /^Ash wand/);
    expect(popup.getByText('Ash wand, in the Party stash')).toBeTruthy();
    expect(popup.getAllByRole('button', { name: /^Tell (?!them)/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Tell Its charges: 3 of 5 left']);
    expect(popup.getByRole('button', { name: 'Tell them everything' })).toBeTruthy();
    await user.click(popup.getByRole('button', { name: 'Tell Its charges: 3 of 5 left' }));
    // Page 92 part 2 (92-7): no toast; the row reads Told.
    expect(await popup.findByText('Told')).toBeTruthy();
    expect(screen.queryByText('Told the party: the Ash wand has 3 of 5 charges left.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('a failed tell says so above the foot, and the row stays a button', async () => {
    const user = await openInView();
    const popup = await openReveal(user);
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'tell_item' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await user.click(popup.getByRole('button', { name: 'Tell That it’s cursed' }));
    expect(await popup.findByText(/Couldn’t tell Wren\. Try again\./)).toBeTruthy();
    expect(popup.getByRole('button', { name: 'Tell That it’s cursed' })).toBeTruthy();
    expect(screen.queryByText(/^Told Wren/)).toBeNull();
  });

  it('no "Reveal the count" and no "Reveal <field>" button is left on the GM’s own sheet', async () => {
    const user = await openOutside();
    for (const row of [/^Ring of the Drowned Bell/, /^Ash wand/]) {
      await user.click(await screen.findByRole('button', { name: row }));
      const sheet = screen.getAllByRole('region').at(-1)!;
      expect(within(sheet).queryAllByRole('button', { name: /^Reveal ./ })).toEqual([]);
      await user.click(screen.getByRole('button', { name: 'Close' }));
    }
  });
});

describe("K22e: the player's side, and the GM's line as facts are told", () => {
  /** Sam's sheet of the ring, its words without the actions. */
  async function samsSheet() {
    const user = await openAsSam();
    await user.click(await screen.findByRole('button', { name: /^(Bronze ring|Ring of the Drowned Bell)/ }));
    return screen.getAllByRole('region').at(-1)!;
  }

  it('the untold ring shows its face, look and "What you notice", and none of the truth', async () => {
    const sheet = await samsSheet();
    expect(sheet.getAttribute('aria-label')).toBe('Bronze ring');
    expect(within(sheet).getByText(RING.looks)).toBeTruthy();
    expect(sheet.textContent).toContain(`What you notice. ${RING.noticed}`);
    expect(sheet.textContent).not.toMatch(/Drowned|\+1|ursed|sunken|Magic|From your setting|Looks/);
  });

  it('"That it’s magic" alone: "Magic." and nothing more', async () => {
    await tell('magic');
    const sheet = await samsSheet();
    expect(within(sheet).getByText('Magic.')).toBeTruthy();
    expect(sheet.textContent).not.toMatch(/Drowned|\+1|ursed|sunken/);
  });

  it('the curse and the bonus: "Magic, cursed." and the bonus row; "What you notice" stays', async () => {
    await tell('cursed');
    await tell('bonus');
    const sheet = await samsSheet();
    expect(within(sheet).getByText('Magic, cursed.')).toBeTruthy();
    expect(sheet.textContent).toContain('+1 to saves');
    expect(sheet.textContent).toContain('What you notice.');
    expect(sheet.textContent).not.toMatch(/Cursed\s*Yes|Drowned/);
  });

  it('the true name: its heading, and "What you notice" gone', async () => {
    await tell('name');
    const sheet = await samsSheet();
    expect(sheet.getAttribute('aria-label')).toBe('Ring of the Drowned Bell');
    expect(sheet.textContent).not.toContain('What you notice');
    expect(within(sheet).getByText(RING.looks)).toBeTruthy();
  });

  it('everything: the description in place of the look, and the source line', async () => {
    await tell('everything');
    const sheet = await samsSheet();
    expect(within(sheet).getByText(RING.description)).toBeTruthy();
    expect(within(sheet).queryByText(RING.looks)).toBeNull();
    expect(sheet.textContent).toMatch(/From your setting: .*p\. 14/);
  });

  it('an emptied "What you notice" leaves no line and no hint', async () => {
    Object.assign(ring(), { noticed: '' });
    const sheet = await samsSheet();
    expect(sheet.textContent).not.toMatch(/notice/i);
  });

  it("in the GM's view the GM's line lists only what is still hidden; with nothing hidden, neither line nor Reveal", async () => {
    let user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    expect(screen.getByText('Ring of the Drowned Bell, +1 to saves, cursed.')).toBeTruthy();
    cleanup();
    await tell('cursed');
    user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    expect(screen.getByText('Ring of the Drowned Bell, +1 to saves.')).toBeTruthy();
    cleanup();
    await tell('everything');
    user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Ring of the Drowned Bell/ }));
    expect(screen.queryByText(/Only you see this/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
  });

  it('outside the view the GM’s own Pack reads the true name, with "Players see: Bronze ring" on the sheet', async () => {
    const user = await openOutside();
    await user.click(await screen.findByRole('button', { name: /^Ring of the Drowned Bell/ }));
    const sheet = screen.getByRole('region', { name: 'Ring of the Drowned Bell' });
    expect(within(sheet).getByText('Players see: Bronze ring')).toBeTruthy();
    expect(sheet.textContent).not.toContain('What you notice');
  });
});

describe('A name that ends in s takes the mark alone (Home Two’s audit of #50, finding 7)', () => {
  const holder = { campaignId: 'c', actorId: 'a', locationId: null, ownerUserId: 'u', archived: false, name: 'Wren of the Lantern Wardens' };

  // Purpose: wherever K22 builds a possessive, under the pop-up's title and in its toasts, a name ending in s reads
  // "Wardens’", never "Wardens’s".
  it('"in Wren of the Lantern Wardens’ pack", and the toasts likewise', () => {
    expect(whereOf(holder)).toBe('in Wren of the Lantern Wardens’ pack');
    expect(whereOf({ ...holder, name: 'Wren' })).toBe('in Wren’s pack');
    const name = { id: 'name' as const, label: 'Its true name', detail: 'Ring of the Drowned Bell' };
    expect(toldWords(name, { name: 'Bronze ring' }, holder, '')).toBe('Shown to the players: Ring of the Drowned Bell. Wren of the Lantern Wardens’ Bronze ring now carries its name.');
    const mark = { id: 'fields.Maker’s mark', label: 'Maker’s mark', detail: 'Three waves' } as HiddenFact;
    expect(toldWords(mark, { name: 'Reed boots' }, { ...holder, name: 'Wren' }, '')).toBe('Told Wren: the Reed boots’ Maker’s mark: Three waves.');
    const charges = { id: 'charges' as const, label: 'Its charges', detail: '' };
    expect(toldWords(charges, { name: 'Bronze ring' }, { ...holder, name: 'Wren' }, '')).toBe('Told Wren: the Bronze ring’s charges.');
  });

  // Purpose: an item's ability with uses (RC-10, #988; fact `ability:N`) is told as a power is: "has a power: …".
  it('an ability reads "has a power", as a power does', () => {
    const ability = { id: 'ability:0' as const, label: 'A power', detail: 'Call the geese: Three geese come' };
    expect(toldWords(ability, { name: 'Bone horn' }, { ...holder, name: 'Wren' }, '')).toBe('Told Wren: the Bone horn has a power: Call the geese: Three geese come.');
  });
});

describe('the Reveal pop-up’s words in the count’s unit (G-233, page 49 frame 49-3)', () => {
  const wren = { campaignId: 'c', actorId: 'a', locationId: null, ownerUserId: 'u', archived: false, name: 'Wren' };
  const rum = { name: 'Rum bottle', details: { charges: { initial: 3, unit: 'portion' } } };

  // Purpose: the toast after telling the count names the unit ("the Rum bottle has 2 portions left"), and the line's
  // copy with no unit keeps "charges".
  it('"Told Wren: the Rum bottle has 2 portions left."', () => {
    const count = { id: 'charges' as const, label: 'Its portions', detail: '2 of 3 left' };
    expect(toldWords(count, rum, wren, '')).toBe('Told Wren: the Rum bottle has 2 of 3 portions left.');
    expect(toldWords({ ...count, detail: '' }, rum, wren, '')).toBe('Told Wren: the Rum bottle’s portions.');
    expect(toldWords('all but charges', rum, wren, '')).toBe('Told Wren everything about the Rum bottle but its portions.');
    expect(toldWords({ ...count, label: 'Its charges' }, { name: 'Rum bottle', details: {} }, wren, '')).toBe('Told Wren: the Rum bottle has 2 of 3 charges left.');
  });
});

describe('A name that starts with "The" gets no second "the"', () => {
  const holder = { campaignId: 'c', actorId: 'a', locationId: null, ownerUserId: 'u', archived: false, name: 'Wren' };

  it('the toasts after a tell read "The Old Lantern", never "the The Old Lantern"', () => {
    const cursed = { id: 'cursed' as const, label: 'That it’s cursed', detail: '' };
    expect(toldWords(cursed, { name: 'The Old Lantern' }, holder, '')).toBe('Told Wren: The Old Lantern is cursed.');
    expect(toldWords(cursed, { name: 'the old lantern' }, holder, '')).toBe('Told Wren: The old lantern is cursed.');
    expect(toldWords('everything', { name: 'Bronze lantern' }, holder, 'The Lamp of Quiet Reeds')).toBe('Told Wren everything about The Lamp of Quiet Reeds.');
    expect(toldWords('all but charges', { name: 'Bronze lantern' }, holder, 'the Lamp of Quiet Reeds')).toBe('Told Wren everything about the Lamp of Quiet Reeds but its charges.');
    // A name that only begins with the letters keeps its "the".
    expect(toldWords(cursed, { name: 'Thew-bound staff' }, holder, '')).toBe('Told Wren: the Thew-bound staff is cursed.');
  });

  // Purpose (page 92 part 2, 92-7): changing what players see of an item whose name starts with "The" saves with no
  // toast at all (the form closes and the stored words change); there is no doubled article to read.
  it('a change to what players see of "The Tarnished Ring" saves with no toast', async () => {
    Object.assign(ring(), { name: 'The Tarnished Ring', appears_as: 'The Tarnished Ring' });
    const user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^The Tarnished Ring/ }));
    await user.click(screen.getByRole('button', { name: 'Edit what players see' }));
    const form = within(await screen.findByRole('dialog', { name: 'What players see' }));
    await user.clear(form.getByLabelText('What you notice'));
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(ring().noticed).toBe(''));
    expect(screen.queryByRole('dialog', { name: 'What players see' })).toBeNull();
    expect(screen.queryByText('Changed what players see of The Tarnished Ring.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });
});
