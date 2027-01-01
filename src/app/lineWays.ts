// The hidden ways of a line of the book, shown or hidden with it (BT7, #2437): what the line's eye does once the line's
// own show or hide is in (bookRowEyes.tsx). Which ways those are: modules/expedition/wayLines.ts. The campaign's entries
// are the kept copy that the page has already, so a line with no way asks the database for nothing. A way with a door on
// a drawn level takes along what the party has in sight, as Reveal on the map does (useGmDoor.tsx).
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { sightsAfter } from '../modules/expedition/doorChange.ts';
import type { GroupDoors } from '../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../modules/expedition/dungeonTurn.ts';
import { waysOfLine, waysToShowOf, waysWithNoLine, type WayOfLine } from '../modules/expedition/wayLines.ts';
import { loadWayReveals } from '../modules/expedition/wayStates.ts';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { loadMapRead } from './dungeonMapRead.ts';
import { registry } from './services.ts';

/** The line of the book, by its place's entry in the pack. */
export interface LineAt {
  campaignId: string;
  packId: string;
  entryId: string;
  rowId: string;
}

/** Shows (or hides) every hidden way of the line that is not so yet; false when one is not, or can't be read. */
export async function settleLineWays(db: Db, user: CurrentUser, { campaignId, packId, entryId, rowId }: LineAt, shown: boolean): Promise<boolean> {
  const kept = await loadCampaignPacksAndEntries(db, user.id, campaignId);
  if (!kept) return false;
  const { entries } = kept;
  const ways = waysOfLine(entries, packId, { entryId, rowId });
  if (ways.length === 0) return true;
  const routes = entries.filter((e) => e.packId === packId && e.kind === 'route');
  const shownNow = () => loadWayReveals(db, campaignId, packId, Promise.resolve(routes));
  const before = await shownNow();
  if (!before) return false;
  const others = ways.filter((way) => before.has(way.route.id) !== shown);
  if (others.length === 0) return true;
  const change = await (shown ? waysToShowOf(db, campaignId, packId, entries, entryId, others) : waysWithNoLine(db, campaignId, packId, entries, others));
  if (!change) return false;
  for (const way of change) {
    const sights = shown ? await sightsOf(db, user, campaignId, packId, way) : [];
    const done = await runCommand(registry, db, user, revealWay, { campaignId, packId, route: way.route.id, label: way.label, shown, ...(sights.length > 0 ? { sights } : {}) });
    // Another tap or device was first: the way stands as it should.
    if (!done.ok && (await shownNow())?.has(way.route.id) !== shown) return false;
  }
  return true;
}

/** What each group has in sight once the way is shown, where its door is on a level with a map. None when that can't be read: the door then shows as the party next looks. */
async function sightsOf(db: Db, user: CurrentUser, campaignId: string, packId: string, { route }: WayOfLine): Promise<GroupDoors[]> {
  if (!route.door) return [];
  // Its door is on its `from`'s level, or on its `to`'s when its `from` is on none (07 §3).
  const mapOf = (entryId: string) => loadMapRead(db, user.id, campaignId, { pack: { packId, entryId } });
  const near = await mapOf(route.from);
  const read = near === 'none' ? await mapOf(route.to) : near;
  if (!read || read === 'none') return [];
  const { levels: dungeon, doors: kept, moves, radii } = read;
  return dungeon.levels.flatMap((level) => {
    const own = level.ties.find((tie) => tie.route === route.id && !tie.guess);
    return own ? sightsAfter({ dungeon, level, kept, moves, radii, door: own.door, reveals: [route.id] }) : [];
  });
}
