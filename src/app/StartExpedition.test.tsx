// @vitest-environment jsdom
// Start expedition's sheet on its own (scene-build SB2, scn-9; #1695; page 97, 97-G55 and 97-H17, approved 2026-12-22).
// Invented packs, places and modes. What it checks, in plain words:
//   * the sheet asks Where first; Start with nothing picked says why and starts nothing;
//   * the ways of exploring show only for a place with no mark on it or above it, start on what the place says (Point to
//     point where it has a way on, #2296), and hand the GM's way to Start; a marked place has no such row and hands none;
//   * no way shows, and Start says so, until the campaign's rules and the place's ways on are read (#1227, #2296);
//   * a failed read says so and can be tried again.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { POINT_TO_POINT_ID, type Mode } from '../modules/expedition/modes.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { pickListedPlace, typePlace } from '../testing/pickPlace.ts';
import { StartExpedition, type StartPick } from './StartExpedition.tsx';

const mode = (id: string, name: string, unit: string) => ({ id, name, step: { value: 1, unit }, pace: unit === 'turn' ? 'turn' : 'day' }) as Mode;
const MODES = [mode('cellars', 'Cellars', 'turn'), mode('wild', 'Day by day', 'day')];

let world: FakeWorld;
let campaign: string;

beforeEach(() => {
  world = createFakeDb();
  forgetPackPlaces();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  world.tables.packs.push({ id: 'pack-isle', owner_user_id: gm, campaign_id: null, name: 'Saltwick Isle', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-isle', campaign_id: campaign, pack_id: 'pack-isle', pack_name: 'Saltwick Isle', option_choices: {}, overrides: {}, priority: 1 });
  const places = [
    { id: 'harbour', name: 'The Drowned Harbour', type: 'area', parentId: null },
    { id: 'anchorage', name: 'The Anchorage', type: 'location', parentId: 'harbour' },
    { id: 'jetty', name: 'The Jetty', type: 'location', parentId: 'harbour', key: '10' },
    { id: 'wreck', name: 'The Wreck', type: 'location', parentId: 'harbour', key: '2', exploration: 'waterborne' },
  ];
  for (const data of places) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-isle', kind: 'location', pack_entry_id: data.id, name: data.name, data });
});

afterEach(cleanup);

/** A way between two of the isle's places. */
function addRoute(data: { from: string; to: string; onlyAfter?: { note: string } }) {
  const id = `${data.from}-${data.to}`;
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-isle', kind: 'route', pack_entry_id: id, name: id, data: { id, name: id, travel: { value: 1, unit: 'turn' }, ...data } });
}

/** A read that fails, whatever is asked of it. */
function noAnswer(): unknown {
  const query: Record<string, unknown> = { then: (done: (value: unknown) => void) => done({ data: null, error: { message: 'no answer' } }) };
  for (const step of ['select', 'eq', 'order', 'in', 'range']) query[step] = () => query;
  return query;
}

function show(props: { modes?: readonly Mode[] | null; db?: Db } = {}) {
  const started: StartPick[] = [];
  const asked = { rules: 0 };
  const sheetOf = (modes: readonly Mode[] | null) => (
    <StartExpedition db={props.db ?? world.db} campaignId={campaign} modes={modes} recent={[]} onReadRules={() => (asked.rules += 1)} onStart={(pick) => started.push(pick)} onClose={() => undefined} />
  );
  const drawn = render(sheetOf(props.modes === undefined ? MODES : props.modes));
  return { user: userEvent.setup(), started, asked, sheet: within(screen.getByRole('dialog', { name: 'Start expedition' })), read: (modes: readonly Mode[]) => drawn.rerender(sheetOf(modes)) };
}

const WHERE = /^Where: /;
const wayRow = () => screen.queryByRole('group', { name: 'Way of exploring' });
const chosen = () => within(screen.getByRole('group', { name: 'Way of exploring' })).getAllByRole('button', { pressed: true }).map((b) => b.textContent);
/** The words of the pop-up a blocked Start opens, its reason and why; Escape closes the pop-up again. */
async function why(user: ReturnType<typeof userEvent.setup>) {
  const words = [...(await screen.findByRole('status')).children].map((line) => line.textContent);
  await user.keyboard('{Escape}');
  return words;
}
const told = (pick: StartPick | undefined) => pick && { words: pick.words, mode: pick.mode.id, exploration: pick.exploration };

describe("Start expedition's sheet", () => {
  // Purpose: it opens on Where alone: no title drawn, no way of exploring yet, and Start the sheet's accent.
  it('asks Where first', async () => {
    const { sheet } = show();
    expect(sheet.getByRole('button', { name: 'Where: Pick a Location' }).textContent).toBe('Pick a Location');
    expect(sheet.queryByRole('heading')).toBeNull();
    expect(wayRow()).toBeNull();
    expect(sheet.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Where: Pick a Location', 'Start']);
    expect(sheet.getByRole('button', { name: 'Start' }).className).toContain('button-primary');
  });

  // Purpose: Start with nothing picked stays a button, says why in a pop-up, and starts nothing.
  it('Start with nothing picked explains and starts nothing', async () => {
    const { user, sheet, started } = show();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(await why(user)).toEqual(['Pick a Location first', 'An expedition starts at a Location.']);
    expect(started).toEqual([]);
  });

  // Purpose (#821): the Locations are by number as a number, then those with none, by name.
  it('lists the Locations by number, then by name', async () => {
    const { user, sheet } = show();
    await pickListedPlace(user, ['The Drowned Harbour'], WHERE, sheet);
    const harbour = within(screen.getByRole('region', { name: 'The Drowned Harbour' }));
    expect(harbour.getAllByRole('button', { pressed: false }).map((b) => b.textContent?.trim())).toEqual(['2 The Wreck Location', '10 The Jetty Location', 'The Anchorage Location']);
  });

  // Purpose (#2296): a place with a way on starts on Point to point; Start stores point to point's method and no way. The
  // GM's tap on Wilderness is kept as a way, with its own mode. The words before the row are gone; its spoken name stays.
  it('starts on Point to point where the place has a way on, and stores it as the method alone', async () => {
    addRoute({ from: 'jetty', to: 'anchorage' });
    const { user, sheet, started } = show();
    await pickListedPlace(user, ['The Drowned Harbour', 'The Jetty'], WHERE, sheet);
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(chosen()).toEqual(['Point to point']);
    expect(sheet.queryByText('Way of exploring')).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[0])).toMatchObject({ mode: POINT_TO_POINT_ID, exploration: null });
    await user.click(sheet.getByRole('button', { name: 'Wilderness' }));
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[1])).toMatchObject({ mode: 'wild', exploration: 'wilderness' });
  });

  // Purpose (#2296): a way that is not open yet is no way on, so the row starts on Wilderness; the GM's own tap on Point to
  // point is the method, and no way is kept for it.
  it('starts on Wilderness where the one way is not open yet; a tap picks Point to point', async () => {
    addRoute({ from: 'jetty', to: 'anchorage', onlyAfter: { note: 'Once the bell is rung.' } });
    const { user, sheet, started } = show();
    await pickListedPlace(user, ['The Drowned Harbour', 'The Jetty'], WHERE, sheet);
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(chosen()).toEqual(['Wilderness']);
    await user.click(sheet.getByRole('button', { name: 'Point to point' }));
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[0])).toMatchObject({ mode: POINT_TO_POINT_ID, exploration: null });
  });

  // Purpose (#2296): while the place's ways can't be read the row is not shown and Start says so, never a guess; Try again
  // reads them, for the place already picked.
  it("says when the place's ways couldn't be read, and tries again", async () => {
    addRoute({ from: 'jetty', to: 'anchorage' });
    let failing = true;
    const db = new Proxy(world.db, { get: (of, key) => (key === 'from' ? (table: string) => (failing && table === 'way_states' ? noAnswer() : of.from(table as never)) : Reflect.get(of, key)) }) as Db;
    const { user, sheet, started } = show({ db });
    await pickListedPlace(user, ['The Drowned Harbour', 'The Jetty'], WHERE, sheet);
    expect(await sheet.findByText(/The places couldn't be read\. Check your connection\./)).toBeTruthy();
    expect(wayRow()).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(await why(user)).toEqual(["Can't start yet", "The places couldn't be read. Try again above."]);
    expect(started).toEqual([]);
    failing = false;
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(chosen()).toEqual(['Point to point']);
    expect(sheet.queryByText(/couldn't be read/)).toBeNull();
  });

  // Purpose (#2296; review): a read that throws is one that failed: the sheet says so, with Try again.
  it("says when the read of the place's ways throws", async () => {
    const db = new Proxy(world.db, { get: (of, key) => (key === 'from' ? (table: string) => { if (table === 'way_states') throw new Error('no answer'); return of.from(table as never); } : Reflect.get(of, key)) }) as Db;
    const { user, sheet } = show({ db });
    await pickListedPlace(user, ['The Drowned Harbour', 'The Jetty'], WHERE, sheet);
    expect(await sheet.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(wayRow()).toBeNull();
  });

  // Purpose: a place with no mark and no way on asks the way and starts on Wilderness, one of four choices; Start with no
  // tap has that way's mode, and hands no choice of the GM's, so a dungeon inside the place keeps its own way (the review
  // of #1695).
  it('asks the way of a place with no mark, and starts on Wilderness where it has no way on', async () => {
    const { user, sheet, started } = show();
    await pickListedPlace(user, ['The Drowned Harbour', 'The Anchorage'], WHERE, sheet);
    expect(await sheet.findByRole('button', { name: 'Where: The Anchorage, The Drowned Harbour' })).toBeTruthy();
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(within(wayRow()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
    expect(chosen()).toEqual(['Wilderness']);
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[0])).toMatchObject({ mode: 'wild', exploration: null });
  });

  // Purpose: the GM's tap is the way Start hands on, with its mode; another place picked after it starts the row again.
  it("hands on the GM's tap, and starts again for another place", async () => {
    const { user, sheet, started } = show();
    await pickListedPlace(user, ['The Drowned Harbour', 'The Anchorage'], WHERE, sheet);
    await user.click(await sheet.findByRole('button', { name: 'Dungeon' }));
    expect(chosen()).toEqual(['Dungeon']);
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[0])).toMatchObject({ mode: 'cellars', exploration: 'dungeon' });
    await pickListedPlace(user, ['The Drowned Harbour', 'The Jetty'], WHERE, sheet);
    await sheet.findByRole('button', { name: 'Where: 10. The Jetty, The Drowned Harbour' });
    expect(chosen()).toEqual(['Wilderness']);
  });

  // Purpose (scn-12): a place the pack marks has no row, and Start hands no way of the GM's, so no choice is kept for it.
  it('asks nothing of a marked place, and hands no way', async () => {
    const { user, sheet, started } = show();
    await pickListedPlace(user, ['The Drowned Harbour', 'The Wreck'], WHERE, sheet);
    await sheet.findByRole('button', { name: 'Where: 2. The Wreck, The Drowned Harbour' });
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(told(started[0])).toMatchObject({ mode: 'wild', exploration: null });
    expect(wayRow()).toBeNull();
  });

  // Purpose: a typed place asks the way too, and Start hands its name as typed.
  it('asks the way of a typed place', async () => {
    const { user, sheet, started } = show();
    await typePlace(user, 'Bog Ford', WHERE, sheet);
    await user.click(await sheet.findByRole('button', { name: 'Waterborne' }));
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(started[0]!.place).toEqual({ kind: 'other', name: 'Bog Ford' });
    expect(told(started[0])).toEqual({ words: 'Bog Ford', mode: 'wild', exploration: 'waterborne' });
  });

  // Purpose (#1227): before the campaign's rules are read the sheet shows no way of exploring and Start says why; the row
  // comes when they are, for the place already picked.
  it("shows no way of exploring before the campaign's rules are read", async () => {
    const { user, sheet, started, asked, read } = show({ modes: null });
    await pickListedPlace(user, ['The Drowned Harbour', 'The Anchorage'], WHERE, sheet);
    await sheet.findByRole('button', { name: 'Where: The Anchorage, The Drowned Harbour' });
    expect(wayRow()).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(await why(user)).toEqual(["Can't start yet", "The campaign's rules aren't read yet. Try again in a moment."]);
    expect(started).toEqual([]);
    // The tap asked for the rules again.
    expect(asked.rules).toBe(1);
    read(MODES);
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(chosen()).toEqual(['Wilderness']);
  });

  // Purpose: where the GM's earlier choices can't be read the sheet says so and starts nothing; Try again reads them.
  it("says when the places couldn't be read, and tries again", async () => {
    let failing = true;
    const db = new Proxy(world.db, { get: (of, key) => (key === 'from' ? (table: string) => (failing && table === 'exploration_choices' ? noAnswer() : of.from(table as never)) : Reflect.get(of, key)) }) as Db;
    const { user, sheet, started } = show({ db });
    expect(await sheet.findByText(/The places couldn't be read\. Check your connection\./)).toBeTruthy();
    await typePlace(user, 'Bog Ford', WHERE, sheet);
    await user.click(sheet.getByRole('button', { name: 'Start' }));
    expect(await why(user)).toEqual(["Can't start yet", "The places couldn't be read. Try again above."]);
    expect(started).toEqual([]);
    failing = false;
    await user.click(sheet.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(wayRow()).toBeTruthy());
    expect(sheet.queryByText(/couldn't be read/)).toBeNull();
  });
});
