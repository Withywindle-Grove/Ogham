// What a level that the app draws hides, for the hidden-values canary (#1863; docs/specs/crosshatch-maps.md, CM3): numbers
// 79 to 82 of SCENE_SECRETS (hiddenCanaryScene.ts). A place on a grid can hold no mark, so the level lies far from the
// grid's edge, on squares that nothing else uses: a den of ten by ten squares (400 to 409, 380 to 389) that the GM shows
// whole, and behind a secret door in its east wall a crypt. In the den are a pit that players may not see, and the steps
// of a hidden way. The GM's device sends the players' drawing. Every name is invented.
import { expect } from 'vitest';
import type { Command } from '../../src/core/commands.ts';
import type { Db } from '../../src/core/supabase.ts';
import { loadBigMapLevels } from '../../src/modules/expedition/bigMap.ts';
import { loadLevelForPlayers, revealGrid } from '../../src/modules/expedition/dungeonMaps.ts';
import { drawLevelGrid, sendLevelDrawing } from '../../src/modules/expedition/drawnGrid.ts';
import { sendDoors, doorsToSend } from '../../src/modules/expedition/levelDoors.ts';
import { levelDrawing, type LevelDrawing } from '../../src/modules/expedition/levelDrawing.ts';
import { readLevelMap } from '../../src/modules/expedition/levelMap.ts';
import { openSquares } from '../../src/modules/expedition/levelReach.ts';
import { packGrid } from '../../src/modules/expedition/packGrid.ts';
import { asOfGrid, loadTakeBacks } from '../../src/modules/expedition/takeBacks.ts';
import type { SceneSecret } from './hiddenCanaryScene.ts';
import { must, type World } from './world.ts';

/** Each secret of the level by its number. */
export const DEEP_KEPT: Record<number, SceneSecret> = {
  79: { what: "the squares of a drawn level's hidden room (#1863)", told: [], gm: 'table level_grids, column walls' },
  80: { what: "the place of a drawn level's hidden door (#1863)", told: [], gm: 'table level_grids, column doors' },
  81: { what: 'a feature of a drawn level that players may not see (#1863)', told: [], gm: 'table library_entries, column data' },
  82: { what: "the steps of a drawn level's hidden way (#1863)", told: [], gm: 'table library_entries, column data' },
};
export const DEEP_SECRETS = [79, 80, 81, 82];
/** One group for each of them, in that order: a square past the den's east wall, or a run of floor that starts there or
 *  goes on past it; the door's edge of that wall alone, a wall that ends or starts at it, or a doorway in its middle; the
 *  pit's square; and the steps'. Each as a pair of numbers, or as a point or a corner by name, as the database orders
 *  the names (x0, x1, y0). `keepDeepSecrets` proves that each is found in a drawing. */
export const DEEP_FIND = [
  String.raw`(\[41[1-9],\s?38\d[\],]|\[410,\s?38\d,\s?\d+\]|\[400,\s?38\d,\s?(?!10\])\d+\])`,
  String.raw`(\[410,\s?384[\],]|410,\s?384\]|\[410,\s?385,|"x":\s?410,\s?"y":\s?384)`,
  String.raw`(\[403,\s?382[\],]|"x0?":\s?403,\s?(?:"x1":\s?\d+,\s?)?"y0?":\s?382)`,
  String.raw`("x0?":\s?406,\s?(?:"x1":\s?\d+,\s?)?"y0?":\s?387)`,
].join('|');

const DOOR = { x: 410, y: 384.5 };
const STEPS = { x: 406, y: 387 };
const WAY_IN = { x: 400, y: 380 };
const VTT = {
  columns: 450,
  rows: 400,
  squareFeet: 5,
  rooms: [{ key: 'A', squares: [[400, 380, 410, 390]] }, { key: 'B', squares: [[410, 380, 420, 390]] }],
  doors: [],
  features: [{ kind: 'pit', squares: [403, 382, 404, 383] }],
};
const travel = { value: 1, unit: 'turn' };
export const DEEP_PLACES = [
  { id: 'cn-warren', name: 'The warren', type: 'area' },
  { id: 'cn-deep', name: 'The deep floor', type: 'floor', parentId: 'cn-warren', vtt: VTT },
  { id: 'cn-den', name: 'The den', type: 'room', parentId: 'cn-deep', key: 'A' },
  { id: 'cn-crypt', name: 'The crypt', type: 'room', parentId: 'cn-deep', key: 'B' },
];
export const DEEP_ROUTES = [
  { id: 'cn-burrow', from: 'cn-mere', to: 'cn-den', type: 'path', toSquare: WAY_IN, travel },
  { id: 'cn-crypt-door', from: 'cn-den', to: 'cn-crypt', type: 'secret', hidden: true, door: DOOR, travel },
  // It goes nowhere on the level but to its steps: a door would be tied to it.
  { id: 'cn-shaft', from: 'cn-tower', to: 'cn-deep', type: 'stairs', hidden: true, toSquare: STEPS, travel },
];

/** The level drawn, its den shown whole, and the players' drawing sent to the party; its grid's id. */
export async function keepDeepSecrets(world: World, packId: string, gm: <I, T, O>(command: Command<I, T, O>, input: I) => Promise<O>): Promise<string> {
  const { campaignId } = world;
  const db = world.gm.db as unknown as Db;
  const place = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'The deep floor', pack_id: packId, pack_entry_id: 'cn-deep' }).select('id').single()).id as string;
  const map = readLevelMap({ vtt: VTT })!;
  const ways = [{ ...WAY_IN, hidden: false }, { ...STEPS, hidden: true }];
  const gridId = (await gm(drawLevelGrid, { campaignId, placeId: place, ...packGrid(map, { hiddenDoors: [DOOR], waySquares: ways })! })).id;
  const read = () => loadBigMapLevels(db, campaignId, { pack: { packId, entryId: 'cn-deep' } });
  const dungeon = await read();
  if (!dungeon || dungeon === 'none') throw new Error('the drawn level was not read');
  for (const doors of doorsToSend(campaignId, dungeon)) await gm(sendDoors, doors);
  const known = openSquares(dungeon, dungeon.at, []);
  expect(known, 'the den alone is open').toHaveLength(100);
  const asOf = asOfGrid(await loadTakeBacks(db, campaignId), gridId);
  await gm(revealGrid, { campaignId, gridId, label: 'The deep floor', squares: known, whole: true });
  const { grid, unfound } = dungeon.levels[dungeon.at]!;
  const drawn = { grid: grid!, map, ways };
  const send = (drawing: LevelDrawing) => gm(sendLevelDrawing, { campaignId, gridId, group: 1, drawing, asOf });
  const foundBy = async (person: World['playerA']) => {
    const { data } = await person.db.rpc('level_for_players', { grid: gridId });
    return DEEP_FIND.split(/\|(?=\()/).filter((secret) => new RegExp(secret).test(JSON.stringify(data)));
  };
  // The control: the GM's own drawing, sent by mistake, trips each of the four, so the sweep would see a leak here.
  await send(levelDrawing(drawn, { kind: 'gm' }));
  expect(await foundBy(world.playerA), 'the four secrets, in a drawing that holds them').toHaveLength(4);
  await send(levelDrawing(drawn, { kind: 'players', known, unfound }));
  expect(await foundBy(world.playerA), "none in the players' own").toEqual([]);
  // Both players have the drawing, so that the sweep reads one.
  for (const person of [world.playerA, world.playerB]) {
    const level = await loadLevelForPlayers(person.db as unknown as Db, gridId);
    expect(level).toMatchObject({ drawn: true, held: false, squares: [], walls: [] });
    expect(level!.views[0]!.drawing!.floor).toHaveLength(10);
  }
  return gridId;
}
