// Start expedition's own rules (scene-build SB2, scn-9; #1695, #2296): the choice its sheet's row starts on, whether the
// sheet asks it at all, and the mode `expedition.start` stores. The place's way is SB1's (`saidWayOf`), asked for a place
// the party is not at yet, so from the packs' places and the GM's standing choices. The GM's device alone.
import type { Db } from '../../core/supabase.ts';
import { chainAreaOf, methodOfArea, type AreaMode, type ChainPlace } from './areas.ts';
import { isPartOfDay } from './clock.ts';
import type { ExploringChoice } from './exploringChoice.ts';
import { methodsOf, settingModesFor, type Mode } from './modes.ts';
import { ancestorsOf, placeOf, type PackPlace } from './placeTree.ts';
import { saidWayOf, WAYS_OF_EXPLORING, type WayChoice } from './wayOfExploring.ts';

/** One of the campaign's places, as far as Start needs it: its name, and the pack's entry it was made from. */
export interface KnownPlace {
  id: string;
  name: string;
  pack: { packId: string; entryId: string } | null;
  /** A settlement, by its pack or by the GM's Safe or Hostile (`isSettlement`). */
  settlement: boolean;
}

/** The campaign's places and the GM's standing ways of exploring, newest first. */
export interface KnownWays {
  known: readonly KnownPlace[];
  choices: readonly (Omit<WayChoice, 'entryId'> & { placeId: string })[];
}

/** What the sheet reads as it opens; null when it can't be read. */
export async function loadKnownWays(db: Db, campaignId: string): Promise<KnownWays | null> {
  const [places, choices] = await Promise.all([
    db.from('places').select('id, name, pack_id, pack_entry_id, settlement, safety').eq('campaign_id', campaignId).eq('undone', false).order('id'),
    db.from('exploration_choices').select('place_id, way, over_mark').eq('campaign_id', campaignId).eq('undone', false).order('updated_at', { ascending: false }).order('id'),
  ]);
  if (places.error || choices.error) return null;
  return {
    known: places.data.map((p) => ({ id: p.id, name: p.name, pack: p.pack_id && p.pack_entry_id ? { packId: p.pack_id, entryId: p.pack_entry_id } : null, settlement: !!p.settlement || !!p.safety })),
    choices: choices.data.map((c) => ({ placeId: c.place_id, way: WAYS_OF_EXPLORING.find((way) => way === c.way) ?? null, overMark: c.over_mark })),
  };
}

/** The place a typed name starts at, as the database finds it (private.place_named): a typed one, else the one made from a pack. */
function placeNamed(known: readonly KnownPlace[], typed: string): KnownPlace | undefined {
  const same = known.filter((p) => p.name.toLowerCase() === typed.trim().toLowerCase());
  return same.find((p) => !p.pack) ?? (same.length === 1 ? same[0] : undefined);
}

/** What was picked under Where: a pack's place, one of the campaign's, or a typed name. */
export type PickedWhere = { pack: PackPlace } | { placeId: string } | { typed: string };

export interface StartWay {
  /** What the sheet's row starts on; with `waysOn`, only where that place has no way on. */
  way: ExploringChoice;
  /** The place, or one above it, has the pack's mark: the sheet does not ask, and Start keeps no choice (scn-12). */
  marked: boolean;
  /** How the place's Area is played; null where it is in none, or in one with no `mode`. */
  area: AreaMode | null;
  /** The place is a settlement, or stands in one. */
  settlement: boolean;
  /**
   * Nothing else decides, so the row starts on Point to point where this place has a way on (`hasWayOn`; #2296). `placeId`:
   * the campaign's place for it, if there is one; `entryId`: the pack's id it was made with. Null: `way` is the answer.
   */
  waysOn: PlaceToLeave | null;
}

/** A pack's place as `hasWayOn` (moveOnWays.ts) asks for it. */
export interface PlaceToLeave {
  packId: string;
  entryId: string;
  placeId: string | null;
}

const asChain = (p: PackPlace): ChainPlace & { oldIds?: readonly string[] } => ({
  entryId: p.entryId,
  name: p.name,
  data: { type: p.type, mode: p.areaMode, exploration: p.exploration },
  ...(p.replaces ? { oldIds: p.replaces } : {}),
});

/**
 * What the sheet asks for a picked place, and starts on: the GM's earlier choice (or the pack's mark), then Dungeon in an
 * Area played as a dungeon, then Point to point in one played so, then Point to point where the place has a way on
 * (`waysOn`), else Wilderness (#2296; Francis, 2026-12-27). In a settlement the ways on don't count: it starts on
 * Wilderness (his card of that day). `places`: the attached packs'. Pure.
 */
export function startWayOf(picked: PickedWhere, places: readonly PackPlace[], { known, choices }: KnownWays): StartWay {
  const own = 'pack' in picked ? known.find(({ pack }) => pack?.packId === picked.pack.packId && [picked.pack.entryId, ...(picked.pack.replaces ?? [])].includes(pack.entryId)) : 'placeId' in picked ? known.find((p) => p.id === picked.placeId) : placeNamed(known, picked.typed);
  const at = 'pack' in picked ? picked.pack : own?.pack ? placeOf(places, own.pack.packId, own.pack.entryId) : undefined;
  // A typed place, or one whose pack is no longer attached: the GM's choice for it, else SB1's default.
  if (!at) return { way: choices.find((c) => c.placeId === own?.id)?.way ?? 'wilderness', marked: false, area: null, settlement: own?.settlement ?? false, waysOn: null };
  const chain = [at, ...ancestorsOf(places, at)];
  const inPack = choices.flatMap(({ placeId, way, overMark }) => {
    const pack = known.find((p) => p.id === placeId)?.pack;
    return pack?.packId === at.packId ? [{ entryId: pack.entryId, way, overMark }] : [];
  });
  const asked = chain.map(asChain);
  const area = chainAreaOf(asked)?.mode ?? null;
  const settlement = area === 'settlement' || !!own?.settlement || chain.some((p) => p.settlement);
  const decided = saidWayOf({ chain: asked, choices: inPack }) ?? (area === 'dungeon' || area === 'pointToPoint' ? area : null);
  return {
    way: decided ?? 'wilderness',
    marked: chain.some((p) => !!p.exploration),
    area,
    settlement,
    waysOn: decided || settlement ? null : { packId: at.packId, entryId: own?.pack?.entryId ?? at.entryId, placeId: own?.id ?? null },
  };
}

/**
 * The mode `expedition.start` stores (SB2; #2296), and the one the ⋯ menu's row changes to: for Point to point, the method
 * an Area marked so is played by, as in such an Area whose place the pack marks (`marked`: the sheet asked nothing); else the
 * setting's first mode stepped by turns for a Dungeon, or by days for the Wilderness and Waterborne, one marked for point
 * to point only where there is no other; else its first. Two of the setting's own marks come before "the first" (departures of #1695): the mode marked as the way to play a
 * dungeon (07 `forArea`), as when the party moves into such an Area; and in a settlement explored as Wilderness the town's
 * mode, stepped by the part of the day, which today's town parts run on (05, ST1). `modes` are the campaign's
 * (`readExploration`, never empty). Pure.
 */
export function startModeOf(modes: readonly Mode[], { way, settlement, marked = false, area = null }: Pick<StartWay, 'way' | 'settlement'> & Partial<Pick<StartWay, 'marked' | 'area'>>): Mode {
  if (way === 'pointToPoint' || (marked && area === 'pointToPoint')) {
    const id = methodOfArea('pointToPoint', modes);
    return methodsOf(modes).find((m) => m.id === id)!;
  }
  const all = settingModesFor(modes, way);
  const own = all.filter((m) => m.forArea !== 'pointToPoint');
  const suited = own.length > 0 ? own : all;
  const named = way === 'dungeon' ? suited.find((m) => m.forArea === 'dungeon') : settlement && way === 'wilderness' ? modes.find((m) => isPartOfDay(m.step.unit)) : undefined;
  return named ?? suited[0] ?? modes[0]!;
}
