// Her sheet (page 50, the find sheet in the person's dress) and the Carries line on her piece: the drawn parts of
// `usePersonThings` (`PersonSheet.tsx`), apart so each file stays one module (cs-10). EB4 (#801; 69-13 B, 74-C1 to
// 74-C3, 74-P7): her coin and priced lumps are rows like her things (a lump with its worth, the GM's), and an empty list
// says "Nothing now." (sdq-4); as her sheet opens after coin left her list, focus goes to the row after it, or to "Edit
// the piece's words" (page 74, finding 11). FX3-11 (#869; fx3-12, fx3-14; 77-I2): Send all at its foot, the sheet's one
// accent, while anything can still be given; each such row ends with the give icon.
import { useEffect, useRef } from 'react';
import { heldGivable } from '../modules/expedition/personGive.ts';
import { carriesUnreadWords, heldThingWords, heldWorthWords, sentHereWords, type HeldState } from '../modules/expedition/personHolds.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList, SkeletonRows } from '../ui/parts.tsx';
import { EntrySheet, FightButton, type EntrySheetAt } from './EntrySheet.tsx';
import type { EntryWords } from './entryWords.ts';
import { EditWordsRow, SentLine, type treasureIcon } from './HoardSheet.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import './TreasureHere.css';
import './PersonSheet.css';

/** The Carries line on her piece (page 50): "Carries:" in bold, then what she holds and what went. */
export function CarriesLine({ lead, rest }: { lead: string; rest: string }) {
  return (
    <span className="person-carries">
      <strong>{lead}</strong> {rest}
    </span>
  );
}

/** What a thing she carries does, and its icon, read from its own entry. */
export interface HeldInfo {
  icon: ReturnType<typeof treasureIcon>;
  about: string;
}

/** What she carries, as it now stands. */
export interface CarriesNow {
  /** What she still has, and what was sent from here. */
  rows: readonly HeldState[];
  /** "Sent before: Warden’s lantern, to Wren, at 4. The Customs Shed.", one a thing sent at another place, and that thing. */
  before: readonly { thing: HeldState; line: string }[];
  /** The quiet line for things not in the packs. */
  missing: string | null;
}

/**
 * Her sheet (scene-build SB4; #1673; page 97, 97-G29): the pack's box, "Carries" with a row a thing in Treasure here's
 * look (its icon, its name, what it does, the open hand that gives it; the book's note quiet under it), then what was sent
 * from here and before, each a row that opens that thing (dgc-5, #228), and "Edit the piece's words" where a piece names
 * her. At the foot Fight, and Send all (fx3-12), the sheet's one accent, while anything can be given. Hire waits for its
 * own approved picture.
 */
export function PersonSheetView({
  at,
  words,
  carries,
  infoOf,
  nameOf,
  onThing,
  onSendAll = null,
  onFight,
  onRetry,
  onEdit,
  onClose,
  coins = [],
  focus = null,
}: {
  at: EntrySheetAt;
  words: EntryWords;
  /** Null: she never carried anything, so nothing is drawn. */
  carries: CarriesNow | 'reading' | 'unread' | null;
  infoOf: (thing: HeldState) => HeldInfo | undefined;
  nameOf: (id: string) => string;
  onThing: (thing: HeldState) => void;
  /** Send all (fx3-12): opens the Give sheet with every row still to give; null, or nothing to give, draws none. */
  onSendAll?: (() => void) | null;
  onFight: (button: Element) => void;
  onRetry: () => void;
  onEdit: (() => void) | null;
  onClose: () => void;
  /** The setting's coins, for a priced lump's worth ("Worth about 160 herons"). */
  coins?: readonly Denomination[];
  /** The row (its key) focus goes to as the sheet opens, past the Dialog's own first control; 'edit' the edit row. */
  focus?: string | null;
}) {
  const body = useRef<HTMLDivElement>(null);
  const now = typeof carries === 'object' ? carries : null;
  const still = now?.rows.filter((s) => s.sent === null) ?? [];
  const sent = now?.rows.filter((s) => s.sent !== null) ?? [];
  // After a give over this sheet, focus goes to `focus`, the row that followed the one that left (page 74, finding 11).
  // Read once the rows are as they now stand: focus that fell to the page as its row went is the one moved.
  const keys = now?.rows.map((s) => `${s.key}${s.sent ? ' sent' : ''}`).join(' ');
  useEffect(() => {
    if (focus === null) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const card = body.current;
    const held = still.findIndex((s) => s.key === focus);
    const went = sent.findIndex((s) => s.key === focus);
    const lines = [...(card?.querySelectorAll<HTMLElement>('.list-row__body') ?? [])];
    const target = held >= 0 ? card?.querySelectorAll<HTMLElement>('.treasure-row__body')[held] : went >= 0 ? lines[went] : lines.at(-1);
    (target ?? card?.closest<HTMLElement>('[role="dialog"]'))?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, keys]);
  const lines = sent.length + (now?.before.length ?? 0) + (onEdit ? 1 : 0);
  return (
    <EntrySheet
      at={at}
      words={words}
      onClose={onClose}
      foot={
        <>
          <FightButton onFight={onFight} />
          {onSendAll && still.some(heldGivable) && (
            <button type="button" className="button-primary" onClick={onSendAll}>
              <Icon name="open-palm" size={24} />
              Send all
            </button>
          )}
        </>
      }
    >
      <div className="person-sheet" ref={body}>
        {carries !== null && <h3 className="label person-sheet__label">Carries</h3>}
        {carries === 'reading' && <SkeletonRows rows={2} label="Reading what they carry" />}
        {carries === 'unread' && <PictureFailed words={carriesUnreadWords(words.name)} onRetry={onRetry} />}
        {still.length > 0 && (
          <ul className="treasure-here__list" aria-label="Carries">
            {still.map((s) => (
              <HeldRow key={s.key} thing={s} info={infoOf(s)} coins={coins} onThing={() => onThing(s)} />
            ))}
          </ul>
        )}
        {/* Her list is empty (sdq-4, 74-C2, 74-P7): one quiet line, as the place card's "Carries nothing now.". */}
        {now && now.rows.length === 0 && <p className="person-sheet__quiet">Nothing now.</p>}
        {now?.missing && <p className="person-sheet__quiet">{now.missing}</p>}
        {lines > 0 && (
          <RowList label="Sent, and the piece" dotted>
            {sent.map((s) => (
              <ListRow key={s.key} title={heldThingWords(s)} sub={<SentLine text={sentHereWords(s.sent!.to, nameOf)} tick />} onOpen={() => onThing(s)} />
            ))}
            {now?.before.map(({ thing, line }) => (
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
            {onEdit && <EditWordsRow onEdit={onEdit} />}
          </RowList>
        )}
      </div>
    </EntrySheet>
  );
}

/** One thing she carries. Its words and its open hand both open the Give sheet; coin that can't be given says why. */
function HeldRow({ thing, info, coins, onThing }: { thing: HeldState; info: HeldInfo | undefined; coins: readonly Denomination[]; onThing: () => void }) {
  const name = heldThingWords(thing);
  // A lump shows its worth, the GM's alone (69-13 B: "Worth about 160 herons"), else, as a thing does, its magic's words.
  const about = (thing.treasure === 'lump' ? heldWorthWords(thing, coins) : null) || thing.magic?.text || info?.about;
  return (
    <li className="treasure-row">
      <button type="button" className="treasure-row__body" onClick={onThing}>
        <Icon name={info?.icon ?? (thing.treasure === 'coin' ? 'two-coins' : 'gem')} size={24} />
        <span className="treasure-row__words">
          <span className="treasure-row__name">{name}</span>
          {about && (
            <>
              {' – '}
              <em className="treasure-row__about">{about}</em>
            </>
          )}
          {thing.note && <span className="person-sheet__note">{thing.note}</span>}
        </span>
      </button>
      {heldGivable(thing) && (
        <button type="button" className="treasure-row__give" aria-label={`Give ${name}`} onClick={onThing}>
          <Icon name="open-palm" size={24} />
        </button>
      )}
    </li>
  );
}
