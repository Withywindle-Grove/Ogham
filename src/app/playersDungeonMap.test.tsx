// @vitest-environment jsdom
// The players' map in a dungeon (dungeon-maps DM6; sb-1; frame 82-6 of december/82, redrawn and approved 17 Dec 2026;
// #959), on the stand-in database. Every map and person is invented ("The Gull Tower"). In plain words:
//   * the card shows the players' copy of the level the party stands on, never the original;
//   * opened, the map shows the level buttons for the levels the party visited or was shown, the copy, the fog dark,
//     the party's marker, no room number, no secret door, no legend, and no foot (97-P31; #1794). What a player draws on
//     it is playersBigMap.test.tsx's.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { sendLevelView, setLevelView } from '../modules/expedition/dungeonMaps.ts';
import { loadPlayersDungeons } from '../modules/expedition/playersMap.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PlayersDungeonCard } from './PlayersDungeonMap.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const restore: (() => void)[] = [];
beforeAll(() => {
  for (const [key, value] of [['naturalWidth', 1000], ['naturalHeight', 600]] as const) {
    const before = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, key);
    Object.defineProperty(HTMLImageElement.prototype, key, { configurable: true, get: () => value });
    restore.push(() => (before ? Object.defineProperty(HTMLImageElement.prototype, key, before) : undefined));
  }
});
afterAll(() => restore.forEach((undo) => undo()));
afterEach(cleanup);

async function world() {
  forgetFileLinks();
  const w = createFakeDb();
  const gm = w.addPerson('priya@gull.example', 'Priya');
  const player = w.addPerson('wenna@gull.example', 'Wenna');
  const campaign = w.addCampaign('The Gull Coast', gm);
  w.addMember(campaign, player, 'player');
  w.tables.actors.push({ id: 'wenna', campaign_id: campaign, kind: 'pc', owner_type: 'user', owner_user_id: player, name: 'Wenna', approval: 'approved', status: 'active' });
  for (const [id, name, added] of [['ground', 'Ground floor', '01'], ['cellar', 'Cellar', '02']] as const) {
    w.tables.places.push({ id: `p-${id}`, campaign_id: campaign, name, description: '', pack_id: null, pack_entry_id: null, map_asset_id: `asset-${id}`, version: 1, undone: false });
    w.tables.assets.push({ id: `asset-${id}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
    w.tables.level_grids.push({ id: `grid-${id}`, campaign_id: campaign, place_id: `p-${id}`, asset_id: `asset-${id}`, width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [{ line: [[2, 0], [3, 0]], squares: [[2, 0], [2, 1]], closed: true, secret: true }, { line: [[4, 1], [5, 1]], squares: [[4, 0], [4, 1]], closed: true }], view_asset_id: null, replaced: false, undone: false, version: 1, created_at: `2026-12-17T${added}:00:00.000Z` });
  }
  // The GM's device has sent the ground floor's doors, so the players' map may draw them (#1791).
  w.tables.level_door_ties.push({ grid_id: 'grid-ground', campaign_id: campaign, pack_id: null, ties: [], updated_at: '2026-12-17T09:00:00.000Z' });
  w.tables.grid_moves.push({ id: 'move-1', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'step', path: [[3, 0], [4, 0]], at_col: 4, at_row: 0, feet: 10, clock_seconds: 0, explored: [[2, 0], [3, 0], [4, 0]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  w.tables.grid_reveals.push({ id: 'reveal-1', campaign_id: campaign, grid_id: 'grid-cellar', label: null, squares: Array.from({ length: 60 }, (_, i) => [i % 10, Math.floor(i / 10)]), hidden: false, undone: false, version: 1 });
  w.signInAs(gm);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  const db = w.db as unknown as Db;
  for (const [id, name] of [['ground', 'Ground floor'], ['cellar', 'Cellar']] as const) {
    await w.db.storage.from('campaign-files').upload(`${campaign}/asset-${id}`, new Blob(['the map'], { type: 'image/png' }));
    const sent = await runCommand(createAppRegistry(), db, user, sendLevelView, { campaignId: campaign, gridId: `grid-${id}`, viewAssetId: null, asOf: 0, name, image: new Blob(['a copy'], { type: 'image/png' }) });
    if (!sent.ok) throw new Error(sent.message);
    await runCommand(createAppRegistry(), db, user, setLevelView, { campaignId: campaign, gridId: `grid-${id}`, group: 1, assetId: sent.value, asOf: 0 });
  }
  w.signInAs(player);
  const dungeon = (await loadPlayersDungeons(db, campaign))!.get(1)!;
  const copyOf = (id: string) => String(w.tables.level_grid_views.find((v) => v.grid_id === `grid-${id}` && v.group_number === 1)!.asset_id);
  return { w, db, campaign, dungeon, copyOf };
}

/** The card's picture. The card stands with its frame waiting before the copy's link has come (#1692), so it is waited for. */
const pictureOf = (card: HTMLElement) =>
  waitFor(() => {
    const img = card.querySelector('img');
    if (!img) throw new Error('The card has no picture yet.');
    return img;
  });

describe("the players' map (82-6, stories 28-32)", () => {
  it('shows the copy on the card and, opened, only what players see, the levels by no name they were not given', async () => {
    // Purpose: the card and the map load the players' copy, never the original; the levels are those the party knows,
    // named "Level 1" and "Level 2" as players were shown neither place (hard rule 5; review of PR 972, finding 3);
    // the fog is dark, the closed door they see is drawn, the secret one is not; no number, no legend, no foot (97-P31);
    // the marker can't be dragged where nobody may suggest.
    const { db, campaign, dungeon, copyOf } = await world();
    render(<PlayersDungeonCard db={db} campaignId={campaign} dungeon={dungeon} group={1} label="The map" />);
    const card = await screen.findByRole('button', { name: 'Level 1, the map: show the map whole' });
    const cardImg = await pictureOf(card);
    expect(cardImg.getAttribute('src')).toContain(copyOf('ground'));
    expect(cardImg.getAttribute('src')).not.toContain('asset-ground');
    act(() => {
      fireEvent.load(cardImg);
    });
    await userEvent.click(card);
    const map = await screen.findByRole('dialog', { name: 'Dungeon map' });
    // The big map asks for a link of its own, which can come after the card's.
    const img = await within(map).findByAltText('Level 1, the map');
    expect(img.getAttribute('src')).toContain(copyOf('ground'));
    act(() => {
      fireEvent.load(img);
    });
    expect(within(map).getAllByRole('button', { name: /Level \d/ }).map((b) => b.textContent)).toEqual(['Level 1', 'Level 2']);
    expect(map.textContent).not.toMatch(/Ground floor|Cellar/);
    expect(map.querySelector('.big-map__dim--dark')).not.toBeNull();
    expect(map.querySelectorAll('.door-mark')).toHaveLength(1);
    expect(map.querySelector('.door-mark--secret')).toBeNull();
    expect(map.querySelector('.big-map__room')).toBeNull();
    expect(map.querySelector('.big-map__legend')).toBeNull();
    expect(map.querySelector('.gm-map__foot')).toBeNull();
    expect(within(map).getByRole('img', { name: 'The party’s marker' })).toBeTruthy();
  });

  it('draws nothing dark over a level shown whole, and nothing dark tells of a room left out', async () => {
    // Purpose (#1816; hard rule 5): the player's device is sent no squares of a found map, and must not take that for
    // "all of it dark": the copy holds all that is shown. The card and the map open that copy, never the original.
    const { w, db, campaign, copyOf } = await world();
    w.tables.grid_reveals.push({ id: 'whole', campaign_id: campaign, grid_id: 'grid-ground', label: null, squares: [[0, 0]], whole: true, hidden: false, undone: false, version: 1, created_at: '2026-12-23T10:00:00.000Z' });
    const dungeon = (await loadPlayersDungeons(db, campaign))!.get(1)!;
    expect(dungeon.levels[dungeon.at]!.level).toMatchObject({ found: true, squares: [], walls: [] });
    render(<PlayersDungeonCard db={db} campaignId={campaign} dungeon={dungeon} group={1} label="The map" />);
    const card = await screen.findByRole('button', { name: /show the map whole/ });
    const cardSrc = (await pictureOf(card)).getAttribute('src');
    await userEvent.click(card);
    const map = await screen.findByRole('dialog', { name: 'Dungeon map' });
    const img = await within(map).findByAltText('Level 1, the map');
    for (const src of [cardSrc, img.getAttribute('src')]) {
      expect(src).toContain(copyOf('ground'));
      expect(src).not.toContain('asset-ground');
    }
    act(() => {
      fireEvent.load(img);
    });
    expect(map.querySelector('.big-map__dim--dark')?.getAttribute('d')).toBe('');
  });

  it('keeps the card with its frame waiting while the copy is held back after a take-back', async () => {
    // Purpose: HO-1: while the database holds the level's copy back (a take-back made it `gm`), the players' card
    // stays, with no picture and no link asked for, until the GM's device sends it again.
    const { w, db, campaign, copyOf } = await world();
    w.tables.assets.find((a) => a.id === copyOf('ground'))!.visibility = 'gm';
    const dungeon = (await loadPlayersDungeons(db, campaign))!.get(1)!;
    expect(dungeon.levels[dungeon.at]!.level).toMatchObject({ viewAssetId: null, held: true });
    render(<PlayersDungeonCard db={db} campaignId={campaign} dungeon={dungeon} group={1} label="The map" />);
    const card = screen.getByRole('region', { name: 'The map' });
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).not.toMatch(/Try again/);
  });
});
