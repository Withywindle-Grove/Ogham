// Treasure here (srp-8; docs/specs/scene-build.md, SB9; page 97, 97-G28, approved 2026-12-21; #1672): every item and coin
// at the place as one list, each with what is left of it. A row's words open the item; its hand gives it (the one Give
// sheet, GiveSheet.tsx); "Send all to party stash" sends the lot. And the item's own sheet (97-G30, with no title of its
// own: Francis, 2026-12-22, #1745), with Destroy, and a magic item's rows, each with its eye (97-G31; #1674). The GM's alone: a worth or a magic item's truth here never reaches a player.
import { useEffect, useRef, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import { stackWords, type SendHere, type TreasureStack } from '../modules/expedition/treasureHere.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { ListRow, RowList, Spark } from '../ui/parts.tsx';
import { ItemFieldLines } from './ItemFields.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { MagicRows, type MagicEyes, type MagicRowWords } from './magicEyes.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import './TreasureHere.css';

/** What a row shows beside the stack's own words. */
export interface TreasureInfo {
  icon: IconName | SetIconName;
  /** What it does, else what it is worth; '' when the pack says neither. */
  about: string;
}

const capital = (text: string) => (text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text);

/** "DROWNED LANTERN – Burns under water …": a treasure's name in the book's capitals, then what it does. */
function TreasureWords({ name, about }: { name: string; about: ReactNode }) {
  return (
    <span className="treasure-row__words">
      <span className="treasure-row__name">{name}</span>
      {about && (
        <>
          {' – '}
          <em className="treasure-row__about">{about}</em>
        </>
      )}
    </span>
  );
}

/** A treasure as a row (97-G28; the encounter panel and Resolve too, 97-G81, 97-G21): its words open it, its hand gives it. */
export function TreasureRow({ stack, info: { icon, about }, onOpen, onGive }: { stack: TreasureStack; info: TreasureInfo; onOpen: () => void; onGive: (button: Element) => void }) {
  return (
    <li className="tile-surface treasure-row">
      <button type="button" className="treasure-row__body" onClick={onOpen}>
        <Icon name={icon} size={24} />
        <TreasureWords name={capital(stackWords(stack))} about={about} />
      </button>
      <button type="button" className="treasure-row__give" aria-label={`Give ${stackWords(stack)}`} onClick={(event) => onGive(event.currentTarget)}>
        <Icon name="open-palm" size={24} />
      </button>
    </li>
  );
}

export function TreasureHere({
  stacks,
  infoOf,
  sends,
  sentLine,
  busy,
  onOpen,
  onGive,
  onSendAll,
  onSend,
  onEdit,
  onClose,
}: {
  stacks: readonly TreasureStack[];
  infoOf: (stack: TreasureStack) => TreasureInfo;
  /** What was sent from here and still stands, oldest first, each with Take it back behind it. */
  sends: readonly SendHere[];
  /** "Sent to Wren, turn 3" under a send's words. */
  sentLine: (send: SendHere) => ReactNode;
  busy: boolean;
  onOpen: (stack: TreasureStack) => void;
  onGive: (stack: TreasureStack, button: Element) => void;
  /** Null with nothing left that can be sent. */
  onSendAll: (() => void) | null;
  onSend: (send: SendHere) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  // The row whose hand or words were tapped last. Once it is given its row goes, and focus that fell to the page comes
  // to the hand that took its place, never lost behind the sheet.
  const last = useRef(0);
  const ids = stacks.map((s) => s.id).join(' ');
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const hands = list.current?.querySelectorAll<HTMLElement>('.treasure-row__give');
    hands?.[Math.min(last.current, hands.length - 1)]?.focus();
  }, [ids]);

  return (
    <Dialog label="Treasure here" onClose={onClose}>
      <div className="treasure-here" data-toast-above>
        {stacks.length > 0 && (
          <ul className="treasure-here__list" aria-label="Treasure" ref={list}>
            {stacks.map((stack, at) => (
              <TreasureRow
                key={stack.id}
                stack={stack}
                info={infoOf(stack)}
                onOpen={() => {
                  last.current = at;
                  onOpen(stack);
                }}
                onGive={(button) => {
                  last.current = at;
                  onGive(stack, button);
                }}
              />
            ))}
          </ul>
        )}
        {/* Not on 97-G28 (⚑ in #1672's status): what was sent, so Take it back keeps its place; and the piece's own words. */}
        <RowList label="Sent, and the piece" dotted>
          {sends.map((send) => (
            <ListRow key={send.eventId} title={capital(send.words)} sub={sentLine(send)} onOpen={() => onSend(send)} />
          ))}
          <ListRow lead={<Icon name="quill-ink" size={24} />} title="Edit the piece's words" onOpen={onEdit} />
        </RowList>
      </div>
      {onSendAll && (
        <div className="dialog__actions">
          <button type="button" className="button-primary" aria-busy={busy} onClick={() => (busy ? undefined : onSendAll())}>
            <Icon name="locked-chest" size={24} />
            Send all to party stash
          </button>
        </div>
      )}
    </Dialog>
  );
}

/** A magic item on its sheet (97-G31): its real name, and its rows from the pack until their eyes are read. */
export interface TreasureMagic {
  name: string;
  face: string;
  rows: readonly MagicRowWords[];
  eyes: MagicEyes | null;
  /** The eyes couldn't be read: reads them again. */
  retry: (() => void) | null;
}

/**
 * A treasure's own sheet: its name and what it does beside the ✕ (97-G30), a magic item's rows with them in the one box,
 * the spark before its name once a row is shown (97-G31); then the item's fields, its worth, Destroy and Give.
 */
export function TreasureItemSheet({
  db,
  campaignId,
  words,
  left,
  paragraphs,
  home,
  fields,
  worth,
  magic = null,
  onGive,
  onDestroy,
  onClose,
}: {
  db: Db;
  campaignId: string;
  /** The treasure's own words, with its count: its name, where it is no magic item. */
  words: string;
  /** How many there are, for a magic item's name. */
  left: number;
  /** What it does: the magic item's words, else the setting's item in full. */
  paragraphs: readonly string[];
  /** The pack a link in the words is looked for in first. */
  home: string | null;
  fields: ItemFields | null;
  worth: string | null;
  /** Null: no magic item, or an older pack's with no rows. */
  magic?: TreasureMagic | null;
  onGive: (button: Element) => void;
  /** Null for coin, which is given or left. */
  onDestroy: (() => void) | null;
  onClose: () => void;
}) {
  const links = useLinkDetails(db, campaignId);
  const name = magic ? `${magic.name}${left > 1 ? ` ×${left}` : ''}` : capital(words);
  const [first, ...rest] = paragraphs;
  const more = (
    <div className="treasure-item__more" data-toast-above>
      {magic?.retry && <PictureFailed words={EYES_UNREAD} onRetry={magic.retry} />}
      {rest.map((paragraph, n) => (
        <p key={n}>
          <LinkedNote text={paragraph} home={home} links={links} />
        </p>
      ))}
      {fields && <ItemFieldLines fields={fields} />}
      {worth && (
        <p className="book-line item-fields__line">
          {/* A sentence of its own ("3 of them were worth 100 herons", "Worth about 12 herons") has no label before it. */}
          {!/\bworth\b/i.test(worth) && <span className="book-label">Worth</span>} {worth}
        </p>
      )}
    </div>
  );
  return (
    <Dialog
      label={name}
      firstRow={
        <>
          <div className="treasure-item">
            <p>
              {magic?.eyes?.anyShown && <Spark />}
              <TreasureWords name={name} about={first ? <LinkedNote text={first} home={home} links={links} /> : ''} />
            </p>
            {magic && <MagicRows face={magic.eyes?.face ?? magic.face} rows={magic.eyes?.rows ?? magic.rows} eyes={magic.eyes} />}
          </div>
          {/* All of a magic item's sheet scrolls beside the ✕, which stays (TreasureHere.css). */}
          {magic && more}
        </>
      }
      onClose={onClose}
    >
      {!magic && more}
      <div className="dialog__actions">
        {onDestroy && (
          <button type="button" className="button-secondary" onClick={onDestroy}>
            <Icon name="delete" size={24} />
            Destroy
          </button>
        )}
        <button type="button" className="button-primary" onClick={(event) => onGive(event.currentTarget)}>
          <Icon name="open-palm" size={24} />
          Give
        </button>
      </div>
    </Dialog>
  );
}
