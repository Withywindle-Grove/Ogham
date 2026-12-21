// Party XP fed by play (the level-up loop, LU3, #826; docs/specs/level-up-loop.md, "Where party XP is fed"; lu-3,
// lu-7, lu-9). When the party's group arrives at a settlement (a place its pack marks one, or one the GM marked Safe or
// Hostile: `isSettlement`; a wayside inn included), each treasure the group carries that the setting counts and that is
// not counted yet becomes one line of party XP (xp.addToParty, source `treasure`, naming its inventory line), once per
// treasure: the database keeps how many units are counted, along a split and a merge, so a second return counts nothing. Each line is its own
// request, logged and undoable from the log; the arrival's own toast and Undo are unchanged. Run on the GM's device
// after Where now? (place.set) and Move on (place.moveOn) succeed, and after the big map's walk, put down and ways
// (place.set; #1417 item 1). Foes' XP has no end command to follow yet: see
// `foesXpOf` (partyXpRead.ts) and LU3's pr-text. The app's own wrapper
// (src/app/partyXpFeed.ts) hands in the campaign's setting.
import { runCommand, type CommandRegistry, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadGroupMembers } from '../expedition/groupPlay.ts';
import { loadMarchers } from '../expedition/marchingPlay.ts';
import { isSettlement, toPlace } from '../expedition/placePlay.ts';
import type { EncumbranceRules } from '../inventory/encumbrance.ts';
import { loadInventory } from '../inventory/inventory.ts';
import { addToPartyXp, countedTreasure, loadPartyXpLines, loadTreasureXp, TREASURE_FROM } from './partyXp.ts';
import { treasureToCount } from './partyXpRead.ts';

/** The setting's parts the count reads (CampaignSetting's). */
export interface FeedSetting {
  rulesSets: Record<string, unknown>[];
  encumbrance: Pick<EncumbranceRules, 'treasureWeights'>;
  choices?: Readonly<Record<string, string>>;
}

/**
 * Count the treasure a group brought to a settlement (lu-3). Returns the XP added (0 when the place isn't a settlement,
 * treasure gives no XP, nothing new is carried, or a read failed: an arrival never fails for it). A treasure another
 * device counted first is refused by the database and passed over.
 */
export async function countTreasureOnArrival(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  input: { campaignId: string; placeId: string; group: number },
  setting: FeedSetting | null,
): Promise<number> {
  const placeRow = await db.from('places').select('id, settlement, safety').eq('id', input.placeId).maybeSingle();
  if (placeRow.error || !placeRow.data || !isSettlement(toPlace(placeRow.data as Record<string, unknown>, null))) return 0;
  const [treasureXp, lines, inventory, marchers, groups] = await Promise.all([
    loadTreasureXp(db, input.campaignId),
    loadPartyXpLines(db, input.campaignId),
    loadInventory(db, input.campaignId),
    loadMarchers(db, input.campaignId),
    loadGroupMembers(db, input.campaignId),
  ]);
  if (!setting || !lines || !inventory || !marchers || !groups) return 0;
  const carriers = new Set(marchers.filter((m) => (groups.get(m.id) ?? 1) === input.group).map((m) => m.id));
  const { count } = treasureToCount({
    lines: inventory.lines,
    carriers,
    counted: countedTreasure(lines),
    rulesSets: setting.rulesSets,
    encumbrance: setting.encumbrance,
    treasureXp,
    choices: setting.choices ?? {},
  });
  let added = 0;
  for (const treasure of count) {
    const made = await runCommand(registry, db, user, addToPartyXp, {
      campaignId: input.campaignId,
      source: 'treasure',
      amount: treasure.xp,
      what: treasure.name,
      from: { kind: TREASURE_FROM, ref: treasure.lineId },
    });
    if (made.ok) added += treasure.xp;
  }
  return added;
}
