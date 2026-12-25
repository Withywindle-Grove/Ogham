// A character's scores as Edit changes them, for both of its screens: today's form (SheetEdit) and the new Player tab's
// open book (playerPage/EditBook, #1844). Which field holds each score, what it is now, and the request to the GM.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { abilityKeys, holdsAbility } from '../modules/characters/creation.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { requestSheetChange } from '../modules/characters/sheetChanges.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { registry } from './services.ts';

/** The highest score a stepper goes to (the database takes 9999). */
export const SCORE_MOST = 99;
/** Why a score's step does nothing at its limit. */
export const SCORE_LIMIT = { min: 'A score is at least 1.', max: `A score goes up to ${SCORE_MOST}.` } as const;

/** The highest Max HP a stepper goes to (the database takes 9999). */
export const HP_MOST = 9999;
/** Why Max HP's step does nothing at its limit. */
export const HP_LIMIT = { min: 'Max HP is at least 1.', max: `Max HP goes up to ${HP_MOST}.` } as const;

/** The setting's scores that a shown field holds, in the setting's order; `fieldOf` its field and `now` its saved figure (null: none). */
export function scoresOf(setting: CampaignSetting | null, fieldDefs: readonly FieldDefinition[], fields: unknown) {
  const saved = typeof fields === 'object' && fields !== null ? (fields as Record<string, unknown>) : {};
  const fieldOf = (key: string) => fieldDefs.find((f) => !f.hidden && holdsAbility(f.key, key));
  return {
    shown: (setting ? abilityKeys(setting.rulesSets) : []).filter((k) => fieldOf(k)),
    fieldOf,
    now: (key: string): number | null => {
      const value = saved[fieldOf(key)!.key];
      return typeof value === 'number' ? value : null;
    },
  };
}

/** Asks the GM for each change in turn, stopping at the first that is refused: `sent` holds the fields that went. */
export async function sendSheetChanges(
  db: Db,
  user: CurrentUser,
  character: CharacterRef,
  changes: readonly { field: string; label: string; to: number }[],
): Promise<{ sent: string[]; refused: { label: string; message: string } | null }> {
  const sent: string[] = [];
  for (const { field, label, to } of changes) {
    const result = await runCommand(registry, db, user, requestSheetChange, { character, field, label, to });
    if (!result.ok) return { sent, refused: { label, message: result.message } };
    sent.push(field);
  }
  return { sent, refused: null };
}
