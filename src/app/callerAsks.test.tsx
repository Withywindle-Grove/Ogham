// @vitest-environment jsdom
// The GM gets the caller's ask (sl-1; docs/specs/scene-loop.md SC1, the GM's side, Seam 3; #911; 81-3 C), clicked
// through against the stand-in database: the ask as an item of Waiting for you, beside the time strip, as the GM's
// place page puts it. Invented places, rules and people. The tests, purpose first:
//   - A waiting ask shows as 81-3 C: "<first name>, the caller: move on", the place as the GM's list names it, the way
//     and its time, Not now and Move; the generic request card never shows it; another group's ask is not on this page.
//   - Move moves the party in one tap (one place.moveOn, no second step), closes the ask, and the toast offers Undo;
//     the move's Undo, from the toast or from the log, leaves the same state and reopens the ask.
//   - Not now keeps the ask waiting: its card keeps Move alone, and nothing is answered.
//   - The caller's withdraw takes the card away.
//   - A way whose lock the GM decides asks "Do they get through?" first: No answers the ask No and moves nothing,
//     and its Undo puts the ask back; Yes moves.
//   - A new ask brings no toast (page 92 part 2, 92-T); its card arrives.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CallerAsks } from './CallerAsks.tsx';
import { CampaignLog, useLogChanged } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LogView } from './LogView.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useWaitingPanel } from './sceneWaiting.tsx';
import { WaitingForYou, WaitingPanel } from './WaitingForYou.tsx';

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

/** A campaign in a creeping mode at the Jetty of an invented adventure pack; Wren Ashby (Sam's) is the caller. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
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
  entry('pack-mere', 'route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] });
  entry('pack-mere', 'route', 'cave-jetty', 'cave-jetty', { from: 'cave', to: 'jetty', travel: { value: 2, unit: 'turn' }, barrier: { name: 'the weir’s gap', extraTurns: 2, needsApproval: true, note: 'Only at slack water.' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  const place = (id: string, entryId: string, name: string) =>
    world.tables.places.push({
      id, campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
    });
  place('place-jetty', 'jetty', 'The Jetty');
  place('place-islet', 'islet', 'The Islet');
  world.tables.group_places.push({ id: 'visit-jetty', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-jetty', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  /** The caller's ask, as #909's send_request stores it: the players' route row id and the way's `by` name the way. */
  const ask = (id: string, { way = 'entry-route-jetty-islet|row', by = 'row', place = '2. Unexplored', word = 'Rowing', time = '1 turn', group = 1, at = '2026-12-11T10:00:00Z' } = {}) =>
    world.tables.requests.push({
      id, campaign_id: campaign, expedition_id: expedition, group_number: group, requester_id: sam, actor_id: wren, kind: 'moveOn', direction: 'playerAsks',
      text: place, cost_text: '', prompt: { to: 'x', place, way, word, time, by }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null,
      answered_at: null, reply: null, created_at: at, version: 1, undone: false, created_by: sam,
    } as never);
  return { gm, sam, campaign, expedition, user, ask };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The panel, hosted as the GM's place page hosts it, and a button standing for a line from another device. */
function Page() {
  const hosting = useWaitingPanel()?.hosting;
  const changed = useLogChanged();
  return (
    <section aria-label="The page">
      {hosting && <WaitingPanel />}
      <button type="button" onClick={changed}>
        Another device wrote
      </button>
    </section>
  );
}

/** The GM's Scene as the place page puts it: the strip, Waiting for you with its own list, and the caller's ask. */
function scene(t: Table, group = 1) {
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
  render(
    <ToastHost>
      <CampaignLog db={world.db as unknown as Db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>
          <SceneMoveProvider>
            <SceneTime db={world.db} user={t.user} campaign={campaign} />
            <Page />
            <WaitingForYou db={world.db as unknown as Db} user={t.user} campaign={campaign} onChanged={() => undefined} />
            <CallerAsks db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} group={group} onNoTime={() => Promise.reject(new Error('these ways have a time'))} />
          </SceneMoveProvider>
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
}

const panel = () => within(screen.getByRole('region', { name: 'Waiting for you' }));
const card = () => screen.findByRole('region', { name: 'Wren, the caller: move on' });
const status = (id: string) => world.tables.requests.find((r) => r.id === id)!.status;
const moves = (t: Table) => world.tables.place_moves.filter((m) => m.campaign_id === t.campaign && !m.undone);
const hereNow = (t: Table) => world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
const toastWords = () => [...document.querySelectorAll('.toast .toast__text')].map((n) => n.textContent);

describe('the caller’s ask on the GM’s Scene', () => {
  // Purpose (81-3 C; SC1): a waiting ask is the GM's card, naming the caller and the place as the GM's list does, the
  // way and its time, with Not now and Move; it is never a second, generic request card; another group's ask is not here.
  it('shows the ask as 81-3 C, and only as that', async () => {
    const t = await table();
    t.ask('ask-1');
    t.ask('ask-other-group', { group: 2, at: '2026-12-11T10:01:00Z' });
    scene(t);
    const open = within(await card());
    expect(open.getByText('To 2. The Islet, rowing, 1 turn.')).toBeTruthy();
    expect(open.getByRole('button', { name: 'Not now' })).toBeTruthy();
    expect(open.getByRole('button', { name: 'Move' })).toBeTruthy();
    // No generic request card ("Wren Ashby asks: 2. Unexplored"), and no second ask.
    expect(screen.queryByText(/asks: /)).toBeNull();
    expect(screen.getAllByRole('region', { name: 'Wren, the caller: move on' })).toHaveLength(1);
    expect(panel().queryByText('Nothing waits.')).toBeNull();
  }, 30000);

  // Purpose (#2692): while the party is split, Move on the ask of Group 2 moves Group 2 alone and closes that ask; the other
  // group stays, and its own ask waits on.
  it('Move on a split group’s ask moves that group alone', async () => {
    const t = await table();
    await world.db.rpc('choose_party_group', { actor: world.addCharacter(t.campaign, 'Moss') });
    world.tables.group_places.push({ ...world.tables.group_places.find((g) => g.id === 'visit-jetty')!, id: 'visit-g2', group_number: 2 });
    t.ask('ask-1');
    t.ask('ask-2', { group: 2, at: '2026-12-11T10:01:00Z' });
    scene(t, 2);
    await userEvent.setup().click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(moves(t)[0]).toMatchObject({ group_number: 2, turns: 1 });
    expect(hereNow(t)).toBe('place-jetty');
    await waitFor(() => expect(status('ask-2')).toBe('answered'));
    expect(status('ask-1')).toBe('waiting');
  }, 30000);

  // Purpose (SC1; sl-1): Move makes the GM's move as built in one tap, the ask closes, and the toast offers Undo; the
  // move's Undo from the toast or from the log leaves the same state, the ask waiting again (hard rule 4).
  it('Move moves the party in one tap and closes the ask; both Undos reopen it alike', async () => {
    const t = await table();
    t.ask('ask-1');
    scene(t);
    const user = userEvent.setup();
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(moves(t)[0]).toMatchObject({ turns: 1, way_by: 'row', way_name: 'Rowing' });
    expect(hereNow(t)).toBe('place-islet');
    expect(status('ask-1')).toBe('answered');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Wren, the caller: move on' })).toBeNull());
    await waitFor(() => expect(toastWords()).toContain('Moved to The Islet.'));
    // SL2b (#1055; 81-4 T): the same second line as Move on's tap, the way and its time.
    expect(document.querySelector('.toast .toast__detail')?.textContent).toMatch(/^Rowing, 1 turn/);
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    const byToast = { here: hereNow(t), ask: status('ask-1'), moves: moves(t).length };
    expect(byToast).toEqual({ here: 'place-jetty', ask: 'waiting', moves: 0 });
    expect(await card()).toBeTruthy();
    // Again, undone this time from the log's line.
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(status('ask-1')).toBe('answered');
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    await user.click((await screen.findAllByRole('button', { name: /^You moved the party to The Islet/ }))[0]!);
    await user.click(await screen.findByRole('button', { name: /^Undo: You moved the party to The Islet/ }));
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    expect({ here: hereNow(t), ask: status('ask-1'), moves: moves(t).length }).toEqual(byToast);
  }, 30000);

  // Purpose (SC1, story 21): Not now leaves the ask waiting, answered by nobody; its card keeps Move alone.
  it('Not now keeps the ask waiting, with Move alone on its card', async () => {
    const t = await table();
    t.ask('ask-1');
    scene(t);
    const user = userEvent.setup();
    await user.click(within(await card()).getByRole('button', { name: 'Not now' }));
    const after = within(await card());
    expect(after.queryByRole('button', { name: 'Not now' })).toBeNull();
    expect(after.getByRole('button', { name: 'Move' }).className).toBe('button-secondary');
    expect(status('ask-1')).toBe('waiting');
    expect(moves(t)).toHaveLength(0);
  }, 30000);

  // Purpose (SC1; #911): the caller takes the ask back, and the GM's card goes.
  it('the caller’s withdraw takes the card away', async () => {
    const t = await table();
    t.ask('ask-1');
    scene(t);
    await card();
    world.tables.requests.find((r) => r.id === 'ask-1')!.status = 'withdrawn';
    await userEvent.setup().click(screen.getByRole('button', { name: 'Another device wrote' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Wren, the caller: move on' })).toBeNull());
  }, 30000);

  // Purpose (SC1; elb-6): an ask for a way whose obstacle the GM decides asks "Do they get through?" first; No answers
  // the ask No and moves nothing, and its Undo puts the ask back; Yes moves.
  it('a way the GM decides asks first: No answers the ask No, Yes moves', async () => {
    const t = await table();
    t.ask('ask-1', { way: 'entry-route-cave-jetty|', by: '', place: '3. Unexplored', word: 'Move', time: '2 turns' });
    scene(t);
    const user = userEvent.setup();
    expect(within(await card()).getByText('To 3. The Sea Cave, move, 2 turns.')).toBeTruthy();
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText('Do they get through?')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'No' }));
    await waitFor(() => expect(status('ask-1')).toBe('answered'));
    expect(world.tables.requests.find((r) => r.id === 'ask-1')!.answer).toMatchObject({ kind: 'yesNo', yes: false });
    expect(moves(t)).toHaveLength(0);
    await waitFor(() => expect(toastWords()).toContain('No to Wren Ashby'));
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(status('ask-1')).toBe('waiting'));
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(moves(t)[0]).toMatchObject({ turns: 4 });
    expect(status('ask-1')).toBe('answered');
  }, 30000);

  // Purpose (page 92 part 2, 92-T: a card that is ready waits where the GM looks for it): a new ask brings no toast; its
  // card arrives, and the ask waiting before brings none either.
  it('a new ask brings no toast; its card arrives', async () => {
    const t = await table();
    t.ask('ask-1');
    scene(t);
    await card();
    expect(toastWords()).toEqual([]);
    act(() => {
      world.tables.requests.find((r) => r.id === 'ask-1')!.status = 'withdrawn';
    });
    t.ask('ask-2', { at: '2026-12-11T10:05:00Z' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Another device wrote' }));
    await waitFor(() => expect(world.tables.requests.find((r) => r.id === 'ask-2')).toBeTruthy());
    expect(await card()).toBeTruthy();
    expect(toastWords()).toEqual([]);
  }, 30000);
});

describe('the move the GM makes from the ask (fix round of PR 1056)', () => {
  // Purpose (SC1: "runs the GM's move as built, then answers the request"; fix line 1): Move sends the ask's id with the
  // move, so the ask the party moved by is answered Yes, not No as an ask the party went past.
  it('Move answers the ask Yes', async () => {
    const answerOf = (id: string) => world.tables.requests.find((r) => r.id === id)!.answer as { yes?: boolean } | null;
    const t = await table();
    t.ask('ask-1');
    scene(t);
    await userEvent.setup().click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(status('ask-1')).toBe('answered');
    expect(answerOf('ask-1')?.yes).toBe(true);
  }, 30000);

  // Purpose (#909; fix line 2): after a move's Undo the old ask waits again beside the caller's newer one; the GM sees
  // one card, the newest, and its Move answers the newest Yes and the older one No, so nothing stale waits.
  it('after an Undo two asks wait: one card, and Move closes both', async () => {
    const answerOf = (id: string) => world.tables.requests.find((r) => r.id === id)!.answer as { yes?: boolean } | null;
    const t = await table();
    t.ask('ask-1');
    scene(t);
    const user = userEvent.setup();
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    // The caller asks again from the new place; then the GM's Undo puts the first ask back to waiting.
    t.ask('ask-2', { at: '2026-12-11T10:05:00Z' });
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    expect([status('ask-1'), status('ask-2')]).toEqual(['waiting', 'waiting']);
    await user.click(screen.getByRole('button', { name: 'Another device wrote' }));
    await waitFor(() => expect(screen.getAllByRole('region', { name: 'Wren, the caller: move on' })).toHaveLength(1));
    await user.click(within(await card()).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect([status('ask-1'), status('ask-2')]).toEqual(['answered', 'answered']);
    expect([answerOf('ask-1')?.yes, answerOf('ask-2')?.yes]).toEqual([false, true]);
  }, 30000);
});
