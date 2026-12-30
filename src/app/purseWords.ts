// The coin sheet's toasts, in the log line's words (K10, K13, K15; moved out of PurseSheet.tsx by FB-12, #1400, to keep
// that file under the size rule, cs-10).
import type { NamedCarrier } from '../modules/inventory/inventory.ts';

/** The toast after a spend, in the log line's words: "Wren spent 2 herons: a room at the inn". */
export const spentWords = (name: string, amount: string, whatFor: string) => `${name} spent ${amount}${whatFor.trim() ? `: ${whatFor.trim()}` : ''}`;
/** The toast after a give, in the log line's words: "Wren gave Moss 5 herons"; to the stash, "Wren put 10 herons in the stash". */
export const gaveWords = (name: string, to: NamedCarrier, amount: string) => (to.locationId !== null ? `${name} put ${amount} in the stash` : `${name} gave ${to.name} ${amount}`);

/** The toast after the GM gives, in her own log line's words: "You gave Wren 40 herons" (events.ts, purse.add; sb4-14). */
export const gmGaveWords = (name: string, amount: string) => `You gave ${name} ${amount}`;
/** The toast after the GM takes, on the GM's own screen: "You took 10 herons from Wren" (pu-7; sitting C of loop 4, ⚑ 11). */
export const gmTookWords = (name: string, amount: string) => `You took ${amount} from ${name}`;

/** The toast after a player gains coin, in the log line's words: "Wren gained 5 herons" (purse.add, #1825). */
export const gainedWords = (name: string, amount: string) => `${name} gained ${amount}`;
/** The toast after the GM gives from a character's purse, in the log line's words on that screen: "You moved 5 herons from Wren to Moss" (#1871). */
export const gmMovedWords = (name: string, to: NamedCarrier, amount: string) => `You moved ${amount} from ${name} to ${to.locationId !== null ? 'the stash' : to.name}`;

/** The toast after a player takes from the stash, in the log line's words: "Wren took 10 herons from the stash" (K13). */
export const tookWords = (name: string, amount: string) => `${name} took ${amount} from the stash`;
