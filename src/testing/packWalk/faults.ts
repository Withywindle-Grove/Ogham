// What is wrong with a walked character (`npm run pack:walk`, #2867): what the pack asks for and gives (packShape.ts)
// beside what was asked and what stands on the character. Pure.
import { denominationsOf } from '../../modules/inventory/coinWords.ts';
import { entryByRef } from '../../modules/library/settingInPlay.ts';
import { extraLanguages, figuresAt, firstSpells, inForce, isRow, levelAsks, listsAsked, rows, weaponSkills, type PackSetting } from './packShape.ts';
import type { About, Fault, Place } from './report.ts';
import type { Seen, StepMade, Taken } from './walked.ts';

/** An entry's place in the files given. */
export type PlaceOf = (kind: string, id: string) => Place | undefined;
type Found = Omit<Fault, 'klass' | 'kindred' | 'level'>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** "+2", "−1" and "19" as numbers; a text that is none stays apart. */
const number = (shown: string): number | null => {
  const found = /^[+−-]?\d+/.exec(shown.trim());
  return found ? Number(found[0].replace('−', '-').replace('+', '')) : null;
};
const alike = (shown: string, said: string) => same(shown, said) || (number(shown) !== null && number(shown) === number(said));
const trimmed = (slots: readonly number[]) => slots.slice(0, slots.findLastIndex((n) => n > 0) + 1).join();

/** The attack, the saves, the Hit Dice and the spells a day against the class's own table. */
export function figureFaults(setting: PackSetting, seen: Seen): Found[] {
  const said = figuresAt(setting, seen.classId, seen.level);
  const faults: Found[] = [];
  if (said.attack.length > 0 && !said.attack.some((n) => number(seen.attack) === n)) faults.push({ kind: 'attack' });
  if (said.hitDice !== null && !same(seen.hitDice.replace(/\s/g, ''), said.hitDice.replace(/\s/g, ''))) faults.push({ kind: 'hit dice' });
  if (Object.entries(said.saves).some(([key, value]) => !alike(seen.saves[key] ?? '', value))) faults.push({ kind: 'save' });
  if (said.slots && trimmed(said.slots) !== trimmed(seen.slots)) faults.push({ kind: 'spells a day' });
  return faults;
}

/** The weapon skills not picked yet, by the pack's own count. */
const weaponsOwed = (setting: PackSetting, seen: Seen) => Math.max(0, weaponSkills(setting, seen, seen.level) - (Array.isArray(seen.weaponSkills) ? seen.weaponSkills.length : 0));

/** Something owed and said nowhere: neither asked nor under To finish. */
const unsaid = (found: readonly Found[], owed: readonly Found[]) => found.filter((f) => !owed.some((o) => o.kind === 'to finish' && o.about === f.about && JSON.stringify(o.list) === JSON.stringify(f.list)));

/** A weapon skill owed that To finish does not list. */
const weaponFaults = (setting: PackSetting, seen: Seen): Found[] => (weaponsOwed(setting, seen) > 0 && !seen.toFinish.includes('weaponSkills') ? [{ kind: 'not asked', about: 'weapon skill' }] : []);

const OWED: Readonly<Record<string, About>> = {
  spells: 'spell',
  'spells:first': 'spell',
  'spells:known': 'minor spell',
  'spells:kindred': 'power',
  'spells:list': 'spell list',
  languages: 'language',
  'languages:class': 'language',
  weaponSkills: 'weapon skill',
  expertise: 'skill points',
  patron: 'patron',
  details: 'details',
  gear: 'gear',
  'earlier:roll': 'roll',
  'earlier:growth': 'growth',
};

/**
 * What To finish still lists, though the walk answered all it was asked. A weapon skill that a level brings is right
 * there: To finish is where the app asks for it.
 */
export const owedFaults = (setting: PackSetting, seen: Seen, placeOf: PlaceOf): Found[] =>
  seen.toFinish.filter((id) => id !== 'weaponSkills' || weaponsOwed(setting, seen) === 0).map((id) => {
    const list = placeOf('traitList', id);
    return list ? { kind: 'to finish', list } : { kind: 'to finish', about: OWED[id] ?? 'another choice' };
  });

/** What creation left unasked. */
export function creationFaults(setting: PackSetting, steps: readonly StepMade[], seen: Seen, placeOf: PlaceOf): Found[] {
  const faults: Found[] = [];
  const listOf = (title: string) => inForce(setting, 'traitList').find((l) => same(l.name, title));
  for (const step of steps.filter((s) => s.putOff)) {
    const list = listOf(step.title);
    faults.push({ kind: 'put off', ...(list ? { list: placeOf('traitList', list.packEntryId) } : { about: 'another choice' as const }) } as Found);
  }
  for (const { listId, count } of listsAsked(setting, seen, 1)) {
    const list = entryByRef(inForce(setting, 'traitList'), 'traitList', listId)!;
    const step = steps.find((s) => same(s.title, list.name));
    const short = step && !step.putOff && list.data.distinct === true && step.picked.length < count;
    if (!step || short) faults.push({ kind: 'not asked', ...(short ? { about: 'a pick of a list' as const } : {}), list: placeOf('traitList', listId)! });
  }
  if (seen.book.length < firstSpells(setting, seen)) faults.push({ kind: 'not asked', about: 'spell' });
  if (seen.languages < extraLanguages(setting, seen.scores)) faults.push({ kind: 'not asked', about: 'language' });
  const owed = owedFaults(setting, seen, placeOf);
  return [...unsaid(faults, owed), ...weaponFaults(setting, seen), ...owed];
}

/** The app's own names of a level's choices (levelUpPreview.ts); the rest stand under a name of the pack. */
const named = (name: string): About | null => (/^Learn /.test(name) ? 'spell' : same(name, 'Languages') ? 'language' : null);

/** What a level left unasked: by name for a list, a spell and a language, and by number for the rest. */
export function levelFaults(setting: PackSetting, taken: Taken, before: Seen, seen: Seen, placeOf: PlaceOf): Found[] {
  const left = [...taken.asked];
  const take = (fits: (name: string) => boolean) => {
    const at = left.findIndex(fits);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  };
  const faults: Found[] = [];
  for (const { listId } of listsAsked(setting, before, taken.level)) {
    const list = entryByRef(inForce(setting, 'traitList'), 'traitList', listId)!;
    if (!take((name) => same(name, list.name))) faults.push({ kind: 'not asked', list: placeOf('traitList', listId)! });
  }
  const asks = levelAsks(setting, before, taken.level, before.book);
  for (const about of ['spell', 'language'] as const) if (asks.includes(about) && !take((name) => named(name) === about)) faults.push({ kind: 'not asked', about });
  for (const about of asks.filter((a) => a !== 'spell' && a !== 'language')) if (!take((name) => named(name) === null)) faults.push({ kind: 'not asked', about });
  const owed = owedFaults(setting, seen, placeOf);
  return [...unsaid(faults, owed), ...weaponFaults(setting, seen), ...owed];
}

/** The coin that creation left is in the purse, whole, in coins of any kind. */
export function coinFaults(setting: PackSetting, seen: Seen): Found[] {
  const record = isRow(seen.creation) ? seen.creation : {};
  if (typeof record.startingMoney !== 'number') return [];
  const worth = isRow(record.moneyCoin) && typeof record.moneyCoin.valueInBase === 'number' ? record.moneyCoin.valueInBase : 1;
  const gifts = isRow(record.traitMoney) ? Object.values(record.traitMoney).reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0) : 0;
  const left = (record.startingMoney + gifts) * worth - (typeof record.spentBase === 'number' ? record.spentBase : 0);
  const coins = denominationsOf(setting.rulesSets);
  const own: Record<string, number> = isRow(record.moneyCoin) ? { [String(record.moneyCoin.key)]: worth } : {};
  const values = new Map<string, number>([...Object.entries(own), ...coins.map((c): [string, number] => [c.key, c.valueInBase ?? 0])]);
  const held = Object.entries(seen.coins).reduce((n, [key, count]) => n + count * (values.get(key) ?? 0), 0);
  const smallest = Math.min(...[...values.values()].filter((v) => v > 0), worth);
  return left >= smallest && (held > left || left - held >= smallest) ? [{ kind: 'starting coin' }] : [];
}

interface Looked {
  faults: Found[];
  /** How many picks were looked for, and how many have no entry of their own. */
  picks: number;
  unread: number;
}

/** What was picked stands on the character: each name, and what a kit or a list's entry brings with it. */
export function pickFaults(setting: PackSetting, steps: readonly { title: string; picked: readonly string[] }[], seen: Seen): Looked {
  const on = (names: readonly string[]) => names.some((n) => n && seen.words.includes(n.toLowerCase()));
  const byName = (kind: string, name: string) => inForce(setting, kind).filter((e) => same(e.name, name));
  const languages = setting.rulesSets.flatMap((r) => (isRow(r.languages) ? rows(r.languages.list) : []));
  const missing = new Map<About, number>();
  let picks = 0;
  let unread = 0;
  const look = (about: About, names: readonly string[]) => {
    picks += 1;
    if (!on(names)) missing.set(about, (missing.get(about) ?? 0) + 1);
  };
  /** The plain lines of a kit or an entry: one that its kindred's size or an "or" changes is not looked for. */
  const gear = (lines: unknown) => {
    for (const line of rows(lines)) {
      const item = entryByRef(setting.all, 'item', line.itemId);
      if (item && !('ifSize' in line) && !('oneOf' in line) && !('armourSubstitutes' in (raceOf(setting, seen) ?? {}))) look('gear', [item.name]);
    }
  };
  for (const { title, picked } of steps) {
    const lists = inForce(setting, 'traitList').filter((l) => same(l.name, title));
    for (const name of picked) {
      const entry = lists.flatMap((l) => rows(l.data.entries)).find((e) => typeof e.name === 'string' && same(e.name, name));
      const spell = byName('spell', name)[0];
      const kit = byName('startingKit', name)[0];
      const item = byName('item', name)[0];
      const language = languages.find((l) => typeof l.name === 'string' && same(l.name, name));
      if (entry) {
        look('a pick of a list', [name, `|${String(entry.id)}|`]);
        gear(entry.items);
      } else if (spell) look('spell', [name, spell.packEntryId]);
      else if (kit) gear(kit.data.items);
      else if (language) look('language', [name]);
      // A weapon skill is kept under the weapon's id, a thing under its name.
      else if (item) look('gear', [name, item.packEntryId]);
      else unread += 1;
    }
  }
  return { faults: [...missing.keys()].map((about) => ({ kind: 'not on the character', about })), picks, unread };
}

const raceOf = (setting: PackSetting, seen: Seen) => entryByRef(setting.all, 'race', seen.raceId)?.data;
