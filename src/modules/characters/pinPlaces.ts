// Where a pin shows on the Player tab, and in what order (spec player-tab, PLT1; ptb-22 to ptb-24; ticket #1824): the
// one place that says it. Left is what a character spends or does: a spell, an ability with uses, an act with its own
// button (turning the undead), a pinned item, and, last, a detail (Francis, 29 Dec 2026). Right is what they are: an
// ability without uses, a skill, a section of Reference. Nothing of this is stored, so an ability that a pack update gives uses goes left by itself.
// Pure.
import { livePins, type Pin } from './playState.ts';

/** An ability, a trait or an item's power as the character has it now. */
export interface PinnableAbility {
  name: string;
  /** Its uses at this level (07 `uses`; `LimitedAbility.uses`); absent or 0 without. */
  uses?: number;
  /** An act with its own button and no count of uses, such as turning the undead (`turningOf`). */
  ownAct?: true;
}

/** What the character has now: a pin whose thing is not here is ignored, and shows again when the thing is back. */
export interface PinnableThings {
  /** In the book, or ready today. */
  spell: (id: string) => boolean;
  abilities: readonly PinnableAbility[];
  /** By code, a skill folded into another's row too (`everySkill`). */
  skill: (code: string) => boolean;
  detail: (category: string) => boolean;
  /** By `referencePinKey`: only a section this reader may read. */
  reference: (key: string) => boolean;
}

/** The left's pins in the order shown, after the weapon in hand, which is no pin; the right's in the player's own order. */
export interface PinPlaces<Item> {
  left: { spells: Pin[]; abilities: Pin[]; items: Item[]; details: Pin[] };
  right: Pin[];
}

/**
 * The pins that show, by side: at the left the spells, then the abilities, then the items, then the details; within each, and at the
 * right, the player's own order. `items` are the pinned items in their own order (`inventory.pin`): their pin is on the
 * item, not in the list. Two abilities of one name share a pin: it stands at the left when either belongs there.
 */
export function placePins<Item>(pins: readonly Pin[], things: PinnableThings, items: readonly Item[] = []): PinPlaces<Item> {
  const names = new Set(things.abilities.map((a) => a.name));
  const acts = new Set(things.abilities.filter((a) => (a.uses ?? 0) > 0 || a.ownAct).map((a) => a.name));
  const live = livePins(pins, { spell: things.spell, trait: (name) => names.has(name), skill: things.skill, detail: things.detail, reference: things.reference });
  const isAct = (p: Pin) => p.kind === 'trait' && acts.has(p.key);
  return {
    left: { spells: live.filter((p) => p.kind === 'spell'), abilities: live.filter(isAct), items: [...items], details: live.filter((p) => p.kind === 'detail') },
    right: live.filter((p) => p.kind !== 'spell' && p.kind !== 'detail' && !isAct(p)),
  };
}
