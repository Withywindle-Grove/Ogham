// Hit points on the Player screen: whole numbers; HP may go below 0. At the most, + adds a temporary hit point, and the
// part of a typed number above the most becomes temporary too (#2380). The code's word for them stays "bonus".
import { defineCommand, failed, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { gmRuling, isOwner, type CharacterRef } from './commands.ts';
import { diceRange } from './creationRules.ts';
import { grantBonusHpSentence, setHpSentence } from './characterLog.ts';
import { BY_HAND, isByHand, partsOf, readSource, storedSource, withPart, marksOf, type BonusHpSource, type StoredBonusSource } from './hpParts.ts';

export type { BonusHpMarks, BonusHpSource } from './hpParts.ts';

/** An empty current HP shows as full; null when there's no max either. */
export function shownHp(current: number | null, max: number | null): number | null {
  return current ?? max;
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

type SetHpInput = {
  character: CharacterRef;
  hpCurrent: number;
  bonusLeft?: number;
  /** The bonus held before the change (null: none), so points above it are kept as added by hand (#2380). */
  held?: BonusHp | null;
};

/**
 * Points added by hand (#2380). With none held before: a source of their own, and no end (they stay until used or set
 * to 0). With some held: one more part, and the source and the end stay as they are.
 */
function addedByHand(held: BonusHp | null, amount: number): Pick<HpColumns, 'bonus_hp_source' | 'bonus_hp_until_rest' | 'bonus_hp_ends_at'> {
  if (!held) return { bonus_hp_source: { name: BY_HAND }, bonus_hp_until_rest: false, bonus_hp_ends_at: null };
  return { bonus_hp_source: storedSource(held.source, withPart(partsOf(held.amount, held.source), { name: BY_HAND }, amount - held.amount, true)) };
}

/** The columns of the character's row a change of hit points writes, or the words for an input that isn't whole. */
function hpColumns(input: SetHpInput): HpColumns | string {
  if (!Number.isInteger(input.hpCurrent)) return 'HP must be a whole number.';
  const { bonusLeft, held } = input;
  if (bonusLeft !== undefined && !(Number.isInteger(bonusLeft) && bonusLeft >= 0)) return 'Temporary HP must be a whole number, 0 or more.';
  const added = held !== undefined && bonusLeft !== undefined && bonusLeft > (held?.amount ?? 0) ? addedByHand(held, bonusLeft) : {};
  const bonus = bonusLeft === undefined ? {} : bonusLeft === 0 ? NO_BONUS_HP : { ...added, bonus_hp: bonusLeft };
  return { hp_current: input.hpCurrent, ...bonus };
}

/** What a change of hit points writes on the character's row: current HP, and with `bonusLeft` the bonus columns. */
export type HpColumns = { hp_current: number; bonus_hp?: number | null; bonus_hp_source?: StoredBonusSource | null; bonus_hp_until_rest?: boolean; bonus_hp_ends_at?: null };

/** A change of hit points shown at once (perf P7a): the character and the columns its row will hold. */
export interface HpChange {
  characterId: string;
  columns: HpColumns;
}

/** The key a character's hit points are known by while a tap on them waits or goes back (perf P7a). */
export const hpKey = (characterId: string): string => `hp:${characterId}`;

/**
 * The owner or the GM sets current HP on an approved character still in play. With `bonusLeft` (pp-32), the bonus hit
 * points held after it, fewer or more, are written in the same change, so one log line and one Undo cover both; 0 is
 * stored as none. Points above what was `held` are added by hand (`addedByHand`, #2380).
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

/** How they end: at the character's next rest, at a time on the campaign clock (seconds), or neither. */
export type BonusHpEnd = 'rest' | { atClock: number } | null;

/** A character's bonus hit points as kept. */
export interface BonusHp {
  amount: number;
  /** The newest source, with the parts when others gave some too (hpParts.ts). */
  source: StoredBonusSource;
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
  return { amount, source: readSource(row.bonus_hp_source), untilRest: row.bonus_hp_until_rest, endsAt };
}

/** The bonus held once `amount` is left, as `character.setHp` keeps it: null at 0; points above what was held are by hand. */
export function bonusAfter(held: BonusHp | null, amount: number): BonusHp | null {
  if (amount <= 0) return null;
  if (held && amount <= held.amount) return { ...held, amount };
  const { bonus_hp_source: source } = addedByHand(held, amount);
  return { amount, source: source ?? { name: BY_HAND }, untilRest: held?.untilRest ?? false, endsAt: held?.endsAt ?? null };
}

/**
 * Hit points after a heal or damage of N (pp-32; FX3-13, #835), the one rule the camp rest, the scene's rest pad and the
 * HP box share. Damage (a negative change) takes the bonus first and the rest from hit points, below 0 too; a heal (a
 * positive change) goes to hit points only, never refills the bonus, stops at `max`, never lowers hit points already
 * above it, and with no maximum (null or left out) adds the whole amount. Says how much of the damage each took, for the split's
 * words ("3 from temporary HP, 2 from HP", `splitWords`).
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

type GrantBonusInput = {
  character: CharacterRef;
  amount: number;
  source: BonusHpSource;
  ends: BonusHpEnd;
  /** The bonus held before the grant, which it adds to; none held when null or left out. */
  held?: BonusHp | null;
};

/** What a grant of bonus hit points keeps, or the words for an input it refuses. */
function grantedBonus(input: GrantBonusInput): BonusHp | string {
  const { amount, source, ends } = input;
  if (!(Number.isInteger(amount) && amount >= 1)) return 'Temporary HP must be a whole number, 1 or more.';
  const name = source.name.trim();
  if (name === '') return 'Say what grants the temporary HP.';
  const endsAt = ends !== null && ends !== 'rest' ? ends.atClock : null;
  if (endsAt !== null && !(Number.isInteger(endsAt) && endsAt >= 0)) return 'The end must be a time on the campaign clock.';
  const own: BonusHpSource = { ...(source.id === undefined ? {} : { id: source.id }), name, ...marksOf({ ...source }) };
  const parts = withPart(input.held ? partsOf(input.held.amount, input.held.source) : [], own, amount, false);
  return { amount: parts.reduce((sum, part) => sum + part.amount, 0), source: storedSource(own, parts), untilRest: ends === 'rest', endsAt };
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
 * is added to what other sources gave, replaces what is left of its own, and its end is the end of them all (#2380); one
 * logged event, Undo puts back the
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

/** What a marching circle marks: a character who is down, or at half of the most hit points or less (mmo-1, mmo-2). */
export type Hurt = 'down' | 'half';

/**
 * The mark of a character's hit points (#1284): down by the rules' own mark (`isDown`), else at half of the most or less.
 * Null for more than half, and with no hit points set; with no most set there is no half, and with no mark for down in the
 * rules no one is down (mmo-6). Temporary hit points do not count. The half is Francis's choice; no book gives it.
 */
export function hurtOf(hp: number | null, max: number | null, downAt: number | null): Hurt | null {
  if (isDown(hp, downAt)) return 'down';
  return hp !== null && max !== null && max > 0 && hp * 2 <= max ? 'half' : null;
}

/** What a screen reader hears for the mark, after the name (mmo-5). */
export const HURT_WORDS: Record<Hurt, string> = { down: 'down', half: 'half or less' };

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
 * A burst's toast: "Took 3 damage, 5 of 8", "Healed 3, 8 of 8, at the most", "Took 5 damage, 0 of 8: Down"; a −
 * that changes nothing says why ("Wren is at the lowest already, 0 of 8"); taps that cancel out say "No change".
 */
export function burstWords(input: { name: string; start: number; now: number; max: number | null; downAt: number | null; step: 1 | -1 }): string {
  const { name, start, now, max, downAt, step } = input;
  if (now < start) return `Took ${start - now} damage, ${figureWords(now, max, downAt)}`;
  if (now > start) return `Healed ${now - start}, ${figureWords(now, max, downAt)}`;
  if (step < 0 && now <= 0) return `${name} is at the lowest already, ${figureWords(now, max, downAt).replace(', the lowest it goes', '')}`;
  return `No change, ${figureLine(now, max)}`;
}

// What a person sees of bonus hit points (pp-33, ticket #637; page 66 of december, approved 2026-12-06): the band's and
// the split's words, a tap of − or + against them, and how a trait's grant is taken (a roll asked, or a figure taken).

/** The band's words (06): "+4 temporary" (#2380). */
export const bonusWords = (amount: number): string => `+${amount} temporary`;

/**
 * The split's words (06's, with a comma for its middle dot: page 66, Francis 2026-12-06): "3 from temporary HP, 2 from HP".
 */
export const splitWords = (fromBonus: number, fromHp: number): string => `${fromBonus} from temporary HP, ${fromHp} from HP`;

/** The band's pips (page 66, R5): one a point up to this many; above it, one block as long as these, so it never grows. */
export const BONUS_PIPS_MOST = 12;

/** Hit points and bonus hit points together, as a tap of − or + moves them. */
export interface HpAndBonus {
  hp: number;
  bonus: number;
}

/**
 * One tap of − or + with bonus hit points (page 66, R1; #2380): − takes a point of the bonus while any is left (hit
 * points stay as they are, at 0 or below too), then one of hit points, never past 0; + heals below the most, and at the
 * most (or above it) adds a point to the bonus.
 */
export function stepWithBonus(now: HpAndBonus, max: number | null, step: 1 | -1): HpAndBonus {
  if (step > 0 && max !== null && now.hp >= max) return { hp: now.hp, bonus: now.bonus + 1 };
  if (step < 0 && now.bonus <= 0 && now.hp <= 0) return { hp: now.hp, bonus: now.bonus };
  // Otherwise it is the one rule's change of 1 (FX3-13).
  const { hp, bonus } = splitHpChange({ ...now, max, change: step });
  return { hp, bonus };
}

/** What Set keeps (#2380): the part of a typed number above the most joins the bonus on the pop-up's line. */
export function typedHp(typed: number, bonus: number, max: number | null): HpAndBonus {
  const above = max === null ? 0 : Math.max(0, typed - max);
  return { hp: typed - above, bonus: bonus + above };
}

/**
 * A burst's toast with bonus hit points held (page 66, D1 and D2; R7): the first line counts the damage both took
 * ("Took 6 damage, 20 of 27"), the second is the split ("4 from temporary HP, 2 from HP"). A burst the bonus had no part in
 * reads as `burstWords`, with no second line.
 */
export function burstWordsWithBonus(input: {
  name: string;
  start: HpAndBonus;
  now: HpAndBonus;
  max: number | null;
  downAt: number | null;
  step: 1 | -1;
}): { text: string; split: string | null } {
  const { name, start, now, max, downAt, step } = input;
  const fromBonus = Math.max(0, start.bonus - now.bonus);
  if (fromBonus === 0) return { text: burstWords({ name, start: start.hp, now: now.hp, max, downAt, step }), split: null };
  const lost = start.hp + start.bonus - (now.hp + now.bonus);
  const text = lost > 0 ? `Took ${lost} damage, ${figureWords(now.hp, max, downAt)}` : lost < 0 ? `Healed ${-lost}, ${figureWords(now.hp, max, downAt)}` : `No change, ${figureLine(now.hp, max)}`;
  return { text, split: splitWords(fromBonus, Math.max(0, start.hp - now.hp)) };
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
 * turn and an hour not known, the source alone, as built. Points added by hand say nothing (#2380).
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
  const source = isByHand(bonus.source) ? '' : bonus.source.name;
  return [source, time].filter(Boolean).join(', ');
}

/** "Took 4 temporary hit points from Bark hide" (page 66, C1): the taking's toast, with Undo. */
export const tookBonusWords = (amount: number, source: string): string => `Took ${amount} temporary ${amount === 1 ? 'hit point' : 'hit points'}${source ? ` from ${source}` : ''}`;
