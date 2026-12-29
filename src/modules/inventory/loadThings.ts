// What makes a character's load, for the Load pop-up (docs/specs/pack-tab.md, PKT11; #1885; page 100, 100-P24, P25): every
// thing that weighs, heaviest first, and the things that move the limit. Read as `readCarried` reads the load, from the
// same shares, so the rows add up to it. No words: the screen holds them.
import type { CarriedInput } from './carriedReading.ts';
import { coinCount, limitMovers, loadShares, toLoadLine } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { carrierLines, shownName } from './packView.ts';

export type LoadRow =
  /** `holds`: a container with something in it. */
  | { kind: 'thing'; line: InventoryLine; weight: number; holds: boolean }
  /** `coins`: what it holds, for its icon's metal. */
  | { kind: 'purse'; weight: number; coins: unknown }
  /** The flat weight for small gear, always last. */
  | { kind: 'small'; weight: number };

export interface LoadThings {
  rows: LoadRow[];
  /** What is worn or held first, then the containers that add room; the score that moves the limit is on the load. */
  movers: { line: InventoryLine; amount: number }[];
}

const NONE: LoadThings = { rows: [], movers: [] };

/** Empty in armour mode, with two bands and with no tracking, whose pop-up lists nothing. */
export function readLoadThings({ campaign: { rules, mode }, lines, carrierId, purse }: Pick<CarriedInput, 'campaign' | 'lines' | 'carrierId' | 'purse'>): LoadThings {
  if (mode !== 'coin' && (mode !== 'slot' || rules.slot?.bands)) return NONE;
  const carried = carrierLines(lines, carrierId, rules);
  const byId = new Map(carried.map((l) => [l.id, l]));
  const counting = carried.map(toLoadLine);
  const shares = loadShares(counting, rules, mode, coinCount(purse));
  const holding = new Set(lines.map((l) => l.containerLineId));
  const things = shares.lines.flatMap(({ id, amount }): LoadRow[] => {
    const line = byId.get(id);
    return line && amount > 0 ? [{ kind: 'thing', line, weight: amount, holds: holding.has(id) }] : [];
  });
  const nameOf = (r: LoadRow) => (r.kind === 'thing' ? shownName(r.line.name) : 'Purse');
  const rows = [...things, ...(shares.coin > 0 ? [{ kind: 'purse' as const, weight: shares.coin, coins: purse }] : [])].sort(
    (a, b) => b.weight - a.weight || nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }),
  );
  return {
    rows: [...rows, ...(shares.small > 0 ? [{ kind: 'small' as const, weight: shares.small }] : [])],
    movers: limitMovers(counting, rules, mode).flatMap(({ id, amount }) => {
      const line = byId.get(id);
      return line ? [{ line, amount }] : [];
    }),
  };
}
