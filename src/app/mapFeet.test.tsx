// @vitest-environment jsdom
// The feet left at the foot of the GM's dungeon map, and Familiar ground beside it (tsr-55, #2454; approved 2026-12-29).
// Both stood on the GM's turn tile until then (DT1, #946), and these checks came from its file. Invented campaign,
// people and rates (hard rule 2), on the stand-in database. dungeonMap.test.tsx checks the foot while a line is drawn;
// bigMapWords.test.ts checks every word of it. In plain words:
//   * the foot says how far the group can still go: the slowest member's speed through the pack's formula, less the feet
//     the group walked this turn; a step of an earlier turn, of another group or an undone one does not count;
//   * the Familiar ground switch marks the turn at once, with the familiar rate and no toast; it is logged, and a second
//     tap takes the mark back; its words are no part of the tap, and the ⓘ after them says what it does;
//   * a turn marked familiar on another device reads as marked, and a new turn reads the mark and the feet again;
//   * a mark that can't be read says so under the switch;
//   * with no member's speed, the foot says what is missing and how to fix it; a formula in words shows as written;
//     0 ft and 999 ft show as they are;
//   * with no familiar formula in the pack there is no switch;
//   * the feet are read again for a log line about a move on the map and on coming back.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DungeonMap } from './DungeonMap.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const db = () => world.db as unknown as Db;
/** The foot as read, the figure and what stands beside it. */
const foot = () => document.querySelector('.gm-map__feet')?.textContent ?? null;
const familiar = () => screen.findByRole('switch', { name: 'Familiar ground' });

const RATE: PerStepMovement = { formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' };
const PARTY: Traveller[] = [
  { id: 'wenna', name: 'Wenna', speed: 120 },
  { id: 'orrin', name: 'Orrin', speed: 100 },
  { id: 'pell', name: 'Pell', speed: null },
];

/** One level that keeps a grid of 10 by 6 squares of 5 ft, with the party's marker on it. */
beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gmId, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind: 'location', pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  entry('gt', 'The Gull Tower', { type: 'area' });
  entry('gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5 } });
  world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: null, version: 1, undone: false });
  world.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: null, width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], replaced: false, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  world.tables.grid_moves.push({ id: 'move-start', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 1300, explored: [[1, 1]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  world.signInAs(gmId);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface Drawn {
  perStep?: PerStepMovement;
  members?: Traveller[];
  turnAt?: number;
}
const theMap = (p: Drawn) => (
  <DungeonMap
    db={db()}
    user={gm()}
    campaignId={campaign}
    place={{ pack: { packId: 'pack-gull', entryId: 'gt-ground' } }}
    group={1}
    perStep={p.perStep ?? RATE}
    members={p.members ?? PARTY}
    turnAt={p.turnAt ?? 1400}
    keyOf={() => []}
    onNextTurn={() => true}
    onClose={() => undefined}
    makeCopy={async () => null}
  />
);
function open(props: Drawn = {}) {
  const draw = (p: Drawn) => <ToastHost>{theMap(p)}</ToastHost>;
  const view = render(draw(props));
  return { ...view, again: (next: Drawn) => view.rerender(draw({ ...props, ...next })) };
}

/** A walk on the map, as grid_moves keeps it. */
function move(p: { group?: number; feet: number; seconds: number; undone?: boolean }) {
  world.tables.grid_moves.push({ id: `move-${world.tables.grid_moves.length}`, campaign_id: campaign, group_number: p.group ?? 1, grid_id: 'grid-ground', kind: 'step', path: [[2, 1]], at_col: 2, at_row: 1, feet: p.feet, clock_seconds: p.seconds, explored: [], undone: p.undone ?? false, version: 1, created_at: '2026-12-17T10:01:00.000Z' });
}

describe("the feet left at the foot of the GM's map (tsr-55)", () => {
  // Purpose: the GM reads how far the party can still go this turn, from the slowest member with a speed.
  it('reads "100 of 100 ft left" from the slowest member', async () => {
    open();
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    expect((await familiar()).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: only this group's live steps of this turn count down the figure (DM4).
  it('counts down the feet walked this turn on the map', async () => {
    move({ feet: 40, seconds: 1400 });
    move({ feet: 30, seconds: 1300 });
    move({ feet: 20, seconds: 1400, group: 2 });
    move({ feet: 10, seconds: 1400, undone: true });
    open();
    await waitFor(() => expect(foot()).toBe('60 of 100 ft left'));
  });

  // Purpose: past the turn's distance the figure stops at 0.
  it('reads 0 of 100 ft left past the distance', async () => {
    move({ feet: 120, seconds: 1400 });
    open();
    await waitFor(() => expect(foot()).toBe('0 of 100 ft left'));
  });

  // Purpose (#2304): the feet are read again after a log line about a move on the map, from another device too, and on
  // coming back to the app.
  it('reads the feet again for a line about a move on the map, and on coming back', async () => {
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
    render(
      <ToastHost>
        <CampaignLog db={db()} user={gm()} campaignId={campaign}>
          {theMap({})}
        </CampaignLog>
      </ToastHost>,
    );
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    move({ feet: 30, seconds: 1400 });
    act(() => {
      for (const tell of heard) tell({ new: { id: 'line-1', target_table: 'grid_moves', type: 'party.walk', request_id: crypto.randomUUID() } });
    });
    await waitFor(() => expect(foot()).toBe('70 of 100 ft left'));
    move({ feet: 20, seconds: 1400 });
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(foot()).toBe('50 of 100 ft left'));
  });

  // Purpose: with no member's speed, the GM sees what the app cannot count and what to do about it, and no figure.
  it('says what is missing when no one has a speed', async () => {
    open({ members: [{ id: 'pell', name: 'Pell', speed: null }] });
    await waitFor(() => expect(foot()).toBe('No speed for anyone in the group. Set a speed on a character.'));
  });

  // Purpose: a pack that writes its rate in words is shown as written, never turned into a number.
  it('shows a formula written in words as written', async () => {
    open({ perStep: { formula: 'as far as the torch throws its light', familiarFormula: null, unit: 'ft' } });
    await waitFor(() => expect(foot()).toBe('as far as the torch throws its light'));
  });

  // Purpose: messy rates: 0 ft and 999 ft show as they are, never cut (82-12).
  it('shows 0 ft and 999 ft as they are', async () => {
    const view = open({ members: [{ id: 'still', name: 'Still', speed: 0 }] });
    await waitFor(() => expect(foot()).toBe('0 of 0 ft left'));
    view.again({ members: [{ id: 'swift', name: 'Swift', speed: 999 }] });
    await waitFor(() => expect(foot()).toBe('999 of 999 ft left'));
  });
});

describe('Familiar ground on the map (tsr-55; #1133 B, G10)', () => {
  // Purpose (#1133 B, G10): the pack has no rule text for familiar ground, so an ⓘ after the words says what the switch
  // does, with the familiar distance, and changes nothing.
  it('an ⓘ says what the switch does, and changes nothing', async () => {
    open();
    const toggle = await familiar();
    await userEvent.click(screen.getByRole('button', { name: 'About Familiar ground' }));
    const about = await screen.findByRole('dialog', { name: 'Familiar ground' });
    expect(about.querySelector('p')?.textContent).toBe('When the party knows the way, it moves at the faster pace this turn: 200 ft a turn. Next turn clears it.');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(0);
  });

  // Purpose (tsr-55): the words stand apart from the switch, so a tap that aims at the ⓘ and misses marks nothing.
  it('a tap on the words does not turn the switch', async () => {
    open();
    const toggle = await familiar();
    await userEvent.click(screen.getByText('Familiar ground', { selector: '.gm-map__familiar > span' }));
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(0);
  });

  // Purpose: the switch marks this turn familiar at once, with the familiar rate, logged and with no toast (92-T, on/off;
  // #1342); a second tap takes it back.
  it('the switch marks the turn familiar with no toast, and a second tap takes it back', async () => {
    open();
    await userEvent.click(await familiar());
    await waitFor(() => expect(foot()).toBe('200 of 200 ft left'));
    expect(document.querySelector('.toast')).toBeNull();
    await waitFor(async () => expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(true));
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(1);
    // A tap while the mark is still on its way is not taken, so the second one is tapped until it is.
    await waitFor(async () => {
      if ((await familiar()).getAttribute('aria-checked') === 'true') await userEvent.click(await familiar());
      expect(foot()).toBe('100 of 100 ft left');
    });
    await waitFor(async () => expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(false));
    expect((await familiar()).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose (92-8): a tap while the mark is still on its way says so and sends nothing, instead of being dropped in silence.
  it('says so when a tap comes while the mark is still saving', async () => {
    open();
    const toggle = await familiar();
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    // From the switch, not the centred pop-up.
    expect((await screen.findByText('Still saving…')).closest('.button-tip')).toBeTruthy();
    await waitFor(() => expect(foot()).toBe('200 of 200 ft left'));
    expect(world.tables.events.filter((e) => e.type === 'turn.setFamiliar')).toHaveLength(1);
  });

  // Purpose: a turn already marked reads as marked; switching it off brings back the ordinary rate, with no toast (#1342).
  it('reads a mark made elsewhere, and switching off clears it with no toast', async () => {
    await db().rpc('set_turn_familiar', { campaign, party_group: 1, familiar: true });
    open();
    await waitFor(() => expect(foot()).toBe('200 of 200 ft left'));
    await userEvent.click(await familiar());
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    await waitFor(async () => expect(await loadTurnFamiliar(db(), campaign, 1)).toBe(false));
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose: Next turn clears the mark and the feet, and the map opened on the new turn reads both again.
  it('reads the mark and the feet again on a new turn', async () => {
    await db().rpc('set_turn_familiar', { campaign, party_group: 1, familiar: true });
    move({ feet: 50, seconds: 1400 });
    open();
    await waitFor(() => expect(foot()).toBe('150 of 200 ft left'));
    cleanup();
    for (const row of world.tables.turn_states) row.closed = true;
    open({ turnAt: 1500 });
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    expect((await familiar()).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: a mark that can't be read is told under the switch, so "off" is not taken for the truth; the map still opens,
  // at the ordinary rate.
  it('says when the mark could not be read', async () => {
    world.failTable('turn_states', 'offline');
    open();
    expect(await screen.findByText("The familiar mark didn't load.")).toBeTruthy();
    expect(foot()).toBe('100 of 100 ft left');
  });

  // Purpose: a pack with no familiar rate has nothing for the switch to change, so there is no switch and no ⓘ.
  it('has no switch when the pack gives no familiar formula', async () => {
    open({ perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' } });
    await waitFor(() => expect(foot()).toBe('100 of 100 ft left'));
    expect(screen.queryByRole('switch', { name: 'Familiar ground' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'About Familiar ground' })).toBeNull();
  });
});
