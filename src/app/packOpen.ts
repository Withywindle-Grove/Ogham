// What's open on the Pack (ruled 2026-10-28, N19, replacing 2026-10-26): "Worn and in hand" is always open. The
// groups that fold (Gear in armour mode, the Party stash below a character's pack) start collapsed when the character
// has something At hand; with nothing At hand, Gear starts open (the useful group first). The items waiting for the
// GM no longer fold: they are a card that opens a sheet (plan m5b-players-screens-standard C). Once someone opens or closes a group, this device remembers how it was left, and that wins. Storage can
// be blocked (private browsing); then they start as above each time.
import { useState } from 'react';

const STORAGE_KEY = 'grimoire.packOpen';

/** The Tiny things section (SC-5-2) always starts collapsed (05: "its own collapsed section"), then is remembered. */
export type Foldable = 'gear' | 'stash' | 'waiting' | 'tiny' | 'derived' | `box:${string}`;
// 'derived': Derived fields on Who they are start folded on every width, then are remembered (cw-7).
// `box:<line id>`: each container's own box on the Pack tab (pt-13; LR-6, #1027), one key a container; it starts open.

function read(): Partial<Record<Foldable, boolean>> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    return saved && typeof saved === 'object' ? (saved as Partial<Record<Foldable, boolean>>) : {};
  } catch {
    return {};
  }
}

/** How the group was left on this device, or undefined when nobody has opened or closed it here. */
export function wasOpen(group: Foldable): boolean | undefined {
  const saved = read()[group];
  return typeof saved === 'boolean' ? saved : undefined;
}

export function rememberOpen(group: Foldable, open: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), [group]: open }));
  } catch {
    // Not remembered; it starts as the rule says next time.
  }
}

/** How a folding group starts when this device hasn't been told (N19): only Gear opens, and only with nothing At hand. */
export function startsOpen(group: Foldable, somethingAtHand: boolean): boolean {
  return group === 'gear' && !somethingAtHand;
}

/** A folding group's remembered state (undefined until it's toggled on this device), and the way to change it. */
export function useFoldOpen(group: Foldable): [boolean | undefined, (open: boolean) => void] {
  const [open, setOpen] = useState(() => wasOpen(group));
  return [
    open,
    (next: boolean) => {
      setOpen(next);
      rememberOpen(group, next);
    },
  ];
}

/** The Pack tab's column head (F-021, B3): kept on this device, one choice for every character's pack. */
export interface KeptSort {
  by: 'name' | 'weight';
  reversed: boolean;
}

const SORT_KEY = 'grimoire.packSort';
const BY_NAME: KeptSort = { by: 'name', reversed: false };

/** The sort as this device left it, or by name A to Z when it has none (or storage is blocked). */
export function keptSort(): KeptSort {
  try {
    const saved = JSON.parse(localStorage.getItem(SORT_KEY) ?? 'null') as Partial<KeptSort> | null;
    return saved && (saved.by === 'name' || saved.by === 'weight') ? { by: saved.by, reversed: saved.reversed === true } : BY_NAME;
  } catch {
    return BY_NAME;
  }
}

/**
 * The Pack tab's sort and the tap on a column head: a tap on another head sorts by it, a second tap on the same head
 * turns the order round (spec 10a, The list). Each choice is kept on this device.
 */
export function usePackSort(): [KeptSort, (by: KeptSort['by']) => void] {
  const [sort, setSort] = useState(keptSort);
  return [
    sort,
    (by) => {
      const next = by === sort.by ? { by, reversed: !sort.reversed } : { by, reversed: false };
      setSort(next);
      try {
        localStorage.setItem(SORT_KEY, JSON.stringify(next));
      } catch {
        // Not kept; it starts by name next time.
      }
    },
  ];
}
