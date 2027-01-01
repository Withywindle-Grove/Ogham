// @vitest-environment jsdom
// Relocate party with its turns (#2387; mbm-3, mbm-4; docs/specs/big-test-repairs.md, BT8), beside the real time strip on
// the stand-in database. The page's own part (the red button, ✕, 0 turns, a split party): gmPlacePage.test.tsx. Invented
// places, rules and people. In plain words:
//   - The pop-up opens on the time of the way there, a place two ways off too, and asks nothing of a shut lock.
//   - 3 turns move the party and the clock in one place.moveOn however fast it is tapped twice, with the encounter check;
//     the lock stays shut; one Undo takes back all of it, the marker set down in the room first.
//   - A marker that can't be taken back leaves the move too, and says why.
//   - A straight way past a place with its own check moves with that place's chance; into a place with none, no check.
//   - Ways that can't be read: it says so and opens on 0; with turns it reads them again and moves nobody if it can't.
//   - Without the strip it says where it works, and at the limits of the number it says why.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadMoveOn } from '../modules/expedition/moveOnWays.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MOVE_ON_NO_STRIP, MOVE_ON_UNREAD } from './MoveOn.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';
import { useRelocate } from './useRelocate.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const TURN = 600;

/** The party at the Jetty of an invented pack, in a creeping mode (Lurkers every 2 turns, 1 in 6). */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-11-14T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'lurk', name: 'Lurkers', icon: 'monster', kind: 'check', checkId: 'lurk' }],
          checks: [{ id: 'lurk', name: 'Lurkers', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: {} }],
          movement: {},
        },
      ],
    },
  });
  pack('pack-mere', 'Mere Tower', 'adventure');
  entry('pack-mere', 'location', 'jetty', 'The Jetty', { key: '1' });
  entry('pack-mere', 'location', 'islet', 'The Islet', { key: '2' });
  entry('pack-mere', 'location', 'cave', 'The Sea Cave', { key: '3' });
  entry('pack-mere', 'location', 'weir', 'The Weir', { key: '4', encounterCheck: { chance: { die: 'd6', on: [1, 2] } } });
  entry('pack-mere', 'location', 'shrine', 'The Shrine', { key: '5', encounterCheck: { none: true } });
  entry('pack-mere', 'route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: { value: 1, unit: 'turn' }, locked: {} });
  entry('pack-mere', 'route', 'islet-shrine', 'islet-shrine', { from: 'islet', to: 'shrine', travel: { value: 1, unit: 'turn' } });
  entry('pack-mere', 'route', 'cave-jetty', 'cave-jetty', { from: 'cave', to: 'jetty', travel: { value: 2, unit: 'turn' }, barrier: { name: 'the weir’s gap', extraTurns: 2, through: 'weir', note: '' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-jetty', campaign_id: campaign, name: 'The Jetty', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: 'jetty', pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-jetty', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-jetty', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  return { campaign, expedition, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}
type Table = Awaited<ReturnType<typeof table>>;
type Asked = Parameters<typeof useRelocate>[0];

const place = (entryId: string, name: string): PackPlace => ({ packId: 'pack-mere', packName: 'Mere Tower', packKind: 'adventure', entryId, name, type: 'location', parentId: null, key: null, hex: null, settlement: false, terrain: null });
const ISLET = place('islet', 'The Islet');
const CAVE = place('cave', 'The Sea Cave');
const SHRINE = place('shrine', 'The Shrine');

const setDown = vi.fn(async () => true);
const reads = (t: Table) => () => loadMoveOn(world.db as unknown as Db, t.campaign, t.expedition);

function Button({ t, to, more = {} }: { t: Table; to: PackPlace; more?: Partial<Asked> }) {
  const blocked = useBlockedSheet();
  const [readWays] = useState(() => reads(t));
  const relocate = useRelocate({ db: world.db as unknown as Db, reading: to, words: 'Relocate party', split: false, refused: () => false, mode: 'dungeon', units: TEST_UNITS, places: [], chain: [], readWays, explain: blocked.explain, setDown, mark: async () => null, ...more });
  return (
    <>
      <button type="button" onClick={() => void relocate.tap()}>
        Ask
      </button>
      {relocate.sheet}
      {blocked.sheet}
    </>
  );
}

function open(t: Table, to: PackPlace, more: Partial<Asked> = {}, strip = true) {
  setDown.mockClear();
  render(
    <ToastHost>
      <SceneMoveProvider>
        {strip && <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />}
        <Button t={t} to={to} more={more} />
      </SceneMoveProvider>
    </ToastHost>,
  );
  return userEvent.setup();
}
async function ask(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Ask' }));
  return within(await screen.findByRole('dialog', { name: 'Turns of travel' }));
}
const number = (sheet: ReturnType<typeof within>) => sheet.getByRole('group', { name: 'turns of travel' }).querySelector('output')!.textContent;

const clock = (t: Table) => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds);
const moves = () => world.tables.place_moves.filter((m) => !m.undone);
const hereNow = () => {
  const visit = world.tables.group_places.find((g) => g.group_number === 1 && !g.moved_on && !g.undone);
  return world.tables.places.find((p) => p.id === visit?.place_id)?.pack_entry_id;
};
const undo = async (user: ReturnType<typeof userEvent.setup>) => user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);

describe('Relocate party, with its turns', () => {
  // Purpose (mbm-3, mbm-4): the way's own turns are suggested; three turns are one Move on of three, however fast the
  // button is tapped twice, its encounter check due; the lock on the way is not asked about and no way is opened.
  it('moves the party and the clock by the turns picked, in one move, and the check follows', async () => {
    const t = await table();
    const before = clock(t);
    const user = open(t, ISLET);
    const sheet = await ask(user);
    expect(number(sheet)).toBe('1');
    expect(moves()).toHaveLength(0);
    await user.click(sheet.getByRole('button', { name: 'More turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'More turns of travel' }));
    await user.dblClick(sheet.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect(moves()[0]).toMatchObject({ turns: 3, seconds: 3 * TURN, way_by: null });
    expect(clock(t)).toBe(before + 3 * TURN);
    expect(hereNow()).toBe('islet');
    expect(world.tables.way_states).toHaveLength(0);
    expect(setDown).not.toHaveBeenCalled();
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByRole('button', { name: 'Miss, Lurkers, now' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull();
    expect(moves()).toHaveLength(1);
  }, 30000);

  // Purpose (mbm-4): a place two ways off has the sum of both; into a place whose rule is no check, none falls due from
  // the move.
  it('a place two ways off: the sum, and no check into a place that has none', async () => {
    const t = await table();
    const user = open(t, SHRINE);
    const sheet = await ask(user);
    expect(number(sheet)).toBe('2');
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(hereNow()).toBe('shrine'));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('2 turns.'));
    expect(screen.queryByRole('button', { name: 'Miss, Lurkers, now' })).toBeNull();
  }, 30000);

  // Purpose: a straight way past another place moves with that place's own chance, as Move on's row does.
  it('a straight way past a place with its own check takes its chance', async () => {
    const t = await table();
    const user = open(t, CAVE);
    const sheet = await ask(user);
    expect(number(sheet)).toBe('4');
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('4 turns. Then Lurkers, with the Weir’s chance: 2 in 6.'));
  }, 30000);

  // Purpose (hard rule 4; "one Undo takes it all back"): the toast's Undo takes back the party's place and the time
  // together. The marker is asked for once, after the move; this map has none to put down.
  it('one Undo takes back the party and the clock', async () => {
    const t = await table();
    const before = clock(t);
    const mark = vi.fn(async () => null);
    const user = open(t, ISLET, { mark });
    await user.click((await ask(user)).getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(moves()).toHaveLength(1));
    await waitFor(() => expect(mark).toHaveBeenCalledTimes(1));
    await undo(user);
    await waitFor(() => expect(moves()).toHaveLength(0));
    expect(clock(t)).toBe(before);
    expect(hereNow()).toBe('jetty');
  }, 30000);

  // Purpose: a marker whose Undo is refused stops the Undo there, with its reason: the party is never back at the old
  // place with its marker in the new room.
  it('a marker that can’t be taken back leaves the move as it is and says why', async () => {
    const t = await table();
    const user = open(t, ISLET, { mark: async () => ({ name: 'party.place', target: { table: 'grid_moves', id: 'gone' } }) });
    await user.click((await ask(user)).getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(moves()).toHaveLength(1));
    await undo(user);
    await waitFor(() => expect(document.querySelector('.toast--error, .toast[role="alert"]')).toBeTruthy());
    expect(moves()).toHaveLength(1);
  }, 30000);

  // Purpose (honest): ways that can't be read are said, never passed off as "no way"; at 0 the party can still go at
  // once; with turns they are read again, and nobody moves while they can't be.
  it('says the ways can’t be read, and moves nobody with turns until they can', async () => {
    const t = await table();
    const user = open(t, ISLET, { readWays: async () => null });
    const sheet = await ask(user);
    expect(await screen.findByText(MOVE_ON_UNREAD)).toBeTruthy();
    expect(number(sheet)).toBe('0');
    await user.click(sheet.getByRole('button', { name: 'More turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    expect(moves()).toHaveLength(0);
    await user.click(sheet.getByRole('button', { name: 'Less turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(setDown).toHaveBeenCalledTimes(1));
    expect(moves()).toHaveLength(0);
  }, 30000);

  // Purpose (hard rule 10): − at 0 says what 0 means; with no time strip to move by, the button says where it works.
  it('says why at 0, and without the time strip', async () => {
    const t = await table();
    const user = open(t, ISLET, {}, false);
    const sheet = await ask(user);
    await user.click(sheet.getByRole('button', { name: 'Less turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Less turns of travel' }));
    expect(await screen.findByText('With 0 turns the party is there at once and no time passes.')).toBeTruthy();
    // The next tap closes what was said; then the number goes up.
    await user.click(sheet.getByRole('button', { name: 'More turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'More turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    expect(await screen.findByText(MOVE_ON_NO_STRIP)).toBeTruthy();
  }, 30000);

  // Purpose (#2387, 5 and 7): a split party's group goes at once; what refuses a move is asked before anything opens.
  it('opens no pop-up for a split party, nor where the party can’t be moved', async () => {
    const t = await table();
    const user = open(t, ISLET, { split: true }, false);
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(setDown).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    const again = open(t, ISLET, { refused: () => true }, false);
    await again.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(setDown).not.toHaveBeenCalled();
  });
});
