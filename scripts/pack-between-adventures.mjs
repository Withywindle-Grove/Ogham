// The pack checker's rules for life between adventures (spec town-settlement, SM1, #1140; rulings ts-1 to ts-60 in
// docs/design/rulings/town-settlement-a-2026-12-11.md, sb-1 to sb-5 in town-settlement-b-2026-12-11.md; 07,
// Settlements and Downtime).
//
// A rules set's `betweenAdventures` section, read here from the pack's own JSON for its shape only (the app's reader is
// src/modules/expedition/betweenAdventures.ts; this file does not import it). Errors (the checker exits 1): the section
// or its `time` that isn't an object; a part with no id or name, or hours that aren't a whole number of 1 or more; part
// hours that don't sum to the day (24); a `block.hours` that isn't a whole number of 1 or more or doesn't divide each
// part; a `startsAt` that isn't an hour from 0 to 23; a way to pay in `lodging.pay` the app doesn't know; an entry of
// `checks`, `procedure` or `actions` with no id or no name, or two with one id; a `book` item `ref` naming no action of
// the section. Notes: a `coinChanging` that isn't `true` (absent is no, ts-58); a check's part naming no part of the
// section's `time`; a check's `chance` without a `die` or an `on` list; a check's `onHit` that isn't an object, or its
// `tableId` naming no table in this pack (#1175; it may be in another pack of the stack); an action's `kind` outside `settlement` and
// `downtime`; an action's `at` that isn't a list of words; a `book` item with neither text nor a `ref`.
//
// The fields SM1 adds elsewhere: a service's `kind` (now with `change`), `sizes` (a list of words) and `fee` (`{ share,
// unit: "percent" }`, an error when it is written another way: the app can't work out the fee); a stored place's `fee`
// (an amount or a share with `freeAfter`) and `rulesRef` (an id of a `book` item or an action, in this file; a note
// when it names neither, as it may sit in another pack of the stack); the `public` mark on a settlement, a place in it
// or a map (only `true`), and a map's `key[]` (`mark`, `name`). These are notes.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-between-adventures.test.mjs with invented packs.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry, fallback) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : fallback);
const wholeFrom = (value, least) => Number.isInteger(value) && value >= least;

/** The ways to pay for a room (SM1, `lodging.pay`; ts-18). */
export const WAYS_TO_PAY = ['byDay', 'inAdvance', 'afterwards'];
/** A service's kinds (07 st-2, and `change`, SM1); kept beside src/modules/expedition/town.ts SERVICE_KINDS. */
export const SERVICE_KINDS = ['buy', 'sell', 'identify', 'store', 'loan', 'change', 'other'];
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

/** The section's `time`: parts that fill the day, a start hour, a block that divides each part. */
function timeFindings(where, time, errors) {
  if (!isObject(time)) return errors.push(`${where}.time should be { parts, startsAt, block }.`);
  const parts = time.parts;
  if (parts !== undefined) {
    idNameErrors(`${where}.time.parts`, parts, errors);
    if (Array.isArray(parts)) {
      const hours = parts.filter(isObject).map((part) => part.hours);
      parts.filter(isObject).forEach((part, i) => {
        if (!wholeFrom(part.hours, 1)) errors.push(`${where}.time.parts "${label(part, `#${i + 1}`)}": hours should be a whole number of 1 or more.`);
      });
      const sum = hours.filter((h) => wholeFrom(h, 1)).reduce((a, b) => a + b, 0);
      if (hours.every((h) => wholeFrom(h, 1)) && sum !== DAY_HOURS) errors.push(`${where}.time.parts: the parts' hours sum to ${sum}, not the day's ${DAY_HOURS}.`);
    }
  }
  if (time.startsAt !== undefined && !(Number.isInteger(time.startsAt) && time.startsAt >= 0 && time.startsAt < DAY_HOURS)) errors.push(`${where}.time.startsAt should be the hour the first part starts, a whole number from 0 to 23.`);
  if (time.block !== undefined) {
    const block = time.block;
    if (!isObject(block) || !wholeFrom(block.hours, 1)) errors.push(`${where}.time.block should be { hours, visits }, its hours a whole number of 1 or more.`);
    else if (Array.isArray(parts)) {
      for (const [i, part] of parts.entries()) {
        if (isObject(part) && wholeFrom(part.hours, 1) && part.hours % block.hours !== 0) errors.push(`${where}.time.parts "${label(part, `#${i + 1}`)}": its ${part.hours} hours don't divide into blocks of ${block.hours}.`);
      }
    }
  }
}

/** One rules set's `betweenAdventures` section. */
function sectionFindings(where, section, tableIds, errors, notes) {
  if (!isObject(section)) return errors.push(`${where} should be an object.`);
  if (section.time !== undefined) timeFindings(where, section.time, errors);
  const partIds = new Set(isObject(section.time) && Array.isArray(section.time.parts) ? section.time.parts.filter((p) => isObject(p) && isText(p.id)).map((p) => p.id.trim()) : []);
  if (section.lodging !== undefined) {
    const pay = isObject(section.lodging) ? section.lodging.pay : undefined;
    if (!Array.isArray(pay)) errors.push(`${where}.lodging should be { pay }, pay a list of ways to pay (${WAYS_TO_PAY.join(', ')}).`);
    else for (const way of pay) if (!WAYS_TO_PAY.includes(way)) errors.push(`${where}.lodging.pay: "${String(way)}" isn't a way to pay the app knows (${WAYS_TO_PAY.join(', ')}).`);
  }
  if (section.coinChanging !== undefined && section.coinChanging !== true) notes.push(`${where}.coinChanging: write true, or leave it out for no changing of coins (ts-58).`);
  if (section.checks !== undefined) {
    idNameErrors(`${where}.checks`, section.checks, errors);
    for (const check of Array.isArray(section.checks) ? section.checks.filter(isObject) : []) {
      const at = `${where}.checks "${label(check, '?')}"`;
      for (const part of Array.isArray(check.parts) ? check.parts : []) if (partIds.size > 0 && !partIds.has(part)) notes.push(`${at}: the part "${String(part)}" names no part of the section's time.`);
      if (!isObject(check.chance) || !isText(check.chance.die) || !Array.isArray(check.chance.on)) notes.push(`${at}: chance should be { die, on }, a die and the list of rolls that hit.`);
      if (check.onHit !== undefined && !isObject(check.onHit)) notes.push(`${at}: onHit should be { tableId }, the table a hit rolls.`);
      else if (isObject(check.onHit) && isText(check.onHit.tableId) && !tableIds.has(check.onHit.tableId.trim())) notes.push(`${at}: onHit.tableId "${check.onHit.tableId.trim()}" names no table in this pack (fine if another attached pack has it).`);
    }
  }
  if (section.procedure !== undefined) idNameErrors(`${where}.procedure`, section.procedure, errors);
  const actions = Array.isArray(section.actions) ? section.actions.filter(isObject) : [];
  if (section.actions !== undefined) {
    idNameErrors(`${where}.actions`, section.actions, errors);
    for (const action of actions) {
      const at = `${where}.actions "${label(action, '?')}"`;
      if (action.kind !== 'settlement' && action.kind !== 'downtime') notes.push(`${at}: kind should be "settlement" or "downtime".`);
      if (action.at !== undefined && !(Array.isArray(action.at) && action.at.every(isText))) notes.push(`${at}: at should be a list of place types.`);
    }
  }
  if (section.book !== undefined) {
    const items = isObject(section.book) ? section.book.items : undefined;
    if (!Array.isArray(items)) errors.push(`${where}.book should be { title, items }, items a list.`);
    else {
      const actionIds = new Set(actions.filter((a) => isText(a.id)).map((a) => a.id.trim()));
      items.forEach((item, i) => {
        if (isObject(item) && isText(item.ref)) {
          if (!actionIds.has(item.ref.trim())) errors.push(`${where}.book item ${i + 1}: its ref "${item.ref.trim()}" names no action of the section.`);
        } else if (!(isObject(item) && (isText(item.text) || Array.isArray(item.text) || isObject(item.text)))) notes.push(`${where}.book item ${i + 1} has neither text nor a ref.`);
      });
    }
  }
}

/** The ids a `rulesRef` may name in this file: each rules set's book items and actions. */
function refIds(file) {
  const ids = new Set();
  for (const rules of entriesOf(file, 'rulesSets')) {
    const section = rules.betweenAdventures;
    if (!isObject(section)) continue;
    for (const action of Array.isArray(section.actions) ? section.actions.filter(isObject) : []) if (isText(action.id)) ids.add(action.id.trim());
    const items = isObject(section.book) && Array.isArray(section.book.items) ? section.book.items.filter(isObject) : [];
    for (const item of items) if (isText(item.id)) ids.add(item.id.trim());
  }
  return ids;
}

/** A rules set's services and stored places (SM1's fields on them). */
function serviceFindings(where, rules, ids, errors, notes) {
  const services = isObject(rules.settlement) && Array.isArray(rules.settlement.services) ? rules.settlement.services.filter(isObject) : [];
  for (const service of services) {
    const at = `${where}.settlement.services "${label(service, '?')}"`;
    if (service.kind !== undefined && !SERVICE_KINDS.includes(service.kind)) notes.push(`${at}: kind "${String(service.kind)}" isn't one the app knows (${SERVICE_KINDS.join(', ')}); it reads as other.`);
    if (service.sizes !== undefined && !(Array.isArray(service.sizes) && service.sizes.every(isText))) notes.push(`${at}: sizes should be a list of settlement sizes, the words a place's settlement.size uses.`);
    if (service.fee !== undefined) {
      const fee = service.fee;
      if (!isObject(fee) || fee.unit !== 'percent' || typeof fee.share !== 'number' || !Number.isFinite(fee.share) || fee.share < 0) errors.push(`${at}: fee should be { share, unit: "percent" }, share a number of 0 or more.`);
    }
  }
  const stored = isObject(rules.downtime) && Array.isArray(rules.downtime.storedPlaces) ? rules.downtime.storedPlaces.filter(isObject) : [];
  for (const place of stored) {
    const at = `${where}.downtime.storedPlaces "${label(place, '?')}"`;
    const fee = place.fee;
    const amount = typeof fee === 'number' || isText(fee) || (isObject(fee) && fee.share === undefined && Object.values(fee).every((n) => typeof n === 'number'));
    const share = isObject(fee) && typeof fee.share === 'number' && fee.share >= 0 && (fee.unit === undefined || fee.unit === 'percent') && (fee.freeAfter === undefined || wholeFrom(fee.freeAfter, 0));
    if (fee !== undefined && !amount && !share) notes.push(`${at}: fee should be an amount, or { share, unit: "percent", freeAfter? }.`);
    if (place.rulesRef !== undefined && !(isText(place.rulesRef) && ids.has(place.rulesRef.trim()))) notes.push(`${at}: rulesRef "${String(place.rulesRef)}" names no book item or action in this pack (it may be in another pack of the stack).`);
  }
}

/** The `public` mark and a map's key (SM1, ts-15, ts-46). */
function markFindings(file, notes) {
  const locations = entriesOf(file, 'locations');
  const towns = new Set(locations.filter((loc) => isObject(loc.settlement) && isText(loc.id)).map((loc) => loc.id));
  for (const loc of locations) {
    if (loc.public === undefined) continue;
    const at = `locations: "${label(loc, '?')}"`;
    if (loc.public !== true) notes.push(`${at}: public should be true, or left out.`);
    else if (!towns.has(loc.id) && !(isText(loc.parentId) && towns.has(loc.parentId))) notes.push(`${at}: public marks a settlement or a place in one; this place is neither, so the mark does nothing.`);
  }
  for (const map of entriesOf(file, 'images').filter((image) => image.type === 'map')) {
    const at = `images: "${label(map, '?')}"`;
    if (map.public !== undefined && map.public !== true) notes.push(`${at}: public should be true, or left out.`);
    if (map.key === undefined) continue;
    if (!Array.isArray(map.key)) notes.push(`${at}: key should be a list of { mark, name }.`);
    else
      map.key.forEach((line, i) => {
        const mark = isObject(line) && (isText(line.mark) || (typeof line.mark === 'number' && Number.isFinite(line.mark)));
        if (!mark || !isText(line.name)) notes.push(`${at}: key line ${i + 1} should be { mark, name }; the app leaves it out.`);
      });
  }
}

/** Everything this file says between adventures: `{ errors, notes }`. */
export function betweenAdventuresFindings(file) {
  const errors = [];
  const notes = [];
  if (!isObject(file)) return { errors, notes };
  const ids = refIds(file);
  const tableIds = new Set(entriesOf(file, 'tables').flatMap((t) => (isText(t.id) ? [t.id.trim()] : [])));
  entriesOf(file, 'rulesSets').forEach((rules, i) => {
    const where = `rulesSets: "${label(rules, `#${i + 1}`)}"`;
    if (rules.betweenAdventures !== undefined) sectionFindings(`${where}: betweenAdventures`, rules.betweenAdventures, tableIds, errors, notes);
    serviceFindings(where, rules, ids, errors, notes);
  });
  markFindings(file, notes);
  return { errors, notes };
}
