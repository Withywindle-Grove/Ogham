// @vitest-environment jsdom
// The toast when a status ends on its own (pp-16's end, #630; frames 64-C3, 64-C6; ⚑ B-6 for the several-ended toast),
// on the Player screen against the stand-in database, the GM's clock moving on while it is open. The P1 test
// character's `timed` head: Reed-pollen sneeze (1 turn left), Mire-sleep (2 days left), Lamp-dazzle (until rest).
// Every name is invented. Purposes:
//   1. When the clock ends a status, its player's screen shows one toast, "Reed-pollen sneeze ended for Brannoch
//      Fenward.", with no Undo; its ring goes at once and the others stay; the log keeps the end's line.
//   2. Several ended by one move give one toast that counts and names them ("2 statuses ended: Reed-pollen sneeze and
//      Mire-sleep."), never one toast each.
//   3. The GM's view of the character's Player tab gets the same toast.
//   4. A status the GM removes, or whose adding the GM undoes, goes with no toast: only an end by the clock toasts.
//   5. Another character's status ending with the clock gives no toast on this character's screen.
//   6. A secret timer's end reaches the player as a toast too (their device never had its time).
//   7. A read caught in the middle of the clock's move (the time up, the end not yet written) drops the ring at once
//      and never shows "ran out"; the toast comes once the end is written.
//   8. The words: one names its character; several are counted, named, the last after "and".
//   9. An end from before the screen opened gives no toast.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { advanceTimeBy } from '../modules/expedition/play.ts';
import { removeStatus, statusesEndedWords, toCharacterStatus } from '../modules/expedition/statusPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const TURN = 600;
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

let world: FakeWorld;
let gm: string;
let sam: string;
let brannoch: string;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const campaignId = () => world.tables.campaigns[0]!.id as string;
const asGm = (): CurrentUser => ({ id: gm, roles: { [campaignId()]: 'gm' } });
const statusRow = (id: string) => world.tables.character_statuses.find((s) => s.id === id)!;

/** Brannoch with the timed head; `change` adjusts the world before anyone signs in. */
async function setUp(change: () => void = () => undefined) {
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'timed' });
  change();
}

/** Sam's own Player tab, its three rings drawn. */
async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(rings()).toHaveLength(3));
}

/** The GM's view of Brannoch's Player tab, from the Players row's View sheet. */
async function inGmView() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(rings()).toHaveLength(3));
}

/** The head's status rings, by their names aloud. */
const rings = () => [...document.querySelectorAll('.player-head .status-ring')].map((r) => r.getAttribute('aria-label') ?? r.textContent ?? '');

/** As the GM (on his own device), then back to whoever the page belongs to. */
async function byGm<T>(act_: () => Promise<T>, back: string): Promise<T> {
  world.signInAs(gm);
  try {
    return await act_();
  } finally {
    world.signInAs(back);
  }
}

/** The GM's clock moves on `turns` (Advance time): the database ends what ran out with the move. */
async function clockMoves(turns: number, back = sam) {
  const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaignId())!;
  const moved = await byGm(
    () =>
      runCommand(registry, world.db, asGm(), advanceTimeBy, {
        campaignId: campaignId(),
        clock: { id: String(clock.id), campaignId: campaignId(), seconds: Number(clock.seconds), version: Number(clock.version) },
        seconds: turns * TURN,
      }),
    back,
  );
  expect(moved.ok).toBe(true);
}

/** Lets the screen's read after a change settle (the log's live update waits 400 ms), so a toast would be up. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 700)));
const toasts = () => [...document.querySelectorAll('.toast')];

describe('the toast when a status ends on its own (pp-16, 64-C3)', () => {
  it('one ends with the clock: one toast with no Undo, its ring gone, the others kept, the log keeps its line', async () => {
    await setUp();
    await asSam();
    await clockMoves(1);
    const toast = (await screen.findByText('Reed-pollen sneeze ended for Brannoch Fenward.', {}, { timeout: 3000 })).closest('.toast') as HTMLElement;
    expect(within(toast).queryByRole('button')).toBeNull();
    await waitFor(() => expect(rings()).toHaveLength(2));
    expect(rings().join(' ')).not.toMatch(/Reed-pollen sneeze/);
    expect(rings().join(' ')).toMatch(/Mire-sleep/);
    expect(statusRow('status-p1-sneeze')).toMatchObject({ end_reason: 'timer' });
    expect(world.tables.events.some((e) => e.type === 'status.timerEnd' && e.target_id === 'status-p1-sneeze')).toBe(true);
  });

  it('several ended by one move: one toast that counts and names them', async () => {
    await setUp(() => {
      statusRow('status-p1-mire').ends_at = 3 * TURN;
    });
    await asSam();
    await clockMoves(1);
    expect(await screen.findByText('2 statuses ended: Reed-pollen sneeze and Mire-sleep.', {}, { timeout: 3000 })).toBeTruthy();
    await settle();
    expect(toasts()).toHaveLength(1);
    expect(screen.queryByText(/ended for Brannoch Fenward/)).toBeNull();
    expect(rings()).toHaveLength(1);
  });

  it("the GM's view of the character gets the same toast", async () => {
    await setUp();
    await inGmView();
    await clockMoves(1, gm);
    const toast = (await screen.findByText('Reed-pollen sneeze ended for Brannoch Fenward.', {}, { timeout: 3000 })).closest('.toast') as HTMLElement;
    expect(within(toast).queryByRole('button')).toBeNull();
    await waitFor(() => expect(rings()).toHaveLength(2));
  });

  it('a status the GM removes, or whose adding he undoes, goes with no toast', async () => {
    await setUp();
    await asSam();
    const sneeze = toCharacterStatus(statusRow('status-p1-sneeze'));
    const removed = await byGm(() => runCommand(registry, world.db, asGm(), removeStatus, { character: { id: brannoch, campaignId: campaignId(), ownerUserId: sam }, status: sneeze }), sam);
    expect(removed.ok).toBe(true);
    await waitFor(() => expect(rings()).toHaveLength(2));
    // The adding undone (marked undone, as the log's Undo leaves it), then the clock moving on: still no toast.
    Object.assign(statusRow('status-p1-mire'), { undone: true });
    await clockMoves(1);
    await waitFor(() => expect(rings()).toHaveLength(1));
    await settle();
    expect(screen.queryByText(/ended/)).toBeNull();
  });

  it("another character's status ending with the clock gives no toast here", async () => {
    await setUp(() => {
      const other = world.addCharacter(campaignId(), 'Ada Reedwater', { ownerId: gm, approval: 'approved' });
      world.tables.character_statuses.push({ ...statusRow('status-p1-sneeze'), id: 'status-ada-sneeze', actor_id: other, created_at: '2026-11-15T09:20:00Z' });
      // Brannoch's own lasts longer, so only Ada's ends.
      statusRow('status-p1-sneeze').ends_at = 4 * TURN;
    });
    await asSam();
    await clockMoves(1);
    await waitFor(() => expect(statusRow('status-ada-sneeze').end_reason).toBe('timer'));
    await settle();
    expect(screen.queryByText(/ended/)).toBeNull();
    expect(rings()).toHaveLength(3);
  });

  it("a secret timer's end reaches the player as a toast", async () => {
    await setUp(() => {
      Object.assign(statusRow('status-p1-sneeze'), { secret: true, ends_at: null, total_seconds: null, unit: null, length_figures: null });
      world.tables.status_secrets.push({ id: 'status-p1-sneeze', campaign_id: campaignId(), ends_at: 3 * TURN, total_seconds: 5 * TURN, unit: 'turn', length_figures: null });
    });
    await asSam();
    await clockMoves(1);
    expect(await screen.findByText('Reed-pollen sneeze ended for Brannoch Fenward.', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(rings()).toHaveLength(2));
  });

  // KG-4 (#970; spec keep-pack-gaps, story 13): a status from a secret condition, its length secret, ends: the
  // player's toast names it by the name players see (the row's, as #968 keeps it), never the truth.
  it("a secret condition's status ending names it as players see it", async () => {
    await setUp(() => {
      Object.assign(statusRow('status-p1-sneeze'), { name: 'Restless', condition_id: null, tone: 'harm', secret: true, ends_at: null, total_seconds: null, unit: null, length_figures: null });
      world.tables.status_secrets.push({ id: 'status-p1-sneeze', campaign_id: campaignId(), ends_at: 3 * TURN, total_seconds: 5 * TURN, unit: 'turn', length_figures: null });
    });
    await asSam();
    await clockMoves(1);
    expect(await screen.findByText('Restless ended for Brannoch Fenward.', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(rings()).toHaveLength(2));
  });

  // SB25 (gms-2, the exception to pg32-3): the GM reads the truth on the rings of his view, so the toast of a secret
  // condition's end says the name its ring had, not the players' word for it.
  it("in the GM's view, a secret condition's status ending names it as its ring did, by its true name", async () => {
    await setUp(() => {
      Object.assign(statusRow('status-p1-sneeze'), { name: 'Restless', condition_id: null, tone: 'harm', secret: true, ends_at: null, total_seconds: null, unit: null, length_figures: null });
      world.tables.status_secrets.push({ id: 'status-p1-sneeze', campaign_id: campaignId(), ends_at: 3 * TURN, total_seconds: 5 * TURN, unit: 'turn', length_figures: null });
      world.tables.status_hidden_parts.push({ id: 'status-p1-sneeze', campaign_id: campaignId(), condition_id: 'fen-lure', name: 'Fen lure', note: null, levels: null, players_name: 'Restless', parts: ['name', 'duration'], shown: [], version: 1 });
    });
    await inGmView();
    expect(await screen.findByRole('button', { name: /^Fen lure, 1 turn left/ })).toBeTruthy();
    await clockMoves(1, gm);
    expect(await screen.findByText('Fen lure ended for Brannoch Fenward.', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText(/Restless ended/)).toBeNull();
  });

  it('a read caught mid-move (its time up, not yet ended) drops the ring at once, and the end still toasts after', async () => {
    await setUp();
    await asSam();
    // The clock row has moved, the end not yet written; another change makes the screen read again.
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaignId())!.seconds = 3 * TURN;
    const dazzle = toCharacterStatus(statusRow('status-p1-dazzle'));
    await byGm(() => runCommand(registry, world.db, asGm(), removeStatus, { character: { id: brannoch, campaignId: campaignId(), ownerUserId: sam }, status: dazzle }), sam);
    await waitFor(() => expect(rings()).toHaveLength(1));
    expect(rings().join(' ')).not.toMatch(/ran out/);
    await settle();
    expect(screen.queryByText(/ended/)).toBeNull();
    // The end written with the clock's next move: the toast comes then.
    await clockMoves(1);
    expect(await screen.findByText('Reed-pollen sneeze ended for Brannoch Fenward.', {}, { timeout: 3000 })).toBeTruthy();
  });

  it('the words: one names its character; several are counted and named, the last after "and"', () => {
    expect(statusesEndedWords(['Reed-pollen sneeze'], 'Bram')).toBe('Reed-pollen sneeze ended for Bram.');
    expect(statusesEndedWords(['Reed-pollen sneeze', 'Mire-sleep', 'Lamp-dazzle'], 'Bram')).toBe('3 statuses ended: Reed-pollen sneeze, Mire-sleep and Lamp-dazzle.');
  });

  it('an end from before the screen opened gives no toast', async () => {
    await setUp(() => Object.assign(statusRow('status-p1-sneeze'), { ended_at: 2 * TURN, end_reason: 'timer' }));
    world.signInAs(sam);
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await waitFor(() => expect(rings()).toHaveLength(2));
    await settle();
    expect(screen.queryByText(/ended/)).toBeNull();
  });
});
