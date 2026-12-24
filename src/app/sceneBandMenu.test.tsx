// @vitest-environment jsdom
// The GM's band ⋯ during an expedition (gpp-12, Francis's sitting C answer, 19 Dec 2026; #1416), clicked through
// against the stand-in database. Invented setting rules and places only. What it checks, in plain words:
//   * Weather opens the setting's Weather sheet, where the GM can enter the day's weather (the sheet that went with the
//     band's Weather fact, gpp-5);
//   * Rest opens the Rest sheet, with the rule's words, and its button opens the rest (#1805);
//   * after Next turn, while the rest the move brings waits for the Scene's read, the waiting tag stands on Rest and
//     beside ⋯; when the read lands it goes;
//   * Procedure opens the place's procedure strip in a pop-up, a step with words opening them; a step the pack keeps in
//     its hidden part shows to the GM there and never reaches a player's device.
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
/** Opens the band's ⋯ and returns its panel. */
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

describe("the GM's band ⋯ during an expedition (gpp-12)", () => {
  // Purpose: the ⋯'s Weather opens the setting's Weather sheet, where the GM enters the day's weather from its table.
  it('Weather opens the Weather sheet, where the GM can enter the weather', async () => {
    const t = await table();
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    // The day's weather is read after the Scene: wait for it.
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    await user.click((await openMenu(user)).getByRole('button', { name: 'Weather' }));
    const sheet = within(await screen.findByRole('dialog', { name: /Weather$/ }));
    await user.click(sheet.getByRole('radio', { name: /Drizzle/ }));
    await waitFor(() => expect(world.tables.weather_rolls.filter((w) => !w.undone).map((w) => w.result)).toEqual(['Drizzle']));
  });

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
  // on Rest and beside ⋯; once the read lands it goes from both.
  it("Rest's waiting tag shows on its item and beside ⋯ after Next turn, and goes when the read lands", async () => {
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
    const beside = document.querySelector('.scene-band__menu-waiting .sync-tag--waiting');
    expect(beside?.textContent).toBe('waiting');
    const menu = await openMenu(user);
    expect(menu.getByRole('button', { name: /^Rest/ }).querySelector('.sync-tag--waiting')).not.toBeNull();
    release();
    await waitFor(() => expect(document.querySelector('.sync-tag--waiting')).toBeNull(), { timeout: 3000 });
  });

  // Purpose: the ⋯'s Procedure opens the place's procedure strip in a pop-up, the step the pack keeps hidden included
  // (the GM's read); a step with words opens them. A player's read of the place never carries that step.
  it("Procedure opens the place's strip in a pop-up, its hidden step the GM's alone", async () => {
    const t = await table();
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: LANDING.id, name: LANDING.name, data: LANDING } });
    if (!moved.ok) throw new Error(moved.message);
    const user = gmScene(t);
    await screen.findByRole('heading', { name: /^Creeping, turn 1/ });
    // The band has no strip during an expedition (gpp-5): only the pop-up shows it.
    expect(band().queryByRole('group', { name: 'Sequence of play' })).toBeNull();
    await waitFor(async () => {
      await user.click((await openMenu(user)).getByRole('button', { name: 'Procedure' }));
      const popUp = within(await screen.findByRole('dialog', { name: 'Procedure' }));
      expect(popUp.getByRole('group', { name: 'Sequence of play' })).toBeTruthy();
      expect(popUp.getByRole('button', { name: `${HIDDEN_STEP}: read it` })).toBeTruthy();
    });
    await user.click(screen.getByRole('button', { name: `${HIDDEN_STEP}: read it` }));
    expect(within(await screen.findByRole('dialog', { name: HIDDEN_STEP })).getByText('Count the lights on the far bank.')).toBeTruthy();
    // Hard rule 5: the player's device never receives the hidden step, not its name nor its words.
    world.signInAs(t.sam);
    const read = await world.db.from('library_entries').select('data').eq('id', 'entry-reed-landing');
    expect(JSON.stringify(read.data)).not.toContain('Look across');
    expect(JSON.stringify(read.data)).not.toContain('far bank');
  });
});
