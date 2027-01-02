// Who a pack walk makes (`npm run pack:walk`, #2867): every class once and every kindred once, each with options that
// open it, in as few campaigns as that takes. Pure.
import { raceClassLimit } from '../../modules/library/classLimits.ts';
import { requiresOf, specParts } from '../../modules/library/optionGate.ts';
import { entryByRef } from '../../modules/library/settingInPlay.ts';
import { isRow, rows, type PackSetting } from './packShape.ts';

type Entry = PackSetting['all'][number];

export interface Group {
  /** What the campaign's options are set to, beside what it starts with. */
  chosen: Map<string, string>;
  walkers: { classId: string; raceId: string | null }[];
}

interface Method {
  option: string;
  choice: string;
  races: unknown;
}

/** The ways to make a character that the setting's option offers, without "each player chooses" (it names the others). */
function methodsOf(setting: PackSetting): Method[] {
  const option = setting.all.find((e) => e.kind === 'option' && e.data.ruleKey === 'creation-method');
  return rows(option?.data.choices).filter((c) => typeof c.id === 'string' && !Array.isArray(c.methods)).map((c) => ({ option: option!.packEntryId, choice: String(c.id), races: c.races }));
}

/** The choices that switch an entry on, with what those options need in turn. */
function opening(setting: PackSetting, entry: Entry): Map<string, string> {
  const chosen = new Map<string, string>();
  const choices = setting.choices ?? {};
  const add = (option: string, choice: string, depth: number) => {
    if (chosen.has(option) || depth > 8) return;
    chosen.set(option, choice);
    const data = entryByRef(setting.all, 'option', option)?.data ?? {};
    for (const [needed, ids] of Object.entries(requiresOf(data))) if (!ids.includes(choices[needed] ?? '')) add(needed, ids[0]!, depth + 1);
  };
  const parts = specParts(entry.data.option);
  // A list of switches is on while any of them is: the first one is enough, and none where one is on already.
  if (parts.length > 0 && !parts.some((p) => choices[p.option] === (p.choice || 'on'))) add(parts[0]!.option, parts[0]!.choice || 'on', 0);
  return chosen;
}

export function planWalk(setting: PackSetting): Group[] {
  const methods = methodsOf(setting);
  const classes = setting.all.filter((e) => e.kind === 'class');
  const races = setting.all.filter((e) => e.kind === 'race');
  const groups = new Map<string, Group>();
  const join = (chosen: Map<string, string>, walker: Group['walkers'][number]) => {
    const key = JSON.stringify([...chosen].sort());
    const group = groups.get(key) ?? { chosen, walkers: [] };
    group.walkers.push(walker);
    groups.set(key, group);
  };
  const isKindred = (klass: Entry) => typeof klass.data.race === 'string' && klass.data.race !== '';
  const allowed = (klass: Entry) => methods.filter((m) => !Array.isArray(klass.data.creationMethods) || klass.data.creationMethods.includes(m.choice));
  /** The way this class is made: one that asks for a kindred where there is one, so that the kindreds are walked too. */
  const wayOf = (klass: Entry) => allowed(klass).find((m) => m.races !== 'none') ?? allowed(klass)[0];
  const openTo = (race: Entry, klass: Entry) => !isKindred(klass) && raceClassLimit(race.data, klass.packEntryId).open;
  const switches = (klass: Entry, race: Entry | null) => {
    const way = wayOf(klass);
    return new Map([...(way ? ([[way.option, way.choice]] as const) : []), ...opening(setting, klass), ...(race ? opening(setting, race) : [])]);
  };
  const walked = new Set<string>();
  for (const klass of classes) {
    const own = isKindred(klass) ? entryByRef(races, 'race', klass.data.race) : undefined;
    const asksKindred = races.length > 0 && wayOf(klass)?.races !== 'none';
    // Kindreds an option switches off come last: each needs a campaign of its own.
    const open = races.filter((r) => openTo(r, klass)).sort((a, b) => Number(!!a.optionOff) - Number(!!b.optionOff));
    const race = own ?? (asksKindred ? (open.find((r) => !walked.has(r.packEntryId) && !r.optionOff) ?? open[0]) : undefined) ?? null;
    if (race && !own) walked.add(race.packEntryId);
    join(switches(klass, race), { classId: klass.packEntryId, raceId: race?.packEntryId ?? null });
  }
  for (const race of races.filter((r) => !walked.has(r.packEntryId))) {
    const klass = classes.filter((c) => openTo(race, c) && wayOf(c)?.races !== 'none').sort((a, b) => Number(!!a.optionOff) - Number(!!b.optionOff))[0];
    if (klass) join(switches(klass, race), { classId: klass.packEntryId, raceId: race.packEntryId });
  }
  return [...groups.values()];
}

/** Every option that has an `on` and does not start with it, switched on (`--options on`). */
export const allOn = (setting: PackSetting): Map<string, string> =>
  new Map(setting.all.filter((e) => e.kind === 'option' && rows(e.data.choices).some((c) => c.id === 'on') && !(isRow(setting.choices) && setting.choices[e.packEntryId] === 'on')).map((e) => [e.packEntryId, 'on']));
