// @vitest-environment jsdom
// The GM's Scene reads once per command of its own (#1194, speed plan stage 0a). Since the device copy merge the
// main advance goes through the command queue and shows on the GM's clock slice. Its answer raised the campaign's
// reload count (ownWriteDone), the slice's listeners then drew the screen at once with that count, and only after
// that did `actOn` raise the Scene's own count and the campaign's again: every read of the Scene ran twice (CI: 133
// requests from the GM's device for one Next turn, against 78 before). Purpose, in plain words:
//   1. After the GM's Next turn, each read of the GM's Scene runs once.
//   2. After the Log's Undo of that Next turn (it has no toast: pts-14), each read runs once.
// Since ST3c (#1203) the Scene's own reads listed here all come from the GM's Scene's one read (scene_for_gm): none of
// the tables is read on its own. gmSceneReads.test.tsx counts that one read, with the tick's line as the real database
// sends it (here the tick channel's line carries no tick, so the slice reads on it as well).
// The stand-in database's live lines carry no row and reach every channel; the real database's carry the line (its
// request id says it is this device's own) and reach only the tables a channel watches. The test gives the GM's
// channels what the real database would, so the count is the app's own (docs/health/fakedb-drift.md). Invented
// names only.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

// Past the log's short wait (campaignLog.tsx, 400 ms), so a late reload is counted too.
const settle = () => act(async () => new Promise((done) => setTimeout(done, 500)));

type Watcher = (payload?: unknown) => void;
type FakeChannel = { on: (kind: string, options: { table?: string }, onNew: Watcher) => FakeChannel; subscribe: (onStatus?: (status: string) => void) => FakeChannel };

/**
 * The live channels as the real database serves them: a line of the log comes with its row, and a channel on other
 * tables hears only a change to one of them (the tick table, perf P1, hears every change, as it does in the fake).
 * The row is the newest line when the call comes: one command at a time here.
 */
function realChannels() {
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
          if (tables.includes('campaign_ticks')) onNew();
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

/** Every table read and database function the screen sends from now on, by name (not the stand-in's own reads). */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    if (!own()) names.push(`from:${table}`);
    return from(table);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (!own()) names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return (name: string) => names.filter((n) => n === name).length;
}

// Reads the Scene's own effects sent once per reload of the Scene (SceneTime.tsx), before the GM's Scene's one read. The
// reveals left for it in ST3b (#1202), these in ST3c (#1203): none is sent on its own now.
const SCENE_READS = ['reminders', 'character_lights', 'character_rests', 'camps', 'travel_groups'];

/** The GM's Scene open on an expedition, its first reads done, with its channels as the real database's. */
async function gmScene() {
  const gm = world.addPerson('priya@weirs.example', 'Priya');
  const sam = world.addPerson('sam@weirs.example', 'Sam');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', tag);
  realChannels();
  const user = userEvent.setup();
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Eel Weirs', role: 'gm', line: null }} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByRole('button', { name: 'Next turn' });
  await settle();
  return { user, me, campaign };
}

describe("the GM's Scene reads once per command of its own (#1194)", () => {
  // Purpose 1.
  it("reads each of the Scene's reads once after the GM's Next turn", async () => {
    const { user } = await gmScene();
    const reads = countReads();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await settle();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    expect(reads('rpc:advance_clock')).toBe(1);
    // The clock itself: as many reads as before the tile took the strip's button's place (#1681).
    expect(reads('from:campaign_clocks')).toBe(2);
    for (const table of SCENE_READS) expect({ table, reads: reads(`from:${table}`) }).toEqual({ table, reads: 0 });
  });

  // Purpose 2.
  it("reads each of the Scene's reads once after the Log's Undo of Next turn", async () => {
    const { user, me, campaign } = await gmScene();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 2' })).toBeTruthy();
    await settle();
    const reads = countReads();
    await act(async () => {
      expect((await undoNewestFromLog(world, me, campaign, 'time.advance')).ok).toBe(true);
    });
    await settle();
    expect(await screen.findByRole('heading', { name: 'Dungeon, turn 1' })).toBeTruthy();
    for (const table of SCENE_READS) expect({ table, reads: reads(`from:${table}`) }).toEqual({ table, reads: 0 });
  });
});
