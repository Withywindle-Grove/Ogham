// Confirm on the level-up preview (the level-up loop, LU12b, #834; spec docs/specs/level-up-loop.md, "The commands",
// `level.confirm` and Undo; rulings lu-25, lu-26, lu-31, lu-32; page 75, frames 75-F1 and 75-F2, approved 2026-12-08,
// redrawn 2026-12-17):
//   levelConfirmOf: what `level.confirm` takes, from the preview and the picks made on it. The picks go on the level-up
//     record as made (so Undo reopens the preview with them) with the gains in words for the log line (`words`).
//   picksOfRecord: the picks an undone record kept, as the preview opens with them again (lu-31), its spells only while
//     the level still offers them (#2607).
//   levelToastWords, levelToastGains: the toast's words after Confirm (75-F1).
// The reads the preview makes as it opens are `loadLevelTaking` (src/modules/characters/levelTaking.ts).
import { languageList, languageText } from '../modules/characters/creationGuide.ts';
import type { Expertise } from '../modules/characters/expertise.ts';
import type { LevelRollStep } from '../modules/characters/levelRoll.ts';
import type { LevelUpPreview } from '../modules/characters/levelUpPreview.ts';
import type { LevelLeft } from '../modules/characters/levelConfirm.ts';
import type { LevelConfirm, LevellingCharacter, LevelUpRecord } from '../modules/characters/levelUpData.ts';
import { addTraitOther, tapTraitPick, traitPicksOf as fieldPicksOf, traitValues, type TraitList, type TraitPick, type TraitStep } from '../modules/characters/traitLists.ts';
import { hpFromRoll } from '../modules/characters/whoTheyAre.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** The hit points the level brings: the roll worked out, a set gain, or none (the GM gives them: 0 here). */
export function hpGainOf(preview: LevelUpPreview, picks: LevelUpPicks): { gain: number; roll: number | null } {
  if (preview.hp.kind === 'set') return { gain: preview.hp.gain, roll: null };
  if (preview.hp.kind === 'none') return { gain: 0, roll: null };
  const gain = hpFromRoll(picks.hp.text, preview.hp.rule);
  const roll = /^\s*\d+\s*$/.test(picks.hp.text) ? Number(picks.hp.text.trim()) : null;
  return { gain: gain ?? 0, roll };
}

/** "Hit points 22 → 25", or null when the character's hit points aren't known. */
export function hpChangeWords(before: number | null, gain: number): string | null {
  return before === null ? null : `Hit points ${before} → ${before + gain}`;
}

/** The new abilities' words, a garb tier by its patron and tier. */
const newGains = (preview: LevelUpPreview): string[] => preview.abilities.filter((a) => a.tag === 'New').map((a) => (a.from === 'garb' ? (a.garb ?? 'Garb') : a.name));

/**
 * What the level brought, in words, in the preview's order: the new abilities, then each choice as made. A garb tier is
 * named by its patron and tier, never by its items: the record's words reach the owner, and an item the GM's device
 * names truly may be one the owner hasn't identified yet (hard rule 5; review of #1049 delta 2, Important 1).
 */
export function levelGains(preview: LevelUpPreview, made: readonly (string | null)[]): string[] {
  return [...newGains(preview), ...made.filter((m): m is string => m !== null)];
}

/**
 * The gains as the toast says them (75-F1): as `levelGains`, but a choice made is shortened to the pick alone ("Fen
 * knack: Reed-step" → "Reed-step"). Only a choice made is shortened, never an ability's or a garb's words, so a patron
 * whose name holds ": " keeps its whole name (#1378; level-up sitting C, 18 Dec 2026, question 6).
 */
export function levelToastGains(preview: LevelUpPreview, made: readonly (string | null)[]): string[] {
  // `made` runs in the preview's choices' order, each "<choice's name>: <pick>": cut by that name, so a pick whose own
  // words hold ": " stays whole (review of PR 1440, nit 2).
  const picked = made.map((m, i) => {
    if (m === null) return null;
    const head = `${preview.choices[i]?.name ?? ''}: `;
    return m.startsWith(head) ? m.slice(head.length) : m;
  });
  return [...newGains(preview), ...picked.filter((m): m is string => m !== null)];
}

/**
 * The garb the level reaches (lu-27; #1329; review of #1049 delta, Important 1): the library entry id (`entryId`, the id
 * `copyOf` gives an item line) of each item of the garb tiers the preview shows New, through the setting's items. An
 * item an Update renamed is sent by its own entry: the database follows the rename too (#1356, #1646), but it counts
 * every attached copy, so an old id two items claim, one of them kept from this device, is refused there though found
 * here. `ownIdsOnly` leaves the renamed ones out, for the try after that refusal (`GARB_REFUSED`). An item this device
 * can't find is left out (the database takes library entry ids only), and one named twice goes once (#1729).
 */
export function levelGarbOf(preview: LevelUpPreview, items: readonly ResolvedEntry[], ownIdsOnly = false): string[] {
  const ids = preview.abilities
    .filter((a) => a.from === 'garb')
    .flatMap((a) => a.itemIds ?? [])
    .flatMap((id) => {
      const found = entryByRef(items, 'item', id);
      return found?.entryId && (!ownIdsOnly || found.packEntryId === id) ? [found.entryId] : [];
    });
  return [...new Set(ids)];
}

/**
 * The database's words when it refuses an item of a level's garb (`public.confirm_level`; nothing is written): it is no
 * patron's, or not this character's patron's (words it also says of other picks, which it then refuses again).
 */
const GARB_REFUSED: readonly string[] = ["That item isn't in this campaign's setting rules.", "The level's picks don't fit."];

/**
 * Sends the level with its garb; where the database refuses the garb and some of it was found through a rename, sends it
 * once more without the renamed items (all of them: the answer names none), so a rename the database can't settle never
 * refuses the whole level (#1646). Any other failure, a lost answer too, is never sent again.
 */
export async function sendWithGarb<R extends { ok: true } | { ok: false; message: string }>(preview: LevelUpPreview, items: readonly ResolvedEntry[], send: (garb: readonly string[]) => Promise<R>): Promise<R> {
  const garb = levelGarbOf(preview, items);
  const done = await send(garb);
  if (done.ok || !GARB_REFUSED.includes(done.message)) return done;
  const sure = levelGarbOf(preview, items, true);
  return sure.length < garb.length ? send(sure) : done;
}

/**
 * What `level.confirm` takes (lu-26): the next level of the first class, its hit points, and the picks as made, with
 * the gains in words. The sheet works its figures out from the level (`characterFigures`), so none is written into the
 * character's own fields, where it would stand as an edit of the player's; the one thing written there is a trait-list
 * pick, into the sheet field that keeps the list (`traitFields`, #1352), which the level's Undo puts back.
 */
export function levelConfirmOf({
  who,
  preview,
  picks,
  gains,
  trainingId,
  figures = {},
  garb = [],
  rolled = [],
  book = [],
  left,
}: {
  who: LevellingCharacter;
  preview: LevelUpPreview;
  picks: LevelUpPicks;
  /** The level's gains in words (`levelGains`), for the log line. */
  gains: readonly string[];
  trainingId: string | null;
  /** The sheet fields the level's trait-list picks are written into (`traitFields`); left out, none. */
  figures?: Record<string, string>;
  /** The garb's library entry ids (`levelGarbOf`); left out, none. */
  garb?: readonly string[];
  /** The spells the class's roll gave (#2569; `levelRolled`); left out, none. */
  rolled?: readonly string[];
  /** The spells the character has: the database keeps each once, so one rolled again stays in the level's record alone. */
  book?: unknown;
  /** What the sheet's foot and the gate say is left (lu-25): the command refuses while any is. */
  left?: LevelLeft;
}): LevelConfirm {
  const hp = hpGainOf(preview, picks);
  const fresh = [...new Set(rolled)].filter((id) => ![...strings(book), ...picks.spells, ...picks.cantrips].includes(id));
  const kept: Record<string, unknown> = {
    ...(preview.hp.kind === 'roll' ? { hp: picks.hp.text.trim() } : {}),
    traits: picks.traits,
    // The database adds these to the character's spells, the roll's new ones too (#2569); `roll` tells them apart again.
    spells: [...picks.spells, ...fresh],
    cantrips: [...picks.cantrips],
    ...(picks.roll ? { roll: { steps: picks.roll, spells: [...rolled], added: fresh } } : {}),
    ...(picks.language ? { language: picks.language } : {}),
    // The database adds it to the growths in the character's details.
    ...(picks.growth ? { growth: [picks.growth] } : {}),
    ...(picks.expertise ? { expertise: picks.expertise } : {}),
    words: [...gains],
  };
  return {
    character: who,
    classIndex: 0,
    level: preview.to,
    hpGain: hp.gain,
    ...(hp.roll !== null ? { hpRoll: hp.roll } : {}),
    figures: { ...figures },
    picks: kept,
    ...(trainingId ? { trainingId } : {}),
    ...(garb.length > 0 ? { garb: [...garb] } : {}),
    ...(left ? { left } : {}),
  };
}

/** The picks a list holds on the sheet from earlier levels, by the list's id (#2107: a second choice is not taken again). */
export function heldTraits(steps: readonly TraitStep[], fields: unknown): (listId: string) => TraitPick[] {
  const held = isRecord(fields) ? fields : {};
  return (listId) => steps.filter((s) => s.id === listId).flatMap((s) => fieldPicksOf(s, held[s.field.key]));
}

/**
 * The sheet fields a level's trait-list picks go into (#1352): for each list picked whose sheet field the campaign has
 * (`traitSteps`), the field's value with the new picks after those it holds, as a list rolled more than once keeps
 * them (pf-16, "; "). A list no field keeps writes nothing (the pick stays on the record, the toast and the log).
 */
export function traitFields(steps: readonly TraitStep[], fields: unknown, traits: Readonly<Record<string, readonly TraitPick[]>>): Record<string, string> {
  const held = isRecord(fields) ? fields : {};
  const out: Record<string, string> = {};
  for (const [listId, picks] of Object.entries(traits)) {
    const step = steps.find((s) => s.id === listId);
    if (!step || picks.length === 0) continue;
    out[step.field.key] = traitValues(step, [...fieldPicksOf(step, held[step.field.key]), ...picks]);
  }
  return out;
}

/** A trait pick as the record kept it: an entry's id with its second choice, or a typed name and note. */
function traitPicksOf(value: unknown): TraitPick[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p): TraitPick[] => {
    if (!isRecord(p)) return [];
    if (typeof p.entryId === 'string') return [{ entryId: p.entryId, ...(typeof p.choice === 'string' ? { choice: p.choice } : {}) }];
    return typeof p.other === 'string' ? [{ other: p.other, note: typeof p.note === 'string' ? p.note : '' }] : [];
  });
}

/** The class's roll as the record kept it (#2569): the rows tapped, and the spells they added to the character's. */
function rollOf(value: unknown): { steps: LevelRollStep[]; added: string[] } | null {
  if (!isRecord(value) || !Array.isArray(value.steps)) return null;
  const steps = value.steps.flatMap((s): LevelRollStep[] => (isRecord(s) && typeof s.table === 'string' && typeof s.row === 'string' ? [{ table: s.table, row: s.row }] : []));
  return steps.length > 0 ? { steps, added: strings(value.added) } : null;
}

/**
 * The languages field with the level's language after those it holds (#2569), by the field's key; nothing where the
 * campaign has no such field, or none was picked. `name` says a pick in words.
 */
export function languageField(key: string | undefined, fields: unknown, language: string | null): Record<string, string> {
  if (!key || !language) return {};
  const held = isRecord(fields) ? languageList(fields[key]) : [];
  return { [key]: languageText([...held, language]) };
}

/** The spells, known powers and languages a level offers (the pickers' plans, `levelUpFor`). */
export interface OfferedSpells {
  spells: readonly string[];
  /** The spells of each spell level and how many the level gives of it, where the class's book counts so (clw-1); left out, one count for all. */
  eachLevel?: readonly { ids: readonly string[]; count: number }[];
  cantrips: readonly string[];
  /** The languages to pick from; none: the level asks for none. */
  languages?: TraitList | null;
  /** The trait lists of the level's choices by id, and what the character holds of each (`heldTraits`). */
  traitList?: (listId: string) => TraitList | undefined;
  traitHeld?: (listId: string) => readonly TraitPick[];
}

/**
 * The picks an undone level's record kept, as the preview opens with them again (lu-31). A spell or known power comes
 * back only while the level still offers it, and no more than its choice asks for (#2607): one the character has since
 * got another way, or whose choice is gone, would go into the book unseen. So would a language the sheet has since got,
 * and a trait whose list the level no longer asks for, or that an earlier level's pick has since taken.
 */
export function picksOfRecord(record: Pick<LevelUpRecord, 'picks'>, preview: LevelUpPreview, offered: OfferedSpells): LevelUpPicks {
  const still = (kind: 'spell' | 'known', kept: unknown, ids: readonly string[]) =>
    strings(kept)
      .filter((id) => ids.includes(id))
      .slice(0, preview.choices.find((c) => c.kind === kind)?.count ?? 0);
  const picks = record.picks;
  const traits: Record<string, TraitPick[]> = {};
  for (const { listId } of preview.choices.flatMap((c) => (c.kind === 'trait' ? [c] : []))) {
    const list = offered.traitList?.(listId);
    const held = offered.traitHeld?.(listId) ?? [];
    // Each pick against what is held, not against the others: they stood together when the level was taken.
    const free = (p: TraitPick) => {
      if (!list) return false;
      if ('other' in p) return !('problem' in addTraitOther(list, [], p.other, p.note, held));
      return list.entries.some((e) => e.id === p.entryId) && !('problem' in tapTraitPick(list, [], p.entryId, held));
    };
    const back = isRecord(picks.traits) ? traitPicksOf(picks.traits[listId]).filter(free) : [];
    if (back.length > 0) traits[listId] = back;
  }
  const roll = rollOf(picks.roll);
  const tongues = offered.languages;
  const language = traitPicksOf(picks.language).filter((p) => !!tongues && ('other' in p ? !('problem' in addTraitOther(tongues, [], p.other, p.note)) : tongues.entries.some((e) => e.id === p.entryId)));
  // Only where the level still asks for one (the kindred may have changed since).
  const growth = preview.choices.some((c) => c.kind === 'growth') ? strings(picks.growth)[0] : undefined;
  const hpText = typeof picks.hp === 'string' ? picks.hp : null;
  return {
    hp: preview.hp.kind === 'roll' ? (hpText ? { text: hpText, touched: true } : { text: String(preview.hp.average), touched: false }) : { text: '', touched: false },
    traits,
    spells: still('spell', keptOfEach(strings(picks.spells).filter((id) => !roll?.added.includes(id)), offered.eachLevel), offered.spells),
    cantrips: still('known', picks.cantrips, offered.cantrips),
    expertise: isRecord(picks.expertise) ? (picks.expertise as unknown as Expertise) : null,
    ...(roll ? { roll: roll.steps } : {}),
    ...(language.length > 0 ? { language } : {}),
    ...(growth ? { growth } : {}),
  };
}

/** The spells kept of each spell level: no more than the level gives of it (clw-1), so a record from before the count falls short and asks again. */
const keptOfEach = (kept: string[], eachLevel: OfferedSpells['eachLevel']): string[] => (eachLevel ? eachLevel.flatMap((g) => kept.filter((id) => g.ids.includes(id)).slice(0, g.count)) : kept);

/** The toast after Confirm (75-F1): "Wren reached level 4. Hit points 22 → 25, Beacon call, Reed-step." */
export function levelToastWords(name: string, level: number, hpChange: string | null, gains: readonly string[]): string {
  const after = [hpChange, ...gains].filter((w): w is string => !!w);
  return after.length > 0 ? `${name} reached level ${level}. ${after.join(', ')}.` : `${name} reached level ${level}.`;
}

/** The picks made on the sheet: what Confirm hands on (`levelConfirmOf` sends them with `level.confirm`). */
export interface LevelUpPicks {
  /** The hit point roll as typed, and whether the player touched it (the average left as it was is not a roll yet). */
  hp: { text: string; touched: boolean };
  /** Each trait list's picks, by list id. */
  traits: Record<string, TraitPick[]>;
  /** The spells learned at this level, and the new cantrips. */
  spells: string[];
  cantrips: string[];
  /** The expertise points, all of them (the saved ones with the new); null until spent. */
  expertise: Expertise | null;
  /** The rows tapped of the class's roll (#2569), table by table; left out, not rolled yet. */
  roll?: LevelRollStep[];
  /** The language picked (#2569); left out, none yet. */
  language?: TraitPick[];
  /** The growth rolled, in its table's words (#2569); left out, not rolled yet. */
  growth?: string;
}
