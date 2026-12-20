// @vitest-environment jsdom
// K22's screens (batch K2: rows K22c, K22d, K22e of docs/plans/k22-reveal.md; page 33, approved 2026-11-21), on the
// stand-in database. Invented names and figures: Wren's Bronze ring is the Ring of the Drowned Bell, unidentified.
//   Purpose:
//   1. "Edit what players see" shows on the unidentified ring under the eye rows, in the GM's view and outside it, and
//      not on a wand that is named with hidden charges; Sam's own sheet has neither (K22c, pick 1; MG-5).
//   2. The form opens with the line's two words; both emptied and saved, with no toast (page 92 part 2), the ring reads
//      as its category's singular name, and the log's Undo puts the old words back (K22c, k22-3).
//   3. Save with nothing changed closes, with no toast and no log line (K22c).
//   4. MG-5 (85-F2; the Reveal pop-up gone): one Eye toggle a fact, shut while hidden, in order, with 85-F2's words; a
//      tap opens it at once with no toast (92-6, 92-7), the spark's eye too (pick 6); a second tap shuts it again (B3),
//      the spark staying told (B5); the log's Undo of the tell takes it back too.
//   5. The spark's eye shuts the spark alone beside the told name, and opens it again (B5, B6).
//   6. Everything told: every eye open, no GM line, no edit row.
//   7. A count never set: its eye says where the count is set and tells nothing (hard rule 10).
//   8. A refused tell shows the database's words; a tell with no answer says "Couldn't tell Wren. Try again." (K22j).
//   9. In the Party Stash the count's eye tells it with no toast; no "Reveal …" button is left on the GM's own sheet.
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
import { toldWords, whereOf, whoseAndWhere } from './RevealPopup.tsx';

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
/** A character's pack as a carrier, by name. */
const holderOf = (name: string) => ({ campaignId: 'c', actorId: 'a', locationId: null, ownerUserId: 'u', archived: false, name });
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
  // Purpose (pick 1; MG-5): the edit row stands under the eye rows on the unidentified ring, in the view and out of it;
  // the named wand has its eye row but no edit row; Sam's sheet has neither.
  it('shows under the eye rows on the unidentified ring, in the view and out of it; not on the wand; never on Sam’s sheet', async () => {
    const underTheEyes = () => {
      const group = screen.getByRole('group', { name: 'Item actions' });
      const all = [...group.querySelectorAll('button')];
      const edit = all.findIndex((b) => b.textContent === 'Edit what players see');
      const lastEye = all.map((b) => b.getAttribute('role')).lastIndexOf('switch');
      return edit > lastEye && lastEye >= 0;
    };
    let user = await openInView();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    expect(underTheEyes()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /^Ash wand/ }));
    expect(rows().getByRole('switch', { name: 'Shown to players: Its charges' })).toBeTruthy();
    expect(rows().queryByRole('button', { name: 'Edit what players see' })).toBeNull();
    cleanup();

    user = await openOutside();
    await user.click(await screen.findByRole('button', { name: /^Ring of the Drowned Bell/ }));
    expect(underTheEyes()).toBe(true);
    cleanup();

    user = await openAsSam();
    await user.click(await screen.findByRole('button', { name: /^Bronze ring/ }));
    expect(screen.queryByRole('switch', { name: /^Shown to players/ })).toBeNull();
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

describe('MG-5: the GM’s eye rows (85-F2), where the Reveal pop-up was', () => {
  async function openRing(user: User, row: RegExp = /^Bronze ring/) {
    await user.click(await screen.findByRole('button', { name: row }));
  }
  /** The sheet's eye rows as [title, open] pairs, read from each Eye toggle. */
  const eyes = () => screen.queryAllByRole('switch', { name: /^Shown to players: / }).map((s) => [s.getAttribute('aria-label')!.slice('Shown to players: '.length), s.getAttribute('aria-checked')]);
  const eye = (title: string) => screen.getByRole('switch', { name: `Shown to players: ${title}` });

  // Purpose (85-F2): the GM's sheet of the untold ring has one row a hidden fact, each eye shut, in the fact list's
  // order, with the spark row's and the name row's own words; no "Reveal" row and no pop-up are left.
  it('shows one shut eye a hidden fact, in order, with 85-F2’s words, and no Reveal', async () => {
    const user = await openInView();
    await openRing(user);
    expect(eyes()).toEqual([
      ['It is magic', 'false'],
      ['Truly: Ring of the Drowned Bell', 'false'],
      ['Its bonus', 'false'],
      ['That it’s cursed', 'false'],
    ]);
    const actions = rows();
    expect(actions.getByText('Players see the spark')).toBeTruthy();
    expect(actions.getByText(RING.description)).toBeTruthy();
    expect(actions.getByText('+1 to saves')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
  });

  // Purpose (85-F2, "Wenna Rook, worn."; review of PR 1060, finding 6): under the name, over the eye rows, the sheet
  // says whose it is and where: Wren's, carried loose; once worn, worn; in the Party Stash, the stash.
  it('says whose it is and where above the eye rows', async () => {
    const user = await openInView();
    await openRing(user);
    expect(screen.getByText('Wren, carried.')).toBeTruthy();
    expect(whoseAndWhere(holderOf('Wenna Rook'), { equipped: true, details: { slot: 'ring' } }, null)).toBe('Wenna Rook, worn.');
    expect(whoseAndWhere(holderOf('Wren'), { equipped: true, details: { slot: 'hand' } }, null)).toBe('Wren, in hand.');
    expect(whoseAndWhere(holderOf('Wren'), { equipped: false, details: {} }, 'Backpack')).toBe('Wren, in the Backpack.');
    expect(whoseAndWhere({ ...holderOf('Party Stash'), actorId: null, locationId: 'stash' }, { equipped: false, details: {} }, null)).toBe('In the Party Stash.');
  });

  // Purpose (85-F2, pick 6, 92-6, 92-7): a tap on a shut eye tells that fact at once, with no toast: its eye and the
  // spark's open; a second tap shuts it again (B3), the spark staying told (B5); the log's Undo of a tell, the other
  // door, takes it back too: the ring is unidentified again either way. (The true name: the stand-in database lays a
  // hidden fact the entry's visible part holds back on the copy, so the bonus and curse can't show the round trip here.)
  it('a tap opens the eye at once, a second shuts it again, and the log’s Undo of the tell takes it back too', async () => {
    const name = 'Truly: Ring of the Drowned Bell';
    const user = await openInView();
    await openRing(user);
    await user.click(eye(name));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic', 'name']));
    await waitFor(() => expect(eye(name).getAttribute('aria-checked')).toBe('true'));
    expect(eye('It is magic').getAttribute('aria-checked')).toBe('true');
    expect(ring()).toMatchObject({ identified: true, name: 'Ring of the Drowned Bell' });
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'inventory.tell').map((e) => e.actor_user_id)).toEqual([gm]);
    await user.click(eye(name));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic']));
    await waitFor(() => expect(eye(name).getAttribute('aria-checked')).toBe('false'));
    expect(ring()).toMatchObject({ identified: false, name: 'Bronze ring' });
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'inventory.untell').map((e) => e.actor_user_id)).toEqual([gm]);
    // The other door: tell the name again, then take it back with the log's Undo.
    await user.click(eye(name));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic', 'name']));
    expect(await logUndoOfType('inventory.tell')).toMatchObject({ ok: true });
    await waitFor(() => expect(ring().revealed_fields).toEqual(['magic']));
    expect(ring()).toMatchObject({ identified: false, name: 'Bronze ring' });
    await waitFor(() => expect(eye(name).getAttribute('aria-checked')).toBe('false'));
  });

  // Purpose (B5, B6): the spark's own eye shuts the spark alone while the true name stays told, and opens it again.
  it('the spark’s eye shuts the spark alone beside the told name, and opens it again', async () => {
    await tell('name');
    const user = await openInView();
    await openRing(user, /^Ring of the Drowned Bell/);
    expect(eye('It is magic').getAttribute('aria-checked')).toBe('true');
    await user.click(eye('It is magic'));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['name']));
    await waitFor(() => expect(eye('It is magic').getAttribute('aria-checked')).toBe('false'));
    expect(eye('Truly: Ring of the Drowned Bell').getAttribute('aria-checked')).toBe('true');
    await user.click(eye('It is magic'));
    await waitFor(() => expect(ring().revealed_fields).toEqual(['name', 'magic']));
  });

  // Purpose: with everything told every eye is open, the GM's line is gone, and the rows stay so each can be shut again.
  it('with everything told every eye is open and the GM’s line is gone', async () => {
    await tell('everything');
    const user = await openInView();
    await openRing(user, /^Ring of the Drowned Bell/);
    expect(eyes().map(([, open]) => open)).toEqual(['true', 'true', 'true', 'true']);
    expect(screen.queryByText(/Only you see this/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit what players see' })).toBeNull();
  });

  // Purpose (hard rule 10; audit of #50, findings 4 and 5): a count never set can't be told yet, but its eye stays a
  // tap that says why and where the count is set, and tells nothing.
  it('“Its charges / Not set yet” is an eye whose tap says where to set the count, and tells nothing', async () => {
    Object.assign(ring(), { charges_hidden: true });
    const user = await openInView();
    await openRing(user);
    expect(rows().getByText('Not set yet')).toBeTruthy();
    await user.click(eye('Its charges'));
    // The pop-up from the tapped eye (92-8).
    const why = await screen.findByRole('status');
    expect(why.textContent).toContain('Set its charges first');
    expect(why.textContent).toContain(CHARGES_WHY);
    expect(ring().revealed_fields ?? []).toEqual([]);
  });

  // Purpose: when the database refuses a tell, the sheet says why in the database's own words, not "Try again".
  it('a tell the database refuses shows its own words', async () => {
    const user = await openInView();
    await openRing(user);
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'tell_item' ? Promise.resolve({ data: null, error: { message: "Its setting rules are gone, so its name can't be told.", code: 'P0001' } }) : real(name as never, args as never)) as never);
    await user.click(eye('Truly: Ring of the Drowned Bell'));
    expect(await screen.findByText(/Its setting rules are gone, so its name can't be told\./)).toBeTruthy();
    expect(screen.queryByText(/Try again/)).toBeNull();
  });

  // Purpose (K22j): a tell with no answer says "Couldn't tell Wren. Try again." and the eye stays shut.
  it('a failed tell says so, and the eye stays shut', async () => {
    const user = await openInView();
    await openRing(user);
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'tell_item' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await user.click(eye('That it’s cursed'));
    expect(await screen.findByText(/Couldn’t tell Wren\. Try again\./)).toBeTruthy();
    expect(eye('That it’s cursed').getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: in the Party Stash the count's eye tells it with no toast, and the row keeps the count under it.
  it('in the Party Stash the count’s eye tells it, with no toast, and shows the count', async () => {
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-wand')!, { actor_id: null, location_id: `location-stash-${campaign}` });
    const user = await openOutside();
    await user.click(within(screen.getByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party Stash' }));
    await openRing(user, /^Ash wand/);
    expect(eyes()).toEqual([['Its charges', 'false']]);
    expect(rows().getByText('3 of 5 left')).toBeTruthy();
    await user.click(eye('Its charges'));
    await waitFor(() => expect(eye('Its charges').getAttribute('aria-checked')).toBe('true'));
    expect(rows().getByText('3 of 5 left')).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('no "Reveal the count" and no "Reveal <field>" button is left on the GM’s own sheet', async () => {
    const user = await openOutside();
    for (const row of [/^Ring of the Drowned Bell/, /^Ash wand/]) {
      await user.click(await screen.findByRole('button', { name: row }));
      const sheet = screen.getAllByRole('region').at(-1)!;
      expect(within(sheet).queryAllByRole('button', { name: /^Reveal/ })).toEqual([]);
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

  it("in the GM's view the GM's line lists only what is still hidden; with nothing hidden, no line and no Reveal", async () => {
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
