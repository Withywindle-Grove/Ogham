// The pack checker's checks of what a night does to an effect (docs/07, "What a night does to an effect"; #2462): `night`
// and `text` on a length of one rest and on a way of exploring's `rest`, and a length until dawn. The app reads the
// fields and never the end out of words, so a pack that writes them another way is told here. Nothing blocks an import.
//
// Used by scripts/pack-format.mjs; tested in scripts/pack-night-lengths.test.mjs with invented packs.

import { isUntilDawn, restEnd } from '../src/modules/expedition/nightLength.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');

/** Whether the app reads this as a length of one rest or until dawn (for `grantsTempHp`, whose length is these or words). */
export const isNightLength = (duration) => restEnd(duration) !== null || isUntilDawn(duration);

/** `night` and `text`, wherever they stand. */
function endNotes(where, { night, text }) {
  const notes = [];
  if (night !== undefined && night !== 'ends' && night !== 'stays') notes.push(`${where}: night is "ends" or "stays"; it is left out, so the GM is asked in the morning.`);
  if (text !== undefined && !isText(text)) notes.push(`${where}: text should be the book's words on when it ends.`);
  return notes;
}

function lengthNotes(where, duration) {
  if (isText(duration)) return /^until (?:the )?(?:next )?dawn\.?$/i.test(duration.trim()) ? [`${where}: "${duration.trim()}" is only words and nothing ends it; write { "value": 1, "unit": "dawn" }.`] : [];
  if (!isObject(duration)) return [];
  if (restEnd(duration)) return endNotes(where, duration);
  return duration.night === undefined ? [] : [`${where}: night is read only on a length of one rest, { "value": 1, "unit": "rest" }.`];
}

/** A length as it is written once, or once for each class. */
const lengthsOf = (duration) => (isObject(duration) && !['value', 'formula', 'roll', 'unit'].some((key) => key in duration) ? Object.entries(duration).map(([key, own]) => [`, ${key}`, own]) : [['', duration]]);

export function nightLengthNotes(file) {
  const notes = [];
  const read = (where, duration) => lengthsOf(duration).forEach(([at, own]) => notes.push(...lengthNotes(`${where}${at}`, own)));
  const bonus = (where, entry) => isObject(entry.grantsTempHp) && read(`${where}, grantsTempHp.duration`, entry.grantsTempHp.duration);
  for (const condition of entriesOf(file, 'conditions')) read(`conditions: "${label(condition)}", duration`, condition.duration);
  for (const spell of entriesOf(file, 'spells')) {
    const where = `spells: "${label(spell)}"`;
    read(`${where}, duration`, spell.duration);
    if (isObject(spell.reversed)) read(`${where}, reversed.duration`, spell.reversed.duration);
    bonus(where, spell);
  }
  for (const item of entriesOf(file, 'items')) bonus(`items: "${label(item)}"`, item);
  for (const [part, list] of [['classes', 'abilities'], ['races', 'abilities'], ['traitLists', 'entries']]) {
    for (const entry of entriesOf(file, part)) for (const trait of entriesOf(entry, list)) bonus(`${part}: "${label(entry)}", "${label(trait)}"`, trait);
  }
  for (const rules of entriesOf(file, 'rulesSets')) {
    for (const mode of isObject(rules.exploration) ? entriesOf(rules.exploration, 'modes') : []) {
      if (isObject(mode.rest)) notes.push(...endNotes(`rulesSets: "${label(rules)}", mode "${label(mode)}" rest`, mode.rest));
    }
  }
  return notes;
}
