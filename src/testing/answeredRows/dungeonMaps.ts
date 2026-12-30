// The dungeon maps' commands, each with the row it answers (DM-C, #955; answeredRows.ts): a grid kept answers its grid;
// a group's players' view tied answers its row (HO-2); a move answers its move; a reveal and its hiding answer the reveal. Every
// name is invented (hard rule 2).
import { addLevelGrid, hideGridReveal, placeParty, revealGrid, setLevelView, stepParty } from '../../modules/expedition/dungeonMaps.ts';
import { setGridFeet } from '../../modules/expedition/setGridFeet.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

const AT = '2026-12-11T18:00:00Z';

/** The Lamp Cellar, a place of the campaign with the GM's copy of its map (not shown to players). */
const cellar = (w: RowWorld) => {
  w.fake.tables.assets.push({ id: 'asset-cellar-map', campaign_id: w.campaignId, kind: 'map', name: 'The cellar plan', visibility: 'gm', visible_to: [], created_at: AT });
  w.fake.tables.places.push({ id: 'place-cellar', campaign_id: w.campaignId, name: 'The Lamp Cellar', map_asset_id: 'asset-cellar-map', undone: false, version: 1, created_at: AT });
};

/** The cellar's grid, 10 by 8 squares of 5 ft, kept by the GM; and the players' copy of its picture. */
const grid = (w: RowWorld) => {
  cellar(w);
  w.fake.tables.level_grids.push({
    id: 'grid-cellar', campaign_id: w.campaignId, place_id: 'place-cellar', asset_id: 'asset-cellar-map', width: 10, height: 8, feet: 5, pixels: 70,
    walls: [], doors: [], view_asset_id: null, replaced: false, undone: false, version: 1, created_by: w.gm.id, created_at: AT, updated_at: AT,
  });
  // Its file stored and not shown yet: the tie shows it (#1925).
  w.fake.tables.assets.push({ id: 'asset-cellar-view', campaign_id: w.campaignId, kind: 'mapView', name: 'The cellar plan, as players see it', visibility: 'gm', visible_to: [], created_at: AT });
  w.fake.files.set(`${w.campaignId}/asset-cellar-view`, new Blob(['a copy'], { type: 'image/png' }));
};

/** A room of the cellar's grid revealed to the players. */
const revealed = (w: RowWorld) => {
  grid(w);
  w.fake.tables.grid_reveals.push({ id: 'reveal-larder', campaign_id: w.campaignId, grid_id: 'grid-cellar', label: '3. The Larder', squares: [[1, 1], [2, 1]], hidden: false, undone: false, version: 1, created_by: w.gm.id, created_at: AT, updated_at: AT });
};

export const DUNGEON_MAP_ROW_CASES: RowCase[] = [
  rowCase("the GM keeps a map file's grid", addLevelGrid, 'gm', (w) => {
    cellar(w);
    return { campaignId: w.campaignId, placeId: 'place-cellar', assetId: 'asset-cellar-map', width: 10, height: 8, feet: 5, pixels: 70, walls: [], doors: [] };
  }, { table: 'level_grids' }),
  rowCase("the GM changes the feet in one square of a level's map", setGridFeet, 'gm', (w) => {
    grid(w);
    return { campaignId: w.campaignId, gridId: 'grid-cellar', feet: 10 };
  }, { table: 'level_grids' }),
  rowCase("the GM sends a group a level's fogged view", setLevelView, 'gm', (w) => {
    grid(w);
    return { campaignId: w.campaignId, gridId: 'grid-cellar', group: 1, assetId: 'asset-cellar-view', asOf: 0 };
  }, { table: 'level_grid_views' }),
  rowCase('the GM moves the party along a path', stepParty, 'gm', (w) => {
    grid(w);
    return { campaignId: w.campaignId, group: 1, gridId: 'grid-cellar', path: [[1, 1], [2, 1]] as const, explored: [[3, 1]] as const };
  }, { table: 'grid_moves' }),
  rowCase('the GM places the party on a square', placeParty, 'gm', (w) => {
    grid(w);
    return { campaignId: w.campaignId, group: 1, gridId: 'grid-cellar', at: [4, 4] as const };
  }, { table: 'grid_moves' }),
  rowCase('the GM reveals a room to the players', revealGrid, 'gm', (w) => {
    grid(w);
    return { campaignId: w.campaignId, gridId: 'grid-cellar', label: '3. The Larder', squares: [[1, 1], [2, 1]] as const };
  }, { table: 'grid_reveals' }),
  rowCase('the GM hides a reveal again', hideGridReveal, 'gm', (w) => {
    revealed(w);
    return { campaignId: w.campaignId, revealId: 'reveal-larder' };
  }, { table: 'grid_reveals' }),
];
