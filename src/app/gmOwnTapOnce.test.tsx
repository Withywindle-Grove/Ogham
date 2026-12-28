// @vitest-environment jsdom
// The GM's own tap is read once, not twice (#2313, speed of the Scene). The command's answer reloads the screens, and
// its log lines are known as this device's own. But the same tap also moved a row the players follow (their group's
// signal, or the place itself), and that row reloaded every part again 0.4 s later. The GM hears a log line of each of
// those changes, so on the GM's device a row that comes with a line no longer reloads the screens. Purpose, in plain words:
//   1. The GM's own move, and an eye of the book's text, make each part read once: nothing is read after the
//      answer's own reads, and the count of requests is held to a limit.
//   2. No change is lost on the GM's device: one by another GM device or a player, one by the database alone (its line
//      has no request), one whose line the GM is not sent, one made while the connection slept, and a second tap close
//      behind the first.
//   3. A player's device still reloads for those rows: it gets no line of a place shown or hidden.
//   4. The rows still move the counts of their own tables on the GM's device, and a message's row still reloads it.
// That the real database sends the GM the line beside the row: supabase/tests/speed-2313-rows-have-lines.test.ts.
// Invented names only.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { noteOwnRequest, ownWriteDone } from '../core/ownWrites.ts';
import type { Db } from '../core/supabase.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog, useLogVersion, usePicturesVersion } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage } from './GmPlacePage.tsx';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});
// The kept setting rules are tested elsewhere (packTabOpen.test.tsx): here a return finds nothing moved in them.
vi.mock('./campaignSetting.ts', async (actual) => ({ ...(await actual<typeof import('./campaignSetting.ts')>()), checkCampaignSetting: async () => false }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The most requests of the GM's Scene (the move) or place page (the eye) for one tap of his own, the tap's own included. */
const MOST_REQUESTS = { move: 9, eye: 8 };

type Hear = (payload?: { new: Record<string, unknown> }) => void;

describe('which live rows reload the screens (#2313)', () => {
  /** A live connection played by hand: what each table's listeners are told. */
  function liveDb() {
    const open = new Set<Map<string, Hear>>();
    const db = {
      channel: () => {
        const tables = new Map<string, Hear>();
        const channel = {
          on: (_kind: string, options: { table: string }, hear: Hear) => {
            tables.set(options.table, hear);
            return channel;
          },
          subscribe: (onStatus?: (status: string) => void) => {
            open.add(tables);
            setTimeout(() => onStatus?.('SUBSCRIBED'), 100);
            return channel;
          },
          tables,
        };
        return channel;
      },
      removeChannel: async (channel: { tables: Map<string, Hear> }) => open.delete(channel.tables),
    } as unknown as Db;
    const tell = (table: string, row: Record<string, unknown> = {}) => {
      for (const tables of [...open]) tables.get(table)?.({ new: row });
    };
    return { db, tell, line: (target_table: string, request_id?: string) => tell('events', { id: crypto.randomUUID(), target_table, request_id }) };
  }

  function Counts() {
    return (
      <p>
        reloads {useLogVersion()}, pictures {usePicturesVersion()}
      </p>
    );
  }
  function open(role: 'gm' | 'player') {
    vi.useFakeTimers();
    const live = liveDb();
    const user = { id: 'user-ines', roles: { reed: role } } as unknown as CurrentUser;
    render(
      <CampaignLog db={live.db} user={user} campaignId="reed">
        <Counts />
      </CampaignLog>,
    );
    return live;
  }
  const later = (ms = 500) => act(() => void vi.advanceTimersByTime(ms));
  const reloads = () => Number(/reloads (\d+)/.exec(document.body.textContent ?? '')![1]);
  const pictures = () => Number(/pictures (\d+)/.exec(document.body.textContent ?? '')![1]);

  /** A tap of this device, as the database tells of it: the answer, then the command's line and the rows it moved. */
  function ownTap(live: ReturnType<typeof liveDb>, request: string) {
    act(() => {
      noteOwnRequest(request);
      ownWriteDone(request);
    });
    act(() => {
      live.line('place_row_shows', request);
      live.tell('group_place_signals');
      live.tell('places');
    });
  }

  // Purpose 1.
  it("reloads the GM's screens once for his own tap, though the tap moved the players' rows", () => {
    const live = open('gm');
    ownTap(live, 'tap-1');
    later();
    expect(reloads()).toBe(1);
  });

  // Purpose 2.
  it("reloads the GM's screens for a change by another device, and for one by the database alone", () => {
    const live = open('gm');
    act(() => {
      live.line('place_row_shows', 'a-tap-on-another-device');
      live.tell('group_place_signals');
    });
    later();
    expect(reloads()).toBe(1);
    act(() => {
      live.line('places');
      live.tell('places');
    });
    later();
    expect(reloads()).toBe(2);
  });

  // Purpose 2: another person's change in the same moment as the GM's own tap is not taken for the GM's.
  it("reloads the GM's screens again when another person's change comes beside his own tap", () => {
    const live = open('gm');
    ownTap(live, 'tap-2');
    act(() => live.line('group_places', 'a-move-by-a-player'));
    later();
    expect(reloads()).toBe(2);
  });

  // Purpose 2.
  it("reloads the GM's screens for each of two taps close together", () => {
    const live = open('gm');
    ownTap(live, 'tap-3');
    later(100);
    ownTap(live, 'tap-4');
    later();
    expect(reloads()).toBe(2);
  });

  // Purpose 2: what changed while the connection slept sends nothing; the return itself reloads, and hears afresh.
  it("reloads the GM's screens on coming back, and hears the next change on the new connection", () => {
    const live = open('gm');
    later();
    act(() => void window.dispatchEvent(new Event('online')));
    expect(reloads()).toBe(1);
    later(60_000);
    expect(reloads()).toBe(1);
    act(() => live.line('group_places', 'a-tap-on-another-device'));
    later();
    expect(reloads()).toBe(2);
  });

  // Purpose 3.
  it("reloads a player's screens for the rows alone, with no line", () => {
    const live = open('player');
    act(() => live.tell('group_place_signals'));
    later();
    expect(reloads()).toBe(1);
    act(() => live.tell('places'));
    later();
    expect(reloads()).toBe(2);
  });

  // Purpose 4.
  it("keeps the tables' own counts and the messages' rows on the GM's device", () => {
    const live = open('gm');
    ownTap(live, 'tap-5');
    later();
    expect([reloads(), pictures()]).toEqual([1, 1]);
    act(() => live.tell('messages'));
    later();
    act(() => live.tell('message_recipients'));
    later();
    expect(reloads()).toBe(3);
  });

  // Purpose 2: a row whose line the GM is not sent (another player's draft ends what a group was shown in a town).
  it("reloads the GM's screens for a row that comes with no line, once for a burst", () => {
    const live = open('gm');
    act(() => live.tell('group_place_signals'));
    later(100);
    act(() => live.tell('group_place_signals'));
    later();
    expect(reloads()).toBe(1);
    // Later than the GM's own tap, the row is not taken for the tap's.
    ownTap(live, 'tap-6');
    later();
    act(() => live.tell('places'));
    later();
    expect(reloads()).toBe(3);
  });

  // Purpose 1: the row may come before its line, which is another channel's.
  it("reloads the GM's screens once for his own tap when the rows come before the line", () => {
    const live = open('gm');
    act(() => {
      noteOwnRequest('tap-7');
      ownWriteDone('tap-7');
      live.tell('group_place_signals');
    });
    later(200);
    act(() => live.line('place_row_shows', 'tap-7'));
    later(1000);
    expect(reloads()).toBe(1);
  });
});

describe("the reads of the GM's own move and eye (#2313)", () => {
  const registry = createAppRegistry();
  let world: FakeWorld;
  let gmId: string;
  let campaign: string;
  const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
  const theCampaign = () => ({ id: campaign, name: 'The Reed Fords', role: 'gm' as const, line: null });

  beforeEach(() => {
    world = createFakeDb();
    gmId = world.addPerson('ines@marsh.example', 'Ines');
    campaign = world.addCampaign('The Reed Fords', gmId);
    world.signInAs(gmId);
    localStorage.clear();
    sessionStorage.clear();
    forgetPackPlaces();
    forgetCampaignSetting();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  });

  // What moves a group's signal in the real database (the triggers that call private.tick_group), of what a test here changes.
  const MOVE_THE_SIGNAL = ['group_places', 'place_row_shows'];
  type FakeChannel = { on: (kind: string, options: { table: string }, hear: Hear) => FakeChannel; subscribe: (onStatus?: (status: string) => void) => FakeChannel };
  /**
   * The live channels as the real database serves them: a line of the log with its row, the tick with its number, and a
   * row's own listener told only of a change of that table, the group's signal among them. A command here may write
   * several lines, so the lines not told yet are told, each once.
   */
  function realChannels() {
    const channel = world.db.channel.bind(world.db) as unknown as (name: string) => FakeChannel;
    vi.spyOn(world.db, 'channel').mockImplementation(((name: string) => {
      const real = channel(name);
      const heard = new Map<string, Hear>();
      let told = world.tables.events.length;
      const tellNew = () => {
        const lines = world.tables.events.slice(told);
        told = world.tables.events.length;
        for (const line of lines) {
          heard.get('events')?.({ new: line });
          heard.get(String(line.target_table))?.();
          if (MOVE_THE_SIGNAL.includes(String(line.target_table))) heard.get('group_place_signals')?.();
        }
        if (lines.length > 0) heard.get('campaign_ticks')?.({ new: { campaign_id: campaign, user_id: null, tick: world.tables.events.filter((e) => e.campaign_id === campaign).length } });
      };
      const wrapped = {
        ...real,
        on(kind: string, options: { table: string }, hear: Hear) {
          heard.set(options.table, hear);
          real.on(kind, options, tellNew);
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

  const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
  /** The names of the requests the screens send from now on (not the stand-in's own). */
  function requests() {
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
    const names: string[] = [];
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (!own()) names.push(table);
      return from(table);
    }) as never);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (!own()) names.push(`rpc ${name}`);
      return rpc(name, args);
    }) as never);
    return names;
  }
  /** What a tap reads: at its answer, and after the short wait of a live row (campaignLog.tsx, SETTLE: 400 ms). */
  async function readsOf(tap: () => Promise<unknown>) {
    const names = requests();
    await tap();
    await wait(300);
    const atOnce = names.splice(0);
    await wait(700);
    return { atOnce, later: names };
  }

  const SHED = { id: 'eel-shed', name: 'The Eel Shed', key: '4', type: 'location', gm: { text: { blocks: [{ id: 'arrive', aloud: true, p: 'Eels turn in the dark water.' }] } } };
  /** The party at a place of a pack, whose book text has one row with an eye. */
  async function atShed() {
    world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.library_entries.push({ id: 'entry-shed', pack_id: 'pack-reed', kind: 'location', pack_entry_id: SHED.id, name: SHED.name, data: SHED });
    const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } };
    const packEntry = { packId: 'pack-reed', packEntryId: SHED.id, name: SHED.name, data: SHED };
    expect((await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry })).ok).toBe(true);
    return { trip: started.data.id, row: (await loadGroupPlaces(world.db, campaign, started.data.id))!.get(1)! };
  }

  // Purpose 1. The move is the GM's place.set, sent from the test as gmSceneReads.test.tsx does.
  it('reads nothing more after the reads of the answer to his own move', async () => {
    await world.db.rpc('start_session', { campaign });
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    realChannels();
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
          <SceneTime db={world.db} user={gm()} campaign={theCampaign()} />
        </CampaignLog>
      </ToastHost>,
    );
    await screen.findByRole('button', { name: 'Next turn' });
    await wait(700);
    const { atOnce, later } = await readsOf(() =>
      act(async () => expect((await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: 'Fenwick Hole', placeId: null, packEntry: null })).ok).toBe(true)),
    );
    expect(later).toEqual([]);
    expect(atOnce.length).toBeGreaterThan(0);
    expect(atOnce.length).toBeLessThanOrEqual(MOST_REQUESTS.move);
  }, 20_000);

  // Purpose 1.
  it('reads nothing more after the reads of the answer to his own eye', async () => {
    const { trip, row } = await atShed();
    realChannels();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
          <SceneWaitingProvider>
            <GmPlacePage db={world.db} user={gm()} campaign={theCampaign()} expeditionId={trip} group={1} groupLabel={null} row={row} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
          </SceneWaitingProvider>
        </CampaignLog>
      </ToastHost>,
    );
    const eye = await screen.findByRole('switch', { name: 'Show players: Eels turn in the dark water.' });
    await wait(700);
    const { atOnce, later } = await readsOf(() => user.click(eye));
    expect(world.tables.place_row_shows.filter((s) => s.shown)).toHaveLength(1);
    // The eyes' own read follows the line of a row shown (`bookRow`), as before: a small read, never the whole page.
    expect(later.filter((name) => name !== 'place_row_shows')).toEqual([]);
    expect(atOnce.length).toBeGreaterThan(0);
    expect(atOnce.length).toBeLessThanOrEqual(MOST_REQUESTS.eye);
  }, 20_000);
});
