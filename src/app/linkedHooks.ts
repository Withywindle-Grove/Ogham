// The calls to adventure that a place's own text links (#2417): each has its note there, so outside a settlement it doesn't
// bring up the line "Calls to adventure" (raq-7; docs/design/rulings/requests-as-quests-2026-12-28.md).
import { linksIn } from '../modules/library/linkMarks.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';

/** A hook in a set: its pack's row and its id. */
export const hookKey = (packId: string, id: string): string => `${packId}/${id}`;

const wordsIn = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(wordsIn) : []);

/**
 * The hooks that a place's text links, by `hookKey`. `packId`: the place's pack. `packs`: null until they are read; the
 * answer is then null too if a link names its pack, whose row only they give.
 */
export function hooksLinkedBy(data: Record<string, unknown>, packId: string, packs: AtHandRead['packs'] | null): ReadonlySet<string> | null {
  const text = (data.gm as { text?: unknown } | null | undefined)?.text;
  const hooks = wordsIn(text)
    .flatMap(linksIn)
    .filter(({ kind }) => kind === 'adventureHook');
  if (!packs && hooks.some((link) => link.packId)) return null;
  return new Set(hooks.map((link) => hookKey(link.packId ? (packs?.find((p) => p.refId === link.packId || p.packId === link.packId)?.packId ?? link.packId) : packId, link.id)));
}
