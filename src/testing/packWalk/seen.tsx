// A walked character as its player reads it (`npm run pack:walk`, #2867): through the readers of the sheet and of the
// printed sheet, so a figure that the app shows wrong is seen wrong here.
import { renderHook } from '@testing-library/react';
import { characterFigures } from '../../app/fromSetting.ts';
import { finishSteps } from '../../app/FinishCreation.tsx';
import { useEarlierRolls } from '../../app/playerPage/EarlierRolls.tsx';
import { asItsPlayerReads, loadPrintReads, printedCharacter } from '../../app/printedCharacter.ts';
import { loadCharacterSheet } from '../../core/characterSheet.ts';
import { levelsOwed, loadEarlierLevels } from '../../modules/characters/earlierLevels.ts';
import { slotsOf } from '../../modules/characters/playState.ts';
import { entryByRef } from '../../modules/library/settingInPlay.ts';
import { Stuck, until } from './hand.ts';
import { fieldsOf } from './levels.tsx';
import { isRow } from './packShape.ts';
import type { Seen } from './walked.ts';
import type { WalkWorld } from './world.tsx';

export async function see(w: WalkWorld, id: string): Promise<Seen> {
  const { db, user } = await w.player();
  const [sheet, reads] = [await loadCharacterSheet(db, id, true), await loadPrintReads(db, user.id, id)];
  if (!sheet || !reads) throw new Stuck('sheet');
  const printed = printedCharacter(asItsPlayerReads(reads));
  const fieldDefs = fieldsOf(w, sheet);
  const figures = characterFigures(w.setting, sheet, fieldDefs);
  const dice = fieldDefs.find((f) => f.fill?.trim() === 'hitDice');
  const scores = isRow(sheet.creation) && isRow(sheet.creation.scores) ? (sheet.creation.scores as Record<string, number>) : {};
  const earlier = await earlierOwed(w, db, user, sheet);
  const toFinish = finishSteps({
    creation: sheet.creation,
    classRef: sheet.classRef,
    raceRef: sheet.raceRef,
    fieldDefs,
    campaignFields: w.fieldDefs,
    setting: w.setting,
    level: sheet.level,
    weaponSkills: sheet.weaponSkills,
    expertise: sheet.expertise,
    fields: sheet.fields,
    spellBook: sheet.spellBook,
    approved: sheet.approval === 'approved',
    earlier,
  });
  return {
    level: sheet.level,
    classId: sheet.classRef ?? '',
    raceId: sheet.raceRef,
    words: wordsOf([printed, sheet.fields, sheet.spellBook, sheet.weaponSkills, sheet.expertise]),
    attack: printed.figures.attack ?? '',
    hitDice: String((dice ? figures.values[dice.key] : null) ?? figures.filled.hitDice ?? ''),
    saves: Object.fromEntries(Object.entries(printed.figures).filter(([k]) => k.startsWith('saves.')).map(([k, v]) => [k.slice('saves.'.length), v])),
    slots: slotsOf(figures.filled),
    coins: { ...(reads.purse ?? {}) },
    creation: sheet.creation,
    book: Array.isArray(sheet.spellBook) ? sheet.spellBook.map(String) : [],
    scores,
    languages: printed.languages.length,
    weaponSkills: sheet.weaponSkills,
    expertise: sheet.expertise,
    toFinish: toFinish.map((s) => s.id),
  };
}

type Who = Awaited<ReturnType<WalkWorld['player']>>;

/** The rolls of levels already taken that are still to make: To finish lists them (`useEarlierRolls`). */
async function earlierOwed(w: WalkWorld, db: Who['db'], user: Who['user'], sheet: NonNullable<Awaited<ReturnType<typeof loadCharacterSheet>>>) {
  // Most characters have none: then there is no hook to draw.
  const own = (kind: string, ref: string | null) => entryByRef(w.setting.all, kind, ref)?.data;
  const [casting, tables] = [own('class', sheet.classRef)?.spellcasting, own('race', sheet.raceRef)?.tables];
  if (!(isRow(casting) && casting.runeRoll) && !(isRow(tables) && tables.growth)) return [];
  const read = await loadEarlierLevels(db, sheet.id);
  if (!read || read === 'unread' || (levelsOwed('roll', read, 1).length === 0 && levelsOwed('growth', read, 1).length === 0)) return [];
  const { name, level, hpMax, fields, creation, classRef, raceRef, expertise, spellBook, campaignId, ownerUserId } = sheet;
  const character = { id: sheet.id, campaignId, ownerUserId, name, level, hpMax, fields, creation, classRef, raceRef, expertise, spellBook };
  const hook = renderHook(() => useEarlierRolls({ db, user, setting: w.setting, character, version: sheet.level }));
  await until(() => hook.result.current.rows.length > 0 || hook.result.current.unread, 150);
  const { rows } = hook.result.current;
  hook.unmount();
  return rows;
}

/** Every text and number of these values, keys too, a mark between them; in small letters. */
function wordsOf(values: unknown): string {
  const out: string[] = [];
  const look = (value: unknown): void => {
    if (typeof value === 'string' || typeof value === 'number') out.push(String(value));
    else if (Array.isArray(value)) value.forEach(look);
    else if (isRow(value)) {
      for (const [key, inner] of Object.entries(value)) {
        out.push(key);
        look(inner);
      }
    }
  };
  look(values);
  return out.join('|').toLowerCase();
}
