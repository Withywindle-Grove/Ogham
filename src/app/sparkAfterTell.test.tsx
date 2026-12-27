// @vitest-environment jsdom
// MG-4 (#1034; docs/specs/pack-tab-make-give-reveal.md, The readers: the spark; page 85, frames 85-F1 and 85-F1b,
// approved 2026-12-10, pt-25): the spark waits for the GM. On the stand-in database, with invented names: Wren's
// Plain silver ring is truly the Ring of the still pool, a magic ring, unidentified; her Willow wand is magic and was
// never hidden.
//   Purpose:
//   1. Hidden: Sam's row and sheet of the untold ring show no spark and no "Magic"; the GM's own Pack shows the spark.
//   2. Told: once the GM tells "magic", Sam's row and sheet show the spark and the sheet says "Magic", and the spark
//      stays with the true name told too.
//   3. Shut again: with the true name told and the spark shut (B5, B6), Sam's row and sheet lose the spark.
//   4. Never hidden: the willow wand shows the spark to Sam on its row and its sheet, with no telling.
//   5. The Party stash's rows read the same rule: the untold ring in the stash has no spark for Sam; told, it has one.
//      The GM's row there has its true name and the spark, as on the GM's own Pack.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

const RING = {
  id: 'still-pool',
  name: 'Ring of the still pool',
  category: 'magic-ring',
  slot: 'ring',
  appearsAs: 'Plain silver ring',
  description: 'The wearer walks on calm water as on wet sand.',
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

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Reed Marches', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { itemCategories: [{ id: 'magic-ring', name: 'Magic rings', singular: 'Ring', unidentified: true }] });
  entry('item', 'still-pool', RING.name, RING);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  // The ring as the database makes it (…_pack10b_1034_1033_category_and_sent_back_word.sql): its face, carrying the face's
  // category ("ring"), never the true one, while "magic" is hidden.
  line('line-ring', 'Plain silver ring', {
    category: 'ring',
    library_entry_id: 'entry-still-pool',
    source_pack_id: 'pack-fen',
    source_entry_id: 'still-pool',
    identified: false,
    appears_as: 'Plain silver ring',
    item_data: { id: 'still-pool', category: 'ring', slot: 'ring' },
  });
  line('line-wand', 'Willow wand', { category: 'magic-wand' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
const ring = () => world.tables.inventory_lines.find((l) => l.id === 'line-ring')!;

/** The GM tells a fact of the ring through the command, as the GM's sheet does. */
async function tell(fact: string) {
  world.signInAs(gm);
  const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
    line: { id: 'line-ring', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, version: Number(ring().version) },
    fact: fact as never,
  });
  expect(told.ok).toBe(true);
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

/** The GM's own Pack screen for Wren, outside the view (Players › Inventory › Whose pack). */
async function openAsGm(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
  return user;
}

/** The row's tap target for an item (its name opens its sheet). */
const rowOf = async (name: RegExp) => screen.findByRole('button', { name });
/** Whether the spark is drawn inside an element (it is a picture, hidden from a screen reader). */
const hasSpark = (el: Element) => el.querySelector('.spark') !== null;

/** Opens the item's sheet from its row; the sheet's heading. */
async function sheetHeading(user: User, name: RegExp): Promise<HTMLElement> {
  await user.click(await rowOf(name));
  const dialog = await screen.findByRole('dialog');
  return within(dialog).getAllByRole('heading')[0]!;
}

describe('MG-4: the spark only after the GM tells it', () => {
  it('hidden: no spark and no "Magic" for Sam on the row or the sheet; the GM’s own Pack shows the spark', async () => {
    let user = await openAsSam();
    const row = await rowOf(/^Plain silver ring/);
    expect(hasSpark(row)).toBe(false);
    expect(row.textContent).not.toMatch(/Magic/);
    expect(hasSpark(await sheetHeading(user, /^Plain silver ring/))).toBe(false);
    expect(screen.getByRole('dialog').textContent).not.toMatch(/Magic/);
    cleanup();

    user = await openAsGm();
    const gmRow = await rowOf(/^Ring of the still pool/);
    expect(hasSpark(gmRow)).toBe(true);
    expect(hasSpark(await sheetHeading(user, /^Ring of the still pool/))).toBe(true);
  });

  it('told: once the GM tells "magic", Sam sees the spark and "Magic"; it stays when the true name is told too', async () => {
    await tell('magic');
    let user = await openAsSam();
    let row = await rowOf(/^Plain silver ring/);
    expect(hasSpark(row)).toBe(true);
    expect(hasSpark(await sheetHeading(user, /^Plain silver ring/))).toBe(true);
    expect(within(screen.getByRole('dialog')).getByText('Magic.')).toBeTruthy();
    cleanup();

    await tell('name');
    user = await openAsSam();
    row = await rowOf(/^Ring of the still pool/);
    expect(hasSpark(row)).toBe(true);
    expect(hasSpark(await sheetHeading(user, /^Ring of the still pool/))).toBe(true);
  });

  it('shut again: with the true name told and the spark shut, Sam’s row and sheet lose the spark', async () => {
    Object.assign(ring(), { identified: true, name: RING.name, revealed_fields: ['name'] });
    const user = await openAsSam();
    const row = await rowOf(/^Ring of the still pool/);
    expect(hasSpark(row)).toBe(false);
    expect(row.textContent).not.toMatch(/Magic/);
    expect(hasSpark(await sheetHeading(user, /^Ring of the still pool/))).toBe(false);
    expect(screen.getByRole('dialog').textContent).not.toMatch(/Magic/);
  });

  it('never hidden: the willow wand shows the spark to Sam on its row and its sheet', async () => {
    const user = await openAsSam();
    const row = await rowOf(/^Willow wand/);
    expect(hasSpark(row)).toBe(true);
    expect(hasSpark(await sheetHeading(user, /^Willow wand/))).toBe(true);
    expect(within(screen.getByRole('dialog')).getByText('Magic.')).toBeTruthy();
  });

  it('the Party stash’s rows read the same rule: untold, no spark for Sam; told, the spark', async () => {
    Object.assign(ring(), { actor_id: null, location_id: `location-stash-${campaign}` });
    /** Sam opens the Party stash over his Pack. */
    const openStash = async () => {
      const user = await openAsSam();
      await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
      return within(await screen.findByRole('dialog', { name: 'Party Stash' }));
    };
    let stash = await openStash();
    expect(hasSpark(await stash.findByRole('button', { name: /^Plain silver ring/ }))).toBe(false);
    cleanup();

    Object.assign(ring(), { revealed_fields: ['magic'] });
    stash = await openStash();
    await waitFor(async () => expect(hasSpark(await stash.findByRole('button', { name: /^Plain silver ring/ }))).toBe(true));
  });

  it('the Party stash’s row of the untold ring gives the GM its true name and the spark', async () => {
    Object.assign(ring(), { actor_id: null, location_id: `location-stash-${campaign}` });
    const user = await openAsGm();
    await user.click(within(screen.getByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party Stash' }));
    const stash = within(await screen.findByRole('dialog', { name: 'Party Stash' }));
    expect(hasSpark(await stash.findByRole('button', { name: /^Ring of the still pool/ }))).toBe(true);
  });
});
