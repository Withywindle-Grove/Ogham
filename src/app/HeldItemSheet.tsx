// A magic item that a person at a place carries, on its own sheet (page 97, 97-G31, as Treasure here's and an encounter's):
// its real name and each property, each with its eye, then Give. What is shown here is shown for the item wherever it goes.
// A stack of it has the number to give (#2384). A person's thing has no Destroy: it is hers. The GM's alone.
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { sameRows } from '../modules/expedition/magicOnSheet.ts';
import { heldCount, heldGivable } from '../modules/expedition/personGive.ts';
import { heldSomeWorth, heldThingWords, heldWorthWords, type HeldState } from '../modules/expedition/personHolds.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { BookDetail } from './BookDetail.tsx';
import { useMagicEyes } from './magicEyes.tsx';
import { TreasureItemSheet } from './TreasureHere.tsx';

/** A thing of hers opened from its own row in the book's words, with no sheet of hers behind it (#2356), and its details. */
export interface HeldThingAt {
  itemId: string;
  detail: BookDetail;
  /** A magic item that the pack marks in rows: its own sheet opens (97-G31), so its details wait until it is known whether she has it. */
  rows: boolean;
}

/** Whether a thing of hers has a sheet of its own: a magic item with rows that she still has. */
export const hasItemSheet = (thing: HeldState): boolean => heldGivable(thing) && !!thing.magic?.sheet.rows;

export function HeldItemSheet({
  db,
  user,
  campaignId,
  placeId,
  thing,
  entry,
  coins,
  onGive,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The place the party is at with her, which the eyes are read for; null at a place read ahead, where nothing is shown. */
  placeId: string | null;
  thing: HeldState;
  /** The setting's item it is; null for a thing in words alone. */
  entry: { home: string; fields: ItemFields } | null;
  coins: readonly Denomination[];
  onGive: (qty: number) => void;
  onClose: () => void;
}) {
  const blocked = useBlockedSheet();
  const eyes = useMagicEyes({ db, user, campaignId, at: placeId === null ? null : { placeId, itemKey: thing.key }, explain: blocked.explain });
  const sheet = thing.magic?.sheet;
  if (!sheet?.rows) return null;
  const { rows, words } = sheet;
  // Two packs may have a person of one id: an eye is drawn only where the database reads these very rows (#2090).
  const same = !!eyes.eyes && sameRows(rows, eyes.eyes.rows);
  return (
    <>
      <TreasureItemSheet
        db={db}
        campaignId={campaignId}
        words={heldThingWords(thing)}
        left={thing.remaining ?? thing.qty}
        paragraphs={[...(words ? [words] : []), ...(entry?.fields.paragraphs ?? [])]}
        home={entry?.home ?? null}
        fields={entry?.fields ?? null}
        of={heldCount(thing)}
        worthOf={(n) => heldSomeWorth(thing, n, coins)}
        worth={thing.treasure === 'lump' ? heldWorthWords(thing, coins) : null}
        magic={{ name: rows.rows[0]!.text, face: rows.face, rows: rows.rows, eyes: same ? eyes.eyes : null, retry: eyes.failed || (eyes.eyes && !same) ? eyes.retry : null }}
        onGive={(_button, qty) => onGive(qty)}
        onDestroy={null}
        onClose={onClose}
      />
      {blocked.sheet}
    </>
  );
}
