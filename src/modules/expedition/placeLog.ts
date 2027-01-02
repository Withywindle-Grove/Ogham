// The expedition module's place lines (LW7, #1522; spec log-words-rest, "LW6 to LW11"): places, their pieces, the
// town's places and pieces, a place's rules and knowledge, a place's map, Move on, ways and doors. Moved word for word
// from core's describeEntry. Each command names its sentence here on its definition (`describe`); the two retired kinds
// no command writes any more (place.show, place.hide) are given by registerExpedition through `registerKind`. The
// helpers only these lines use moved with them.
import type { LogEntry, LogSentence, LogWords } from '../../core/events.ts';
import { METHOD_WORDS, MOVE_ON_WORDS, WAY_LOG_WORDS } from '../../core/moveWords.ts';
import { possessive } from '../../core/nameWords.ts';
import { groupName } from '../../core/partyGroups.ts';
import { timeWords } from '../../core/timeWords.ts';
import { readRuleText, ruleTextParagraphs } from '../library/ruleText.ts';
import { advanceSentence } from './clockLog.ts';
import { ranOutWords } from './ranOutLog.ts';
import { WAY_NAMES, type WayOfExploring } from './wayOfExploring.ts';

/** The entry's main change, and its values before and after (an empty object for none). */
const changeOf = (entry: LogEntry) => ({ main: entry.main, before: entry.main.before ?? {}, after: entry.main.after ?? {} });

/** A place the entry set on arrival (the group_places row a move made), by name. */
export const placeFromEntry = (entry: LogEntry, { names, named }: LogWords): string => {
  const made = entry.events.find((e) => e.targetTable === 'group_places' && e.before === null)?.after;
  return made ? named(names.placeNames ?? new Map(), made.place_id, '') : '';
};

/** Where a group is (M5 step 11): its place's name, from the group's row. */
const groupPlaceName = ({ names, named }: LogWords, id: unknown) => {
  const placeId = typeof id === 'string' ? names.groupPlaces?.get(id) : undefined;
  return named(names.placeNames ?? new Map(), placeId, 'the place');
};

// Places (M5 step 11, DG9): the GM's lines alone (players learn a place on Scene once it's shown).
export const setPlaceSentence: LogSentence = (entry, { by, names, named }) => {
  const made = entry.events.find((e) => e.targetTable === 'group_places' && e.before === null)?.after ?? {};
  const place = named(names.placeNames ?? new Map(), made.place_id, '');
  const group = typeof made.group_number === 'number' && made.group_number !== 1 ? groupName(made.group_number) : 'the party';
  return by(`put ${group} ${place ? `at ${place}` : 'somewhere unnamed'}`);
};

// Move on (December step 4, piece c): the place and the clock in one line. The GM's line names the place, the way
// taken and its turns (the move's record, place_moves, which only the GM receives). A player's device has only the
// clock's part of it: their line says the party moved (ruled by the lead, 2026-11-11), with the place's name only
// when it has been shown to their group (public.party_moves; null until then) and never the way.
export const moveOnSentence: LogSentence = (entry, words) => {
  const { names, by } = words;
  const clock = entry.events.find((e) => e.targetTable === 'campaign_clocks' && e.type === 'place.moveOn');
  const record = entry.events.find((e) => e.targetTable === 'place_moves' && e.before === null)?.after;
  // A crossing (EB7; 69-18 D): the move changed the expedition's method in the same request; the line says which. An
  // expeditions row that kept its method (the row is whole before and after) is no crossing.
  const crossed = entry.events.find((e) => e.targetTable === 'expeditions' && typeof e.after?.mode === 'string' && e.before?.mode !== e.after.mode)?.after?.mode;
  const methodName = typeof crossed === 'string' ? (names.modeNames?.get(crossed) ?? null) : null;
  if (!record) {
    const move = names.partyMoves?.get(clock?.id ?? '');
    // Another group's move (#2692): for this reader only the clock moved on, as with Next turn.
    if (names.partyMoves && !move) return advanceSentence(entry, words);
    const now = typeof crossed === 'string' ? ` ${METHOD_WORDS.playerNow(methodName)}` : '';
    return `${MOVE_ON_WORDS.playerMoved(move?.to ?? null, move?.turns ?? null)}${now}${ranOutWords(entry, words)}`;
  }
  const passed = timeWords(Number(clock?.after?.seconds ?? 0) - Number(clock?.before?.seconds ?? 0));
  const way = typeof record.way_name === 'string' ? record.way_name.trim() : '';
  const now = typeof crossed === 'string' ? ` ${methodName ? METHOD_WORDS.now(methodName) : 'The exploration method changed.'}` : '';
  // A lock's Yes (EB8; 69-11 D): the way left open in the same request; the GM's line alone says so (the row is the GM's).
  const lock = entry.events.find((e) => e.targetTable === 'way_states' && e.before === null)?.after;
  const opened = lock ? ` ${WAY_LOG_WORDS.isOpen(typeof lock.label === 'string' ? lock.label : null)}` : '';
  const group = typeof record.group_number === 'number' && record.group_number !== 1 ? groupName(record.group_number) : null;
  return `${by(MOVE_ON_WORDS.gmMoved(group, placeFromEntry(entry, words), way || null, typeof record.turns === 'number' ? record.turns : null, passed))}${opened}${now}${ranOutWords(entry, words)}`;
};

// A place picked from a pack (M8b slice 0): the GM's line alone; its pieces come unshown with it.
export const fromPackSentence: LogSentence = (entry, { by }) => {
  const made = entry.events.find((e) => e.targetTable === 'places' && e.before === null)?.after ?? changeOf(entry).after;
  const pieces = entry.events.filter((e) => e.targetTable === 'place_pieces' && e.before === null).length;
  return by(`added ${String(made.name ?? 'a place')} from a pack${pieces > 0 ? ` (${pieces === 1 ? '1 piece' : `${pieces} pieces`}, unshown)` : ''}`);
};

// Retired in M5b g2b (gp-6): no command writes these any more; their earlier lines still read as before.
export const showPlaceSentence: LogSentence = (entry, words) => words.by(`showed players ${groupPlaceName(words, entry.main.targetId)}`);
export const hidePlaceSentence: LogSentence = (entry, words) => words.by(`hid ${groupPlaceName(words, entry.main.targetId)} from players`);

// Pieces (M5b g2, B1): the GM's lines alone (Verbose); Hide all is one line.
export const addPieceSentence: LogSentence = (entry, { by, names, named }) => {
  const made = entry.events.find((e) => e.targetTable === 'place_pieces' && e.before === null)?.after ?? changeOf(entry).after;
  return by(`added a piece to ${named(names.placeNames ?? new Map(), made.place_id, 'a place')}: “${String(made.body ?? '')}”`);
};

export const itemTruthSentence: LogSentence = (entry, { by, names, named }) => {
  // B15 (p2p-29): a magic item's piece shown, and the item named wherever it is held, in one request. A reader who
  // can't read the piece (a player after its Undo, say) reads no words of it: only that an item was named.
  const made = entry.events.find((e) => e.targetTable === 'piece_shows');
  const pieceId = made?.after?.piece_id ?? names.pieceShows?.get(String(made?.targetId))?.piece;
  const groupNo = typeof made?.after?.group_number === 'number' ? made.after.group_number : (names.pieceShows?.get(String(made?.targetId))?.group ?? 1);
  const group = groupNo !== 1 ? groupName(groupNo) : 'the party';
  const text = named(names.pieces ?? new Map(), pieceId, '');
  const items = entry.events.filter((e) => e.targetTable === 'inventory_lines').length;
  const itemWords = items === 0 ? '' : items === 1 ? 'an item now carries its name' : `${items} items now carry their name`;
  if (!text) return by(itemWords ? `showed what an item is: ${itemWords}` : 'showed what an item is');
  return by(`showed ${group} “${text}”${itemWords ? `; ${itemWords}` : ''}`);
};

/** Show players, or Hide, one piece (M5b g2): the piece's words and the group. */
export const pieceShowSentence =
  (show: boolean): LogSentence =>
  (entry, { by, names, named }) => {
    const { main } = entry;
    const known = names.pieceShows?.get(String(main.targetId));
    const made = entry.events.find((e) => e.targetTable === 'piece_shows' && e.before === null)?.after;
    const pieceId = known?.piece ?? made?.piece_id;
    const groupNo = known?.group ?? (typeof made?.group_number === 'number' ? made.group_number : 1);
    const group = groupNo !== 1 ? groupName(groupNo) : 'the party';
    const text = named(names.pieces ?? new Map(), pieceId, '');
    const what = text ? `“${text}”` : 'a piece';
    return show ? by(`showed ${group} ${what}`) : by(`hid ${what} from ${group}`);
  };

export const hideAllSentence: LogSentence = (entry, { by, names }) => {
  const count = entry.events.filter((e) => e.targetTable === 'piece_shows').length;
  const first = names.pieceShows?.get(String(entry.main.targetId));
  const group = first && first.group !== 1 ? groupName(first.group) : 'the party';
  return by(`hid ${count === 1 ? '1 piece' : `${count} pieces`} from ${group}`);
};

// After they're added (M5b g2b): an edit says the new words (the old stay in the line's record); a removal names
// the piece; a return visit is one line with the count (its Undo hides them all again).
export const editPieceSentence: LogSentence = (entry, { by, names, named }) => {
  const { main, after } = changeOf(entry);
  const now = named(names.pieces ?? new Map(), main.targetId, '');
  if (typeof after.body === 'string') return by(`changed a piece to “${after.body}”`);
  return by(now ? `changed the kind of “${now}”` : 'changed a piece');
};

export const removePieceSentence: LogSentence = (entry, { by, names, named }) => {
  const text = named(names.pieces ?? new Map(), entry.main.targetId, '');
  return by(text ? `removed a piece: “${text}”` : 'removed a piece');
};

export const backAtSentence: LogSentence = (entry, words) => {
  const shows = entry.events.filter((e) => e.targetTable === 'piece_shows' && e.before === null);
  const first = shows[0]?.after ?? changeOf(entry).after;
  const groupNo = typeof first.group_number === 'number' ? first.group_number : 1;
  const group = groupNo !== 1 ? groupName(groupNo) : 'the party';
  const place = groupPlaceName(words, first.group_place_id);
  return words.by(`is back at ${place} with ${group}, ${shows.length === 1 ? '1 piece' : `${shows.length} pieces`} shown again`);
};

// Safe and Hostile (M5b step 6b, ST2): the GM's line alone; the place's new safety.
export const safetySentence: LogSentence = (entry, { by, names, named }) => {
  const { main, after } = changeOf(entry);
  const id = entry.events.find((e) => e.targetTable === 'places')?.targetId ?? main.targetId;
  const place = named(names.placeNames ?? new Map(), id, 'a place');
  const now = entry.events.find((e) => e.targetTable === 'places')?.after?.safety ?? after.safety;
  return by(now === 'safe' ? `marked ${place} safe` : now === 'hostile' ? `marked ${place} hostile` : `marked ${place} neither safe nor hostile`);
};

/**
 * The town screen (M5b step 6c, ST3): the GM's lines alone; which place in town changed, and how. `field`: Show
 * players (town.showPlace) or Open / Closed (town.openPlace).
 */
export const townPlaceSentence =
  (field: 'shown' | 'open'): LogSentence =>
  (entry, { by, names, named }) => {
    const { main } = entry;
    const change = entry.events.find((e) => e.targetTable === 'places') ?? main;
    const place = named(names.placeNames ?? new Map(), change.targetId, 'a place');
    const was = (change.before?.town ?? {}) as Record<string, { name?: string; shown?: boolean; open?: boolean }>;
    const now = (change.after?.town ?? {}) as Record<string, { name?: string; shown?: boolean; open?: boolean }>;
    const changed = Object.keys(now).filter((k) => (now[k]?.[field] ?? null) !== (was[k]?.[field] ?? (field === 'open' ? true : false)));
    // Hide all on the town's places (piece F): several hidden in one write, one line with the count.
    if (field === 'shown' && changed.length > 1 && changed.every((k) => now[k]?.shown === false)) return by(`hid ${changed.length} places in ${place} from players`);
    const key = changed[0];
    const what = (key && now[key]?.name) || 'a place in town';
    const on = key ? now[key]?.[field] === true : true;
    // The first show in a town players didn't see yet showed the town with it, in the same request: the visit's row
    // (#2098), or in an older line its description's show.
    const withTown = field === 'shown' && entry.events.some((e) => e.targetTable === 'group_places' || e.targetTable === 'piece_shows');
    if (field === 'shown') return by(on ? (withTown ? `showed players ${place} and ${what}` : `showed players ${what} in ${place}`) : `hid ${what} in ${place} from players`);
    return by(on ? `opened ${what} in ${place}` : `closed ${what} in ${place}`);
  };

/** The key's eye of a town's map (#2243): the GM's lines alone. */
export const townKeySentence: LogSentence = (entry, { by, names, named }) => {
  const { main, after } = changeOf(entry);
  const place = named(names.placeNames ?? new Map(), main.targetId, 'a town');
  return by(after.key_shown === true ? `showed players the names in the key of ${place}` : `hid the names in the key of ${place} from players`);
};

/**
 * A piece of a place in town shown or hidden (W4c, ge-1): the GM's lines alone. The piece's words when this line made
 * the show (its first show on the visit); otherwise "a piece of a place in town" (the store's change holds only shown).
 */
export const townPieceSentence =
  (show: boolean): LogSentence =>
  (entry, { by, names, named }) => {
    const made = entry.events.find((e) => e.targetTable === 'town_piece_shows' && e.before === null)?.after;
    const groupNo = typeof made?.group_number === 'number' ? made.group_number : 1;
    const group = groupNo !== 1 ? groupName(groupNo) : 'the party';
    const text = named(names.pieces ?? new Map(), made?.piece_id, '');
    const what = text ? `“${text}”` : 'a piece of a place in town';
    return show ? by(`showed ${group} ${what}`) : by(`hid ${what} from ${group}`);
  };

/**
 * A row of a place's book text shown or hidden (M1 of the Scene build, SB3): the GM's lines alone. The row's words and
 * the group when this line made the record; a change of it holds only what changed (a show after a hide may hold new
 * words, never the group).
 */
export const bookRowSentence =
  (show: boolean): LogSentence =>
  (entry, { by }) => {
    const change = entry.events.find((e) => e.targetTable === 'place_row_shows');
    const after = change?.after ?? {};
    const group = typeof after.group_number !== 'number' || after.group_number === 0 ? 'players' : after.group_number !== 1 ? groupName(after.group_number) : 'the party';
    const words = ruleTextParagraphs(readRuleText(after.words).value).join(' ');
    const what = words ? `“${words.length > 80 ? `${words.slice(0, 79).trimEnd()}…` : words}”` : 'a row of a place’s book text';
    return by(show ? `showed ${group} ${what}` : `hid ${what} from ${group}`);
  };

/**
 * The eye of a row at a place read ahead (#2388): the GM's lines alone. The record holds neither the words nor the
 * place's name, so the line says what the tap did. A shut eye may only have hidden a row of an earlier visit.
 */
export const rowAheadSentence =
  (ready: boolean): LogSentence =>
  (entry, { by }) => {
    const group = entry.events.find((e) => e.targetTable === 'place_rows_ahead')?.after?.group_number;
    const who = typeof group !== 'number' ? 'players' : group !== 1 ? groupName(group) : 'the party';
    return by(ready ? `readied a row of a place’s book text, to show ${who} when they arrive` : 'shut the eye of a row at a place read ahead');
  };

/**
 * A row of a magic item shown or hidden (M2 of the Scene build, SB4): the GM's lines alone. It calls the item what
 * players call it, never its real name, and never quotes the row; a change of the record may not say which item.
 */
export const magicRowSentence =
  (show: boolean): LogSentence =>
  (entry, { by }) => {
    const after = entry.events.find((e) => e.targetTable === 'magic_row_shows')?.after ?? {};
    const item = typeof after.face === 'string' && after.face ? `“${after.face}”` : 'a magic item';
    const row = after.row_id === '' ? 'the real name' : typeof after.row_id === 'string' ? 'a property' : 'a row';
    return by(show ? `showed players ${row} of ${item}` : `hid ${row} of ${item} from players`);
  };

/**
 * A place's rules (December dec-7 piece 3; mc-51, rg-5): the GM's lines alone; the rule and the place by the names the
 * pack gives them (kept on the switch's row). `eye`: placeRule.eye; else placeRule.inForce.
 */
export const placeRuleSentence =
  (eye: boolean): LogSentence =>
  (entry, { by }) => {
    const row = entry.events.find((e) => e.targetTable === 'place_rule_switches')?.after ?? changeOf(entry).after;
    const rule = typeof row.rule_name === 'string' && row.rule_name ? `“${row.rule_name}”` : 'a rule';
    const place = typeof row.place_name === 'string' && row.place_name ? row.place_name : 'a place';
    const on = row.value === true;
    if (eye) return by(on ? `opened ${rule} of ${place} to players` : `closed ${rule} of ${place} to players`);
    return by(on ? `put ${possessive(place)} ${rule} back in force` : `switched off ${possessive(place)} ${rule}: the setting's check applies there`);
  };

/** The Region's two switches (SB8, M4 of the Scene build): the GM's line alone. */
export const regionSwitchSentence: LogSentence = (entry, { by }) => {
  const row = entry.events.find((e) => e.targetTable === 'place_rule_switches')?.after ?? changeOf(entry).after;
  const place = typeof row.place_name === 'string' && row.place_name ? row.place_name : 'a place';
  return by(`turned ${row.which === 'resting' ? 'resting' : 'encounters'} ${row.value === true ? 'on' : 'off'} for ${place}`);
};

/**
 * The GM's way of exploring for a place (scn-12, M4 of the Scene build): the GM's line alone. Where the place had that way
 * already and only the expedition's method changed with it (from Point to point, #2296), the method is what it says.
 */
export const chooseWaySentence: LogSentence = (entry, { by, names, named }) => {
  const row = entry.events.find((e) => e.targetTable === 'exploration_choices')?.after ?? changeOf(entry).after;
  const mode = entry.events.find((e) => e.targetTable === 'expeditions')?.after?.mode;
  if (typeof mode === 'string' && !entry.events.some((e) => e.targetTable === 'exploration_choices')) return by(METHOD_WORDS.gmChanged(names.modeNames?.get(mode) ?? null));
  const place = named(names.placeNames ?? new Map(), row.place_id, 'a place');
  return by(typeof row.way === 'string' ? `set the way of exploring ${place} to ${WAY_NAMES[row.way as WayOfExploring] ?? row.way}` : `set the way of exploring ${place} back to the book's`);
};

/** exploration.outdoors (#2432). */
export const markOutdoorsSentence: LogSentence = (entry, { by, names, named }) => {
  const row = entry.events.find((e) => e.targetTable === 'exploration_choices')?.after ?? changeOf(entry).after;
  const place = named(names.placeNames ?? new Map(), row.place_id, 'a place');
  return by(typeof row.outdoors === 'boolean' ? `marked ${place} as ${row.outdoors ? 'outdoors' : 'indoors'}` : `took the mark outdoors or indoors off ${place}`);
};

// A section of a place's Knowledge shared, or taken back (P4, p4s-2): the GM's line alone; the section's heading and the
// place by the pack's words (kept on the share's row).
const knowledgeWords = (entry: Parameters<LogSentence>[0], whom: (row: Record<string, unknown>) => string): string => {
  const row = entry.events.find((e) => e.targetTable === 'knowledge_shares')?.after ?? changeOf(entry).after;
  const heading = typeof row.heading === 'string' && row.heading.trim() ? `“${row.heading.trim()}”` : 'a section';
  const place = typeof row.place_name === 'string' && row.place_name ? row.place_name : 'a place';
  return row.shared === true ? `shared ${heading} of ${possessive(place)} knowledge with ${whom(row)}` : `took back ${heading} of ${possessive(place)} knowledge from ${whom(row)}`;
};

/** placeKnowledge.share: it reaches every player of the campaign, with the party or not (Francis, 2026-12-23). */
export const knowledgeSentence: LogSentence = (entry, { by }) => by(knowledgeWords(entry, () => 'the players'));

/** placeKnowledge.eye, retired by #1924: a share went to one group, and its lines still say to which. */
export const groupKnowledgeSentence: LogSentence = (entry, { by }) =>
  by(knowledgeWords(entry, (row) => (typeof row.group_number === 'number' && row.group_number !== 1 ? groupName(row.group_number) : 'the party')));

export const editPlaceSentence: LogSentence = (entry, { by, names, named }) => {
  const id = entry.events.find((e) => e.targetTable === 'places' || e.targetTable === 'place_notes')?.targetId;
  return by(`wrote about ${named(names.placeNames ?? new Map(), id, 'a place')}`);
};

// A place's map (dec-7 5m-2): the campaign's copy tied to the place, or taken off it. The GM's line alone.
export const setMapSentence: LogSentence = (entry, { by, names, named }) => {
  const id = entry.events.find((e) => e.targetTable === 'places')?.targetId;
  const place = named(names.placeNames ?? new Map(), id, 'a place');
  return by(changeOf(entry).after.map_asset_id ? `added a map to ${place} (hidden)` : `took the map off ${place}`);
};

// A map's eye (dec-7 5m-3): the campaign's copy shared with the players, or taken back. The GM's line alone.
export const shareMapSentence: LogSentence = (entry, { by }) =>
  by(changeOf(entry).after.visibility === 'all' ? 'shared a map with the players' : 'took a map back from the players');

// Open the way (EB8, elb-7 A; 69-12 C): the GM's line alone, by where the way leads.
export const openWaySentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  return by(WAY_LOG_WORDS.gmOpened(typeof after.label === 'string' ? after.label : null));
};

// The dungeon turn (DT-A, #944): the GM's hidden way and door (the GM's lines alone). The words of the screens' own
// tickets may refine these.
export const revealWaySentence: LogSentence = (entry, { by }) => {
  const { before, after } = changeOf(entry);
  const label = typeof after.label === 'string' && after.label ? after.label : typeof before.label === 'string' && before.label ? before.label : null;
  const way = label ? `the way to ${label}` : 'a hidden way';
  return by(after.shown === false ? `hid ${way} from players again` : `showed players ${way}`);
};

export const doorSentence: LogSentence = (entry, { by }) => {
  const { after } = changeOf(entry);
  // A later change logs only what changed: the door's name is on its first line, else "a door".
  const label = typeof after.label === 'string' && after.label ? after.label : 'a door';
  return by(`set ${label} to ${String(after.state ?? 'a new state')}`);
};
