// Her sheet (page 50, the find sheet in the person's dress) and the Carries line on her piece: the drawn parts of
// `usePersonThings` (`PersonSheet.tsx`), apart so each file stays one module (cs-10). EB4 (#801; 69-13 B, 74-C1 to
// 74-C3, 74-P7): her coin and priced lumps are rows like her things (a lump with its worth, the GM's), and an empty list
// says "Nothing now." (sdq-4); as her sheet opens after coin left her list, focus goes to the row after it, or to "Edit
// the piece's words" (page 74, finding 11). FX3-11 (#869; fx3-12, fx3-14; 77-I2): Send all at its foot, the sheet's one
// accent, while anything can still be given; each such row ends with the give icon.
import { useEffect, useRef } from 'react';
import { heldGivable } from '../modules/expedition/personGive.ts';
import { heldThingWords, sentHereWords, worthWords, type HeldState } from '../modules/expedition/personHolds.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList, StackedButton } from '../ui/parts.tsx';
import { EditWordsRow, SentLine } from './HoardSheet.tsx';
import './PersonSheet.css';

/** The Carries line on her piece (page 50): "Carries:" in bold, then what she holds and what went. */
export function CarriesLine({ lead, rest }: { lead: string; rest: string }) {
  return (
    <span className="person-carries">
      <strong>{lead}</strong> {rest}
    </span>
  );
}

/**
 * Her sheet (page 50, "the person's dress" of the find sheet, TR1): over the title the place, the title her name, the
 * piece's words, "Carries" and a row a thing (its note under it, or where it went), the quiet line for things not in the
 * packs, "Sent before" for things sent at another place, each a row that opens that thing (dgc-5, #228: a 44 px target,
 * its quiet words and tick as page 50 draws them, the row's arrow), and "Edit the piece's words" last. A row she still
 * holds that can be given ends with the give icon (fx3-14); while there is one, "Send all" at the foot's right, the
 * sheet's one accent (fx3-12, 77-I2; it replaces page 50's finding 1).
 */
export function PersonSheetView({
  name,
  over,
  words,
  rows,
  before,
  missing,
  nameOf,
  onThing,
  onSendAll = null,
  onEdit,
  onClose,
  preview = false,
  coins = [],
  focus = null,
}: {
  name: string;
  over?: string;
  words: string;
  /** The setting's coins, for a priced lump's worth ("Worth about 160 herons"). */
  coins?: readonly Denomination[];
  /** The row (its key) focus goes to as the sheet opens, past the Dialog's own first control; 'edit' the edit row. */
  focus?: string | null;
  rows: readonly HeldState[];
  /** "Sent before: Warden’s lantern, to Wren, at 4. The Customs Shed.", one a thing sent at another place, and that thing. */
  before: readonly { thing: HeldState; line: string }[];
  missing: string | null;
  nameOf: (id: string) => string;
  onThing: (thing: HeldState) => void;
  /** Send all (fx3-12): opens the Send step with every row still to give; null, or nothing to give, draws none. */
  onSendAll?: (() => void) | null;
  onEdit: () => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const body = useRef<HTMLDivElement>(null);
  // After a give over this sheet, focus goes to `focus`, the row that followed the one that left (page 74, finding 11).
  // Read once the rows are as they now stand: focus that fell to the page as its row went is the one moved.
  const keys = rows.map((s) => s.key).join(' ');
  useEffect(() => {
    if (focus === null || preview) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const targets = body.current?.querySelectorAll<HTMLElement>('.list-row__body');
    const at = focus === 'edit' ? -1 : rows.findIndex((s) => s.key === focus);
    (at < 0 ? targets?.[targets.length - 1] : targets?.[at])?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, keys, preview]);
  return (
    <Dialog label={name} over={over} onClose={onClose} preview={preview}>
      <div className="hoard-sheet person-sheet" ref={body} data-toast-above>
        {words.trim() && <p className="hoard-sheet__words">{words}</p>}
        <p className="label person-sheet__label">Carries</p>
        <RowList label="Carries" dotted>
          {rows.map((s) => (
            <ListRow
              key={s.key}
              title={<span className="hoard-sheet__name">{heldThingWords(s)}</span>}
              // A priced lump shows its worth, the GM's alone (69-13 B: "Worth about 160 herons"); coin and a thing their note.
              sub={s.sent ? <SentLine text={sentHereWords(s.sent.to, nameOf)} tick /> : ((s.treasure === 'lump' ? worthWords(s.worth, coins) : null) ?? s.note ?? undefined)}
              {...(heldGivable(s) ? { openIcon: 'open-palm' as const } : {})}
              onOpen={() => onThing(s)}
            />
          ))}
          {/* Her list is empty (sdq-4, 74-C2, 74-P7): one quiet line, as the place card's "Carries nothing now.". */}
          {rows.length === 0 && <p className="person-sheet__quiet">Nothing now.</p>}
          {missing && <p className="person-sheet__quiet">{missing}</p>}
          {before.map(({ thing, line }) => (
            <ListRow
              key={thing.key}
              title={
                <span className="person-sheet__before">
                  <Icon name="tick" size={16} />
                  <span>{line}</span>
                </span>
              }
              openLabel={line}
              onOpen={() => onThing(thing)}
            />
          ))}
          <EditWordsRow onEdit={onEdit} />
        </RowList>
        {/* Send all at the foot's right, under the edit row, as the find sheet's (fx3-12; 77-I2). */}
        {onSendAll && rows.some(heldGivable) && (
          <div className="dialog__actions">
            <StackedButton icon="open-palm" label="Send all" variant="primary" onClick={onSendAll} />
          </div>
        )}
      </div>
    </Dialog>
  );
}
