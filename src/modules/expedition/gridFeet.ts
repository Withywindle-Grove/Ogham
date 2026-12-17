// Feet spent and left this turn on the grid (dungeon-maps DM4; P-3, dxa-6; #957). Spent: the group's live steps at the
// clock's seconds now (a step's feet are its squares × a square's feet, as the database logs them; a placing spends
// none; Next turn moves the clock on, so spent starts again at 0). Left: the turn's distance (turnDistance, DT1) less
// spent; past it, `over` counts the feet past the distance. Never a block: the GM moves on and taps Next turn when the
// party stops. Numbers only: the foot line's words are the big map's (the screen half of #957).

/** A move on the grid, as `grid_moves` keeps it (the fields this reads). */
export interface GridMoveFeet {
  group_number: number;
  kind: string;
  feet: number;
  clock_seconds: number;
  undone: boolean;
}

/** The feet a path of `squares` squares walks, at `squareFeet` a square: the database's own sum. */
export function pathFeet(squares: number, squareFeet: number): number {
  return Math.max(0, Math.trunc(squares)) * Math.max(0, Math.trunc(squareFeet));
}

export interface TurnFeet {
  /** The group's feet walked this turn. */
  spent: number;
  /** The turn's distance less spent, never below 0; null when the turn has no distance (no speed, a formula in words). */
  left: number | null;
  /** The feet past the turn's distance (0 within it, and with no distance). */
  over: number;
}

/** A group's feet this turn: its live steps at the clock's seconds now, against the turn's distance (null: none). */
export function turnFeet(moves: readonly GridMoveFeet[], group: number, clockSeconds: number, distance: number | null): TurnFeet {
  const spent = moves
    .filter((m) => !m.undone && m.kind === 'step' && Number(m.group_number) === group && Number(m.clock_seconds) === clockSeconds)
    .reduce((sum, m) => sum + Number(m.feet), 0);
  if (distance === null) return { spent, left: null, over: 0 };
  return { spent, left: Math.max(0, distance - spent), over: Math.max(0, spent - distance) };
}
