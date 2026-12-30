// Healing at dawn in a town, and Prepare spells after a night there (#2274; docs/specs/town.md, TWN11; L9; twn-38, twn-51,
// twn-63, twn-72; the migration …_town_2274_heal.sql). Data and logic only: the waking tile and its button come in a thread of
// their own.
//   * What each night and each full day gave is a row of townRest.ts's. Heal takes the rolls that the player entered, one a row;
//     the database adds them up, never above the maximum. A row heals once.
//   * A night in a town changes no spell. Prepare spells makes them ready as the morning of a night on an expedition does
//     (`afterRest`), once after each night or several.
//   * All of it is the character's player's and the GM's alone.
import { defineCommand, failed, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogEvent, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { afterRest, type RestLimits } from '../characters/afterRest.ts';
import { listProblem } from '../characters/magicState.ts';
import { preparedProblem, readPlay, type GroupRoom, type PreparedSpell } from '../characters/playState.ts';
import { undone } from './townInn.ts';
import { isRecord, notBought, sentIn, type Buyer } from './townShopBuy.ts';

/** What one night or one full day gives. */
export interface WakingHeal {
  id: string;
  what: 'night' | 'day';
  /** The dawn, or the end of the day, on the clock. */
  at: number;
  /** Hit points, or dice as the book writes them, to roll at the table. */
  heal: number | string;
  /** What the dice can give; null: hit points, or words that are no dice (any whole number from 0). */
  range: { least: number; most: number } | null;
}
export interface Waking {
  hp: number | null;
  max: number | null;
  /** In the order they were slept; empty at full hit points. */
  heals: WakingHeal[];
  /** A night has passed since the spells were last prepared. */
  prepare: boolean;
}

/** As public.town_waking sends it. Pure. */
export const readWaking = (sent: unknown): Waking | null =>
  isRecord(sent)
    ? {
        hp: typeof sent.hp === 'number' ? sent.hp : null,
        max: typeof sent.max === 'number' ? sent.max : null,
        heals: (Array.isArray(sent.heals) ? sent.heals.filter(isRecord) : []).map((row) => ({
          id: String(row.id),
          what: row.what === 'day' ? 'day' : 'night',
          at: Number(row.at),
          heal: typeof row.heal === 'number' ? row.heal : String(row.heal),
          range: typeof row.least === 'number' && typeof row.most === 'number' ? { least: row.least, most: row.most } : null,
        })),
        prepare: sent.prepare === true,
      }
    : null;

/** What the tile holds for this character; null: no tile. `caster`: as the camp's morning says it (`restRows`). Pure. */
export const wakingFor = (waking: Waking | null, caster: boolean): Waking | null => {
  const prepare = waking?.prepare === true && caster;
  return waking && (waking.heals.length > 0 || prepare) ? { ...waking, prepare } : null;
};

/** For the player of the character `who`, and the GM. `waking` null: nothing waits. The whole null: it couldn't be read. */
export async function loadWaking(db: Db, { campaignId, who }: { campaignId: string; who: string }): Promise<{ waking: Waking | null } | null> {
  const { data, error } = await db.rpc('town_waking', { campaign: campaignId, who });
  return error ? null : { waking: readWaking(data) };
}

/** What the database wrote on the lines under this name. */
const toldIn = (events: readonly LogEvent[]) => events.map(({ reason }) => sentIn(reason).rest).find(isRecord) ?? {};
const healSentence: LogSentence = ({ events }, { by, names, named }) => {
  const told = toldIn(events);
  const n = Number(told.healed ?? 0);
  return by(`healed ${named(names.characters, told.who, 'a character')} by ${n} ${n === 1 ? 'hit point' : 'hit points'} after a rest in the town`);
};
const prepareSentence: LogSentence = ({ events }, { by, names, named }) => by(`prepared the spells of ${named(names.characters, toldIn(events).who, 'a character')} after a night in the town`);

const theirs = (user: CurrentUser, guest: Buyer) => isGm(user, guest.campaignId) || (isMember(user, guest.campaignId) && guest.ownerUserId === user.id);

/** `done` false: it is not possible now, `message` says why, and nothing changed. `gainId`: the row that an Undo is on. */
export type WakingOutcome = { done: true; gainId: string } | { done: false; message: string };
const outcome = ({ data, error }: { data: string | null; error: Parameters<typeof notBought>[0] | null }): CommandResult<WakingOutcome> => {
  if (!error) return ok({ done: true, gainId: String(data) });
  const why = notBought(error);
  return why ? ok({ done: false, message: why.message }) : fromError(error);
};
const wrote = (_input: unknown, done: WakingOutcome) => (done.done ? { table: 'town_rest_gains' as const, id: done.gainId } : null);

/** "Heal": `rolls` has every row that the player saw, by its id, with the roll of its dice (null: hit points of its own). */
export const healInTown = defineCommand({
  name: 'town.heal',
  describe: healSentence,
  describeUndo: undone('town.heal', 'undid a healing in a town'),
  undo: [],
  log: 'simple',
  target: ({ guest }: { guest: Buyer; rolls: Record<string, number | null> }) => guest,
  allowed: theirs,
  wrote,
  run: async (db, _user, { guest, rolls }): Promise<CommandResult<WakingOutcome>> => outcome(await db.rpc('heal_in_town', { campaign: guest.campaignId, actor: guest.id, rolls })),
});

export interface TownSpells {
  guest: Buyer;
  /** The caster's choice; null: as it stands (one who prays, or who changes nothing). */
  chosen: PreparedSpell[] | null;
  /** As `character.chooseSpells` takes them. */
  slots: number[];
  glimmers?: GroupRoom | null;
  /** As the camp's morning takes them: the patron's penalty, a lost book. */
  limits?: RestLimits;
}

/** "Prepare spells" after a night in a town: the choice, checked as `character.chooseSpells` does, is ready at once, with no casts. */
export const prepareInTown = defineCommand({
  name: 'town.prepareSpells',
  describe: prepareSentence,
  describeUndo: undone('town.prepareSpells', 'undid the preparation of spells in a town'),
  undo: [],
  log: 'simple',
  target: ({ guest }: TownSpells) => guest,
  allowed: theirs,
  wrote,
  run: async (db, _user, { guest, chosen, slots, glimmers = null, limits }): Promise<CommandResult<WakingOutcome>> => {
    const problem = chosen && (listProblem(chosen) ?? preparedProblem(chosen, slots, glimmers));
    if (problem) return failed(problem);
    const found = await db.from('character_play').select('prepared, chosen, spells_cast').eq('actor_id', guest.id).maybeSingle();
    if (found.error) return fromError(found.error);
    const play = readPlay(found.data);
    const after = afterRest({ ...play, chosen: chosen ?? play.chosen }, limits, slots);
    return outcome(await db.rpc('prepare_in_town', { campaign: guest.campaignId, actor: guest.id, ready: after.prepared as unknown as Json, ...(after.chosen ? { kept: after.chosen as unknown as Json } : {}) }));
  },
});

export const WAKING_COMMANDS = [healInTown, prepareInTown] as const;
