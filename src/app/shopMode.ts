// What the Gear step gives the shop (AddItem.tsx): its top, its prices, and what a buy does. The step owns the money.
import type { ReactNode } from 'react';
import type { InventoryLine, ItemCopy } from '../modules/inventory/inventory.ts';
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
  /** Bought; `said`: what a buy into the hands put away (sc-4), for its toast. */
  onBought: (entry: ResolvedEntry, line: InventoryLine, qty: number, said?: string) => Promise<unknown>;
  /** Does a buy, and nothing else of the step until it is saved (#1986). */
  during: (buy: () => Promise<unknown>) => Promise<unknown>;
  onDone: () => void;
}

/** A buy as it was tapped: its card may be closed, or show another thing or count, before it is done (#1986). */
export interface ShopBuy {
  entry: ResolvedEntry;
  item: ItemCopy;
  qty: number;
  place: string;
  baseArmourId: string | null;
}
