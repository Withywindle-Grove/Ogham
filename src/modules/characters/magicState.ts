// A character's magic as state (December step 8, piece A; docs/plans/dec-8-magic-first-cut.md; mp-1, mp-2, mp-4,
// mp-6, mm-1). Three things kept apart, all in character_play:
//   * ready today: `prepared` (what the Player screen lists; the rest makes the chosen set ready, piece D);
//   * chosen for the next rest: `chosen` (mp-2), null when nothing new is chosen (the next rest brings back today's);
//   * cast today: `spells_cast`, a count per spell and level, never more than the times it is ready (mm-1's dots).
// Each command checks can(), writes an event and is undone by its opposite: choose again with the list before, uncast
// after a cast, the GM's set again with all three before. Casting goes through the database (cast_spell) so two
// devices can't both spend the last casting; the GM's set goes through set_spells, which refuses anyone else.
import { defineCommand, failed, fromError, fromWrite, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { playKey, preparedProblem, readPlay, type CharacterPlay, type GroupRoom, type PreparedSpell } from './playState.ts';
import { castUndoneSentence } from '../expedition/castLog.ts';
import type { CastLength } from '../expedition/spellEffect.ts';
import { castSentence, chooseSpellsSentence, sameAsYesterdaySentence, setSpellsSentence } from './characterLog.ts';

type Target = { id: string; campaignId: string; ownerUserId: string | null };

/** The owner (a member of the campaign) or the GM: as character_play's own rule. */
const mayChange = (user: CurrentUser, character: Target) =>
  isGm(user, character.campaignId) || (isMember(user, character.campaignId) && character.ownerUserId === user.id);

/**
 * The key a spell's castings are counted under: "<level>:<spell id>", and "~<level>:<spell id>" for the entries
 * memorised the reversed way (MP-1's ruling: the two ways are counted apart; the database's cast_spell and set_spells
 * build the same).
 */
export const castKey = (level: number, spell: string, reversed = false) => `${reversed ? '~' : ''}${level}:${spell}`;

/** The key an entry's castings are counted under: its level, its spell and its way (`castKey`). */
export const entryKey = (p: PreparedSpell) => castKey(p.level, p.spell, p.reversed === true);

/** The highest spell level and the longest spell id the database takes (cast_spell checks the same). */
export const SPELL_LEVEL_LIMIT = 99;
export const SPELL_ID_LIMIT = 200;

/**
 * One ready spell as the Magic tab shows it (mm-1): one row a spell, level and way, a dot a casting when it is ready
 * more than once. A spell memorised both ways at one level is two rows (MP-2).
 */
export interface ReadySpell {
  spell: string;
  level: number;
  /** Memorised its reversed way (MP-2): cast that way, under the "~" key. */
  reversed?: true;
  /** How many times it is ready at this level. */
  times: number;
  /** How many of those are cast (never more than `times`). */
  cast: number;
}

/**
 * Today's ready spells, one row a spell and level, in the order first prepared (level by level, lowest first), each
 * with its castings spent. A count left over from a list that has since shrunk reads as all of them spent.
 */
export function readySpells(play: Pick<CharacterPlay, 'prepared' | 'spellsCast'>): ReadySpell[] {
  const rows = new Map<string, ReadySpell>();
  for (const p of play.prepared) {
    const key = entryKey(p);
    const row = rows.get(key);
    if (row) row.times += 1;
    else rows.set(key, { spell: p.spell, level: p.level, ...(p.reversed ? { reversed: true as const } : {}), times: 1, cast: 0 });
  }
  for (const [key, row] of rows) row.cast = Math.min(row.times, play.spellsCast[key] ?? 0);
  return [...rows.values()].sort((a, b) => a.level - b.level);
}

/** What the next rest makes ready: the chosen set, or today's ready set when nothing new is chosen (mm-5). */
export function nextReady(play: Pick<CharacterPlay, 'prepared' | 'chosen'>): PreparedSpell[] {
  return play.chosen ?? play.prepared;
}

/**
 * Whether the character's first spells are open (fsr-1, fsr-7): never rested (nor set by the GM by hand) and nothing
 * cast today. While open, a choice in Prepare is ready at once. Never stored: a cast closes them and its Undo opens
 * them again with no write of its own. The one place the rule is written. An always-ready glimmer's cast (level 0,
 * not in the ready list, as cast_spell reads it) leaves them open: it is never chosen in Prepare, so fsr-7's reason
 * doesn't apply (sitting C, M3).
 */
export function firstSpellsOpen(play: Pick<CharacterPlay, 'restedOnce' | 'spellsCast'> & { prepared?: readonly PreparedSpell[] }): boolean {
  const ready = new Set((play.prepared ?? []).map(entryKey));
  const glimmer = (key: string) => key.startsWith('0:') && !ready.has(key);
  return !play.restedOnce && !Object.entries(play.spellsCast).some(([key, n]) => n > 0 && !glimmer(key));
}

/** Whether a cast of `spell` at `level` (the way memorised) closes the first spells (fsr-8's toast sentence): open now, and not after it. */
export function castClosesFirstSpells(play: Pick<CharacterPlay, 'restedOnce' | 'spellsCast' | 'prepared'>, spell: string, level: number, reversed = false): boolean {
  const key = castKey(level, spell, reversed);
  return firstSpellsOpen(play) && !firstSpellsOpen({ ...play, spellsCast: { ...play.spellsCast, [key]: (play.spellsCast[key] ?? 0) + 1 } });
}

/** A level's spells a day under the patron's penalty (`SpellsADay` of patronStanding.ts): 0 withholds the level. */
export interface LevelCut {
  level: number;
  count: number;
}

/** How a rest is limited (MP-2): the levels the patron's penalty cuts, and whether an arcane caster's book is at hand. */
export interface RestLimits {
  /** While disfavoured: each cut level keeps only its first `count` entries (0: none) when the list becomes ready. */
  cut?: readonly LevelCut[];
  /**
   * False for an arcane caster with no book at hand (spec, The rest; story 58): nothing new is studied, so the spells
   * still in memory (today's, less the castings spent) stay ready and the choice waits. Until loop 9c, always at hand.
   */
  bookAtHand?: boolean;
}

/** A list cut to the penalty's counts: at each cut level its first `count` entries, in the list's order; others kept. */
export function cutToCounts(list: readonly PreparedSpell[], cut: readonly LevelCut[]): PreparedSpell[] {
  const left = new Map(cut.map((c) => [c.level, Math.max(0, c.count)]));
  return list.filter((p) => {
    const n = left.get(p.level);
    if (n === undefined) return true;
    left.set(p.level, n - 1);
    return n > 0;
  });
}

/** Today's ready spells less those whose castings are spent (the last of each spell and way spent first). */
export function stillInMemory(play: Pick<CharacterPlay, 'prepared' | 'spellsCast'>): PreparedSpell[] {
  const spent = new Map(Object.entries(play.spellsCast));
  return [...play.prepared].reverse().filter((p) => {
    const n = spent.get(entryKey(p)) ?? 0;
    if (n <= 0) return true;
    spent.set(entryKey(p), n - 1);
    return false;
  }).reverse();
}

/**
 * The spells after a rest that brings magic back (piece D): the chosen set ready (cut to the patron's penalty, MP-2),
 * nothing chosen anew, no casts. An arcane caster with no book at hand keeps what is still in memory and its choice.
 */
export function afterRest(
  play: Pick<CharacterPlay, 'prepared' | 'chosen'> & Partial<Pick<CharacterPlay, 'spellsCast'>>,
  limits: RestLimits = {},
): Pick<CharacterPlay, 'prepared' | 'chosen' | 'spellsCast'> {
  const cut = limits.cut ?? [];
  if (limits.bookAtHand === false) return { prepared: cutToCounts(stillInMemory({ prepared: play.prepared, spellsCast: play.spellsCast ?? {} }), cut), chosen: play.chosen, spellsCast: {} };
  return { prepared: cutToCounts(nextReady(play), cut), chosen: null, spellsCast: {} };
}

/** Casts kept only for spells still ready (by way), and never more than the times each is ready (after the GM changes the ready set). */
export function trimCasts(spellsCast: Record<string, number>, ready: PreparedSpell[]): Record<string, number> {
  const times = new Map<string, number>();
  for (const p of ready) times.set(entryKey(p), (times.get(entryKey(p)) ?? 0) + 1);
  return Object.fromEntries(Object.entries(spellsCast).flatMap(([key, n]) => {
    const most = Math.min(n, times.get(key) ?? 0);
    return most > 0 ? [[key, most]] : [];
  }));
}

/** Why a spell list can't be stored, or null when it can: every entry a spell id and a whole-number level. */
function listProblem(list: PreparedSpell[]): string | null {
  const bad = list.find((p) => !p.spell.trim() || p.spell.length > SPELL_ID_LIMIT || !Number.isInteger(p.level) || p.level < 0 || p.level > SPELL_LEVEL_LIMIT);
  return bad ? 'One of those spells is missing its name or level.' : null;
}

/** What a save of the choice left: the list, and whether it became today's spells at once (fsr-1). */
export interface SavedChoice {
  chosen: PreparedSpell[] | null;
  atOnce: boolean;
}

/**
 * Choose the spells for the next rest (mp-1, mp-2; the simple log). Open at any time, for the owner and the GM; it
 * never touches what is ready today, except while the first spells are open (fsr-1): then a list given becomes what
 * is ready, at once, and nothing is left chosen. `chosen` null clears a choice (the next rest brings back today's);
 * Undo is this command again with the list before. A list that doesn't fit the slots is refused (Prepare's "Level 1
 * is full"), open or not.
 */
export const chooseSpells = defineCommand({
  name: 'character.chooseSpells',
  describe: chooseSpellsSentence,
  log: 'simple',
  /** `glimmers`: a prepared cantrip group's room (`cantripGroupOf`), so its level-0 choices fit (SB-3); none without one. */
  target: (input: { character: Target; chosen: PreparedSpell[] | null; slots: number[]; glimmers?: GroupRoom | null }) => input.character,
  allowed: (user, character) => mayChange(user, character),
  run: async (db, _user, input): Promise<CommandResult<SavedChoice>> => {
    if (input.chosen) {
      const problem = listProblem(input.chosen) ?? preparedProblem(input.chosen, input.slots, input.glimmers ?? null);
      if (problem) return failed(problem);
    }
    // Read first: open or not decides where the list goes (a missing row reads as open).
    const found = await db.from('character_play').select('prepared, spells_cast, rested_once').eq('actor_id', input.character.id).maybeSingle();
    if (found.error) return fromError(found.error);
    const atOnce = input.chosen !== null && firstSpellsOpen(readPlay(found.data));
    const change = atOnce ? { prepared: input.chosen as unknown as Json, chosen: null } : { chosen: input.chosen as unknown as Json };
    const saved = fromWrite(
      await db
        .from('character_play')
        .upsert({ actor_id: input.character.id, campaign_id: input.character.campaignId, ...change })
        .select('actor_id'),
    );
    return saved.ok ? ok({ chosen: input.chosen, atOnce }) : saved;
  },
});

/**
 * Same as yesterday ("Pick", mm-4; the simple log): today's ready spells, as stored, become the choice for the next
 * rest, in one tap. Gives back the list chosen and the choice before it, for the toast's Undo (chooseSpells with it).
 */
export const sameAsYesterday = defineCommand({
  name: 'character.sameAsYesterday',
  describe: sameAsYesterdaySentence,
  log: 'simple',
  target: (input: { character: Target }) => input.character,
  allowed: (user, character) => mayChange(user, character),
  run: async (db, _user, input): Promise<CommandResult<{ chosen: PreparedSpell[]; before: PreparedSpell[] | null }>> => {
    const found = await db.from('character_play').select('prepared, chosen').eq('actor_id', input.character.id).maybeSingle();
    if (found.error) return fromError(found.error);
    const play = readPlay(found.data);
    const saved = fromWrite(
      await db
        .from('character_play')
        .upsert({ actor_id: input.character.id, campaign_id: input.character.campaignId, chosen: play.prepared as unknown as Json })
        .select('actor_id'),
    );
    return saved.ok ? ok({ chosen: play.prepared, before: play.chosen }) : saved;
  },
});

type CastInput = {
  character: Target;
  spell: string;
  level: number;
  /**
   * The entry is memorised its reversed way (MP-1, MP-2; `reverseAt: "memorise"`): its castings are counted apart, under
   * the "~" key, and the database casts only the entries so marked. Not the way chosen at the cast (`reverseAt: "cast"`),
   * which spends the spell's own casting.
   */
  reversed?: boolean;
  /** The spell's name, for a refusal's words. */
  name?: string;
  /**
   * An always-ready glimmer's uses a day (`known.usesPerDay`; MG3, SB-5): the database cannot read the pack, so the cast
   * passes the limit; it is taken only at level 0, a whole number from 1 to 99. Left out, an always-ready glimmer casts
   * at will.
   */
  usesPerDay?: number | null;
  /**
   * The light the cast starts (the magic loop, MG6; SB-8): its light type, how long it burns (null: until put out) and
   * when it warns, worked out from the pack (`spellLight`), since the database cannot read it. Lit under the spell's
   * name with no item line; the light lit before is put out with its time kept. Left out: the cast lights nothing.
   * Only a cast passes it: the Undo gives the light before back by itself, while the light is still the spell's.
   */
  light?: { typeId: string; seconds: number | null; warnSeconds: number | null } | null;
  /**
   * What the cast puts on people (MGT3, #1002). Only a cast passes it. The database reads the spell, the condition and
   * the party for itself: it takes only the length, and which way a yes or no goes where the pack's options differ.
   */
  effect?: CastEffect | null;
};

/** Whom a cast's status goes on, and what `spellInPlay` and `castLength` (spellEffect.ts) say of the spell. */
export interface CastEffect {
  /** The people marked, the caster's own id among them for a spell on the caster alone. Empty: no status. */
  targets: string[];
  conditionId: string | null;
  length: CastLength | null;
  cumulative: boolean | null;
  concentration: boolean;
}

/** The effect's part of the cast_spell call: whom, what, how long; the length serves the ring of a concentration spell too. */
const effectArgs = (effect: CastEffect, name: string | undefined) => ({
  ...(effect.targets.length > 0 && effect.conditionId ? { targets: effect.targets, condition_id: effect.conditionId } : {}),
  ...(effect.length?.timer ? { timer_seconds: effect.length.timer.seconds, timer_unit: effect.length.timer.unit } : {}),
  ...(effect.length?.timer && effect.length.figures ? { length_figures: effect.length.figures as unknown as Json } : {}),
  ...(effect.length?.untilRest ? { until_rest: true } : {}),
  ...(effect.cumulative !== null ? { cumulative: effect.cumulative } : {}),
  concentration: effect.concentration,
  ...(name ? { spell_name: name } : {}),
});

/** The cast_spell call's arguments: the uses a day, the light and the effect only when given (the last two only with a cast). */
const castArgs = (input: CastInput, change: 1 | -1) => ({
  actor: input.character.id,
  spell: input.spell,
  spell_level: input.level,
  change,
  ...(input.reversed ? { reversed: true } : {}),
  ...(input.usesPerDay != null ? { uses_per_day: input.usesPerDay } : {}),
  ...(change === 1 && input.light
    ? {
        light_type: input.light.typeId,
        light_name: input.name ?? input.spell,
        ...(input.light.seconds !== null ? { burn_seconds: input.light.seconds } : {}),
        ...(input.light.warnSeconds !== null ? { warn_seconds: input.light.warnSeconds } : {}),
      }
    : {}),
  ...(change === 1 && input.effect ? effectArgs(input.effect, input.name) : {}),
});

/** The database's refusal in the spell's own name ("Every casting of Mire lamp is spent."). */
function castResult(result: { data: unknown; error: { code?: string; message: string } | null }, name: string | undefined): CommandResult<Record<string, number>> {
  if (result.error) {
    const refused = fromError<Record<string, number>>(result.error);
    return !refused.ok && refused.reason === 'failed' && name ? { ...refused, message: refused.message.replace('that spell', name).replace('That spell', name) } : refused;
  }
  return ok(readPlay({ spells_cast: result.data }).spellsCast);
}

/** A cast or its Undo shown at once (DC5, #889): the character, the casting's key (`castKey`), and one more or one less. */
export interface CastChange {
  characterId: string;
  key: string;
  by: 1 | -1;
}

/**
 * The change a cast (1) or an uncast (-1) shows at once: one casting more or less on today's count. Whether one is
 * left to cast, and the light a cast starts, are the database's (they show with the read that follows).
 */
const castChange = (input: CastInput, by: 1 | -1) => {
  const payload: CastChange = { characterId: input.character.id, key: castKey(input.level, input.spell, input.reversed === true), by };
  return { campaignId: input.character.campaignId, kind: by === 1 ? 'character.castSpell' : 'character.uncastSpell', values: [playKey(input.character.id)], payload };
};

/**
 * Cast a ready spell (mp-6: one tap, never asks who or where; the simple log, so Undo from the log works, mp-8): one
 * casting of it is spent. The database does the counting with the row locked: of two devices casting the last
 * casting at once, one succeeds and the other is refused with a reason. Gives back today's casts. Shown at once (DC5,
 * #889): one casting more. With `effect` (#1002) the same change puts the spell's status on people and its ring on the
 * caster; the log's one Undo takes all of it back.
 */
export const castSpell = defineCommand({
  name: 'character.castSpell',
  describe: castSentence,
  log: 'simple',
  // The statuses it put on are marked undone (#1002); the database lists it in public.undoable_makings.
  undo: ['making'],
  describeUndo: castUndoneSentence,
  target: (input: CastInput) => input.character,
  allowed: (user, character) => mayChange(user, character),
  change: (input) => castChange(input, 1),
  run: async (db, _user, input): Promise<CommandResult<Record<string, number>>> =>
    castResult(await db.rpc('cast_spell', castArgs(input, 1)), input.name),
});

/** Undo a cast (the toast's Undo; the simple log): one casting of that spell comes back. Shown at once (DC5, #889). */
export const uncastSpell = defineCommand({
  name: 'character.uncastSpell',
  describe: castSentence,
  log: 'simple',
  target: (input: CastInput) => input.character,
  allowed: (user, character) => mayChange(user, character),
  change: (input) => castChange(input, -1),
  run: async (db, _user, input): Promise<CommandResult<Record<string, number>>> =>
    castResult(await db.rpc('cast_spell', castArgs(input, -1)), input.name),
});

/** The three things the GM's set changes; what it leaves out stays as it is. */
export interface SpellsSet {
  ready?: PreparedSpell[];
  /** Null clears the choice. */
  chosen?: PreparedSpell[] | null;
  spellsCast?: Record<string, number>;
}

/**
 * The GM fills or changes anyone's spells at any time (mp-4; GM only; the simple log): what is ready, what is chosen,
 * what is cast. A new ready set with no casts given keeps the casts of the spells still ready (trimmed in the database). Gives
 * back all three as they were, so Undo is this command again with them.
 */
export const setSpells = defineCommand({
  name: 'character.setSpells',
  describe: setSpellsSentence,
  log: 'simple',
  target: (input: { character: Target } & SpellsSet) => input.character,
  allowed: (user, character) => isGm(user, character.campaignId),
  run: async (db, _user, input): Promise<CommandResult<Required<SpellsSet>>> => {
    for (const list of [input.ready, input.chosen]) {
      const problem = list ? listProblem(list) : null;
      if (problem) return failed(problem);
    }
    if (input.spellsCast && Object.values(input.spellsCast).some((n) => !Number.isInteger(n) || n < 0)) return failed('A count of casts must be a whole number, 0 or more.');
    const found = await db.from('character_play').select('prepared, chosen, spells_cast').eq('actor_id', input.character.id).maybeSingle();
    if (found.error) return fromError(found.error);
    const was = readPlay(found.data);
    const ready = input.ready ?? was.prepared;
    const chosen = input.chosen === undefined ? was.chosen : input.chosen;
    // No casts given: the database keeps today's, trimmed to the new ready set against the locked row, so a cast made
    // on another device since this read isn't lost.
    const spellsCast = input.spellsCast ? trimCasts(input.spellsCast, ready) : null;
    const { error } = await db.rpc('set_spells', { actor: input.character.id, new_ready: ready as unknown as Json, new_chosen: chosen as unknown as Json, new_cast: spellsCast });
    if (error) return fromError(error);
    return ok({ ready: was.prepared, chosen: was.chosen, spellsCast: was.spellsCast });
  },
});

/** The commands of piece A, for the module's registry. */
export const MAGIC_STATE_COMMANDS = [chooseSpells, sameAsYesterday, castSpell, uncastSpell, setSpells] as const;

