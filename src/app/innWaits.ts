// What waits for a player and the GM about a room or a way of living in a town (#2271, #2272, #2275; docs/specs/town.md,
// TWN11, TWN12, L9): a night not paid, a day of living not paid, and a room left behind. The database sends a player what
// is due for their own characters alone; for the GM all. Its notices: InnNotices.tsx; its pop-up: InnWaitPopUp.tsx.
import { possessive } from '../core/nameWords.ts';
import { loadParty, type PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { loadRoomsLeft, type RoomLeft } from '../modules/requests/townLeaving.ts';
import { loadDaysDue, type DayDue } from '../modules/requests/townLifestyle.ts';
import { loadNightsDue, type NightDue } from '../modules/requests/townNights.ts';
import { readTown } from '../modules/expedition/town.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadCampaignSetting } from './campaignSetting.ts';

/** One thing that waits. `id`: the same for as long as it waits. */
export type InnWait = { id: string; actorId: string } & ({ kind: 'night'; due: NightDue } | { kind: 'day'; due: DayDue } | { kind: 'left'; left: RoomLeft });

export interface InnWaits {
  waits: InnWait[];
  party: readonly PartyMember[];
  coins: readonly Denomination[];
}

/** Null: it couldn't be read. The party and the coins are read only where something waits. `asPlayer`: the GM's view as that player. */
export async function loadInnWaits(db: Db, userId: string, campaignId: string, asPlayer?: string): Promise<InnWaits | null> {
  const [left, nights, days] = await Promise.all([loadRoomsLeft(db, campaignId, asPlayer), loadNightsDue(db, campaignId, asPlayer), loadDaysDue(db, campaignId, asPlayer)]);
  if (!left || !nights || !days) return null;
  const waits: InnWait[] = [
    ...left.map((one) => ({ kind: 'left' as const, id: one.id, actorId: one.actorId, left: one })),
    // A room left behind asks first: until that is answered no dusk ends it, so its night waits behind the question.
    ...nights.filter((due) => !left.some((one) => one.roomId === due.roomId)).map((due) => ({ kind: 'night' as const, id: due.roomId, actorId: due.actorId, due })),
    ...days.map((due) => ({ kind: 'day' as const, id: due.dayId, actorId: due.actorId, due })),
  ];
  if (waits.length === 0) return { waits, party: [], coins: [] };
  const [party, setting] = await Promise.all([loadParty(db, campaignId), loadCampaignSetting(db, userId, campaignId)]);
  return party && setting && { waits, party, coins: denominationsOf(setting.rulesSets) };
}

/**
 * Whether a room or a day of living can wait in this campaign: a character is in a town, or the setting says something of
 * towns (a room left behind waits while its guest is away). Any other campaign's Scene makes none of the reads. Pure.
 */
export const townsAreUsed = (setting: CampaignSetting | null, someoneInTown: boolean): boolean => someoneInTown || (setting !== null && readTown(setting.rulesSets, settledChoices(setting)) !== null);

/** The setting speaks of towns, or an adventure is attached: its own town may have places with no word of towns in the setting. Pure. */
export const mayHaveTowns = (setting: CampaignSetting | null): boolean => townsAreUsed(setting, false) || !!setting?.packs.some((pack) => pack.kind === 'adventure');

/** The line of its notice. */
export function waitWords(wait: InnWait, who: string): string {
  if (wait.kind === 'left' && wait.left.pay === 'byDay') return `Does ${who} keep the room?`;
  return `${possessive(who)} ${wait.kind === 'day' ? 'lifestyle' : 'room'} is not paid.`;
}
/** The title of its pop-up. */
export const waitTitle = (wait: InnWait, who: string): string => `${possessive(who)} ${wait.kind === 'day' ? 'lifestyle' : 'room'}`;
