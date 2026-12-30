// Hit points on the Player screen: whole numbers; HP may go below 0; + stops at max, but the keypad may set
// any whole number, including above max (temporary HP). M2 adds a log entry and undo to setHp.
import { defineCommand, failed, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { gmRuling, isOwner, type CharacterRef } from './commands.ts';
import { diceRange } from './creationRules.ts';
import { grantBonusHpSentence, setHpSentence } from './characterLog.ts';

/** An empty current HP shows as full; null when there's no max either. */
export function shownHp(current: number | null, max: number | null): number | null {
  return current ?? max;
}

/** What + leads to: one more, but never past max (and never lowering HP that's already over it). */
export function afterPlus(current: number, max: number | null): number {
  return max !== null && current >= max ? current : current + 1;
}

/** "11 of 14", "16 of 14 · over max", or just "7" with no max. */
export function hpLine(current: number, max: number | null): string {
  if (max === null) return String(current);
  return current > max ? `${current} of ${max}, over max` : `${current} of ${max}`;
}

/** A typed HP: any whole number, negatives too; null for anything else. */
export function readHpInput(text: string): number | null {
  const trimmed = text.trim();
  return /^-?\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** Who may change a character's hit points (and so its bonus hit points): its owner or the GM, approved and in play. */
const mayChangeHp = (user: CurrentUser, character: CharacterRef): boolean =>
  character.approval === 'approved' && !character.archived && (isGm(user, character.campaignId) || isOwner(user, character));

/** What none looks like on the character's row: no amount, no source, no until-rest mark, no end (pp-32). */
const NO_BONUS_HP = { bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null } as const;

type SetHpInput = { character: CharacterRef; hpCurrent: number; bonusLeft?: number };

/** The columns of the character's row a change of hit points writes, or the words for an input that isn't whole. */
function hpColumns(input: SetHpInput): HpColumns | string {
  if (!Number.isInteger(input.hpCurrent)) return 'HP must be a whole number.';
  const { bonusLeft } = input;
  if (bonusLeft !== undefined && !(Number.isInteger(bonusLeft) && bonusLeft >= 0)) return 'Bonus HP must be a whole number, 0 or more.';
  const bonus = bonusLeft === undefined ? {} : bonusLeft === 0 ? NO_BONUS_HP : { bonus_hp: bonusLeft };
  return { hp_current: input.hpCurrent, ...bonus };
}

/** What a change of hit points writes on the character's row: current HP, and with `bonusLeft` the bonus columns. */
export type HpColumns = { hp_current: number; bonus_hp?: number | null; bonus_hp_source?: null; bonus_hp_until_rest?: boolean; bonus_hp_ends_at?: null };

/** A change of hit points shown at once (perf P7a): the character and the columns its row will hold. */
export interface HpChange {
  characterId: string;
  columns: HpColumns;
}

/** The key a character's hit points are known by while a tap on them waits or goes back (perf P7a). */
export const hpKey = (characterId: string): string => `hp:${characterId}`;

/**
 * The owner or the GM sets current HP on an approved character still in play. With `bonusLeft` (pp-32), the bonus hit
 * points left after a blow (worked out by `splitHpChange`) are written in the same change, so one log line and one
 * Undo cover both; 0 left is stored as none. `bonusLeft` never sets a source or an end: a bonus can only shrink here.
 * Shown at once (perf P7a): its change is the row's new columns.
 */
export const setHp = defineCommand({
  name: 'character.setHp',
  describe: setHpSentence,
  log: 'verbose',
  target: (input: SetHpInput) => input.character,
  // The character's own row (FX3-15, #941).
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  allowed: mayChangeHp,
  fiat: gmRuling,
  change: (input) => {
    const columns = hpColumns(input);
    if (typeof columns === 'string') return null;
    const payload: HpChange = { characterId: input.character.id, columns };
    return { campaignId: input.character.campaignId, kind: 'character.setHp', values: [hpKey(input.character.id)], payload };
  },
  run: async (db, _user, input): Promise<CommandResult<number>> => {
    const columns = hpColumns(input);
    if (typeof columns === 'string') return failed(columns);
    const saved = fromWrite(await db.from('actors').update(columns).eq('id', input.character.id).select('id, hp_current'));
    return saved.ok ? ok(saved.value.hp_current ?? input.hpCurrent) : saved;
  },
});

// Bonus hit points (pp-32, ruled 2026-12-05, ⚑ C-3; 04 `bonusHp`): kept on the character where hp_current is, taken
// first by damage, never refilled by healing, ended by a rest (until rest), by the clock (an end), or at 0.

/** What granted them: a trait's id and name (later a spell's, an item's, or "by hand"). */
export interface BonusHpSource extends BonusHpMarks {
  id?: string;
  name: string;
}

/** What the pack says of their end (#2462), kept with what gave them, since they are no status. */
export interface BonusHpMarks {
  /** They end at a dawn, so the band says that and no count. */
  untilDawn?: true;
  /** The book says that a night ends them: the morning does not ask. */
  restEnds?: true;
  /** The book's words, for the morning's question. */
  words?: string;
}

const marksOf = ({ untilDawn, restEnds, words }: Record<string, unknown>): BonusHpMarks => ({
  ...(untilDawn === true ? { untilDawn } : {}),
  ...(restEnds === true ? { restEnds } : {}),
  ...(typeof words === 'string' && words ? { words } : {}),
});

/** How they end: at the character's next rest, at a time on the campaign clock (seconds), or neither. */
export type BonusHpEnd = 'rest' | { atClock: number } | null;

/** A character's bonus hit points as kept. */
export interface BonusHp {
  amount: number;
  source: BonusHpSource;
  untilRest: boolean;
  /** On the campaign clock (seconds); null with no end on the clock. */
  endsAt: number | null;
}

/** The four columns of the character's row that keep them. */
export interface BonusHpColumns {
  bonus_hp: number | null;
  bonus_hp_source: unknown;
  bonus_hp_until_rest: boolean;
  bonus_hp_ends_at: number | null;
}

/**
 * The bonus hit points a character has now: null with none, and null once the campaign clock has reached their end
 * (the end on the clock is applied here, at the read, never by a write: pp-32 leaves where to the builder). A row read
 * before any clock (`clockNow` null) keeps them.
 */
export function bonusHpNow(row: BonusHpColumns, clockNow: number | null): BonusHp | null {
  const amount = row.bonus_hp;
  if (amount === null || !Number.isInteger(amount) || amount <= 0) return null;
  const endsAt = row.bonus_hp_ends_at;
  if (endsAt !== null && clockNow !== null && clockNow >= endsAt) return null;
  const raw = row.bonus_hp_source && typeof row.bonus_hp_source === 'object' ? (row.bonus_hp_source as Record<string, unknown>) : {};
  const source: BonusHpSource = { name: typeof raw.name === 'string' ? raw.name : '', ...marksOf(raw) };
  if (typeof raw.id === 'string') source.id = raw.id;
  return { amount, source, untilRest: row.bonus_hp_until_rest, endsAt };
}

/**
 * Hit points after a heal or damage of N (pp-32; FX3-13, #835), the one rule the camp rest, the scene's rest pad and the
 * HP box share. Damage (a negative change) takes the bonus first and the rest from hit points, below 0 too; a heal (a
 * positive change) goes to hit points only, never refills the bonus, stops at `max`, never lowers hit points already
 * above it, and with no maximum (null or left out) adds the whole amount. Says how much of the damage each took, for the split's
 * words ("3 from bonus HP, 2 from HP", `splitWords`).
 */
export function splitHpChange(input: { bonus: number; hp: number; max?: number | null; change: number }): { bonus: number; hp: number; fromBonus: number; fromHp: number } {
  const bonus = Math.max(0, input.bonus);
  if (input.change >= 0) {
    const healed = input.hp + input.change;
    const max = input.max ?? null;
    const hp = max === null ? healed : Math.max(input.hp, Math.min(max, healed));
    return { bonus, hp, fromBonus: 0, fromHp: 0 };
  }
  const damage = -input.change;
  const fromBonus = Math.min(bonus, damage);
  const fromHp = damage - fromBonus;
  return { bonus: bonus - fromBonus, hp: input.hp - fromHp, fromBonus, fromHp };
}

type GrantBonusInput = { character: CharacterRef; amount: number; source: BonusHpSource; ends: BonusHpEnd };

/** What a grant of bonus hit points keeps, or the words for an input it refuses. */
function grantedBonus(input: GrantBonusInput): BonusHp | string {
  const { amount, source, ends } = input;
  if (!(Number.isInteger(amount) && amount >= 1)) return 'Bonus HP must be a whole number, 1 or more.';
  const name = source.name.trim();
  if (name === '') return 'Say what grants the bonus HP.';
  const endsAt = ends !== null && ends !== 'rest' ? ends.atClock : null;
  if (endsAt !== null && !(Number.isInteger(endsAt) && endsAt >= 0)) return 'The end must be a time on the campaign clock.';
  return { amount, source: { ...(source.id === undefined ? {} : { id: source.id }), name, ...marksOf({ ...source }) }, untilRest: ends === 'rest', endsAt };
}

/** The four columns of the character's row a grant writes. */
const grantedColumns = (kept: BonusHp) => ({ bonus_hp: kept.amount, bonus_hp_source: { ...kept.source }, bonus_hp_until_rest: kept.untilRest, bonus_hp_ends_at: kept.endsAt });

/** A grant of bonus hit points shown at once (DC5, #889): the character and the four columns its row will hold. */
export interface BonusChange {
  characterId: string;
  columns: ReturnType<typeof grantedColumns>;
}

/**
 * Takes bonus hit points for a character (pp-32): the owner or the GM, exactly as `character.setHp` allows. A new grant
 * replaces what is left (amount, source and end together), never adds to it; one logged event, Undo puts back the
 * earlier amount, source and end, or none. Named for what it does, so M6's "Add bonus HP…" and M7's spells call it too.
 * Shown at once (DC5, #889): its change is the row's four bonus columns, under the hit points' key.
 */
export const grantBonusHp = defineCommand({
  name: 'character.grantBonusHp',
  describe: grantBonusHpSentence,
  log: 'simple',
  target: (input: GrantBonusInput) => input.character,
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  allowed: mayChangeHp,
  fiat: gmRuling,
  change: (input) => {
    const kept = grantedBonus(input);
    if (typeof kept === 'string') return null;
    const payload: BonusChange = { characterId: input.character.id, columns: grantedColumns(kept) };
    return { campaignId: input.character.campaignId, kind: 'character.grantBonusHp', values: [hpKey(input.character.id)], payload };
  },
  run: async (db, _user, input): Promise<CommandResult<BonusHp>> => {
    const kept = grantedBonus(input);
    if (typeof kept === 'string') return failed(kept);
    const saved = fromWrite(await db.from('actors').update(grantedColumns(kept)).eq('id', input.character.id).select('id'));
    return saved.ok ? ok(kept) : saved;
  },
});

// Hit points in place (ruled 2026-11-08, mockup players/04 alternative C): − and + beside the figure, each tap at
// once; taps within two seconds fold into one logged change with one Undo.

/** How long after the last tap a burst of − and + is sent as one change. */
export const HP_BURST_MS = 2000;

/** One tap of − (−1) or + (+1): − stops at 0 (and leaves a figure already below it), + stops at the most. */
export function stepHp(current: number, max: number | null, step: 1 | -1): number {
  if (step < 0) return current <= 0 ? current : current - 1;
  return max !== null && current >= max ? current : current + 1;
}

/**
 * The HP at which the rules set marks a character Down (`death.at`, 07), from the top rules set that says (the
 * list is lowest first), as the database reads it (`private.down_at`); null when none does (then the app never calls 0
 * "Down").
 */
export function downAtOf(rulesSets: readonly Record<string, unknown>[]): number | null {
  for (const set of [...rulesSets].reverse()) {
    const death = set.death;
    if (death && typeof death === 'object' && !Array.isArray(death)) {
      const at = (death as Record<string, unknown>).at;
      if (typeof at === 'number' && Number.isInteger(at)) return at;
    }
  }
  return null;
}

/** Down (07 `death.at`): hit points at or below the rules' mark; never with no mark (`downAtOf` null) or no hit points. */
export function isDown(hp: number | null, downAt: number | null): boolean {
  return hp !== null && downAt !== null && hp <= downAt;
}

/** "5 of 8" (or "HP 5" with no most recorded). */
const figureLine = (now: number, max: number | null) => (max === null ? `HP ${now}` : `${now} of ${max}`);

/** The figure, then what a limit means: ": Down" (only when the rules say so), ", the lowest it goes", ", at the most". */
function figureWords(now: number, max: number | null, downAt: number | null): string {
  const line = figureLine(now, max);
  if (isDown(now, downAt)) return `${line}: Down`;
  if (now <= 0) return `${line}, the lowest it goes`;
  if (max !== null && now >= max) return `${line}, at the most`;
  return line;
}

/**
 * A burst's toast: "Took 3 damage, 5 of 8", "Healed 3, 8 of 8, at the most", "Took 5 damage, 0 of 8: Down"; a tap
 * that changes nothing says why ("Wren is at the most already, 8 of 8"); taps that cancel out say "No change".
 */
export function burstWords(input: { name: string; start: number; now: number; max: number | null; downAt: number | null; step: 1 | -1 }): string {
  const { name, start, now, max, downAt, step } = input;
  if (now < start) return `Took ${start - now} damage, ${figureWords(now, max, downAt)}`;
  if (now > start) return `Healed ${now - start}, ${figureWords(now, max, downAt)}`;
  if (step > 0 && max !== null && now >= max) return `${name} is at the most already, ${figureLine(now, max)}`;
  if (step < 0 && now <= 0) return `${name} is at the lowest already, ${figureWords(now, max, downAt).replace(', the lowest it goes', '')}`;
  return `No change, ${figureLine(now, max)}`;
}

// What a person sees of bonus hit points (pp-33, ticket #637; page 66 of december, approved 2026-12-06): the band's and
// the split's words, a tap of − or + against them, and how a trait's grant is taken (a roll asked, or a figure taken).

/** The band's words (06): "+4 bonus". */
export const bonusWords = (amount: number): string => `+${amount} bonus`;

/**
 * The split's words (06's, with a comma for its middle dot: page 66, Francis 2026-12-06): "3 from bonus HP, 2 from HP".
 */
export const splitWords = (fromBonus: number, fromHp: number): string => `${fromBonus} from bonus HP, ${fromHp} from HP`;

/** The band's pips (page 66, R5): one a point up to this many; above it, one block as long as these, so it never grows. */
export const BONUS_PIPS_MOST = 12;

/** Hit points and bonus hit points together, as a tap of − or + moves them. */
export interface HpAndBonus {
  hp: number;
  bonus: number;
}

/**
 * One tap of − or + with bonus hit points (page 66, R1): − takes a point of the bonus while any is left (hit points stay
 * as they are, at 0 or below too), then steps hit points as `stepHp` does; + heals hit points only, never the bonus.
 * Says what the tap took from each, so a burst can add them up for its split.
 */
export function stepWithBonus(now: HpAndBonus, max: number | null, step: 1 | -1): HpAndBonus & { fromBonus: number; fromHp: number } {
  // A − tap stops at 0 once no bonus is left (`stepHp`); otherwise it is the one rule's change of 1 (FX3-13).
  if (step < 0 && now.bonus <= 0 && now.hp <= 0) return { hp: now.hp, bonus: now.bonus, fromBonus: 0, fromHp: 0 };
  return splitHpChange({ ...now, max, change: step });
}

/**
 * A burst's toast with bonus hit points held (page 66, D1 and D2; R7): the first line counts the damage both took
 * ("Took 6 damage, 20 of 27"), the second is the split ("4 from bonus HP, 2 from HP"). A burst the bonus had no part in
 * reads as `burstWords`, with no second line.
 */
export function burstWordsWithBonus(input: {
  name: string;
  start: HpAndBonus;
  now: HpAndBonus;
  max: number | null;
  downAt: number | null;
  step: 1 | -1;
  fromBonus: number;
  fromHp: number;
}): { text: string; split: string | null } {
  const { name, start, now, max, downAt, step, fromBonus, fromHp } = input;
  if (fromBonus === 0) return { text: burstWords({ name, start: start.hp, now: now.hp, max, downAt, step }), split: null };
  const lost = start.hp + start.bonus - (now.hp + now.bonus);
  const text = lost > 0 ? `Took ${lost} damage, ${figureWords(now.hp, max, downAt)}` : lost < 0 ? `Healed ${-lost}, ${figureWords(now.hp, max, downAt)}` : `No change, ${figureLine(now.hp, max)}`;
  return { text, split: splitWords(fromBonus, fromHp) };
}

/**
 * How a trait's bonus hit points are taken (pp-28, "Who rolls"; page 66, B1 and R6): dice are asked, the figure stepper
 * opening at the middle of what they roll (never under 1: a roll of none grants none); a figure worked out ("5", the
 * formula `level`) is taken at once; anything else (a formula the app can't work out) can't be taken here.
 */
export type BonusTake = { kind: 'roll'; dice: string; min: number; max: number; start: number } | { kind: 'figure'; amount: number } | { kind: 'unread' };

export function bonusTakeOf(amount: string): BonusTake {
  const words = amount.trim();
  if (/^\d+$/.test(words)) return Number(words) >= 1 ? { kind: 'figure', amount: Number(words) } : { kind: 'unread' };
  const range = diceRange(words);
  if (!range || range.max < 1) return { kind: 'unread' };
  const min = Math.max(1, range.min);
  return { kind: 'roll', dice: words, min, max: range.max, start: Math.max(min, Math.round((range.min + range.max) / 2)) };
}

/**
 * The band's muted words (page 66, R5; #715, B8, page 72, frame 72-E1): what gave them, then how long they last. A rest
 * ends them: "until you rest" ("Bark hide, until you rest"). The clock ends them (`left`, seconds to their end): below
 * one hour in turns, the campaign's exploration step, "Bark hide, 6 turns left"; from one hour up in hours, "2 hours
 * left"; each count rounded up, so anything left reads at least 1. With the time left or the campaign's lengths of a
 * turn and an hour not known, the source alone, as built.
 */
export function bandSourceWords(bonus: Pick<BonusHp, 'source' | 'untilRest'>, left: number | null = null, units: Readonly<Record<string, number>> | null = null): string {
  const turn = units?.turn;
  const hour = units?.hour;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'} left`;
  const time = bonus.untilRest
    ? 'until you rest'
    : bonus.source.untilDawn
      ? 'until dawn'
    : left !== null && left > 0 && turn && hour
      ? left < hour
        ? count(Math.ceil(left / turn), 'turn')
        : count(Math.ceil(left / hour), 'hour')
      : '';
  return [bonus.source.name, time].filter(Boolean).join(', ');
}

/** "Took 4 bonus hit points from Bark hide" (page 66, C1): the taking's toast, with Undo. */
export const tookBonusWords = (amount: number, source: string): string => `Took ${amount} bonus ${amount === 1 ? 'hit point' : 'hit points'}${source ? ` from ${source}` : ''}`;
