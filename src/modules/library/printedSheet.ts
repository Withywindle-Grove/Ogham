// A setting's own printed character sheet (PRS2 of spec print-sheets, G-321; 07, `printed`): a character layout
// (`fieldTemplates`) may carry `printed: { pages, boxes }`: the sheet's pages, each one of the pack's `images` of
// `type: "sheet"`, and the boxes the app writes in. This file reads it, once for the importer, the pack checker
// (scripts/pack-printed-sheet.mjs) and the page that prints (PRS4).
//
// The import keeps `printed` on the layout as the pack wrote it, less what can't be read (named, never an error), with
// each page's `file` beside its `imageId`, so an export can write the image back. The pictures go in `pack-files`
// under a name of their own (sheetPictureName, core/files.ts): players may read those and no other (hard rule 5).
import { ENCUMBRANCE_MODES, type EncumbranceMode } from '../../core/campaignSettings.ts';
import { ID } from './entryId.ts';
import type { PackEntry } from './packFile.ts';

/** The papers a page may have, in tenths of a point: its width and its height. */
export const PAPERS = { a4: { width: 5953, height: 8419 }, letter: { width: 6120, height: 7920 } } as const;
export type Paper = keyof typeof PAPERS;

/** What a box may show by one word (07, the table of `show`): a word, a number or the portrait. */
const FIGURES: readonly string[] = ['name', 'class', 'race', 'title', 'company', 'level', 'portrait', 'hp', 'hpMax', 'ac', 'acUnarmoured', 'attack', 'xp', 'xpNext', 'xpBonus', 'load', 'coinLoad'];
/** What a box may show that can run on to the extra page: a list, or the notes. */
const LISTS: readonly string[] = ['skills', 'traits', 'languages', 'spells', 'spellsReady', 'notes', 'worn', 'stowed', 'small', 'weapons', 'treasure', 'magicItems'];
/** What a box may show with a key after a dot: `scores.MUS`. */
const KEYED: readonly string[] = ['scores', 'abilityModifiers', 'saves', 'skills', 'attackAgainst', 'movement', 'coin'];

/** One picture of a printed sheet, as the import keeps it: the image's id and its path in the bundle. */
export interface SheetPicture {
  id: string;
  file: string;
}

export interface SheetPage {
  imageId: string;
  paper: Paper;
}

/** One thing a box shows; most boxes have one. */
export interface ShownThing {
  show: string;
  /** The words in bold before it; empty without any. */
  label: string;
  join: 'lines' | 'commas';
  /** `class` with the race or the title after it. */
  with: 'race' | 'title' | null;
  /** The skills' codes left out of `skills`. */
  except: string[];
  /** Only the number of a figure: "3" of "3-in-6", where the page prints the rest. */
  only: 'number' | null;
  /** A plain number has its sign: "+2" for "2". */
  sign: boolean;
}

export interface PrintedBox {
  /** The page it is on, from 1. */
  page: number;
  /** Tenths of a point, from the page's top left corner. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Empty for a box with a mark. */
  things: ShownThing[];
  /** A fixed mark in place of a thing, for a box to tick; empty without one. */
  mark: string;
  /** The part of a thing carried; both when the pack doesn't say. */
  part: 'name' | 'weight' | null;
  lines: 'one' | 'many';
  align: 'left' | 'center' | 'right';
  /** The largest letters, in points; null leaves it to the app. */
  size: number | null;
  /** What it prints when the app has no value; empty for nothing. */
  usual: string;
  /** Its heading on the extra page. */
  title: string;
  /** The choice it counts under, as on a layout's field (of-3). */
  option: unknown;
  /** The ways of counting load it counts under, the campaign's own and not a pack's choice; null for every way. */
  loadBy: EncumbranceMode[] | null;
}

export interface PrintedSheet {
  pages: SheetPage[];
  boxes: PrintedBox[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Whether what a box shows can run on to the extra page, and so needs a heading there. */
export const isPrintedList = (show: string): boolean => LISTS.includes(show);

/** What a `show` names: one of the app's words, a word with a key (`scores.MUS`), a field of the layout, or nothing. */
export function showNames(show: string, fieldKeys: ReadonlySet<string>): { head: string; key: string } | 'field' | null {
  if (FIGURES.includes(show) || LISTS.includes(show)) return { head: show, key: '' };
  const dot = show.indexOf('.');
  const head = show.slice(0, Math.max(dot, 0));
  if (KEYED.includes(head) && show.length > dot + 1) return { head, key: show.slice(dot + 1) };
  return fieldKeys.has(show) ? 'field' : null;
}

/** One of the words a key may have; the first when it has none. Any other is named in `notes` and read as the first. */
function oneOf<const Word extends string>(raw: Record<string, unknown>, key: string, known: readonly [Word, ...Word[]], where: string, notes: string[]): Word {
  const value = raw[key];
  const found = known.find((word) => word === value);
  if (value !== undefined && !found) notes.push(`${where}: ${key} is ${JSON.stringify(value)}; it can be ${known.map((w) => `"${w}"`).join(' or ')}, so it is read as "${known[0]}".`);
  return found ?? known[0];
}

/** Like `oneOf`, for a key with no word of its own to fall back on: null without it, or when it can't be read. */
function oneOrNone<const Word extends string>(raw: Record<string, unknown>, key: string, known: readonly Word[], where: string, notes: string[]): Word | null {
  const value = raw[key];
  const found = known.find((word) => word === value);
  if (value !== undefined && !found) notes.push(`${where}: ${key} is ${JSON.stringify(value)}; it can be ${known.map((w) => `"${w}"`).join(' or ')}, so it is left out.`);
  return found ?? null;
}

/** One box as read, or null when it can't be: no page, no place on it, or nothing to show. `notes` hears why. */
function readBox(raw: unknown, pages: number, where: string, notes: string[]): PrintedBox | null {
  const leftOut = (why: string) => {
    notes.push(`${where} ${why}; the box is left out.`);
    return null;
  };
  if (!isObject(raw)) return leftOut("isn't a box { page, box, show }");
  const page = raw.page;
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 1 || page > pages) return leftOut(`has page ${JSON.stringify(page) ?? '(none)'}; it should be a page of the sheet, 1 to ${pages}`);
  const place = listOf(raw.box);
  if (place.length !== 4 || !place.every((n) => Number.isInteger(n)) || (place[2] as number) <= 0 || (place[3] as number) <= 0) {
    return leftOut('needs box: four whole numbers in tenths of a point, [left, top, width, height]');
  }
  const [left, top, width, height] = place as [number, number, number, number];
  const mark = words(raw.mark);
  if (raw.mark !== undefined && (!mark || raw.show !== undefined)) return leftOut(mark ? 'has a mark and a show; it can have one of them' : `has mark ${JSON.stringify(raw.mark)}; it should be the letters to print`);
  const shown = mark ? [] : Array.isArray(raw.show) ? raw.show : [raw];
  if ((!mark && shown.length === 0) || !shown.every((thing) => isObject(thing) && words(thing.show))) return leftOut('needs show: what the app writes in it');
  const loadBy = raw.loadBy === undefined ? null : [raw.loadBy].flat().map((way) => ENCUMBRANCE_MODES.find((mode) => mode === way));
  if (loadBy && (loadBy.length === 0 || loadBy.includes(undefined))) return leftOut(`has loadBy ${JSON.stringify(raw.loadBy)}; it can be ${ENCUMBRANCE_MODES.map((mode) => `"${mode}"`).join(' or ')}, or a list of them`);
  // What stands on the box counts for each thing of its list that does not say otherwise.
  const { join, with: after, except, only, sign } = raw;
  const things = (shown as Record<string, unknown>[]).map((thing) => ({ join, with: after, except, only, sign, ...thing })).map((thing: Record<string, unknown>) => ({
    show: words(thing.show),
    label: words(thing.label),
    join: oneOf(thing, 'join', ['lines', 'commas'], where, notes),
    with: oneOrNone(thing, 'with', ['race', 'title'], where, notes),
    except: listOf(thing.except).map(words).filter(Boolean),
    only: oneOrNone(thing, 'only', ['number'], where, notes),
    sign: thing.sign === true,
  }));
  for (const thing of shown as Record<string, unknown>[]) if (thing.sign !== undefined && typeof thing.sign !== 'boolean') notes.push(`${where}: sign is ${JSON.stringify(thing.sign)}; it can be true or false, so it is left out.`);
  const size = typeof raw.size === 'number' && raw.size > 0 ? raw.size : null;
  if (raw.size !== undefined && size === null) notes.push(`${where}: size is ${JSON.stringify(raw.size)}; it should be the largest letters in points, so the app picks.`);
  return {
    page,
    left,
    top,
    width,
    height,
    things,
    mark,
    part: oneOrNone(raw, 'part', ['name', 'weight'], where, notes),
    lines: oneOf(raw, 'lines', ['one', 'many'], where, notes),
    align: mark && raw.align === undefined ? 'center' : oneOf(raw, 'align', ['left', 'center', 'right'], where, notes),
    size,
    usual: words(raw.usual),
    title: words(raw.title),
    option: raw.option,
    loadBy: loadBy as EncumbranceMode[] | null,
  };
}

/** A layout's `printed` as the import kept it: null without one, or when it has no page. Never throws on odd data. */
export function readPrintedSheet(layout: unknown): PrintedSheet | null {
  const printed = isObject(layout) && isObject(layout.printed) ? layout.printed : {};
  const pages = listOf(printed.pages).filter(isObject).map((page) => ({ imageId: words(page.imageId), paper: oneOf(page, 'paper', ['a4', 'letter'], '', []) }));
  if (pages.length === 0 || pages.some((page) => !page.imageId)) return null;
  return { pages, boxes: listOf(printed.boxes).flatMap((raw) => readBox(raw, pages.length, '', []) ?? []) };
}

/** The boxes that count in a campaign: the choice a box names is on (`inForce`), and load is counted in one of its ways. */
export const boxesInForce = (sheet: PrintedSheet, loadBy: EncumbranceMode, inForce: (option: unknown) => boolean): PrintedBox[] =>
  sheet.boxes.filter((box) => (box.option === undefined || inForce(box.option)) && (!box.loadBy || box.loadBy.includes(loadBy)));

/** The pack's `images` by id, the first of each id, as the maps' reader takes them (packMaps.ts). */
function imagesOf(file: unknown): Map<string, Record<string, unknown>> {
  const images = new Map<string, Record<string, unknown>>();
  for (const raw of listOf(isObject(file) ? file.images : [])) if (isObject(raw) && ID.test(words(raw.id)) && !images.has(words(raw.id))) images.set(words(raw.id), raw);
  return images;
}

/** `printed` as the import keeps it, or null when the sheet can't be printed: a page with no picture leaves out the whole. */
function keptPrinted(raw: unknown, images: ReadonlyMap<string, Record<string, unknown>>, where: string, notes: string[]): Record<string, unknown> | null {
  const leftOut = (why: string) => {
    notes.push(`${where}: printed ${why}; the printed sheet is left out.`);
    return null;
  };
  if (!isObject(raw)) return leftOut("isn't { pages, boxes }");
  const pages = listOf(raw.pages);
  if (pages.length === 0) return leftOut('has no pages');
  const kept: Record<string, unknown>[] = [];
  for (const [i, page] of pages.entries()) {
    const id = isObject(page) ? words(page.imageId) : '';
    if (!isObject(page) || !id) return leftOut(`page ${i + 1} has no imageId`);
    const image = images.get(id);
    if (!image) return leftOut(`page ${i + 1} names "${id}", which isn't one of this pack's images`);
    if (words(image.type) !== 'sheet') return leftOut(`page ${i + 1} names "${id}", which is of type "${words(image.type) || '(none)'}", not sheet`);
    if (!words(image.file)) return leftOut(`page ${i + 1} names "${id}", which has no file`);
    oneOf(page, 'paper', ['a4', 'letter'], `${where}: printed page ${i + 1}`, notes);
    kept.push({ ...page, imageId: id, file: words(image.file) });
  }
  if (!Array.isArray(raw.boxes)) notes.push(`${where}: printed has no list of boxes, so its pages print empty.`);
  const boxes = listOf(raw.boxes).filter((box, i) => readBox(box, pages.length, `${where}: printed box ${i + 1}`, notes) !== null);
  return { ...raw, pages: kept, boxes };
}

/**
 * The entries with each layout's `printed` as the import keeps it (left out when it can't be read), the pictures those
 * sheets need, each once, and what was off, one line each in the checker's words. Never throws on odd input.
 */
export function withPrintedSheets(entries: readonly PackEntry[], file: unknown): { entries: PackEntry[]; sheet: SheetPicture[]; notes: string[] } {
  const images = imagesOf(file);
  const notes: string[] = [];
  const read = entries.map((entry) => {
    if (entry.kind !== 'fieldTemplate' || entry.data.printed === undefined) return entry;
    const { printed: raw, ...data } = entry.data;
    const printed = keptPrinted(raw, images, `fieldTemplates: "${entry.packEntryId}"`, notes);
    return { ...entry, data: printed ? { ...data, printed } : data };
  });
  const sheet = sheetPictures(read);
  const named = new Set(sheet.map((picture) => picture.id));
  for (const [id, image] of images) if (words(image.type) === 'sheet' && !named.has(id)) notes.push(`images: "${id}" is a printed sheet's page that no layout prints on (fieldTemplates, printed), so it is left out.`);
  return { entries: read, sheet, notes };
}

/** The pictures of the printed sheets in a pack's entries, as the import kept them, each once. */
export function sheetPictures(entries: readonly Pick<PackEntry, 'kind' | 'data'>[]): SheetPicture[] {
  const pictures = new Map<string, SheetPicture>();
  for (const { kind, data } of entries) {
    if (kind !== 'fieldTemplate' || !isObject(data.printed)) continue;
    for (const page of listOf(data.printed.pages)) if (isObject(page) && words(page.imageId)) pictures.set(words(page.imageId), { id: words(page.imageId), file: words(page.file) });
  }
  return [...pictures.values()];
}

/** A layout's data without what the import added to it: each page's `file`, which is the image's own. */
export function withoutSheetFiles(data: Record<string, unknown>): Record<string, unknown> {
  if (!isObject(data.printed)) return data;
  const pages = listOf(data.printed.pages).map((page) => (isObject(page) ? Object.fromEntries(Object.entries(page).filter(([key]) => key !== 'file')) : page));
  return { ...data, printed: { ...data.printed, pages } };
}
