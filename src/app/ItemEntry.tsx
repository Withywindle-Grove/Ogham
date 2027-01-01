// An item's full entry at creation (R3-10, 2026-11-08: "the pack's full text"), opened from a weapon skill's row, a
// shop row or the GM's stock table: the item's fields from the one reader the Pack's pop-up reads too (FX2-8, #749;
// `itemFields`): the description, the kind's lines, every quality in full, Cost and Weight; then the source, then Pick at
// the foot (the EntryPanel's). A part the pack doesn't give is left out.
import type { ReactNode } from 'react';
import type { DamageRule } from '../modules/characters/weaponDamage.ts';
import { itemFields, type ItemFields } from '../modules/library/itemFields.ts';
import { EntryPanel } from '../ui/creation.tsx';
import type { EntryContent } from '../ui/entryHasMore.ts';
import { ItemFieldLines } from './ItemFields.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';

interface ItemLike {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
  /** The pack it is from: a link in its notes naming no pack is looked for there first (pp-10). */
  packId?: string;
}

/** Whether the entry draws anything after its paragraphs: a line of the item's fields, or its source. */
const hasPart = (f: ItemFields) => f.lines.length + f.qualities.length + f.figures.length > 0 || !!f.ammunition || !!f.source;

/** What the item's entry holds, for its row's ⓘ (cef-9): its paragraphs, and its fields and source as the part after. */
export function itemEntryContent(
  item: ItemLike,
  { damageRule = null, cost, rulesSets = [] }: { damageRule?: DamageRule | null; cost?: string; rulesSets?: readonly Record<string, unknown>[] } = {},
): EntryContent {
  const f = itemFields(item, { damageRule, rulesSets, ...(cost !== undefined ? { cost } : {}) });
  return { headings: [], description: f.paragraphs, part: hasPart(f) };
}

/** The item's entry as a sheet (or beside the list), Pick at its foot (the EntryPanel's); `extra` after the source. */
export function ItemEntry({
  item,
  damageRule,
  cost,
  picked,
  pickedLabel,
  onPick,
  closed,
  onClose,
  asSheet = true,
  extra,
  links,
  rulesSets = [],
  acStyle = null,
}: {
  item: ItemLike;
  damageRule?: DamageRule | null;
  /**
   * The price as the step shows it (the shop's), else the pack's `value`. With a thing to pick it is on the button, in
   * place of "Pick", and no Cost line repeats it (std-18).
   */
  cost?: string;
  picked?: boolean;
  pickedLabel?: string;
  onPick?: () => void;
  /** The item can't be picked: why, at the entry's top, in place of the Pick (#2638). */
  closed?: { why: string; note: string };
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
  /** The campaign's choice of armour class style (#2036); a list with no armour leaves it out. */
  acStyle?: string | null;
}) {
  const price = onPick && !picked && cost ? cost : undefined;
  const fields = itemFields(item, { damageRule, rulesSets, acStyle, ...(cost !== undefined ? { cost } : {}) });
  const parts = price ? { ...fields, figures: fields.figures.filter((line) => line.value !== price) } : fields;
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
      // Only when there is something to draw: the entry says "nothing more" exactly when its row shows no ⓘ (cef-9).
      extra={
        hasPart(parts) || extra ? (
          <>
            <ItemFieldLines fields={parts} />
            {parts.source && <p className="auth__meta item-entry__source">{parts.source}</p>}
            {extra}
          </>
        ) : undefined
      }
      picked={picked}
      pickedLabel={pickedLabel}
      price={price}
      onPick={onPick}
      closed={closed}
      onClose={onClose}
      asSheet={asSheet}
    />
  );
}
