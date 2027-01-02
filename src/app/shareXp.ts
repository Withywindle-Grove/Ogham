// What Share party XP reads (the level-up loop, LU4, #827; 75-B1, B2): the people who could share, each with the bonuses
// the split adds (the prime score's, the kindred's and each picked trait's `xpBonus`; pp-23, lu-10), the XP and level
// the one-level cap reads, and the End card's words for the waiting party XP. The split itself is pure
// (`splitOf`, src/modules/characters/split.ts).
import type { HighestLevel } from '../modules/characters/highestLevel.ts';
import type { Db } from '../core/supabase.ts';
import { primeXpBonus } from '../modules/characters/creationSteps.ts';
import { loadFieldDefinitions } from '../modules/characters/fields.ts';
import { loadShareActors, loadSharesSince } from '../modules/characters/partyXp.ts';
import { campaignUnits, loadSessionNumbers } from '../modules/expedition/play.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { loadInTraining } from '../modules/characters/trainingData.ts';
import type { PartyXpView } from '../modules/characters/partyXpRead.ts';
import type { SharePerson } from '../modules/characters/split.ts';
import { levelGatesOf } from '../modules/library/levelUpRules.ts';
import { optionSpecOn } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { characterFigures, scoresOf } from './fromSetting.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One person on Who shares: the split's person, and the circle's portrait. */
export interface ShareFolk extends SharePerson {
  portraitAssetId: string | null;
  /** The highest level (#2635), which Give a level asks about. `xpLevels` stays the whole table: the one-level cap counts on it. */
  highest?: HighestLevel | null;
}

/** A class's XP table's rows (`levels: [{ level, xp }]`), whole numbers only; null without a table. */
function xpLevelsOf(table: unknown): SharePerson['xpLevels'] {
  if (!isRecord(table) || !Array.isArray(table.levels)) return null;
  return table.levels.filter(isRecord).flatMap((r) => (typeof r.level === 'number' && typeof r.xp === 'number' ? [{ level: r.level, xp: r.xp }] : []));
}

/**
 * The people who could share (E36): the campaign's approved, active characters and hirelings, those who went first in
 * the expedition's order (chosen), then the rest (left out). Each with its bonuses by name, its XP and level, and
 * whether it has a class to hold XP (LU2's ⚑ 1). As built, no hireling is marked a retainer (04's hireling extras wait
 * for M9), so every hireling reads as one. Null when they can't be read.
 */
export async function loadSharePeople(db: Db, campaignId: string, setting: CampaignSetting | null, whoWent: readonly string[]): Promise<ShareFolk[] | null> {
  const [rows, fieldDefs, sessionXp, training] = await Promise.all([loadShareActors(db, campaignId), loadFieldDefinitions(db, campaignId), loadSessionXp(db, campaignId), loadInTrainingNow(db, campaignId, setting)]);
  if (!rows || !fieldDefs || !sessionXp || !training) return null;
  const folk = rows.map((r): ShareFolk => {
    const classes = Array.isArray(r.classes) ? r.classes.filter(isRecord) : [];
    const first = classes[0];
    const classRef = typeof first?.classRef === 'string' ? first.classRef : null;
    const level = typeof r.level === 'number' ? r.level : 1;
    const raceRef = typeof r.race_ref === 'string' ? r.race_ref : null;
    const figures = characterFigures(setting, { level, fields: r.fields, creation: r.creation, classRef, raceRef, expertise: r.expertise }, fieldDefs);
    const prime = setting && figures.klass ? primeXpBonus({ packEntryId: '', name: '', data: figures.klass }, setting.rulesSets, scoresOf(setting, r.fields, r.creation)) : null;
    const id = String(r.id);
    return {
      id,
      name: String(r.name ?? ''),
      kind: r.kind === 'hireling' ? 'hireling' : 'character',
      whose: null,
      hasClass: classes.length > 0,
      chosen: whoWent.includes(id),
      bonuses: [...(prime ? [{ name: 'Prime requisite', percent: prime }] : []), ...figures.xpBonuses.map((b) => ({ name: b.source, percent: b.value }))],
      xp: typeof first?.xp === 'number' ? Math.floor(first.xp) : 0,
      level,
      xpLevels: xpLevelsOf(figures.explaining.wholeXpTable),
      highest: figures.explaining.highest ?? null,
      sessionXp: sessionXp.get(id) ?? 0,
      inTraining: training.has(id),
      portraitAssetId: typeof r.portrait_asset_id === 'string' ? r.portrait_asset_id : null,
    };
  });
  const went = whoWent.flatMap((id) => folk.filter((f) => f.id === id));
  return [...went, ...folk.filter((f) => !whoWent.includes(f.id))];
}

/** The characters in training now (LU10, lu-18), a week as the campaign's calendar has it. Null when unread. */
async function loadInTrainingNow(db: Db, campaignId: string, setting: CampaignSetting | null): Promise<Set<string> | null> {
  const settings = await loadCampaignSettings(db, campaignId);
  return loadInTraining(db, campaignId, campaignUnits(settings ?? null, setting?.rulesSets ?? []).week ?? 0);
}

/**
 * The XP each character was given by share-outs in the campaign's session (B3, LU5: "one level per session" counts by
 * the session number as built, `Session 4.`): the session is the newest one's number, and every session holding that
 * number counts as one, from the first of them to start. Share-outs since then, not undone, summed by character. No
 * session yet: none. Null when it can't be read.
 */
export async function loadSessionXp(db: Db, campaignId: string): Promise<Map<string, number> | null> {
  const sessions = await loadSessionNumbers(db, campaignId);
  if (!sessions) return null;
  const newest = sessions[0];
  if (!newest) return new Map();
  const since = sessions.filter((s) => s.number === newest.number).reduce((first, s) => (s.startedAt < first ? s.startedAt : first), newest.startedAt);
  return loadSharesSince(db, campaignId, since);
}

/**
 * Whether the End card offers "Share party XP" (lu-8, lu-14; 75-B1): XP waiting, and In a safe place? answered Yes; or
 * answered No where the setting has no place gate (a gate with an option holds only while it is on).
 */
export function offersShare(total: number, safe: boolean | null, setting: CampaignSetting | null): boolean {
  if (total <= 0 || safe === null) return false;
  if (safe) return true;
  const choices = setting?.choices ?? {};
  return !levelGatesOf(setting?.rulesSets ?? []).gates.some((g) => g.kind === 'place' && (g.option === null || optionSpecOn(g.option, choices)));
}

/** The End card row's words under its name: "Foes 35, exploration 20, treasure 200" (each source that holds XP). */
export function sourcesInWords(view: PartyXpView): string {
  const held = view.buckets.filter((b) => b.sum > 0).map((b, i) => `${i === 0 ? b.source.name : b.source.name.charAt(0).toLowerCase() + b.source.name.slice(1)} ${b.sum.toLocaleString('en')}`);
  return held.join(', ');
}

export { loadGivenLevels } from '../modules/characters/levelTaking.ts';
