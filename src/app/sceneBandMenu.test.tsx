// @vitest-environment jsdom
// The GM's ⋯ menu during an expedition (gpp-12, Francis's sitting C answer, 19 Dec 2026; #1416; SB2 of
// docs/specs/scene-build.md, #1670), clicked through against the stand-in database. Invented setting rules and places
// only. What it checks, in plain words:
//   * Rest opens the Rest sheet, with the rule's words; its button opens the rest, and then its answer (#1684, #1805);
//   * after Next turn, while the rest the move brings waits for the Scene's read, the waiting tag stands on Rest's row;
//     when the read lands it goes;
//   * there is no Procedure row; a procedure step the pack keeps in its hidden part never reaches a player's device.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The place's own step the pack keeps for the GM (its `procedure` in the hidden part). */
const HIDDEN_STEP = 'Look across the water';
const LANDING = {
  id: 'reed-landing',
  name: 'The Reed Landing',
  type: 'area',
  playerView: { text: 'A rotten landing stage among the reeds.' },
  procedure: [
    { id: 'look', name: HIDDEN_STEP, text: 'Count the lights on the far bank.' },
    { id: 'moor', name: 'Moor the punt' },
  ],
  gmOnly: ['procedure'],
};

/** A GM, a player, invented fen rules (a creeping mode with a rest rule, seasonal weather), a session and an expedition. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    seasons: [{ id: 'spring', name: 'Spring' }],
    weather: { tables: { spring: 'spring-sky' } },
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [],
          checks: [],
          movement: {},
          // A turn mode keeps its own weather (a day mode would take the rules set's).
          weather: { tables: { spring: 'spring-sky' } },
          rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three, or grow weary.' },
        },
      ],
    },
  });
  entry('condition', 'weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  entry('table', 'spring-sky', 'Spring sky', { die: 'd6', rows: [{ min: 1, max: 3, result: 'Drizzle' }, { min: 4, max: 6, result: 'Sucking mud' }] });
  entry('calendar', 'reckoning', 'Reckoning of the river towns', { months: [{ name: 'Thawmonth', days: 28, season: 'spring' }], defaultStart: { month: 1, day: 1 } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 2 });
  world.tables.library_entries.push({ id: 'entry-reed-landing', pack_id: 'pack-reed', kind: 'location', pack_entry_id: LANDING.id, name: LANDING.name, data: LANDING });
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const session = await world.db.rpc('start_session', { campaign });
  if (session.error) throw new Error(session.error.message);
  // Logged as the app logs it, so the day's weather falls due (as weatherCard.test's table starts it).
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' }).setHeader('x-grimoire-command', encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() }));
  if (started.error) throw new Error(started.error.message);
  return { gm, sam, campaign, users };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The GM's Scene, as the GM sees it. */
function gmScene(t: Table) {
  world.signInAs(t.gm);
  forgetCampaignSetting();
  render(
    <ToastHost>
      <SceneTime db={world.db} user={t.users.gm} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
    </ToastHost>,
  );
  return userEvent.setup();
}

const band = () => within(screen.getByRole('region', { name: 'Time' }));
/** Opens the ⋯ menu (beside the strip here, with no header round it) and returns its panel. */
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await band().findByRole('button', { name: 'Time options' }));
  return within(document.querySelector('.more-menu__panel') as HTMLElement);
}

/** Holds the stand-in database's answer to `rpc` until the returned function is called (a slow server). */
function holdRpc(rpc: string): () => void {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const call = real(name, args);
    if (name !== rpc) return call;
    const then = call.then.bind(call);
    return Object.assign(call, { then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => held.then(() => then(done, fail)) });
  }) as never);
  return release;
}

describe("the GM's ⋯ menu during an expedition (gpp-12)", () => {
  // Purpose (SB11, #1684; SB26, #1805): the ⋯'s Rest opens the Rest sheet with the rule's words, and its button opens a
  // rest for the party; while that rest is open, the same button opens the sheet to answer it, with the same words.
  it('Rest opens the Rest sheet, whose button opens a rest, and then its answer with the rule', async () => {
    const t = await table();
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    await user.click((await openMenu(user)).getByRole('button', { name: /^Rest/ }));
    const lengths = within(await screen.findByRole('dialog', { name: 'Rest' }));
    expect(lengths.getByText(/Sit a turn in every three, or grow weary\./)).toBeTruthy();
    expect(screen.queryByText('You called a rest')).toBeNull();
    await user.click(lengths.getByRole('button', { name: 'Rest' }));
    expect(await screen.findByText('You called a rest')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByRole('region', { name: 'Rest due' });
    await user.click((await openMenu(user)).getByRole('button', { name: /^Rest/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Rest' })).getByRole('button', { name: 'Rest' }));
    const rest = within(await screen.findByRole('dialog', { name: 'Rest is due' }));
    expect(rest.getByText(/Sit a turn in every three, or grow weary\./)).toBeTruthy();
  });

  // Purpose (DC4, pst-2): after Next turn, while the rest it brings waits for the Scene's read, the waiting tag stands
  // on Rest's row alone; once the read lands it goes.
  it("Rest's waiting tag shows on its row after Next turn, and goes when the read lands", async () => {
    const t = await table();
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    // Start's reads land first (as sceneTime.test's DC4 tests wait).
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(document.querySelector('.sync-tag--waiting')).toBeNull();
    const release = holdRpc('advance_clock');
    await user.click(band().getByRole('button', { name: 'Next turn' }));
    await screen.findByRole('heading', { name: /^Creeping, turn 2/ });
    await act(async () => new Promise((done) => setTimeout(done, 1200)));
    const menu = await openMenu(user);
    expect(menu.getByRole('button', { name: /^Rest/ }).querySelector('.sync-tag--waiting')).not.toBeNull();
    release();
    await waitFor(() => expect(document.querySelector('.sync-tag--waiting')).toBeNull(), { timeout: 3000 });
  });

  // Purpose (hard rule 10; final review of the Scene, C7 nit 2): while a save is on its way, a row that sends a change
  // says so and sends nothing: End session while the turn saves.
  it('says Still saving… for End session tapped while the turn is on its way', async () => {
    const t = await table();
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    const sessions = () => world.tables.events.filter((e) => /^session\./.test(String(e.type))).length;
    const before = sessions();
    const release = holdRpc('advance_clock');
    await user.click(band().getByRole('button', { name: 'Next turn' }));
    await user.click((await openMenu(user)).getByRole('button', { name: 'End session' }));
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    release();
    await screen.findByRole('heading', { name: /^Creeping, turn 2/ });
    expect(sessions()).toBe(before);
  });

  // Purpose (hard rule 10; the same): Camp tapped while the turn saves says so, and makes no camp.
  it('says Still saving… for Camp tapped while the turn is on its way', async () => {
    const t = await table();
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!.data as { exploration: { modes: Record<string, unknown>[] } };
    rules.exploration.modes[0]!.camp = { procedure: [{ id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', note: 'Sleep by turns.' }] };
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    const release = holdRpc('advance_clock');
    await user.click(band().getByRole('button', { name: 'Next turn' }));
    await user.click((await openMenu(user)).getByRole('button', { name: 'Camp' }));
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    release();
    await screen.findByRole('heading', { name: /^Creeping, turn 2/ });
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (hard rule 10; the same): Resume session tapped again while the first tap saves says so, and one session starts.
  it('says Still saving… for Resume session tapped twice', async () => {
    const t = await table();
    const running = world.tables.sessions[0]!;
    running.ended_at = new Date().toISOString();
    const user = gmScene(t);
    const release = holdRpc('start_session');
    await user.click((await openMenu(user)).getByRole('button', { name: /^(Start|Resume) session$/ }));
    await user.click((await openMenu(user)).getByRole('button', { name: /^(Start|Resume) session$/ }));
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    release();
    await waitFor(() => expect(world.tables.sessions.filter((s) => s.ended_at === null)).toHaveLength(1));
  });

  // Purpose: the ⋯ has no Procedure row (SB2, #1670). A player's read of the place never carries the procedure step the
  // pack keeps for the GM (hard rule 5).
  it("has no Procedure, and the place's hidden step never reaches a player", async () => {
    const t = await table();
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: LANDING.id, name: LANDING.name, data: LANDING } });
    if (!moved.ok) throw new Error(moved.message);
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    // No strip during an expedition (gpp-5), and no row for it.
    expect(band().queryByRole('group', { name: 'Sequence of play' })).toBeNull();
    expect((await openMenu(user)).queryByRole('button', { name: 'Procedure' })).toBeNull();
    // Hard rule 5: the player's device never receives the hidden step, not its name nor its words.
    world.signInAs(t.sam);
    const read = await world.db.from('library_entries').select('data').eq('id', 'entry-reed-landing');
    expect(JSON.stringify(read.data)).not.toContain('Look across');
    expect(JSON.stringify(read.data)).not.toContain('far bank');
  });
});
