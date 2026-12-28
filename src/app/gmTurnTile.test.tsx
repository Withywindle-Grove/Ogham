// @vitest-environment jsdom
// The GM's turn tile in a dungeon mode (DT1 of docs/specs/dungeon-turn.md; #946, the screen half; frames 82-1 and 82-12
// of december/82, approved 2026-12-10; the figure as the dungeon-maps spec changes it, DM4, #957). Invented campaign,
// people and rates (hard rule 2), on the stand-in database.
// What it checks, in plain words:
//   * the tile reads "Dungeon, turn 14" (a comma for the drawn middle dot, words rule 11) over "100 of 100 ft left",
//     the slowest member's speed through the pack's formula, less the feet the group walked this turn on the big map;
//   * a step on the map this turn counts down the figure; a step of an earlier turn, another group's or an undone one
//     does not; while the moves can't be read, the figure is the turn's distance, "100 ft a turn";
//   * the Familiar ground switch marks the turn at once, with the familiar rate; the switch glows and no toast tells it
//     (92-T, on/off; #1342); it is logged, and a second tap takes the mark back; switched off, the ordinary rate returns;
//   * a turn marked familiar on another device reads as marked, and a new turn reads the mark again;
//   * with no member's speed, the tile says what is missing and how to fix it; a formula in words shows as written;
//     0 ft and 999 ft show as they are;
//   * with no familiar formula in the pack there is no switch;
//   * the feet are read again for a log line about a move on the map and on coming back, and for no other line (#2304).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { loadTurnFamiliar } from '../modules/expedition/turnFamiliar.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { GmTurnTile } from './GmTurnTile.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const db = () => world.db as unknown as Db;
/** The tile's figure as drawn (the toast's line may say the same). */
const figure = () => document.querySelector('.gm-turn .tile__figure')?.textContent ?? null;

const RATE: PerStepMovement = { formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' };
const PARTY: Traveller[] = [
  { id: 'wenna', name: 'Wenna', speed: 120 },
  { id: 'orrin', name: 'Orrin', speed: 100 },
  { id: 'pell', name: 'Pell', speed: null },
];

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Gull Tower', gmId);
  world.signInAs(gmId);
});
afterEach(cleanup);

function tile(props: { perStep?: PerStepMovement; members?: Traveller[]; step?: string; turnAt?: number } = {}) {
  const draw = (p: typeof props) => (
    <ToastHost>
      <GmTurnTile db={db()} user={gm()} campaignId={campaign} group={1} modeName="Dungeon" step={p.step ?? 'turn 14'} perStep={p.perStep ?? RATE} members={p.members ?? PARTY} turnAt={p.turnAt ?? 1400} />
    </ToastHost>
  );
  const view = render(draw(props));
  return { ...view, again: (next: typeof props) => view.rerender(draw({ ...props, ...next })) };
}

/** A move on the big map, as grid_moves keeps it. */
function move(p: { group?: number; feet: number; seconds: number; undone?: boolean }) {
  world.tables.grid_moves.push({ id: `move-${world.tables.grid_moves.length}`, campaign_id: campaign, group_number: p.group ?? 1, grid_id: 'grid-1', kind: 'step', path: [[1, 0]], at_col: 1, at_row: 0, feet: p.feet, clock_seconds: p.seconds, explored: [], undone: p.undone ?? false, version: 1, created_at: new Date().toISOString() });
}

describe("the GM's turn tile (DT1; 82-1)", () => {
  // Purpose: the GM reads the turn and how far the party can still go in it, from the slowest member with a speed.
  it('reads "Dungeon, turn 14" over "100 of 100 ft left"', async () => {
    tile();
    expect(screen.getByText('Dungeon, turn 14')).toBeTruthy();
    await waitFor(() => expect(figure()).toBe('100 of 100 ft left'));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Familiar ground' }).getAttribute('aria-checked')).toBe('false'));
  });

  // Purpose: only this group's live steps of this turn count down the figure (DM4; 82-1 "60 of 100 ft left").
  it('counts down the feet walked this turn on the big map', async () => {
    move({ feet: 40, seconds: 1400 });
    move({ feet: 30, seconds: 1300 });
    move({ feet: 20, seconds: 1400, group: 2 });
    move({ feet: 10, seconds: 1400, undone: true });
    tile();
    await waitFor(() => expect(figure()).toBe('60 of 100 ft left'));
  });

  // Purpose: past the turn's distance the figure stops at 0 (the big map's foot says how far past).
  it('reads 0 of 100 ft left past the distance', async () => {
    move({ feet: 120, seconds: 1400 });
    tile();
    await waitFor(() => expect(figure()).toBe('0 of 100 ft left'));
  });

  // Purpose (#1133 B, G10; Francis, 2026-12-17): the pack has no rule text for familiar ground, so an ⓘ beside the switch
  // says what it does, with the familiar distance, and changes nothing.
  it('an ⓘ beside Familiar ground says what the switch does', async () => {
    tile();
    const toggle = await screen.findByRole('switch', { name: 'Familiar ground' });
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'));
    await userEvent.click(screen.getByRole('button', { name: 'About Familiar ground' }));
    const about = await screen.findByRole('dialog', { name: 'Familiar ground' });
    expect(about.querySelector('p')?.textContent).toBe('When the party knows the way, it moves at the faster pace this turn: 200 ft a turn. Next turn clears it.');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(0);
  });

  // Purpose: the switch marks this turn familiar at once, with the familiar rate, logged; the switch glows and no toast
  // tells it (92-T, on/off; #1342); a second tap takes it back.
  it('the switch marks the turn familiar, glowing with no toast, and a second tap takes it back', async () => {
    tile();
    const toggle = await screen.findByRole('switch', { name: 'Familiar ground' });
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'));
    await userEvent.click(toggle);
    expect(figure()).toBe('200 of 200 ft left');
    await waitFor(() => expect(document.querySelector('.gm-turn__familiar.reveal-glow')).not.toBeNull());
    expect(screen.queryByText('Familiar ground this turn')).toBeNull();
    await waitFor(async () => expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(true));
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(1);
    await userEvent.click(screen.getByRole('switch', { name: 'Familiar ground' }));
    await waitFor(() => expect(figure()).toBe('100 of 100 ft left'));
    expect(screen.getByRole('switch', { name: 'Familiar ground' }).getAttribute('aria-checked')).toBe('false');
    expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(false);
  });

  // Purpose: a turn already marked reads as marked; switching it off brings back the ordinary rate, with no toast (#1342).
  it('reads a mark made elsewhere, and switching off clears it with no toast', async () => {
    await db().rpc('set_turn_familiar', { campaign, party_group: 1, familiar: true });
    tile();
    await waitFor(() => expect(figure()).toBe('200 of 200 ft left'));
    await userEvent.click(screen.getByRole('switch', { name: 'Familiar ground' }));
    expect(figure()).toBe('100 of 100 ft left');
    await waitFor(async () => expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(false));
    expect(screen.queryByText('Familiar ground off')).toBeNull();
  });

  // Purpose: Next turn clears the mark and the feet, and the tile reads them again when the turn moves on.
  it('reads the mark and the feet again on a new turn', async () => {
    await db().rpc('set_turn_familiar', { campaign, party_group: 1, familiar: true });
    move({ feet: 50, seconds: 1400 });
    const view = tile();
    await waitFor(() => expect(figure()).toBe('150 of 200 ft left'));
    for (const row of world.tables.turn_states) row.closed = true;
    view.again({ step: 'turn 15', turnAt: 1500 });
    expect(screen.getByText('Dungeon, turn 15')).toBeTruthy();
    await waitFor(() => expect(figure()).toBe('100 of 100 ft left'));
    expect(screen.getByRole('switch', { name: 'Familiar ground' }).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: while the moves can't be read, the tile still says the turn's distance, never a wrong count.
  it('reads "100 ft a turn" while the moves cannot be read', async () => {
    world.failTable('grid_moves', 'offline');
    tile();
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Familiar ground' }).getAttribute('aria-checked')).toBe('false'));
    expect(figure()).toBe('100 ft a turn');
  });

  // Purpose (#2304): the feet are read again after a log line about a move on the map, from another device too, and on
  // coming back to the app; no other line reads them.
  it('reads the feet again only for a line about a move on the map, and on coming back', async () => {
    const heard: ((payload: unknown) => void)[] = [];
    const channel = world.db.channel.bind(world.db) as unknown as (name: string) => { on: (...args: unknown[]) => unknown };
    vi.spyOn(world.db, 'channel').mockImplementation(((name: string) => {
      const real = channel(name);
      const on = real.on.bind(real);
      real.on = (kind: unknown, options: unknown, onNew: unknown) => {
        if ((options as { table?: string }).table === 'events') heard.push(onNew as (payload: unknown) => void);
        return on(kind, options, onNew);
      };
      return real;
    }) as never);
    let line = 0;
    const hear = (table: string) =>
      act(async () => {
        line += 1;
        for (const tell of heard) tell({ new: { id: `line-${line}`, target_table: table, type: `${table}.update`, request_id: crypto.randomUUID() } });
        await new Promise((done) => setTimeout(done, 600));
      });
    render(
      <ToastHost>
        <CampaignLog db={db()} user={gm()} campaignId={campaign}>
          <GmTurnTile db={db()} user={gm()} campaignId={campaign} group={1} modeName="Dungeon" step="turn 14" perStep={RATE} members={PARTY} turnAt={1400} />
        </CampaignLog>
      </ToastHost>,
    );
    await waitFor(() => expect(figure()).toBe('100 of 100 ft left'));
    move({ feet: 30, seconds: 1400 });
    await hear('reminders');
    expect(figure()).toBe('100 of 100 ft left');
    await hear('grid_moves');
    expect(figure()).toBe('70 of 100 ft left');
    move({ feet: 20, seconds: 1400 });
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(figure()).toBe('50 of 100 ft left'));
    vi.restoreAllMocks();
  });

  // Purpose: with no member's speed, the GM sees what the app cannot count and what to do about it.
  it('says what is missing when no one has a speed', () => {
    tile({ members: [{ id: 'pell', name: 'Pell', speed: null }] });
    expect(screen.getByText('Dungeon, turn 14')).toBeTruthy();
    expect(screen.getByText('No speed for anyone in the group. Set a speed on a character.')).toBeTruthy();
    expect(screen.queryByText(/a turn$|left$/)).toBeNull();
  });

  // Purpose: a pack that writes its rate in words is shown as written, never turned into a number.
  it('shows a formula written in words as written', () => {
    tile({ perStep: { formula: 'as far as the torch throws its light', familiarFormula: null, unit: 'ft' } });
    expect(screen.getByText('as far as the torch throws its light')).toBeTruthy();
  });

  // Purpose: messy rates: 0 ft and 999 ft show as they are, never cut (82-12).
  it('shows 0 ft and 999 ft as they are', async () => {
    const view = tile({ members: [{ id: 'still', name: 'Still', speed: 0 }] });
    await waitFor(() => expect(figure()).toBe('0 of 0 ft left'));
    view.again({ members: [{ id: 'swift', name: 'Swift', speed: 999 }] });
    expect(figure()).toBe('999 of 999 ft left');
  });

  // Purpose: a pack with no familiar rate has nothing for the switch to change, so there is no switch.
  it('has no switch when the pack gives no familiar formula', async () => {
    tile({ perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' } });
    await waitFor(() => expect(figure()).toBe('100 of 100 ft left'));
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
