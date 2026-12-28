// The pack checker's rules for a town's time, rooms, coins and checks (#2241; docs/specs/town.md, TWN1; 07, Between
// adventures, Settlements and Downtime).
//
// A rules set's `betweenAdventures` section, read here from the pack's own JSON for its shape only (the app's reader is
// src/modules/expedition/betweenAdventures.ts; this file does not import it). Errors (the checker exits 1): the section
// or its `time` that isn't an object; a part with no id or name, or hours that aren't a whole number of 1 or more; part
// hours that don't sum to the day (24); a `startsAt` that isn't an hour from 0 to 23; a way to pay in `lodging.pay` the
// app doesn't know; an entry of `checks` with no id or no name, or two with one id. Notes: parts of which none has the id
// "dawn", or none "dusk" (the app then takes the hour from the daylight); a `coinChanging` that isn't `true` (absent is
// no, ts-58); a check's part naming no part of the section's `time`; a check's `chance` without a `die` or an `on` list;
// an `onlyWhen` that isn't "active"; a check's `onHit` that isn't an object, or its `tableId` naming no table in this
// pack (#1175; it may be in another pack of the stack).
//
// The town's fields elsewhere: a service's `kind`, `sizes` (a list of words) and `fee` (`{ share, unit: "percent" }`, an
// error when it is written another way: the app can't work out the fee); a stored place's `fee` (an amount or a share)
// and `freeAfter`, in the fee or beside it (days, or `{ amount, unit }`); and a map's `key[]` (`mark`, `name`). These
// are notes.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-between-adventures.test.mjs with invented packs.
import { townTradeFindings } from './pack-town-trade.mjs'; // what a town sells, its inns, its full day of rest (#2242)

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry, fallback) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : fallback);
const wholeFrom = (value, least) => Number.isInteger(value) && value >= least;

/** The ways to pay for a room (`lodging.pay`). */
const WAYS_TO_PAY = ['byDay', 'inAdvance', 'afterwards'];
/** A service's kinds (07, st-2); kept beside src/modules/expedition/town.ts SERVICE_KINDS. */
const SERVICE_KINDS = ['buy', 'sell', 'identify', 'store', 'loan', 'change', 'other'];
/** The hours of a day the parts must fill. */
const DAY_HOURS = 24;

/** A list of entries each with an id and a name, its ids unique: errors at `where`. */
function idNameErrors(where, list, errors) {
  if (!Array.isArray(list)) {
    errors.push(`${where} should be a list.`);
    return;
  }
  const seen = new Set();
  list.forEach((entry, i) => {
    if (!isObject(entry)) return errors.push(`${where} ${i + 1} isn't an entry; write { id, name, … }.`);
    const at = `${where} "${label(entry, `#${i + 1}`)}"`;
    if (!isText(entry.id)) errors.push(`${at} has no id.`);
    else if (seen.has(entry.id.trim())) errors.push(`${where} has two entries with the id "${entry.id.trim()}"; each needs its own.`);
    else seen.add(entry.id.trim());
    if (!isText(entry.name)) errors.push(`${at} has no name.`);
  });
}

/** The section's `time`: parts that fill the day, and a start hour. Returns the parts' ids. */
function timeFindings(where, time, errors, notes) {
  if (!isObject(time)) {
    errors.push(`${where}.time should be { parts, startsAt }.`);
    return new Set();
  }
  if (time.startsAt !== undefined && !(wholeFrom(time.startsAt, 0) && time.startsAt < DAY_HOURS)) errors.push(`${where}.time.startsAt should be the hour the first part starts, a whole number from 0 to 23.`);
  if (time.parts === undefined) return new Set();
  idNameErrors(`${where}.time.parts`, time.parts, errors);
  const parts = entriesOf(time, 'parts');
  parts.forEach((part, i) => {
    if (!wholeFrom(part.hours, 1)) errors.push(`${where}.time.parts "${label(part, `#${i + 1}`)}": hours should be a whole number of 1 or more.`);
  });
  const sum = parts.reduce((total, part) => total + part.hours, 0);
  if (parts.length > 0 && parts.every((part) => wholeFrom(part.hours, 1)) && sum !== DAY_HOURS) errors.push(`${where}.time.parts: the parts' hours sum to ${sum}, not the day's ${DAY_HOURS}.`);
  const ids = new Set(parts.filter((part) => isText(part.id)).map((part) => part.id.trim()));
  const missing = ['dawn', 'dusk'].filter((id) => !ids.has(id));
  if (parts.length > 0 && missing.length > 0) notes.push(`${where}.time.parts: no part has the id ${missing.map((id) => `"${id}"`).join(' or ')}; the app takes that hour from the setting's daylight, else 06:00 for dawn and 18:00 for dusk.`);
  return ids;
}

/** One check of the section: its parts, its chance, when it runs, and the table a hit rolls. */
function checkNotes(at, check, partIds, tableIds, notes) {
  for (const part of Array.isArray(check.parts) ? check.parts : []) if (partIds.size > 0 && !partIds.has(part)) notes.push(`${at}: the part "${String(part)}" names no part of the section's time.`);
  if (!isObject(check.chance) || !isText(check.chance.die) || !Array.isArray(check.chance.on)) notes.push(`${at}: chance should be { die, on }, a die and the list of rolls that hit.`);
  if (check.onlyWhen === 'outDay' || check.onlyWhen === 'activeNight') notes.push(`${at}: onlyWhen "${check.onlyWhen}" is a mode's word; here it reads as "active", so write that.`);
  else if (check.onlyWhen !== undefined && check.onlyWhen !== 'active') notes.push(`${at}: onlyWhen should be "active", or left out; the app reads "${String(check.onlyWhen)}" as always.`);
  if (check.onHit !== undefined && !isObject(check.onHit)) notes.push(`${at}: onHit should be { tableId }, the table a hit rolls.`);
  else if (isObject(check.onHit) && isText(check.onHit.tableId) && !tableIds.has(check.onHit.tableId.trim())) notes.push(`${at}: onHit.tableId "${check.onHit.tableId.trim()}" names no table in this pack (fine if another attached pack has it).`);
}

/** One rules set's `betweenAdventures` section. */
function sectionFindings(where, section, tableIds, errors, notes) {
  if (!isObject(section)) return errors.push(`${where} should be an object.`);
  const partIds = section.time === undefined ? new Set() : timeFindings(where, section.time, errors, notes);
  if (section.lodging !== undefined) {
    const pay = isObject(section.lodging) ? section.lodging.pay : undefined;
    if (!Array.isArray(pay)) errors.push(`${where}.lodging should be { pay }, pay a list of ways to pay (${WAYS_TO_PAY.join(', ')}).`);
    else for (const way of pay) if (!WAYS_TO_PAY.includes(way)) errors.push(`${where}.lodging.pay: "${String(way)}" isn't a way to pay the app knows (${WAYS_TO_PAY.join(', ')}).`);
  }
  if (section.coinChanging !== undefined && section.coinChanging !== true) notes.push(`${where}.coinChanging: write true, or leave it out for no changing of coins (ts-58).`);
  if (section.checks === undefined) return;
  idNameErrors(`${where}.checks`, section.checks, errors);
  for (const check of entriesOf(section, 'checks')) checkNotes(`${where}.checks "${label(check, '?')}"`, check, partIds, tableIds, notes);
}

/** Whether a `freeAfter` is a whole number of days, or `{ amount, unit }` with a day, a week or a month. */
const isFreeAfter = (value) => wholeFrom(value, 0) || (isObject(value) && wholeFrom(value.amount, 0) && isText(value.unit) && /^(day|week|month)s?$/i.test(value.unit.trim()));

/** A rules set's services and stored places. */
function serviceFindings(where, rules, errors, notes) {
  for (const service of isObject(rules.settlement) ? entriesOf(rules.settlement, 'services') : []) {
    const at = `${where}.settlement.services "${label(service, '?')}"`;
    if (service.kind !== undefined && !SERVICE_KINDS.includes(service.kind)) notes.push(`${at}: kind "${String(service.kind)}" isn't one the app knows (${SERVICE_KINDS.join(', ')}); it reads as other.`);
    if (service.sizes !== undefined && !(Array.isArray(service.sizes) && service.sizes.every(isText))) notes.push(`${at}: sizes should be a list of settlement sizes, the words a place's settlement.size uses.`);
    const fee = service.fee;
    if (fee !== undefined && (!isObject(fee) || fee.unit !== 'percent' || !Number.isFinite(fee.share) || fee.share < 0)) errors.push(`${at}: fee should be { share, unit: "percent" }, share a number of 0 or more.`);
  }
  for (const place of isObject(rules.downtime) ? entriesOf(rules.downtime, 'storedPlaces') : []) {
    const at = `${where}.downtime.storedPlaces "${label(place, '?')}"`;
    const { freeAfter: inFee, ...sum } = isObject(place.fee) ? place.fee : {};
    const amount = isObject(place.fee) ? sum.share === undefined && Object.values(sum).every(Number.isFinite) : Number.isFinite(place.fee) || isText(place.fee);
    const share = Number.isFinite(sum.share) && sum.share >= 0 && (sum.unit === undefined || sum.unit === 'percent');
    if (place.fee !== undefined && !amount && !share) notes.push(`${at}: fee should be an amount, or { share, unit: "percent" }.`);
    const after = inFee ?? place.freeAfter;
    if (after !== undefined && !isFreeAfter(after)) notes.push(`${at}: freeAfter should be a whole number of days, or { amount, unit }, unit "day", "week" or "month"; the app leaves it out, so the fee never ends.`);
  }
}

/** A map's key (ts-46). */
function keyNotes(file, notes) {
  for (const map of entriesOf(file, 'images').filter((image) => image.type === 'map' && image.key !== undefined)) {
    const at = `images: "${label(map, '?')}"`;
    if (!Array.isArray(map.key)) notes.push(`${at}: key should be a list of { mark, name }.`);
    else
      map.key.forEach((line, i) => {
        const mark = isObject(line) && (isText(line.mark) || Number.isFinite(line.mark));
        if (!mark || !isText(line.name)) notes.push(`${at}: key line ${i + 1} should be { mark, name }; the app leaves it out.`);
      });
  }
}

/** Everything this file says about the town's fields above: `{ errors, notes }`. */
export function betweenAdventuresFindings(file) {
  const errors = [];
  const notes = [];
  if (!isObject(file)) return { errors, notes };
  const tableIds = new Set(entriesOf(file, 'tables').flatMap((t) => (isText(t.id) ? [t.id.trim()] : [])));
  entriesOf(file, 'rulesSets').forEach((rules, i) => {
    const where = `rulesSets: "${label(rules, `#${i + 1}`)}"`;
    if (rules.betweenAdventures !== undefined) sectionFindings(`${where}: betweenAdventures`, rules.betweenAdventures, tableIds, errors, notes);
    serviceFindings(where, rules, errors, notes);
  });
  keyNotes(file, notes);
  townTradeFindings(file, errors, notes);
  return { errors, notes };
}
