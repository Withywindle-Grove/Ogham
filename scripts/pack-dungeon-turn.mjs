// The pack checker's notes on the dungeon turn's pack fields (docs/specs/dungeon-turn.md, DT1, DT2, DT5; ticket #945;
// 07: Common player actions, Locations `hazards`, Movement, Seasons and weather):
//  - a common player action's `chance` and a hazard's `chance` the app can't read (the checks' chance format), or
//    whose faces aren't on its die;
//  - a hazard's `on` other than the words the app knows ("first");
//  - a hazard's `kind` other than the words the app knows ("room", "treasure"; #1795, SB24 of docs/specs/scene-build.md);
//  - a `perStep` movement without a `formula`, and a `familiarFormula` that isn't words;
//  - a weather tag's `icon` outside the fixed set (WEATHER_ICONS); a row's of a weather table is noted in pack-format.mjs.
// Notes only: nothing blocks an import, and the exit code stays. The fixed words come from the app's own readers.
//
// Used by scripts/pack-format.mjs (formatNotes); tested in scripts/pack-dungeon-turn.test.mjs with invented packs.

import { HAZARD_KINDS, HAZARD_ON } from '../src/modules/expedition/hazards.ts';
import { WEATHER_ICONS } from '../src/modules/expedition/modes.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isFace = (value) => Number.isInteger(value);
const list = (value) => (Array.isArray(value) ? value : []);
const label = (entry, fallback) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : fallback);
const DIE = /^d(\d+)$/i;

/** A chance written the checks' way ({ die, on } or a list of faces), or the note that says what is wrong with it. */
export function chanceNotes(where, chance) {
  if (chance === undefined || chance === null) return [];
  const shape = `${where}: chance should be { "die": "d6", "on": [1, 2] } or a list of faces ([1, 2]); it reads as no roll.`;
  const faces = Array.isArray(chance) ? chance : isObject(chance) ? chance.on : undefined;
  if (!Array.isArray(faces) || faces.length === 0 || !faces.every(isFace)) return [shape];
  if (!isObject(chance) || chance.die === undefined) return [];
  const die = isText(chance.die) ? DIE.exec(chance.die.trim()) : null;
  if (!die) return [`${where}: chance.die should be a die like "d6".`];
  const sides = Number(die[1]);
  const off = faces.filter((f) => f < 1 || f > sides);
  return off.length ? [`${where}: chance has faces ${off.join(', ')}, which aren't on a d${sides}.`] : [];
}

function perStepNotes(where, movement) {
  if (!isObject(movement) || movement.kind !== 'perStep') return [];
  const notes = [];
  if (!isText(movement.formula)) notes.push(`${where}: a perStep movement needs a formula of speed ("speed"); without it the turn shows no distance.`);
  if (movement.familiarFormula !== undefined && !isText(movement.familiarFormula)) notes.push(`${where}: familiarFormula should be a formula of speed, like the formula.`);
  return notes;
}

/** The note on a weather icon's word outside the fixed set; `instead` is what the app shows. None for no icon. */
export function weatherIconNote(where, icon, instead) {
  if (icon === undefined || WEATHER_ICONS.includes(icon)) return [];
  return [`${where}: icon ${JSON.stringify(icon)} isn't one of ${WEATHER_ICONS.join(', ')}; ${instead}.`];
}

function weatherIconNotes(where, weather) {
  if (!isObject(weather) || !isObject(weather.tags)) return [];
  return Object.entries(weather.tags).flatMap(([id, tag]) =>
    isObject(tag) ? weatherIconNote(`${where}, tag "${id}"`, tag.icon, 'the tile shows the cloud') : [],
  );
}

/** Every note above for one pack file. Never throws. */
export function dungeonTurnNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  for (const rules of list(file.rulesSets).filter(isObject)) {
    const where = `rulesSets: "${label(rules, '?')}"`;
    const exploration = isObject(rules.exploration) ? rules.exploration : {};
    for (const [i, action] of list(exploration.playerActions).entries()) {
      if (isObject(action)) notes.push(...chanceNotes(`${where}, player action "${label(action, `#${i + 1}`)}"`, action.chance));
    }
    notes.push(...weatherIconNotes(`${where} weather`, rules.weather));
    for (const mode of list(exploration.modes).filter(isObject)) {
      const at = `${where}, mode "${label(mode, '?')}"`;
      notes.push(...perStepNotes(`${at} movement`, mode.movement), ...weatherIconNotes(`${at} weather`, mode.weather));
    }
  }
  for (const place of list(file.locations).filter(isObject)) {
    for (const [i, hazard] of list(place.hazards).entries()) {
      if (!isObject(hazard)) continue;
      const at = `locations: "${label(place, '?')}", hazard "${isText(hazard.name) ? hazard.name : `#${i + 1}`}"`;
      notes.push(...chanceNotes(at, hazard.chance));
      if (hazard.on !== undefined && !HAZARD_ON.includes(hazard.on)) notes.push(`${at}: on ${JSON.stringify(hazard.on)} isn't one the app knows (${HAZARD_ON.join(', ')}); it reads as no one in particular.`);
      if (hazard.kind !== undefined && !HAZARD_KINDS.includes(hazard.kind)) notes.push(`${at}: kind ${JSON.stringify(hazard.kind)} isn't one the app knows (${HAZARD_KINDS.join(', ')}); the trap shows no kind.`);
    }
  }
  return notes;
}
