// @vitest-environment jsdom
// M5b step 6e: buying, selling, lodging, town activities and the overnight card (docs/plans/m5b-6-settlements.md
// "Step 6e"; ST5–ST9; dt-11, st-3), on the stand-in database. Invented names and rules only.
//   An Ask for the GM flips In stock reaches the player with the pack's price, and Buy it brings the item
//   into the pack as bought. A Sell offer the player declines changes nothing. A lodging pick logs its cost. A town
//   activity reaches the GM with its rule. The overnight card arrives once per morning with last night's lodging.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { barMenu, findTab, openTab } from '../testing/playerTabs.ts';
import { typePlace } from '../testing/pickPlace.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openDepart, startExpedition } from '../testing/depart.ts';
import { PlayerViewContext } from './playerView.ts';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from '../ui/icons.tsx';
import { runCommand } from '../core/commands.ts';
import { askFor as askForCommand, chooseStay } from '../modules/requests/townRequests.ts';
import { registry } from './services.ts';
import { closeTip } from '../testing/buttonTip.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  localStorage.removeItem('grimoire.overnightSeen');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const settlement = {
  services: [
    { id: 'buy-gear', name: 'The Tinker’s Stall', kind: 'buy', note: 'Rope, lamps and the like.' },
    { id: 'sell-pelts', name: 'The Pelt Buyer', kind: 'sell', rate: 40 },
  ],
  availability: { bySize: [{ size: 'Hamlet', chance: 10 }, { size: 'Market town', chance: 60 }], note: 'For the rarer goods.' },
  salePrice: { default: 50, byService: { 'sell-pelts': 40 } },
};
const downtime = { lodgings: [{ name: 'The Lantern Rest', rate: { sp: 2 }, per: 'night' }] };
const marketMode = {
  id: 'quay',
  name: 'Market town',
  step: { value: 1, unit: 'partOfDay' },
  procedure: [],
  checks: [],
  activities: [{ id: 'hear-gossip', name: 'Hear the gossip', icon: 'listen', cost: { steps: 1 }, who: 'several', result: 'A rumour, at the GM’s choice' }],
};
const currency = [
  { key: 'gp', label: 'Gold', valueInBase: 10 },
  { key: 'sp', label: 'Silver', valueInBase: 1 },
];

/** A GM, one player's character (Wren, with an otter pelt), invented rules with a market town mode and a lantern for sale. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 4, hp_max: 6 });
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push(
    {
      id: 'entry-quay-rules',
      pack_id: 'pack-quay',
      kind: 'rulesSet',
      pack_entry_id: 'quay-rules',
      name: 'Quay rules',
      data: { id: 'quay-rules', name: 'Quay rules', settlement, downtime, currency, exploration: { modes: [marketMode] } },
    },
    { id: 'entry-lantern', pack_id: 'pack-quay', kind: 'item', pack_entry_id: 'hooded-lantern', name: 'Hooded lantern', data: { id: 'hooded-lantern', name: 'Hooded lantern', category: 'gear', value: { gp: 4 }, weightCoin: 30, availability: 'towns only' } },
    { id: 'entry-pelt', pack_id: 'pack-quay', kind: 'item', pack_entry_id: 'otter-pelt', name: 'Otter pelt', data: { id: 'otter-pelt', name: 'Otter pelt', category: 'treasure', value: { gp: 5 }, weightCoin: 10 } },
  );
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 6 * 3600;
  // TC13 piece A: Ask for goes through the at-once answer (town.askFor). The lantern has no availability to decide by,
  // so its default would answer it at once; the GM has put it back on "?" today (the stock table's Reset), so an ask
  // for it waits for the GM, as these journeys need.
  world.tables.shop_stock.push({ id: 'stock-lantern-day1', campaign_id: campaign, service_id: 'buy-gear', item_id: 'hooded-lantern', day: 1, answer: 'undecided', undone: false, created_by: gm, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.inventory_lines.push({ id: 'line-pelt', campaign_id: campaign, actor_id: wren, location_id: null, name: 'Otter pelt', category: 'treasure', qty: 1, stack: 1, approval: 'approved', item_data: {}, source_entry_id: 'otter-pelt', version: 1 });
  return { gm, sam, campaign, wren };
}

type User = ReturnType<typeof userEvent.setup>;

async function openAs(person: string, section?: 'Players') {
  world.signInAs(person);
  forgetCampaignSetting();
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (section) await openTab(user, /^Players/);
  return user;
}

/** The GM sets out to Quay Gate, marks it Safe and shows players the stall, the pelt buyer and the inn. */
async function townReady(gm: string) {
  const user = await openAs(gm);
  // The GM's band reads "No session yet" before the first session (st-2).
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await typePlace(user, 'Quay Gate', /^Where: /, await openDepart(user));
  await startExpedition(user);
  await screen.findByRole('heading', { name: 'Quay Gate' });
  // A description piece: players read the town only once the place itself is shown (review finding 2, ruled B);
  // the first Show players shows the town with it.
  const place = world.tables.places.find((p) => p.name === 'Quay Gate')!;
  world.tables.place_pieces.push({ id: `piece-${place.id}`, campaign_id: place.campaign_id, place_id: place.id, kind: 'description', body: 'Mud streets and a lantern-lit quay.', position: 0, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
  // Marked Safe in the stand-in (the place card's row went, m8b-0 delivery 5; the town still reads it).
  await world.db.from('places').update({ safety: 'safe', version: Number(place.version) }).eq('id', String(place.id));
  await screen.findByRole('heading', { name: 'Places in town' });
  for (const name of ['The Tinker’s Stall', 'The Pelt Buyer', 'The Lantern Rest']) {
    // Piece F: the eye is a switch on the GM's place card (TW1b).
    // The eye opens in place, with no toast (page 92 part 2, 92-6); the first one shows the town too, with its toast.
    await user.click(screen.getByRole('switch', { name: `Shown to players: ${name}` }));
    await waitFor(() => expect(screen.getByRole('switch', { name: `Shown to players: ${name}` }).getAttribute('aria-checked')).toBe('true'));
    if (name === 'The Tinker’s Stall') await screen.findByText(`Shown: Quay Gate and ${name}`);
  }
  cleanup();
}

async function playerTown(person: string) {
  cleanup();
  const user = await openAs(person);
  await openTab(user, 'Scene');
  await screen.findByRole('region', { name: 'In Quay Gate: Wren' });
  return user;
}

const actions = () => within(screen.getByRole('region', { name: 'In Quay Gate: Wren' }));
const waiting = async () => within(await screen.findByRole('region', { name: 'Waiting for you' }));
const events = (type: string) => world.tables.events.filter((e) => e.type === type);

async function pick(user: User, dialog: string, row: string) {
  await user.click(within(screen.getByRole('dialog', { name: dialog })).getByRole('radio', { name: new RegExp(row) }));
}

describe('town requests (M5b step 6e)', () => {
  // Purpose: an Ask for the GM flips In stock reaches the player with the pack price, and Buy it puts it in the pack as bought.
  it('buys a lantern: the GM flips it In stock and the player buys it', async () => {
    const { gm, sam, wren } = table();
    await townReady(gm);
    let player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'lantern');
    await pick(player, 'Ask for…', 'Hooded lantern');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');

    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    expect(list.getByText('Wren asks for: Hooded lantern')).toBeTruthy();
    expect(list.getByText('At The Tinker’s Stall.')).toBeTruthy();
    // TC13 piece B: the toggle answers; no Hit or Miss first.
    expect(list.queryByRole('button', { name: 'Hit' })).toBeNull();
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await screen.findByText('Wren: Hooded lantern, 4 gp');

    player = await playerTown(sam);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('In stock: Hooded lantern')).toBeTruthy();
    expect(within(answer).getByText('4 gp. At The Tinker’s Stall.')).toBeTruthy();
    await player.click(within(answer).getByRole('button', { name: 'Buy it' }));
    await screen.findByText('Wren bought Hooded lantern. Its cost, 4 gp, is not spent yet.');
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.actor_id === wren && l.name === 'Hooded lantern')).toMatchObject({ how_got: 'bought', cost: '4 gp' }));
    // One reply, one log line: the answer and the new line share the request.
    expect(new Set(events('request.reply').map((e) => e.request_id)).size).toBe(1);
  });

  /** Wren's player asks for a lantern, the GM says In stock, the player taps Buy it: its toast is showing. */
  async function boughtLantern() {
    const { gm, sam, wren } = table();
    await townReady(gm);
    let player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'lantern');
    await pick(player, 'Ask for…', 'Hooded lantern');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');
    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await screen.findByText('Wren: Hooded lantern, 4 gp');
    player = await playerTown(sam);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    await player.click(within(answer).getByRole('button', { name: 'Buy it' }));
    await screen.findByText('Wren bought Hooded lantern. Its cost, 4 gp, is not spent yet.');
    const lantern = () => world.tables.inventory_lines.find((l) => l.actor_id === wren && l.name === 'Hooded lantern');
    await waitFor(() => expect(lantern()).toBeTruthy());
    return { player, lantern };
  }

  // Purpose: the buyer's Undo on the Buy it toast takes the untouched bought item out of the pack, and the log keeps a full copy of it (bu-1).
  it("the buyer's Undo takes the untouched bought lantern back out, the log keeps a copy", async () => {
    const { player, lantern } = await boughtLantern();
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(lantern()).toBeUndefined());
    const kept = world.tables.events.find((e) => e.target_table === 'inventory_lines' && e.type === 'request.undoBuy' && e.after === null);
    expect(kept?.before).toMatchObject({ name: 'Hooded lantern', how_got: 'bought', cost: '4 gp' });
    expect(kept?.reverts_event_id).toBeTruthy();
  });

  // Purpose: once the bought item has been touched (here its version moved on), Undo is refused in plain words and the item stays (bu-2).
  it('Undo of a purchase is refused once the item was touched, and the lantern stays', async () => {
    const { player, lantern } = await boughtLantern();
    lantern()!.version = Number(lantern()!.version) + 1;
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText(/That's changed since: the Hooded lantern was used or moved/);
    expect(lantern()).toBeTruthy();
  });

  // Purpose: uses that leave the version alone (a light lit from the line, something put in it) also count as touched; the lantern stays.
  it('Undo of a purchase is refused when a light burns from the lantern or something is inside it', async () => {
    const { player, lantern } = await boughtLantern();
    const line = lantern()!;
    world.tables.character_lights.push({ id: 'light-1', actor_id: line.actor_id, campaign_id: line.campaign_id, line_id: line.id, name: 'Lantern' });
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText(/That's changed since: the Hooded lantern was used or moved/);
    expect(lantern()).toBeTruthy();
  });

  // Purpose: a logged change to the line's hidden charges leaves its version at 1 but still counts as touched (bu-2b).
  it("Undo of a purchase is refused when the GM's hidden charges were set on the line (version still 1)", async () => {
    const { player, lantern } = await boughtLantern();
    world.tables.events.push({ id: 'event-secret', seq: 9_999_999, campaign_id: lantern()!.campaign_id, target_table: 'inventory_line_secrets', target_id: lantern()!.id, before: null, after: { charges_total: 3 } });
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText(/That's changed since: the Hooded lantern was used or moved/);
    expect(lantern()).toBeTruthy();
  });

  it('Undo of a purchase is refused when something was put inside the bought item', async () => {
    const { player, lantern } = await boughtLantern();
    const line = lantern()!;
    world.tables.inventory_lines.push({ ...line, id: 'line-inside', name: 'Flint', container_line_id: line.id, version: 1 });
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText(/That's changed since: the Hooded lantern was used or moved/);
    expect(lantern()).toBeTruthy();
  });

  // Purpose: a purchase with no request id on its reply (an untagged one) has nothing the Undo can safely match: refused, plain words.
  it('Undo is refused in plain words when the reply carries no request id', async () => {
    const { player, lantern } = await boughtLantern();
    for (const e of world.tables.events) if (e.target_table === 'requests') e.request_id = null;
    await player.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText("There's no purchase to undo.");
    expect(lantern()).toBeTruthy();
  });

  // Purpose: a sent request brings no toast (page 92 part 2, 92-T; story 66): the player's "Sent to the GM" card shows
  // it, and its Cancel takes it back, so the GM has nothing waiting. (The log's Undo of request.send is the row case
  // "a player sends the GM a request" in src/testing/answeredRows/requestsEncountersChecks.ts.)
  it('a sent request has no toast; the "Sent to the GM" card shows it and its Cancel takes it back', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Sell' }));
    await pick(player, 'Sell…', 'Otter pelt');
    await pick(player, 'Sell…', 'The Pelt Buyer');
    await player.click(within(screen.getByRole('dialog', { name: 'Sell…' })).getByRole('button', { name: 'Send to the GM' }));
    const card = await screen.findByRole('article', { name: 'Sent to the GM' });
    expect(document.querySelector('.toast')).toBeNull();
    const sent = world.tables.requests.find((r) => r.kind === 'sell')!;
    await player.click(within(card).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(world.tables.requests.find((r) => r.id === sent.id)?.status).toBe('withdrawn'));
    expect(world.tables.requests.filter((r) => r.status === 'waiting' && !r.undone)).toEqual([]);
  });

  // Purpose: a Sell offer the player declines changes nothing; the GM's offer starts from the pack's sale rule.
  it('sells a pelt: the GM offers the suggested price, the player declines, the pelt stays', async () => {
    const { gm, sam, wren } = table();
    await townReady(gm);
    let player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Sell' }));
    await pick(player, 'Sell…', 'Otter pelt');
    await pick(player, 'Sell…', 'The Pelt Buyer');
    await player.click(within(screen.getByRole('dialog', { name: 'Sell…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');

    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    expect(list.getByText('Wren wants to sell Otter pelt to The Pelt Buyer')).toBeTruthy();
    expect(list.getByText("The pack's rule suggests 2 gp (40% of the price).")).toBeTruthy();
    expect((list.getByRole('textbox', { name: 'Your offer, in words' }) as HTMLInputElement).value).toBe('2 gp');
    await user.click(list.getByRole('button', { name: 'Offer' }));
    await screen.findByText('Offered Wren 2 gp');

    player = await playerTown(sam);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('Offers 2 gp')).toBeTruthy();
    await player.click(within(answer).getByRole('button', { name: 'Decline' }));
    await screen.findByText('Declined the offer');
    expect(world.tables.inventory_lines.filter((l) => l.actor_id === wren).map((l) => l.name)).toEqual(['Otter pelt']);
  });

  // Purpose: a lodging pick logs its cost, at once (no GM); the overnight card arrives once per morning with it.
  // "Where you stay" is off the screen from town-rest K2 (l5b-4, finding 10), so the stay is chosen through its command,
  // as the pop-up's Stay here sends it; the command and the morning card are as built.
  it('stays at the inn; next morning the overnight card says so, once', async () => {
    const { gm, sam, campaign, wren } = table();
    await townReady(gm);
    // Night falls (22:30).
    const night = 22 * 3600 + 1800;
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = night;
    await playerTown(sam);
    const stay = { listed: true, key: 'lodging:the lantern rest', name: 'The Lantern Rest', rate: '2 sp a night', at: night, town: 'Quay Gate' };
    const chosen = await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, chooseStay, { character: { id: wren, campaignId: campaign, ownerUserId: sam }, stay });
    expect(chosen.ok).toBe(true);
    expect(events('town.stay')).toHaveLength(1);
    expect(events('town.stay')[0]!.after).toMatchObject({ cost_text: '2 sp a night', status: 'answered' });
    expect(world.tables.requests.filter((r) => r.status === 'waiting')).toEqual([]);
    expect(screen.queryByRole('article', { name: 'Overnight' })).toBeNull();

    // The GM moves on to the morning.
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 30 * 3600;
    const next = await playerTown(sam);
    const card = await screen.findByRole('article', { name: 'Overnight' });
    expect(within(card).getByText('Morning in Quay Gate')).toBeTruthy();
    expect(within(card).getByText('Last night: The Lantern Rest, 2 sp a night')).toBeTruthy();
    await next.click(within(card).getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Overnight' })).toBeNull());
    await playerTown(sam);
    expect(screen.queryByRole('article', { name: 'Overnight' })).toBeNull();
  });

  // Purpose: a town activity reaches the GM with its rule and cost; the GM's answer comes back with their words.
  it('sends a town activity to the GM, who narrates', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    let player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Things to do' }));
    await pick(player, 'Things to do', 'Hear the gossip');
    expect(within(screen.getByRole('dialog', { name: 'Things to do' })).getByText('A rumour, at the GM’s choice')).toBeTruthy();
    await player.click(within(screen.getByRole('dialog', { name: 'Things to do' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');

    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    expect(list.getByText('Wren: Hear the gossip, a part of the day')).toBeTruthy();
    await user.type(list.getByRole('textbox', { name: 'A note for them' }), 'The miller owes the abbey money.');
    await user.click(list.getByRole('button', { name: 'Yes' }));
    await screen.findByText('Yes to Wren');

    player = await playerTown(sam);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('The miller owes the abbey money.')).toBeTruthy();
    void player;
  });
});

// Ask for through the at-once answer (TC13 piece A; docs/specs/town-ask-buy.md, "Piece A: Ask for"; tn-7, tn-8,
// sb5-6), on the stand-in database. Purposes, in plain words:
//   * an ask for a thing the day's stock has in is answered at once: the player's answer card shows "In stock" with its
//     price on the same screen, no toast and no Undo, the GM gets no card, and the log has the player's one line;
//   * an ask for a thing the day's stock has out is answered at once, "Not here", likewise with no toast;
//   * the day sent is the campaign day as the clock counts it, not day 1;
//   * an ask that waits has no toast (page 92 part 2); its "Sent to the GM" card's Cancel withdraws that ask only,
//     never an earlier request of the player's;
//   * Something not listed goes the same way and waits for the GM;
//   * a failed Ask for sends nothing: no request, no log line, its words in the pop-up from its button, the dialog
//     still open.
describe('Ask for answered at once (TC13 piece A)', () => {
  /** The GM's answer for the lantern at the stall on a day (replacing the "?" the fixture puts on day 1). */
  function lanternStock(campaign: string, answer: 'in' | 'out' | 'undecided', day = 1) {
    world.tables.shop_stock = world.tables.shop_stock.filter((r) => r.id !== 'stock-lantern-day1');
    world.tables.shop_stock.push({ id: `stock-lantern-day${day}`, campaign_id: campaign, service_id: 'buy-gear', item_id: 'hooded-lantern', day, answer, undone: false, created_by: null, created_at: '2026-10-18T12:00:00Z', updated_at: '2026-10-18T12:00:00Z' });
  }

  async function askForLantern(player: User) {
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'lantern');
    await pick(player, 'Ask for…', 'Hooded lantern');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
  }

  /** The GM opens Players: nothing of Wren's waits there. */
  async function gmHasNoCard(gm: string) {
    cleanup();
    await openAs(gm, 'Players');
    await screen.findByRole('heading', { name: 'Players and characters' });
    await screen.findAllByText(/Wren/);
    expect(screen.queryByText(/Wren asks for/)).toBeNull();
    expect(world.tables.requests.filter((r) => r.status === 'waiting')).toEqual([]);
  }

  // Purpose: a thing the day's stock has in is answered at once; the answer card is the news (no toast, no Undo), the GM gets no card, and the log has the player's line.
  it('a lantern in stock today: the answer shows at once, with no toast and no GM card', async () => {
    const { gm, sam, campaign } = table();
    lanternStock(campaign, 'in');
    await townReady(gm);
    const player = await playerTown(sam);
    await askForLantern(player);
    // The same screen, no reopening: the priced answer arrives where the player is.
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('In stock: Hooded lantern')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Ask for…' })).toBeNull();
    expect(screen.queryByText('Sent to the GM')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(events('request.send')).toHaveLength(0);
    expect(events('town.askFor')).toHaveLength(1);
    expect(events('town.askFor')[0]!.after).toMatchObject({ status: 'answered', answer: { kind: 'buy', result: 'inStock', price: '4 gp' } });
    await gmHasNoCard(gm);
  });

  // Purpose: a thing the day's stock has out is answered at once, Not here, with no toast and no GM card.
  it('a lantern out of stock today: Not here at once', async () => {
    const { gm, sam, campaign } = table();
    lanternStock(campaign, 'out');
    await townReady(gm);
    const player = await playerTown(sam);
    await askForLantern(player);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('Not here')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(events('town.askFor')[0]!.after).toMatchObject({ status: 'answered', answer: { result: 'notHere' } });
    await gmHasNoCard(gm);
  });

  // Purpose: the day sent is the campaign day as the clock counts it (readClock's day), so a stock set for day 3 answers an ask made on day 3.
  it('sends the campaign day: stock set for day 3 answers an ask on day 3', async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    lanternStock(campaign, 'in', 3);
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 2 * 24 * 3600 + 6 * 3600;
    const player = await playerTown(sam);
    await askForLantern(player);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('In stock: Hooded lantern')).toBeTruthy();
  });

  // Purpose: an ask that waits has no toast (92-T, story 66); its "Sent to the GM" card's Cancel withdraws that ask, and
  // an earlier request of the player's stays.
  it('an ask that waits: no toast; its "Sent to the GM" card Cancel withdraws that ask only', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    // An earlier request: a pelt offered to the buyer.
    await player.click(actions().getByRole('button', { name: 'Sell' }));
    await pick(player, 'Sell…', 'Otter pelt');
    await pick(player, 'Sell…', 'The Pelt Buyer');
    await player.click(within(screen.getByRole('dialog', { name: 'Sell…' })).getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(world.tables.requests.filter((r) => r.kind === 'sell')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sell…' })).toBeNull());
    await askForLantern(player);
    await waitFor(() => expect(events('town.askFor')).toHaveLength(1));
    expect(events('town.askFor')[0]!.after).toMatchObject({ status: 'waiting', kind: 'buy' });
    const card = await waitFor(() => {
      const found = screen.getAllByRole('article', { name: 'Sent to the GM' }).filter((a) => a.textContent?.includes('Hooded lantern'));
      expect(found).toHaveLength(1);
      return found[0] as HTMLElement;
    });
    expect(document.querySelector('.toast')).toBeNull();
    await player.click(within(card).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(world.tables.requests.find((r) => r.kind === 'buy')!.status).toBe('withdrawn'));
    expect(world.tables.requests.find((r) => r.kind === 'sell')!.status).toBe('waiting');
  });

  // Purpose: Something not listed goes through the same command and waits for the GM, who sees it in Waiting for you.
  it('Something not listed goes through town.askFor and waits for the GM', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await pick(player, 'Ask for…', 'Something not listed');
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: "What you're after" }), 'A brass bell');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await waitFor(() => expect(events('town.askFor')).toHaveLength(1));
    expect(events('town.askFor')[0]!.after).toMatchObject({ status: 'waiting', prompt: { itemId: null, item: 'A brass bell' } });
    expect(events('request.send')).toHaveLength(0);
    cleanup();
    await openAs(gm, 'Players');
    expect((await waiting()).getByText('Wren asks for: A brass bell')).toBeTruthy();
  });

  // Purpose: a failed Ask for sends nothing: no request, no log line, its words in the pop-up from Send to the GM (the
  // button still stands: page 92 part 2, 92-8), no toast, and the dialog stays open to try again.
  it('a failed Ask for sends nothing, says why from its button and keeps the dialog', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    const before = { events: world.tables.events.length, requests: world.tables.requests.length };
    const real = world.db.rpc.bind(world.db);
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'ask_for_thing' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await askForLantern(player);
    const tip = await waitFor(() => {
      const found = document.querySelector('.button-tip');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(within(tip).getByRole('status').textContent).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Ask for…' })).toBeTruthy();
    expect({ events: world.tables.events.length, requests: world.tables.requests.length }).toEqual(before);
    spy.mockRestore();
  });
});

// The GM's ask card with the toggle (TC13 piece B; docs/specs/town-ask-buy.md, "Piece B: the GM's ask card"; ap-14,
// tn-4, tn-7, sb5-1 to sb5-4; frames TW8g and TW4c), on the stand-in database. Purposes, in plain words:
//   * the card shows "<who> asks for: <thing>", the place and the thing's chance as the stock table writes it, then
//     Price, "Stocked?" and the toggle on "?"; no Hit, no Miss, no note, and no accent;
//   * a flip right answers "In stock" at the pack's price and sets the day's stock in, so a second ask that day is
//     answered at once with no card; a flip left answers "Not here" and sets it out, likewise;
//   * Something not listed flipped right opens Price (no price to say), and Send price answers with no stock line;
//   * Price shows the pack's price, refuses an empty price in words, and Send price answers with the GM's price and
//     writes no stock line;
//   * Undo after a flip puts the request back on "?" and the stock back to undecided; refused in plain words once the
//     player has replied;
//   * a failed flip leaves the card on "?" with an error toast; a retry after a failed answer answers, and its Undo
//     still takes the stock back;
//   * two asks for the same thing: each card answers its own asker, the other stays on "?";
//   * a player's flip (stock.set) and a player's Send price (request.answer) are refused.
describe("the GM's ask card with the toggle (TC13 piece B)", () => {
  /** A coil of rope at the stall, with a chance of 4-in-6: on "?" each day until the GM answers. */
  function rope() {
    world.tables.library_entries.push({ id: 'entry-rope', pack_id: 'pack-quay', kind: 'item', pack_entry_id: 'coil-of-rope', name: 'Coil of rope', data: { id: 'coil-of-rope', name: 'Coil of rope', category: 'gear', value: { sp: 1 }, weightCoin: 10, availability: { chance: '4-in-6' } } });
  }

  async function askFor(player: User, find: string, thing: string) {
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), find);
    await pick(player, 'Ask for…', thing);
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
  }

  /** Wren's player asks for the rope (it waits), then the GM opens Players. */
  async function ropeAsked() {
    const { gm, sam, campaign, wren } = table();
    rope();
    await townReady(gm);
    const player = await playerTown(sam);
    await askFor(player, 'rope', 'Coil of rope');
    await screen.findAllByText('Sent to the GM');
    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    await list.findByText('Wren asks for: Coil of rope');
    return { gm, sam, campaign, wren, user, list };
  }

  const ropeStock = () => world.tables.shop_stock.filter((r) => r.item_id === 'coil-of-rope' && !r.undone);
  const ropeRequests = () => world.tables.requests.filter((r) => r.kind === 'buy' && (r.prompt as { itemId?: string }).itemId === 'coil-of-rope');

  // Purpose: the card is TW8g's: the heading, the place with the die's glyph and "4-in-6", Price, "Stocked?" and the toggle on "?"; no Hit, Miss, note or accent.
  it('shows the ask as TW8g draws it, the toggle on "?"', async () => {
    const { list } = await ropeAsked();
    const card = list.getByText('Wren asks for: Coil of rope').closest('li')!;
    expect(within(card).getByText(/^At The Tinker’s Stall\./)).toBeTruthy();
    expect(within(card).getByText('4-in-6')).toBeTruthy();
    expect(card.querySelector('.die-glyph[data-die="6"]')).not.toBeNull();
    expect(within(card).getByRole('button', { name: 'Price' })).toBeTruthy();
    expect(within(card).getByText('Stocked?')).toBeTruthy();
    expect(within(card).getByRole('radiogroup', { name: 'Coil of rope, stocked today: not decided' })).toBeTruthy();
    for (const gone of ['Hit', 'Miss', 'In stock', 'Not here']) expect(within(card).queryByRole('button', { name: gone })).toBeNull();
    expect(within(card).queryByRole('textbox')).toBeNull();
    expect(card.querySelector('.button-primary')).toBeNull();
    // The card's mark is the bag (the Pack's sack), not the note.
    expect(list.getByText('Wren asks for: Coil of rope').closest('.waiting-open')?.querySelector('.waiting-open__mark svg')?.innerHTML).toBe(renderToStaticMarkup(<Icon name="sack" size={28} />).replace(/^<svg[^>]*>|<\/svg>$/g, ''));
  });

  // Purpose: a thing with no chance shows its place only, never an empty chance.
  it('a thing with no chance shows its place only', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    await askFor(player, 'lantern', 'Hooded lantern');
    await screen.findAllByText('Sent to the GM');
    cleanup();
    await openAs(gm, 'Players');
    const card = (await waiting()).getByText('Wren asks for: Hooded lantern').closest('li')!;
    expect(within(card).getByText('At The Tinker’s Stall.').textContent).toBe('At The Tinker’s Stall.');
    expect(card.querySelector('.die-glyph')).toBeNull();
  });

  // Purpose: a flip right answers In stock at the pack's price and sets the day's stock in, stock first; a second ask that day is answered at once with no card.
  it('a flip right answers In stock and sets the stock in; the next ask is answered at once', async () => {
    const { sam, user, list } = await ropeAsked();
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await screen.findByText('Wren: Coil of rope, 1 sp');
    expect(ropeStock()).toMatchObject([{ service_id: 'buy-gear', day: 1, answer: 'in' }]);
    expect(ropeRequests()[0]).toMatchObject({ status: 'answered', answer: { kind: 'buy', result: 'inStock', price: '1 sp', note: '' } });
    const order = world.tables.events.filter((e) => e.type === 'stock.set' || e.type === 'request.answer').map((e) => e.type);
    expect(order).toEqual(['stock.set', 'request.answer']);
    await waitFor(() => expect(screen.queryByText('Wren asks for: Coil of rope')).toBeNull());

    const player = await playerTown(sam);
    await askFor(player, 'rope', 'Coil of rope');
    await waitFor(() => expect(ropeRequests()).toHaveLength(2));
    expect(ropeRequests()[1]).toMatchObject({ status: 'answered', answer: { result: 'inStock', price: '1 sp' } });
  });

  // Purpose: a flip left answers Not here and sets the stock out; a second ask that day is answered Not here at once.
  it('a flip left answers Not here and sets the stock out; the next ask is Not here at once', async () => {
    const { sam, user, list } = await ropeAsked();
    await user.click(list.getByRole('radio', { name: 'Not in stock' }));
    await screen.findByText('Not here: told Wren');
    expect(ropeStock()).toMatchObject([{ answer: 'out' }]);
    expect(ropeRequests()[0]).toMatchObject({ status: 'answered', answer: { result: 'notHere', price: '' } });
    const player = await playerTown(sam);
    await askFor(player, 'rope', 'Coil of rope');
    await waitFor(() => expect(ropeRequests()).toHaveLength(2));
    expect(ropeRequests()[1]).toMatchObject({ status: 'answered', answer: { result: 'notHere' } });
  });

  // Purpose: Something not listed has no price to say: a flip right opens Price (sb5-1), and Send price answers In stock with the GM's price and writes no stock line.
  it('Something not listed flipped right opens Price; Send price answers with no stock line', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await pick(player, 'Ask for…', 'Something not listed');
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: "What you're after" }), 'A brass bell');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');
    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    await user.click(await list.findByRole('radio', { name: 'In stock' }));
    const pop = await screen.findByRole('dialog', { name: 'Wren asks for: A brass bell' });
    expect(within(pop).queryByText(/The pack's price/)).toBeNull();
    await user.type(within(pop).getByRole('textbox', { name: 'Your price, in words' }), '3 sp');
    await user.click(within(pop).getByRole('button', { name: 'Send price' }));
    await screen.findByText('Wren: A brass bell, 3 sp');
    expect(world.tables.requests.find((r) => r.kind === 'buy')).toMatchObject({ status: 'answered', answer: { result: 'inStock', price: '3 sp' } });
    expect(events('stock.set')).toHaveLength(0);
    expect(world.tables.shop_stock.filter((r) => r.id !== 'stock-lantern-day1')).toEqual([]);
  });

  // Purpose: Price shows the pack's price; Send price empty asks for the price beside the field; Send price answers with the GM's price and writes no stock line.
  it('Price opens the pop-up; an empty price is refused in words; Send price writes no stock', async () => {
    const { user, list } = await ropeAsked();
    await user.click(list.getByRole('button', { name: 'Price' }));
    const pop = await screen.findByRole('dialog', { name: 'Wren asks for: Coil of rope' });
    expect(within(pop).getByText("The pack's price: 1 sp")).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Send price' }));
    expect(within(pop).getByRole('alert').textContent).toBe('Type the price, such as "12 gp".');
    expect(ropeRequests()[0]!.status).toBe('waiting');
    await user.type(within(pop).getByRole('textbox', { name: 'Your price, in words' }), '2 sp');
    await user.click(within(pop).getByRole('button', { name: 'Send price' }));
    await screen.findByText('Wren: Coil of rope, 2 sp');
    expect(ropeRequests()[0]).toMatchObject({ status: 'answered', answer: { result: 'price', price: '2 sp' } });
    expect(ropeStock()).toEqual([]);
    expect(screen.queryByRole('dialog', { name: 'Wren asks for: Coil of rope' })).toBeNull();
  });

  // Purpose (ticket #619, pp-3; Francis's ⚑ 3, "Own copy"): an ask for a thing that starts unidentified (a cursed
  // ring) is stored with no price, yet the GM's Price still says the pack's price, read from his own copy of the
  // setting; a flip right asks him for the price first and sends nothing on its own.
  it('a cursed ring: the ask holds no price; Price says the pack’s price from the GM’s own copy', async () => {
    const { gm, sam, campaign, wren } = table();
    world.tables.library_entries.push({ id: 'entry-grey-ring', pack_id: 'pack-quay', kind: 'item', pack_entry_id: 'grey-ring', name: 'Ring of Still Water', data: { id: 'grey-ring', name: 'Ring of Still Water', appearsAs: 'Grey ring', category: 'gear', cursed: true, value: { sp: 9 }, weightCoin: 1, availability: { chance: '3-in-6' } } });
    await townReady(gm);
    world.signInAs(sam);
    const asked = await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, askForCommand, {
      character: { id: wren, campaignId: campaign, ownerUserId: sam },
      text: 'Grey ring, The Tinker’s Stall',
      day: 1,
      prompt: { serviceId: 'buy-gear', shop: 'The Tinker’s Stall', itemId: 'grey-ring', item: 'Grey ring', price: '9 sp' },
    });
    expect(asked.ok).toBe(true);
    const ring = () => world.tables.requests.find((r) => r.kind === 'buy' && (r.prompt as { itemId?: string }).itemId === 'grey-ring')!;
    expect(ring()).toMatchObject({ status: 'waiting', prompt: { price: '' } });
    const user = await openAs(gm, 'Players');
    const card = (await (await waiting()).findByText('Wren asks for: Grey ring')).closest('li')!;
    await within(card).findByText('3-in-6');
    await user.click(within(card).getByRole('radio', { name: 'In stock' }));
    const pop = await screen.findByRole('dialog', { name: 'Wren asks for: Grey ring' });
    expect(within(pop).getByText("The pack's price: 9 sp")).toBeTruthy();
    expect(ring()).toMatchObject({ status: 'waiting', answer: null });
  });

  // Purpose: the flip's Undo takes back the answer and the stock line, newest first: the request waits again on "?" and
  // the stock reads undecided; the card shows it, so no "Put back" toast after (table 92-T).
  it('Undo after a flip puts the request back and the stock undecided, with no toast after', async () => {
    const { user, list } = await ropeAsked();
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    const toast = (await screen.findByText('Wren: Coil of rope, 1 sp')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ropeRequests()[0]!.status).toBe('waiting'));
    expect(screen.queryByText('Put Wren’s request back')).toBeNull();
    expect(ropeStock()).toEqual([]);
    const card = (await (await waiting()).findByText('Wren asks for: Coil of rope')).closest('li')!;
    expect(within(card).getByRole('radiogroup', { name: 'Coil of rope, stocked today: not decided' })).toBeTruthy();
  });

  // Purpose: once the player has replied, the GM's Undo is refused in plain words, and both the answer and the stock stay.
  it("Undo after the player bought is refused in plain words", async () => {
    const { gm, sam, campaign, user, list } = await ropeAsked();
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    const toast = (await screen.findByText('Wren: Coil of rope, 1 sp')).closest('.toast') as HTMLElement;
    // The player replies meanwhile, Buy it (the reply, through the player's own command).
    const { runCommand } = await import('../core/commands.ts');
    const { replyRequest } = await import('../modules/requests/townRequests.ts');
    const { loadRequests } = await import('../modules/requests/requests.ts');
    const { registry } = await import('./services.ts');
    world.signInAs(sam);
    const asked = (await loadRequests(world.db, campaign))!.find((r) => r.kind === 'buy')!;
    expect((await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, replyRequest, { request: asked, accept: true })).ok).toBe(true);
    world.signInAs(gm);
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await screen.findByText("That's changed since. Undo the later change first.");
    expect(ropeRequests()[0]).toMatchObject({ status: 'answered', reply: 'accept' });
    expect(ropeStock()).toMatchObject([{ answer: 'in' }]);
  });

  // Purpose (table 92-T): a failed stock write sends nothing and leaves the card on "?", the error in the pop-up from the
  // tapped switch (still on screen), not a toast.
  it('a failed flip leaves the card on "?" with the error in the pop-up from the switch and sends nothing', async () => {
    const { user, list } = await ropeAsked();
    const real = world.db.rpc.bind(world.db);
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'set_shop_stock' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await waitFor(() => expect(document.querySelector('.button-tip')).not.toBeNull());
    expect(document.querySelector('.toast')).toBeNull();
    expect(ropeRequests()[0]!.status).toBe('waiting');
    expect(events('request.answer')).toHaveLength(0);
    expect(list.getByRole('radiogroup', { name: 'Coil of rope, stocked today: not decided' })).toBeTruthy();
    spy.mockRestore();
  });

  // Purpose (table 92-T): a failed answer after a good stock write leaves the card on "?", the error in the pop-up from
  // the switch; once that closes, a second flip answers, and its Undo takes back the stock line the first wrote.
  it('a failed answer keeps the card; the retry answers and its Undo takes the stock back too', async () => {
    const { user, list } = await ropeAsked();
    const real = world.db.rpc.bind(world.db);
    let fail = true;
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'answer_request' && fail ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await waitFor(() => expect(document.querySelector('.button-tip')).not.toBeNull());
    expect(ropeStock()).toMatchObject([{ answer: 'in' }]);
    expect(ropeRequests()[0]!.status).toBe('waiting');
    fail = false;
    await closeTip(user);
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    const toast = (await screen.findByText('Wren: Coil of rope, 1 sp')).closest('.toast') as HTMLElement;
    expect(events('stock.set')).toHaveLength(1);
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ropeStock()).toEqual([]));
    spy.mockRestore();
  });

  // Purpose: a retry the other way: a flip right writes the stock in and its answer fails (the error in the pop-up from
  // the switch, table 92-T); a flip left writes it out and answers; Undo takes back the answer and both stock lines,
  // newest first, so the stock reads undecided again, never "in".
  it('a failed answer, then a retry the other way: Undo takes back both stock lines', async () => {
    const { user, list } = await ropeAsked();
    const real = world.db.rpc.bind(world.db);
    let fail = true;
    const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: Record<string, unknown>) =>
      name === 'answer_request' && fail ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name as never, args as never)) as never);
    await user.click(list.getByRole('radio', { name: 'In stock' }));
    await waitFor(() => expect(document.querySelector('.button-tip')).not.toBeNull());
    expect(ropeStock()).toMatchObject([{ answer: 'in' }]);
    fail = false;
    await closeTip(user);
    await user.click(list.getByRole('radio', { name: 'Not in stock' }));
    const toast = (await screen.findByText('Not here: told Wren')).closest('.toast') as HTMLElement;
    expect(events('stock.set')).toHaveLength(2);
    expect(ropeStock()).toMatchObject([{ answer: 'out' }]);
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ropeStock()).toEqual([]));
    expect(ropeRequests()[0]!.status).toBe('waiting');
    spy.mockRestore();
  });

  // Purpose: two asks for the same thing: the flip answers its own asker only; the other card stays on "?" (sb5-4).
  it('two asks for the rope: each card answers its own asker', async () => {
    const { gm, sam } = table();
    rope();
    await townReady(gm);
    const player = await playerTown(sam);
    await askFor(player, 'rope', 'Coil of rope');
    await screen.findAllByText('Sent to the GM');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ask for…' })).toBeNull());
    await askFor(player, 'rope', 'Coil of rope');
    await waitFor(() => expect(ropeRequests()).toHaveLength(2));
    cleanup();
    const user = await openAs(gm, 'Players');
    const list = await waiting();
    await user.click((await list.findAllByRole('radio', { name: 'In stock' }))[0]!);
    await screen.findByText('Wren: Coil of rope, 1 sp');
    await waitFor(() => expect(ropeRequests().map((r) => r.status).sort()).toEqual(['answered', 'waiting']));
    expect(await list.findByRole('radiogroup', { name: 'Coil of rope, stocked today: not decided' })).toBeTruthy();
  });

  // Purpose: only the GM answers: a player's flip (stock.set) and a player's Send price (request.answer) are refused.
  it("a player's flip and a player's Send price are refused", async () => {
    const { runCommand } = await import('../core/commands.ts');
    const { setStock } = await import('../modules/requests/shopStock.ts');
    const { answerRequest, loadRequests } = await import('../modules/requests/requests.ts');
    const { registry } = await import('./services.ts');
    const { sam, campaign } = await ropeAsked();
    cleanup();
    world.signInAs(sam);
    const asPlayer = { id: sam, roles: { [campaign]: 'player' as const } };
    const flip = await runCommand(registry, world.db, asPlayer, setStock, { campaignId: campaign, serviceId: 'buy-gear', itemId: 'coil-of-rope', day: 1, answer: 'in' });
    expect(flip.ok).toBe(false);
    const request = (await loadRequests(world.db, campaign))!.find((r) => r.kind === 'buy')!;
    const priced = await runCommand(registry, world.db, asPlayer, answerRequest, { request, answer: { kind: 'buy', result: 'price', price: '1 sp', note: '' } });
    expect(priced.ok).toBe(false);
    expect(ropeStock()).toEqual([]);
    expect(ropeRequests()[0]!.status).toBe('waiting');
  });
});

// TC13 piece C (docs/specs/town-ask-buy.md, "Piece C: Buy it's toast"; tn-1, ap-7, bu-1, p45-21, sb5-5, sb5-7; frames
// TW4a and PK10b). Purposes, in plain words:
//   The player's In stock answer is TW4a step 3's card: "For you", "In stock: <thing>", the price and the place, Buy it
//   and Leave it. Buy it puts the thing in the pack as bought and takes no coin; its toast is the Pack's purchase toast,
//   in the word "bought": "Wren bought Coil of rope. Its cost, 1 heron, is not spent yet.", with "Spend 1 heron" and
//   Undo. Spend opens the purse's Spend sheet over the Scene with the amount and What for filled in, and the coin goes
//   only on its own Spend, as a line of its own. No Spend for a price the coins can't read, or 0; 999 reads whole. The
//   buyer's Undo takes the untouched thing out and leaves a spend made from the toast. Nobody else may buy, leave,
//   undo or spend for Wren. Buy it is the player's own act: no find card, no "New" tag, no count on the Pack.
describe("Buy it's toast (TC13 piece C)", () => {
  /** The table, its coin herons (1 heron, 2 herons), a coil of rope at a heron, and Wren's purse of 1,000 herons. */
  async function heronTable() {
    const made = table();
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-quay-rules')!;
    (rules.data as Record<string, unknown>).currency = [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 1 }];
    world.tables.library_entries.push({ id: 'entry-rope', pack_id: 'pack-quay', kind: 'item', pack_entry_id: 'coil-of-rope', name: 'Coil of rope', data: { id: 'coil-of-rope', name: 'Coil of rope', category: 'gear', value: { heron: 1 }, weightCoin: 10, availability: { chance: '4-in-6' } } });
    world.signInAs(made.gm);
    await world.db.from('purses' as never).select('*');
    world.tables.purses.find((p) => p.actor_id === made.wren)!.coins = { heron: 1000 };
    return made;
  }

  /** An answer waiting for Wren's reply: the GM's "In stock" (or own price) for a thing at the stall. */
  function answered(campaign: string, sam: string, wren: string, { id = 'req-rope', item = 'Coil of rope', itemId = 'coil-of-rope' as string | null, price = '1 heron', result = 'inStock' } = {}) {
    world.tables.requests.push({
      id, campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
      text: `${item}, The Tinker’s Stall`, cost_text: '', prompt: { serviceId: 'buy-gear', shop: 'The Tinker’s Stall', itemId, item, price }, entry: null, status: 'answered',
      answer_kind: 'hitMissChoice', answer: { kind: 'buy', result, price, note: '' }, answered_at: '2026-11-21T10:05:00Z', reply: null,
      created_at: '2026-11-21T10:00:00Z', version: 1, undone: false,
    } as never);
  }

  /** Wren's player on the Scene, with the answer card showing. */
  async function sceneOf(person: string) {
    cleanup();
    const user = await openAs(person);
    await openTab(user, 'Scene');
    return user;
  }

  const purse = () => world.tables.purses.find((p) => p.actor_id === world.tables.actors.find((a) => a.name === 'Wren')!.id)!.coins as Record<string, number>;
  const rope = () => world.tables.inventory_lines.find((l) => l.name === 'Coil of rope');
  const shownToast = () =>
    waitFor(() => {
      const found = document.querySelector('.toast') as HTMLElement | null;
      if (!found) throw new Error('No toast yet.');
      return found;
    });
  const toastWords = () => document.querySelector('.toast .toast__text')?.textContent;

  // Purpose: the whole journey: the GM flips the rope In stock on the ask card; the player's answer is TW4a step 3's card; Buy it takes no coin and its toast says the cost is not spent yet, with Spend 1 heron and Undo; Spend opens the Spend sheet filled in; its own Spend takes the coin with its own line.
  it('ask, the GM flips In stock, Buy it, the toast, Spend 1 heron fills the Spend sheet, Spend takes the coin', async () => {
    const { gm, sam, wren } = await heronTable();
    await townReady(gm);
    let player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'rope');
    await pick(player, 'Ask for…', 'Coil of rope');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');
    cleanup();
    const gmUser = await openAs(gm, 'Players');
    const list = await waiting();
    await gmUser.click(await list.findByRole('radio', { name: 'In stock' }));
    await screen.findByText('Wren: Coil of rope, 1 heron');

    player = await playerTown(sam);
    const card = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(card).getByText('For you')).toBeTruthy();
    expect(within(card).getByText('In stock: Coil of rope')).toBeTruthy();
    expect(within(card).getByText('1 heron. At The Tinker’s Stall.')).toBeTruthy();
    expect(within(card).queryByText('The GM says')).toBeNull();
    expect(within(card).queryByText(/“/)).toBeNull();
    // Buy it is the card's accent; Leave it is secondary.
    expect(within(card).getByRole('button', { name: 'Buy it' }).className).toMatch(/button-primary/);
    expect(within(card).getByRole('button', { name: 'Leave it' }).className).not.toMatch(/button-primary/);
    await player.click(within(card).getByRole('button', { name: 'Buy it' }));

    const toast = await shownToast();
    await waitFor(() => expect(toastWords()).toBe('Wren bought Coil of rope. Its cost, 1 heron, is not spent yet.'));
    expect(within(toast).getByRole('button', { name: 'Spend 1 heron' })).toBeTruthy();
    expect(within(toast).getByRole('button', { name: 'Undo' })).toBeTruthy();
    await waitFor(() => expect(rope()).toMatchObject({ actor_id: wren, how_got: 'bought', cost: '1 heron' }));
    expect(purse()).toEqual({ heron: 1000 });
    expect(events('purse.spend')).toHaveLength(0);

    await player.click(within(toast).getByRole('button', { name: 'Spend 1 heron' }));
    // The sheet has a spoken name and draws no title (Francis, 2026-12-28).
    const sheet = await screen.findByRole('dialog', { name: 'Spend' });
    expect(within(sheet).queryByRole('heading', { name: 'Spend' })).toBeNull();
    expect((within(sheet).getByRole('textbox', { name: 'Herons' }) as HTMLInputElement).value).toBe('1');
    expect((within(sheet).getByLabelText('What for') as HTMLInputElement).value).toBe('Coil of rope');
    expect(purse()).toEqual({ heron: 1000 });
    await player.click(within(sheet).getByRole('button', { name: 'Spend 1 heron' }));
    await waitFor(() => expect(purse()).toEqual({ heron: 999 }));
    expect(events('purse.spend')).toHaveLength(1);
    // A spend has no toast (92-7): the log says it.
    await openTab(player, 'Log');
    expect(await within(await screen.findByRole('dialog', { name: 'Log' })).findByText('Wren spent 1 heron: Coil of rope')).toBeTruthy();
    // The purchase is still in the pack: the payment is a line of its own.
    expect(rope()).toBeTruthy();
  });

  // Purpose: the toast's Spend opens the Spend sheet wherever the player is: Buy it on the Scene, then the Pack tab with the toast still up, then Spend, and the sheet opens with the amount and What for filled in.
  it("Spend opens the sheet filled in after the player has gone to the Pack tab", async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    await waitFor(() => expect(toastWords()).toBe('Wren bought Coil of rope. Its cost, 1 heron, is not spent yet.'));
    // To the Pack tab from the keyboard, the toast still up: a tap elsewhere would close it (page 92 part 2, ⚑ 9).
    const keys = async (button: HTMLElement) => {
      button.focus();
      await user.keyboard('{Enter}');
    };
    const menu = barMenu();
    if (menu) {
      await keys(menu);
      const drawer = screen.getAllByRole('dialog').at(-1)!;
      await keys(await within(await within(drawer).findByRole('region', { name: 'Sections' })).findByRole('button', { name: /^Pack/ }));
    } else await keys(await findTab(user, 'Pack'));
    expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: "The GM's answer" })).toBeNull();
    await user.click(within(await shownToast()).getByRole('button', { name: 'Spend 1 heron' }));
    // The sheet has a spoken name and draws no title (Francis, 2026-12-28).
    const sheet = await screen.findByRole('dialog', { name: 'Spend' });
    expect(within(sheet).queryByRole('heading', { name: 'Spend' })).toBeNull();
    expect((within(sheet).getByRole('textbox', { name: 'Herons' }) as HTMLInputElement).value).toBe('1');
    expect((within(sheet).getByLabelText('What for') as HTMLInputElement).value).toBe('Coil of rope');
    await user.click(within(sheet).getByRole('button', { name: 'Spend 1 heron' }));
    await waitFor(() => expect(purse()).toEqual({ heron: 999 }));
  });

  // Purpose: a price the setting's coins can't read is said in the toast, with no Spend; the thing still comes in as bought.
  it('a price the coins cannot read ("a favour owed"): the toast says it, no Spend', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren, { result: 'price', price: 'a favour owed' });
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await waitFor(() => expect(toastWords()).toBe('Wren bought Coil of rope. Its cost, a favour owed, is not spent yet.'));
    expect(within(toast).queryByRole('button', { name: /^Spend/ })).toBeNull();
    expect(within(toast).getByRole('button', { name: 'Undo' })).toBeTruthy();
    await waitFor(() => expect(rope()).toMatchObject({ how_got: 'bought', cost: 'a favour owed' }));
  });

  // Purpose: a price of 0 coins offers no Spend: nobody is asked to spend nothing.
  it('a price of 0 herons offers no Spend', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren, { result: 'price', price: '0 herons' });
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await waitFor(() => expect(toastWords()).toBe('Wren bought Coil of rope. Its cost, 0 herons, is not spent yet.'));
    expect(within(toast).queryByRole('button', { name: /^Spend/ })).toBeNull();
  });

  // Purpose: a price the GM typed with its own full stop ("12 herons.") reads with one stop on the answer card, never two.
  it('a price typed with a full stop reads with one', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren, { result: 'price', price: '12 herons.' });
    await sceneOf(sam);
    const card = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(card).getByText('12 herons. At The Tinker’s Stall.')).toBeTruthy();
  });

  // Purpose (sitting C, C8; hard rule 7): with two "For you" cards on the Scene at once, only the first card's Buy it is the accent; the other's is a plain button, and it still buys.
  it('two "For you" cards: only the first Buy it is the accent, and the plain one still buys', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    answered(campaign, sam, wren, { id: 'req-spyglass', item: 'Spyglass', itemId: null, price: '3 herons', result: 'price' });
    const user = await sceneOf(sam);
    await screen.findByText('In stock: Spyglass');
    const cards = screen.getAllByRole('article', { name: "The GM's answer" });
    expect(cards).toHaveLength(2);
    const buyIts = cards.map((c) => within(c).getByRole('button', { name: 'Buy it' }));
    expect(buyIts.map((b) => b.classList.contains('button-primary'))).toEqual([true, false]);
    expect(document.querySelectorAll('.requests .button-primary')).toHaveLength(1);
    await user.click(buyIts[1]!);
    await waitFor(() => expect(world.tables.inventory_lines.some((l) => l.name === 'Spyglass')).toBe(true));
  });

  // Purpose: 999 reads whole on the toast's Spend and in the Spend sheet's box and accent.
  it('999 herons reads whole on Spend and in the Spend sheet', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren, { result: 'price', price: '999 herons' });
    const user = await sceneOf(sam);
    const card = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(card).getByText('999 herons. At The Tinker’s Stall.')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await user.click(within(toast).getByRole('button', { name: 'Spend 999 herons' }));
    const sheet = await screen.findByRole('dialog');
    expect((within(sheet).getByRole('textbox', { name: 'Herons' }) as HTMLInputElement).value).toBe('999');
    expect(within(sheet).getByRole('button', { name: 'Spend 999 herons' })).toBeTruthy();
  });

  // Purpose: Something not listed, priced by the GM's Price in words the coins read, offers Spend like any purchase.
  it('Something not listed priced "2 herons" by the GM offers Spend 2 herons', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren, { item: 'A brass bell', itemId: null, result: 'inStock', price: '2 herons' });
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await waitFor(() => expect(toastWords()).toBe('Wren bought A brass bell. Its cost, 2 herons, is not spent yet.'));
    expect(within(toast).getByRole('button', { name: 'Spend 2 herons' })).toBeTruthy();
  });

  // Purpose: the toast's Undo is the buyer's own: it takes the untouched rope out, and the request comes back to answer.
  it("the toast's Undo takes the untouched rope back out", async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await waitFor(() => expect(rope()).toBeTruthy());
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rope()).toBeUndefined());
    expect(events('request.undoBuy')).not.toHaveLength(0);
  });

  // Purpose: once the rope was touched, the toast's Undo is refused in plain words and the rope stays.
  it("the toast's Undo is refused once the rope was touched", async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    const toast = await shownToast();
    await waitFor(() => expect(rope()).toBeTruthy());
    rope()!.version = Number(rope()!.version) + 1;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await screen.findByText(/That's changed since: the Coil of rope was used or moved/);
    expect(rope()).toBeTruthy();
  });

  // Purpose: the command alone, not a screen path (story 35 is ruled out for now, B): after a spend made from the toast, the purchase's own command (request.undoBuy, which the toast's Undo runs) still takes the untouched rope out, and the spend, a line of its own, stays.
  it('the purchase\'s command still undoes it after a spend from the toast, and the spend stays', async () => {
    const { campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    await user.click(within(await shownToast()).getByRole('button', { name: 'Spend 1 heron' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Spend 1 heron' }));
    await waitFor(() => expect(purse()).toEqual({ heron: 999 }));
    // The toast now is the spend's: the purchase's own Undo is the buyer's command, as its toast's Undo runs it.
    const { runCommand } = await import('../core/commands.ts');
    const { undoBuy } = await import('../modules/requests/townRequests.ts');
    const { loadRequests } = await import('../modules/requests/requests.ts');
    const { registry } = await import('./services.ts');
    const request = (await loadRequests(world.db, campaign))!.find((r) => r.id === 'req-rope')!;
    expect((await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, undoBuy, { request })).ok).toBe(true);
    expect(rope()).toBeUndefined();
    expect(purse()).toEqual({ heron: 999 });
  });

  // Purpose (⚑ 9, Francis 5 Dec, "Drop"): a left ask's card that comes back on a fresh start leaves out the "In stock" line when its answer has no price (an unidentified thing's, cleaned by pp-21); one that kept its price still says "In stock: <price>".
  it('a left ask whose answer has no price shows no "In stock" line; one with a price keeps it', async () => {
    const { campaign, sam, wren } = await heronTable();
    const left = (id: string, item: string, price: string) =>
      world.tables.requests.push({
        id, campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
        text: `${item}, The Tinker’s Stall`, cost_text: '', prompt: { serviceId: 'buy-gear', shop: 'The Tinker’s Stall', itemId: null, item, price: '' }, entry: null, status: 'answered',
        answer_kind: 'hitMissChoice', answer: { kind: 'buy', result: 'inStock', price, note: '' }, answered_at: '2026-11-21T10:05:00Z', reply: 'decline',
        created_at: '2026-11-21T10:00:00Z', version: 1, undone: false,
      } as never);
    left('req-ring', 'Tin ring', '');
    left('req-bell', 'A brass bell', '1 heron');
    await sceneOf(sam);
    const cards = await screen.findAllByRole('article', { name: "The GM's answer" });
    const ring = cards.find((c) => c.textContent?.includes('Tin ring'))!;
    const bell = cards.find((c) => c.textContent?.includes('A brass bell'))!;
    expect(ring.textContent).not.toContain('In stock');
    expect(within(ring).getByRole('button', { name: 'Got it' })).toBeTruthy();
    expect(within(bell).getByText('In stock: 1 heron')).toBeTruthy();
  });

  // Purpose: only Wren's player answers and pays: another player sees no card for Wren, and their Buy it, Leave it, Undo and Spend on Wren's purse are refused.
  it("another player can't Buy it, Leave it, undo or spend for Wren", async () => {
    const { campaign, sam, wren } = await heronTable();
    const rue = world.addPerson('rue@lantern.example', 'Rue');
    const moss = world.addCharacter(campaign, 'Moss', { ownerId: rue });
    world.addMember(campaign, rue, 'player', moss);
    answered(campaign, sam, wren);
    await sceneOf(rue);
    expect(screen.queryByText('In stock: Coil of rope')).toBeNull();
    cleanup();
    const { runCommand } = await import('../core/commands.ts');
    const { replyRequest, undoBuy } = await import('../modules/requests/townRequests.ts');
    const { loadRequests } = await import('../modules/requests/requests.ts');
    const { spendCoin } = await import('../modules/inventory/purse.ts');
    const { registry } = await import('./services.ts');
    // Rue can't read Wren's request; the commands are given it as Wren's player reads it.
    world.signInAs(sam);
    const request = (await loadRequests(world.db, campaign))!.find((r) => r.id === 'req-rope')!;
    world.signInAs(rue);
    const asRue = { id: rue, roles: { [campaign]: 'player' as const } };
    const wrenRef = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    const carrier = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    expect((await runCommand(registry, world.db, asRue, replyRequest, { request, accept: true, buy: { carrier, item: { name: 'Coil of rope' } as never, cost: '1 heron' } })).ok).toBe(false);
    expect((await runCommand(registry, world.db, asRue, replyRequest, { request, accept: false })).ok).toBe(false);
    // Wren's player buys the rope; Rue's Undo of that purchase is refused, and the rope stays.
    const { oneOffCopy } = await import('./itemCopy.ts');
    world.signInAs(sam);
    expect((await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, replyRequest, { request, accept: true, buy: { carrier, item: oneOffCopy('Coil of rope'), cost: '1 heron' } })).ok).toBe(true);
    expect(rope()).toMatchObject({ actor_id: wren, how_got: 'bought' });
    world.signInAs(rue);
    expect((await runCommand(registry, world.db, asRue, undoBuy, { request })).ok).toBe(false);
    expect(rope()).toBeTruthy();
    expect((await runCommand(registry, world.db, asRue, spendCoin, { from: wrenRef, coins: { heron: 1 }, whatFor: 'Coil of rope' })).ok).toBe(false);
    expect(purse()).toEqual({ heron: 1000 });
    expect(events('purse.spend')).toHaveLength(0);
  });

  // Purpose: Buy it is Wren's own act, so it is no news (p45-21): no find card, no "New" tag on the rope, no count on the Pack; a thing the GM gives in the same world still is news.
  it('after Buy it: no find card, no "New" tag, no count on the Pack', async () => {
    const { gm, campaign, sam, wren } = await heronTable();
    answered(campaign, sam, wren);
    const user = await sceneOf(sam);
    await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: 'Buy it' }));
    await waitFor(() => expect(rope()).toBeTruthy());
    expect(document.querySelector('.find-card')?.textContent ?? '').toBe('');
    await openTab(user, 'Pack');
    await screen.findByText('Coil of rope');
    expect(document.querySelector('.find-card')?.textContent ?? '').toBe('');
    expect(document.querySelectorAll('.pack__new')).toHaveLength(0);
    // No count: the drawer's Pack row says its name alone (mpd-2).
    expect((await findTab(user, /^Pack/)).textContent).toBe('Pack');
    // The control: coin the GM gives Wren is news, on the same Pack.
    const { runCommand } = await import('../core/commands.ts');
    const { addCoin } = await import('../modules/inventory/purse.ts');
    const { registry } = await import('./services.ts');
    world.signInAs(gm);
    expect((await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, addCoin, { to: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, coins: { heron: 5 } })).ok).toBe(true);
    world.signInAs(sam);
    const again = await sceneOf(sam);
    await openTab(again, /^Pack\b/);
    await screen.findByRole('button', { name: /^Purse: .*, new(, waiting)?$/ });
    expect(screen.getByText('Coil of rope').closest('li')!.querySelector('.pack__new')).toBeNull();
  });
});

// The GM's view as the player (page 32, M3f2, M3i; C15d of plans/test-feedback-2026-11-19.md). Purposes, in plain words:
//   In the view, the town's player-only buttons (Ask for, Sell, Stay here) open their "Only Sam can …" pop-up and
//   write nothing; so do Cancel on Sam's waiting request and Accept and Decline on the GM's offer.
// The whole app is wrapped in the view's context with Sam signed in, so his own Scene's real buttons stand for the
// view's: the view's Scene shows them once C15f makes it the player's.
describe("the player-only buttons in the GM's view (C15d)", () => {
  async function inView(person: string) {
    cleanup();
    world.signInAs(person);
    forgetCampaignSetting();
    const user = userEvent.setup();
    render(
      <PlayerViewContext.Provider value={{ player: 'Sam', character: 'Wren', goToWaiting: () => undefined }}>
        <Root db={world.db} />
      </PlayerViewContext.Provider>,
    );
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    return user;
  }
  /** The pop-up by its title; ✕ puts it away. */
  async function readAndClose(user: User, title: string) {
    const pop = await screen.findByRole('dialog', { name: title });
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
  }

  // "Where you stay" is off the screen from town-rest K2 (l5b-4): its Stay here in the view is the layout check's
  // (gm-view-scene, the pop-up open from the start) and townTiles.test.tsx's.
  it('Ask for and Sell open their pop-ups and write nothing', async () => {
    const { gm, sam } = table();
    await townReady(gm);
    const user = await inView(sam);
    await screen.findByRole('region', { name: 'In Quay Gate: Wren' });
    const before = { events: world.tables.events.length, requests: world.tables.requests.length };
    await user.click(actions().getByRole('button', { name: 'Ask for' }));
    await readAndClose(user, 'Only Sam can send this request');
    await user.click(actions().getByRole('button', { name: 'Sell' }));
    await readAndClose(user, 'Only Sam can send this request');
    expect(screen.queryByRole('dialog', { name: 'Sell…' })).toBeNull();
    expect({ events: world.tables.events.length, requests: world.tables.requests.length }).toEqual(before);
  });

  it("Cancel on Sam's request, and Accept and Decline on the GM's offer, open their pop-ups and write nothing", async () => {
    const { campaign, sam, wren } = table();
    const row = (id: string, extra: Record<string, unknown>) => ({
      id, campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'sell', direction: 'playerAsks',
      text: 'Otter pelt', cost_text: '', prompt: { lineId: 'line-pelt', qty: 1 }, entry: null, answer_kind: 'offer', answered_at: null, reply: null,
      created_at: '2026-11-21T10:00:00Z', version: 1, undone: false, ...extra,
    });
    world.tables.requests.push(
      row('req-waiting', { status: 'waiting', answer: null }) as never,
      row('req-offer', { status: 'answered', answer: { kind: 'offer', price: '2 gp', note: '' }, answered_at: '2026-11-21T10:05:00Z' }) as never,
    );
    const user = await inView(sam);
    const before = { events: world.tables.events.length, requests: JSON.stringify(world.tables.requests) };
    await user.click(within(await screen.findByRole('article', { name: 'Sent to the GM' })).getByRole('button', { name: 'Cancel' }));
    const cancel = await screen.findByRole('dialog', { name: 'Only Sam can take back this request' });
    expect([...cancel.querySelectorAll('.dialog__reading-foot button')].map((b) => b.textContent)).toEqual(['Go to Waiting for you']);
    await readAndClose(user, 'Only Sam can take back this request');
    for (const answer of ['Accept', 'Decline']) {
      await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: answer }));
      await readAndClose(user, 'Only Sam can answer your offer');
    }
    expect({ events: world.tables.events.length, requests: JSON.stringify(world.tables.requests) }).toEqual(before);
  });

  // Purpose: in the view, Buy it and Leave it on Sam's In stock answer open the player-only pop-up and write nothing (TC13 piece C).
  it("Buy it and Leave it on Sam's In stock answer open their pop-ups and write nothing", async () => {
    const { campaign, sam, wren } = table();
    world.tables.requests.push({
      id: 'req-lantern', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind: 'buy', direction: 'playerAsks',
      text: 'Hooded lantern, The Tinker’s Stall', cost_text: '', prompt: { serviceId: 'buy-gear', shop: 'The Tinker’s Stall', itemId: 'hooded-lantern', item: 'Hooded lantern', price: '4 gp' }, entry: null,
      status: 'answered', answer_kind: 'hitMissChoice', answer: { kind: 'buy', result: 'inStock', price: '4 gp', note: '' }, answered_at: '2026-11-21T10:05:00Z', reply: null,
      created_at: '2026-11-21T10:00:00Z', version: 1, undone: false,
    } as never);
    const user = await inView(sam);
    const before = { events: world.tables.events.length, requests: JSON.stringify(world.tables.requests), lines: world.tables.inventory_lines.length };
    for (const button of ['Buy it', 'Leave it']) {
      await user.click(within(await screen.findByRole('article', { name: "The GM's answer" })).getByRole('button', { name: button }));
      await readAndClose(user, 'Only Sam can answer your offer');
    }
    expect(document.querySelector('.toast')).toBeNull();
    expect({ events: world.tables.events.length, requests: JSON.stringify(world.tables.requests), lines: world.tables.inventory_lines.length }).toEqual(before);
  });
});

// town-rest piece C (ticket #268; docs/specs/town-rest.md, "Piece C"; tsn-2, tsn-3, sh-1; frames TW4c, TW8g, TW4a):
//   * Ask for lists a pack's shop the GM shows beside the setting's, by its numbered name ("3. The Reed Market"),
//     and a pack's shop with no number by its plain name;
//   * a shown pack place that is not a shop is not offered, and alone it brings no Ask for;
//   * the ask goes with the shop's `place:` key and its numbered name as words: the GM's card reads "At 3. The Reed
//     Market." and the player's answer card "4 gp. At 3. The Reed Market.";
//   * the GM's flip on that card writes the stock record the stock table reads for that shop (sh-1: the place is the
//     stock key), so a second ask that day is answered at once;
//   * an ask sent before keeps its words when the number changes after.
describe("a pack's shops in Ask for, by their map numbers (town-rest piece C)", () => {
  /**
   * Quay Gate becomes the pack town "quay-gate" of an attached adventure pack, with places in town as the GM's list
   * stores them (`place:<entry id>`, kind `shop` for a shop): the Reed Market (number 3), the Net Loft (no number),
   * and the Lantern Chapel (not a shop), each with its own row one level under the town.
   */
  function packTown(gm: string, campaign: string, opts: { settingShop?: boolean; shops?: boolean } = {}) {
    const town = world.tables.places.find((p) => p.name === 'Quay Gate')!;
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Adventure', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Adventure', option_choices: {}, overrides: {}, priority: 0 });
    const entry = (name: string, kind: string) => ({ name, kind, shown: true, open: true });
    const list = { ...(town.town as Record<string, unknown>) };
    if (opts.settingShop === false) list['service:buy-gear'] = { ...(list['service:buy-gear'] as object), shown: false };
    if (opts.shops !== false) Object.assign(list, { 'place:reed-market': entry('Reed market', 'shop'), 'place:net-loft': entry('The Net Loft', 'shop') });
    list['place:chapel'] = entry('The Lantern Chapel', 'other');
    Object.assign(town, { pack_id: 'pack-fen', pack_entry_id: 'quay-gate', town: list });
    const row = (id: string, name: string, playersName: string, key: string | null) => ({
      id: `place-${id}`, campaign_id: campaign, name, description: '', version: 1, undone: false, players_name: playersName, pack_id: 'pack-fen', pack_entry_id: id, pack_type: 'location', pack_parent_id: 'quay-gate', pack_key: key,
      region_id: null, terrain_id: null, safety: null, town: {}, settlement: null,
    });
    // Their own entries in the pack: a number with no entry behind it is not told (#2042).
    for (const [id, key] of [['reed-market', '3'], ['net-loft', null], ['chapel', '1']]) world.tables.library_entries.push({ id: `loc-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name: id, data: { parentId: 'quay-gate', ...(key ? { key } : {}) } });
    world.tables.places.push(row('reed-market', 'Reed market', 'The Reed Market', '3'), row('net-loft', 'The Net Loft', '', null), row('chapel', 'The Lantern Chapel', '', '1'));
  }

  const shopRows = () => within(screen.getByRole('radiogroup', { name: 'Which shop' })).getAllByRole('radio').map((r) => r.textContent);
  const lanternAsks = () => world.tables.requests.filter((r) => r.kind === 'buy' && (r.prompt as { itemId?: string }).itemId === 'hooded-lantern');

  async function askAtReedMarket(player: User) {
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    await pick(player, 'Ask for…', '3. The Reed Market');
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'lantern');
    await pick(player, 'Ask for…', 'Hooded lantern');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
  }

  // Purpose: Ask for lists "3. The Reed Market" beside the setting's shop, a pack's shop with no number by its plain name, and never a shown place that is not a shop.
  it("lists the pack's shops by their numbered names beside the setting's shop", async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    packTown(gm, campaign);
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    const rows = shopRows();
    expect(rows).toHaveLength(3);
    expect(rows.some((t) => t?.startsWith('The Tinker’s Stall'))).toBe(true);
    expect(rows.some((t) => t?.startsWith('3. The Reed Market'))).toBe(true);
    expect(rows.some((t) => t?.startsWith('The Net Loft'))).toBe(true);
    expect(rows.some((t) => t?.includes('Lantern Chapel'))).toBe(false);
  });

  // Purpose: Ask for's shops are in the map number's order, those with no number after by name (l.450), even when a numbered shop's name sorts after them.
  it("lists the numbered shop first, then the unnumbered by name", async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    packTown(gm, campaign);
    const town = world.tables.places.find((p) => p.name === 'Quay Gate')!;
    const list = town.town as Record<string, { name: string }>;
    list['place:reed-market'] = { ...list['place:reed-market']!, name: 'Weir market' };
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    expect(shopRows().map((t) => /^3\. |Net Loft|Tinker/.exec(t ?? '')?.[0])).toEqual(['3. ', 'Net Loft', 'Tinker']);
  });

  // Purpose: a pack's shop alone brings Ask for; a shown place that is not a shop alone brings none.
  it("a pack's shop alone brings Ask for; a place that is not a shop alone brings none", async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    packTown(gm, campaign, { settingShop: false, shops: false });
    await playerTown(sam);
    expect(actions().queryByRole('button', { name: 'Ask for' })).toBeNull();
    cleanup();
    const town = world.tables.places.find((p) => p.name === 'Quay Gate')!;
    town.town = { ...(town.town as Record<string, unknown>), 'place:reed-market': { name: 'Reed market', kind: 'shop', shown: true, open: true } };
    const player = await playerTown(sam);
    await player.click(actions().getByRole('button', { name: 'Ask for' }));
    // One shop: it is picked already, so no list to pick from (as built for the setting's).
    expect(screen.queryByRole('radiogroup', { name: 'Which shop' })).toBeNull();
    await player.type(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('textbox', { name: 'Find an item' }), 'lantern');
    await pick(player, 'Ask for…', 'Hooded lantern');
    await player.click(within(screen.getByRole('dialog', { name: 'Ask for…' })).getByRole('button', { name: 'Send to the GM' }));
    await screen.findAllByText('Sent to the GM');
    expect(lanternAsks()[0]!.prompt).toMatchObject({ serviceId: 'place:reed-market', shop: '3. The Reed Market' });
  });

  // Purpose: the ask goes with the shop's place key and its numbered name; the GM's card reads "At 3. The Reed Market.", the flip writes the stock record the stock table reads for that shop, the player's answer card reads "4 gp. At 3. The Reed Market.", and a second ask that day is answered at once.
  it('the cards read "At 3. The Reed Market." and the flip is the shop\'s stock record', async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    packTown(gm, campaign);
    let player = await playerTown(sam);
    await askAtReedMarket(player);
    await screen.findAllByText('Sent to the GM');
    expect(lanternAsks()[0]).toMatchObject({ status: 'waiting', text: 'Hooded lantern, 3. The Reed Market', prompt: { serviceId: 'place:reed-market', shop: '3. The Reed Market', itemId: 'hooded-lantern' } });
    cleanup();

    const user = await openAs(gm, 'Players');
    const list = await waiting();
    const card = list.getByText('Wren asks for: Hooded lantern').closest('li')!;
    expect(within(card).getByText('At 3. The Reed Market.').textContent).toBe('At 3. The Reed Market.');
    await user.click(within(card).getByRole('radio', { name: 'In stock' }));
    await screen.findByText('Wren: Hooded lantern, 4 gp');
    const stock = world.tables.shop_stock.filter((r) => r.item_id === 'hooded-lantern' && !r.undone);
    expect(stock).toMatchObject([{ service_id: 'buy-gear', answer: 'undecided' }, { service_id: 'place:reed-market', day: 1, answer: 'in' }]);
    // The stock table's own reader for that shop finds the very record the flip wrote (sh-1: one record).
    const { loadStockLines } = await import('../modules/requests/shopStock.ts');
    expect((await loadStockLines(world.db, campaign, 'place:reed-market', 1))?.map((l) => l.id)).toEqual([stock[1]!.id]);

    await playerTown(sam);
    const answer = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(answer).getByText('4 gp. At 3. The Reed Market.')).toBeTruthy();
    player = await playerTown(sam);
    await askAtReedMarket(player);
    await waitFor(() => expect(lanternAsks()).toHaveLength(2));
    expect(lanternAsks()[1]).toMatchObject({ status: 'answered', answer: { result: 'inStock', price: '4 gp' } });
  });

  // Purpose: an ask sent before keeps the words it was sent with, though the shop's number changes after.
  it('an ask sent before keeps its words', async () => {
    const { gm, sam, campaign } = table();
    await townReady(gm);
    packTown(gm, campaign);
    const player = await playerTown(sam);
    await askAtReedMarket(player);
    await screen.findAllByText('Sent to the GM');
    cleanup();
    world.tables.places.find((p) => p.id === 'place-reed-market')!.pack_key = '7';
    await openAs(gm, 'Players');
    const card = (await waiting()).getByText('Wren asks for: Hooded lantern').closest('li')!;
    expect(within(card).getByText('At 3. The Reed Market.')).toBeTruthy();
    expect(within(card).queryByText(/7\. The Reed Market/)).toBeNull();
  });
});
