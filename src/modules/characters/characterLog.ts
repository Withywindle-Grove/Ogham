// The characters module's log lines (LW9, #1524; spec log-words-rest, "LW6 to LW11"): characters, their sheets, the
// GM's fields and creation. Moved word for word from core's describeEntry, with the one value only these lines use
// (the review note's "Allowed: "). Who did it, the character's name, a party's, a field's, and the words for a
// character's changed columns are LogWords'.
import type { LogEntry, LogNames, LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';
import { castOn } from '../expedition/castLog.ts';
import { readSource, sameSource } from './hpParts.ts';
import type { PinKind } from './playState.ts';

/** The review note an approval writes when it allowed exceptions (final drafts D): "Allowed: Croak and Starting coin". */
export const ALLOWED_PREFIX = 'Allowed: ';

// Finds seen: the character's own line, by name (never the player's).
export const seenFindsSentence: LogSentence = ({ main }, { names, named }) =>
  `${named(names.characters, main.after?.actor_id ?? main.before?.actor_id, 'A character')} saw the new finds.`;

// Sheet changes (plan m5b-sheet-revised B): a player asks the GM for a score or Max HP; the GM approves or refuses.
// The lines are the player's own, the GM reads every one.
export const sheetChangeSentence: LogSentence = (entry, { names, named, by }) => {
  const { main } = entry;
  const event = entry.events.filter((e) => e.targetTable === 'sheet_changes').find((e) => main.type !== 'sheet.requestChange' || e.after?.status === 'waiting');
  // An answer logs only the columns it changed: the request's own words come from its row (names.sheetChanges).
  const known = event?.targetId ? names.sheetChanges?.get(event.targetId) : undefined;
  const row: Record<string, unknown> = { ...(known ? { actor_id: known.actorId, label: known.label, to_value: known.to } : {}), ...(event?.after ?? main.after ?? {}) };
  const whose = possessive(named(names.characters, row.actor_id, 'a character'));
  const what = `${String(row.label ?? 'a figure')}`;
  if (main.type === 'sheet.requestChange') return by(`asked the GM to change ${whose} ${what} from ${row.from_value ?? 'nothing'} to ${String(row.to_value ?? '')}`);
  if (main.type === 'sheet.takeBackChange') return by(`took back the change to ${whose} ${what}`);
  if (main.type === 'sheet.approveChange') return by(`approved ${whose} ${what} ${String(row.to_value ?? '')}`);
  return by(`refused ${whose} ${what} ${String(row.to_value ?? '')}${typeof row.reason === 'string' && row.reason ? `: “${row.reason}”` : ''}`);
};

export const setHpSentence: LogSentence = ({ main }, { by, character }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  // The log keeps only what changed: a blow the bonus hit points took whole changes no HP (pp-32).
  const hp = 'hp_current' in after ? `HP to ${String(after.hp_current)} (was ${before.hp_current === null || before.hp_current === undefined ? 'full' : String(before.hp_current)})` : '';
  const bonus = 'bonus_hp' in after ? `temporary HP to ${String(after.bonus_hp ?? 0)} (was ${String(before.bonus_hp ?? 0)})` : '';
  // The split (page 66, R7): when the bonus took a blow, the line ends with what each took, as the toast's second line.
  const fromBonus = Number(before.bonus_hp ?? 0) - Number(after.bonus_hp ?? 0);
  const fromHp = 'hp_current' in after && typeof before.hp_current === 'number' && typeof after.hp_current === 'number' ? before.hp_current - after.hp_current : 0;
  const split = 'bonus_hp' in after && fromBonus > 0 && fromHp >= 0 ? `: ${fromBonus} from temporary HP, ${fromHp} from HP` : '';
  return by(`set ${possessive(character())} ${[hp, bonus].filter(Boolean).join(' and ') || 'HP'}${split}`);
};

export const grantBonusHpSentence: LogSentence = ({ main }, { by, character }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  // The source's name shows when it changed (the log keeps only that). Added to other sources' points (#2380), the line
  // says what this one gave, then the sum: "4 temporary HP from Bark hide, 7 in all (was 3)".
  const source = readSource(after.bonus_hp_source);
  const from = source.name === '' ? '' : ` from ${source.name}`;
  const total = after.bonus_hp ?? before.bonus_hp ?? '';
  const own = source.parts?.find((part) => sameSource(part, source))?.amount;
  const sum = own === undefined ? '' : `, ${String(total)} in all`;
  const was = typeof before.bonus_hp === 'number' ? ` (was ${before.bonus_hp})` : '';
  return by(`gave ${character()} ${String(own ?? total)} temporary HP${from}${sum}${was}`.replace(/  +/g, ' '));
};

export const prepareSentence: LogSentence = ({ main }, { by, character }) => {
  const after = main.after ?? {};
  const count = Array.isArray(after.prepared) ? after.prepared.length : 0;
  return by(`prepared ${count === 1 ? '1 spell' : `${count} spells`} for ${character()}`);
};

export const chooseSpellsSentence: LogSentence = ({ main }, { by, character }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  // While the first spells are open the choice is ready at once (fsr-1, fsr-10): the line names it, and says so.
  // A change keeps only what changed, so `prepared` is there only when it did; a new row (no before) carries it whole,
  // and an empty one there is a clear that made the row, not a choice.
  if (Array.isArray(after.prepared) && (Array.isArray(before.prepared) || after.prepared.length > 0)) {
    const ready = after.prepared.length;
    // The last ready spell taken out while open empties the list: never "chose 0 spells".
    if (ready === 0) return by(`left ${character()} with no spells ready`);
    return by(`chose ${ready === 1 ? '1 spell' : `${ready} spells`} for ${character()}, ready at once`);
  }
  // Chosen for the next rest (mp-2; dec-8 piece A): never what is ready today.
  if (!Array.isArray(after.chosen)) return by(`cleared ${possessive(character())} spells chosen for the next rest`);
  const count = after.chosen.length;
  return by(`chose ${count === 1 ? '1 spell' : `${count} spells`} for ${possessive(character())} next rest`);
};

export const sameAsYesterdaySentence: LogSentence = (_entry, { by, character }) =>
  by(`chose the same spells as yesterday for ${possessive(character())} next rest`);

/** What a cast's own line keeps as its reason when the reversed way was chosen at the cast (#2386; public.cast_spell). */
const REVERSED_WAY = 'way:reversed';

/**
 * A cast or its Undo: which spell, for whom, and on whom its status went. A cast the reversed way is named by the
 * reversed name (#2386): the way is the line's mark, or the "~" of a casting memorised that way. A line of before
 * #2386 has no mark, so a way chosen at the cast then reads by the spell's own name.
 */
export const castSentence: LogSentence = (entry, words) => {
  const { by, character, names, named, listWords } = words;
  const { main } = entry;
  // A cast that lights the caster's light (MG6) changes the light in the same request, and the light ranks first:
  // the play row's event says which spell, and for whom.
  const playEvent = entry.events.find((e) => e.targetTable === 'character_play') ?? main;
  const caster = playEvent === main ? character() : named(names.characters, playEvent.targetId, 'a character');
  const [was, now] = [playEvent.before ?? {}, playEvent.after ?? {}];
  // The one spell whose count of casts changed, by "<level>:<spell id>".
  const casts = (row: Record<string, unknown>) => (row.spells_cast && typeof row.spells_cast === 'object' ? (row.spells_cast as Record<string, unknown>) : {});
  const keys = [...new Set([...Object.keys(casts(was)), ...Object.keys(casts(now))])];
  const changed = keys.find((k) => casts(was)[k] !== casts(now)[k]);
  const at = changed ? changed.indexOf(':') : -1;
  const spellId = changed && at > 0 ? changed.slice(at + 1) : '';
  const memorisedReversed = !!changed?.startsWith('~');
  const level = changed && at > 0 ? changed.slice(memorisedReversed ? 1 : 0, at) : '';
  const own = spellId ? names.spells?.get(spellId) : undefined;
  const reversed = memorisedReversed || playEvent.reason === REVERSED_WAY;
  // Without the spell's name (the reader's pack hides it) the way is not said either.
  const known = own && reversed ? names.reversedSpells?.get(spellId) || `${own}, reversed,` : own;
  const spell = known || (level ? `a level ${level} spell` : 'a spell');
  const people = castOn(entry, words);
  const on = people.length > 0 ? `, on ${listWords(people)}` : '';
  return main.type === 'character.castSpell' ? by(`cast ${spell} for ${caster}${on}`) : by(`took back a cast of ${spell} for ${caster}`);
};

/** What a pin of each kind is called when the log has no name for it (a skill's code and a section's id are no names). */
const PIN_WORDS: Record<PinKind, string> = { spell: 'a spell', trait: 'a trait', skill: 'a skill', detail: 'a detail', reference: 'a rule' };

/** The pin's own name, null without one: an ability's or a trait's key is its name; a spell's is the pack's, looked up. */
const pinName = (p: { kind?: unknown; key?: unknown } | undefined, names: LogNames): string | null => {
  if (typeof p?.key !== 'string' || !p.key) return null;
  if (p.kind === 'trait') return p.key;
  return (p.kind === 'spell' && names.spells?.get(p.key)) || null;
};
// Read off PIN_WORDS, not playState's `isPinKind`: playState takes its log lines from here, so a value from there is a cycle.
const pinWords = (p: { kind?: unknown; key?: unknown } | undefined, names: LogNames): string =>
  pinName(p, names) ?? Object.entries(PIN_WORDS).find(([kind]) => kind === p?.kind)?.[1] ?? 'a pin';

export const pinSentence: LogSentence = ({ main }, { by, character, names }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  // A spell pinned to At hand, a thing of another kind pinned to the Player tab (pin-2, euf-2, ptb-2), or unpinned: the
  // one entry that came or went.
  const list = (row: Record<string, unknown>) => (Array.isArray(row.pins) ? (row.pins as { kind?: unknown; key?: unknown }[]) : []);
  const id = (p: { kind?: unknown; key?: unknown }) => `${String(p.kind)}:${String(p.key)}`;
  const was = new Set(list(before).map(id));
  const now = new Set(list(after).map(id));
  const added = list(after).find((p) => !was.has(id(p)));
  const gone = list(before).find((p) => !now.has(id(p)));
  const entry = added ?? gone;
  const named = entry ? pinWords(entry, names) : 'a spell';
  if (entry && entry.kind !== 'spell') return added ? by(`pinned ${named} for ${character()}`) : by(`unpinned ${named} for ${character()}`);
  return added ? by(`pinned ${named} to At hand for ${character()}`) : by(`unpinned ${named} from ${possessive(character())} At hand`);
};

export const movePinSentence: LogSentence = ({ main }, words) => {
  const { character } = words;
  const before = main.before ?? {};
  const after = main.after ?? {};
  // A pin moved in the player's order (euf-4; the detailed log), named as the command was given it. A move of one
  // pin by two places or more shifts that pin alone by more than one, so it is the one named. Moved by one place, it
  // and its neighbour simply swap and the stored lists can't tell which was moved: both are named, when both have a name.
  const list = (row: Record<string, unknown>) => (Array.isArray(row.pins) ? (row.pins as { kind?: unknown; key?: unknown }[]) : []);
  const id = (p: { kind?: unknown; key?: unknown }) => `${String(p.kind)}:${String(p.key)}`;
  const beforeIds = list(before).map(id);
  const shifts = list(after)
    .map((p, i) => ({ p, by: beforeIds.indexOf(id(p)) - i }))
    .filter((s) => s.by !== 0);
  const far = shifts.filter((s) => Math.abs(s.by) > 1);
  if (far.length === 1) return words.by(`moved ${pinWords(far[0]!.p, words.names)} ${far[0]!.by > 0 ? 'up' : 'down'} in ${possessive(character())} pins`);
  const swapped = shifts.length === 2 ? shifts.map((s) => pinName(s.p, words.names)) : [];
  if (swapped[0] && swapped[1]) return words.by(`swapped ${swapped[0]} and ${swapped[1]} in ${possessive(character())} pins`);
  return words.by(`changed the order of ${possessive(character())} pins`);
};

export const setSpellsSentence: LogSentence = (_entry, { by, character }) => by(`changed ${possessive(character())} spells`);

export const setAcSentence: LogSentence = ({ main }, { by, character }) => {
  // Set AC (ruled 2026-10-29): a number set by hand, or cleared so the worked-out AC shows again.
  const now = main.after?.ac_override;
  const was = main.before?.ac_override;
  const shown = (n: unknown) => (typeof n === 'number' && n < 0 ? `−${-n}` : String(n));
  if (now === null || now === undefined) return by(`cleared ${possessive(character())} AC set by hand${was === null || was === undefined ? '' : ` (was ${shown(was)})`}`);
  return by(`set ${possessive(character())} AC to ${shown(now)} by hand`);
};

export const setFormSentence: LogSentence = (entry, { by, names, named, listWords }) => {
  // A class form switched from the sheet (eq-8, ruled 2026-11-04); the gear the form can't use came off in the
  // same change, before it (#1990), so the request's first event is a line's: the form is read from its own event.
  const play = entry.events.find((e) => e.targetTable === 'character_play');
  const cameOff = entry.events.filter((e) => e.targetTable === 'inventory_lines' && e.before?.equipped === true && e.after?.equipped === false);
  // The log keeps only what changed, so a line's name may be missing: then the count.
  const itemNames = cameOff.map((e) => e.after?.name ?? e.before?.name).filter((n): n is string => typeof n === 'string' && n !== '');
  const what = itemNames.length === cameOff.length ? listWords(itemNames) : cameOff.length === 1 ? '1 item' : `${cameOff.length} items`;
  // The switch stopped before the form was saved: only the gear came off, said as any thing taken off is.
  if (!play) return cameOff.length === 0 ? null : by(`took off ${what}`);
  const form = String(play.after?.form_name ?? play.after?.form_id ?? '') || 'the first form';
  const off = cameOff.length === 0 ? '' : ` (${what} came off and ${cameOff.length === 1 ? 'is' : 'are'} carried)`;
  return by(`switched ${named(names.characters, play.targetId, 'a character')} to ${form}${off}`);
};

export const useAbilitySentence: LogSentence = ({ main }, { by, character }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  // The one ability whose count changed: a use marked, or one given back.
  const spent = (row: Record<string, unknown>) => (row.uses_spent && typeof row.uses_spent === 'object' ? (row.uses_spent as Record<string, unknown>) : {});
  const names = [...new Set([...Object.keys(spent(before)), ...Object.keys(spent(after))])];
  const changed = names.find((n) => spent(before)[n] !== spent(after)[n]) ?? 'an ability';
  const was = Number(spent(before)[changed] ?? 0);
  const now = Number(spent(after)[changed] ?? 0);
  return now > was ? by(`used ${possessive(character())} ${changed}`) : by(`gave back a use of ${possessive(character())} ${changed}`);
};

export const createSentence: LogSentence = (_entry, { by, character }) => by(`made a new character, ${character()}`);

// In a fixed order: the database doesn't keep the order values changed in.
export const editSentence: LogSentence = ({ main }, { by, character, listWords, changedWords }) =>
  by(`edited ${possessive(character())} ${listWords(changedWords(main.after ?? {}))}`);

export const reviewSentence: LogSentence = ({ main }, { by, character }) => {
  const after = main.after ?? {};
  // An approval that allowed exceptions says which (final drafts D, Design 2026-11-07): "approved Wren, allowing Croak".
  if (after.approval !== 'approved') return by(`sent ${character()} back`);
  return typeof after.review_note === 'string' && after.review_note.startsWith(ALLOWED_PREFIX) ? by(`approved ${character()}, allowing ${after.review_note.slice(ALLOWED_PREFIX.length)}`) : by(`approved ${character()}`);
};

export const sendSentence: LogSentence = ({ main }, { by, character }) =>
  main.after?.approval === 'approved' ? by(`made ${character()}, who joined the party`) : by(`sent ${character()} to the GM`);

export const resubmitSentence: LogSentence = (_entry, { by, character }) => by(`sent ${character()} to the GM again`);

export const archiveSentence: LogSentence = (_entry, { by, character }) => by(`removed ${character()} from the campaign`);

export const restoreSentence: LogSentence = (_entry, { by, character }) => by(`restored ${character()}`);

export const deleteSentence: LogSentence = (_entry, { by, character }) => by(`deleted ${character()} for good`);

export const assignCompanySentence: LogSentence = ({ main }, { by, character, company }) =>
  main.after?.company_id
    ? by(`put ${character()} in ${company(main.after.company_id)}`)
    : by(`took ${character()} out of ${company(main.before?.company_id)}`);

// M5b step 0c (creation rebuilt): the spell book, and Ask the GM to allow a race or class.
export const spellBookSentence: LogSentence = (_entry, { by, character }) => by(`set ${possessive(character())} spell book`);

// The list of an approved character whose class got its choice of lists later (#2575). The line holds the list's id alone, so it names no list.
export const spellListSentence: LogSentence = (_entry, { by, character }) => by(`picked ${possessive(character())} spell list`);

// A patron picked by a character in play, and that pick taken back (#2681). The line names it alone, never its kind (#2190).
const pickedName = (record: unknown) => {
  const patron = typeof record === 'object' && record !== null ? (record as { patron?: { name?: unknown } | null }).patron : null;
  return typeof patron?.name === 'string' ? patron.name : '';
};
const characterLine = (entry: LogEntry) => entry.events.find((e) => e.targetTable === 'actors') ?? entry.main;
export const pickPatronSentence: LogSentence = (entry, { by, names, named }) => {
  const line = characterLine(entry);
  return by(`picked ${pickedName(line.after?.creation) || 'whom to follow'} for ${named(names.characters, line.targetId, 'a character')}`);
};
export const undoPickPatronSentence: LogSentence = (entry, { by, names, named }) => {
  const line = characterLine(entry);
  return by(`undid the pick of ${pickedName(line.before?.creation) || 'whom to follow'} for ${named(names.characters, line.targetId, 'a character')}`);
};
// A pick that was owed since the character was made (#2803): the spell list, or spells for the book.
export const pickOwedSentence: LogSentence = ({ main }, { by, character }) => by(main.after && 'creation' in main.after ? `picked ${possessive(character())} spell list` : `picked new spells for ${character()}`);

// The GM's changes to a character's books (MGT2, #996). A book's change holds only what changed, so its line names the
// character where the line has it (a book added, a spell new to the character or gone from it) and else says "a spell
// book". Never a spell's name: the line holds its id alone.
const bookNamed = (value: unknown) => (typeof value === 'string' && value ? ` “${value}”` : '');
export const SPELL_BOOKS_WORDS = {
  add: ({ main }, { by, names, named }) => by(`gave ${named(names.characters, typeof main.after?.actor_id === 'string' ? main.after.actor_id : null, 'a character')} a spell book${bookNamed(main.after?.name)}`),
  rename: ({ main }, { by }) => by(`renamed the spell book${bookNamed(main.before?.name)} to${bookNamed(main.after?.name)}`),
  mark: ({ main }, { by }) => by(main.after?.state === 'lost' ? 'marked a spell book lost' : main.after?.state === 'destroyed' ? 'marked a spell book destroyed' : 'marked a spell book found'),
  putSpell: ({ main }, { by, character }) => by(`put a spell in ${main.targetTable === 'actors' ? `${possessive(character())} spell book` : 'a spell book'}`),
  takeSpell: ({ main }, { by, character }) => by(`took a spell out of ${main.targetTable === 'actors' ? `${possessive(character())} spell book` : 'a spell book'}`),
  /**
   * A copy (#2140), by the lines its reader has: another player reads neither a kept failure nor the books (hard rule 5),
   * so their line of a failed copy says only that the thing was used up.
   */
  copy: (entry, { by, character, item }) => {
    const on = (table: string) => entry.events.find((e) => e.targetTable === table);
    const used = on('inventory_lines');
    const usedWords = used ? `used up ${item({ ...used.before, ...used.after }, used.targetId)}` : null;
    const did = on('actors') ? `copied a spell into ${possessive(character())} spell book` : on('spell_books') ? 'copied a spell into a spell book' : on('spell_failures') ? 'failed to copy a spell' : null;
    return by([did, usedWords].filter(Boolean).join(', and ') || 'copied a spell');
  },
  /** The Undo of a copy that failed; null for any other line. */
  copyUndone: (entry, { by }) => (entry.events.some((e) => e.targetTable === 'spell_failures') ? by('undid a failed copy of a spell') : null),
  /** The Undo of any of them on a book alone; null for any other line. */
  undone: ({ main }, { by }) => (main.targetTable !== 'spell_books' ? null : by(main.after?.undone === true ? 'undid adding a spell book' : 'undid a change to a spell book')),
} satisfies Record<string, LogSentence>;

// Change › on Scores, Race or Class after the draft exists (follow-up C, cf-7): the row's change names what moved.
export const redoSentence: LogSentence = ({ main }, { by, character }) => {
  const before = main.before ?? {};
  const after = main.after ?? {};
  const classOf = (row: Record<string, unknown>) => (Array.isArray(row.classes) && row.classes[0] && typeof row.classes[0] === 'object' ? String((row.classes[0] as { classRef?: unknown }).classRef ?? '') : '');
  const moved = classOf(before) !== classOf(after) || before.race_ref !== after.race_ref;
  return moved ? by(`changed ${possessive(character())} race or class: the later picks were cleared`) : by(`changed ${possessive(character())} scores`);
};

export const setPortraitSentence: LogSentence = (_entry, { by, character }) => by(`changed ${possessive(character())} portrait`);

export const clearPortraitSentence: LogSentence = (_entry, { by, character }) => by(`removed ${possessive(character())} portrait`);

export const reassignSentence: LogSentence = (entry, { by, names, named }) => {
  const { main } = entry;
  // The GM gave a character to a player, or took it back (page 13 of the December mockups): worded for its reader,
  // the GM, the player who has it now, and the player who had it.
  const moved = entry.events.find((e) => e.targetTable === 'actors') ?? main;
  const was = typeof moved.before?.owner_user_id === 'string' ? moved.before.owner_user_id : null;
  const now = typeof moved.after?.owner_user_id === 'string' ? moved.after.owner_user_id : null;
  const name = named(names.characters, moved.targetId, '') || 'a character';
  const person = (id: string | null) => (id ? (names.people.get(id) ?? 'a player') : 'a player');
  const mine = main.actorUserId === names.me;
  if (now === null) {
    if (mine) return `You took ${name} back from ${person(was)}.`;
    if (was === names.me) return `Your GM took ${name} back.`;
    return by(`took ${name} back from ${person(was)}`);
  }
  if (mine) return `You gave ${name} to ${person(now)}.`;
  if (now === names.me) return `Your GM gave you ${name}.`;
  if (was === names.me) return `Your GM gave ${name} to ${person(now)}.`;
  return by(`gave ${name} to ${person(now)}`);
};

// The GM's character fields.
export const createFieldSentence: LogSentence = (_entry, { by, field }) => by(`added the field ${field()}`);

export const updateFieldSentence: LogSentence = ({ main }, { by, field }) => {
  const after = main.after ?? {};
  if ('hidden' in after) return by(`${after.hidden ? 'hid' : 'showed'} the field ${field()}`);
  return by(`changed the field ${field()}`);
};

export const reorderFieldsSentence: LogSentence = (_entry, { by }) => by('reordered the character fields');

export const deleteFieldSentence: LogSentence = (_entry, { by, field }) => by(`deleted the field ${field()}`);

export const useLayoutSentence: LogSentence = (entry, { by }) => {
  const count = entry.events.filter((e) => e.targetTable === 'field_definitions').length;
  // A layout that only asks for HP adds no field (#2572).
  if (count === 0) return by('set character creation to ask for hit points');
  return by(`added ${count === 1 ? 'a field' : `${count} fields`} from a sheet layout`);
};
