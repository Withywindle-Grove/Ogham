// @vitest-environment jsdom
// S5, the town's and downtime's top (plan docs/plans/dec-9-the-whole-scene.md row S5; page 16, T4, T5 and T6's Start
// sheet; st-1, st-8, mc-69, ic-5; the lead's rulings of 2026-11-15), clicked through like a person would, against the
// stand-in database. Invented rules only.
//   In town the part of the day and its step stand under the place's card (#1669): the step reads "Advance time"
//   (whatever its length) and is quiet, and nothing is the accent; Weather, where it has a view, is the page's tile;
//   there is no Light fact and no safety fact.
//   The ⋯ menu's Start expedition (#1670) opens its sheet (SB2, #1695; its own tests: StartExpedition.test.tsx): Where
//   (Locations only, under their Area, where a pack gives any), then Start, in the setting's mode for the way the place
//   is explored.
//   Downtime: "Next day" with no accent, and Start expedition in the menu; no fact but Weather (none today: the weather
//   is kept per expedition).
//   The mode's own advance words stay where they were: an expedition in a town mode still says "Next part of day".
//   Start expedition only while a session runs (p2p-4; page 24, DP2, approved 2026-11-18; B6): with no session Start is
//   the one accent, paused Resume is; running, Advance time stands under the card; the same in downtime.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openDepart, openTimeOptions, startExpedition, timeOption, wayOfExploring, WHERE } from '../testing/depart.ts';
import { nextStep } from '../testing/nextStep.ts';
import { typePlace } from '../testing/pickPlace.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const MORNING = 6 * 3600;

/** A GM, one player's character, invented rules: a market town by parts of the day (one, or `parts`), and cellars by the turn. */
function table({ parts = 1, mode = 'adventure', more = [] }: { parts?: number; mode?: 'adventure' | 'downtime'; more?: [name: string, unit: string][] } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-quay-rules',
    pack_id: 'pack-quay',
    kind: 'rulesSet',
    pack_entry_id: 'quay-rules',
    name: 'Quay rules',
    data: {
      id: 'quay-rules',
      name: 'Quay rules',
      exploration: {
        modes: [
          { id: 'quay', name: 'Market town', step: { value: parts, unit: 'partOfDay' }, procedure: [], checks: [] },
          { id: 'cellars', name: 'Under the quay', step: { value: 1, unit: 'turn' }, procedure: [], checks: [] },
          ...more.map(([name, unit], i) => ({ id: `more-${i}`, name, step: { value: 1, unit }, procedure: [], checks: [] })),
        ],
      },
    },
  });
  world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = MORNING;
  world.tables.campaigns.find((c) => c.id === campaign)!.mode = mode;
  return { gm, sam, campaign };
}

/** The GM's Scene for the campaign, with no session started. */
async function openScene(gm: string) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

async function openGm(gm: string) {
  const user = await openScene(gm);
  await user.click(await screen.findByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1');
  return user;
}

/** The ⋯ menu's rows, by their words, the menu shut again after. */
const menuWords = async (user: ReturnType<typeof userEvent.setup>) => {
  await openTimeOptions(user);
  const words = [...document.querySelectorAll('.more-menu__panel button')].map((b) => b.textContent);
  await user.keyboard('{Escape}');
  return words;
};
const facts = () => screen.queryByRole('group', { name: 'Scene facts' });
const factLabels = () => [...(facts()?.querySelectorAll('.scene-fact__label') ?? [])].map((l) => l.textContent);
/** Every accent button on the page (one accent a screen). */
const accents = () => [...document.querySelectorAll('.button-primary, .raised-tile--accent')].filter((b) => !b.closest('[role="dialog"]'));

describe("the town's top (S5, T4)", () => {
  // Purpose: in town the part of the day and its step stand under the place's card (#1669); the step reads "Advance
  // time" and is quiet, nothing is the accent (Start expedition is a row of the ⋯ menu, SB2), and the facts are the part
  // of the day alone: no Light fact (mc-69), no safety fact.
  it('names the part of the day under the card, with Advance time quiet and no accent; no Light or safety fact', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const step = await nextStep('Advance time');
    expect(step.closest('.scene-page__time')).not.toBeNull();
    expect(facts()!.closest('.scene-page__time')).not.toBeNull();
    expect(step.className).not.toContain('button-primary');
    expect(accents()).toEqual([]);
    expect(factLabels()).toEqual(['Part of the day']);
    expect(within(facts()!).getByText('Morning')).toBeTruthy();
    expect(within(facts()!).getByText('Afternoon comes next.')).toBeTruthy();
    expect(screen.queryByText(/light left|^Night\.$|Dusk/)).toBeNull();
    // The mode's advance words are not here, and Start expedition is the menu's alone.
    expect(screen.queryByRole('button', { name: 'Start expedition' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next part of day' })).toBeNull();
    expect((await menuWords(user))[0]).toBe('Start expedition');
  });

  // Purpose: the town's step reads "Advance time" for a two-part step too ("Next 2 parts of the day" goes), and moves
  // two parts; the header's date names no part of the day (97-G1): the part of the day's tile does.
  it('reads Advance time for a two-part step, and moves two parts', async () => {
    const { gm } = table({ parts: 2 });
    const user = await openGm(gm);
    await user.click(await nextStep('Advance time'));
    expect(screen.queryByRole('button', { name: 'Next 2 parts of the day' })).toBeNull();
    await waitFor(() => expect(within(facts()!).getByText('Morning comes next.')).toBeTruthy());
    expect(within(facts()!).getByText('Night')).toBeTruthy();
    expect(document.querySelector('.top-row .scene-bar__date')?.textContent).not.toMatch(/night/i);
  });

  // Purpose: a tap on the part of the day opens Advance time, and its name says so.
  it('the part of the day opens Advance time, read aloud as such', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    await user.click(await screen.findByRole('button', { name: 'Part of the day: Morning. Afternoon comes next. Advance time' }));
    expect(await screen.findByRole('dialog', { name: 'Advance time' })).toBeTruthy();
  });

  // Purpose (S15; #883's review): a player in town reads the part of the day but never moves the clock: their tile's
  // name has no "Advance time", and a tap opens the part's words to read, never the clock's sheet.
  it("a player's part of the day opens its words, never Advance time", async () => {
    const { gm, sam, campaign } = table();
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    const part = await screen.findByRole('button', { name: 'Part of the day: Morning. Afternoon comes next.' });
    expect(screen.queryByRole('button', { name: /Advance time/ })).toBeNull();
    await user.click(part);
    const words = within(await screen.findByRole('dialog', { name: 'Part of the day' }));
    expect(words.getByText('Morning. Afternoon comes next.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /Advance time/ })).toBeNull();
    expect(words.queryByRole('textbox')).toBeNull();
  });

  // Purpose: an expedition in the town mode keeps the mode's own step, "Next part of day"; a step that brings nothing
  // says so in its toast (sf-3, ⚑ 4: no "<title>, nothing due" line stands during an expedition).
  it('an expedition in the town mode keeps "Next part of day"; its toast says nothing is due', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    await startExpedition(user, undefined, 'Wilderness');
    await screen.findByRole('heading', { name: 'Market town, morning' });
    expect(world.tables.expeditions.at(-1)!.mode).toBe('quay');
    await user.click(await nextStep('Next part of day'));
    // During an expedition the toast says "nothing due"; no line stands on the Scene (sf-3, ⚑ 4).
    await waitFor(() => expect(Array.from(document.querySelectorAll('.toast')).some((t) => /, nothing due\./.test(t.textContent ?? ''))).toBe(true));
    expect(screen.queryByText('Next part of day, nothing due')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Advance time' })).toBeNull();
  });
});

describe("the top by the session's state (p2p-4; page 24, DP2)", () => {
  // Purpose: with no session yet, Start is the page's one accent, no step stands beside it, and the ⋯ menu has no Start
  // expedition.
  it('no session yet: Start, the one accent, and no Start expedition', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    const start = await screen.findByRole('button', { name: 'Start session' });
    expect(accents()).toEqual([start]);
    expect(screen.queryByRole('button', { name: 'Advance time' })).toBeNull();
    const words = await menuWords(user);
    expect(words).toContain('Start session');
    expect(words).not.toContain('Start expedition');
  });

  // Purpose: with the session paused, Resume is the one accent, no step stands under the card, and the ⋯ menu has no
  // Start expedition; Resume brings Start expedition back, and Advance time under the card (#1669).
  it('paused: Resume, the one accent; Resume brings Start expedition back, and Advance time under the card', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    expect(await menuWords(user)).toContain('Start expedition');
    expect(await nextStep('Advance time')).toBeTruthy();
    await timeOption(user, 'End session');
    const resume = await screen.findByRole('button', { name: 'Resume session' });
    expect(accents()).toEqual([resume]);
    expect(await menuWords(user)).not.toContain('Start expedition');
    expect(screen.queryByRole('button', { name: 'Advance time' })).toBeNull();
    await user.click(resume);
    expect(await screen.findByText('Session 2')).toBeTruthy();
    expect(await nextStep('Advance time')).toBeTruthy();
    expect(await menuWords(user)).toContain('Start expedition');
    expect(accents()).toEqual([]);
  });

  // Purpose: in downtime too, Start expedition waits for a session; once it runs, Next day stands under the card
  // (#1669).
  it('downtime: no Start expedition with no session, then Start expedition, and Next day under the card', async () => {
    const { gm } = table({ mode: 'downtime' });
    const user = await openScene(gm);
    await screen.findByRole('button', { name: 'Start session' });
    expect(await menuWords(user)).not.toContain('Start expedition');
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1');
    expect(await nextStep('Next day')).toBeTruthy();
    expect(await menuWords(user)).toContain('Start expedition');
  });
});

describe('Start expedition from the town (SB2, #1695)', () => {
  // Purpose: with a place picked, Start starts one expedition in the setting's mode for the way chosen and closes the
  // sheet (the sheet's own tests: StartExpedition.test.tsx).
  it('starts in the mode of the way chosen, and closes', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    await startExpedition(user, 'Bog Ford', 'Dungeon');
    expect(await screen.findByRole('heading', { name: 'Under the quay, turn 1' })).toBeTruthy();
    expect(world.tables.expeditions.filter((x) => !x.undone).map((x) => x.mode)).toEqual(['cellars']);
    expect(screen.queryByRole('dialog', { name: 'Start expedition' })).toBeNull();
  });
});

describe("Start expedition's Where?: Locations only (p2p-2, p2p-5; page 24, DP1)", () => {
  /** An adventure pack with Locations under two Areas (invented): The Drowned Harbour and The Shingle Beach. */
  function withLocations(campaign: string, gm: string) {
    world.tables.packs.push({ id: 'pack-isle', owner_user_id: gm, campaign_id: null, name: 'Saltwick Isle', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-isle', campaign_id: campaign, pack_id: 'pack-isle', pack_name: 'Saltwick Isle', option_choices: {}, overrides: {}, priority: 2 });
    const places = [
      { id: 'a1-isle', name: 'Saltwick Island', type: 'region', parentId: null },
      { id: 'a2-harbour', name: 'The Drowned Harbour', type: 'area', parentId: 'a1-isle', mode: 'pointToPoint' },
      { id: 'a3-anchorage', name: 'The Anchorage', type: 'location', parentId: 'a2-harbour' },
      { id: 'a4-jetty', name: 'The Jetty', type: 'location', parentId: 'a2-harbour', key: '1' },
      { id: 'a5-wreck', name: 'The Wreck', type: 'location', parentId: 'a2-harbour', key: '2' },
      { id: 'a6-beach', name: 'The Shingle Beach', type: 'area', parentId: 'a1-isle' },
      { id: 'a7-landing', name: 'The Landing', type: 'location', parentId: 'a6-beach' },
    ];
    for (const data of places) world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: 'pack-isle', kind: 'location', pack_entry_id: data.id, name: data.name, data });
  }

  // Purpose (B7, sf-2): Where? lists the Locations, each under its Area's name, the first Area open (no place played
  // yet) and the others folded, with no Area or Region as a row; the search stands over them; a pack with no Locations
  // (a hex) unfolds in place under From your packs; Other… takes a typed name.
  it('lists Locations under their Area, the packs with other places, then Other…', async () => {
    const { gm, campaign } = table();
    withLocations(campaign, gm);
    world.tables.packs.push({ id: 'pack-wilds', owner_user_id: gm, campaign_id: null, name: 'Fen Wilds', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'link-wilds', campaign_id: campaign, pack_id: 'pack-wilds', pack_name: 'Fen Wilds', option_choices: {}, overrides: {}, priority: 3 });
    world.tables.library_entries.push({ id: 'entry-w-0412', pack_id: 'pack-wilds', kind: 'location', pack_entry_id: 'w-0412', name: 'Oath Isle', data: { id: 'w-0412', name: 'Oath Isle', type: 'location', parentId: null, hex: '0412', key: '0412' } });
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await user.click(sheet.getByRole('button', { name: 'Where: Pick a Location' }));
    const picker = within(await screen.findByRole('dialog', { name: /Where\?$/ }));
    const harbour = within(await picker.findByRole('region', { name: 'The Drowned Harbour' }));
    expect(harbour.getAllByRole('button', { pressed: false }).map((b) => b.textContent)).toEqual(['1. The Jetty', '2. The Wreck', 'The Anchorage']);
    const beach = within(picker.getByRole('region', { name: 'The Shingle Beach' }));
    expect(beach.queryAllByRole('button', { pressed: false })).toEqual([]);
    await user.click(beach.getByRole('button', { name: 'Show The Shingle Beach' }));
    expect(beach.getAllByRole('button', { pressed: false }).map((b) => b.textContent)).toEqual(['The Landing']);
    expect(picker.queryByRole('button', { name: /^(Saltwick Island|The Drowned Harbour|The Shingle Beach)$/ })).toBeNull();
    expect(picker.getByRole('textbox', { name: 'Search places by name or map number' })).toBeTruthy();
    await user.click(picker.getByRole('button', { name: 'Show Fen Wilds' }));
    expect(picker.getByRole('button', { name: '0412. Oath Isle' })).toBeTruthy();
    await user.click(picker.getByRole('button', { name: /^Other: a place/ }));
    await user.type(picker.getByRole('textbox', { name: "A place that isn't listed" }), 'Bog Ford');
    await user.click(picker.getByRole('button', { name: 'Set place' }));
    expect(await sheet.findByRole('button', { name: 'Where: Bog Ford' })).toBeTruthy();
  });

  // Purpose (B7, sf-2): nothing else stands among the Locations: the list's own buttons are the Areas' folds, the open
  // Area's Locations and Other….
  it('has no row but its Locations, their folds and Other…', async () => {
    const { gm, campaign } = table();
    withLocations(campaign, gm);
    const user = await openGm(gm);
    await user.click((await openDepart(user)).getByRole('button', { name: 'Where: Pick a Location' }));
    const picker = within(await screen.findByRole('dialog', { name: /Where\?$/ }));
    await picker.findByRole('region', { name: 'The Drowned Harbour' });
    expect(picker.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'Close',
      'Fold The Drowned Harbour',
      '1. The Jetty',
      '2. The Wreck',
      'The Anchorage',
      'Show The Shingle Beach',
      'Other: a place that isn’t listed',
    ]);
  });

  // Purpose (B7, SB2): a picked Location fills in Where (its name, its Area under it), ticked when the picker opens
  // again; in an Area played point to point Start starts there point to point, with no tap on the row.
  it('a picked Location starts point to point in an Area played so', async () => {
    const { gm, campaign } = table();
    withLocations(campaign, gm);
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await user.click(sheet.getByRole('button', { name: 'Where: Pick a Location' }));
    await user.click(await screen.findByRole('button', { name: 'The Anchorage' }));
    const where = await sheet.findByRole('button', { name: 'Where: The Anchorage, The Drowned Harbour' });
    expect(where.textContent).toBe('The AnchorageThe Drowned Harbour');
    await user.click(where);
    expect((await screen.findByRole('button', { name: 'The Anchorage' })).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'The Anchorage' }));
    await startExpedition(user, undefined, null);
    expect(await screen.findByRole('heading', { name: /^Point to point, turn 1$/ })).toBeTruthy();
    expect(world.tables.expeditions.filter((x) => !x.undone).map((x) => x.mode)).toEqual(['app:point-to-point']);
  });

  // Purpose (#2296): the GM's tap on another choice wins over an Area played point to point: the expedition starts by
  // the setting's own mode, and the tap is kept for the place.
  it("a tap on Dungeon wins over an Area's point to point", async () => {
    const { gm, campaign } = table();
    withLocations(campaign, gm);
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await user.click(sheet.getByRole('button', { name: 'Where: Pick a Location' }));
    await user.click(await screen.findByRole('button', { name: 'The Anchorage' }));
    await startExpedition(user, undefined, 'Dungeon');
    await waitFor(() => expect(world.tables.expeditions.filter((x) => !x.undone)).toHaveLength(1));
    expect(world.tables.expeditions.find((x) => !x.undone)!.mode).not.toBe('app:point-to-point');
    expect(world.tables.exploration_choices.map((c) => c.way)).toEqual(['dungeon']);
  });

  // Purpose (p2p-6; B8's Departures 3 and 5): once under way point to point, the GM's step is one unit of the ways
  // leaving the party's Location (here an hour's row to the Jetty), not a turn.
  it('steps by the unit of the ways leaving the Location', async () => {
    const { gm, campaign } = table();
    withLocations(campaign, gm);
    world.tables.library_entries.push({ id: 'entry-route-anchorage-jetty', pack_id: 'pack-isle', kind: 'route', pack_entry_id: 'anchorage-jetty', name: 'anchorage-jetty', data: { from: 'a3-anchorage', to: 'a4-jetty', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'hour' }] } });
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await user.click(sheet.getByRole('button', { name: 'Where: Pick a Location' }));
    await user.click(await screen.findByRole('button', { name: 'The Anchorage' }));
    await startExpedition(user, undefined, null);
    await screen.findByRole('heading', { name: /^Point to point, / });
    const clock = () => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds);
    const before = clock();
    await user.click(await nextStep('Next hour'));
    await waitFor(() => expect(clock()).toBe(before + 3600));
  });
});

describe("Start expedition's pick stays in the sheet (#864's review)", () => {
  // Purpose: a place and a way picked in the sheet and left with ✕ change nothing in town: Advance time still steps a
  // part of the day, the part of the day's tile stays and no way is kept; the sheet opens again with nothing picked.
  it('a pick left with ✕ leaves the town step and the tile as they were', async () => {
    const { gm } = table();
    const user = await openGm(gm);
    const sheet = await openDepart(user);
    await typePlace(user, 'Bog Ford', WHERE, sheet);
    await user.click((await wayOfExploring(user)).getByRole('button', { name: 'Dungeon' }));
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Start expedition' })).toBeNull());
    expect(factLabels()).toEqual(['Part of the day']);
    await user.click(await nextStep('Advance time'));
    await waitFor(() => expect(within(facts()!).getByText('Afternoon')).toBeTruthy());
    expect(world.tables.events.filter((e) => e.type === 'time.partOfDay')).toHaveLength(1);
    expect(world.tables.exploration_choices).toEqual([]);
    expect((await openDepart(user)).getByRole('button', { name: 'Where: Pick a Location' })).toBeTruthy();
  });
});

describe('Start expedition in a settlement (#1695; 05 ST1)', () => {
  // Purpose: a settlement explored as the Wilderness starts on the setting's town mode, by the part of the day, before
  // its mode by the day; an ordinary place there starts by the day.
  it('starts on the town mode, an ordinary place by the day', async () => {
    const { gm, campaign } = table({ more: [['Day by day', 'day']] });
    world.tables.places.push({ id: 'quay', campaign_id: campaign, name: 'Lantern Quay', description: '', version: 1, undone: false, settlement: { size: 'small', population: null }, safety: null });
    const user = await openGm(gm);
    await startExpedition(user, 'Lantern Quay', null);
    expect(await screen.findByRole('heading', { name: 'Market town, morning' })).toBeTruthy();
    cleanup();
    world.tables.expeditions.at(-1)!.ended_at = MORNING;
    const again = await openScene(gm);
    await startExpedition(again, 'Bog Ford', null);
    expect(await screen.findByRole('heading', { name: 'Day by day, day 1' })).toBeTruthy();
  });
});

describe("downtime's top (S5, T5; a placeholder, dw-1)", () => {
  // Purpose: in downtime "Next day" has no accent, the ⋯ menu's Start expedition starts one (the lead: downtime keeps a
  // way to), nothing is the accent, and no fact but Weather shows (none today: no weather outside an expedition).
  it('Next day with no accent, and Start expedition in the menu; no fact but Weather', async () => {
    const { gm } = table({ mode: 'downtime' });
    const user = await openGm(gm);
    const next = await nextStep('Next day');
    expect(next.className).not.toContain('button-primary');
    expect(accents()).toEqual([]);
    expect(factLabels().filter((l) => l !== 'Weather')).toEqual([]);
    expect(screen.queryByText(/light left|^Night\.$|Dusk|^Morning\.$/)).toBeNull();
    // Start expedition opens the same sheet, and starts from downtime.
    await startExpedition(user, undefined, 'Wilderness');
    expect(await screen.findByRole('heading', { name: 'Market town, morning' })).toBeTruthy();
  });
});
