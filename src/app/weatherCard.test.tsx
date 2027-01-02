// @vitest-environment jsdom
// Today's weather (M5b; ruled 2026-10-30: D1, S2-1, A8–A12), clicked through like a person would, against the
// stand-in database. Invented setting rules only.
//   A player sees the weather due on Scene and behind their "!" on every tab (notices-for-the-gm; in the GM's view of
//   a player, in the notices box, pg32-3), with the die to roll; entering it
//   in either closes both, and everyone sees the result and each tag in plain words.
//   The entrant's toast has Undo, which makes it due again.
//   The result shows at once and stays until tapped (no automatic fold, R3 audit 15); a tap folds it into the icon
//   beside the date, and the icon opens it again.
//   The GM sees that the players roll it and can enter it instead (reading the table), and can change it any time,
//   logged as a correction.
//   Until the season is known, players read "Waiting for the GM to set the season"; the GM's Which season? ends it.
//   With "Weather rolled by: GM", players see who rolls it and get no prompt; the setting sits in Table and players.
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { nextStep } from '../testing/nextStep.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { characterDies } from '../modules/characters/dies.ts';
import { Root } from './App.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { useWeather } from './WeatherCard.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetFileLinks } from '../core/files.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A GM, a player with a character, invented fen rules with seasonal weather, and a wading expedition under way. */
async function table(options: { start?: boolean; rolledBy?: 'gm' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  if (options.rolledBy) Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { ...(world.tables.campaigns.find((c) => c.id === campaign)!.settings as object), weatherRolledBy: options.rolledBy } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    seasons: [{ id: 'spring', name: 'Spring' }, { id: 'summer', name: 'Summer' }],
    weather: {
      tables: { spring: 'spring-sky', summer: 'summer-sky' },
      tags: { wet: { name: 'Wet', note: 'Lighting a campfire is hard' }, mired: { name: 'Mired', budget: -2 } },
    },
    exploration: { modes: [{ id: 'wade', name: 'Wading', step: { value: 1, unit: 'day' }, procedure: [], movement: { kind: 'budget', name: 'Travel points', unit: 'points' } }] },
  });
  entry('table', 'spring-sky', 'Spring sky', { die: 'd6', rows: [{ min: 1, max: 3, result: 'Drizzle', tags: ['wet'] }, { min: 4, max: 6, result: 'Sucking mud', tags: ['wet', 'mired'] }] });
  entry('table', 'summer-sky', 'Summer sky', { die: 'd8', rows: [{ min: 1, max: 8, result: 'Haze' }] });
  entry('calendar', 'reckoning', 'Reckoning of the river towns', {
    months: [
      { name: 'Thawmonth', days: 28, season: 'spring' },
      { name: 'Highsun', days: 31, season: 'summer' },
    ],
    ...(options.start === false ? {} : { defaultStart: { month: 1, day: 1 } }),
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  await world.db.rpc('start_expedition', { campaign, mode_id: 'wade' }).setHeader('x-grimoire-command', encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() }));
  return { gm, sam, campaign };
}

async function open(as: string, tab: 'Scene' | 'Player') {
  world.signInAs(as);
  const user = userEvent.setup(vi.isFakeTimers() ? { advanceTimers: vi.advanceTimersByTime.bind(vi) } : {});
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, tab);
  return user;
}

const card = () => screen.findByRole('region', { name: /weather/i });
/** The roll's field, named with its dice; "starts at the average" until it is touched (#2452). */
const FIELD = /^Roll 1d6 for the weather/;
/** Types what the dice showed over the average, and enters it. */
async function enterRoll(user: ReturnType<typeof userEvent.setup>, where: ReturnType<typeof within>, roll: string) {
  await user.clear(where.getByLabelText(FIELD));
  await user.type(where.getByLabelText(FIELD), roll);
  await user.click(where.getByRole('button', { name: 'Enter roll' }));
}
/** The notices: the phone's box with its one notice, or the tablet's Notices in the Menu bar (mpd-3). */
const NOTICES = /, open it$|^Notices, \d+ new$/;
/** The GM's Weather fact (S4), which opens the Weather sheet (S10). */
const weatherFact = async () => within(await screen.findByRole('group', { name: 'Scene facts' })).findByRole('button', { name: /^Weather/ });
const weatherOf = () => world.tables.weather_rolls.filter((w) => !w.undone);

describe("the players' weather roll (M5b)", () => {
  // Purpose (#2452, 10b): the result stands under its own name with no "Today's weather:" before it, each effect as its
  // bold name and its words, and the weather's icon in its circle.
  it('a player enters it on Scene: everyone sees the result and each tag in plain words; Undo makes it due again', async () => {
    const { campaign, sam } = await table();
    const user = await open(sam, 'Scene');
    const due = within(await card());
    expect(due.getByText('Roll for weather')).toBeTruthy();
    // Enter roll draws the dice at the left of its word (#1133 C-15).
    expect(due.getByRole('button', { name: 'Enter roll' }).firstElementChild?.tagName.toLowerCase()).toBe('svg');
    await enterRoll(user, due, '5');
    const region = await screen.findByRole('region', { name: "Today's weather" });
    const shown = within(region);
    expect(shown.getByText('Sucking mud')).toBeTruthy();
    expect(shown.queryByText(/^Today's weather/)).toBeNull();
    expect([...region.querySelectorAll('.weather__line')].map((line) => line.textContent)).toEqual(['Wet. Lighting a campfire is hard.', 'Mired. −2 travel points.']);
    expect([...region.querySelectorAll('.weather__line b')].map((name) => name.textContent)).toEqual(['Wet.', 'Mired.']);
    expect(region.querySelector('.weather__ring svg')).not.toBeNull();
    expect(shown.getByText('Entered by Sam')).toBeTruthy();
    expect(weatherOf()).toMatchObject([{ campaign_id: campaign, result: 'Sucking mud', tags: ['wet', 'mired'], period: 0 }]);
    // Players never get the GM's Change…, and their device never read the weather table.
    expect(shown.queryByRole('button', { name: 'Change' })).toBeNull();
    expect((await world.db.from('library_entries').select('kind').eq('kind', 'table')).data).toEqual([]);
    // Undo from the toast: the record stays, marked undone, and it's due again.
    const toast = (await screen.findAllByText("Today's weather: Sucking mud")).map((el) => el.closest('.toast')).find(Boolean) as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(await within(await card()).findByText('Roll for weather')).toBeTruthy();
    expect(weatherOf()).toEqual([]);
    expect(world.tables.weather_rolls.map((w) => w.undone)).toEqual([true]);
  });

  // Purpose (#1663; SB1): the way of exploring decides the weather on a player's device too, by the way the database
  // hands it: at a place the GM explores as a Dungeon no weather is due, though the expedition goes by days.
  it('at a place explored as Wilderness a player has weather due; as a Dungeon, none', async () => {
    const { campaign, sam } = await table();
    const expedition = world.tables.expeditions[0]!.id;
    const at = '2026-12-01T18:00:00Z';
    world.tables.places.push({ id: 'place-vault', campaign_id: campaign, name: 'The Eel Vault', players_name: '', pack_id: null, pack_entry_id: null, undone: false, version: 1, created_at: at, updated_at: at });
    world.tables.group_places.push({ id: 'visit-vault', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-vault', shown: false, moved_on: false, undone: false, created_at: at, updated_at: at });
    const choice = { id: 'choice-vault', campaign_id: campaign, place_id: 'place-vault', way: 'wilderness', over_mark: false, undone: false, created_at: at, updated_at: at };
    world.tables.exploration_choices.push(choice);
    await open(sam, 'Scene');
    expect(await within(await card()).findByText('Roll for weather')).toBeTruthy();
    cleanup();
    choice.way = 'dungeon';
    await open(sam, 'Scene');
    // Its reads have come back: nothing says the weather.
    await act(async () => new Promise((done) => setTimeout(done, 400)));
    expect(screen.queryByText('Roll for weather')).toBeNull();
  });

  it("the same prompt is behind the player's \"!\"; entering there closes it, and Scene shows the result folded by the date", async () => {
    // Purpose: notices-for-the-gm (92-11): the weather due is a roll the GM asks for now, so on the player's own screen
    // it stands behind the "!" (not in the Notices box), with its box and Enter roll.
    const { sam, gm, campaign } = await table();
    // The players' facts row comes with the session (S15, as the GM's, T3a).
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const user = await open(sam, 'Player');
    await user.click(await screen.findByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ }));
    const notices = within(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByRole('region', { name: 'The GM asks' }));
    await notices.findByLabelText(FIELD);
    await enterRoll(user, notices, '2');
    await waitFor(() => expect(screen.queryByLabelText(FIELD)).toBeNull());
    expect(weatherOf()).toMatchObject([{ result: 'Drizzle' }]);
    // The Scene's store slice is open from the Player tab too (perf P3b): it reads the roll with the campaign's tick,
    // after the tick's settle, not on the Scene's opening. The roll is in before the Scene opens once that read is.
    await act(async () => new Promise((done) => setTimeout(done, 400)));
    await openTab(user, 'Scene');
    // It was in before this screen opened: folded, the Weather fact says it (S15; the icon by the date went with the
    // old head), and the fact opens it.
    const fact = await weatherFact();
    expect(fact.getAttribute('aria-label')).toMatch(/^Weather: Drizzle\./);
    expect(screen.queryByRole('region', { name: "Today's weather" })).toBeNull();
    await user.click(fact);
    expect(within(await screen.findByRole('dialog', { name: /Weather$/ })).getByText(/Lighting a campfire is hard/)).toBeTruthy();
  });

  // The weather result shows at once, with no animation: it stays open past 8 seconds until a tap folds it.
  it('the result shows at once and stays until tapped; the icon opens it again, and new weather opens and stays', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { sam, gm, campaign } = await table();
    // The players' facts row comes with the session (S15, as the GM's, T3a).
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const user = await open(sam, 'Scene');
    const due = within(await card());
    await enterRoll(user, due, '1');
    expect(await screen.findByRole('region', { name: "Today's weather" })).toBeTruthy();
    // No fold by itself: well past the old 8 seconds, it's still open.
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(20000);
    });
    expect(screen.getByRole('region', { name: "Today's weather" })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: "Fold today's weather into the icon by the date" }));
    // Folded, the Weather fact opens it again, in its sheet (S15).
    await user.click(await weatherFact());
    expect(within(await screen.findByRole('dialog', { name: /Weather$/ })).getByText('Drizzle.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    // A new weather (the GM's change) shows at once and stays too.
    world.signInAs(gm);
    const row = weatherOf()[0]!;
    await world.db.rpc('correct_weather', { weather: String(row.id), table_id: 'spring-sky', roll: '6', seen_version: Number(row.version) }).setHeader('x-grimoire-command', encodeEventTag({ type: 'weather.correct', level: 'simple', requestId: crypto.randomUUID(), fiat: true }));
    world.signInAs(sam);
    expect(await screen.findAllByText('Sucking mud', undefined, { timeout: 3000 })).not.toHaveLength(0);
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(20000);
    });
    expect(screen.getByRole('region', { name: "Today's weather" })).toBeTruthy();
  });

  // Purpose (pp93-1, gpp-5; #1385): during an expedition, running or paused, the GM's band has no facts row, so no
  // Weather fact stands on the band; the page's Weather tile asks for the due roll, once, and opens the sheet (#1669, #1677; 97-G9). The
  // band's ⋯ has the sheet too since gpp-12 (#1416; sceneBandMenu.test.tsx).
  it("during an expedition, running or paused, the GM's band has no Weather fact; the page's tile opens the sheet", async () => {
    const { gm } = await table();
    const user = await open(gm, 'Scene');
    const band = () => within(screen.getByRole('region', { name: 'Time' }));
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    expect(await nextStep('Next day')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Scene facts' })).toBeNull();
    expect(band().queryByRole('button', { name: /^Weather/ })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Roll for weather' }));
    expect(await screen.findByRole('dialog', { name: /Weather$/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(await screen.findByRole('button', { name: /^End session/ }));
    expect(await screen.findByRole('button', { name: 'Resume session' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Scene facts' })).toBeNull();
    expect(band().queryByRole('button', { name: /^Weather/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Roll for weather' })).toHaveLength(1);
  });

  // Purpose (SB1; #1680): the GM's strip on his other screens, which reads the weather on its own, takes the way he chose
  // too: at a place he explores as Wilderness weather is due; as a Dungeon, none.
  it("the GM's own read asks for weather in the Wilderness, and for none in a Dungeon", async () => {
    const { gm, campaign } = await table();
    const at = '2026-12-01T18:00:00Z';
    world.tables.places.push({ id: 'place-vault', campaign_id: campaign, name: 'The Eel Vault', players_name: '', pack_id: null, pack_entry_id: null, undone: false, version: 1, created_at: at, updated_at: at });
    world.tables.group_places.push({ id: 'visit-vault', campaign_id: campaign, expedition_id: world.tables.expeditions[0]!.id, group_number: 1, place_id: 'place-vault', shown: false, moved_on: false, undone: false, created_at: at, updated_at: at });
    const choice = { id: 'choice-vault', campaign_id: campaign, place_id: 'place-vault', way: 'wilderness', over_mark: false, undone: false, created_at: at, updated_at: at };
    world.tables.exploration_choices.push(choice);
    const viewer: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    const { result } = renderHook(() => useWeather(world.db, viewer, campaign));
    await waitFor(() => expect(result.current.view.kind).toBe('due'));
    choice.way = 'dungeon';
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.view.kind).toBe('none'));
  });

  // Purpose (#2421): what the page of a town reads for its Weather tile: with no expedition the day's weather is due there,
  // then in, for the GM and a player; a page that is no town's reads none, and with an expedition out it is the
  // expedition's, entered there.
  it('in a town with no expedition the weather is due, then in; elsewhere none; with an expedition out, the expedition’s', async () => {
    const { gm, sam, campaign } = await table();
    const trip = world.tables.expeditions[0]!;
    const seenBy = async (who: string, role: 'gm' | 'player', inTown: boolean) => {
      world.signInAs(who);
      const viewer: CurrentUser = { id: who, roles: { [campaign]: role } };
      const { result, unmount } = renderHook(() => useWeather(world.db, viewer, campaign, 0, undefined, inTown));
      await waitFor(() => expect(result.current.view.kind).not.toBe('loading'));
      const { view } = result.current;
      unmount();
      return 'now' in view ? [view.kind, view.expeditionId, view.now.period, view.weather?.result ?? null] : [view.kind];
    };
    expect(await seenBy(gm, 'gm', true)).toEqual(['due', trip.id, 0, null]);
    trip.ended_at = 0;
    for (const [who, role] of [[gm, 'gm'], [sam, 'player']] as const) {
      expect(await seenBy(who, role, true), role).toEqual(['due', null, 0, null]);
      expect(await seenBy(who, role, false), role).toEqual(['none']);
    }
    world.signInAs(gm);
    const { error } = await world.db.rpc('enter_weather', { campaign, expedition: null as unknown as string, period: 0, starts_at: 0, table_id: 'spring-sky', roll: '2' }).setHeader('x-grimoire-command', encodeEventTag({ type: 'weather.enter', level: 'simple', requestId: crypto.randomUUID() }));
    expect(error).toBeNull();
    for (const [who, role] of [[gm, 'gm'], [sam, 'player']] as const) expect(await seenBy(who, role, true), role).toEqual(['in', null, 0, 'Drizzle']);
  });

  // Purpose (#2416; tsr-10): a session that starts on a day with no weather asks the GM to roll it, once.
  it('a session starts and the day has no weather: the GM is asked once', async () => {
    const { gm } = await table({ rolledBy: 'gm' });
    const user = await open(gm, 'Scene');
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Roll for weather' }));
    await user.click(within(await screen.findByRole('dialog', { name: /Weather$/ })).getByRole('radio', { name: /Drizzle/ }));
    expect(await screen.findByRole('button', { name: /^Weather: Drizzle/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Roll for weather' })).toBeNull();
    expect(weatherOf()).toHaveLength(1);
  });

  // Purpose (#2416; tsr-11): the day's weather was rolled before this session began: it stands, and nothing asks for a
  // second roll (it did, #1677).
  it('a session starts and the day has its weather: the GM is asked nothing', async () => {
    const { gm, campaign } = await table({ rolledBy: 'gm' });
    const expedition = String(world.tables.expeditions.find((e) => e.campaign_id === campaign)!.id);
    const before = '2020-01-01T09:00:00Z';
    world.tables.weather_rolls.push({
      id: 'weather-before', campaign_id: campaign, expedition_id: expedition, period: 0, starts_at: 0, table_id: 'spring-sky', roll: '2', result: 'Drizzle', tags: ['wet'],
      entered_by: gm, entered_at: before, updated_at: before, corrected_by: null, undone: false, version: 1,
    });
    const user = await open(gm, 'Scene');
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    expect(await nextStep('Next day')).toBeTruthy();
    expect(await screen.findByRole('button', { name: /^Weather: Drizzle/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Roll for weather' })).toBeNull();
    expect(weatherOf()).toMatchObject([{ id: 'weather-before', result: 'Drizzle', version: 1 }]);
  });

  // Purpose (gpp-3, #1385): until the season is known the players wait for the GM; the GM sets the date from the Menu
  // bar's "Day 1. Set the date" (the Weather fact left his band), and the players then roll the season's table.
  it('until the season is known players read "Waiting for the GM to set the season"; the GM\'s Set the date in the Menu bar ends it', async () => {
    const { gm, sam } = await table({ start: false });
    const user = await open(gm, 'Scene');
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Day 1. Set the date' }));
    const form = within(await screen.findByRole('dialog', { name: /Set the date$/ }));
    await user.click(form.getByRole('button', { name: /^Month: / }));
    await user.click(within(await screen.findByRole('dialog', { name: /Month$/ })).getByRole('radio', { name: /^Highsun/ }));
    await user.click(form.getByRole('button', { name: 'Set the date' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Set the date$/ })).toBeNull());
    cleanup();
    forgetCampaignSetting();
    await open(sam, 'Scene');
    expect(within(await card()).getByLabelText(/^Roll 1d8 for the weather/)).toBeTruthy();
  });

  it("players wait while the season is unknown, in the card and the Player tab's notices box", async () => {
    const { sam } = await table({ start: false });
    const user = await open(sam, 'Player');
    await user.click(await screen.findByRole('button', { name: NOTICES }));
    expect(within(await screen.findByRole('dialog', { name: 'Notices' })).getByText('Weather: no season set yet.')).toBeTruthy();
  });

  // Purpose (#2452; std-28): the card glows only for one who may enter the roll.
  it('with "Weather rolled by: GM", players see who rolls it and get no prompt, and the card does not glow', async () => {
    const { sam } = await table({ rolledBy: 'gm' });
    await open(sam, 'Scene');
    const shown = await card();
    expect(within(shown).getByText("The GM rolls today's weather.")).toBeTruthy();
    expect(screen.queryByLabelText(FIELD)).toBeNull();
    expect(shown.classList.contains('raised-tile--glowing')).toBe(false);
  });

  // Purpose (#2685): one whose only character died watches the group and acts for nobody: the roll due is not asked of
  // them, on the Scene or behind the "!"; the weather a player enters they read as everyone does.
  it('one who only watches the group is not asked for the roll, and reads the weather once it is in', async () => {
    const { campaign, gm, sam } = await table();
    const wren = String(world.tables.actors.find((a) => a.owner_user_id === sam)!.id);
    const died = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, characterDies, { character: { id: wren, campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false } });
    expect(died.ok).toBe(true);
    // The Weather tile comes with the session.
    await world.db.rpc('start_session', { campaign });
    await open(sam, 'Scene');
    expect((await weatherFact()).getAttribute('aria-label')).toMatch(/^Weather/);
    await act(async () => new Promise((done) => setTimeout(done, 400)));
    expect(screen.queryByText('Roll for weather')).toBeNull();
    expect(screen.queryByText("The GM rolls today's weather.")).toBeNull();
    expect(screen.queryByRole('button', { name: /^Urgent, [1-9]/ })).toBeNull();
    cleanup();
    world.signInAs(gm);
    const expedition = String(world.tables.expeditions[0]!.id);
    await world.db.rpc('enter_weather', { campaign, expedition, period: 0, starts_at: 0, table_id: 'spring-sky', roll: '5' });
    expect(weatherOf()).toHaveLength(1);
    await open(sam, 'Scene');
    expect((await weatherFact()).getAttribute('aria-label')).toMatch(/^Weather: Sucking mud\./);
  });

  // Purpose (#2452; std-28, std-30): the roll due is what the page asks for: its card glows, its field starts at the
  // average of the dice, and Enter roll is the page's one main-colour button.
  it('while the roll is due the card glows, starts at the average, and Enter roll is the one accent', async () => {
    const { sam } = await table();
    await open(sam, 'Scene');
    const due = await card();
    expect(due.classList.contains('raised-tile--glowing')).toBe(true);
    expect((within(due).getByLabelText('Roll 1d6 for the weather, starts at the average') as HTMLInputElement).value).toBe('3');
    expect(within(due).queryByText(/average/i)).toBeNull();
    expect([...document.querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Enter roll']);
  });

  it('"Weather rolled by" sits in Table and players of Rules for this campaign, Players by default', async () => {
    const { gm, campaign } = await table();
    const user = await open(gm, 'Scene');
    await openTab(user, 'Rules');
    await user.click(await screen.findByRole('button', { name: /^Table and players/ }));
    const rule = within(await screen.findByRole('radiogroup', { name: 'Weather rolled by' }));
    expect(rule.getByRole('radio', { name: /^Players/, checked: true })).toBeTruthy();
    await user.click(rule.getByRole('radio', { name: /^GM/ }));
    await waitFor(() => expect((world.tables.campaigns.find((c) => c.id === campaign)!.settings as Record<string, unknown>).weatherRolledBy).toBe('gm'));
  });
});

// A special season of the pack, put on and off by the GM (#2432; the approved sheet of 28 Dec 2026). Purpose, in plain words:
//   Over the weather table the GM picks a season; the table under it is that season's at once, and the day's roll takes it.
//   It stays the next day, after a reload and for the players' roll, until the GM picks Calendar. A season that borrows a
//   calendar season's weather rolls that one's table. A player's device is told no choice, no start and no table.
describe('a special season (#2432)', () => {
  /** The same rules with two special seasons: one with a table of its own, one that borrows summer's. */
  async function special(options: Parameters<typeof table>[0] = {}) {
    const t = await table(options);
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!.data as Record<string, unknown>;
    rules.specialSeasons = [
      { id: 'gloam', name: 'Gloam', weatherTableId: 'gloam-sky' },
      { id: 'longmist', name: 'Longmist', weatherFrom: 'summer', effects: 'Sound carries far.' },
    ];
    // As an import files it: when one starts is the GM's part.
    world.tables.library_entry_secrets.push({ id: 'entry-fen-rules', pack_id: 'pack-fen', data: { specialSeasons: [{ ...(rules.specialSeasons as object[])[0], start: { text: 'At a new moon.', length: { roll: '1d6', unit: 'day' } } }, (rules.specialSeasons as object[])[1]] } });
    world.tables.library_entries.push({ id: 'entry-gloam-sky', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'gloam-sky', name: 'Gloam sky', data: { id: 'gloam-sky', name: 'Gloam sky', die: 'd4', rows: [{ min: 1, max: 4, result: 'Dead calm' }] } });
    return t;
  }
  /** A season put on before, as its pick saves it. */
  const putOn = (campaign: string, id: string) => {
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    row.settings = { ...(row.settings as object | undefined), specialSeason: id };
  };
  const savedSeason = (campaign: string) => (world.tables.campaigns.find((c) => c.id === campaign)!.settings as Record<string, unknown>).specialSeason;
  /** What one person's device makes of the weather, read afresh. */
  async function weatherFor(who: string, campaign: string, role: 'gm' | 'player') {
    world.signInAs(who);
    forgetCampaignSetting();
    const viewer: CurrentUser = { id: who, roles: { [campaign]: role } };
    const { result, unmount } = renderHook(() => useWeather(world.db, viewer, campaign));
    await waitFor(() => expect(result.current.view.kind).not.toBe('loading'));
    const { view } = result.current;
    unmount();
    if (!('now' in view)) throw new Error(view.kind);
    return view;
  }

  it('the GM picks one: its table stands and is rolled; Calendar brings the calendar’s back', async () => {
    const { gm, sam, campaign } = await special({ rolledBy: 'gm' });
    const user = await open(gm, 'Scene');
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Roll for weather' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Weather' }));
    const season = within(sheet.getByRole('group', { name: 'Season' }));
    const rows = () => sheet.getAllByRole('radio').map((r) => r.querySelector('.option-row__name')!.textContent);
    expect(season.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Calendar', 'true'], ['Gloam', 'false'], ['Longmist', 'false']]);
    expect(rows()).toEqual(['Drizzle', 'Sucking mud']);

    await user.click(season.getByRole('button', { name: 'Gloam' }));
    await waitFor(() => expect(rows()).toEqual(['Dead calm']));
    expect(season.getByRole('button', { name: 'Gloam', pressed: true })).toBeTruthy();
    expect(savedSeason(campaign)).toBe('gloam');
    await user.click(season.getByRole('button', { name: 'Longmist' }));
    await waitFor(() => expect(rows()).toEqual(['Haze']));
    await user.click(season.getByRole('button', { name: 'Calendar' }));
    await waitFor(() => expect(rows()).toEqual(['Drizzle', 'Sucking mud']));
    expect(world.tables.campaigns.find((c) => c.id === campaign)!.settings).toEqual(expect.not.objectContaining({ specialSeason: expect.anything() }));

    await user.click(season.getByRole('button', { name: 'Gloam' }));
    await waitFor(() => expect(rows()).toEqual(['Dead calm']));
    await user.click(sheet.getByRole('radio', { name: /Dead calm/ }));
    await waitFor(() => expect(weatherOf()).toMatchObject([{ table_id: 'gloam-sky', result: 'Dead calm' }]));
    // Rolled, the day's weather is all that a player is told.
    const theirs = await weatherFor(sam, campaign, 'player');
    expect([theirs.kind, theirs.weather?.result, theirs.special]).toEqual(['in', 'Dead calm', undefined]);
  });

  it('it stays the next day and after a reload, for the players’ roll too; and their device has no start, no choice and no table', async () => {
    const { gm, sam, campaign } = await special();
    putOn(campaign, 'gloam');
    const theirs = await weatherFor(sam, campaign, 'player');
    expect([theirs.kind, theirs.now.tableId, theirs.die, theirs.special]).toEqual(['due', 'gloam-sky', 'd4', undefined]);
    expect((await world.db.from('library_entries').select('kind').eq('kind', 'table')).data).toEqual([]);
    expect((await world.db.from('library_entry_secrets').select('id')).data).toEqual([]);

    world.signInAs(gm);
    Object.assign(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!, { seconds: 86400 * 40 });
    // 40 days on the calendar says summer; the season that is on still wins.
    const mine = await weatherFor(gm, campaign, 'gm');
    expect(mine.now).toMatchObject({ season: 'summer', tableId: 'gloam-sky' });
    expect(mine.now.period).toBeGreaterThan(0);
    expect(mine.special).toMatchObject({ on: 'gloam', seasons: [{ id: 'gloam', start: 'At a new moon.', lasts: '1d6 days' }, { id: 'longmist', effects: 'Sound carries far.' }] });
  });

  // Purpose (review of PR 2519): the season that is on is saved where every member's device reads it. So a pack that keeps
  // its special seasons from players gives the GM none to put on, and the calendar's weather goes on for both.
  it('a pack that keeps its special seasons from players offers the GM none, so no id of one is ever saved', async () => {
    const { gm, sam, campaign } = await special();
    const readable = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!.data as Record<string, unknown>;
    const hidden = world.tables.library_entry_secrets.find((e) => e.id === 'entry-fen-rules')!.data as Record<string, unknown>;
    hidden.gmOnly = ['specialSeasons'];
    delete readable.specialSeasons;
    const mine = await weatherFor(gm, campaign, 'gm');
    expect([mine.kind, mine.now.tableId, mine.special]).toEqual(['due', 'spring-sky', undefined]);
    const theirs = await weatherFor(sam, campaign, 'player');
    expect([theirs.kind, theirs.now.tableId]).toEqual(['due', 'spring-sky']);
  });

  // Purpose: a pack updated to have the season no more leaves the calendar's; the GM's row says so. Where the pack keeps its
  // seasons from players, their device is not told another season's table.
  it('a season that the pack no longer has is the calendar’s again; one that a player cannot read asks for no roll', async () => {
    const { gm, sam, campaign } = await special();
    putOn(campaign, 'old-dusk');
    expect(await weatherFor(gm, campaign, 'gm')).toMatchObject({ kind: 'due', now: { tableId: 'spring-sky' }, special: { on: null } });
    expect((await weatherFor(sam, campaign, 'player')).kind).toBe('unset');
  });
});

// The GM's view as the player (page 32, pg32-3; C15c of plans/test-feedback-2026-11-19.md). Purpose, in plain words:
//   In the GM's view of Wren's Player tab the notices box holds Sam's weather prompt, with Sam's die; a roll the GM
//   enters there is the GM's (the record and its log line name him), and its Undo puts it back to due.
describe("the weather prompt in the GM's view as the player (C15c)", () => {
  it('shows Sam’s prompt with the die; the GM’s roll there is logged as his, with Undo', async () => {
    const { gm, campaign } = await table();
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: "View Wren’s sheet" }));
    await user.click(await screen.findByRole('button', { name: NOTICES }));
    const notices = within(await screen.findByRole('dialog', { name: 'Notices' }));
    const before = world.tables.events.length;
    await notices.findByLabelText(FIELD);
    await enterRoll(user, notices, '2');
    await waitFor(() => expect(weatherOf()).toMatchObject([{ result: 'Drizzle', entered_by: gm }]));
    expect(world.tables.events.slice(before).map((e) => [e.type, e.actor_user_id])).toEqual([['weather.enter', gm]]);
    const toast = (await screen.findAllByText(/Drizzle/)).map((el) => el.closest('.toast')).find(Boolean) as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(weatherOf()).toEqual([]));
  });
});
