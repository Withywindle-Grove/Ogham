// Next turn carries out each group's plan on a dungeon map (spec scene-build, SB20 and SB22; pts-9 to pts-14; #1792). The
// plans are read again at the tap, with the doors as they stand then: a marker goes along its plan as far as the turn's
// feet take it, or to a door shut since; the light clears the dark on the way; a stair chosen at the plan's end takes one
// square more. What comes out is one part a group for the clock's own call (`advanceTime`'s `plans`), so a turn is carried
// out whole or not at all. Nothing here moves anyone. Every example is invented.
import { failed, ok, type CommandResult } from '../../core/commands.ts';
import { taggedDb } from '../../core/eventTags.ts';
import type { Db } from '../../core/supabase.ts';
import { exploredOn, loadBigMapLevels, loadGridMoves, markersOf, roomAt, waysAt, type BigMapLevels, type GridMoveRow } from './bigMap.ts';
import { squaresWithin, TURN_PLAN_WORDS } from './bigMapWords.ts';
import { levelNow, loadDoorsKept, type DoorsKept } from './doorsStanding.ts';
import { doorsInSight, roomsEntered } from './doorSights.ts';
import type { Square } from './dungeonMaps.ts';
import { turnFeet } from './gridFeet.ts';
import { fogCleared, sightRadius } from './gridFog.ts';
import { canStep } from './gridPath.ts';
import { loadGroupPlans, type GroupPlan, type TurnPart } from './groupPlans.ts';
import type { PerStepMovement } from './modes.ts';
import { makePlaceInRequest, placeFromPack } from './placeFromPack.ts';
import { loadReadablePlaceEntry } from './placePlay.ts';
import type { Traveller } from './travel.ts';
import { turnDistance } from './turnDistance.ts';
import { loadTurnFamiliar } from './turnFamiliar.ts';

/** What the app knows of the groups on foot, by group: their travellers' speeds, and the radius of each lit light. */
export interface TurnReads {
  travellers: ReadonlyMap<number, readonly Traveller[]>;
  radii: ReadonlyMap<number, readonly (string | null)[]>;
  /** The setting's regional tables: a place a plan ends in, made now, keeps its region (#2085). */
  regionalTables?: Record<string, unknown>;
}

/** One group's turn: the part the clock's call takes, and the pack place it ends in, whose campaign place is still to be found. */
export interface GroupTurn {
  part: Omit<TurnPart, 'placeId'>;
  /** The numbered room it stands in, else the level. */
  entryId: string;
}

/** What one group's plan does this turn; null: it moves nobody. `left`: the feet left this turn (null: no distance). Pure. */
export function turnOfPlan({ plan, dungeon, doors, moves, left, radii }: { plan: GroupPlan; dungeon: BigMapLevels; doors: DoorsKept; moves: readonly GridMoveRow[]; left: number | null; radii: readonly (string | null)[] }): GroupTurn | null {
  const index = dungeon.levels.findIndex((l) => l.grid?.id === plan.gridId);
  const level = dungeon.levels[index];
  const from = markersOf(moves).find((m) => m.group === plan.group && m.gridId === plan.gridId)?.at;
  const now = level && levelNow(level, dungeon.packDoors, doors);
  if (!level || !now || !from) return null;
  const most = squaresWithin(left, now.grid.feet);
  const walked: Square[] = [];
  for (const square of plan.path) {
    if (walked.length >= most || !canStep(now.open, walked[walked.length - 1] ?? from, square)) break;
    walked.push(square);
  }
  const end = walked[walked.length - 1] ?? from;
  const way = plan.way !== null && walked.length === plan.path.length && walked.length + 1 <= most ? waysAt(dungeon.ways, index, end).find((w) => w.routeId === plan.way) : undefined;
  if (walked.length === 0 && !way) return null;

  /** What the group sees of a level along a path. */
  const sees = (at: number, path: readonly Square[], entered: readonly Square[]): Pick<TurnPart, 'explored' | 'doors' | 'rooms'> => {
    const there = dungeon.levels[at]!;
    const { grid, open } = levelNow(there, dungeon.packDoors, doors)!.light;
    const radius = sightRadius(radii, grid.feet);
    return {
      explored: fogCleared({ sight: open, rooms: there.rooms, path, radius, explored: exploredOn(moves, grid.id, plan.group) }),
      doors: doorsInSight({ level: grid, rooms: there.rooms, path, radius }),
      rooms: roomsEntered(there.rooms, entered),
    };
  };
  const far = way && dungeon.levels[way.level];
  const [stands, square] = way && far ? [far, way.square] : [level, end];
  return {
    entryId: roomAt(stands.rooms, square)?.entryId ?? stands.entryId,
    part: {
      group: plan.group,
      ...(walked.length > 0 ? { walked, ...sees(index, [from, ...walked], walked) } : {}),
      ...(way ? { way: way.routeId, ...(far?.grid ? { arrives: { gridId: far.grid.id, at: way.square, ...sees(way.level, [way.square], [way.square]) } } : {}) } : {}),
    },
  };
}

/** The pack place each grid was kept beside. */
async function loadGridPlaces(db: Db, gridIds: readonly string[]): Promise<Map<string, { packId: string; entryId: string }> | null> {
  const grids = await db.from('level_grids').select('id, place_id').in('id', [...gridIds]);
  if (grids.error) return null;
  const places = await db.from('places').select('id, pack_id, pack_entry_id').in('id', (grids.data ?? []).map((g) => g.place_id));
  if (places.error) return null;
  return new Map(
    (grids.data ?? []).flatMap((g) => {
      const place = (places.data ?? []).find((p) => p.id === g.place_id);
      return place?.pack_id && place.pack_entry_id ? [[g.id, { packId: place.pack_id, entryId: place.pack_entry_id }] as const] : [];
    }),
  );
}

/** The campaign's place for a pack place, made from the pack where there is none yet, as Move on makes one (a line of its own). */
async function placeOf(db: Db, campaignId: string, packId: string, entryId: string, regionalTables: Record<string, unknown> | undefined): Promise<CommandResult<string>> {
  const entry = await loadReadablePlaceEntry(db, packId, entryId);
  if (!entry) return failed(TURN_PLAN_WORDS.unread);
  const made = await makePlaceInRequest(taggedDb(db, { type: placeFromPack.name, level: 'simple' }), campaignId, entry, regionalTables);
  return made.ok ? ok(made.value.id) : made;
}

/**
 * What this turn does with every plan that stands, by group; none: nobody moves. A read that fails refuses the turn, so
 * time never passes with a plan left behind in silence. A sleeping group does not walk (SB26): its plan stays for later. `reads` is asked only when a plan stands.
 */
export async function loadTurnParts(
  db: Db,
  { campaignId, asleep, seconds, perStep, reads }: { campaignId: string; asleep?: ReadonlySet<number>; seconds: number; perStep: PerStepMovement | null; reads: () => Promise<TurnReads | null> },
): Promise<CommandResult<TurnPart[]>> {
  const unread: CommandResult<TurnPart[]> = failed(TURN_PLAN_WORDS.unread);
  try {
    const standing = await loadGroupPlans(db, campaignId);
    if (!standing) return unread;
    const plans = [...standing.values()].filter((plan) => !asleep?.has(plan.group));
    if (plans.length === 0) return ok([]);
    const [known, moves, gridPlaces] = await Promise.all([reads(), loadGridMoves(db, campaignId), loadGridPlaces(db, plans.map((p) => p.gridId))]);
    if (!known || !moves || !gridPlaces) return unread;
    // Groups in one dungeon share its reads.
    const dungeons: { levels: BigMapLevels; doors: DoorsKept }[] = [];
    const parts: TurnPart[] = [];
    for (const plan of plans) {
      const pack = gridPlaces.get(plan.gridId);
      if (!pack) return unread;
      let dungeon = dungeons.find((d) => d.levels.levels.some((l) => l.grid?.id === plan.gridId));
      if (!dungeon) {
        const [levels, doors] = await Promise.all([loadBigMapLevels(db, campaignId, { pack }), loadDoorsKept(db, campaignId, pack.packId)]);
        if (!levels || levels === 'none' || !doors) return unread;
        dungeon = { levels, doors };
        dungeons.push(dungeon);
      }
      const familiar = await loadTurnFamiliar(db, campaignId, plan.group);
      if (familiar === null) return unread;
      const distance = turnDistance(perStep, known.travellers.get(plan.group) ?? [], familiar);
      const { left } = turnFeet(moves, plan.group, seconds, distance?.kind === 'figure' ? distance.distance : null);
      const turn = turnOfPlan({ plan, dungeon: dungeon.levels, doors: dungeon.doors, moves, left, radii: known.radii.get(plan.group) ?? [] });
      if (!turn) continue;
      const level = dungeon.levels.levels.find((l) => l.entryId === turn.entryId);
      const place = level?.placeId ? ok(level.placeId) : await placeOf(db, campaignId, dungeon.levels.packId, turn.entryId, known.regionalTables);
      if (!place.ok) return place;
      parts.push({ ...turn.part, placeId: place.value });
    }
    return ok(parts);
  } catch {
    return unread;
  }
}
