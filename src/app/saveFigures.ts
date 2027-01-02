// A save's figure as the sheet shows it, for its tile, its pop-up, the Magic tab's Spell save and Edit's rows (#1846).
import { saveModifierLines, type Save, type SaveModifierInput } from '../modules/characters/play.ts';
import { saveWorking, type SaveWorking } from '../modules/characters/saveWorking.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { scoresOf, type CharacterFigures } from './fromSetting.ts';

export type SaveReader = (save: Save) => SaveWorking | null;

/** What a save's Modifiers and its working read: the setting's figures, the kindred and class, the scores. */
export function saveReaders(
  setting: CampaignSetting,
  character: { level: number; fields: unknown; creation: unknown },
  figures: Pick<CharacterFigures, 'filled' | 'race' | 'raceName' | 'klass' | 'className' | 'abilityName' | 'pickedTraits'>,
): { modifiers: (save: Save) => readonly string[]; working: SaveReader } {
  const input: SaveModifierInput = {
    filled: figures.filled,
    rulesSets: setting.rulesSets,
    race: figures.race,
    raceName: figures.raceName,
    klass: figures.klass,
    className: figures.className,
    scores: scoresOf(setting, character.fields, character.creation),
    label: (k: string) => figures.abilityName(k).long,
    level: character.level,
    // A picked trait's bonuses, counted beside the kindred's (pp-14).
    traits: figures.pickedTraits,
  };
  return { modifiers: (s) => saveModifierLines(s.key, input), working: (s) => saveWorking(s.key, input) };
}

/** The figure with nothing typed over it: the counted number where it has a working (pp-24), else the setting's own; null for none. */
export function settingSaveFigure(save: Save, working: SaveReader = () => null): string | null {
  const worked = working(save);
  return worked ? String(worked.figure) : save.given === undefined ? save.value : save.given;
}

/**
 * A save typed over in Edit (#1846): `given` is the setting's figure under it, every bonus that always holds counted;
 * null when it gives none. Null for a save with nothing typed, or typed as the setting has it.
 */
export function typedSave(save: Save, working: SaveReader = () => null): { given: string | null } | null {
  if (save.given === undefined) return null;
  const given = settingSaveFigure(save, working);
  return given === save.value ? null : { given };
}

/** A save's figure as its tile and sheet show it: the one typed in Edit, else the setting's. */
export const savedFigure = (save: Save, working: SaveReader = () => null): string => (typedSave(save, working) ? save.value : (settingSaveFigure(save, working) ?? save.value));
