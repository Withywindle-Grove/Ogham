// What the Gear step gives the shop (AddItem.tsx): its top, its prices, and what a buy does. The step owns the money.
import type { ReactNode } from 'react';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';

/** The Add item sheet's creation variant: the shop on the Gear step (the step owns the money and the Undo). */
export interface ShopMode {
  /** The tally at the top: Gold to spend, the load, Undo last. */
  top: ReactNode;
  /** An item's price in words ("7 gp 5 sp"), or null when it has none (then it isn't offered). */
  price: (entry: ResolvedEntry) => string | null;
  /** What buying this many answers instead of happening ("12 gp short."), or null when it fits. */
  short: (entry: ResolvedEntry, qty: number) => string | null;
  /** The cost noted on the line. */
  cost: (entry: ResolvedEntry, qty: number) => string;
  /** Why the character can't use it, or '' ("A Reed Witch can't use it." and the pack's reason; Buy still works, cs-21). */
  note: (entry: ResolvedEntry) => string;
  /** The hands it takes by the kindred's or class's own rule (#2651); nothing without one. */
  takes: (entry: ResolvedEntry) => Pick<InventoryLine, 'handsFor'>;
  /** Buys it, shown at once (#1986); `takeOff`: what is in its way, taken off first (an offer from an equip warning). */
  buy: (buy: ShopBuy, takeOff: InventoryLine[]) => void;
  onDone: () => void;
}

/** A buy as it was tapped. */
export interface ShopBuy {
  entry: ResolvedEntry;
  qty: number;
  /** 'carried', 'equipped' or a container's line. */
  place: string;
  baseArmourId: string | null;
  /** The thing in hand it replaces, picked where both hands are full (#1876). */
  replace?: string;
}
