// The words of the GM's dungeon map (spec scene-build, SB20 and SB22; 97-G60 to G64, G100; #1792).
import { pathFeet } from './gridFeet.ts';
import { distanceWords, type TurnDistance } from './turnDistance.ts';

export const BIG_MAP_WORDS = {
  /** The sheet's spoken name: it draws no title. */
  sheet: 'Dungeon map',
  /** 82-12: no light. */
  noLight: 'No light: the party sees only its own squares',
  /** No marker of this group on this level yet: a tap on a square sets it down there (party.place). */
  noMarker: 'The party has no marker on this level yet. Tap a square to put it there.',
  /** A level that keeps no grid yet. */
  noGrid: 'This level has no map file yet. Add it on the level’s place page.',
  /** The pack names no map file, and its squares are not enough for the app to draw the level. */
  noMap: 'This level has no map.',
  /** The app can draw the level, and its squares were not kept yet: the page tries again by itself. */
  notDrawn: 'This level isn’t drawn yet. Check your connection: the app tries again.',
  /** The level has a map with the names of its rooms and no blank one, so players get no picture of it (#2044). */
  noPlayersPicture: 'Players have no picture of this level.',
  /** No open path to the square tapped. */
  noPath: 'No open way there on this map.',
  tooLong: 'That is too far for one move. Move in two steps.',
  /** A level with no map file has no square to stand on: the button stays and says so. */
  wayNoGrid: (level: string) => `${level} has no map file yet. Add it on the level’s place page, then take the way.`,
  wayNotDrawn: (level: string) => `${level} isn’t drawn yet. Check your connection and try again.`,
  wayNoMap: (level: string) => `${level} has no map. Use Relocate to put the party there.`,
  /** The toast after the GM put a group anywhere (82-9): where, then what did not happen. */
  placed: (who: string, where: string) => `${who} is in ${where}`,
  placedDetail: 'Put there by the GM. No time passed; nothing was checked.',
  /** An eye's spoken name; the eye itself says on or off. */
  roomEye: (room: string) => `${room} shown to the players`,
  levelEye: 'This level shown to the players',
  /** Why a tap on an open eye changes nothing. */
  explored: (room: string) => ({ title: `The party explored ${room}`, why: 'What the party explored stays shown.' }),
  levelStays: (level: string) => `${level} is not shown`,
  byLevel: (room: string) => ({ title: `${room} is shown with the level`, why: 'Tap the eye at the top to hide the level.' }),
  /** The Players’ view: nothing moves there. */
  playersView: 'Players’ view: switch it off to move the party.',
  familiar: 'Familiar ground',
  familiarNotRead: "The familiar mark didn't load.",
  /** The ⓘ's words (#1133 B, G10): the pack has no rule text for it, so the app says what the switch does ("pack" never on screen, voice rule 3). */
  aboutFamiliar: (figure: string | null) => `When the party knows the way, it moves at the faster pace this turn${figure ? `: ${figure}` : ''}. Next turn clears it.`,
  clear: 'Clear',
  nextTurn: 'Next turn',
} as const;

/** Why a turn that would carry out plans did not go. */
export const TURN_PLAN_WORDS = {
  unread: 'The dungeon map couldn’t be read, so nobody moved. Check your connection and try again.',
} as const;

/** What ends a drawn line before the finger stops. */
export type PlanStop = 'wall' | 'door';

export interface FootPlan {
  /** The squares of the plan, a stair at its end counted as one. */
  squares: number;
  squareFeet: number;
  /** The feet the group has left this turn; null: the turn has no distance, so the whole plan is walked. */
  left: number | null;
  unit: string;
  stop?: PlanStop | null;
}

/** How many squares of a plan the feet left this turn take. */
export const squaresWithin = (left: number | null, squareFeet: number): number => (left === null ? Infinity : squareFeet > 0 ? Math.max(0, Math.floor(left / squareFeet)) : 0);

/** The foot of a player's map (pts-11, pts-31; `lineWords`): what the line takes this turn and the next. The GM's is `feetLeft`. */
export function footWords({ squares, squareFeet, left, unit, stop = null }: FootPlan): string {
  if (squares === 0) return left === null ? 'No move yet' : `No move yet, up to ${left} ${unit} this turn`;
  const now = pathFeet(Math.min(squares, squaresWithin(left, squareFeet)), squareFeet);
  const next = pathFeet(squares, squareFeet) - now;
  if (next > 0) return `${now} ${unit} this turn, ${next} ${unit} next turn`;
  if (stop && left !== null && left > now) return `Stops at a ${stop} after ${now} ${unit}, ${left - now} ${unit} left`;
  return `${now} ${unit} this turn`;
}

/** The foot of the GM's map: the figure in bold, and what is said small beside it. */
export interface MapFoot {
  figure: string | null;
  beside: string | null;
}

/**
 * The foot of the GM's map (tsr-55, #2454): the feet left this turn once the plan is walked, "20 of 60 ft left"; beside
 * it what the next turn takes, else what the line stops at. A turn with no figure says why (`distanceWords`).
 * `spent`: the feet the group has walked this turn.
 */
export function feetLeft({ squares, squareFeet, spent, distance, stop = null }: { squares: number; squareFeet: number; spent: number; distance: TurnDistance | null; stop?: PlanStop | null }): MapFoot {
  const total = distance?.kind === 'figure' ? distance.distance : null;
  const now = pathFeet(Math.min(squares, squaresWithin(total === null ? null : Math.max(0, total - spent), squareFeet)), squareFeet);
  const next = pathFeet(squares, squareFeet) - now;
  return {
    figure: distance?.kind === 'figure' ? `${Math.max(0, distance.distance - spent - now)} of ${distance.distance} ${distance.unit} left` : distanceWords(distance),
    beside: distance?.kind === 'figure' && next > 0 ? `${next} ${distance.unit} next turn` : squares > 0 && stop ? `Stops at a ${stop}` : null,
  };
}

type WithoutGrid = { name: string; hasFile?: boolean | undefined; squares?: object | null | undefined };
/** What the map says in place of a level that keeps no grid: it waits for its file, for the app's drawing, or has no map. */
export const levelWithoutGrid = ({ hasFile, squares }: WithoutGrid): string => (hasFile ? BIG_MAP_WORDS.noGrid : squares ? BIG_MAP_WORDS.notDrawn : BIG_MAP_WORDS.noMap);
/** The same for a way to such a level. */
export const wayWithoutGrid = ({ name, hasFile, squares }: WithoutGrid): string => (hasFile ? BIG_MAP_WORDS.wayNoGrid : squares ? BIG_MAP_WORDS.wayNotDrawn : BIG_MAP_WORDS.wayNoMap)(name);
