// A place's hazards as the pack writes them (07, Locations: `hazards`), read for the dungeon turn (DT3, DT5 of
// docs/specs/dungeon-turn.md): each hazard's words, and its optional `chance` (the checks' chance format, `rollChanceOf`)
// and `on` ("first": the front of the marching order); and a trap's `kind` (#1795, SB24 of docs/specs/scene-build.md). The trap card and "Hidden here" read them from here; the
// place's pieces are still made by placeFromPack.ts. Forgiving: nothing a pack writes can make reading fail. Pure.
import { rollChanceOf, type Chance } from './modes.ts';

/** Whom a hazard falls on: `first`, the front of the marching order. */
export const HAZARD_ON = ['first'] as const;
export type HazardOn = (typeof HAZARD_ON)[number];

/** A trap's kind (07, A hazard's `kind`): `room`, for whoever enters or crosses a spot; `treasure`, on a chest or a lock. */
export const HAZARD_KINDS = ['room', 'treasure'] as const;
export type HazardKind = (typeof HAZARD_KINDS)[number];

export interface PackHazard {
  /** Its name; a hazard with no name is named by its trigger, then its effect. */
  name: string;
  /** The look players may be shown; null when there is nothing to see. */
  appearance: string | null;
  trigger: string | null;
  effect: string | null;
  /** The chance it springs (DT5); null when the pack gives none or writes one that can't be read. */
  chance: Chance | null;
  /** Whom it falls on; null when the pack gives none or a word the app doesn't know. */
  on: HazardOn | null;
  /** A trap's kind; null when the pack gives none or a word the app doesn't know: it then shows no kind. The GM's alone. */
  kind: HazardKind | null;
  /** The row of the place's book text that is this trap (`gm.text[].id`, 07 §2); null for a hazard that is words only. */
  row: string | null;
  source: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** The hazards of a location's data, in the pack's order. */
export function readHazards(data: Record<string, unknown>): PackHazard[] {
  const listed = Array.isArray(data.hazards) ? data.hazards.filter(isRecord) : [];
  return listed.flatMap((h): PackHazard[] => {
    const trigger = words(h.trigger);
    const effect = words(h.effect);
    const name = words(h.name) ?? trigger ?? effect;
    if (!name) return [];
    const on = typeof h.on === 'string' && (HAZARD_ON as readonly string[]).includes(h.on) ? (h.on as HazardOn) : null;
    const kind = HAZARD_KINDS.find((k) => k === h.kind) ?? null;
    return [{ name, appearance: words(h.appearance), trigger, effect, chance: rollChanceOf(h.chance), on, kind, row: words(h.row), source: words(h.source) }];
  });
}
