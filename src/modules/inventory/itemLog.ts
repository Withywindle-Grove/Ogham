// The inventory module's item lines (LW8, #1523; spec log-words-rest, "LW6 to LW11"): adds, drops, uses, a weapon's
// mode, counts, equipping, pins, charges, the load's tier, gifts, approvals, reveals and tells, a look edit, moves and
// takes from the stash, emptying a container and the Carrying treasure switch. Moved word for word from core's
// describeEntry. Each command names its sentence here on its definition (`describe`); the two kinds no command is
// named for (load.tier, inventory.showAll) are given by registerInventory through `registerKind`. The helpers only
// these lines use moved with them. An Undo's line stays core's (event.undo).
import { APP_HELD_ID, APP_HELD_NAME, APP_THROWN_ID, APP_THROWN_NAME } from '../../core/appGrip.ts';
import { aUnit, chargeUnitOf, countOf } from '../../core/chargeUnit.ts';
import type { LogEntry, LogEvent, LogSentence, LogWords } from '../../core/events.ts';
import { possessive, withThe } from '../../core/nameWords.ts';
import { oneUpVerb, usedWords } from '../../core/useWords.ts';
import { plainLinks } from '../library/linkMarks.ts';

/** The entry's main change, and its values before and after (an empty object for none). */
const changeOf = (entry: LogEntry) => ({ main: entry.main, before: entry.main.before ?? {}, after: entry.main.after ?? {} });

// Where a line was or is: "Wren's pack", or "the Party stash".
const packOf = ({ carrier }: LogWords, row: Record<string, unknown>) => (row.location_id ? carrier(row) : `${possessive(carrier(row))} pack`);

// The lines a put-on took out of hand in the same request (fx3-11, sc-4): "; Boat hook put away", else nothing.
const putAwayWords = (entry: LogEntry, { item, listWords }: LogWords) => {
  const away = entry.events.filter((e) => e !== entry.main && e.targetTable === 'inventory_lines' && e.before?.equipped === true && e.after?.equipped === false);
  return away.length === 0 ? '' : `; ${listWords(away.map((e) => item(e.after ?? {}, e.targetId)))} put away`;
};

/**
 * How a thing that joined a stack was got (Q2): public.join_added_line writes it on the add's own line as its reason,
 * `{"join":{"howGot":"bought","cost":"6 cp","note":"…"}}`; null when the line carries none.
 */
function joinOf(e: LogEvent): { howGot: string; cost: string; note: string } | null {
  if (!e.reason?.startsWith('{')) return null;
  try {
    const join = (JSON.parse(e.reason) as { join?: Record<string, unknown> }).join;
    if (!join || typeof join !== 'object') return null;
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    return { howGot: text(join.howGot) || 'found', cost: text(join.cost), note: text(join.note) };
  } catch {
    return null; // Not a join's reason.
  }
}

/** A weapon mode's name from an item's `weapon.modes` (07, G-211); null when the item doesn't list it (never the id). */
function modeNameOf(details: Record<string, unknown>, id: string): string | null {
  const weapon = details.weapon && typeof details.weapon === 'object' ? (details.weapon as Record<string, unknown>) : {};
  const modes = weapon.modes && typeof weapon.modes === 'object' ? (weapon.modes as Record<string, unknown>) : {};
  const found = (Array.isArray(modes.list) ? modes.list : []).find((m): m is Record<string, unknown> => !!m && typeof m === 'object' && (m as Record<string, unknown>).id === id);
  if (typeof found?.name === 'string' && found.name.trim()) return found.name.trim();
  // The grips the app adds (#1174) are in no pack's list.
  return id === APP_THROWN_ID ? APP_THROWN_NAME : id === APP_HELD_ID ? APP_HELD_NAME : null;
}

// K22b: the words of a told fact (pictures 6 of K22h and 4 of K22c). A tell changes one line; the facts it told are the
// revealed fields it added, read beside the line's details as they stood after it.
const isObj = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const signedWords = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** A bonus as the line now carries it: the setting's own words, else the magic bonus, else its first bonus against a foe. */
function bonusPhrase(details: Record<string, unknown>): { gives: string } | { bare: string } | null {
  if (typeof details.bonus === 'string' && details.bonus.trim()) return { gives: details.bonus.trim() };
  for (const block of ['weapon', 'armour']) {
    const part = details[block];
    if (isObj(part) && typeof part.magicBonus === 'number') return { bare: signedWords(part.magicBonus) };
  }
  for (const block of ['weapon', 'armour']) {
    const part = details[block];
    const vs = isObj(part) && Array.isArray(part.bonusVs) ? part.bonusVs.find(isObj) : undefined;
    const n = vs ? (typeof vs.bonus === 'number' ? vs.bonus : typeof vs.damage === 'number' ? vs.damage : null) : null;
    if (vs && typeof vs.against === 'string' && n !== null) return { bare: `${signedWords(n)} against ${vs.against}` };
  }
  return null;
}

/** The powers (or, with `abilities`, the abilities with uses: RC-10, #988) a line carries now that it didn't before, by name. */
function newPowers(before: Record<string, unknown>, after: Record<string, unknown>, field: 'properties' | 'abilities' = 'properties'): string[] {
  // By their plain words (#2157): a line from before may hold a link mark where it now holds the mark's label.
  const words = (p: unknown) => plainLinks(JSON.stringify(p));
  const had = new Set((Array.isArray(before[field]) ? before[field] : []).map(words));
  return (Array.isArray(after[field]) ? after[field] : [])
    .filter((p) => !had.has(words(p)))
    .map((p) => (isObj(p) && typeof p.name === 'string' ? p.name : typeof p === 'string' ? p : ''))
    .filter(Boolean);
}

/** One told fact as the end of "the Bronze ring …" ("is cursed", "gives +1 to saves", "’s Maker’s mark: …"). */
function factPhrase(fact: string, details: Record<string, unknown>, beforeDetails: Record<string, unknown>, charges: unknown): string {
  if (fact === 'magic') return ' is magic';
  if (fact === 'cursed') return ' is cursed';
  if (fact === 'bonus') {
    const bonus = bonusPhrase(details);
    return bonus === null ? ' has a bonus' : 'gives' in bonus ? ` gives ${bonus.gives}` : ` has a bonus of ${bonus.bare}`;
  }
  if (fact.startsWith('power:') || fact.startsWith('ability:')) {
    const power = newPowers(beforeDetails, details, fact.startsWith('ability:') ? 'abilities' : 'properties')[0];
    return power ? ` has a power: ${power}` : ' has a power';
  }
  // In the unit the line's copy names ("has 2 portions left"; G-233).
  const unit = chargeUnitOf(details);
  if (fact === 'charges') return typeof charges === 'number' ? ` has ${countOf(charges, unit)} left` : `’s ${unit.many}`;
  if (fact.startsWith('fields.')) {
    const label = fact.slice(7);
    const value = isObj(details.fields) ? details.fields[label] : undefined;
    return typeof value === 'string' || typeof value === 'number' ? `’s ${label}: ${String(value)}` : `’s ${label}`;
  }
  return '';
}

export const addItemSentence: LogSentence = (entry, words) => {
  const { main, before, after } = changeOf(entry);
  const { by, names, item, counted, carrier, isJoin } = words;
  // Joined a same-name stack (Q2, sw-1): the count added, to the stack's carrier, said as any add; how it was got,
  // its price and the GM's note are kept on this line's reason (public.join_added_line), never on the stack.
  const joined = isJoin(main.type, main);
  const kept = joined ? joinOf(main) : null;
  const added: Record<string, unknown> = joined
    ? { ...((typeof main.targetId === 'string' ? names.itemPlaces?.get(main.targetId) : undefined) ?? {}), how_got: kept?.howGot ?? 'found', cost: kept?.cost ?? '', notes: kept?.note ?? '', approval: 'approved' }
    : after;
  const what = counted(item(), joined ? Number(after.qty) - Number(before.qty) : after.qty);
  if (added.how_got === 'bought') {
    const cost = String(added.cost ?? '').trim();
    return by(`bought ${what} for ${carrier(added)}${cost ? ` (${cost})` : ''}`);
  }
  // Given by the GM (2026-10-23), with the GM's note; a player's other choice is No cost.
  if (added.how_got === 'given') {
    const note = String(added.notes ?? '').trim();
    return by(`gave ${carrier(added)} ${what}${note ? `: ${note}` : ''}`);
  }
  return added.approval === 'pending'
    ? by(`made ${what} for ${carrier(added)}, waiting for the GM`)
    : by(`added ${what} to ${carrier(added)} (no cost)`);
};

export const removeItemSentence: LogSentence = (entry, words) => {
  const { main, before, after } = changeOf(entry);
  const { by, item, counted } = words;
  return main.after === null
    ? by(`dropped ${counted(item(before), before.qty)} from ${packOf(words, before)}`)
    : by(`dropped ${Number(before.qty) - Number(after.qty)} of ${item()} (${String(after.qty)} left)`);
};

// Use one up (Design on #552): what happened, by the item's kind, never "dropped" for a drink.
export const useItemSentence: LogSentence = (entry, { by, names, item }) => {
  const { main, before, after } = changeOf(entry);
  // The last one: the log's copy of the line has its kind. A count down: the line as it is now (names.itemKinds),
  // or, once it's gone, the log's last copy of it (itemLinesWithGone; the #552 look-back).
  const known = typeof main.targetId === 'string' ? names.itemKinds?.get(main.targetId) : undefined;
  const details = (before.item_data && typeof before.item_data === 'object' ? before.item_data : (known?.details ?? {})) as Record<string, unknown>;
  const category = String(before.category ?? known?.category ?? '');
  const verb = oneUpVerb({ category, details, stack: Number(before.stack ?? known?.stack ?? 1), qty: Number(before.qty ?? 1) }) ?? 'Use';
  // The mode's last one (ah-3; Design on #569, round 3): a fresh weapon's spent mode was kept in the same request.
  const kept = entry.events.find((e) => e !== main && e.targetTable === 'inventory_lines' && e.after && 'mode_id' in e.after);
  const said = by(usedWords(verb, item(before.name ? before : after), details, main.after === null ? 0 : Number(after.qty)));
  return kept ? `${said} ${item(kept.after ?? {}, kept.targetId)}: nothing chosen.` : said;
};

// A weapon's mode chosen (ah-3; Design on #569: "Short bow: silver arrows"), by the mode's name in the pack.
export const setModeSentence: LogSentence = (entry, { by, names, item }) => {
  const { main, after } = changeOf(entry);
  const known = typeof main.targetId === 'string' ? names.itemKinds?.get(main.targetId) : undefined;
  const data = (after.item_data && typeof after.item_data === 'object' ? after.item_data : (known?.details ?? {})) as Record<string, unknown>;
  const id = after.mode_id;
  if (typeof id !== 'string') return by(`chose ${item()}: nothing`);
  // Never the bare id (Design, 2026-11-10): a mode the line's copy doesn't name (one from the pack entry only).
  const modeName = modeNameOf(data, id);
  return modeName ? by(`chose ${item()}: ${modeName.toLowerCase()}`) : by(`changed how ${item()} is used`);
};

export const setQtySentence: LogSentence = (entry, { by, item }) => {
  const { before, after } = changeOf(entry);
  return by(`set ${item()} to ${String(after.qty)} (was ${String(before.qty)})`);
};

// A weapon put in hand names what it put away (sc-4): the request's other lines taken out of hand.
export const equipSentence: LogSentence = (entry, words) => {
  const { after } = changeOf(entry);
  return after.equipped ? words.by(`equipped ${words.item()}${putAwayWords(entry, words)}`) : words.by(`took off ${words.item()}`);
};

export const equipAnywaySentence: LogSentence = (entry, words) => words.by(`equipped ${words.item()} despite a warning${putAwayWords(entry, words)}`);

export const setBaseArmourSentence: LogSentence = (entry, { by, item }) => {
  const { before, after } = changeOf(entry);
  // bq3-8 (ruled 2026-11-04): a base the wearer's class can't wear takes the armour off in the same change.
  return before.equipped === true && after.equipped === false
    ? `${by(`picked the base armour for ${item()}`)} It came off and is carried: the class can't wear that base.`
    : by(`picked the base armour for ${item()}`);
};

export const ruleSkippedSentence: LogSentence = (entry) => `A rule couldn’t be checked: ${String(changeOf(entry).after.hook ?? 'a rule')}.`;

export const pinSentence: LogSentence = (entry, { by, item }) =>
  changeOf(entry).after.pinned ? by(`pinned ${item()} to At hand`) : by(`unpinned ${item()} from At hand`);

export const atHandSentence: LogSentence = (entry, { by, item }) =>
  changeOf(entry).after.at_hand_hidden ? by(`hid ${item()} from At hand`) : by(`showed ${item()} in At hand again`);

export const setChargesSentence: LogSentence = (entry, { by, names, item }) => {
  const { main, after } = changeOf(entry);
  // The roll behind it, when there was one: "2d10 → 13".
  const roll = (row: Record<string, unknown>) => (typeof row.last_roll === 'string' && row.last_roll ? `: ${row.last_roll}` : '');
  const secret = entry.events.find((e) => e.targetTable === 'inventory_line_secrets' && e.after);
  // The count's unit, as the reader's copy of the line names it ("set the portions of Rum bottle to 3"; G-233).
  const units = chargeUnitOf(names.itemKinds?.get(String(secret?.targetId ?? main.targetId))?.details).many;
  if (secret?.after) return by(`set the hidden ${units} of ${item({}, secret.targetId)} to ${String(secret.after.charges_total)}${roll(secret.after)}`);
  return 'charges_left' in after ? by(`set the ${units} of ${item()} to ${String(after.charges_left)}${roll(after)}`) : by(`set the ${units} of ${item()}`);
};

export const useChargeSentence: LogSentence = (entry, { by, names, item }) => {
  const { main, after } = changeOf(entry);
  const left = 'charges_left' in after ? ` (${String(after.charges_left)} left)` : '';
  // "used a portion of Rum bottle" (G-233): the unit the reader's copy of the line names, else "a charge".
  const unit = chargeUnitOf(names.itemKinds?.get(String(main.targetId))?.details);
  // Used with none left: nothing happens, and now the holder knows (ruled 2026-10-24).
  if (after.spent_shown === true) return `${by(`used ${item()}`)} Nothing happens: it seems spent.`;
  const spent = entry.events.some((e) => e.targetTable === 'inventory_line_secrets' && e.after?.spent === true) ? ` No ${unit.many} left.` : '';
  return `${by(`used ${aUnit(unit.one)} of ${item()}${left}`)}${spent}`;
};

export const rechargeSentence: LogSentence = (entry, { by, item }) => {
  const changed = entry.events.find((e) => e.after && typeof e.after.last_roll === 'string');
  return by(`recharged ${item({}, changed?.targetId ?? entry.main.targetId)}${changed?.after ? `: ${String(changed.after.last_roll)}` : ''}`);
};

export const revealSpentSentence: LogSentence = (_entry, { by, item }) => by(`showed that ${item()} is spent`);

export const revealChargesSentence: LogSentence = (entry, { by, names, item }) => {
  const { main, after } = changeOf(entry);
  return by(`showed how many ${chargeUnitOf(names.itemKinds?.get(String(main.targetId))?.details).many} ${item()} has left (${String(after.charges_left ?? '?')})`);
};

export const loadTierSentence: LogSentence = (entry, { character }) => `${character()} is now ${String(changeOf(entry).after.tier ?? '')}.`;

export const giveAwaySentence: LogSentence = (entry, { by, item, counted }) => {
  const { before } = changeOf(entry);
  const gone = entry.events.find((e) => e.after === null && e.before);
  const row = gone?.before ?? before;
  return by(`gave ${counted(item(row, gone?.targetId), row.qty)} to ${String(row.given_to ?? 'someone outside the party')}`);
};

export const approveSentence: LogSentence = (_entry, { by, item }) => by(`approved ${item()}`);

export const declineSentence: LogSentence = (entry, { by, item }) => by(`declined ${item(changeOf(entry).before)}`);

export const showAllSentence: LogSentence = (_entry, { by }) => by('changed who sees every item in Add item');

export const revealSentence: LogSentence = (_entry, { by, item }) => by(`revealed more about ${item()}`);

export const tellSentence: LogSentence = (entry, { by, names, named, item, listWords, factsBetween }) => {
  const { main, before, after } = changeOf(entry);
  // K22b (K22h picture 6): the GM's "You told Wren the Bronze ring is cursed.", the players' "Wren learned the
  // Bronze ring is cursed." (the holder and the party read it, k22-9); the true name's, every player's (sw-8).
  const facts = factsBetween(after.revealed_fields, before.revealed_fields);
  const real = facts.filter((f) => f !== 'magic');
  const said = real.length > 0 ? real : facts;
  const details = isObj(after.item_data) ? after.item_data : {};
  const beforeDetails = isObj(before.item_data) ? before.item_data : {};
  const place = names.itemPlaces?.get(String(main.targetId));
  const inStash = typeof place?.location_id === 'string';
  const holder = inStash ? 'the party' : named(names.characters, place?.actor_id, 'someone');
  const Holder = inStash ? 'The party' : holder;
  // The name it went by before this tell (the face), and the one it has after (the true name, when told).
  const was = String(before.name ?? '') || item();
  const now = String(after.name ?? '') || item();
  const gmReads = names.gms?.has(names.me) === true;
  if (said.length > 1) {
    if (gmReads) return by(`told ${holder} everything about ${withThe(now)}`);
    const traits = listWords(['magic', 'cursed'].filter((f) => facts.includes(f)));
    const bonus = facts.includes('bonus') ? bonusPhrase(details) : null;
    const parts = [
      facts.includes('name') ? withThe(now) : '',
      facts.includes('magic') || facts.includes('cursed') ? traits : '',
      bonus ? ('gives' in bonus ? bonus.gives : bonus.bare) : '',
      ...newPowers(beforeDetails, details),
    ].filter(Boolean);
    return `${Holder} learned what ${withThe(was)} is: ${parts.join(', ')}.`;
  }
  const fact = said[0] ?? 'magic';
  if (fact === 'name') {
    return gmReads ? by(`showed the players ${possessive(withThe(was))} true name: ${now}`) : `${Holder} learned ${possessive(withThe(was))} true name: ${now}.`;
  }
  const phrase = factPhrase(fact, details, beforeDetails, after.charges_left);
  return gmReads ? by(`told ${holder} ${withThe(was)}${phrase}`) : `${Holder} learned ${withThe(was)}${phrase}.`;
};

export const editLookSentence: LogSentence = (entry, { by, names, named, item }) => {
  const { main, before } = changeOf(entry);
  // K22c picture 4: the GM's alone (pick 3; the database keeps the line from players).
  const place = names.itemPlaces?.get(String(main.targetId));
  const was = String(before.name ?? '') || item();
  const whose = typeof place?.location_id === 'string' ? `the party’s ${was}` : `${named(names.characters, place?.actor_id, 'someone')}’s ${was}`;
  return by(`changed what players see of ${whose}`);
};

export const moveItemSentence: LogSentence = (entry, { by, gm, names, named, item, counted, pieces, carrier, isJoin }) => {
  const { main, before, after } = changeOf(entry);
  // Joined a same-name stack where it landed (Q2, sw-6, sw-9): the count moved, said as any move of it is.
  const join = entry.events.find((e) => isJoin(main.type, e));
  if (join?.after && join.before) {
    const placeOf = (id: unknown) => (typeof id === 'string' ? names.itemPlaces?.get(id) : undefined) ?? {};
    const into: Record<string, unknown> = placeOf(join.targetId);
    // Where it came from: the merged line's copy, or the stack it was counted off.
    const gone = entry.events.find((e) => e.after === null && e.before);
    const countedOff = entry.events.find((e) => e !== join && e.before && e.after && 'qty' in e.after);
    const from: Record<string, unknown> = gone?.before ?? placeOf(countedOff?.targetId);
    const moved = Number(join.after.qty) - Number(join.before.qty);
    const known = typeof join.targetId === 'string' ? names.itemKinds?.get(join.targetId) : undefined;
    const name = counted(item({}, join.targetId), moved);
    const fromStash = typeof from.location_id === 'string' && !!names.stashIds?.has(from.location_id) && typeof into.actor_id === 'string';
    if (fromStash) {
      const taker = main.actorUserId !== null && names.gms?.has(main.actorUserId) ? gm : named(names.characters, into.actor_id, 'a character');
      return `${taker} took ${pieces(item({}, join.targetId), known?.details, moved)} from the party stash.`;
    }
    if (into.actor_id !== from.actor_id || into.location_id !== from.location_id) return by(`moved ${name} to ${carrier(into)}`);
    if (into.container_line_id) return by(`put ${name} in ${named(names.items, into.container_line_id, 'a container')}`);
    return by(`took ${name} out of ${named(names.items, from.container_line_id, 'a container')}`);
  }
  // Part of a stack moves as a new line (made, then handed over); a whole line just changes carrier.
  const made = entry.events.find((e) => e.before === null && e.after);
  const handed = entry.events.find((e) => e.after && ('actor_id' in e.after || 'location_id' in e.after) && e.before !== null);
  const name = made?.after ? counted(item(made.after), made.after.qty) : item(after, handed?.targetId ?? main.targetId);
  // Take (K28, pk-3): a move out of the party stash itself (its kind, never another place) onto a character. A
  // player's reads as the character's: "Wren took 2 torches from the party stash." (pu-7's voice: characters' names,
  // never players'); the GM's as "Your GM took 2 torches from the party stash." (the lead, 2026-11-14), and on the
  // GM's own log "You took …" (sitting C of loop 4, ⚑ 12).
  const fromStash = typeof handed?.before?.location_id === 'string' && !!names.stashIds?.has(handed.before.location_id) && typeof handed.after?.actor_id === 'string';
  if (handed?.after && fromStash) {
    // A part of a stack: the split-off line's own count. A whole line: the move logs only its change of carrier, so
    // its count is the line's as the log's names read it now (right until the line changes again; the status file).
    const known = typeof handed.targetId === 'string' ? names.itemKinds?.get(handed.targetId) : undefined;
    const what = made?.after ? pieces(item(made.after), made.after.item_data, made.after.qty) : known?.qty !== undefined ? pieces(item(after, handed.targetId), known.details, known.qty) : item(after, handed.targetId);
    const taker = main.actorUserId !== null && names.gms?.has(main.actorUserId) ? gm : named(names.characters, handed.after.actor_id, 'a character');
    return `${taker} took ${what} from the party stash.`;
  }
  if (handed?.after) return by(`moved ${name} to ${carrier(handed.after)}`);
  if (after.container_line_id) return by(`put ${name} in ${named(names.items, after.container_line_id, 'a container')}`);
  return by(`took ${name} out of ${named(names.items, before.container_line_id, 'a container')}`);
};

export const emptySentence: LogSentence = (entry, { by, names, named, carrier }) => {
  // One change for everything that was inside (ruled 2026-10-24): where it went, and how many.
  const moved = entry.events.filter((e) => e.targetTable === 'inventory_lines');
  const first = moved[0];
  const bag = named(names.items, String(first?.before?.container_line_id ?? ''), 'a container');
  const n = moved.length === 1 ? '1 item' : `${moved.length} items`;
  if (!first?.after) return by(`emptied ${bag} and dropped what was in it (${n})`);
  if ('actor_id' in first.after || 'location_id' in first.after) return by(`emptied ${bag} into ${carrier(first.after)} (${n})`);
  return by(`emptied ${bag} (${n} now carried)`);
};

// Carrying treasure (area 3 order 12, eq-3): the GM's switch for one character, or back to following the pack.
export const carryingTreasureSentence: LogSentence = (entry, { by, character }) => {
  const now = changeOf(entry).after.carrying_treasure;
  const word = now === true ? 'on' : now === false ? 'off' : 'back to following the pack';
  return by(`switched Carrying treasure ${word} for ${character()}`);
};
