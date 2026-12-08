// An item's full entry at creation (R3-10, 2026-11-08: "the pack's full text"), opened from a weapon skill's row, a
// shop row or the GM's stock table: the item's fields from the one reader the Pack's pop-up reads too (FX2-8, #749;
// `itemFields`): the description, the kind's lines, every quality in full, Cost and Weight; then the source, then Pick at
// the foot (the EntryPanel's). A part the pack doesn't give is left out.
import type { ReactNode } from 'react';
import type { DamageRule } from '../modules/characters/weaponDamage.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import { EntryPanel } from '../ui/creation.tsx';
import { ItemFieldLines } from './ItemFields.tsx';
import { LinkedNote, type LinkDetails } from './LinkedNote.tsx';

interface ItemLike {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
  /** The pack it is from: a link in its notes naming no pack is looked for there first (pp-10). */
  packId?: string;
}

/** The item's entry as a sheet (or beside the list), Pick at its foot (the EntryPanel's); `extra` after the source. */
export function ItemEntry({
  item,
  damageRule,
  cost,
  picked,
  pickedLabel,
  onPick,
  onClose,
  asSheet = true,
  extra,
  links,
  rulesSets = [],
}: {
  item: ItemLike;
  damageRule?: DamageRule | null;
  /** The price as the step shows it (the shop's), else the pack's `value`. */
  cost?: string;
  picked?: boolean;
  pickedLabel?: string;
  onPick?: () => void;
  onClose: () => void;
  asSheet?: boolean;
  extra?: ReactNode;
  /**
   * The reader of a link's book entry over this person's setting (useLinkDetails): the notes' link marks open their
   * entries (pp-10). Without it every link is its label.
   */
  links?: LinkDetails | null;
  /** The setting's rules sets, lowest first: the qualities' words, the category's word, the coins (FX2-8). */
  rulesSets?: readonly Record<string, unknown>[];
}) {
  const parts = itemFields(item, { damageRule, rulesSets, ...(cost !== undefined ? { cost } : {}) });
  // The item's own description reads in italic, its notes after it upright (frames 72-B4, B5).
  const described = [item.data.description, item.data.blurb].some((d) => typeof d === 'string' && d.trim() !== '') ? 1 : 0;
  return (
    <EntryPanel
      name={item.name}
      description={parts.paragraphs.map((paragraph, n) => (
        <span key={n} className={n < described ? 'item-fields__desc' : undefined}>
          <LinkedNote text={paragraph} home={item.packId ?? null} links={links} />
        </span>
      ))}
      headings={[]}
      extra={
        <>
          <ItemFieldLines fields={parts} />
          {parts.source && <p className="auth__meta item-entry__source">{parts.source}</p>}
          {extra}
        </>
      }
      picked={picked}
      pickedLabel={pickedLabel}
      onPick={onPick}
      onClose={onClose}
      asSheet={asSheet}
    />
  );
}
