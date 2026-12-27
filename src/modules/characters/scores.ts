// A character's stored scores: which campaign field holds an ability's score, and the score itself. Pure, and it knows no
// setting. The sheet (src/app/fromSetting.ts, `scoresOf`) and the load (inventory/carriedReading.ts, #1872) both read it.

/** What of a character's row holds their scores (`actors.fields`, `actors.creation`), as stored. */
export interface ScoreRecord {
  readonly fields: unknown;
  readonly creation: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a campaign field holds an ability's score: the same key, or the key "Use this sheet layout" made from it
 * (lower case, "_" for anything else: "STR" → "str"; fields.ts keyFromLabel).
 */
export function holdsAbility(fieldKey: string, ability: string): boolean {
  const made = ability.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36);
  return fieldKey === ability || fieldKey === made;
}

// twin: private.stored_score (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/** One score: from the first field that holds the ability with a number, or else as recorded at creation; null with neither. */
export function storedScore(ability: string, { fields, creation }: ScoreRecord): number | null {
  const values = isRecord(fields) ? fields : {};
  const made = isRecord(creation) && isRecord(creation.scores) ? creation.scores : {};
  const field = Object.keys(values).find((key) => holdsAbility(key, ability) && typeof values[key] === 'number');
  const score = field === undefined ? made[ability] : values[field];
  return typeof score === 'number' ? score : null;
}
