// The setting's ways of living (#2275; docs/specs/town.md, TWN12; twn-32, twn-35): 07 Downtime, `lifestyles[]`, each with its
// price a day. The option that the setting puts them behind is their only switch. The database reads the ways in play itself
// (private.ways_of_living): src/testing/lifestyleCases.ts holds the two to one table. Pure.
import { plainTrimmed as text } from '../library/linkMarks.ts';
import { entryOptionSpec, optionGate, type Choices } from '../library/optionGate.ts';
import { readTownPrice } from '../library/packShops.ts';
import { coinKeysOf } from './town.ts';
import { INN_QUALITIES, stackedList, type InnQuality } from './townFields.ts';

export interface WayOfLiving {
  /** How it is named to the database: its id, else its name in small letters. */
  ref: string;
  name: string;
  /** The book's words. */
  note: string;
  /** Coins a day; null: it takes none, ever. */
  price: Record<string, number> | null;
  /** The price where the setting has words or a dash in its place; '' otherwise. */
  printed: string;
  /** Rooms of this quality, and poorer ones, are free; null: it makes no room free. */
  quality: InnQuality | null;
  /** What a good night's rest gives one who lives so, as the pack has it; null when it says nothing. */
  onGoodRest: unknown[] | null;
  /** Its option is on. */
  on: boolean;
  /** The option it stands behind; '' when none. */
  option: string;
}

/** Every way that the setting has, in its order; of two of one `ref` the first counts, those in play apart from the others. */
export function readLifestyles(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): WayOfLiving[] {
  const coins = coinKeysOf(rulesSets);
  const read = stackedList(rulesSets, 'downtime', 'lifestyles').flatMap((entry): WayOfLiving[] => {
    const { inPlay, data } = optionGate({ kind: 'townEntry', data: entry }, choices);
    const name = text(data.name) || text(data.tier);
    if (!name) return [];
    const id = text(data.id);
    const rate = data.rate ?? data.cost;
    const price = readTownPrice(rate, coins);
    const word = (said: string) => INN_QUALITIES.find((quality) => quality === said.toLowerCase());
    return [{
      ref: id || name.toLowerCase(), name, note: text(data.note), price: 'coins' in price ? price.coins : null, printed: text(rate),
      quality: word(id) ?? word(name) ?? null, onGoodRest: Array.isArray(data.onGoodRest) ? data.onGoodRest : null, on: inPlay, option: entryOptionSpec(entry),
    }];
  });
  return read.filter((way, i) => read.findIndex((other) => other.ref === way.ref && other.on === way.on) === i);
}

/** Whether one who lives in a way of the quality `way` has a room of the quality `room` for nothing (twn-35). */
export const roomIsFree = (way: InnQuality | null, room: unknown): boolean => {
  const at = INN_QUALITIES.findIndex((quality) => quality === room);
  return way !== null && at >= 0 && INN_QUALITIES.indexOf(way) >= at;
};
