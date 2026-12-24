// @vitest-environment jsdom
// The trap card (DT5 of docs/specs/dungeon-turn.md; #951; frame 82-8 of december/82, approved 2026-12-10; stories 43
// to 47). Invented tower, rooms, traps and people (hard rule 2), on the stand-in database.
// What it checks, in plain words:
//   * entering a room with a trap the pack gives a chance asks the GM: who entered where, the trap and its key, the
//     chance with its die glyph, on whom (the front of the marching order), Sprung / Not sprung, no accent;
//   * the trap's words are one tap away;
//   * Sprung and Not sprung are logged as the place's check result, keyed by the visit, with a toast and Undo, and the
//     card asks no more on this visit; Undo asks again;
//   * ✕ closes it for this visit; a new visit asks again;
//   * a trap found and shown to the players asks nothing, nor does a hazard with no chance.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadGroupPlaces, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { loadTrapsHere } from '../modules/expedition/traps.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { GmTrapCard } from './TrapCard.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// The card's read, watched so a test that expects no card waits for the read to settle instead of a fixed sleep
// (review of #973, nit 4).
vi.mock('../modules/expedition/traps.ts', async (original) => {
  const real = await original<typeof import('../modules/expedition/traps.ts')>();
  return { ...real, loadTrapsHere: vi.fn(real.loadTrapsHere) };
});
const reads = () => vi.mocked(loadTrapsHere).mock;

/** Waits until the card has read `count` times in all and its last read has answered and been drawn. */
async function readSettled(count: number) {
  await waitFor(() => expect(reads().calls.length).toBeGreaterThanOrEqual(count));
  await act(async () => {
    await reads().results.at(-1)!.value;
  });
}

let world: FakeWorld;
let campaign: string;
let gmId: string;
const db = () => world.db as unknown as Db;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

/** The tower's Chapel (key 3) with a trap the pack gives a chance and a hazard without one; Orrin and Wenna march. */
function tower({ shown = false, chance = true }: { shown?: boolean; chance?: boolean } = {}) {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Gull Tower', gmId);
  const orrin = world.addCharacter(campaign, 'Orrin', { ownerId: sam });
  const wenna = world.addCharacter(campaign, 'Wenna', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wenna);
  world.tables.marching_orders.push({ id: 'marching-1', campaign_id: campaign, group_number: 1, rows: [[wenna], [orrin]], presets: [], last_preset: null, locked: false, version: 1 });
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const hazards = [
    {
      name: 'The sinking flagstone',
      appearance: 'One flagstone sits low',
      trigger: 'Stepped on',
      effect: 'Mud floods in',
      source: 'p. 4',
      ...(chance ? { chance: { die: 'd8', on: [1, 2, 3] }, on: 'first' } : {}),
    },
    { name: 'A draught of bad air', trigger: 'Lingering' },
  ];
  world.tables.library_entries.push({ id: 'entry-chapel', pack_id: 'pack-gull', kind: 'location', pack_entry_id: 'chapel', name: 'Chapel', data: { id: 'chapel', name: 'Chapel', key: '3', hazards } });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.places.push({
    id: 'place-chapel', campaign_id: campaign, name: '3. Chapel', description: '', version: 1, undone: false, created_by: gmId, pack_id: 'pack-gull', pack_entry_id: 'chapel', pack_type: null, pack_parent_id: null, pack_key: '3',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-1', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place-chapel', shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  // The flagstone's look, as the place was made from the pack.
  world.tables.place_pieces.push({ id: 'piece-flag', place_id: 'place-chapel', campaign_id: campaign, kind: 'hazard', body: 'One flagstone sits low', lead: '', position: 1, gm_value: 'The sinking flagstone', gm_trigger: 'Stepped on', gm_stat_line: '', version: 1, undone: false, created_at: '2026-12-11T00:00:00Z', asset_id: null });
  if (shown) world.tables.piece_shows.push({ id: 'show-flag', campaign_id: campaign, group_place_id: 'visit-1', piece_id: 'piece-flag', group_number: 1, shown: true, shown_at: '2026-12-11T12:01:00Z', undone: false });
  world.signInAs(gmId);
}

const visit = async () => (await loadGroupPlaces(db(), campaign, 'trip'))!.get(1) as GroupPlace;

function page(row: GroupPlace) {
  return (
    <CampaignLog db={db()} user={gm()} campaignId={campaign}>
      <ToastHost>
        <GmTrapCard db={db()} user={gm()} campaignId={campaign} row={row} groupLabel={null} onChanged={() => {}} />
      </ToastHost>
    </CampaignLog>
  );
}

const results = () => world.tables.check_results.filter((r) => !r.undone);

beforeEach(() => tower());
afterEach(cleanup);

describe('the trap card (82-8)', () => {
  // Purpose (stories 43, 44): entering asks the GM with the trap's name and key, the chance and its die glyph, on whom
  // (the front of the marching order) and the two answers, none of them the accent.
  it('asks on entering, with the chance and on whom', async () => {
    render(page(await visit()));
    const card = await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ });
    expect(within(card).getByText('The party entered 3. Chapel')).toBeTruthy();
    expect(within(card).getByText('Springs on 1–3 on d8')).toBeTruthy();
    expect(card.querySelector('.die-glyph--d8')).not.toBeNull();
    expect(within(card).getByText('On whoever walks first: Wenna (front).')).toBeTruthy();
    const answers = [within(card).getByRole('button', { name: 'Sprung' }), within(card).getByRole('button', { name: 'Not sprung' })];
    expect(answers.every((b) => !b.className.includes('primary') && b.getAttribute('aria-disabled') === null)).toBe(true);
    // Only the trap with a chance asks.
    expect(within(card).queryByText(/bad air/)).toBeNull();
  });

  // Purpose (story 46): the trap's words open with one tap.
  it('opens the trap’s words with one tap', async () => {
    render(page(await visit()));
    const card = await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ });
    expect(within(card).queryByText('Mud floods in')).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: 'The sinking flagstone’s words ›' }));
    expect(within(card).getByText('Stepped on')).toBeTruthy();
    expect(within(card).getByText('Mud floods in')).toBeTruthy();
  });

  // Purpose (story 45): Sprung is logged as the place's check result for this visit, without the place's number,
  // which players would read there (#2045), with a toast, which only the GM reads, and the card asks no more on this visit, even read afresh.
  it('logs Sprung, and asks once per visit', async () => {
    const row = await visit();
    render(page(row));
    const card = await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ });
    await userEvent.click(within(card).getByRole('button', { name: 'Sprung' }));
    await waitFor(() => expect(results().map((r) => [r.check_key, r.outcome, r.source, r.name])).toEqual([['trap:visit-1:hazard-0', 'hit', 'location', 'The sinking flagstone']]));
    expect(world.tables.events.some((e) => e.type === 'check.record' && e.level === 'simple')).toBe(true);
    expect(await screen.findByText('Sprung: The sinking flagstone in 3')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The same visit read again: answered, so no card.
    cleanup();
    const before = reads().calls.length;
    render(page(row));
    await readSettled(before + 1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(results()).toHaveLength(1);
  });

  // Purpose (story 45): Not sprung is logged as a miss, and Undo from its toast takes it back and the card asks again.
  it('logs Not sprung, and Undo asks again', async () => {
    render(page(await visit()));
    const card = await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ });
    await userEvent.click(within(card).getByRole('button', { name: 'Not sprung' }));
    await waitFor(() => expect(results().map((r) => r.outcome)).toEqual(['miss']));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(results()).toEqual([]));
    expect(await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ })).toBeTruthy();
  });

  // Purpose (acceptance: once per entering): ✕ closes the card for this visit; a new visit to the room asks again.
  it('closes for this visit, and asks again on the next', async () => {
    const row = await visit();
    const { rerender } = render(page(row));
    const card = await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ });
    await userEvent.click(within(card).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Closed for this visit: drawn again, it doesn't even read.
    const before = reads().calls.length;
    rerender(page({ ...row }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reads().calls.length).toBe(before);
    rerender(page({ ...row, id: 'visit-2' }));
    expect(await screen.findByRole('dialog', { name: /The sinking flagstone in 3/ })).toBeTruthy();
    expect(results()).toEqual([]);
  });

  // Purpose (story 47): a trap found and shown to the players (its eye open) asks no more.
  it('asks nothing for a trap already shown', async () => {
    tower({ shown: true });
    const before = reads().calls.length;
    render(page(await visit()));
    await readSettled(before + 1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (story 54): a hazard the pack gives no chance never asks.
  it('asks nothing for a hazard with no chance', async () => {
    tower({ chance: false });
    const before = reads().calls.length;
    render(page(await visit()));
    await readSettled(before + 1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
