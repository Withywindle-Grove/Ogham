// Reading a setting-rules pack file (format "tabletop-pack", docs/07-content-packs.md) into entries for the
// library, without saving anything: what's in it, what couldn't be used and why. Reading is careful and never
// guesses: unknown parts and broken entries are reported, never dropped silently.

import { BRAND } from '../../brand.ts';
import { STORED_SEPARATOR } from '../../core/storedWords.ts';
import { checkHook, hookContext } from './hooks.ts';
import { classLimitNotes } from './classLimits.ts';
import { raceOptionNotes } from './raceOptions.ts';
import { hookEntries } from './adventureHooks.ts';
import { mapEntries, notForPlayers, withoutGmPictures } from './packMaps.ts';
import { keptPictures, readBookPictures, readNamedArt, withArtWords, withBookPictures, type PackArt } from './packArt.ts';
import { ID, NAME_MAX, nameLength } from './entryId.ts';
import { withPrintedSheets, type SheetPicture } from './printedSheet.ts';
import { classReachNotes } from './raceReach.ts';
import { isRumoursTable } from './rumours.ts';
import { kindNotes, kindOf, partNotes, readParts, type SupplementPart } from './supplementParts.ts';
import { groupNotes, readGroups, type SupplementGroup } from './supplementGroups.ts';
import { STORED_LISTS, STORED_OPTION_ORDER } from './storedLists.ts';
import { replacedBy } from './replaces.ts';
import { FORBIDDEN_STEPS } from './patchPath.ts';
import { KEPT_PARTS, keptPartNotes, readChangelog, type ChangelogEntry } from './keptParts.ts';
import { readDowntime } from './packDowntime.ts';

/** The kinds of entry a pack can hold, and the part of the file each comes from. */
export const PACK_PARTS = {
  fieldTemplates: 'fieldTemplate',
  items: 'item',
  classes: 'class',
  xpTables: 'xpTable',
  rulesSets: 'rulesSet',
  conditions: 'condition',
  lightTypes: 'lightType',
  statBlocks: 'statBlock',
  tables: 'table',
  calendars: 'calendar',
  // Version 2
  options: 'option',
  races: 'race',
  spells: 'spell',
  spellLists: 'spellList',
  treasureTypes: 'treasureType',
  startingKits: 'startingKit',
  hooks: 'hook',
  // M5b step 0b (ruled Now 2026-11-01): backgrounds, affiliations, signs… for the sheet's list fields.
  traitLists: 'traitList',
  // Ruled A 2026-11-03 (07 G-55, G-58), both the GM's: a pack's top-level GM reference panels, one entry each, and
  // drop-in places in a rules or overlay pack (kept until the prep space reads them).
  gmReference: 'gmReferencePanel',
  locations: 'location',
  // Overlay patches (of-13, of-14; options-gates PR 3b): one entry each, applied by the shared option reader.
  patches: 'patch',
  // Patrons (December step 1a; plans/m5b-patrons.md, pt-1 … pt-8): the gods a cleric follows, one entry each.
  patrons: 'patron',
  // An adventure's links between places (07 Adventure packs §3; December step 4 piece a, pt-f1): the GM's. A route's
  // `travel` is one amount or a list of ways of moving (src/modules/library/routes.ts reads both).
  routes: 'route',
  // An adventure's hooks (pf-7, pf-7a; dec-12 piece B): every hook its book offers, the GM's until one is sent (a send
  // is its own record, public.hook_sends). Read by adventureHooks.ts, not the loop below, so the checker and the
  // importer read them alike.
  adventureHooks: 'adventureHook',
  // An adventure's maps (07 Adventure packs §9; dec-7 piece 5m-1): the `images` of type `map`, the GM's (the picture
  // files stay with the GM). Read by packMaps.ts, not the loop below, so the checker and the importer read them alike;
  // a handout, art or a crop is left out, said once.
  images: 'map',
  // An adventure's people (dec-3, town row W8; the lead's go of 2026-11-15): one entry each, the GM's (not player-
  // facing, so the database never sends one to a player), the person as the pack wrote it (role, place, the GM's leads
  // and lines). Data only for now: no screen shows them.
  npcs: 'npc',
  // An adventure's shops (07 Adventure packs §6; dec-3, town row W9; the lead's ruling sh-1, 2026-11-15): one entry each,
  // the GM's (not player-facing), the shop as the pack wrote it (name, locationId, services, stock). Data only for now:
  // no screen shows them.
  shops: 'shop',
} as const;

export type PackPart = keyof typeof PACK_PARTS;
export type EntryKind = (typeof PACK_PARTS)[PackPart];
export type PackKind = 'setting' | 'adventure' | 'homebrew';
/** The kinds of entry players may read (like the database's access rules); the rest are the GM's. */
// Rules sets from M4 step 4 (2026-10-23): players get them without their GM-only sections (the database keeps those apart).
// From M4b, XP tables and hooks too: hooks run on the player's device (ruled 2026-10-23).
// From M5b step 0b, trait lists: players pick from them at creation and on the sheet (ruled 2026-11-01).
// From M5b step 0c (cf-5, 2026-11-02), sheet layouts: a layout holds nothing secret, and a player's device needs its
// per-race lists (`from` as a pattern) and field option gates at creation.
// From options-gates PR 3b (of-13, bq3-16), patches: a player's device applies them to the entries it reads (an
// armour's AC, a weapon's damage); a patch names fields and numbers of entries players already read.
// From December step 1a, patrons: players pick one at creation and read its entry (the follower page is player-
// readable, m5b-patrons "not walked"); its `cult` and `statBlockId` stay the GM's (the database keeps them apart,
// PATRON_GM_FIELDS below).
export const PLAYER_FACING: readonly EntryKind[] = ['class', 'race', 'item', 'spell', 'spellList', 'condition', 'lightType', 'startingKit', 'option', 'rulesSet', 'xpTable', 'hook', 'traitList', 'fieldTemplate', 'patch', 'patron'];

/**
 * The kinds the database keeps whole from players when marked "gmOnly": true, by every way of asking (#596 item 23
 * review): no player read of library_entries, campaign_library or another function returns them then. A table reaches
 * players only when marked "gmOnly": false, which the reader handles apart; a GM reference panel whenever it is not
 * marked "gmOnly": true (LR-10, #1054; panelOpenToPlayers). A calendar, a place, a route, a map or an adventure hook reaches players some way, so it is
 * not here. Checked against the migrations on 2026-12-05.
 */
const GM_WHOLE_KINDS: readonly EntryKind[] = ['gmReferencePanel', 'table', 'statBlock', 'treasureType', 'npc', 'shop'];

/**
 * Whether a GM reference panel reaches players (07 7c-18; 11 G-247, built by LR-10 #1054; private.panel_open_to_players
 * in the database): unless it carries `"gmOnly": true`. Read fail-closed: only a panel with no `gmOnly`, or `false`, is
 * open; any other value (`"true"`, 1) keeps it the GM's (hard rule 5).
 */
export function panelOpenToPlayers(panel: unknown): boolean {
  return isRecordValue(panel) && (panel.gmOnly === undefined || panel.gmOnly === false);
}

/**
 * A rules set's `gmReference` as players read it (private.gm_reference_for_players): its open panels in order, each
 * without a `provenance` (the GM's, F14; a top-level panel's goes to its hidden part on import). Null when it isn't a
 * list, which keeps it the GM's whole.
 */
export function gmReferenceForPlayers(panels: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(panels)) return null;
  return panels
    .filter((panel): panel is Record<string, unknown> => panelOpenToPlayers(panel))
    .map((panel) => Object.fromEntries(Object.entries(panel).filter(([key]) => key !== 'provenance')));
}

/** A patron's fields that never reach a player (hard rule 5; private.hidden_keys in the database): its cult and its lord's stat block. */
export const PATRON_GM_FIELDS: readonly string[] = ['cult', 'statBlockId'];

/** A rules set's sections players never read (07; G-45): a patch that changes one is the GM's. */
const RULES_SET_GM_SECTIONS = ['monsters', 'magicItems', 'procedures', 'gmReference'];

/** What a patch's targets say about who reads it (private.patch_open_to_me in the database). */
export interface PatchTargets {
  /** Whether the reader may read this item (private.item_readable: for sale, revealed, or in a kit). */
  itemReadable: (id: string) => boolean;
  /**
   * The hidden fields (gmOnly lists, a rules set's GM-only sections) of every entry the patch may match; a labelled
   * custom field is its dotted path ("fields.Where", G-70).
   */
  hiddenKeys: (match: { kind: string; category: string; ids: string[] }) => string[];
  /**
   * Whether the patch has nothing left to change in a campaign that reads it (private.patch_names_unknown_target): an id
   * names no entry of the kind, old ids included (#1788); or, with no ids, no entry has the kind and category (#1777).
   */
  namesUnknownTarget: (match: { kind: string; category: string; ids: string[] }) => boolean;
}

const isRecordValue = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The ids a patch's match names, trimmed, blanks left out (private.patch_ids; none means the whole kind). */
export function patchIds(match: unknown): string[] {
  const ids = isRecordValue(match) && Array.isArray(match.ids) ? match.ids : [];
  return ids.flatMap((id) => (id === null || id === undefined ? [] : [(typeof id === 'string' ? id : JSON.stringify(id)).trim()])).filter(Boolean);
}

/** Whether a patch's match is on every entry of its kind: it names no id that is words (private.patch_names_no_id, #1267). */
export const patchNamesNoId = (match: unknown): boolean => !(isRecordValue(match) && Array.isArray(match.ids) && match.ids.some((id) => typeof id === 'string' && id.trim() !== ''));

/**
 * The first key of each path a patch changes ("armour.ac" -> "armour"), trimmed (private.patch_heads). A step that names
 * a member of a list gives the list's name too ("strings[id=low].name" -> "strings", ZS-T1): the app changes that list.
 */
export function patchHeads(change: unknown): string[] {
  if (!isRecordValue(change)) return [];
  const steps = Object.keys(change).map((path) => path.trim().split('.')[0] ?? '');
  return [...new Set(steps.flatMap((step) => [step.trim(), (step.split('[')[0] ?? '').trim()]))];
}

/**
 * Whether players read this whole entry (private.player_facing_entry and, given `targets`, private.patch_open_to_me
 * in the database; hard rule 5): a player-facing kind, never a condition with secret parts (KG-2), and for a patch (fresh-session review of 2026-11-04;
 * look-back review of #437, 2026-11-10) one whose match names such a kind, that changes no entry's gmOnly list and no
 * GM-only section of a rules set; with its targets known, one naming only items the reader may read and nothing that is
 * gone, an item included (review of PR 1629, E1 and E2), and changing no field an entry it may match keeps GM-only. A patch with no match kind is the GM's.
 */
export function playerFacingEntry(kind: string, data: unknown, targets?: PatchTargets): boolean {
  if (!PLAYER_FACING.includes(kind as EntryKind)) return false;
  // KG-2 (#968, private.secret_condition): a condition that keeps a part secret (a non-empty gmOnly list) is the GM's.
  if (kind === 'condition') return !(isRecordValue(data) && Array.isArray(data.gmOnly) && data.gmOnly.length > 0);
  if (kind !== 'patch') return true;
  const patch = isRecordValue(data) ? data : {};
  const match = isRecordValue(patch.match) ? patch.match : {};
  const matchKind = typeof match.kind === 'string' ? match.kind : '';
  if (!PLAYER_FACING.includes(matchKind as EntryKind)) return false;
  const heads = patchHeads(patch.change);
  if (heads.includes('gmOnly')) return false;
  if (matchKind === 'rulesSet' && heads.some((head) => RULES_SET_GM_SECTIONS.includes(head))) return false;
  if (!targets) return true;
  const ids = patchIds(match);
  if (matchKind === 'item' && ids.some((id) => !targets.itemReadable(id))) return false;
  const category = typeof match.category === 'string' ? match.category.trim() : '';
  // A path touches a hidden field when it changes a hidden key or something under it ("curse.words" under "curse"),
  // or a block holding one ("fields" holds "fields.Where", G-70); private.patch_hides_target_field in the database.
  // The app reads only the ids that are words: with none of those, the patch is on every entry of the kind (#1267).
  const wholeKind = patchNamesNoId(match);
  // An item too: one the reader knows still counts as readable once its entry is gone (review of PR 1629, E2).
  if (ids.length > 0 && targets.namesUnknownTarget({ kind: matchKind, category, ids })) return false;
  if (wholeKind && targets.namesUnknownTarget({ kind: matchKind, category, ids: [] })) return false;
  const hidden = targets.hiddenKeys({ kind: matchKind, category, ids: wholeKind ? [] : ids }).flatMap(pathForms);
  return !patchPaths(patch.change).some((path) => hidden.some((key) => startsWithSteps(path, key) || startsWithSteps(key, path)));
}

/** A dotted path's steps, each trimmed, as the app reads a patch's path ("armour.ac" -> ["armour", "ac"]). */
const pathSteps = (path: string): string[] => path.split('.').map((step) => step.trim());

/** The same, and once more without its brackets ("fields.Parts[id=low].name" -> ["fields", "Parts", "name"], ZS-T1): the app changes that list. */
const pathForms = (path: string): string[][] => [pathSteps(path), pathSteps(path.replace(/\[[^\]]*\]/g, ''))];

/** The paths a patch changes, as steps (private.patch_paths in the database). */
export function patchPaths(change: unknown): string[][] {
  return isRecordValue(change) ? Object.keys(change).flatMap(pathForms) : [];
}

/** Whether `path` starts with every step of `start`. */
const startsWithSteps = (path: string[], start: string[]) => start.length <= path.length && start.every((step, i) => path[i] === step);

const VERSION_2_PARTS: PackPart[] = ['options', 'races', 'spells', 'spellLists', 'treasureTypes', 'startingKits', 'hooks', 'traitLists'];
/** A valid entry id: lowercase letters, digits and dashes (its own file, entryId.ts, shared with adventureHooks.ts). */
export { ID, NAME_MAX } from './entryId.ts';

export interface PackEntry {
  kind: EntryKind;
  /** The entry's own id inside the pack (kept when the pack is updated). */
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
}

export interface PackMeta {
  name: string;
  version: string;
  kind: PackKind;
  /**
   * The version the content actually follows (2 if it uses any version-2 part; 3 or 4 when the file says so, I5 and
   * E-D1). Version 4 keeps everything in 3 and writes a place's `type` in the screen's words (lb-18, `placeTypeOf`).
   */
  formatVersion: 1 | 2 | 3 | 4;
  source: string;
  notes: string;
  /** What else the file says about itself (author, licence…): kept and shown with the pack, not used. */
  extra: Record<string, unknown>;
  /** The pack id of the setting a supplement was written for (sp-9): words only, never blocks, never resolves. Kept in `extra` too, so it is stored. */
  prefers?: string;
  /** Who wrote the pack, as text (F14). Kept in `extra` too, so it is stored. */
  credits?: string;
  /** What changed in each version (07 §1, A-F7; #374): kept in `extra` too, so it is stored. Absent without one. */
  changelog?: ChangelogEntry[];
}

/** The meta keys the app reads; the rest are kept as they are. */
const KNOWN_META = ['name', 'version', 'kind', 'source', 'notes'];

export interface ReadPack {
  meta: PackMeta;
  entries: PackEntry[];
  counts: Partial<Record<EntryKind, number>>;
  /** The pack's parts (sp-8), when the file has a `parts` list; absent for a pack without one, which reads as before. */
  parts?: SupplementPart[];
  /** The pack's groups (sp-10, sp-11), when the file has a `groups` list; absent for a pack without one, which reads as before. */
  groups?: SupplementGroup[];
  /** The pack's top-level `downtime` section (packDowntime.ts), kept with the pack as parts are; absent without one. */
  downtime?: Record<string, unknown>;
  /** The art its stat blocks and people name (PF6), kept with the pack by the import; absent when none is named. */
  art?: PackArt[];
  /** The pages of its printed character sheet (PRS2 of spec print-sheets), kept with the pack by the import; absent without one. */
  sheet?: SheetPicture[];
  /** Things worth knowing that didn't stop anything (e.g. a mismatched version, an unknown part). */
  warnings: string[];
  /** Entries that were skipped, and why. */
  problems: string[];
}

export type ReadResult = { ok: true; pack: ReadPack } | { ok: false; message: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * A treasure list's `valueOf` other than "each" or "lot" (F8, G-232), named; it is read as the lot. The pack's own field
 * only: every object has a `valueOf` method.
 */
function valueOfNotes(at: string, treasure: unknown[]): string[] {
  return treasure.flatMap((entry, t) => {
    const said = isObject(entry) ? Object.getOwnPropertyDescriptor(entry, 'valueOf')?.value : undefined;
    return said === undefined || said === 'each' || said === 'lot' ? [] : [`${at}treasure ${t + 1}: valueOf ${JSON.stringify(said)} isn't "each" or "lot", so its worth is read as the lot's.`];
  });
}

/**
 * What a table opened to players leaves out of each row (#308, ruled "A" 2026-11-30): the row's whole treasure. The
 * checker's note (scripts/pack-additions.mjs, rowTreasureNotes) names the same field; change both together (cs-23).
 */
const OPEN_TABLE_HIDDEN = 'treasure';

/** The entry-level problem for a name the library can't store; the entry is left out. */
const tooLongName = (key: string, id: string, name: string) =>
  `${key}: "${id}" has a name ${nameLength(name)} characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}; skipped. Shorten it.`;

/**
 * A patch's name from what it does: "<byOption> · <kind>[ <category>][ <ids>]" (07, of-13). It always fits the library's
 * limit (NAME_MAX): the ids are listed while they fit, the rest counted ("and N more", or "N ids" when none fits), and a
 * name still too long is cut, ending "…". The name only says what the patch does: the patch still matches every id.
 */
function patchName(raw: Record<string, unknown>): string {
  const match = isObject(raw.match) ? raw.match : {};
  const ids = Array.isArray(match.ids) ? match.ids.map(String) : [];
  // Stored as the entry's name and listed in update events: the old format, kept (the sweep's review, #561).
  const named = (listed: number) => {
    const rest = ids.length - listed;
    const idWords = rest === 0 ? ids.join(', ') : listed === 0 ? `${rest} ids` : `${ids.slice(0, listed).join(', ')} and ${rest} more`;
    const what = [text(match.kind), text(match.category), idWords].filter(Boolean).join(' ');
    return [text(raw.byOption), what].filter(Boolean).join(STORED_SEPARATOR);
  };
  if (nameLength(named(ids.length)) <= NAME_MAX) return named(ids.length);
  // Counted up, so a list of thousands of ids stops after the few that fit.
  let listed = 0;
  while (listed + 1 < ids.length && nameLength(named(listed + 1)) <= NAME_MAX) listed += 1;
  const name = named(listed);
  return nameLength(name) <= NAME_MAX ? name : `${[...name].slice(0, NAME_MAX - 1).join('').trimEnd()}…`;
}

/** The parts a condition may keep secret (P-1, KG-1); its look (`icon`, `tone`), `stacks` and `family` never are (kpg-5). */
const SECRET_CONDITION_PARTS = ['name', 'notes', 'duration', 'levels'];

/**
 * What is off in a condition's `gmOnly` list (P-1, KG-1): an entry that is not one of the four secret parts, one the
 * condition does not have, and a secret name with no `appearsAs` (the name players see). The condition is kept as written.
 */
function secretConditionNotes(key: string, name: string, raw: Record<string, unknown>): string[] {
  const notes: string[] = [];
  const parts = (raw.gmOnly as unknown[]).map(String);
  for (const part of parts) {
    if (!SECRET_CONDITION_PARTS.includes(part)) {
      notes.push(`${key}: "${name}" hides "${part}", but only its name, notes, duration or levels can be secret. Take "${part}" out of gmOnly.`);
    } else if (raw[part] === undefined) {
      notes.push(`${key}: "${name}" hides "${part}", but it has no ${part}, so nothing is hidden. Take "${part}" out of gmOnly.`);
    }
  }
  if (parts.includes('name') && !text(raw.appearsAs)) {
    notes.push(`${key}: "${name}" keeps its name secret but has no appearsAs, so players see no name for it. Add the name players see, like "appearsAs": "Restless".`);
  }
  return notes;
}

/**
 * Takes the names every object inherits (`__proto__`, `constructor`, `prototype`) out of a parsed file, at any depth, so
 * nothing reads or stores them, and returns each one found, once (#1599). A list of what is left, not a recursion: a file
 * may nest deeper than the call stack.
 */
function takeOutInheritedNames(file: unknown): string[] {
  const found = new Set<string>();
  const left = [file];
  while (left.length > 0) {
    const here = left.pop();
    if (typeof here !== 'object' || here === null) continue;
    for (const name of FORBIDDEN_STEPS) {
      if (Object.hasOwn(here, name) && Reflect.deleteProperty(here, name)) found.add(name);
    }
    for (const value of Object.values(here)) left.push(value);
  }
  return FORBIDDEN_STEPS.filter((name) => found.has(name));
}

/** What the reader says about a part it doesn't know. */
export const unknownPart = (key: string) => `"${key}" isn't a part ${BRAND.appName} knows; it was left out.`;

export function readPackJson(fileText: string): ReadResult {
  let file: unknown;
  try {
    file = JSON.parse(fileText);
  } catch {
    return { ok: false, message: "That file isn't valid JSON." };
  }
  if (!isObject(file) || file.format !== 'tabletop-pack') {
    return { ok: false, message: 'That file isn\'t a setting-rules pack (its "format" should be "tabletop-pack").' };
  }
  const inherited = takeOutInheritedNames(file);
  const meta = isObject(file.meta) ? file.meta : {};
  const name = text(meta.name);
  if (!name) return { ok: false, message: 'The pack needs a name (meta.name).' };
  if (nameLength(name) > NAME_MAX) {
    return { ok: false, message: `The pack's name (meta.name) is ${nameLength(name)} characters long; ${BRAND.appName} keeps names of up to ${NAME_MAX}. Shorten it.` };
  }

  const warnings: string[] = inherited.map(unknownPart);
  const problems: string[] = [];
  const entries: PackEntry[] = [];
  // A supplement's parts (sp-8): read on their own, not as entries.
  const parts = file.parts === undefined ? undefined : readParts(file.parts);
  if (parts) warnings.push(...parts.notes);
  // Its groups and pick lists (sp-10, sp-11): read on their own, not as entries.
  const groups = file.groups === undefined ? undefined : readGroups(file.groups);
  if (groups) warnings.push(...groups.notes);
  const downtime = readDowntime(file.downtime);
  warnings.push(...downtime.notes);
  // An adventure's timeline and premades (07 §10, §11; #374): read and checked, left out of the library, one note each.
  warnings.push(...keptPartNotes(file));
  const changelog = readChangelog(meta.changelog);
  warnings.push(...changelog.notes);

  for (const [key, value] of Object.entries(file)) {
    if (key === 'format' || key === 'formatVersion' || key === 'meta' || key === 'parts' || key === 'groups' || key === 'downtime') continue;
    if ((KEPT_PARTS as readonly string[]).includes(key)) continue;
    if (!Object.hasOwn(PACK_PARTS, key)) {
      warnings.push(unknownPart(key));
      continue;
    }
    if (!Array.isArray(value)) {
      problems.push(`${key}: should be a list; skipped.`);
      continue;
    }
    const kind = PACK_PARTS[key as PackPart];
    // An adventure's hooks (dec-12 piece B): read as the checker reads them; what was off goes in the warnings.
    if (kind === 'adventureHook') {
      const read = hookEntries(file);
      warnings.push(...read.notes);
      entries.push(...read.entries);
      continue;
    }
    // An adventure's maps (5m-1): read as the checker reads them; what was off goes in the warnings.
    if (kind === 'map') {
      const read = mapEntries(file);
      warnings.push(...read.notes);
      entries.push(...read.entries);
      continue;
    }
    const seen = new Set<string>();
    let levels = 0;
    value.forEach((raw, index) => {
      if (!isObject(raw)) return problems.push(`${key}: entry ${index + 1} isn't an entry; skipped.`);
      // A patch has no id of its own in the file (07, of-13): its place in the list names it, so an update replaces
      // the list as a whole; its name says what it does ("mire-metals=bronze · item armour").
      const id = kind === 'patch' && !text(raw.id) ? `patch-${index + 1}` : text(raw.id);
      if (!id) return problems.push(`${key}: entry ${index + 1} has no id; skipped.`);
      if (!ID.test(id)) return problems.push(`${key}: "${id}" isn't a valid id (lowercase letters, digits and dashes); skipped.`);
      if (seen.has(id)) return problems.push(`${key}: "${id}" appears twice; the second was skipped.`);
      seen.add(id);
      // A GM reference panel is named by its `title` (07 gmReference).
      const name = (kind === 'gmReferencePanel' ? text(raw.title) : '') || text(raw.name) || (kind === 'patch' ? patchName(raw) : '') || id;
      // A name the pack writes itself that the library can't store would fail the whole import with no word of why (2026-12-11).
      if (nameLength(name) > NAME_MAX) return problems.push(tooLongName(key, id, name));
      // A rumours table is the GM's (dec-12 E, hard rule 5): opened to players, its rows' truth would reach them, so it
      // is refused. The database hides a table's rows only by keeping the whole table from players.
      if (kind === 'table' && raw.gmOnly === false && isRumoursTable(raw)) {
        return problems.push(`${key}: "${name}" is a table of rumours marked "gmOnly": false, which would show players whether each rumour is true; skipped. Take "gmOnly": false off: a table of rumours is the GM's, and a rumour reaches players when the GM gives it.`);
      }
      // The database hides the entry's own (top-level) fields, and one labelled custom field (`"fields.<label>"`, G-70,
      // ruled 2026-11-02): that label alone is kept from players, the rest of `fields` reaches them. Anything else in
      // gmOnly hides nothing. Two exceptions: a table's `"gmOnly": false` opens it to players (ruled 2026-11-02, fs-1), and
      // `"gmOnly": true` on a kind kept whole from players (a GM reference panel, 07 7c-18; a table) is the right mark.
      const wholeMark = raw.gmOnly === true && GM_WHOLE_KINDS.includes(kind);
      if (kind === 'npc' && raw.gmOnly !== undefined && typeof raw.gmOnly !== 'boolean' && !Array.isArray(raw.gmOnly)) {
        // A person's mark that is no list keeps them from players as the giver of a call to adventure (#1906, #1951), so
        // "nothing is hidden" would be false; a place's shown words of them still reach players (#2012).
        warnings.push(`${key}: "${name}" has gmOnly that isn't a list or true. Their entry stays the GM's, and a call to adventure you send from now on doesn't say that they gave it. What you show of them at a place still reaches players. Write true to mark them as the GM's, or a list like ["name"].`);
      } else if (raw.gmOnly !== undefined && !Array.isArray(raw.gmOnly) && !(kind === 'table' && raw.gmOnly === false) && !wholeMark) {
        warnings.push(`${key}: "${name}" has gmOnly that isn't a list, so nothing is hidden. Write it like ${kind === 'condition' ? '["name", "notes"]' : '["cursed"]'}.`);
      } else if (kind === 'condition' && Array.isArray(raw.gmOnly)) {
        warnings.push(...secretConditionNotes(key, name, raw));
      } else if (Array.isArray(raw.gmOnly)) {
        const labels = isObject(raw.fields) ? Object.keys(raw.fields) : [];
        for (const field of raw.gmOnly.map(String).filter((field) => !Object.hasOwn(raw, field) || field === 'gmOnly')) {
          if (field.startsWith('fields.') && field.length > 7) {
            const label = field.slice(7);
            if (labels.includes(label)) continue;
            const like = labels.length > 0 ? `, like "fields.${labels[0]}"` : '';
            warnings.push(`${key}: "${name}" hides "${field}", but it has no field labelled "${label}", so nothing is hidden. Name one of its own fields' labels${like}.`);
          } else warnings.push(`${key}: "${name}" hides "${field}", which isn't one of its own fields, so nothing is hidden. Name a field of the entry itself, like "fields".`);
        }
      }
      // Who wrote a line is the GM's (F14, sp-16): `provenance` joins the entry's hidden fields, which the database's split
      // keeps from players (hard rule 5). A gmOnly that isn't a list hides nothing, so it becomes the list that hides it;
      // an entry open to players whole ("gmOnly": false) has no hidden part, so its provenance is left out. An entry marked
      // "gmOnly": true of a kind the database keeps whole from players (GM_WHOLE_KINDS) keeps that mark, so it stays the
      // GM's whole (#596 item 23); any other kind reaches players by some way (a calendar through the campaign's
      // calendars), and the database can't hide it whole, so its provenance is listed.
      let data = raw;
      if (raw.provenance !== undefined) {
        if (raw.gmOnly === false) {
          data = Object.fromEntries(Object.entries(raw).filter(([field]) => field !== 'provenance'));
          warnings.push(`${key}: "${name}" is open to players ("gmOnly": false), so its provenance would reach them; it was left out. Put it in the pack's notes or meta.credits instead.`);
        } else if (raw.gmOnly === true && GM_WHOLE_KINDS.includes(kind)) data = raw;
        // A GM reference panel whose mark is neither true nor false ("true", 1) is the GM's whole, read fail-closed: its
        // mark stays as written. Swapped for a list that hides the provenance, the split would leave the readable row
        // with no mark and open the panel (hard rule 5; review finding 1 of PR 1053). A list is not such a mark: at the top
        // level it hides the fields it names and the panel is open, so it takes `provenance` as any list does, below
        // (delta review of PR 1053, finding 1).
        else if (kind === 'gmReferencePanel' && !Array.isArray(raw.gmOnly) && !panelOpenToPlayers(raw)) data = raw;
        else if (!Array.isArray(raw.gmOnly)) data = { ...raw, gmOnly: ['provenance'] };
        else if (!raw.gmOnly.includes('provenance')) data = { ...raw, gmOnly: [...raw.gmOnly, 'provenance'] };
      }
      // A patch that sets `provenance` through its `change` (review R1 of spec A): the patched entry's provenance would
      // reach players whenever the target keeps none hidden of its own, so the path is left out, as an open table's is.
      if (kind === 'patch' && isObject(raw.change)) {
        const change = raw.change;
        const provenancePaths = Object.keys(change).filter((path) => pathSteps(path)[0] === 'provenance');
        if (provenancePaths.length > 0) {
          data = { ...data, change: Object.fromEntries(Object.entries(change).filter(([path]) => !provenancePaths.includes(path))) };
          warnings.push(`${key}: "${name}" sets provenance through its change, which could reach players with the patched entry; it was left out. Give the entry its own provenance in its own pack, or put it in the pack's notes or meta.credits.`);
        }
      }
      // Treasure (F7, F8; #308): a table row's `treasure` is the hoard's shape, kept as written; a table is the GM's, so the
      // database keeps it whole from players. One opened to players ("gmOnly": false) is read whole by them, and the split
      // takes an entry's own fields only, so each row's whole treasure, whatever its shape, is left out (hard rule 5; #308
      // ruled "A", 2026-11-30): the GM keeps it by taking "gmOnly": false off. `valueOf` other than "each" or "lot" is
      // named; it reads as the lot.
      if (kind === 'table' && Array.isArray(raw.rows)) {
        const open = raw.gmOnly === false;
        const rows = raw.rows.map((row, r) => {
          if (!isObject(row) || row.treasure === undefined) return row;
          if (Array.isArray(row.treasure)) warnings.push(...valueOfNotes(`${key}: "${name}", row ${r + 1}, `, row.treasure));
          if (!open) return row;
          warnings.push(`${key}: "${name}" is open to players ("gmOnly": false), so row ${r + 1}'s treasure would reach them; it was left out. Take "gmOnly": false off to keep it: the table is then the GM's.`);
          return Object.fromEntries(Object.entries(row).filter(([field]) => field !== OPEN_TABLE_HIDDEN));
        });
        if (open) data = { ...data, rows };
      }
      if (kind === 'location' && Array.isArray(raw.treasure)) warnings.push(...valueOfNotes(`${key}: "${name}", `, raw.treasure));
      // An item's one-unit and plural names (ruled 2026-10-26) are words the app shows: text only.
      if (kind === 'item') {
        for (const field of ['unitName', 'pluralName'].filter((f) => raw[f] !== undefined && (typeof raw[f] !== 'string' || !String(raw[f]).trim()))) {
          warnings.push(`${key}: "${name}" has a ${field} that isn't words, so the app says "${name} ×N" instead.`);
        }
      }
      // A class skill's own die (F11): `skills.dice` keyed like `names`, each a plain die or "%"; anything else is read as
      // the class's die, and the note says so.
      if (kind === 'class' && isObject(raw.skills) && raw.skills.dice !== undefined) {
        const dice = raw.skills.dice;
        if (!isObject(dice)) warnings.push(`${key}: "${name}" has skills.dice that isn't a map of skill to die, so every skill uses the class's die. Write it like { "slip": "d6" }.`);
        else {
          for (const [code, die] of Object.entries(dice).filter(([, die]) => !(typeof die === 'string' && /^(d\d+$|d?%)/i.test(die.trim())))) {
            warnings.push(`${key}: "${name}" gives skill "${code}" the die ${JSON.stringify(die)}, which isn't one die (like "d6") or "%", so it uses the class's die.`);
          }
        }
      }
      // A stat block's kinds (A-D7; ⚑ A-3): words from the one closed list, a fold read as its listed word, any other
      // word kept as written; what is off is noted through `kindNotes`, as the checker reads it. Nothing reads them yet.
      if (kind === 'statBlock' && raw.kinds !== undefined) {
        if (!Array.isArray(raw.kinds)) {
          data = Object.fromEntries(Object.entries(data).filter(([field]) => field !== 'kinds'));
          warnings.push(`${key}: "${name}" has kinds that aren't a list of words; left out.`);
        } else {
          const words = raw.kinds.filter((k): k is string => typeof k === 'string');
          for (const k of raw.kinds.filter((k) => typeof k !== 'string')) warnings.push(`${key}: "${name}" has a kind that isn't a word (${JSON.stringify(k)}); left out.`);
          warnings.push(...kindNotes(words).map((n) => `${key}: "${name}": ${n}`));
          data = { ...data, kinds: words.map((w) => kindOf(w) || w) };
        }
      }
      // A trait list with nothing to pick from (07 traitLists) imports, and the preview says so.
      if (kind === 'traitList' && !(Array.isArray(raw.entries) && raw.entries.some(isObject))) {
        warnings.push(`${key}: "${name}" has no entries, so there is nothing to pick from it.`);
      }
      // A patron nobody may follow is never offered (December 1a): its `followers.classes` names the classes.
      if (kind === 'patron') {
        const followers = isObject(raw.followers) ? raw.followers : {};
        if (!Array.isArray(followers.classes) || followers.classes.filter((c) => typeof c === 'string' && c.trim()).length === 0) {
          warnings.push(`${key}: "${name}" names no follower classes (followers.classes), so no character is offered it.`);
        }
        if (raw.approval !== undefined && raw.approval !== 'gm') {
          warnings.push(`${key}: "${name}" has approval ${JSON.stringify(raw.approval)}; only "gm" is known, so it is read as free to pick.`);
        }
      }
      // A person keeps their place in the pack's list (`order`, the importer's; 07 §5, TC4): a place's sheet lists its
      // people in it, so the pack's writer puts the keeper first. So does a dungeon's level (a place with a `vtt` block;
      // dmr-r1, lowest first; #1417 item 6): the big map orders the levels by it, whatever order the database reads them
      // back in. A level is numbered among the levels only, so another place added or taken out leaves the levels'
      // `order` as it was (an Update compares data whole). Never written back to a file (exportPack, which lists the
      // levels in it).
      const level = kind === 'location' && isObject(data.vtt);
      const order = kind === 'npc' ? index : level ? levels++ : undefined;
      entries.push({ kind, packEntryId: id, name, data: order === undefined ? data : { ...data, order } });
    });
  }

  // An adventure's hooks and maps are read on their own (above): a name of theirs the library can't store is left out and
  // named the same way.
  for (const entry of entries.filter((e) => nameLength(e.name) > NAME_MAX)) {
    problems.push(tooLongName(Object.entries(PACK_PARTS).find(([, kind]) => kind === entry.kind)?.[0] ?? entry.kind, entry.packEntryId, entry.name));
    entries.splice(entries.indexOf(entry), 1);
  }
  if (entries.length === 0) return { ok: false, message: 'The pack has no entries to import.' };
  // The keys the library stores a pack's parts and groups under (storedLists.ts) are the app's, never the file's meta.
  for (const reserved of STORED_LISTS.filter((k) => meta[k] !== undefined)) {
    const instead = reserved === STORED_OPTION_ORDER ? 'The order of the "options" list is kept.' : `Write the pack's ${reserved.slice(1)} as a top-level "${reserved.slice(1)}" list.`;
    warnings.push(`meta.${reserved} is a name ${BRAND.appName} keeps for itself; it was left out. ${instead}`);
  }

  // Hooks are checked against the spec at import (docs/07): the pack still imports, and the preview says what's off.
  const context = hookContext(entries);
  for (const entry of entries.filter((e) => e.kind === 'hook')) {
    const found = checkHook(entry.data, context);
    for (const message of [...found.problems, ...found.warnings]) warnings.push(`hooks: "${entry.packEntryId}": ${message}`);
  }

  // Creation methods (ruled 2026-10-25): what each choice says about races, and the methods it offers.
  const hasRaces = entries.some((e) => e.kind === 'race');
  for (const option of entries.filter((e) => e.kind === 'option' && e.data.ruleKey === 'creation-method')) {
    const choices = (Array.isArray(option.data.choices) ? option.data.choices : []).filter(isObject);
    const ids = choices.map((c) => String(c.id ?? ''));
    for (const choice of choices) {
      const where = `options: "${option.packEntryId}", choice "${String(choice.id ?? '')}"`;
      if (choice.races !== undefined && !['none', 'required', 'optional'].includes(String(choice.races))) {
        warnings.push(`${where}: races should be none, required or optional; it will be read as optional.`);
      }
      if (choice.races === 'required' && !hasRaces) {
        warnings.push(`${where}: says a race is required, but this pack has no races. Another attached pack must supply them, or the race step is skipped.`);
      }
      if (choice.methods !== undefined) {
        const methods = Array.isArray(choice.methods) ? choice.methods.map(String) : [];
        const unknown = methods.filter((m) => !ids.includes(m) || m === choice.id);
        if (!Array.isArray(choice.methods) || methods.length === 0) warnings.push(`${where}: methods should be a list of the option's other choice ids.`);
        else if (unknown.length > 0) warnings.push(`${where}: methods names ${unknown.map((m) => `"${m}"`).join(', ')}, which ${unknown.length === 1 ? "isn't" : "aren't"} another choice of this option.`);
      }
    }
  }

  // An empty classMaxLevels table sets no class limits for the race (a conversion may lift them on purpose).
  for (const race of entries.filter((e) => e.kind === 'race' && isObject(e.data.classMaxLevels) && Object.keys(e.data.classMaxLevels).length === 0)) {
    warnings.push(`races: "${race.packEntryId}": classMaxLevels is empty, so this race has no class limits; every class is offered.`);
  }

  // A class reaching other packs' races (pg-2, ruled 2026-11-03): an unknown race id or a clash is a warning.
  warnings.push(...classReachNotes(entries));
  // Class limits in one place, hard or soft (cs-3), and races' fields switched by an option (cs-5).
  warnings.push(...classLimitNotes(entries), ...raceOptionNotes(entries));

  // Default race (ruled 2026-10-26): a rules set's defaultRace names a race id; without one, guided creation asks
  // for a race even where the method says it's optional.
  const raceIds = new Set(entries.filter((e) => e.kind === 'race').map((e) => e.packEntryId));
  for (const rules of entries.filter((e) => e.kind === 'rulesSet' && e.data.defaultRace !== undefined)) {
    const named = rules.data.defaultRace;
    const where = `rulesSets: "${rules.packEntryId}"`;
    if (typeof named !== 'string' || !named.trim()) warnings.push(`${where}: defaultRace should be a race's id, like "race-reedfolk".`);
    else if (hasRaces && !raceIds.has(named)) warnings.push(`${where}: defaultRace names "${named}", which isn't one of this pack's races. Another attached pack must supply it.`);
  }

  // Parts and the setting a supplement was written for (sp-8, sp-9): what the checker notes, the preview too.
  const fileKey = new Map(Object.entries(PACK_PARTS).map(([part, kind]) => [kind as string, part]));
  const prefers = text(meta.prefers);
  const named = entries.map((e) => ({ key: fileKey.get(e.kind) ?? e.kind, name: e.name, kind: e.kind, data: e.data }));
  const kind = meta.kind === 'adventure' || meta.kind === 'homebrew' ? meta.kind : 'setting';
  warnings.push(...partNotes(parts?.parts, named, { id: text(meta.id), prefers, kind }));
  // What names a group (sp-10, sp-11): a pick-one holding other than one option, a pick-many member of another kind.
  warnings.push(...groupNotes(groups?.groups, named));

  const usedVersion2 = VERSION_2_PARTS.filter((part) => Array.isArray(file[part]) && (file[part] as unknown[]).length > 0);
  // Versions 1 to 4 are known (I5, #311; E-D1): version 3 keeps everything in 1 and 2, and its adventure parts are read
  // by the readers already built for them; version 4 keeps everything in 3, its place types in the new words (lb-18).
  const declared = file.formatVersion === 4 ? 4 : file.formatVersion === 3 ? 3 : file.formatVersion === 2 ? 2 : 1;
  if (file.formatVersion !== undefined && file.formatVersion !== 1 && file.formatVersion !== 2 && file.formatVersion !== 3 && file.formatVersion !== 4) {
    warnings.push(
      `The file says format version ${JSON.stringify(file.formatVersion)}, which ${BRAND.appName} doesn't know; it was read as version ${usedVersion2.length > 0 ? 2 : 1}. Check the entries before saving.`,
    );
  }
  if (declared === 1 && usedVersion2.length > 0) {
    warnings.push(
      `The file says format version 1 but uses version-2 parts (${usedVersion2.join(', ')}); it was read as version 2.`,
    );
  }

  // A creature's or a person's picture (PF6, packArt.ts): the art an `imageId` names, its alt and title kept on the entry.
  // The pictures in a place's book text (#2046): their words on the place's entry.
  entries.splice(0, entries.length, ...withBookPictures(withArtWords(entries, readNamedArt(file).art), readBookPictures(file)));
  // A level's picture for the players that players may not get (#2046; hard rule 5) is left out, and said.
  const levels = withoutGmPictures(entries, notForPlayers(file));
  entries.splice(0, entries.length, ...levels.entries);
  warnings.push(...levels.notes);
  const art = keptPictures(file);
  // The setting's printed character sheet (PRS2, printedSheet.ts): `printed` on a layout, and the pages it names.
  const printed = withPrintedSheets(entries, file);
  entries.splice(0, entries.length, ...printed.entries);
  warnings.push(...printed.notes);

  const counts: Partial<Record<EntryKind, number>> = {};
  for (const entry of entries) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;

  return {
    ok: true,
    pack: {
      meta: {
        name,
        version: text(meta.version),
        kind,
        formatVersion: declared === 4 || declared === 3 ? declared : declared === 2 || usedVersion2.length > 0 ? 2 : 1,
        source: text(meta.source),
        notes: text(meta.notes),
        extra: Object.fromEntries(Object.entries(meta).filter(([key]) => !KNOWN_META.includes(key) && !STORED_LISTS.includes(key))),
        ...(prefers ? { prefers } : {}),
        ...(text(meta.credits) ? { credits: text(meta.credits) } : {}),
        ...(changelog.changelog.length > 0 ? { changelog: changelog.changelog } : {}),
      },
      ...(parts ? { parts: parts.parts } : {}),
      ...(groups ? { groups: groups.groups } : {}),
      ...(downtime.downtime ? { downtime: downtime.downtime } : {}),
      entries,
      ...(art.length > 0 ? { art } : {}),
      ...(printed.sheet.length > 0 ? { sheet: printed.sheet } : {}),
      counts,
      warnings,
      problems,
    },
  };
}

/** The same value written the same way whatever order its keys are in (the database reorders them). Lists keep their order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(record[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

type Listed = { kind: EntryKind; packEntryId: string; name: string };
const key = (entry: { kind: string; packEntryId: string }) => `${entry.kind}/${entry.packEntryId}`;
const listed = (entry: PackEntry): Listed => ({ kind: entry.kind, packEntryId: entry.packEntryId, name: entry.name });

/**
 * What updating a pack from a newer file would add, rename, change and remove (matched by kind and id). An entry whose
 * `replaces` names a removed id of its kind is that entry renamed (spec supplement-import, #315; `replacedBy`, so an
 * old id two entries claim renames nothing): listed under `renamed`, neither added nor removed.
 */
export function comparePacks(
  before: PackEntry[],
  after: PackEntry[],
): { added: Listed[]; renamed: { from: Listed; to: Listed }[]; changed: Listed[]; removed: Listed[]; unchanged: number } {
  const old = new Map(before.map((entry) => [key(entry), entry]));
  const fresh = new Map(after.map((entry) => [key(entry), entry]));
  const renames = replacedBy(after);
  const renamed = before.flatMap((entry) => {
    const to = fresh.has(key(entry)) ? undefined : renames.get(key(entry));
    return to && !old.has(key(to)) ? [{ from: listed(entry), to: listed(to) }] : [];
  });
  const renamedTo = new Set(renamed.map((r) => key(r.to)));
  const renamedFrom = new Set(renamed.map((r) => key(r.from)));
  const added: Listed[] = [];
  const changed: Listed[] = [];
  let unchanged = 0;
  for (const entry of after) {
    const was = old.get(key(entry));
    if (!was) {
      if (!renamedTo.has(key(entry))) added.push(listed(entry));
    } else if (canonical(was.data) !== canonical(entry.data) || was.name !== entry.name) changed.push(listed(entry));
    else unchanged += 1;
  }
  const removed = before.filter((entry) => !fresh.has(key(entry)) && !renamedFrom.has(key(entry))).map(listed);
  return { added, renamed, changed, removed, unchanged };
}
