// @vitest-environment jsdom
// Divide the stash, drawn (MG-6, #1036; spec docs/specs/pack-tab-make-give-reveal.md, "Divide the stash"; pt-1, pt-38,
// pt-46, pt-48 ⚑ 6, B4; page 85, 85-E1, approved 2026-12-10), on the app's own screens and the stand-in database.
// Invented coins, names and things only (hard rule 2). Purposes:
//   1. The stash's foot has Divide, which opens "Divide the stash": Who shares lists the party's characters, all chosen,
//      a Down one marked "Down" and chosen too; one who left (archived) is not there.
//   2. The coin part says each share and what stays, with the table (in the stash, each of N, left); each thing's group
//      lists who shares and Stash, Stash chosen at first.
//   3. Divide moves each share into each purse and each chosen thing to its person in one change, the rest staying;
//      the sheet shuts and the toast says it.
//   4. The toast's Undo and the log's Undo each put all of it back, and leave the same state.
//   5. Unchoosing someone changes "Each of N" and puts their thing back to Stash.
//   6. Divide stays a button and explains: nobody chosen, nothing that would move, offline. Nothing is written.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let sam = '';
let wren = '';
let moss = '';
let pell = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

const line = (id: string, name: string, category: string, weight: number, at: { actor?: string; location?: string }) => ({
  id,
  campaign_id: campaign,
  actor_id: at.actor ?? null,
  location_id: at.location ?? null,
  library_entry_id: null,
  name,
  category,
  weight_coin: weight,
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

const stashId = () => world.tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash')!.id as string;
const purseOf = (actor: string) => world.tables.purses.find((p) => p.actor_id === actor)!.coins as Record<string, number>;
const stashPurse = () => world.tables.purses.find((p) => p.location_id !== null)!.coins as Record<string, number>;
const holderOf = (id: string) => {
  const l = world.tables.inventory_lines.find((x) => x.id === id)!;
  return l.actor_id ?? 'stash';
};

/**
 * Sam's Wren, Tess's Moss and Pell (Down, at 0 hit points), and Orla who left; the stash holds `stash` coin and a
 * candlestick and a vial. The rules name crowns and herons and mark Down at 0.
 */
async function divideWorld(stash: Record<string, number> = { crown: 41, heron: 6 }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  pell = world.addCharacter(campaign, 'Pell', { ownerId: tess });
  const orla = world.addCharacter(campaign, 'Orla', { ownerId: tess });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', moss);
  Object.assign(world.tables.actors.find((a) => a.id === pell)!, { hp_current: 0, hp_max: 6 });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { hp_current: 5, hp_max: 6 });
  Object.assign(world.tables.actors.find((a) => a.id === orla)!, { status: 'archived' });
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
      death: { at: 0 },
      currency: [
        { key: 'crown', label: 'crowns', valueInBase: 10 },
        { key: 'heron', label: 'herons', valueInBase: 1 },
      ],
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.tables.inventory_lines.push(line('line-coil', 'Coil of reed rope', 'gear', 50, { actor: wren }));
  // The purse rows are made on the first read; then each holds what the test gives it.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.location_id !== null)!.coins = stash;
  world.tables.inventory_lines.push(line('line-candlestick', 'Silver candlestick', 'treasure', 20, { location: stashId() }));
  world.tables.inventory_lines.push(line('line-vial', 'Green glass vial', 'gear', 10, { location: stashId() }));
  world.signInAs(sam);
}

/** Sam opens Wren's Pack, the Party stash's screen, then Divide. */
async function openDivide(): Promise<{ user: User; sheet: HTMLElement }> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
  const stash = await screen.findByRole('region', { name: 'Party Stash' });
  await user.click(within(stash).getByRole('button', { name: 'Divide' }));
  const sheet = await screen.findByRole('dialog', { name: 'Divide the stash' });
  await within(sheet).findByRole('group', { name: 'Who shares' });
  return { user, sheet };
}

const pressed = (group: HTMLElement) => within(group).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
const thingGroup = (sheet: HTMLElement, name: string) => within(sheet).getByRole('group', { name: `Who gets ${name}` });

describe('the divide sheet (85-E1)', () => {
  it('lists who shares, all chosen, Pell marked Down, Orla who left not there', async () => {
    // Purpose: a Down character shares by default and says so; an archived one is not offered (⚑ 6, pt-48).
    await divideWorld();
    const { sheet } = await openDivide();
    const who = within(sheet).getByRole('group', { name: 'Who shares' });
    expect(within(who).getAllByRole('button').map((b) => b.textContent)).toEqual(['Moss', 'Pell, Down', 'Wren']);
    expect(pressed(who)).toEqual(['Moss', 'Pell, Down', 'Wren']);
  });

  it('says each share and what stays, with the table, and every thing on Stash at first', async () => {
    // Purpose: 41 crowns and 6 herons among 3 is "13 crowns and 2 herons each", "2 crowns left over stays in the stash".
    await divideWorld();
    const { sheet } = await openDivide();
    // Words rule 11: a colon and a comma where 85-E1 draws a middle dot.
    expect(within(sheet).getByText('Coin: 41 crowns, 6 herons')).toBeTruthy();
    expect(within(sheet).getByText('13 crowns and 2 herons each')).toBeTruthy();
    expect(within(sheet).getByText('2 crowns left over stays in the stash')).toBeTruthy();
    const table = within(sheet).getByRole('table', { name: 'Coin' });
    expect([...table.querySelectorAll('th')].map((c) => c.textContent)).toEqual(['Coin', 'In the stash', 'Each of 3', 'Left']);
    expect([...table.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent))).toEqual([
      ['Crowns', '41', '13', '2'],
      ['Herons', '6', '2', '0'],
    ]);
    expect(within(sheet).getByText('Things: 2')).toBeTruthy();
    expect(within(sheet).getByText('Treasure, 20')).toBeTruthy();
    expect(pressed(thingGroup(sheet, 'Silver candlestick'))).toEqual(['Stash']);
    expect(within(thingGroup(sheet, 'Green glass vial')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Moss', 'Pell', 'Wren', 'Stash']);
    // The one accent is Divide, and no button in the sheet is disabled (hard rule 10).
    expect(sheet.querySelectorAll('button[disabled]')).toHaveLength(0);
    expect(within(sheet).getAllByRole('button', { name: 'Divide' })).toHaveLength(1);
  });
});

describe('Divide', () => {
  it('moves each share and the chosen thing in one change; the rest stays; the toast says it', async () => {
    // Purpose: Divide is one change: 13 crowns and 2 herons to each purse, the candlestick to Moss, the vial left (B4).
    await divideWorld();
    const { user, sheet } = await openDivide();
    await user.click(within(thingGroup(sheet, 'Silver candlestick')).getByRole('button', { name: 'Moss' }));
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText('Divided: 13 crowns and 2 herons each, 1 thing given.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Divide the stash' })).toBeNull());
    expect(stashPurse()).toEqual({ crown: 2 });
    for (const who of [wren, moss, pell]) expect(purseOf(who)).toEqual({ crown: 13, heron: 2 });
    expect(holderOf('line-candlestick')).toBe(moss);
    expect(holderOf('line-vial')).toBe('stash');
    const lines = world.tables.events.filter((e) => e.type === 'stash.divide');
    expect(new Set(lines.map((e) => e.request_id)).size).toBe(1);
  });

  // An Undo has two doors, the toast and the log: each must put the whole division back to the same state, the one
  // before it (hard rule 4). Both tests below hold the state to `UNDONE`.
  const UNDONE = { stash: { crown: 41, heron: 6 }, wren: {}, moss: {}, pell: {}, candlestick: 'stash' };
  const now = () => ({ stash: stashPurse(), wren: purseOf(wren), moss: purseOf(moss), pell: purseOf(pell), candlestick: holderOf('line-candlestick') });
  /** Sam divides, the candlestick going to Moss (Tess's character), and the toast shows. */
  async function divideCandlestickToMoss(): Promise<User> {
    await divideWorld();
    const { user, sheet } = await openDivide();
    await user.click(within(thingGroup(sheet, 'Silver candlestick')).getByRole('button', { name: 'Moss' }));
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    await screen.findByText(/^Divided:/);
    expect(now()).not.toEqual(UNDONE);
    return user;
  }

  it('"Recently" reads the division as one line by who divided, its Undo the whole division', async () => {
    // Purpose (#1437): two things given in one division read "Wren divided the stash." once, not "Moss took …" and
    // "Wren took …"; Sam's own line keeps Undo, which says it takes back the whole division, and does.
    await divideWorld();
    const { user, sheet } = await openDivide();
    await user.click(within(thingGroup(sheet, 'Silver candlestick')).getByRole('button', { name: 'Moss' }));
    await user.click(within(thingGroup(sheet, 'Green glass vial')).getByRole('button', { name: 'Wren' }));
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    await screen.findByText(/^Divided:/);
    const recent = await screen.findByRole('region', { name: 'Recently' });
    await within(recent).findByText('Wren divided the stash.');
    expect(within(recent).getAllByText(/divided the stash/)).toHaveLength(1);
    expect(recent.textContent).not.toMatch(/took/);
    await user.click(within(recent).getByRole('button', { name: 'Undo the whole division' }));
    await waitFor(() => expect([holderOf('line-candlestick'), holderOf('line-vial')]).toEqual(['stash', 'stash']));
    expect(stashPurse()).toEqual({ crown: 41, heron: 6 });
  });

  it('"Recently" keeps the division’s line when the thing given can no longer be named', async () => {
    // Purpose (delta review of PR 1060, nit on StashScreen): a division's line names no thing, so when the one thing it
    // gave out is not among the lines Sam's screen reads (here taken out of the stand-in table), "Wren divided the
    // stash." still shows.
    await divideCandlestickToMoss();
    cleanup();
    world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.id !== 'line-candlestick');
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Pack');
    await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
    const recent = await screen.findByRole('region', { name: 'Recently' });
    expect(await within(recent).findByText('Wren divided the stash.')).toBeTruthy();
  });

  it('the toast’s Undo puts all of it back, though the candlestick went to another player’s character', async () => {
    // Purpose: the toast's door reverses the whole division in one change, coin and thing.
    const user = await divideCandlestickToMoss();
    const toast = screen.getByText(/^Divided:/).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(now()).toEqual(UNDONE));
    expect(world.tables.events.filter((e) => e.reverts_event_id).length).toBeGreaterThan(0);
  });

  it('the log’s Undo of the division puts all of it back, to the same state as the toast’s', async () => {
    // Purpose: the log's door (undoChange on the division's line, as the Log's Undo runs it) leaves the toast's state.
    await divideCandlestickToMoss();
    const newest = world.tables.events.filter((e) => e.type === 'stash.divide').sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
    const undone = await act(() =>
      runCommand(createAppRegistry(), world.db, { id: sam, roles: { [campaign]: 'player' } }, undoChange, { campaignId: campaign, eventId: String(newest.id), authorUserId: sam }),
    );
    expect(undone.ok).toBe(true);
    expect(now()).toEqual(UNDONE);
  });

  it('unchoosing someone changes the shares and puts their thing back to Stash', async () => {
    // Purpose: with Pell out, "Each of 2" and 20 crowns and 3 herons each; Pell's vial goes back to Stash and stays.
    await divideWorld();
    const { user, sheet } = await openDivide();
    await user.click(within(thingGroup(sheet, 'Green glass vial')).getByRole('button', { name: 'Pell' }));
    await user.click(within(within(sheet).getByRole('group', { name: 'Who shares' })).getByRole('button', { name: 'Pell, Down' }));
    expect(within(sheet).getByText('20 crowns and 3 herons each')).toBeTruthy();
    expect(within(sheet).getByRole('table', { name: 'Coin' }).querySelectorAll('th')[2]!.textContent).toBe('Each of 2');
    expect(pressed(thingGroup(sheet, 'Green glass vial'))).toEqual(['Stash']);
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    await screen.findByText('Divided: 20 crowns and 3 herons each.');
    expect(purseOf(pell)).toEqual({});
    expect(holderOf('line-vial')).toBe('stash');
  });
});

describe('what a player reads in Divide (review of PR 1060)', () => {
  it('does not name an untold magic thing’s type, only its weight', async () => {
    // Purpose (finding 1, second delta finding 3; pt-25, hard rule 5; Francis's ruling (b), 20 Dec): a hidden ring in the
    // stash, carrying its face's category as the database sends it ("ring"), reads as any plain thing, so its line in
    // Divide says no type, neither "Magic ring" nor "Ring", as its sheet says no Type; the candlestick's line still says
    // "Treasure, 20".
    await divideWorld();
    world.tables.inventory_lines.push({ ...line('line-ring', 'Plain silver ring', 'ring', 5, { location: stashId() }), identified: false, appears_as: 'Plain silver ring', revealed_fields: [] });
    const { sheet } = await openDivide();
    const ring = thingGroup(sheet, 'Plain silver ring').closest('li')!;
    expect(ring.textContent).not.toMatch(/magic/i);
    expect(ring.querySelector('.divide__thing-meta')!.textContent).toBe('5');
    expect(within(sheet).getByText('Treasure, 20')).toBeTruthy();
  });

  it('weighs a bundle once, as the Pack does, not once a piece', async () => {
    // Purpose (#1986): 20 darts that weigh 10 together read 10, not 200.
    await divideWorld();
    world.tables.inventory_lines.push({ ...line('line-darts', 'Reed darts', 'treasure', 10, { location: stashId() }), qty: 20, per_units: 20 });
    const { sheet } = await openDivide();
    expect(thingGroup(sheet, 'Reed darts ×20').closest('li')!.querySelector('.divide__thing-meta')!.textContent).toBe('Treasure, 10');
  });

  it('after "That’s changed since" reads the coin again, so the next Divide goes through', async () => {
    // Purpose (review nit): the stash's coin changed while the sheet was open; the refusal reads it again, and a second
    // tap divides what the stash holds now instead of being refused until the sheet is closed.
    await divideWorld();
    const { user, sheet } = await openDivide();
    world.tables.purses.find((p) => p.location_id !== null)!.coins = { crown: 30 };
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText("That's changed since. Here's the latest.")).toBeTruthy();
    expect(await within(sheet).findByText('Coin: 30 crowns')).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText(/^Divided: 10 crowns each/)).toBeTruthy();
    expect(purseOf(moss)).toEqual({ crown: 10 });
  });
});

describe('Divide explains and writes nothing', () => {
  const unchanged = () => ({ stash: stashPurse(), events: world.tables.events.filter((e) => e.type === 'stash.divide').length });

  it('with nobody chosen it says "Choose who shares."', async () => {
    // Purpose: the database's refusal for nobody sharing is said by the sheet itself, Divide still a button.
    await divideWorld();
    const { user, sheet } = await openDivide();
    const was = unchanged();
    for (const name of ['Moss', 'Pell, Down', 'Wren']) await user.click(within(within(sheet).getByRole('group', { name: 'Who shares' })).getByRole('button', { name }));
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText('Choose who shares.')).toBeTruthy();
    expect(unchanged()).toEqual(was);
  });

  it('with too little coin to go round and every thing on Stash it says nothing would move', async () => {
    // Purpose: 2 herons among 3 shares nothing; with no thing given, Divide explains rather than writing an empty change.
    await divideWorld({ heron: 2 });
    const { user, sheet } = await openDivide();
    expect(within(sheet).getByText('2 herons left over stays in the stash')).toBeTruthy();
    const was = unchanged();
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText(/^Nothing would move/)).toBeTruthy();
    expect(unchanged()).toEqual(was);
  });

  it('offline it says why it waits, as Take does', async () => {
    // Purpose: offline, Divide stays a button and its pop-up says it waits until the device is back.
    await divideWorld();
    const { user, sheet } = await openDivide();
    const was = unchanged();
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    await user.click(within(sheet).getByRole('button', { name: 'Divide' }));
    expect(await screen.findByText(/Dividing the stash needs the party’s latest/)).toBeTruthy();
    expect(unchanged()).toEqual(was);
  });
});
