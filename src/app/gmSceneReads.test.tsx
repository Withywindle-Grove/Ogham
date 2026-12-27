// @vitest-environment jsdom
// The GM's Scene reads its band and clock from one read (ST3a, #1200; docs/specs/speed-table.md, ST3). The read
// function public.scene_for_gm becomes the GM's store slice; the band's scene (loadScene), the town switches
// (loadTownSwitches) and the clock-moved facts (clockHasMoved) read from it, so their own reads are gone. Purpose, in
// plain words:
//   1. After the GM's Next turn, his Scene reads scene_for_gm once; the band's own reads are gone (loadScene's reads
//      too, since the weather's hook reads the slice, #1203), and the town switches' read is gone.
//   2. The GM's Scene shows the band from the slice: the session and the heading.
//   3. Page 71 on the GM's Scene, as on a player's: no answer keeps the band under the Error line "The server didn't
//      answer.", and Try again reads again and the line goes.
//   4. Page 71's 1 s threshold on the GM's Scene: a read out under a second shows nothing; over it, "Catching up…"
//      stands in the top row until the answer.
//   5. After the GM's Next turn, the card's, the checks' and the encounter's own reads are gone (ST3b, #1202): the
//      undone dismissals, the place's visit, place and switches, the requests, the pins, the waiting cards, their hits
//      and places, and the reveals. They come from the one scene_for_gm read.
//   6. After an encounter tap (Start encounter, then the surprise answered), the same: one scene_for_gm read, none of
//      those reads; and the card's waiting encounter shows from the slice.
//   7. After the GM's Next turn, a move of the party to another place, and Make camp, each brings one scene_for_gm read
//      and none of the place's, the travel's, the rest's and the camp's own reads, nor the status book's and the
//      weather's campaign reads (ST3c, #1203). The campaign's settings and the setting rules stay outside (pa-9).
//   8. After another device's change that is not about the campaign's own row, the campaign's settings are not read: not
//      with the log's reload (#2304), nor with an answer of scene_for_gm that comes after it (the status book and the
//      weather did, which sent the GM's device 45 requests in place of 44 on a move; #1692, CI run 51322613120).
//   9. After a change made on the GM's whole page (the groups under the band), scene_for_gm is read once, not once for the
//      tap and once for the page, and none of the party groups' own reads of the places (#2301).
// Set start time's facts from the slice are checked by sceneTime.test.tsx ("the GM's date line offers the start
// time…"), and the town switches by townSwitches.test.tsx, both on the slice since this ticket.
// The live channels are given as the real database serves them (docs/health/fakedb-drift.md): the tick table's line
// carries the campaign's tick, so a read that already holds a tick is not sent again for it. Invented names only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { timeOption } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useWaitingPanel } from './sceneWaiting.tsx';
import { WaitingPanel } from './WaitingForYou.tsx';
import { openWaiting, waitingTitles } from '../testing/openWaiting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
// Past the log's short wait (campaignLog.tsx, 400 ms), so a late read is counted too.
const settle = () => wait(500);

type Watcher = (payload?: unknown) => void;
type FakeChannel = { on: (kind: string, options: { table?: string }, onNew: Watcher) => FakeChannel; subscribe: (onStatus?: (status: string) => void) => FakeChannel };

/**
 * The live channels as the real database serves them: the tick table's line carries the campaign's tick (the stand-in's
 * tick is the count of the campaign's log lines, as its read functions answer it), a line of the log comes with its
 * row, and a channel on other tables hears only a change to one of them.
 */
function realChannels(campaign: string) {
  const channel = world.db.channel.bind(world.db) as unknown as (name: string) => FakeChannel;
  vi.spyOn(world.db, 'channel').mockImplementation(((name: string) => {
    const real = channel(name);
    const tables: string[] = [];
    const wrapped = {
      ...real,
      on(kind: string, options: { table?: string }, onNew: Watcher) {
        if (options.table) tables.push(options.table);
        real.on(kind, options, () => {
          const line = world.tables.events.at(-1);
          if (tables.includes('campaign_ticks')) onNew({ new: { campaign_id: campaign, user_id: null, tick: world.tables.events.filter((e) => e.campaign_id === campaign).length } });
          else if (tables.includes('events')) onNew({ new: line });
          else if (line && tables.includes(String(line.target_table))) onNew();
        });
        return wrapped;
      },
      subscribe(onStatus?: (status: string) => void) {
        real.subscribe(onStatus);
        return wrapped;
      },
    };
    return wrapped;
  }) as never);
}

/** Every table read (with its columns) and database function the screen sends from now on (not the stand-in's own). */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => { select: (columns?: string) => unknown };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table);
    if (own()) return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      names.push(`from:${table}:${columns ?? '*'}`);
      return select(columns);
    };
    return query;
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (!own()) names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return (name: string) => names.filter((n) => n === name).length;
}

/** A campaign with a session running and an expedition under way, the GM signed in. */
async function campaignUnderWay() {
  const gm = world.addPerson('ines@marsh.example', 'Ines');
  const sam = world.addPerson('sam@marsh.example', 'Sam');
  const campaign = world.addCampaign('The Reed Fords', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', tag);
  return { gm, campaign };
}

/** The GM's Scene open on its own, its channels as the real database's. */
async function gmScene() {
  const { gm, campaign } = await campaignUnderWay();
  realChannels(campaign);
  const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Reed Fords', role: 'gm', line: null }} />
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

// loadScene's six reads: after #1200 sent once each per change, by the weather's hook (useWeather); after ST3c (#1203)
// none, the weather reading the slice's scene.
const SCENE_READS = ['from:campaign_clocks:*', 'from:sessions:*', 'from:expeditions:*', 'from:campaigns:season_not_now_at, mode', 'from:sessions:started_at, number', 'from:expeditions:mode'];

// The own reads of the card, the checks and the encounter (ST3b, #1202): loadUndoneDismissals, readPlaceRulesNow's
// three, loadRequests, loadTablePins, loadWaitingEncounters with its hits, loadMetEncounters with its places, and
// loadCheckReveals. Each read from the slice now. readPlaceRulesNow's first read (the visits) is the same as
// loadRegionNow's (Where?, #1203's), so its next two stand for it.
const CARD_READS = [
  'from:check_dismissals:id, undone',
  'from:places:pack_id, pack_entry_id',
  'from:place_rule_switches:pack_id, entry_id, rule_id, which, value',
  'from:requests:id, campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, cost_text, prompt, entry, status, answer_kind, answer, answered_at, reply, created_at, version',
  'rpc:table_pins_now',
  'from:waiting_encounters:*',
  'from:check_results:*',
  'from:places:id, name, pack_key',
  'from:check_reveals:*',
];

describe("the GM's Scene reads its band and clock from one read (ST3a, #1200)", () => {
  // Purpose 1.
  it("after the GM's Next turn, reads scene_for_gm once, and the band's own reads are gone", async () => {
    const user = await gmScene();
    await screen.findByRole('button', { name: 'Next turn' });
    await settle();
    const reads = countReads();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await settle();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(reads('rpc:advance_clock')).toBe(1);
    expect(reads('rpc:scene_for_gm')).toBe(1);
    expect(reads('from:campaigns:out_day, active_night')).toBe(0);
    // The clock's row: the GM's clock slice's read on the tick, and its read again while his Scene's slice is ahead
    // (kept). Before this ticket, a third and a fourth: the weather's loadScene (gone in ST3c, #1203) and the band's own.
    expect(reads('from:campaign_clocks:*')).toBe(2);
    for (const read of SCENE_READS.slice(1)) expect({ read, reads: reads(read) }).toEqual({ read, reads: 0 });
  });

  // Purpose 5.
  it("after the GM's Next turn, reads none of the card's, the checks' and the encounter's own reads (ST3b, #1202)", async () => {
    const user = await gmScene();
    await screen.findByRole('button', { name: 'Next turn' });
    await settle();
    const reads = countReads();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await settle();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(reads('rpc:scene_for_gm')).toBe(1);
    expect(CARD_READS.map((read) => ({ read, reads: reads(read) }))).toEqual(CARD_READS.map((read) => ({ read, reads: 0 })));
  });

  // Purpose 8.
  it("after another device's reminder, neither the log's reload nor a slow answer of scene_for_gm reads the campaign's settings", async () => {
    const { gm, campaign } = await campaignUnderWay();
    let hold = false;
    const held: (() => void)[] = [];
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    // Set, not spied: countReads spies on it below, and a spy laid on a spy calls itself.
    (world.db as { rpc: unknown }).rpc = (name: string, args: unknown) => (hold && name === 'scene_for_gm' ? new Promise((done) => held.push(() => done(rpc(name, args)))) : rpc(name, args));
    realChannels(campaign);
    const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={me} campaignId={campaign}>
          <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Reed Fords', role: 'gm', line: null }} />
        </CampaignLog>
      </ToastHost>,
    );
    await screen.findByRole('button', { name: 'Next turn' });
    await settle();
    const reads = countReads();
    const settings = () => reads('from:campaigns:settings');
    hold = true;
    // Its request id is none of this page's own, so the line reloads the Scene after the log's short wait.
    const tag = encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() });
    await act(async () => void (await world.db.rpc('add_reminder' as never, { campaign, label: 'Marsh bells', kind: 'check', encounter_check: false, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] } } as never).setHeader('x-grimoire-command', tag)));
    await settle();
    // The log's reload is over; the slice's answer is still out.
    expect(held).toHaveLength(1);
    expect(settings()).toBe(0);
    await act(async () => {
      hold = false;
      for (const answer of held.splice(0)) answer();
    });
    await settle();
    expect(settings()).toBe(0);
  });

  // Purpose 2.
  it('shows the band from the slice: the session and the heading', async () => {
    await gmScene();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Session 1. Change the number' })).toBeTruthy();
  });
});

describe("page 71's states on the GM's Scene (ST3a, #1200)", () => {
  /** How scene_for_gm answers from now on: as the database does, never (held), or with no answer. */
  let mode: 'live' | 'hold' | 'none' = 'live';
  let held: (() => void)[] = [];

  /** The GM's campaign open in the app, on his Scene, its first reads landed. */
  async function open() {
    await campaignUnderWay();
    mode = 'live';
    held = [];
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'scene_for_gm' || mode === 'live') return rpc(name, args);
      if (mode === 'hold') return new Promise((done) => held.push(() => done(rpc(name, args))));
      return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    }) as never);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Fords/ }));
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    await wait(300);
    return user;
  }
  /** Coming back to the app: the store reads every shown screen again at once. */
  const wake = () => act(async () => void window.dispatchEvent(new Event('focus')));

  // Purpose 3.
  it('keeps the band under the Error line when the server does not answer, and Try again reads again', async () => {
    const user = await open();
    mode = 'none';
    await wake();
    const line = await screen.findByText('The server didn’t answer.');
    expect(line.getAttribute('role')).toBe('alert');
    const band = screen.getByRole('heading', { name: 'Dungeon, turn 1' });
    // At the top: before the band in the page's order.
    expect(line.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    mode = 'live';
    await user.click(within(line.parentElement as HTMLElement).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('The server didn’t answer.')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
  });

  // Purpose 4.
  it('shows "Catching up…" in the top row only after a read has been out for a second', async () => {
    await open();
    mode = 'hold';
    await wake();
    await wait(700);
    expect(screen.queryByRole('button', { name: /Catching up/ })).toBeNull();
    await wait(500);
    const pill = await screen.findByRole('button', { name: /Catching up…/ });
    expect(pill.closest('.top-row')).toBeTruthy();
    // The last content shows, still there.
    expect(screen.getByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    mode = 'live';
    await act(async () => {
      for (const send of held.splice(0)) send();
      await new Promise((done) => setTimeout(done, 50));
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: /Catching up/ })).toBeNull());
  });
});

describe("the GM's encounter card reads from his Scene's slice (ST3b, #1202)", () => {
  /** A creeping mode, a table whose row names the bog lurker, and one card waiting on the expedition under way. */
  async function encounterWaiting() {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
    entry('rulesSet', 'fen-rules', 'Fen rules', {
      exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceRoll: '1d8 * 10', procedure: [], checks: [], movement: {} }] },
    });
    entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.', shortName: 'Lurkers' });
    entry('table', 'harbour', 'Encounters in the harbour', {
      die: 'd20',
      rows: [{ min: 1, max: 20, result: 'Bog lurkers rise from the weed', statBlockId: 'bog-lurker' }],
    });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
    const expedition = (started.data as { id: string }).id;
    world.tables.check_results.push({
      id: 'check-lurkers', campaign_id: campaign, expedition_id: expedition, check_key: 'place:harbour:lurkers', name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
      table_id: 'harbour', roll: '1–20', row_text: 'Encounters in the harbour: Bog lurkers rise from the weed', secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
    });
    world.tables.waiting_encounters.push({ id: 'waiting-lurkers', campaign_id: campaign, expedition_id: expedition, check_result_id: 'check-lurkers', watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z' });
    realChannels(campaign);
    const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={me} campaignId={campaign}>
          <SceneWaitingProvider>
            <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
            <WaitingHost />
          </SceneWaitingProvider>
        </CampaignLog>
      </ToastHost>,
    );
    return userEvent.setup();
  }

  // Purpose 6.
  it('after an encounter tap, reads scene_for_gm once and none of the card’s own reads', async () => {
    const user = await encounterWaiting();
    await screen.findByRole('region', { name: 'Waiting for you' });
    await waitFor(() => expect(waitingTitles()).toContain('Bog lurkers rise from the weed'), { timeout: 3000 });
    await openWaiting(user, 'Bog lurkers rise from the weed');
    await settle();
    const card = within(document.querySelector<HTMLElement>('.encounter-panel')!);
    await user.click(await card.findByRole('button', { name: 'Start encounter' }));
    const sheet = await screen.findByRole('dialog', { name: 'Surprise' });
    const reads = countReads();
    await user.click(within(sheet).getByRole('button', { name: 'Foes' }));
    await screen.findByRole('dialog', { name: 'Distance' });
    await settle();
    expect(world.tables.events.some((e) => e.type === 'encounter.surprise')).toBe(true);
    expect(reads('rpc:scene_for_gm')).toBe(1);
    expect(CARD_READS.map((read) => ({ read, reads: reads(read) }))).toEqual(CARD_READS.map((read) => ({ read, reads: 0 })));
  });
});

// The own reads of the place, the travel, the rest and the camp (ST3c, #1203), as the GM's Scene sent them on each change
// before: Where?'s (loadStartPlace, and loadRegionNow's visits and place), the reminders, the lights and their names, the
// groups, the marchers (twice), the rests, the recharging lines, the camps and their entries, the travel rows and their
// GM part, the status book's statuses, secret timers and clock, and the weather's loadScene. Each read from the slice now.
const PLACE_READS = [
  'from:expedition_places:name, mode',
  'from:group_places:group_number, place_id, created_at',
  'from:places:region_id',
  'from:reminders:*',
  'from:character_lights:*',
  'from:actors:id, name',
  'from:party_group_members:actor_id, group_number',
  'from:actors:id, campaign_id, name, kind, owner_user_id, approval, status, level, hp_current, hp_max, classes, portrait_asset_id, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at',
  'from:character_rests:*',
  'from:inventory_lines:*',
  'from:camps:*',
  'from:camp_entries:*',
  'from:travel_groups:*',
  'from:travel_group_secrets:id, pending_place_name, pending_place_id',
  'from:character_statuses:*',
  'from:status_secrets:*',
  'from:campaign_clocks:seconds',
  // loadScene's, but its first: the clock's row, which the GM's clock slice reads too.
  ...SCENE_READS.slice(1),
];

describe("the GM's place, travel, rest and camp read from his Scene's slice (ST3c, #1203)", () => {
  /** Every table read (with its columns) and function the screen sends, in order, from now on (not the stand-in's own). */
  function logReads() {
    const from = world.db.from.bind(world.db) as (table: string) => { select: (columns?: string) => unknown };
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
    const names: string[] = [];
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table);
      if (own()) return query;
      const select = query.select.bind(query);
      query.select = (columns?: string) => {
        names.push(`from:${table}:${columns ?? '*'}`);
        return select(columns);
      };
      return query;
    }) as never);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (!own()) names.push(`rpc:${name}`);
      return rpc(name, args);
    }) as never);
    return names;
  }

  /** A creeping mode with a camp, a lit lantern, a reminder and a lantern that recharges; under way, the GM's Scene open. */
  async function campUnderWay() {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    const camp = { procedure: [{ id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' }] };
    world.tables.library_entries.push({
      id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules',
      data: { id: 'fen-rules', name: 'Fen rules', exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], camp }] } },
    });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'creep' } as never).setHeader('x-grimoire-command', tag);
    realChannels(campaign);
    const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={me} campaignId={campaign}>
          <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
        </CampaignLog>
      </ToastHost>,
    );
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Next turn' });
    await settle();
    return { user, me, campaign };
  }

  // Purpose 7. The move is the GM's place.set, a command of this device sent from the test: it writes the party's new
  // visit, as Move on does.
  it('after Next turn, a move to another place and Make camp, reads scene_for_gm once each and none of the moved reads', async () => {
    const { user, me, campaign } = await campUnderWay();
    const names = logReads();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await settle();
    const afterTurn = names.splice(0);
    // In act, as a tap's command is: the screen draws for its answer at once, as in the browser. The command's own
    // reads, sent before it answers, are not the screen's.
    let own = 0;
    const moved = await act(async () => {
      const answer = await runCommand(registry, world.db, me, setPlace, { campaignId: campaign, group: 1, name: 'Fenwick Hole', placeId: null, packEntry: null });
      own = names.length;
      return answer;
    });
    expect(moved.ok).toBe(true);
    names.splice(0, own);
    await settle();
    const afterMove = names.splice(0);
    await timeOption(user, 'Camp');
    // Camp has no toast (the camp card shows it, #1342): wait for the camp.
    await waitFor(() => expect(world.tables.camps.some((c) => !c.undone)).toBe(true));
    await settle();
    const afterCamp = names.splice(0);
    for (const [step, sent] of Object.entries({ afterTurn, afterMove, afterCamp })) {
      expect({ step, reads: sent.filter((n) => n === 'rpc:scene_for_gm').length }).toEqual({ step, reads: 1 });
      expect({ step, reads: sent.filter((n) => PLACE_READS.includes(n)) }).toEqual({ step, reads: [] });
    }
  });
});

// The party groups' own reads on the GM's page before #2301: loadGroupPlaces, loadMeeting, loadRecentPlaceRows and
// loadLastPlaces' first; the rest of its reads other parts still send.
const GROUP_READS = [
  'from:group_places:id, campaign_id, expedition_id, group_number, place_id, shown, created_at',
  'from:place_notes:id, traps, puzzles, encounters, treasure, doors, version',
  'from:place_pieces:id, place_id, kind, body, lead, position, gm_value, gm_trigger, gm_stat_line, version, created_at, asset_id',
  'from:piece_shows:group_place_id, piece_id, shown, shown_at',
  'rpc:groups_meeting',
  'from:campaigns:out_day, active_night',
];

describe("the GM's whole page draws from the one read (#2301)", () => {
  // Purpose 9.
  it('after a character changes group on the page, reads scene_for_gm once and none of the place page’s own reads', async () => {
    const { gm, campaign } = await campaignUnderWay();
    world.addCharacter(campaign, 'Ash');
    realChannels(campaign);
    const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    const open = { id: campaign, name: 'The Reed Fords', role: 'gm' as const, line: null };
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={me} campaignId={campaign}>
          <PartyGroups db={world.db} user={me} campaign={open} lead={<SceneTime db={world.db} user={me} campaign={open} />} />
        </CampaignLog>
      </ToastHost>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Split party' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Split the party' }));
    await settle();
    const reads = countReads();
    await user.click(within(sheet.getByRole('group', { name: 'Ash’s group' })).getByRole('button', { name: 'New group' }));
    await within(await screen.findByRole('group', { name: 'Group in focus' })).findByRole('button', { name: /Group 2, 1/ });
    await settle();
    expect(reads('rpc:scene_for_gm')).toBe(1);
    for (const read of GROUP_READS) expect({ read, reads: reads(read) }).toEqual({ read, reads: 0 });
  });
});

/** "Waiting for you", hosted as on the place page. */
function WaitingHost() {
  const hosting = useWaitingPanel()?.hosting;
  return <section aria-label="The page">{hosting && <WaitingPanel />}</section>;
}
