// The GM's side of a status from a secret condition (KG-5, #971; docs/specs/keep-pack-gaps.md, "Secret conditions: the
// screens (page 83)"; rulings P-4 to P-6). The status row holds only what players may read (#968); the GM's device
// reads the truth (`status_hidden_parts`, `loadStatusTruths`) and lays it over, so every reader of a status on the
// GM's screens (the sheet, the rings and marks, the marching order's words, the hour track, the rest flow, the end
// toast) shows the truth, and the GM's view as the player shows the row as players read it. Pure: words and shapes only.
import type { CharacterStatus, Condition, StatusPart, StatusTruth } from './statusPlay.ts';

/**
 * A status as the GM knows it: the row with its truth laid over (the true name, effect, levels' names and the
 * condition's id, which the row leaves out while a part is hidden). A status with no truth is returned as it is.
 */
export function withTruth(status: CharacterStatus, truth: StatusTruth | undefined): CharacterStatus {
  if (!truth) return status;
  return {
    ...status,
    name: truth.name || status.name,
    note: truth.note,
    // The truth's levels keep the row's count; a row whose levels are not secret already names them.
    levels: truth.levels ?? status.levels,
    conditionId: truth.conditionId || status.conditionId,
  };
}

/** The statuses as the GM knows them (`withTruth` on each). */
export function withTruths(statuses: readonly CharacterStatus[], truths: ReadonlyMap<string, StatusTruth>): CharacterStatus[] {
  return truths.size === 0 ? [...statuses] : statuses.map((s) => withTruth(s, truths.get(s.id)));
}

/** The name players read now: the true name once shown, else the name the pack gives them. */
export function playersNameNow(truth: StatusTruth): string {
  return truth.shown.includes('name') || !truth.parts.includes('name') ? truth.name : truth.playersName;
}

/** One row of the GM's group "What players see" (P-5; frames 83-3, 83-4): a secret part, its words, and its eye. */
export interface SecretPartRow {
  part: StatusPart;
  /** "Name", "What it does", "How long it lasts", or a level's own name. */
  title: string;
  words: string;
  /** Players see it now (the eye open). */
  shown: boolean;
}

/**
 * The rows of "What players see", one per part the pack keeps secret, in the frame's order: the name, what it does,
 * how long it lasts, then each level. A part the pack does not mark secret has none (P-5). `lengthWords`: how long it
 * lasts as the GM reads it ("3 days left").
 */
export function secretPartRows(truth: StatusTruth, lengthWords: string): SecretPartRow[] {
  const rows: SecretPartRow[] = [];
  const shown = (part: StatusPart) => truth.shown.includes(part);
  if (truth.parts.includes('name')) {
    // Frame 83-3 draws "Fen lure · players see …"; a comma, as words rule 11 (no middle dot) asks.
    const open = shown('name');
    rows.push({ part: 'name', title: 'Name', words: open ? truth.name : `${truth.name}, players see “${truth.playersName}”`, shown: open });
  }
  if (truth.parts.includes('notes')) rows.push({ part: 'notes', title: 'What it does', words: truth.note ?? '', shown: shown('notes') });
  if (truth.parts.includes('duration')) rows.push({ part: 'duration', title: 'How long it lasts', words: lengthWords, shown: shown('duration') });
  if (truth.parts.includes('levels') && truth.levels) {
    const count = truth.levels.length;
    truth.levels.forEach((level, i) => {
      const part: StatusPart = `level:${i}`;
      rows.push({ part, title: level.name || `Level ${i + 1}`, words: `Level ${i + 1} of ${count}`, shown: shown(part) });
    });
  }
  return rows;
}

/**
 * The toast of a show or a hide (P-6; frame 83-4): "Shown to the party: Restless is Fen lure.", "… what Restless
 * does.", "… how long Restless lasts.", "… level 2 of Restless is Drawn to the water."; a hide reads "Hidden from the
 * party: …". The status is named as players read it at the tap.
 */
export function partToastWords(truth: StatusTruth, part: StatusPart, showing: boolean): string {
  const lead = showing ? 'Shown to the party' : 'Hidden from the party';
  const seen = playersNameNow(truth);
  if (part === 'name') return `${lead}: ${truth.playersName} is ${truth.name}.`;
  if (part === 'notes') return `${lead}: what ${seen} does.`;
  if (part === 'duration') return `${lead}: how long ${seen} lasts.`;
  const at = Number(part.slice('level:'.length));
  const level = truth.levels?.[at]?.name;
  return level ? `${lead}: level ${at + 1} of ${seen} is ${level}.` : `${lead}: level ${at + 1} of ${seen}.`;
}

/**
 * + Status's line under a secret condition (P-4; frame 83-1): "Players see “Restless”." while its name is secret;
 * "Players see its name." when only other parts are; null for a condition with no secret part.
 */
export function playersSeeWords(condition: Pick<Condition, 'secretParts' | 'appearsAs'>): string | null {
  const parts = condition.secretParts ?? [];
  if (parts.length === 0) return null;
  return parts.includes('name') && condition.appearsAs ? `Players see “${condition.appearsAs}”.` : 'Players see its name.';
}
