// What a pack asks for and gives, read straight from its entries (`npm run pack:walk`, #2867; docs/07-content-packs.md).
// On purpose it does not call the app's own readers of creation and of level up: a walk that asked them would agree with
// their faults. It does take the setting's entries as the campaign has them in force (options, patches and overlays
// applied), which the app works out. Pure; it gives ids and numbers, never a text for a report.
import { optionSpecOn } from '../../modules/library/optionGate.ts';
import { entryByRef, type CampaignSetting } from '../../modules/library/settingInPlay.ts';

type Row = Record<string, unknown>;
export const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
export const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : []);
const words = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim());
const whole = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

export type PackSetting = Pick<CampaignSetting, 'all' | 'choices' | 'rulesSets'>;
type Entry = PackSetting['all'][number];

/** The entries of a kind in force: none that an option switches off. */
export const inForce = (setting: PackSetting, kind: string): Entry[] => setting.all.filter((e) => e.kind === kind && !e.optionOff && optionSpecOn(e.data.option, setting.choices ?? {}));
const entry = (setting: PackSetting, kind: string, id: unknown): Entry | undefined => entryByRef(setting.all, kind, id);
const idsOf = (e: Entry | undefined): string[] => (e ? [e.packEntryId, ...words(e.data.replaces)] : []);

/** Who is walked. */
export interface Walker {
  classId: string;
  raceId: string | null;
  scores: Readonly<Record<string, number>>;
}

/** The class's row in force at a level: the highest at or below it. */
function rowAt(list: unknown, level: number): Row | null {
  return rows(list).filter((r) => whole(r.level) > 0 && whole(r.level) <= level).sort((a, b) => whole(b.level) - whole(a.level))[0] ?? null;
}

export interface Figures {
  /** Any of the row's own ways to write the attack; empty where it writes none. */
  attack: number[];
  hitDice: string | null;
  saves: Record<string, string>;
  slots: number[] | null;
}

/** What the class's own table says for a level. */
export function figuresAt(setting: PackSetting, classId: string, level: number): Figures {
  const row = rowAt(entry(setting, 'class', classId)?.data.progression, level) ?? {};
  return {
    attack: [row.attack, row.attackBonus, row.thac0].filter((n): n is number => typeof n === 'number'),
    hitDice: typeof row.hitDice === 'string' || typeof row.hitDice === 'number' ? String(row.hitDice) : null,
    saves: isRow(row.saves) ? Object.fromEntries(Object.entries(row.saves).filter(([, v]) => typeof v === 'number' || typeof v === 'string').map(([k, v]) => [k, String(v)])) : {},
    slots: Array.isArray(row.spellSlots) ? row.spellSlots.map(whole) : null,
  };
}

/** The highest level for a class and a kindred: the class's own, the kindred's for that class, else the table's last row. */
export function topLevel(setting: PackSetting, { classId, raceId }: Pick<Walker, 'classId' | 'raceId'>): number {
  const klass = entry(setting, 'class', classId);
  const limits = entry(setting, 'race', raceId)?.data.classMaxLevels;
  const limit = isRow(limits) ? idsOf(klass).map((id) => limits[id]).find((v) => v !== undefined) : undefined;
  const last = Math.max(1, ...rows(klass?.data.progression).map((r) => whole(r.level)));
  return Math.min(...[whole(klass?.data.maxLevel), whole(isRow(limit) ? limit.maxLevel : limit)].filter((n) => n > 0).concat(whole(klass?.data.maxLevel) ? [] : [last]));
}

/** A trait list the walker owes a pick of: its id, and how many picks. */
export interface ListAsked {
  listId: string;
  count: number;
}

/** The sheet's fields that a list feeds, and whether a character of this class and kindred has each. */
function fieldsFed(setting: PackSetting, { classId, raceId }: Pick<Walker, 'classId' | 'raceId'>) {
  const klass = idsOf(entry(setting, 'class', classId));
  const race = idsOf(entry(setting, 'race', raceId));
  const open = (only: unknown, mine: string[]) => words(only).length === 0 || words(only).some((id) => mine.includes(id));
  return inForce(setting, 'fieldTemplate').flatMap((t) =>
    rows(t.data.fields)
      .filter((f) => typeof f.from === 'string' && optionSpecOn(f.option, setting.choices ?? {}) && open(f.forClasses, klass) && open(f.forRaces, race))
      .map((f) => ({ ids: (f.from as string).includes('{race}') ? race.map((id) => (f.from as string).replace('{race}', id)) : [f.from as string], perRace: (f.from as string).includes('{race}'), atCreation: f.atCreation !== false })),
  );
}

/** The lists with a pick at each level listed (`atLevels`), for this class. */
const setLevels = (list: Entry) => (Array.isArray(list.data.atLevels) ? list.data.atLevels.map(whole).filter(Boolean) : []);

/** The lists that ask for a pick at creation (level 1), or at a later level. */
export function listsAsked(setting: PackSetting, who: Pick<Walker, 'classId' | 'raceId'>, level: number): ListAsked[] {
  const klass = idsOf(entry(setting, 'class', who.classId));
  const race = idsOf(entry(setting, 'race', who.raceId));
  const fed = fieldsFed(setting, who);
  return inForce(setting, 'traitList').flatMap((list) => {
    if (rows(list.data.entries).length === 0 || words(list.data.excludeRaces).some((id) => race.includes(id))) return [];
    const levels = setLevels(list);
    if (levels.length > 0) {
      const mine = words(list.data.forClasses).length === 0 || words(list.data.forClasses).some((id) => klass.includes(id));
      return mine && levels.includes(level) ? [{ listId: list.packEntryId, count: 1 }] : [];
    }
    const asked = level === 1 && fed.some((f) => f.atCreation && f.ids.some((id) => idsOf(list).includes(id)));
    return asked ? [{ listId: list.packEntryId, count: whole(list.data.rolls) || 1 }] : [];
  });
}

/** Lists another entry's pick opens (`choose.from`), or a table or a rule names: they are asked there, not as a step. */
export function listsNamedElsewhere(setting: PackSetting): Set<string> {
  const found = new Set<string>();
  const look = (value: unknown, key: string): void => {
    if (typeof value === 'string' && key !== 'id' && key !== 'replaces') found.add(value);
    else if (Array.isArray(value)) value.forEach((v) => look(v, key));
    else if (isRow(value)) Object.entries(value).forEach(([k, v]) => look(v, k));
  };
  for (const e of setting.all) if (e.kind !== 'fieldTemplate') look(e.data, '');
  return found;
}

/** Whether the kindred's own gifts count: a class that is this kindred has its own in their place. */
function raceCounts(setting: PackSetting, { classId, raceId }: Pick<Walker, 'classId' | 'raceId'>): Row | null {
  const race = entry(setting, 'race', raceId);
  const klass = entry(setting, 'class', classId)?.data;
  const replaced = typeof klass?.race === 'string' && idsOf(race).includes(klass.race) && klass.replacesRaceTraits !== false;
  return race && !replaced ? race.data : null;
}

/** How many spells of these list levels are in force. */
function spellsOn(setting: PackSetting, listId: unknown, levels: (level: number) => boolean): string[] {
  const list = entry(setting, 'spellList', listId);
  const on = new Set(inForce(setting, 'spell').flatMap(idsOf));
  return rows(list?.data.levels).filter((l) => levels(typeof l.level === 'number' ? l.level : 0)).flatMap((l) => words(l.spells)).filter((id) => on.has(id));
}

/** The fewest spells that stand in the book of a new character: given, picked and known ones, and one for its rolls. */
export function firstSpells(setting: PackSetting, who: Pick<Walker, 'classId' | 'raceId'>): number {
  const casting = entry(setting, 'class', who.classId)?.data.spellcasting;
  const mine = isRow(casting) && (whole(casting.fromLevel) || 1) <= 1 ? casting : null;
  const given = new Set<string>();
  let more = 0;
  let rolls = 0;
  const add = (first: unknown) => {
    if (!isRow(first)) return;
    words(first.given ?? []).forEach((id) => given.add(id));
    rolls += words(first.rollTable ?? []).length;
  };
  if (mine) {
    add(mine.firstSpells);
    if (isRow(mine.firstSpells) && typeof mine.listId === 'string') {
      const lowest = Math.min(...rows(entry(setting, 'spellList', mine.listId)?.data.levels).map((l) => whole(l.level)).filter(Boolean), 99);
      const left = spellsOn(setting, mine.listId, (l) => l === lowest).filter((id) => !given.has(id));
      more += Math.min(whole(mine.firstSpells.choose), left.length);
    }
    more += knownNew(setting, mine, 1);
  }
  add(raceCounts(setting, who)?.firstSpells);
  return given.size + more > 0 ? given.size + more : Math.min(rolls, 1);
}

/** The minor spells a level adds (`known.byLevel`), no more than their list holds. */
function knownNew(setting: PackSetting, casting: Row, level: number): number {
  const known = casting.known;
  if (!isRow(known) || !optionSpecOn(known.option, setting.choices ?? {})) return 0;
  const at = typeof known.listLevel === 'number' ? known.listLevel : 0;
  const all = spellsOn(setting, known.listId ?? casting.listId, (l) => l === at).length;
  const count = (to: number) => Math.min(whole(rowAt(known.byLevel, to)?.count), all);
  return Math.max(0, count(level) - (level > 1 ? count(level - 1) : 0));
}

/** The languages beyond the given ones that the score allows, by the setting's `extraLanguages` column. */
export function extraLanguages(setting: PackSetting, scores: Readonly<Record<string, number>>): number {
  let count = 0;
  for (const rules of setting.rulesSets) {
    const from = isRow(rules.languages) ? rules.languages.extraFrom : undefined;
    const table = typeof from === 'string' && isRow(rules.abilityModifiers) ? rows(rules.abilityModifiers[from]) : [];
    const score = typeof from === 'string' ? scores[from] : undefined;
    if (score === undefined) continue;
    const row = table.find((r) => inRange(r.range, score));
    if (row) count = whole(row.extraLanguages);
  }
  return count;
}

function inRange(range: unknown, score: number): boolean {
  const ends = String(range ?? '').match(/\d+/g)?.map(Number) ?? [];
  return ends.length > 0 && score >= ends[0]! && score <= (ends[1] ?? ends[0]!);
}

/** The weapon skills a class has by a level (`weaponProficiency`), where its option is on and it may use a weapon. */
export function weaponSkills(setting: PackSetting, { classId }: Pick<Walker, 'classId'>, level: number): number {
  const klass = entry(setting, 'class', classId)?.data ?? {};
  let count = 0;
  for (const rules of setting.rulesSets) {
    const rule = rules.weaponProficiency;
    const row = isRow(rule) && isRow(rule.byCategory) && optionSpecOn(rule.option, setting.choices ?? {}) ? rule.byCategory[String(klass.weaponProficiencyCategory)] : null;
    if (isRow(row)) count = whole(row.start) + (whole(row.gainEvery) ? Math.floor((level - 1) / whole(row.gainEvery)) : 0);
  }
  return isRow(klass.weaponsAllowed) && klass.weaponsAllowed.mode === 'none' ? 0 : count;
}

/** What a level asks, beside its lists: a token the report knows, one for each choice. */
export type LevelAsk = 'spell' | 'minor spell' | 'roll' | 'skill points' | 'language' | 'growth';

export function levelAsks(setting: PackSetting, who: Pick<Walker, 'classId' | 'raceId'>, level: number, book: readonly string[]): LevelAsk[] {
  const klass = entry(setting, 'class', who.classId)?.data ?? {};
  const casting = isRow(klass.spellcasting) ? klass.spellcasting : {};
  const asks: LevelAsk[] = [];
  const learnt = rows(casting.learnByLevel ?? casting.knownByLevel).some((r) => whole(r.level) === level && whole(r.count) > 0);
  // A book that holds every spell it may hold has nothing left to learn (#2607).
  const slots = figuresAt(setting, who.classId, level).slots;
  const reach = (l: number) => l >= 1 && (!slots || (slots[l - 1] ?? 0) > 0);
  if (learnt && spellsOn(setting, casting.listId, reach).some((id) => !book.includes(id))) asks.push('spell');
  if (knownNew(setting, casting, level) > 0) asks.push('minor spell');
  if (typeof casting.runeRoll === 'string' && (whole(casting.fromLevel) || 1) <= level) asks.push('roll');
  const points = isRow(klass.skills) ? klass.skills.points : null;
  if (isRow(points) && whole(points.perLevel) > 0) asks.push('skill points');
  if (isRow(klass.languagesAtLevels) && Array.isArray(klass.languagesAtLevels.levels) && klass.languagesAtLevels.levels.includes(level)) asks.push('language');
  const tables = raceCounts(setting, who)?.tables ?? entry(setting, 'race', who.raceId)?.data.tables;
  if (isRow(tables) && typeof tables.growth === 'string') asks.push('growth');
  return asks;
}
