// What the screens of a rest in a town say, and what the GM's rows read (#2273, #2274; docs/specs/town.md, TWN11; L9). The
// read of a player's two tiles is beside them (TownRestTiles.tsx).
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { loadParty, type PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';
import { dawnAndDusk, hoursOn, type DawnAndDusk } from '../modules/expedition/dawnAndDusk.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { settledChoices, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadGmRests, type GmRest } from '../modules/requests/townRest.ts';
import { loadCampaignSetting } from './campaignSetting.ts';

export const REST_HERE_WORDS = {
  rest: 'Rest here',
  reading: 'Reading the ways to rest',
  noRoom: 'You have no room in this town.',
  offline: 'You’re offline. Rest when you’re back.',
  offlineHeal: 'You’re offline. Heal when you’re back.',
  offlinePrepare: 'You’re offline. Prepare when you’re back.',
  offlineEnd: 'You’re offline. Change it when you’re back.',
  prepared: 'Spells prepared',
} as const;

/** The campaign's lengths of time, and its hours of dawn. */
export interface TownTime {
  units: TimeUnits;
  hours: DawnAndDusk;
}
export function townTime(setting: CampaignSetting, settings: Record<string, unknown> | null): TownTime {
  const units = campaignUnits(settings, setting.rulesSets);
  return { units, hours: dawnAndDusk(settings, readBetweenAdventures(setting.rulesSets, settledChoices(setting)).time, units) };
}

const two = (n: number) => String(n).padStart(2, '0');
/** "06:00". */
export function hourWords(at: number, units: TimeUnits): string {
  const { hour, minute } = readClock(at, units);
  return `${two(hour)}:${two(minute)}`;
}
/** When a rest ends: "dawn, day 16", or "10:00, day 16" at another hour. */
export function endWords(at: number, { units, hours }: TownTime): string {
  const day = Math.floor(at / units.day!);
  const isDawn = at - day * units.day! === hoursOn(day, hours).dawn;
  return `${isDawn ? 'dawn' : hourWords(at, units)}, day ${day + 1}`;
}
/** The same, as a button or a line of its own says it: "Dawn, day 16". */
export const endLabel = (at: number, time: TownTime): string => endWords(at, time).replace(/^d/, 'D');

export interface GmRestsNow {
  rests: GmRest[];
  party: PartyMember[];
  time: TownTime;
}
/** For the GM: who rests in this town. Null: it couldn't be read. */
export async function loadGmTownRests(db: Db, { userId, campaignId, townId }: { userId: string; campaignId: string; townId: string }): Promise<GmRestsNow | null> {
  const [rests, party, setting, settings] = await Promise.all([loadGmRests(db, campaignId), loadParty(db, campaignId), loadCampaignSetting(db, userId, campaignId), loadCampaignSettings(db, campaignId)]);
  return rests && party && setting && { rests: rests.filter((rest) => rest.townId === townId), party, time: townTime(setting, settings) };
}
