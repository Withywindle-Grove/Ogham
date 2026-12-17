// The GM's place page in tiles outside a dungeon (LA7 of docs/specs/look-of-the-app.md; ruling la-8; #903; frames
// 79-9 B, 79-10 C and 79-10 P-place, approved 2026-12-09): what its turn tile and its party tile read. Both come from
// what the Scene around the page already holds (the expedition's mode and count, the group's characters and their hit
// points), never a new read of the database. A dungeon keeps its own tiles (DT6, frame 82-1).

/** The facts the place page's own tiles show, outside a dungeon. */
export interface PlaceTiles {
  /** The turn tile: the mode's name and its count ("turn 14"); null where the mode goes no turns (by the day, an hour, in town). */
  turn: { modeName: string; step: string } | null;
  /** The party tile: how many of this group are here, and who is hurt; null for a group with no characters. */
  party: PartyTile | null;
}

export interface PartyTile {
  here: number;
  hurt: readonly { name: string; hp: number; max: number }[];
}

/** One character as the Scene holds them: the party tile reads only these. */
export interface PartyMember {
  name: string;
  hpCurrent: number | null;
  hpMax: number | null;
  archived: boolean;
}

/**
 * The party tile of one group: its characters in play (an archived one is not here), and those below their most hit
 * points, in the group's order. A character with no hit points kept is counted but never hurt. A group with no
 * character in play has no tile (null), never "0 here".
 */
export function partyTileOf(members: readonly PartyMember[]): PartyTile | null {
  const here = members.filter((m) => !m.archived);
  if (here.length === 0) return null;
  return {
    here: here.length,
    hurt: here.flatMap((m) => (m.hpCurrent !== null && m.hpMax !== null && m.hpCurrent < m.hpMax ? [{ name: m.name, hp: m.hpCurrent, max: m.hpMax }] : [])),
  };
}

/** The party tile's figure: "4 here". */
export const hereWords = (party: PartyTile): string => `${party.here} here`;

/** The party tile's line: "Pell at 3 of 9 HP", each hurt character in turn; null when nobody is hurt. */
export function hurtWords(party: PartyTile): string | null {
  return party.hurt.length > 0 ? party.hurt.map((h) => `${h.name} at ${h.hp} of ${h.max} HP`).join(', ') : null;
}

/**
 * The turn tile of a mode (review of #1280, Important 1): the mode's name and its count, only where the mode goes turn by
 * turn. A day-by-day mode (its count "day 3", an hour-step mode among them), a part of the day and no count at all give
 * no tile: the tile reads a turn (answer 4 of #903; 79-9 B).
 */
export function turnTileOf(mode: { name: string; pace: 'turn' | 'day' } | null, step: string | null): PlaceTiles['turn'] {
  return mode && mode.pace === 'turn' && step ? { modeName: mode.name, step } : null;
}

/** The turn tile's figure: the count as the band writes it, its first letter a capital ("Turn 14"). */
export const turnFigure = (step: string): string => step.charAt(0).toUpperCase() + step.slice(1);
