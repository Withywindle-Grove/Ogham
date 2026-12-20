// @vitest-environment jsdom
// End expedition's pop-up and the GM's arrival card (STL4, #1142; spec town-settlement SM2; ts-4, ts-5, ts-7, ts-24,
// ts-25, ts-45; page 87, 87-D1 and 87-D2). On the stand-in database; invented names and rules only.
//   The menu's End expedition opens the pop-up: Where? (the built Place picker), Transit time, Asynchronous with its ⓘ,
//   Cancel · End expedition. With no place it ends nothing and says why. Ending names the settlement, moves the clock by
//   the transit time and sets Asynchronous, in one line with one Undo (the toast's and the log's leave the same state);
//   the Scene holds the end card until Done, then the GM follows the party to the Settlement tab. Standing at a
//   settlement during an expedition raises the one-row arrival card; Not now keeps the Scene; its End expedition opens
//   the pop-up with the settlement picked.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openDepart, startExpedition } from '../testing/depart.ts';
import { endSheet, endExpeditionAt } from '../testing/endExpedition.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ASYNCHRONOUS_LINES, PICK_WHERE_FIRST } from './EndExpedition.tsx';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const DAY = 24 * 3600;

/** A GM, one player's character (Wren), invented rules: a market town by parts of the day. */
function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-quay-rules',
    pack_id: 'pack-quay',
    kind: 'rulesSet',
    pack_entry_id: 'quay-rules',
    name: 'Quay rules',
    data: { id: 'quay-rules', name: 'Quay rules', exploration: { modes: [{ id: 'quay', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] }] } },
  });
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 6 * 3600;
  const clock = () => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds);
  const settled = () => world.tables.character_settlements.filter((s) => s.actor_id === wren && s.left_by === null && !s.undone);
  const asynchronous = () => world.tables.campaigns.find((c) => c.id === campaign)!.asynchronous === true;
  const trip = () => world.tables.expeditions.at(-1)!;
  return { gm, sam, campaign, wren, clock, settled, asynchronous, trip };
}

type User = ReturnType<typeof userEvent.setup>;

async function openAs(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

/** Start a session and an expedition at a place typed into Where?. */
async function setOut(user: User, where: string) {
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1.');
  await typePlace(user, where, /^Where\?:/, await openDepart(user));
  await startExpedition(user);
  await screen.findByRole('heading', { name: where });
}

/** The menu's End expedition: its pop-up. */
async function openEnd(user: User) {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
  return endSheet();
}

/** Marks the place Safe (a settlement, as before the ruling), as the GM's place card did. */
async function markSafe(name: string) {
  const row = world.tables.places.find((p) => p.name === name && !p.undone)!;
  await world.db.from('places').update({ safety: 'safe', version: Number(row.version) }).eq('id', String(row.id));
}

const arrival = (name: string) => screen.queryByRole('region', { name: `Arrived at ${name}` });

describe("End expedition's pop-up (87-D1)", () => {
  // Purpose: the pop-up holds Where?, Transit time at "No time", Asynchronous off with an ⓘ, and Cancel · End
  // expedition as one group with icons; no explainer sentence sits on it.
  it('draws Where?, Transit time, Asynchronous with its ⓘ, and Cancel · End expedition', async () => {
    const { gm } = table();
    const user = await openAs(gm);
    await setOut(user, 'The Old Mill');
    const sheet = await openEnd(user);
    expect(sheet.getByRole('button', { name: 'Where?: Pick a place' })).toBeTruthy();
    expect(sheet.getByRole('group', { name: 'Transit time' }).textContent).toContain('No time');
    expect(sheet.getByRole('switch', { name: 'Asynchronous' }).getAttribute('aria-checked')).toBe('false');
    expect(sheet.getByRole('button', { name: 'About Asynchronous' })).toBeTruthy();
    for (const line of ASYNCHRONOUS_LINES) expect(sheet.queryByText(line)).toBeNull();
    const cancel = sheet.getByRole('button', { name: 'Cancel' });
    const end = sheet.getByRole('button', { name: 'End expedition' });
    expect(cancel.parentElement).toBe(end.parentElement);
    expect(cancel.parentElement?.className).toContain('button-group');
    expect(end.className).toContain('button-primary');
    expect(end.querySelector('svg')).toBeTruthy();
    expect(cancel.querySelector('svg')).toBeTruthy();
  });

  // Purpose: the ⓘ opens the switch's two lines in a pop-up of their own (ts-25).
  it("opens Asynchronous's two lines behind its ⓘ", async () => {
    const { gm } = table();
    const user = await openAs(gm);
    await setOut(user, 'The Old Mill');
    const sheet = await openEnd(user);
    await user.click(sheet.getByRole('button', { name: 'About Asynchronous' }));
    const about = within(await screen.findByRole('dialog', { name: 'Asynchronous' }));
    for (const line of ASYNCHRONOUS_LINES) expect(about.getByText(line)).toBeTruthy();
  });

  // Purpose: End expedition with no place picked stays tappable, ends nothing and says why (hard rule 10); Cancel
  // ends nothing either.
  it('with no place, End expedition says why and ends nothing; Cancel ends nothing', async () => {
    const { gm, trip } = table();
    const user = await openAs(gm);
    await setOut(user, 'The Old Mill');
    let sheet = await openEnd(user);
    const end = sheet.getByRole('button', { name: 'End expedition' });
    expect(end.hasAttribute('disabled')).toBe(false);
    await user.click(end);
    const why = within(await screen.findByRole('dialog', { name: PICK_WHERE_FIRST.title }));
    expect(why.getByText(PICK_WHERE_FIRST.words)).toBeTruthy();
    await user.click(why.getByRole('button', { name: 'Got it' }));
    expect(trip().ended_at).toBeNull();
    sheet = await endSheet();
    await user.click(sheet.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /(^|: )End expedition$/ })).toBeNull());
    expect(trip().ended_at).toBeNull();
  });

  // Purpose: Other makes a new settlement from the typed name; the transit time moves the clock; Asynchronous is set;
  // every character who went is in that settlement; one line, "ended the expedition at Fenwick after …".
  it('ends at a typed settlement, with the transit time and Asynchronous, in one line', async () => {
    const { gm, clock, settled, asynchronous, trip } = table();
    const user = await openAs(gm);
    await setOut(user, 'The Old Mill');
    const before = clock();
    const sheet = await openEnd(user);
    await user.click(sheet.getByRole('button', { name: 'More Transit time' }));
    await user.click(sheet.getByRole('button', { name: 'More Transit time' }));
    expect(sheet.getByRole('group', { name: 'Transit time' }).textContent).toContain('2 days');
    await user.click(sheet.getByRole('switch', { name: 'Asynchronous' }));
    await typePlace(user, 'Fenwick', 'Where?: Pick a place', sheet);
    expect((await endSheet()).getByRole('button', { name: 'Where?: Fenwick' })).toBeTruthy();
    await endExpeditionAt(user);
    expect(await screen.findByRole('region', { name: 'Expedition ended' })).toBeTruthy();
    expect(clock()).toBe(before + 2 * DAY);
    expect(trip().ended_at).toBe(clock());
    expect(asynchronous()).toBe(true);
    const place = world.tables.places.find((p) => p.name === 'Fenwick' && !p.undone)!;
    expect(settled().map((s) => s.place_id)).toEqual([place.id]);
    expect(world.tables.events.filter((e) => e.type === 'expedition.endAt' && e.target_table === 'expeditions')).toHaveLength(1);
    expect(world.tables.events.some((e) => e.type === 'expedition.end')).toBe(false);
  });

  // Purpose: the Scene holds the end card (its Full rest, sb-2) though the party is in a settlement now; Done puts it
  // away and the GM's tab follows the party to Settlement.
  it('holds the Scene until the end card is done, then follows the party to Settlement', async () => {
    const { gm } = table();
    const user = await openAs(gm);
    await setOut(user, 'The Old Mill');
    await openEnd(user);
    await endExpeditionAt(user, 'Fenwick');
    const card = await screen.findByRole('region', { name: 'Expedition ended' });
    // A second read of the party's place comes and goes: the card stays.
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByRole('region', { name: 'Expedition ended' })).toBe(card);
    expect(within(card).getByRole('button', { name: 'Full rest' })).toBeTruthy();
    expect(document.querySelector('.settlement-tab')).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Fenwick' })).toBeTruthy());
  });

  // Purpose: the end's two Undo doors, the toast's and the log's, leave the same state: the expedition under way, the
  // clock back, nobody in the settlement, Asynchronous off.
  it("the toast's Undo and the log's Undo leave the same state", async () => {
    const run = async (door: 'toast' | 'log') => {
      world = createFakeDb();
      const t = table();
      const user = await openAs(t.gm);
      await setOut(user, 'The Old Mill');
      const before = t.clock();
      const sheet = await openEnd(user);
      await user.click(sheet.getByRole('button', { name: 'More Transit time' }));
      await user.click(sheet.getByRole('switch', { name: 'Asynchronous' }));
      await endExpeditionAt(user, 'Fenwick');
      await screen.findByRole('region', { name: 'Expedition ended' });
      if (door === 'toast') {
        const toast = (await screen.findByText(/^Expedition ended\./)).closest('.toast') as HTMLElement;
        await user.click(within(toast).getByRole('button', { name: 'Undo' }));
      } else {
        const done = await undoNewestFromLog(world, { id: t.gm, roles: { [t.campaign]: 'gm' } } as CurrentUser, t.campaign, 'expedition.endAt');
        expect(done.ok).toBe(true);
      }
      await waitFor(() => expect(t.trip().ended_at).toBeNull());
      const state = { clockBack: t.clock() === before, settled: t.settled().length, asynchronous: t.asynchronous(), underWay: t.trip().ended_at === null };
      cleanup();
      return state;
    };
    const byToast = await run('toast');
    const byLog = await run('log');
    expect(byToast).toEqual({ clockBack: true, settled: 0, asynchronous: false, underWay: true });
    expect(byLog).toEqual(byToast);
  });
});

describe('the arrival card (87-D2)', () => {
  // Purpose: standing at a settlement during an expedition, the GM reads one row: its name, End expedition · Not now
  // as one group; elsewhere there is none.
  it('names the settlement with End expedition · Not now, and is absent elsewhere', async () => {
    const { gm } = table();
    const user = await openAs(gm);
    await setOut(user, 'Quay Gate');
    expect(arrival('Quay Gate')).toBeNull();
    await markSafe('Quay Gate');
    const card = within(await screen.findByRole('region', { name: 'Arrived at Quay Gate' }, { timeout: 3000 }));
    expect(card.getByText('Quay Gate')).toBeTruthy();
    const end = card.getByRole('button', { name: 'End expedition at Quay Gate' });
    const notNow = card.getByRole('button', { name: 'Not now' });
    expect(end.parentElement).toBe(notNow.parentElement);
    expect(end.parentElement?.className).toContain('button-group');
    expect(end.className).not.toContain('button-primary');
  });

  // Purpose: Not now keeps the Scene and the expedition, and the card stays away on this device for this arrival.
  it('Not now keeps the Scene and the expedition, and the card away', async () => {
    const { gm, trip } = table();
    const user = await openAs(gm);
    await setOut(user, 'Quay Gate');
    await markSafe('Quay Gate');
    await screen.findByRole('region', { name: 'Arrived at Quay Gate' }, { timeout: 3000 });
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(arrival('Quay Gate')).toBeNull());
    expect(trip().ended_at).toBeNull();
    expect(screen.getByRole('heading', { name: 'Quay Gate' })).toBeTruthy();
    // Opened again, the card stays away for this arrival.
    cleanup();
    await openAs(gm);
    await screen.findByRole('heading', { name: 'Quay Gate' });
    await new Promise((r) => setTimeout(r, 300));
    expect(arrival('Quay Gate')).toBeNull();
  });

  // Purpose: the card's End expedition opens the pop-up with the settlement already picked; one more tap ends there.
  it("End expedition opens the pop-up with the settlement picked, and ends there", async () => {
    const { gm, settled } = table();
    const user = await openAs(gm);
    await setOut(user, 'Quay Gate');
    await markSafe('Quay Gate');
    await user.click(await screen.findByRole('button', { name: 'End expedition at Quay Gate' }, { timeout: 3000 }));
    const sheet = await endSheet();
    expect(sheet.getByRole('button', { name: 'Where?: Quay Gate' })).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'End expedition' }));
    // At a place with its page, the end card waits in Notices (#1334).
    await waitFor(() => expect(world.tables.expeditions.at(-1)!.ended_at).not.toBeNull());
    const quay = world.tables.places.find((p) => p.name === 'Quay Gate' && !p.undone)!;
    expect(settled().map((s) => s.place_id)).toEqual([quay.id]);
  });

  // Purpose: the card is the GM's alone: a player's Scene never shows it.
  it("is the GM's alone", async () => {
    const { gm, sam } = table();
    const user = await openAs(gm);
    await setOut(user, 'Quay Gate');
    await markSafe('Quay Gate');
    await screen.findByRole('region', { name: 'Arrived at Quay Gate' }, { timeout: 3000 });
    cleanup();
    const player = await openAs(sam);
    await openTab(player, 'Scene');
    await screen.findByRole('region', { name: 'Time' });
    expect(screen.queryByRole('region', { name: /^Arrived at/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
  });
});
