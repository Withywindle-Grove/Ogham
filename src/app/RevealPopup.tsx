// The reveal's words and facts (K22d; ruling k22-4 to k22-8, picks 4 to 10, 14; page 33, approved 2026-11-21). The Reveal
// pop-up itself is gone: MG-5 (#1035, 85-F2) put the GM's reveal on the item's sheet as eye rows (`RevealEyeRows`), and
// the pop-up had no other reader (the hoard sheet tells through `showItemTruth`, the scene's "Reveal to players" is its
// own part). Kept here: the facts as the GM's copy has them (`factsOf`), the count never set (`countNotSet`, with its
// blocked-action words: public.tell_item refuses it, ⚑ 3 of #50), where the item is, and the told words.
import { capitalised, gmChargeUnitOf, type ChargeUnit } from '../core/chargeUnit.ts';
import { hiddenFacts, type HiddenFact } from '../modules/inventory/hiddenFacts.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { possessive, shownName, withThe } from '../modules/inventory/packView.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';

/** The facts still hidden on a line, as the GM's copy of its entry has them; charges with their count from the secret. */
export function factsOf(line: InventoryLine, entry: ResolvedEntry | null, secret: { total: number | null } | null): HiddenFact[] {
  const facts = hiddenFacts(
    { identified: line.identified !== false, revealedFields: line.revealedFields ?? [], details: line.details, chargesHidden: line.chargesHidden, category: line.category },
    entry?.data ?? null,
    entry?.name ?? '',
  );
  const total = secret?.total ?? null;
  return facts.map((f) => (f.id === 'charges' && total !== null ? { ...f, detail: `${Math.max(0, total - line.chargesUsed)} of ${total} left` } : f));
}

/** A hidden count never set: the one fact the pop-up lists but can't tell yet (public.tell_item: "Set its charges first"). */
export const countNotSet = (fact: HiddenFact, secret: { total: number | null } | null) => fact.id === 'charges' && (secret?.total ?? null) === null;

/** A count never set, tapped: the blocked-action pop-up's title and its why, with where the count is rolled (in its unit). */
export const notSetTitle = (unit: ChargeUnit) => `Set its ${unit.many} first`;
export const notSetWhy = (unit: ChargeUnit) => `Its count isn’t rolled yet. Roll it under ${capitalised(unit.many)} on this item, from your own Pack. Then tell them.`;

/** Who a tell tells, in the toast's words: the holder's name, or "the party" for the stash (K22f, 3). */
const whoOf = (carrier: NamedCarrier) => (carrier.locationId !== null ? 'the party' : carrier.name);

/** Where the item is, under the pop-up's title: "in Wren’s pack", or "in the Party stash". */
export const whereOf = (carrier: NamedCarrier) => (carrier.locationId !== null ? 'in the Party Stash' : `in ${possessive(carrier.name)} pack`);

/**
 * Whose it is and where, under the GM's sheet's name above the eye rows (85-F2: "Wenna Rook, worn."; spec 10b, The GM's
 * reveal; review of PR 1060, finding 6): the holder and worn, in hand, in its container or carried; the stash's own words
 * from `whereOf` ("In the Party Stash.").
 */
export function whoseAndWhere(carrier: NamedCarrier, line: Pick<InventoryLine, 'equipped' | 'details'>, containerName: string | null): string {
  if (carrier.locationId !== null) return `${capitalised(whereOf(carrier))}${containerName ? `, in ${withThe(containerName)}` : ''}.`;
  // Held is a hand's or a shield's slot; any other worn slot (a ring, a cloak, armour) is worn, as 85-F2 draws the ring.
  const held = typeof line.details.slot === 'string' && /hand|shield/i.test(line.details.slot);
  const where = line.equipped ? (held ? 'in hand' : 'worn') : containerName ? `in ${withThe(containerName)}` : 'carried';
  return `${carrier.name}, ${where}.`;
}

/**
 * The toast after a tell (pick 10; K22e, K22f): "Told Wren: the Bronze ring is cursed.", the true name's (pg30-5),
 * everything's. `gmCopy`: the GM's copy of the item's entry, whose unit the GM's toast says.
 */
export function toldWords(fact: HiddenFact | 'everything' | 'all but charges', line: Pick<InventoryLine, 'name'> & Partial<Pick<InventoryLine, 'details'>>, carrier: NamedCarrier, trueName: string, gmCopy?: Record<string, unknown> | null): string {
  const who = whoOf(carrier);
  // The count's unit, as the GM's copy names it, else the line's ("the rum bottle has 2 portions left"; G-233).
  const units = gmChargeUnitOf(gmCopy, line.details).many;
  const item = shownName(line.name);
  if (fact === 'everything') return `Told ${who} everything about ${withThe(trueName || item)}.`;
  if (fact === 'all but charges') return `Told ${who} everything about ${withThe(trueName || item)} but its ${units}.`;
  if (fact.id === 'name') {
    const whose = carrier.locationId !== null ? `The party’s ${item}` : `${possessive(carrier.name)} ${item}`;
    return `Shown to the players: ${fact.detail}. ${whose} now carries its name.`;
  }
  const the = withThe(item);
  const said =
    fact.id === 'magic'
      ? `${the} is magic`
      : fact.id === 'cursed'
        ? `${the} is cursed`
        : fact.id === 'bonus'
          ? /^[+−-]\d+$/.test(fact.detail)
            ? `${the} has a bonus of ${fact.detail}`
            : fact.detail
              ? `${the} gives ${fact.detail}`
              : `${the} has a bonus`
          : fact.id === 'charges'
            ? fact.detail
              ? `${the} has ${fact.detail.replace(/ left$/, '')} ${units} left`
              : `${possessive(the)} ${units}`
            : fact.id.startsWith('power:') || fact.id.startsWith('ability:')
              ? `${the} has a power${fact.detail ? `: ${fact.detail}` : ''}`
              : `${possessive(the)} ${fact.label}${fact.detail ? `: ${fact.detail}` : ''}`;
  return `Told ${who}: ${said}.`;
}
