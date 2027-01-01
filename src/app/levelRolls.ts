// The rolls a level brings, from the campaign's setting (#2569): the class's roll at each level and the kindred's growth,
// for the level-up page (levelUpPickers.tsx) and for the levels already passed (playerPage/EarlierRolls.tsx).
import { kindredTables, detailsOf, shortTableName } from '../modules/characters/kindredTables.ts';
import { growthPlan, levelRollPlan, type LevelRollPlan } from '../modules/characters/levelRoll.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The class's roll at this level; null without one, or when this device can't read its table. `held`: the character's spells. */
export function classRoll(setting: CampaignSetting, klass: Record<string, unknown> | null, level: number, held: readonly string[]): LevelRollPlan | null {
  const inPlay = entriesInPlay(setting.all);
  return levelRollPlan(klass, level, { spells: setting.all.filter((e) => e.kind === 'spell'), lists: inPlay.filter((e) => e.kind === 'spellList'), tables: inPlay.filter((e) => e.kind === 'table') }, held);
}

/** A kindred's growth: its name as Details says it, and its table (null when this device can't read it). */
export interface GrowthRoll {
  name: string;
  plan: LevelRollPlan | null;
}

/**
 * The growth of the character's kindred, as they play it (`race`); null without one, or where the campaign's choices
 * leave its table out.
 */
export function growthRoll(setting: CampaignSetting, race: Record<string, unknown> | null, character: { raceRef: string | null; fields: unknown }): GrowthRoll | null {
  const tables = race?.tables;
  const id = typeof tables === 'object' && tables !== null && 'growth' in tables && typeof tables.growth === 'string' ? tables.growth.trim() : '';
  if (!race || !id) return null;
  const table = kindredTables({ data: race }, entriesInPlay(setting.all).filter((e) => e.kind === 'table'), []).growth;
  if (!table) return entryByRef(setting.all, 'table', id) ? null : { name: 'Growth', plan: null };
  const name = shortTableName(table.name, entryByRef(setting.all, 'race', character.raceRef)?.name);
  return { name, plan: growthPlan(table, name, detailsOf(character.fields).growth ?? []) };
}
