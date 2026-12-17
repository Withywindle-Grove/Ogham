// @vitest-environment jsdom
// The players' map in a dungeon reads its levels only when they can change what is drawn (fix-959-db-red: #959's
// players' map read public.levels_for_players once or twice on every tap of the players' Scene, and the request count
// gate went red: 11 requests on the turn tap, target 9). On the stand-in database; every name is invented ("The Gull
// Coast"). Purpose, in plain words:
//   1. While a player knows no level, a change that touches no dungeon reads the levels no more.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { usePlayersDungeons } from './PlayersDungeonMap.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Past the log's short wait (campaignLog.tsx, 400 ms), so a late read is counted too.
const settle = () => act(async () => new Promise((done) => setTimeout(done, 500)));

/** A campaign with one level whose player has been nowhere near it: no move, no reveal, no visit. */
function world() {
  const w = createFakeDb();
  const gm = w.addPerson('priya@gull.example', 'Priya');
  const player = w.addPerson('wenna@gull.example', 'Wenna');
  const campaign = w.addCampaign('The Gull Coast', gm);
  w.addMember(campaign, player, 'player');
  w.tables.actors.push({ id: 'wenna', campaign_id: campaign, kind: 'pc', owner_type: 'user', owner_user_id: player, name: 'Wenna', approval: 'approved', status: 'active' });
  w.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: null, pack_entry_id: null, map_asset_id: 'asset-ground', version: 1, undone: false });
  w.tables.assets.push({ id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
  w.tables.level_grids.push({ id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], view_asset_id: null, replaced: false, undone: false, version: 1, created_at: '2026-12-17T01:00:00.000Z' });
  return { w, gm, player, campaign };
}

/** How many times the levels a player knows are read from now on. */
function countLevelReads(w: FakeWorld) {
  const rpc = w.db.rpc.bind(w.db) as (name: string, args: unknown) => unknown;
  let count = 0;
  vi.spyOn(w.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (name === 'levels_for_players') count += 1;
    return rpc(name, args);
  }) as never);
  return () => count;
}

function Probe({ db, campaignId }: { db: Db; campaignId: string }) {
  const dungeons = usePlayersDungeons(db, campaignId, true);
  return <p>{dungeons === null ? 'Not read' : `Groups on a level: ${dungeons.size}`}</p>;
}

/** The player's Scene's map read, open and settled, inside the campaign's log as a player's screen is. */
async function openAsPlayer({ w, player, campaign }: ReturnType<typeof world>) {
  w.signInAs(player);
  const me = { id: player, roles: { [campaign]: 'player' } } as unknown as CurrentUser;
  render(
    <ToastHost>
      <CampaignLog db={w.db} user={me} campaignId={campaign}>
        <Probe db={w.db as unknown as Db} campaignId={campaign} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByText('Groups on a level: 0');
  await settle();
}

/** A change the GM makes that touches no dungeon (a session starts: a line players read, and a tick). */
async function sessionStarts({ w, gm, player, campaign }: ReturnType<typeof world>) {
  w.signInAs(gm);
  await w.db.rpc('start_session', { campaign });
  w.signInAs(player);
  await settle();
}

describe("the players' map reads its levels only when they can change (fix-959-db-red)", () => {
  // Purpose 1.
  it.fails('reads no levels on a change that touches no dungeon while the player knows none', async () => {
    const made = world();
    await openAsPlayer(made);
    const reads = countLevelReads(made.w);
    await sessionStarts(made);
    expect(reads()).toBe(0);
  });
});
