// The inventory module's purse lines (LW8, #1523; spec log-words-rest, "LW6 to LW11"), in the approved words (Francis,
// 2026-11-13; plan dec-6-purse, "Piece c's pictures and words"; pu-7): characters' names, never players'; no closing
// full stop, as written there. Moved word for word from core's describeEntry, with the helpers only these lines use:
// whose purse each line touched, and which way. How much moved is LogWords' coinAmount.
import { coinChange, type LogEntry, type LogEvent, type LogSentence, type LogWords } from '../../core/events.ts';

/** The entry's purse lines, the one that gained coin and the one that lost it, and whose purse a line touched. */
function sidesOf(entry: LogEntry, { names, named }: LogWords) {
  const purseLines = entry.events.filter((e) => e.targetTable === 'purses');
  const purseWhose = (e: LogEvent | undefined) => {
    const purse = e && typeof e.targetId === 'string' ? names.purses?.get(e.targetId) : undefined;
    if (!purse) return null;
    return purse.actorId ? named(names.characters, purse.actorId, 'a character') : 'the stash';
  };
  const gaining = purseLines.find((e) => coinChange(e).some((c) => c.n > 0));
  const losing = purseLines.find((e) => coinChange(e).some((c) => c.n < 0));
  // A move's line keeps the other side as its reason ("with:<character id>" or "with:stash"; the purse functions set
  // it), so a reader who sees only one side's line still reads both names, and never an amount they couldn't read.
  const otherSide = (e: LogEvent | undefined) => {
    const said = e?.reason?.startsWith('with:') ? e.reason.slice(5) : null;
    return said === null ? null : said === 'stash' ? 'the stash' : named(names.characters, said, 'a character');
  };
  const side = (mine: LogEvent | undefined, theirs: LogEvent | undefined) => purseWhose(mine) ?? otherSide(theirs) ?? 'someone';
  return { purseWhose, gaining, losing, side };
}

/** Did the GM do it? */
const byGm = ({ main }: LogEntry, { names }: LogWords) => main.actorUserId !== null && names.gms?.has(main.actorUserId) === true;

export const spendSentence: LogSentence = (entry, words) => {
  const { purseWhose, losing } = sidesOf(entry, words);
  return `${words.capital(purseWhose(losing) ?? 'someone')} spent ${words.coinAmount()}${entry.main.reason ? `: ${entry.main.reason}` : ''}`;
};

export const addCoinSentence: LogSentence = (entry, words) => {
  const { purseWhose, gaining } = sidesOf(entry, words);
  const to = purseWhose(gaining);
  // A player's own add (PLT10): "Wren gained 30 herons". Only the character's player, or the GM, adds to a purse.
  if (entry.main.actorUserId !== null && words.names.gms && !words.names.gms.has(entry.main.actorUserId)) return `${words.capital(to ?? 'someone')} gained ${words.coinAmount()}`;
  return to === 'the stash' ? `${words.gm} put ${words.coinAmount()} in the stash` : `${words.gm} gave ${to ?? 'someone'} ${words.coinAmount()}`;
};

// The database's own line (#2628): the coin creation left, paid as the character was approved. Its player and the GM read it.
export const startingCoinSentence: LogSentence = (entry, words) => {
  const { purseWhose, gaining } = sidesOf(entry, words);
  return `${words.capital(purseWhose(gaining) ?? 'someone')} started with ${words.coinAmount()}`;
};

// "You took …" on the GM's own screen (sitting C of loop 4, ⚑ 11).
export const removeCoinSentence: LogSentence = (entry, words) => {
  const { purseWhose, losing } = sidesOf(entry, words);
  return `${words.gm} took ${words.coinAmount()} from ${purseWhose(losing) ?? 'someone'}`;
};

// "<Name> took 10 herons from the stash"; a take from a Down or dead character, made before #1871 ended them, still
// reads "<Name> took 10 herons from <Other>".
// The GM's moves are never credited to a character (the lead, 2026-11-13): "Your GM moved 10 herons from Wren to
// Moss." and "Your GM gave Moss 10 herons from the stash." (on her own screen "You gave …", sb4-14, and "You moved
// …", sitting C of loop 4, ⚑ 11).
export const takeCoinSentence: LogSentence = (entry, words) => {
  const { gaining, losing, side } = sidesOf(entry, words);
  const taker = side(gaining, losing);
  const from = side(losing, gaining);
  if (byGm(entry, words)) {
    return from === 'the stash' ? `${words.gm} gave ${taker} ${words.coinAmount()} from the stash.` : `${words.gm} moved ${words.coinAmount()} from ${from} to ${taker}.`;
  }
  return `${words.capital(taker)} took ${words.coinAmount()} from ${from}`;
};

// "<Name> gave <Other> 5 herons" (the one line both read); "<Name> put 10 herons in the stash". The GM's give (#1871)
// reads as the GM's take does, never credited to a character: "Your GM moved 5 herons from Wren to Moss."
export const giveCoinSentence: LogSentence = (entry, words) => {
  const { gaining, losing, side } = sidesOf(entry, words);
  const from = side(losing, gaining);
  const to = side(gaining, losing);
  if (byGm(entry, words)) return `${words.gm} moved ${words.coinAmount()} from ${from} to ${to}.`;
  const giver = words.capital(from);
  return to === 'the stash' ? `${giver} put ${words.coinAmount()} in the stash` : `${giver} gave ${to} ${words.coinAmount()}`;
};
