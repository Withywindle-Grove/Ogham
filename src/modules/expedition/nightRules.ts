// A night's rest by the setting's own fields (scene-build SB26; #1805; page 97, 97-G95 to 97-G99, 97-P45, 97-P46,
// approved 2026-12-22). Pure, and no rule of any setting's own is held here: what a good and a bad night do is the
// sleep step of the way of exploring (07, Camp: `onGoodRest`, `onBadRest`, `newSpellsOnBadRest`). The night's rows and
// commands are groupNights.ts's; src/app/GmNight.tsx draws the tile, src/app/RestLengthSheet.tsx the choice.
//   restOffers    the Rest sheet's two choices: this way of exploring's own rest, and "Sleep"
//   nightEnd      when a night that starts now ends, before the GM changes it
//   wakingHour    the hour the GM sets (#2424), with how far it goes
//   untilWords    "21:00", or "morning" on a clock without hours
//   nightRuleOf   what the setting says of a night
//   nightPeople   who has a circle in "Who slept well?"
//   nightResults  what each one gets in the morning, as night.end sends it
//   nightLines    "Slept well." and "Slept badly." in the app's short words
//   watchPeople   who has a circle in "Who stood watch?" (#2426)
//   riskLine      the setting's rule on a spell that may fail, under those lines
//   spellRiskWords  its words at the cast
import { restApply } from '../characters/nightRest.ts';
import { restRows, type RestCharacter } from '../characters/magicView.ts';
import type { Choices } from '../library/options.ts';
import { clockWords, partOf } from './camp.ts';
import { isPartOfDay, morningStarts, toSeconds, type TimeUnits } from './clock.ts';
import type { NightResult } from './groupNights.ts';
import type { NightEffect } from './nightEffects.ts';
import { campOf, optionOn, type Chance, type Mode, type SpellRisk, type Step } from './modes.ts';
import { facesWords } from './play.ts';
import { stepSeconds } from './procedure.ts';
import type { RestLength } from './sceneSuggestions.ts';
import type { Condition } from './statusPlay.ts';
import { lengthWords } from './travelRows.ts';
import { plainTrimmed } from '../library/linkMarks.ts';

/** Hours of sleep in a night (nrs-4). */
const SLEEP_HOURS = 8;

/**
 * When a night that starts now ends: after its sleep and the time to make spells ready, whatever the hour (tsr-28). On a
 * clock without hours it ends on the next day's morning.
 */
export function nightEnd(now: number, units: TimeUnits, studyMinutes: number): number {
  const { hour, minute = 60 } = units;
  const day = units.day!;
  if (!hour) return (Math.floor(now / day) + 1) * day + morningStarts(units);
  return now + SLEEP_HOURS * hour + studyMinutes * minute;
}

/** When a night ends, after "rests until": "21:00"; "morning" on a clock without hours. */
export function untilWords(endsAt: number, units: TimeUnits): string {
  const { hour, minute = 60 } = units;
  return hour ? clockWords(endsAt / minute, units.day! / minute) : 'morning';
}

/** The hour the GM wakes the party (#2424; tsr-28), `more` hours from the one filled in. */
export interface WakingHour {
  endsAt: number;
  /** "21:00". */
  at: string;
  /** "9 hours": the whole rest. */
  words: string;
  /** How far `more` goes: to an hour of rest, and to a day of it. */
  least: number;
  most: number;
  /** The day of the clock, in hours. */
  dayHours: number;
}

/** Null on a clock without hours: there is no hour to set. */
export function wakingHour({ now, units, studyMinutes, more }: { now: number; units: TimeUnits; studyMinutes: number; more: number }): WakingHour | null {
  const { hour } = units;
  if (!hour) return null;
  const day = units.day!;
  const filled = nightEnd(now, units, studyMinutes) - now;
  const endsAt = now + filled + more * hour;
  return {
    endsAt,
    at: untilWords(endsAt, units),
    words: lengthWords(endsAt - now, units),
    least: -Math.floor((filled - hour) / hour),
    most: Math.max(0, Math.floor((day - filled) / hour)),
    dayHours: Math.floor(day / hour),
  };
}

/** One of the Rest sheet's choices. */
export interface RestOffer {
  length: RestLength;
  /** "One turn", "Sleep". */
  name: string;
  /** "10 minutes", "9 hours"; empty where the clock has no hours, or the name says it all. */
  words: string;
}

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/**
 * The two choices (97-P45): the rest this way of exploring asks for, with its own length, and the night. A way of
 * exploring with no rest rule has the night alone.
 */
export function restOffers({ mode, units, now, studyMinutes }: { mode: Mode | null; units: TimeUnits; now: number; studyMinutes: number }): RestOffer[] {
  const night: RestOffer = { length: 'morning', name: 'Sleep', words: units.hour ? lengthWords(nightEnd(now, units, studyMinutes) - now, units) : '' };
  if (!mode?.rest) return [night];
  const { value, unit } = mode.rest.length ?? mode.step;
  const one = isPartOfDay(unit) ? 'part of the day' : unit.replace(/s$/, '');
  const many = isPartOfDay(unit) ? 'parts of the day' : `${one}s`;
  const name = `${NUMBERS[value] ?? value} ${value === 1 ? one : many}`;
  const seconds = mode.rest.length ? toSeconds(mode.rest.length, units) : stepSeconds(mode, units);
  const words = seconds ? lengthWords(seconds, units) : '';
  // "One day" of one day: the name says it.
  return [{ length: 'due', name, words: words === `${value} ${value === 1 ? one : many}` ? '' : words }, night];
}

/** What the setting says of a night. */
export interface NightRule {
  /** The way of exploring whose sleep step it is, for the pack the rule's words come from. */
  modeId: string;
  /** The rule in the book's words, and its page; null where the pack wrote none. */
  text: string | null;
  source: string | null;
  /** A good night's hit points: a whole number, or dice the table rolls ("1d4"). */
  heal: number | string | null;
  /** What a bad night puts on. */
  conditions: readonly Condition[];
  /** A bad night still gives new spells (07 `newSpellsOnBadRest`). */
  spellsAfterBad: boolean;
  /** After what sort of night a caster's spells may fail, and the book's words for it (07 `spellRisk`, #2426). */
  spellRisk: Step['spellRisk'] | null;
  /** A quiet night asks for the roll too (nrs-12). */
  rolls: boolean;
}

/** A condition by its id; one the packs lack keeps its id for a name, so what the setting does is still said. */
export function conditionNamed(id: string, conditions: readonly Condition[]): Condition {
  return conditions.find((c) => c.id === id) ?? { id, name: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' '), icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
}

/** The sleep step of this way of exploring's camp, its option on; null for none. */
export const sleepStepOf = (mode: Mode, modes: readonly Mode[], choices: Choices): Step | null =>
  campOf(mode, modes)?.procedure.find((step) => optionOn(step.onlyWithOption ?? null, choices) && partOf(step) === 'sleep') ?? null;

/** The most hit points and conditions one night gives (the database's own limits). */
const HEAL_MOST = 9999;
const CONDITIONS_MOST = 5;

/** Hit points a pack gives for a rest: a whole number above 0, or dice as written ("1d4"); null for anything else. */
export function healAmount(heal: unknown): number | string | null {
  if (typeof heal === 'number') return Number.isInteger(heal) && heal > 0 ? Math.min(heal, HEAL_MOST) : null;
  if (typeof heal !== 'string' || !/\d/.test(heal)) return null;
  return /^\s*\d+\s*$/.test(heal) ? Math.min(Number(heal), HEAL_MOST) || null : heal.trim();
}

/** What a list of a good night's effects heals: its first `heal` that is a whole number above 0, or words with a digit. */
export function goodRestHeal(effects: readonly unknown[]): number | string | null {
  const heals = effects.map((effect) => (typeof effect === 'object' && effect !== null ? (effect as Record<string, unknown>).heal : undefined));
  return healAmount(heals.find((h) => (typeof h === 'number' && Number.isInteger(h) && h > 0) || (typeof h === 'string' && /\d/.test(h))));
}

/** The sleep step of this way of exploring, else of the setting's first way that has one; null where none has. */
export function nightRuleOf({ mode, modes, choices, conditions, withheld }: { mode: Mode | null; modes: readonly Mode[]; choices: Choices; conditions: readonly Condition[]; /** The setting's conditions nobody can get now: one switched off, one for things. */ withheld?: ReadonlySet<string> }): NightRule | null {
  for (const way of mode ? [mode, ...modes] : modes) {
    const step = sleepStepOf(way, modes, choices);
    if (!step) continue;
    return {
      modeId: way.id,
      text: plainTrimmed(step.note) || null,
      source: step.source ?? null,
      heal: goodRestHeal(step.onGoodRest),
      conditions: [...new Set(step.onBadRest.map((r) => r.condition))].filter((id) => !withheld?.has(id)).slice(0, CONDITIONS_MOST).map((id) => conditionNamed(id, conditions)),
      spellsAfterBad: step.newSpellsOnBadRest === true,
      spellRisk: step.spellRisk ?? null,
      rolls: step.kind === 'roll',
    };
  }
  return null;
}

/**
 * Who has a circle: everyone where the setting does something to a sleeper, else those with spells, a use "a rest" or an
 * effect "until rest" (#2425).
 */
export function nightPeople(characters: readonly RestCharacter[], rule: NightRule | null, effects: readonly NightEffect[] = []): string[] {
  const own = new Set([...restRows(characters).map((row) => row.characterId), ...effects.map((e) => e.characterId)]);
  const everyone = rule !== null && (rule.heal !== null || rule.conditions.length > 0);
  return characters.filter((c) => everyone || own.has(c.id)).map((c) => c.id);
}

/** The words at the cast: those of the first way of exploring whose sleep step gives this risk; null: none does (#2426). */
export function spellRiskWords(modes: readonly Mode[], choices: Choices, reason: SpellRisk): string | null {
  const risk = modes.map((way) => sleepStepOf(way, modes, choices)?.spellRisk).find((r) => r?.after.includes(reason));
  return risk ? plainTrimmed(risk.text) || null : null;
}

const castersOf = (characters: readonly RestCharacter[]) => restRows(characters).flatMap((row) => (row.caster ? [row.characterId] : []));

/** Who is asked about a watch: the casters, where the setting gives a risk after one (#2426). */
export const watchPeople = (characters: readonly RestCharacter[], rule: NightRule | null): string[] => (rule?.spellRisk?.after.includes('watch') ? castersOf(characters) : []);

/**
 * What each one gets in the morning. Uses "a day" come back for everyone, uses "a rest" for who slept well; spells for
 * who slept well, and for who slept badly where the setting says so. Who has no circle slept well. Healing in dice is the
 * table's, so it is not sent. Whoever slept well is always sent: a bad night's condition ends for them (#2425). `effects`:
 * the group's effects "until rest"; `stays`: the ids of those that stay on for a bad sleeper. `watched`: who stood watch;
 * a caster's spells may fail after it, or after a bad night, where the setting says so (#2426).
 */
export function nightResults(characters: readonly RestCharacter[], sleptWell: ReadonlySet<string>, rule: NightRule | null, effects: readonly NightEffect[] = [], stays: ReadonlySet<string> = new Set(), watched: ReadonlySet<string> = new Set()): NightResult[] {
  const asked = nightPeople(characters, rule, effects);
  const well = Object.fromEntries(characters.map((c) => [c.id, sleptWell.has(c.id) || !asked.includes(c.id)]));
  const { spells: earned, refills } = restApply(characters, well, true);
  // A caster's spells alone come back after a bad night too; a power's uses "a rest" do not (#1998).
  const casters = new Set(rule?.spellsAfterBad ? castersOf(characters) : []);
  const atRisk = new Set(rule?.spellRisk ? castersOf(characters) : []);
  const watchers = watchPeople(characters, rule);
  const spells = [...earned.filter((s) => !casters.has(s.characterId)), ...restApply(characters.filter((c) => casters.has(c.id)), {}, true).spells];
  return characters.flatMap(({ id }): NightResult[] => {
    const back = spells.find((s) => s.characterId === id);
    const uses = refills[id];
    const heal = well[id] && typeof rule?.heal === 'number' ? rule.heal : undefined;
    const conditions = well[id] ? [] : (rule?.conditions ?? []);
    const staying = well[id] ? [] : effects.filter((e) => e.characterId === id && stays.has(e.id));
    const kept = staying.filter((e) => !e.bonus).map((e) => e.id);
    const spellRisk = !well[id] && atRisk.has(id) && rule?.spellRisk?.after.includes('badRest') ? 'badRest' : watched.has(id) && watchers.includes(id) ? 'watch' : null;
    if (!well[id] && !back && !uses && conditions.length === 0 && staying.length === 0 && !spellRisk) return [];
    return [
      {
        characterId: id,
        well: well[id]!,
        ...(back ? { spells: { ready: back.ready, ...(back.chosen ? { chosen: back.chosen } : {}) } } : {}),
        ...(uses ? { uses } : {}),
        ...(heal ? { heal } : {}),
        ...(conditions.length > 0 ? { conditions: conditions.map((c) => ({ name: c.name, conditionId: c.id, icon: c.icon, stacks: c.stacks, levels: c.levels, note: c.note })) } : {}),
        ...(kept.length > 0 ? { stays: kept } : {}),
        ...(staying.some((e) => e.bonus) ? { bonusStays: true } : {}),
        ...(spellRisk ? { spellRisk } : {}),
      },
    ];
  });
}

const sentence = (words: string) => `${words.charAt(0).toLocaleUpperCase()}${words.slice(1)}${/[.!?]$/.test(words) ? '' : '.'}`;
const listed = (parts: readonly string[]) => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`);

/** Words that go on after a comma; an abbreviation at their head ("HP halved") keeps its capitals. */
const goesOn = (words: string) => words.replace(/^[A-Z](?=[a-z ])/, (first) => first.toLowerCase());

/**
 * "Weary, slow and sore, until a good night’s rest": the end only where the pack says it (#2425), and not a second time
 * where the pack marks that its words say it already (#2813).
 */
const conditionWords = (c: Condition) => {
  const does = goesOn(plainTrimmed(c.note));
  const addsEnd = c.untilGoodRest && !(c.notesSayEnd && does);
  return [c.name, addsEnd ? does.replace(/\.$/, '') : does, addsEnd ? 'until a good night’s rest' : ''].filter(Boolean).join(', ');
};

/** What a good and a bad night do to this group, in one line each (97-G97, 97-G99). */
export function nightLines(characters: readonly RestCharacter[], rule: NightRule | null): { well: string; badly: string } {
  const rows = restRows(characters);
  const casters = rows.some((row) => row.caster);
  const uses = rows.some((row) => row.usesBack.length > 0);
  const heal = rule?.heal ?? null;
  const good = [...(heal === null ? [] : [`${heal} HP back${typeof heal === 'string' ? ', rolled at the table' : ''}`]), ...(casters ? ['new spells'] : []), ...(uses ? ['rest abilities back'] : [])];
  const again = casters && rule?.spellsAfterBad === true;
  const lost = [...(casters && !again ? ['no new spells'] : []), ...(uses ? ['no rest abilities back'] : [])];
  const bad = [
    ...(again ? ['New spells.'] : []),
    ...(lost.length > 0 ? [sentence(listed(lost))] : []),
    ...(rule?.conditions ?? []).map((c) => sentence(conditionWords(c))),
    // A risk after a bad night alone is one more thing that a bad night does.
    ...(casters && rule?.spellRisk && !rule.spellRisk.after.includes('watch') ? [plainTrimmed(rule.spellRisk.text)] : []),
  ];
  return { well: good.length > 0 ? sentence(listed(good)) : 'Nothing more.', badly: bad.length > 0 ? bad.join(' ') : 'Nothing comes back.' };
}

/** The setting's rule on a watch, for a group with a caster (#2426); a rule on a bad night alone stands in `nightLines`. */
export function riskLine(characters: readonly RestCharacter[], rule: NightRule | null): { name: string; words: string } | null {
  const risk = rule?.spellRisk;
  if (!risk || watchPeople(characters, rule).length === 0) return null;
  return { name: risk.after.includes('badRest') ? 'Slept badly or stood watch.' : 'Stood watch.', words: plainTrimmed(risk.text) };
}

/** The place's own check, rolled once for the whole night (nrs-3); null where it has no odds to roll. */
export function nightCheckWords(chance: Chance | null): string | null {
  if (!chance || chance.on.length === 0) return null;
  const faces = facesWords(chance.on);
  const on = chance.on.length > 1 ? faces : `${/^(8|11|18|8\d)$/.test(faces) ? 'an' : 'a'} ${faces}`;
  const die = chance.die ? ` ${/^d/i.test(chance.die) ? `1${chance.die}` : chance.die}` : '';
  return `Roll${die} once for the night. On ${on}, something comes.`;
}
