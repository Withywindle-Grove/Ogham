// @vitest-environment jsdom
// The layout page's players' map (`playersMap=plain`, `long`), read here without a browser: its data must be a dungeon a
// player can open, or every browser test on it waits for a picture that never comes (#1791: eight did). Every name is
// invented ("The Gull Tower").
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { sendLevelDoors } from '../app/useLevelDoors.ts';
import { loadBigMapLevels } from '../modules/expedition/bigMap.ts';
import { loadPlayersDungeons } from '../modules/expedition/playersMap.ts';
import { openPlayersMap } from './bigMapLayout.tsx';
import { createFakeDb } from './fakeDb.ts';

vi.mock('../app/services.ts', async () => {
  const { createAppRegistry } = await import('../app/commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

async function opened(state: string) {
  const w = createFakeDb();
  const gm = w.addPerson('priya@gull.example', 'Priya');
  const campaign = w.addCampaign('The Gull Coast', gm);
  const db = w.db as unknown as Db;
  const page = await openPlayersMap(w, gm, campaign, state, db);
  return { w, db, campaign, page, user: { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser };
}

describe("the layout page's players' map", () => {
  it.each(['plain', 'long'])('shows the level’s picture on its card (%s)', async (state) => {
    // Purpose: the card holds a picture a tap can open, not the waiting frame.
    const { page } = await opened(state);
    render(page);
    expect((await screen.findByRole('button', { name: /the map: show the map whole/ })).querySelector('img')).not.toBeNull();
  });

  it('waits while the GM’s device has not looked at a hidden door, and shows the picture once it has', async () => {
    // Purpose: a campaign whose players' picture was made before its doors were ever sent: the picture is held back, and
    // the GM's device sending the doors is enough to give it back, with no new picture made.
    const { w, db, campaign, user } = await opened('plain');
    const party = async () => {
      const dungeon = (await loadPlayersDungeons(db, campaign, 1))!.get(1)!;
      return dungeon.levels[dungeon.at]!.level;
    };
    w.tables.level_door_ties.splice(0);
    expect(await party()).toMatchObject({ viewAssetId: null, held: true });
    const tower = await loadBigMapLevels(db, campaign, { pack: { packId: 'pack-gull', entryId: 'gt-ground' } });
    if (!tower || tower === 'none') throw new Error('no dungeon');
    expect(await sendLevelDoors(db, user, campaign, tower)).toBe(true);
    expect(await party()).toMatchObject({ viewAssetId: 'asset-gull-ground-view', held: false });
  });
});
