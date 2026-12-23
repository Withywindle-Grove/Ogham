// @vitest-environment jsdom
// A door's pop-up (DT4, #950; spec dungeon-turn, "A door", user stories 38-42; frame 82-8, approved 2026-12-10), clicked
// through against the stand-in database, with Move on beside it as the place page puts it. Invented places, doors,
// actions and people (hard rule 2). The tests, purpose first:
//   - The pop-up names the door between two places, titles it by its state, and offers the four Doors actions by the
//     setting's names; Force it asks who (the first character chosen), shows its chance with its die, and Opens / Stays
//     shut.
//   - Opens keeps the door open for the campaign (logged), with a toast naming who; its Undo shuts it again.
//   - Stays shut writes nothing and closes the pop-up.
//   - Spike it open spikes the door at once, with Undo.
//   - Listen shows who and its chance and asks nothing; an action the setting lacks keeps the app's name and "No roll".
//   - A lock is never only a key (elb-6): a locked door the pop-up opened asks Move on's "Do they get through?" no more,
//     and a lock Move on let the party through reads as an open door in the pop-up; one not opened still asks.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readPlayerActions } from '../modules/expedition/playerActions.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { travelProps, travelRow } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { DoorWiring } from './DoorPopUp.tsx';
import { MoveOnWiring } from './MoveOn.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';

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

/** The setting's Doors actions, as an invented pack writes them; Listen and Spike carry no chance, Pick the lock is missing. */
const ACTIONS = readPlayerActions([
  {
    exploration: {
      playerActions: [
        { id: 'listen', name: 'Ear to the wood', group: 'Doors', chance: { die: 'd6', on: [1] } },
        { id: 'force', name: 'Shoulder the door', group: 'Doors', chance: { die: 'd8', on: [1, 2] } },
        { id: 'spike', name: 'Wedge it open', group: 'Doors' },
      ],
    },
  },
]);

/**
 * A campaign at the Gull Tower: the party (Orrin and Wenna) stands on the landing. From it: 3. Chapel, behind a locked
 * door (opened by the Brass key, which nobody carries); 4. Vestry, behind a stuck door.
 */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Gull Tower', gm);
  const orrin = world.addCharacter(campaign, 'Orrin', { ownerId: sam });
  world.addMember(campaign, sam, 'player', orrin);
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-12-11T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', { exploration: { modes: [{ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {} }] } });
  pack('pack-gull', 'The Gull Tower', 'adventure');
  for (const [id, key, name] of [['landing', '', 'The landing'], ['chapel', '3', 'Chapel'], ['vestry', '4', 'Vestry']] as const) {
    entry('pack-gull', 'location', id, name, { type: 'location', ...(key ? { key } : {}) });
  }
  entry('pack-gull', 'item', 'brass-key', 'Brass key', { category: 'gear' });
  const walk = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
  entry('pack-gull', 'route', 'to-chapel', 'to-chapel', { from: 'landing', to: 'chapel', type: 'door', travel: walk, locked: { keyItemId: 'brass-key', note: 'Studded oak.' } });
  entry('pack-gull', 'route', 'to-vestry', 'to-vestry', { from: 'landing', to: 'vestry', type: 'door', travel: walk });
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-landing', campaign_id: campaign, name: 'The landing', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-gull', pack_entry_id: 'landing', pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-landing', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-landing', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { gm, campaign, expedition, user };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The door's pop-up for one door, and Move on beside it; each opens again by its button. */
function Page({ t, route = 'to-chapel', there = '3. Chapel', moveOn = false }: { t: Table; route?: string; there?: string; moveOn?: boolean }) {
  const [door, setDoor] = useState(!moveOn);
  const [ways, setWays] = useState(moveOn);
  return (
    <ToastHost>
      <SceneMoveProvider>
        <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Gull Tower', role: 'gm', line: null }} />
        <button type="button" onClick={() => setDoor(true)}>
          Open the door
        </button>
        <button type="button" onClick={() => setWays(true)}>
          Open Move on
        </button>
        {door && (
          <DoorWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} packId="pack-gull" route={route} here="the landing" there={there} characters={['Orrin', 'Wenna']} actions={ACTIONS} onClose={() => setDoor(false)} />
        )}
        {ways && <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} {...travelProps} onClose={() => setWays(false)} onBlocked={() => undefined} onMoved={() => setWays(false)} />}
      </SceneMoveProvider>
    </ToastHost>
  );
}

const doorRows = (t: Table) => world.tables.door_states.filter((d) => d.campaign_id === t.campaign && !d.undone).map((d) => [d.route_entry_id, d.state]);
/** The chance line, read whole (its die glyph splits the words). */
const chanceOf = (door: ReturnType<typeof within>) => door.getByText((_: string, el: Element | null) => el?.classList.contains('door-pop__chance') === true);
const popUp = async (title: string | RegExp) => within(await screen.findByRole('dialog', { name: title }));

describe('the door pop-up (82-8)', () => {
  it('names the door, titles it by its state, and offers the four actions; Force it asks who, with its chance and die', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const door = await popUp(/A locked door/);
    expect(door.getByText('Door between the landing and 3. Chapel')).toBeTruthy();
    const actions = within(door.getByRole('group', { name: 'What they do' }));
    expect(actions.getAllByRole('button').map((b) => b.textContent)).toEqual(['Ear to the wood', 'Shoulder the door', 'Pick the lock', 'Wedge it open']);
    expect(door.queryByText('Opens')).toBeNull();
    await user.click(actions.getByRole('button', { name: 'Shoulder the door' }));
    expect(door.getByText('Shoulder the door: who?')).toBeTruthy();
    const who = within(door.getByRole('group', { name: 'Shoulder the door: who?' }));
    expect(who.getByRole('button', { name: 'Orrin' }).getAttribute('aria-pressed')).toBe('true');
    expect(who.getByRole('button', { name: 'Wenna' }).getAttribute('aria-pressed')).toBe('false');
    const chance = chanceOf(door);
    expect(chance.textContent).toBe('Opens on 1–2 on d8');
    expect(chance.querySelector('svg[data-die="8"]')).not.toBeNull();
    expect(door.getByRole('button', { name: 'Opens' })).toBeTruthy();
    expect(door.getByRole('button', { name: 'Stays shut' })).toBeTruthy();
    // No accent in the pop-up (82-8): the answers are the GM's.
    expect(door.queryAllByRole('button').filter((b) => b.className.includes('button-primary'))).toEqual([]);
  }, 30000);

  // The toast's Undo is tapped while the toast stands (any tap elsewhere closes it, page 92 part 2, ⚑ 9); the door is
  // then opened again to see the open door's pop-up.
  it('Opens keeps the door open for the campaign, logged with a toast naming who; its Undo shuts it again', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const shoulder = async (door: Awaited<ReturnType<typeof popUp>>) => {
      await user.click(door.getByRole('button', { name: 'Shoulder the door' }));
      await user.click(door.getByRole('button', { name: 'Wenna' }));
      await user.click(door.getByRole('button', { name: 'Opens' }));
      await waitFor(() => expect(doorRows(t)).toEqual([['to-chapel', 'open']]));
    };
    await shoulder(await popUp(/A locked door/));
    expect(world.tables.events.some((e) => e.type === 'door.setState' && e.target_table === 'door_states')).toBe(true);
    expect(await screen.findByText('Wenna opened the door to 3. Chapel.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(doorRows(t)).toEqual([]));
    await user.click(screen.getByRole('button', { name: 'Open the door' }));
    await shoulder(await popUp(/A locked door/));
    await user.click(screen.getByRole('button', { name: 'Open the door' }));
    await popUp(/An open door/);
  }, 30000);

  it('Stays shut writes nothing and closes the pop-up', async () => {
    const t = await table();
    render(<Page t={t} route="to-vestry" there="4. Vestry" />);
    const user = userEvent.setup();
    const door = await popUp(/A stuck door/);
    await user.click(door.getByRole('button', { name: 'Shoulder the door' }));
    await user.click(door.getByRole('button', { name: 'Stays shut' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /A stuck door/ })).toBeNull());
    expect(doorRows(t)).toEqual([]);
  }, 30000);

  it('Spike it open spikes the door at once, with Undo', async () => {
    const t = await table();
    render(<Page t={t} route="to-vestry" there="4. Vestry" />);
    const user = userEvent.setup();
    const door = await popUp(/A stuck door/);
    await user.click(door.getByRole('button', { name: 'Wedge it open' }));
    await waitFor(() => expect(doorRows(t)).toEqual([['to-vestry', 'spiked']]));
    expect(await screen.findByText('The party spiked the door to 4. Vestry open.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(doorRows(t)).toEqual([]));
  }, 30000);

  it('Listen shows who and its chance and asks nothing; an action the setting lacks reads "No roll"', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const door = await popUp(/A locked door/);
    await user.click(door.getByRole('button', { name: 'Ear to the wood' }));
    expect(door.getByText('Ear to the wood: who?')).toBeTruthy();
    expect(chanceOf(door).textContent).toBe('Hears on 1 on d6');
    expect(door.queryByRole('button', { name: 'Opens' })).toBeNull();
    await user.click(door.getByRole('button', { name: 'Pick the lock' }));
    expect(chanceOf(door).textContent).toBe('No roll');
    expect(door.getByRole('button', { name: 'Opens' })).toBeTruthy();
  }, 30000);
});

// The review fix round of PR 973, purpose first:
//   - The four actions sit in two equal columns, and the chance line starts with its die (82-8).
//   - A locked door names its key and who in the party carries it, as Move on does (Francis, 11 Dec 2026); a locked
//     door once open, and a stuck door, say nothing of a key.
describe('the door pop-up after the review (82-8; Francis, 11 Dec 2026)', () => {
  it('sets the four actions in two equal columns, and starts the chance line with its die', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const door = await popUp(/A locked door/);
    expect(door.getByRole('group', { name: 'What they do' }).className).toContain('button-row--grid');
    await user.click(door.getByRole('button', { name: 'Shoulder the door' }));
    const line = chanceOf(door).querySelector('.roll-row');
    expect(line?.firstElementChild?.matches('svg[data-die="8"]')).toBe(true);
  }, 30000);

  it('names a locked door\'s key and that no one carries it; an open or stuck door says nothing of a key', async () => {
    const t = await table();
    const { unmount } = render(<Page t={t} />);
    const door = await popUp(/A locked door/);
    expect((await door.findByText('Brass key')).tagName).toBe('STRONG');
    expect(door.getByText(/No one in the party carries it\./)).toBeTruthy();
    unmount();
    world.tables.way_states.push({ id: 'way-open', campaign_id: t.campaign, pack_id: 'pack-gull', route_entry_id: 'to-chapel', state: 'open', label: null, undone: false, version: 1, created_by: t.gm, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z' });
    const second = render(<Page t={t} />);
    expect((await popUp(/An open door/)).queryByText(/Opens with the/)).toBeNull();
    second.unmount();
    render(<Page t={t} route="to-vestry" there="4. Vestry" />);
    expect((await popUp(/A stuck door/)).queryByText(/Opens with the/)).toBeNull();
  }, 30000);

  it('names who in the party carries a locked door\'s key', async () => {
    const t = await table();
    const wenna = world.addCharacter(t.campaign, 'Wenna', {});
    world.tables.inventory_lines.push({
      id: 'line-brass-key', campaign_id: t.campaign, location_id: null, actor_id: wenna, library_entry_id: 'entry-item-brass-key', name: 'Brass key', category: 'gear', weight_coin: null, slots: null, stack: 1,
      container_line_id: null, equipped: false, cost: '', notes: '', item_data: {}, source_pack_id: 'pack-gull', source_entry_id: 'brass-key', charges_left: null, charges_hidden: false, charges_used: 0,
      spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, qty: 1, how_got: 'found', created_at: '2026-12-11T00:00:00Z', version: 1,
    });
    render(<Page t={t} />);
    const door = await popUp(/A locked door/);
    expect(await door.findByText(/Wenna carries it\./)).toBeTruthy();
  }, 30000);
});

describe('a lock is never only a key (elb-6)', () => {
  it('a locked door the pop-up opened asks Move on no more', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const door = await popUp(/A locked door/);
    await user.click(door.getByRole('button', { name: 'Shoulder the door' }));
    await user.click(door.getByRole('button', { name: 'Opens' }));
    await waitFor(() => expect(doorRows(t)).toEqual([['to-chapel', 'open']]));
    // Move on, opened now, reads the door open: no lock line, no question (before it, "Locked." as encounter B built).
    await user.click(screen.getByRole('button', { name: 'Open Move on' }));
    // A plain way moves the party at once (sl-9, scene loop #910): no step opens, so no question either.
    await user.click(await screen.findByRole('button', { name: travelRow('3. Chapel', 'walk, 10 minutes') }));
    expect(screen.queryByRole('dialog', { name: 'Travel: Walk to 3. Chapel' })).toBeNull();
    expect(screen.queryByText('Do they get through?')).toBeNull();
  }, 30000);

  it('a locked door still asks Move on while the pop-up has not opened it', async () => {
    const t = await table();
    render(<Page t={t} moveOn />);
    await userEvent.click(await screen.findByRole('button', { name: travelRow('3. Chapel', 'walk, 10 minutes, locked') }));
    expect(within(await screen.findByRole('dialog', { name: 'Travel: Walk to 3. Chapel' })).getByText('Do they get through?')).toBeTruthy();
  }, 30000);

  it('a lock Move on let the party through reads as an open door', async () => {
    const t = await table();
    world.tables.way_states.push({ id: 'way-open', campaign_id: t.campaign, pack_id: 'pack-gull', route_entry_id: 'to-chapel', state: 'open', label: null, undone: false, version: 1, created_by: t.gm, created_at: '2026-12-11T00:00:00Z', updated_at: '2026-12-11T00:00:00Z' });
    render(<Page t={t} />);
    await popUp(/An open door/);
  }, 30000);
});
