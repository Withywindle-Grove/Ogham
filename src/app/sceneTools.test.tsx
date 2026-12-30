// @vitest-environment jsdom
// The whole Scene's S2 and S3 (plan docs/plans/dec-9-the-whole-scene.md; page 16, T6b and T5, approved 2026-11-14,
// st-4, st-8; pictures of record 0fbaa95f), clicked through like a person would against the stand-in database.
// Invented rules only.
//   S2: the tent is the ⋯ menu's "Camp" since #1670 (the encounter check is the page's Encounter tile, #1669; Leave the
//   dungeon went, pts-21); there by rule while a session runs on an expedition; not in town, downtime or a paused
//   session. The tent opens a sheet only where the setting has two ways to camp.
//   S3 as SB2 of docs/specs/scene-build.md has it (#1670): the ⋯ menu's rows in the spec's order, each with its icon;
//   in downtime also End downtime, +1 week and To day.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { timeOption } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { encounterTile, nextStep } from '../testing/nextStep.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// The Scene's two reads behind Make camp (B18's review): where the party is, and what waits. Since ST3b (#1202) what
// waits, and which place the party is at, come in the GM's Scene's one read, with the band itself; the place's chain
// is still its own read of the pack (pa-9). That read answers as the stand-in database does ('real'), never answers
// ('pending': still reading), or fails ('fails'). `landed` counts its real answers, and `asked` whether the test put
// the party at a place (only then is the chain read), so a test can tap once, after it has come.
type ReadNow = 'real' | 'pending' | 'fails';
const placeRead = { now: 'real' as ReadNow, landed: 0, asked: false };
vi.mock('../modules/expedition/placeRules.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../modules/expedition/placeRules.ts')>();
  return {
    ...real,
    loadPlaceChain: (...args: Parameters<typeof real.loadPlaceChain>) => {
      if (placeRead.now === 'pending') return new Promise<never>(() => undefined);
      if (placeRead.now === 'fails') return Promise.resolve(null);
      return real.loadPlaceChain(...args).then((read) => {
        placeRead.landed += 1;
        return read;
      });
    },
  };
});

/** The reads behind Make camp have landed, and the Scene has taken them in: one tap is then a fair tap. */
async function campReadsLanded() {
  await waitFor(() => expect(!placeRead.asked || placeRead.landed > 0).toBe(true));
  await act(async () => {
    await Promise.resolve();
  });
}

let world: FakeWorld;

beforeEach(() => {
  placeRead.now = 'real';
  placeRead.landed = 0;
  placeRead.asked = false;
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

/** Invented rules: a creeping turn mode (the dungeon) and a road mode by the day, each with a camp; the leaving rule; Quick camp when asked. */
function table({ quick = false }: { quick?: boolean } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const camp = { procedure: [{ id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' }], ...(quick ? { quick: { option: 'quick-camp' } } : {}) };
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      exploration: {
        modes: [
          { id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], camp },
          { id: 'road', name: 'Fen road', step: { value: 1, unit: 'day' }, procedure: [], checks: [], camp },
        ],
      },
      dungeonExit: { roll: { save: 'nerve' }, safePaths: 'Follow the chalk marks back.' },
    },
  });
  // Quick camp is an optional rule (an option the campaign turns on).
  if (quick) world.tables.library_entries.push({ id: 'entry-option-quick-camp', pack_id: 'pack-fen', kind: 'option', pack_entry_id: 'quick-camp', name: 'Quick camp', data: { id: 'quick-camp', name: 'Quick camp' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: quick ? { 'quick-camp': 'on' } : {}, overrides: {}, priority: 1 });
  return { gm, sam, campaign };
}

async function underWay(gm: string, campaign: string, mode = 'creep') {
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition', { campaign, mode_id: mode });
}

/** An encounter waiting for the GM on the expedition under way: a check's hit, queued and not yet started or dismissed. */
function encounterWaits(gm: string, campaign: string) {
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.check_results.push({
    id: 'check-lurkers', campaign_id: campaign, expedition_id: expedition, check_key: 'mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
    table_id: null, roll: '2', row_text: 'Bog lurkers (1d4)', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-18T10:00:00Z',
  });
  world.tables.waiting_encounters.push({ id: 'waiting-lurkers', campaign_id: campaign, expedition_id: expedition, check_result_id: 'check-lurkers', watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-18T10:00:00Z' });
}

/**
 * The party at a Location of an invented adventure pack: the Jetty (no mark) or the Wreck, which the pack marks
 * `noCamp: true` ("no camp here", p2p-31).
 */
function partyAt(gm: string, campaign: string, entryId: 'the-jetty' | 'the-wreck') {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-18T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 2 });
  const places: Record<string, Record<string, unknown>> = {
    'drowned-harbour': { name: 'The Drowned Harbour', type: 'area' },
    'the-jetty': { name: 'The Jetty', type: 'location', parentId: 'drowned-harbour', key: '1' },
    'the-wreck': { name: 'The Wreck', type: 'location', parentId: 'drowned-harbour', key: '2', noCamp: true },
  };
  for (const [id, data] of Object.entries(places)) world.tables.library_entries.push({ id: `entry-reed-${id}`, pack_id: 'pack-reed', kind: 'location', pack_entry_id: id, name: String(data.name), data: { id, ...data } });
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-here', campaign_id: campaign, name: String(places[entryId]!.name), description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-reed', pack_entry_id: entryId, pack_type: 'location', pack_parent_id: 'drowned-harbour', pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-18T00:00:00Z', updated_at: '2026-11-18T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-here', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-here', shown: true, created_at: '2026-11-18T00:00:00Z', undone: false, moved_on: false });
  placeRead.asked = true;
}

async function openGm(gm: string) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

// The band's sheets carry the band's heading over their title (T6b), which a screen reader hears first.
const SHEET_CAMP = /: Make camp$/;
const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  return document.querySelector('.more-menu__panel') as HTMLElement;
};
const menuWords = (panel: HTMLElement) => [...panel.querySelectorAll('button')].map((b) => (b.querySelector('.more-menu__words > span:first-child')?.textContent ?? b.textContent ?? '').trim());

describe("the tent, the ⋯ menu's Camp (S2; #1670)", () => {
  // Purpose: in a dungeon whose setting has a camp rule and the leaving rule, the ⋯ menu holds the tent, "Camp", with
  // its icon; the page draws no button for it, the encounter check is the page's Encounter tile (#1669), and there is no
  // Leave the dungeon (pts-21).
  it('holds Camp in a turn mode, with its icon, and the page has no button for it; Encounter is a tile', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    const user = await openGm(t.gm);
    expect(await encounterTile()).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Quick actions' })).toBeNull();
    expect(screen.queryByRole('button', { name: /camp/i })).toBeNull();
    const panel = await openMenu(user);
    const b = await within(panel).findByRole('button', { name: 'Camp' });
    expect(b.querySelector('svg')).toBeTruthy();
    expect(b.hasAttribute('disabled')).toBe(false);
    expect(menuWords(panel)).not.toContain('Leave the dungeon');
  });

  // Purpose (B10; p2p-22): in point to point there is no Leave row: leaving is Move on's End expedition at a way out,
  // though the setting has the leaving rule; End expedition stays in the menu.
  it('has no Leave the dungeon in point to point, and End expedition stays in the menu', async () => {
    const t = table();
    await underWay(t.gm, t.campaign, 'app:point-to-point');
    const user = await openGm(t.gm);
    expect(await nextStep(/^Next /)).toBeTruthy();
    const words = menuWords(await openMenu(user));
    expect(words).not.toContain('Leave the dungeon');
    expect(words).toContain('End expedition');
  });

  // Purpose: there is no Camp in downtime, nor while the session is paused.
  it('has no Camp in downtime or while paused', async () => {
    const t = table();
    world.signInAs(t.gm);
    await world.db.rpc('start_session', { campaign: t.campaign });
    const user = await openGm(t.gm);
    await nextStep('Next day');
    expect(menuWords(await openMenu(user))).not.toContain('Camp');
    cleanup();
    await world.db.rpc('start_expedition', { campaign: t.campaign, mode_id: 'creep' });
    const session = world.tables.sessions.find((s) => s.campaign_id === t.campaign)!;
    await world.db.rpc('end_session', { campaign: t.campaign, session: String(session.id) });
    const again = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Resume session' });
    const words = menuWords(await openMenu(again));
    expect(words).toContain('Resume session');
    expect(words).not.toContain('Camp');
  });

  // Purpose: with one way to camp the tent makes camp at once, with no sheet and no toast: the camp card shows the
  // camp, and its Undo is in the log (92-7; #1342).
  it('makes camp at once where the setting has one way, with no toast', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    await timeOption(user, 'Camp');
    await waitFor(() => expect(world.tables.camps.filter((c) => !c.undone)).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: SHEET_CAMP })).toBeNull();
    expect(screen.queryByText('Camp made')).toBeNull();
  });

  // Purpose: where the setting has Quick camp the tent opens a sheet with Make camp and Quick camp; Quick camp makes a
  // quick camp, with no toast (#1342).
  it('opens a sheet with Make camp and Quick camp where the setting has two ways; Quick camp makes one with no toast', async () => {
    const t = table({ quick: true });
    await underWay(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    await timeOption(user, 'Camp');
    const sheet = within(await screen.findByRole('dialog', { name: SHEET_CAMP }));
    expect(sheet.getByRole('button', { name: 'Make camp' }).className).toContain('button-primary');
    await user.click(sheet.getByRole('button', { name: 'Quick camp' }));
    await waitFor(() => expect(world.tables.camps.filter((c) => !c.undone).map((c) => c.quick)).toEqual([true]));
    expect(screen.queryByText('Quick camp made')).toBeNull();
  });

  // Purpose (B18, p2p-23): while an encounter waits, the tent explains in a pop-up and makes no camp; once the
  // pop-up is closed nothing has changed.
  it('while an encounter waits, the tent explains in a pop-up and makes no camp', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    encounterWaits(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    // The card waits behind the "!" (notices-for-the-gm), which is on.
    await screen.findByRole('button', { name: 'Urgent, 1 waiting' });
    await timeOption(user, 'Camp');
    const why = within(await screen.findByRole('dialog', { name: 'Make camp' }));
    expect(why.getByText('An encounter is waiting. Start it or dismiss it behind the "!", then make camp.')).toBeTruthy();
    expect(screen.queryByText('Camp made')).toBeNull();
    expect(world.tables.camps).toHaveLength(0);
    await user.click(why.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Make camp' })).toBeNull();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18): where the setting has two ways to camp, a waiting encounter stops the tent before its sheet: the
  // GM is never offered Quick camp as a way round.
  it('a waiting encounter stops the tent before the two-ways sheet', async () => {
    const t = table({ quick: true });
    await underWay(t.gm, t.campaign);
    encounterWaits(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    await timeOption(user, 'Camp');
    expect(await screen.findByText(/An encounter is waiting\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick camp' })).toBeNull();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18, p2p-23, p2p-31): at a Location the pack marks "no camp here" the tent explains in its own words,
  // naming the place, and makes no camp.
  it('at a Location marked "no camp here", the tent explains in its own words and makes no camp', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    partyAt(t.gm, t.campaign, 'the-wreck');
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    // One tap, once the place has been read.
    await campReadsLanded();
    await timeOption(user, 'Camp');
    expect(within(await screen.findByRole('dialog', { name: 'Make camp' })).getByText('The adventure pack says there is no camp at The Wreck. Move on, then make camp.')).toBeTruthy();
    expect(screen.queryByText('Camp made')).toBeNull();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18's review): until the Scene has read where the party is, it cannot know the place allows a camp. A
  // tap in that time says it is still reading, and makes no camp, even at a place that would allow one.
  it('while the place is still being read, the tent says so and makes no camp', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    partyAt(t.gm, t.campaign, 'the-wreck');
    placeRead.now = 'pending';
    const user = await openGm(t.gm);
    await timeOption(user, 'Camp');
    expect(within(await screen.findByRole('dialog', { name: 'Make camp' })).getByText('Still reading what is waiting here. Try again in a moment.')).toBeTruthy();
    expect(screen.queryByText('Camp made')).toBeNull();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18's review; ST3b, #1202): what waits comes in the same read as the band, so it is never still being read
  // once the tent shows: the first tap knows an encounter waits, and makes no camp.
  it('knows what waits from the first tap, and makes no camp while an encounter waits', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    encounterWaits(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await timeOption(user, 'Camp');
    expect(within(await screen.findByRole('dialog', { name: 'Make camp' })).getByText('An encounter is waiting. Start it or dismiss it behind the "!", then make camp.')).toBeTruthy();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18's review): a read that failed is not "nothing here". The tent says it couldn't read and makes no
  // camp, at a marked Location and at any other; the tap asks for the read again, so once the connection is back the
  // next tap is answered rightly (here: the marked Location's own words).
  it('when the place could not be read, the tent says so, makes no camp, and reads again', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    partyAt(t.gm, t.campaign, 'the-wreck');
    placeRead.now = 'fails';
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await timeOption(user, 'Camp');
    const why = within(await screen.findByRole('dialog', { name: 'Make camp' }));
    expect(why.getByText("Couldn't read what is waiting here. Check your connection and try again.")).toBeTruthy();
    expect(world.tables.camps).toHaveLength(0);
    // The connection is back: the tap above asked again, and that read lands.
    placeRead.now = 'real';
    await user.click(why.getByRole('button', { name: 'Close' }));
    await timeOption(user, 'Camp');
    await user.click(within(await screen.findByRole('dialog', { name: 'Make camp' })).getByRole('button', { name: 'Close' }));
    await campReadsLanded();
    await timeOption(user, 'Camp');
    expect(within(await screen.findByRole('dialog', { name: 'Make camp' })).getByText('The adventure pack says there is no camp at The Wreck. Move on, then make camp.')).toBeTruthy();
    expect(world.tables.camps).toHaveLength(0);
  });

  // Purpose (B18): at a Location of the same pack with no mark, and nothing waiting, camp is made as today.
  it('at a Location with no mark and nothing waiting, camp is made as today', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    partyAt(t.gm, t.campaign, 'the-jetty');
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    await timeOption(user, 'Camp');
    await waitFor(() => expect(world.tables.camps.filter((c) => !c.undone)).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: 'Make camp' })).toBeNull();
  });

  // Purpose (FX3-15, #939): the log's Undo of Make camp (its toast went, #1342) takes back the camp just made, on the
  // row its command answered; an older camp of the same expedition, still open, stays.
  it("the log's Undo of Make camp takes back the camp just made, and leaves an older one", async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    partyAt(t.gm, t.campaign, 'the-jetty');
    const trip = world.tables.expeditions.find((x) => x.campaign_id === t.campaign && !x.undone)!;
    world.tables.camps.push({
      id: 'camp-older', campaign_id: t.campaign, expedition_id: trip.id, group_number: 1, day: 99, quick: false, fire_type_id: null, fire_name: null, fuel_item: null,
      applied_at: null, created_by: t.gm, undone: false, version: 1, created_at: '2026-12-01T19:00:00Z', updated_at: '2026-12-01T19:00:00Z',
    });
    const user = await openGm(t.gm);
    await screen.findByRole('button', { name: 'Time options' });
    await campReadsLanded();
    await timeOption(user, 'Camp');
    await waitFor(() => expect(world.tables.camps.filter((c) => !c.undone)).toHaveLength(2));
    expect((await undoNewestFromLog(world, { id: t.gm, roles: { [t.campaign]: 'gm' } }, t.campaign, 'camp.open')).ok).toBe(true);
    await waitFor(() => expect(world.tables.camps.filter((c) => !c.undone).map((c) => c.id)).toEqual(['camp-older']));
  });

  // Purpose (SB2, #1670): while the session is paused the page has no step to refuse: Resume stands in Move on's place,
  // on the accent, and Next turn is not on the page. (The Encounter tile while paused: encounterSheet.test.tsx.)
  it('Resume stands in the place of Move on and Next turn while the session is paused', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    const session = world.tables.sessions.find((s) => s.campaign_id === t.campaign)!;
    await world.db.rpc('end_session', { campaign: t.campaign, session: String(session.id) });
    await openGm(t.gm);
    expect((await screen.findByRole('button', { name: 'Resume session' })).className).toContain('raised-tile--accent');
    expect(screen.queryByRole('button', { name: /^Next / })).toBeNull();
    expect(screen.queryByRole('button', { name: /Move on/ })).toBeNull();
  });

  // Purpose: with no wandering check and no table, the Encounter tile's sheet says so (never a button that does nothing).
  it('the Encounter tile’s sheet says there is no table when the mode has no wandering check', async () => {
    const t = table();
    await underWay(t.gm, t.campaign);
    const user = await openGm(t.gm);
    await user.click(await encounterTile());
    expect(await screen.findByText('No encounter table here.')).toBeTruthy();
  });
});

describe('the ⋯ menu (S3; #1670, SB2)', () => {
  // Purpose (SB2): on an expedition by the day the menu holds the spec's rows in the spec's order, each its icon and
  // its words alone, with the way as it is beside Exploration (scn-12; #1680). Rest stands though this setting has no rest
  // rule: a night can start all the same (SB26, #1805). Camp comes after it. The rows that left it (Encounter tables,
  // Procedure, Travelling in darkness, Exploration method, Advance by, Reminders) are gone.
  it("lists the spec's rows in its order on an expedition, each with its icon", async () => {
    const t = table({ quick: true });
    await underWay(t.gm, t.campaign, 'road');
    const user = await openGm(t.gm);
    await nextStep(/^Next /);
    const panel = await openMenu(user);
    // Rest is #1805's row, Timers #1687's, Hooks and rumours #1685's.
    expect(menuWords(panel)).toEqual(['End expedition', 'End session', 'Rest', 'Camp', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration Wilderness']);
    expect(within(panel).queryByRole('switch')).toBeNull();
    for (const b of panel.querySelectorAll('button')) expect(b.querySelector('svg')).toBeTruthy();
  });

  // Purpose: in downtime the menu starts with Start expedition, Exploration has no way beside it (#1680), and downtime's
  // own rows (End downtime, +1 week, To day) come last.
  it('in downtime lists Start expedition first, then End downtime, +1 week and To day last', async () => {
    const t = table();
    world.signInAs(t.gm);
    await world.db.rpc('start_session', { campaign: t.campaign });
    const user = await openGm(t.gm);
    await nextStep('Next day');
    const panel = await openMenu(user);
    expect(menuWords(panel)).toEqual(['Start expedition', 'End session', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration', 'End downtime', '+1 week', 'To day']);
  });
});
