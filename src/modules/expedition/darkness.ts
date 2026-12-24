// Darkness (docs/05 "Expeditions, time and light"; ruled 2026-10-30, DG7 and S2-7; the screen dim was removed at the
// M5 gate, R3 audit 8): when a player's group has no light, their screen shows the reminder "No light · Light a torch
// (N left)". Only a Dungeon is dark without a light (SB1; the Travelling in darkness switch, S2-7, went). Pure: the
// Player screen reads the lights and groups.
import type { LightOption } from './lightPlay.ts';
import type { WayOfExploring } from './wayOfExploring.ts';

export interface DarknessFacts {
  /** An expedition is under way. */
  underWay: boolean;
  /** How the group explores its place (null without an expedition). */
  way: WayOfExploring | null;
  /** Everyone in the player's group (characters and hirelings), by id. */
  group: readonly string[];
  /** Whose light is lit now, by character id. */
  litBy: readonly string[];
}

/** Whether the group is in the dark now: under way, in a Dungeon, and nobody in the group has a light lit. */
export function groupInDark(facts: DarknessFacts): boolean {
  if (!facts.underWay || facts.group.length === 0) return false;
  return facts.way === 'dungeon' && !facts.group.some((id) => facts.litBy.includes(id));
}

/** "a torch", "an oil flask": the light's name with its article, lower case, for "Light a torch". */
function withArticle(name: string): string {
  const word = name.trim().toLowerCase() || 'light';
  return `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
}

/** The toast once a light is lit (the voice guide, 06): "Lit a rushlight.", "Lit an oil lamp."; the item keeps its name. */
export function litWords(name: string): string {
  return `Lit ${withArticle(name)}.`;
}

/**
 * The reminder's button for the first light the character can light (its name and how many are left: "Light a torch
 * (4 left)"), or null when there's nothing to light.
 */
export function lightButtonWords(option: Pick<LightOption, 'line' | 'type'> | null): string | null {
  if (!option) return null;
  return `Light ${withArticle(option.type.name || option.line.name)} (${option.line.qty} left)`;
}

/**
 * The notices box's own words for the one-tap light (fx2-9; page 72, frame 72-A1, approved 2026-12-07): "Light a torch"
 * on the box, and heard with the count, "Light a torch, 3 left"; null when there's nothing to light.
 */
export function lightQuickWords(option: Pick<LightOption, 'line' | 'type'> | null): { words: string; heard: string } | null {
  if (!option) return null;
  const words = `Light ${withArticle(option.type.name || option.line.name)}`;
  return { words, heard: `${words}, ${option.line.qty} left` };
}
