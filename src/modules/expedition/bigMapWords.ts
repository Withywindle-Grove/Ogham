// The words of the GM's dungeon map (spec scene-build, SB20 and SB22; 97-G60 to G64, G100; #1792).
import { pathFeet } from './gridFeet.ts';

export const BIG_MAP_WORDS = {
  /** The sheet's spoken name: it draws no title. */
  sheet: 'Dungeon map',
  /** 82-12: no light. */
  noLight: 'No light: the party sees only its own squares',
  /** No marker of this group on this level yet: a tap on a square sets it down there (party.place). */
  noMarker: 'The party has no marker on this level yet. Tap a square to put it there.',
  /** A level that keeps no grid yet. */
  noGrid: 'This level has no map file yet. Add it on the level’s place page.',
  /** The level has a map with the names of its rooms and no blank one, so players get no picture of it (#2044). */
  noPlayersPicture: 'Players have no picture of this level.',
  /** No open path to the square tapped. */
  noPath: 'No open way there on this map.',
  tooLong: 'That is too far for one move. Move in two steps.',
  /** A level with no map file has no square to stand on: the button stays and says so. */
  wayNoGrid: (level: string) => `${level} has no map file yet. Add it on the level’s place page, then take the way.`,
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

/** The foot of the map (pts-11, pts-31): what the plan takes this turn and the next, or how far the group may go. */
export function footWords({ squares, squareFeet, left, unit, stop = null }: FootPlan): string {
  if (squares === 0) return left === null ? 'No move yet' : `No move yet, up to ${left} ${unit} this turn`;
  const now = pathFeet(Math.min(squares, squaresWithin(left, squareFeet)), squareFeet);
  const next = pathFeet(squares, squareFeet) - now;
  if (next > 0) return `${now} ${unit} this turn, ${next} ${unit} next turn`;
  if (stop && left !== null && left > now) return `Stops at a ${stop} after ${now} ${unit}, ${left - now} ${unit} left`;
  return `${now} ${unit} this turn`;
}

/** The turn tile's figure in a dungeon (DT1 as the dungeon-maps spec changes it): "<left> of <distance> ft left". */
export function leftFigure(spent: number, distance: number, unit: string): string {
  return `${Math.max(0, distance - spent)} of ${distance} ${unit} left`;
}
