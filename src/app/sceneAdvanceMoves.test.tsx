// @vitest-environment jsdom
// The map of a step's effects, part 3: Move on (#1637, SA1 of docs/specs/scene-advance.md). The GM's whole Scene on the
// stand-in database, Move on tapped on the place page: what the move sends, what the GM sees and in what order, what is
// on the card after it, and its one Undo. Part 1, sceneAdvanceMap.test.tsx, says how the map is made and where its other
// parts are. Invented names only (hard rule 2). In plain words:
//   1. Move on makes a far end the campaign hasn't made yet, then moves; the move's check is on the card and its toast
//      says the place with its map number (#921; the move's record holds no number), the way and what follows; the time shows at the tap (#2302); one Undo puts back the place and the clock.
//   2. A Move on into another way of exploring says the new way in its toast, and its time waits for the answer (the band
//      would count it in the old way's steps); one Undo puts it back.
//   3. A Move on through a locked door says the door is open; one Undo locks it again.
//   4. A Move on into a settlement counts the treasure carried, once, after the move, and never waited for.
//   5. A Move on the database refuses puts the time back, puts nothing on the card and counts no treasure.
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { cardLines, openMoveOn, openScene, undoStep } from '../testing/stepScene.tsx';
import { chalice, drownedMill, fenRules, stepTable, TURN, underWay, type StepTable } from '../testing/stepWorlds.ts';
import { travelRow } from '../testing/travel.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The party in the Mill Hall, Wren carrying the silver chalice; Move on's list is open and the record empty. */
async function inTheHall() {
  const t = stepTable(world);
  fenRules(world, t);
  chalice(world, t);
  drownedMill(world, t, await underWay(world, t, 'creep'));
  const s = await openScene(world, t);
  const list = await openMoveOn();
  await s.record.quiet();
  s.record.lines.length = 0;
  return { t, s, list };
}

/** What a Move on changes: the clock, the place, the way of exploring and the open doors. */
const state = (t: StepTable) => ({
  clock: t.clock(),
  here: t.here(),
  mode: world.tables.expeditions[0]!.mode,
  open: world.tables.way_states.filter((w) => w.state === 'open' && !w.undone).map((w) => w.route_entry_id),
});
const BEFORE = { clock: 0, here: 'place-hall', mode: 'creep', open: [] };
/** Undo of a Move on: nothing shows back at the tap (only the band's own step does), then all of it goes back. */
const UNDONE = ['toast none', 'send event.undo', 'saved event.undo', 'band Creeping, turn 1', 'waiting none'];
/** A Move on's two requests, one command and one Undo: the move, then the callers' waiting asks closed. */
const MOVED = ['send place.moveOn', 'saved place.moveOn', 'send place.moveOn', 'saved place.moveOn'];
const treasureCounts =() => world.tables.party_xp_lines.filter((l) => !l.undone).map((l) => [l.what, l.amount]);

describe('the map of a step: Move on', () => {
  // Purpose 1.
  it('makes the place, moves, then says it: the check on the card, the toast, the time; one Undo takes it back', async () => {
    const { t, s, list } = await inTheHall();
    await s.user.click(list.getByRole('button', { name: travelRow('2. The Reed Gallery', 'walk, 10 minutes') }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual([
      'send place.fromPack',
      'band Creeping, turn 2',
      'saved place.fromPack',
      ...MOVED,
      'waiting Notices, 1 waiting',
      'toast Moved to 2. The Reed Gallery. / Walk, 1 turn. Then Lurkers, 1 in 6. [Undo]',
    ]);
    expect(s.record.readsAfter('saved place.moveOn')).toContain('scene_for_gm');
    const gallery = world.tables.places.find((p) => p.pack_entry_id === 'gallery')!;
    expect(state(t)).toEqual({ ...BEFORE, clock: TURN, here: gallery.id });
    await undoStep(s);
    expect(s.record.shown()).toEqual(UNDONE);
    expect(s.record.readsBefore('send event.undo')).toEqual(['events', 'travel_groups']);
    expect(state(t)).toEqual(BEFORE);
    // The place made on the way stays: its own line in the log, with its own Undo.
    expect(gallery.undone).toBe(false);
  });

  // Purpose 2.
  it('into another way of exploring: the toast names it, the band counts from its first step, one Undo puts it back', async () => {
    const { t, s, list } = await inTheHall();
    await s.user.click(list.getByRole('button', { name: travelRow('5. The Landing', 'walk, 20 minutes, to the Shingle Beach') }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual([
      ...MOVED,
      'waiting Notices, 2 waiting',
      'toast Moved to 5. The Landing. Now exploring by Shore walk. / Walk, 2 turns. Then Lurkers, 1 in 6. [Undo]',
      'band Shore walk, hour 1',
    ]);
    expect(state(t)).toEqual({ ...BEFORE, clock: 2 * TURN, here: 'place-landing', mode: 'shore' });
    // Players read no number (sfm-3): it is in the GM's toast alone, never in what the move saved.
    expect(JSON.stringify([world.tables.place_moves, world.tables.events.filter((e) => e.type === 'place.moveOn')])).not.toContain('5. The Landing');
    // Two lines of one check: the one that fell due in the old way's turns, and the move's own.
    expect(await cardLines(s.user)).toEqual(['Lurkers', 'Lurkers, now']);
  });

  // Purpose 2 (its Undo).
  it('into another way of exploring: one Undo puts back the way, the place and the clock', async () => {
    const { t, s, list } = await inTheHall();
    await s.user.click(list.getByRole('button', { name: travelRow('5. The Landing', 'walk, 20 minutes, to the Shingle Beach') }));
    await s.record.quiet();
    await undoStep(s);
    expect(s.record.shown()).toEqual(UNDONE);
    expect(state(t)).toEqual(BEFORE);
  });

  // Purpose 3.
  it('through a locked door: the toast says the door is open; one Undo locks it again', async () => {
    const { t, s, list } = await inTheHall();
    await s.user.click(list.getByRole('button', { name: travelRow('4. The Vault') }));
    const door = within(await screen.findByRole('dialog', { name: 'Move on: Walk to 4. The Vault' }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual([]);
    await s.user.click(door.getByRole('button', { name: 'Yes' }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual([
      'band Creeping, turn 2',
      ...MOVED,
      'waiting Notices, 1 waiting',
      'toast Moved to 4. The Vault. The vault door is open. / Walk, 1 turn. Then Lurkers, 1 in 6. [Undo]',
    ]);
    expect(state(t)).toEqual({ ...BEFORE, clock: TURN, here: 'place-vault', open: ['hall-vault'] });
    await undoStep(s);
    expect(s.record.shown()).toEqual(UNDONE);
    expect(state(t)).toEqual(BEFORE);
  });
});

describe('the map of a step: arriving at a settlement', () => {
  // Purpose 4: the count's answer is held, and the move's toast comes all the same.
  it('counts the treasure carried after the move, and never waits for the count', async () => {
    const { t, s, list } = await inTheHall();
    const counted = s.record.hold('xp.addToParty');
    await s.user.click(list.getByRole('button', { name: travelRow('3. The Eel Market', 'walk, 10 minutes') }));
    await s.record.quiet();
    const shown = s.record.shown();
    expect(shown.indexOf('send xp.addToParty')).toBeGreaterThan(shown.indexOf('saved place.moveOn'));
    expect(shown.filter((l) => l !== 'send xp.addToParty')).toEqual([
      'band Creeping, turn 2',
      ...MOVED,
      'waiting Notices, 1 waiting',
      'toast Moved to 3. The Eel Market. / Walk, 1 turn. Then Lurkers, 1 in 6. [Undo]',
    ]);
    counted();
    await s.record.quiet();
    expect(treasureCounts()).toEqual([['Silver chalice', 50]]);
    // The move's Undo is the move's own: the counted treasure stays.
    await undoStep(s);
    expect(state(t)).toEqual(BEFORE);
    expect(treasureCounts()).toEqual([['Silver chalice', 50]]);
  });

  // Purpose 5: another device moved the clock meanwhile.
  it('a refused move: nothing on the card, no treasure counted, the party where it was', async () => {
    const { t, s, list } = await inTheHall();
    Object.assign(world.tables.campaign_clocks[0]!, { seconds: 2 * TURN, version: 9 });
    await s.user.click(list.getByRole('button', { name: travelRow('3. The Eel Market', 'walk, 10 minutes') }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual(['band Creeping, turn 2', 'send place.moveOn', 'refused place.moveOn', 'band Creeping, turn 1', 'band Creeping, turn 3', "toast That's changed since. Here's the latest."]);
    expect(state(t)).toEqual({ ...BEFORE, clock: 2 * TURN });
    expect(treasureCounts()).toEqual([]);
  });
});
