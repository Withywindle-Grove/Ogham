// Treasure here (srp-8; docs/specs/scene-build.md, SB9; page 97, 97-G28, approved 2026-12-21; #1672): every item and coin
// at the place as one list, each with what is left of it. A row's words open the item; its hand gives it (the one Give
// sheet, GiveSheet.tsx); "Send all to party stash" sends the lot. And the item's own sheet (97-G30, with no title of its
// own: Francis, 2026-12-22, #1745; its name the one red title since #2384), with how many, Destroy, and a magic item's
// rows, each with its eye (97-G31; #1674). The GM's alone: a worth or a magic item's truth here never reaches a player.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import { stackWords, type SendHere, type TreasureStack } from '../modules/expedition/treasureHere.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { ListRow, RowList, Spark, TypedStepper } from '../ui/parts.tsx';
import { ItemFieldLines } from './ItemFields.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { MagicRows, type MagicEyes, type MagicRowWords } from './magicEyes.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { useHowMany } from './useHowMany.ts';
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
 * A treasure's own sheet (97-G30; the look: std-5, std-13, #2384): its name the title, with its count, the spark before
 * a magic item's once a row is shown; its worth under it; what it does, its fields, and a magic item's rows (97-G31);
 * then, of two or more, how many, with what they are worth; Destroy and Give say that number.
 */
export function TreasureItemSheet({
  db,
  campaignId,
  words,
  left,
  of = left,
  paragraphs,
  home,
  fields,
  worth,
  worthOf,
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
  /** How many can be given: `left`, but for a person's bundle, whose pieces are given one by one. */
  of?: number;
  /** What it does: the magic item's words, else the setting's item in full. */
  paragraphs: readonly string[];
  /** The pack a link in the words is looked for in first. */
  home: string | null;
  fields: ItemFields | null;
  worth: string | null;
  /** What so many of them are worth ("150 herons"); null where one's worth is not known. */
  worthOf: (qty: number) => string | null;
  /** Null: no magic item, or an older pack's with no rows. */
  magic?: TreasureMagic | null;
  onGive: (button: Element, qty: number) => void;
  /** Null for coin, which is given or left, and for what a person holds. Answers whether they went. */
  onDestroy: ((qty: number) => Promise<boolean>) | null;
  onClose: () => void;
}) {
  const links = useLinkDetails(db, campaignId);
  const blocked = useBlockedSheet();
  const count = useHowMany(of, blocked.explain);
  const id = useId();
  const name = magic ? `${magic.name}${left > 1 ? ` ×${left}` : ''}` : capital(words);
  /** "Give 3"; one thing alone, or no count yet: "Give". */
  const said = (word: string) => (of > 1 && count.qty !== null ? `${word} ${count.qty.toLocaleString('en')}` : word);
  const picked = count.qty === null ? null : worthOf(count.qty);
  return (
    <Dialog label={name} titleIcon={magic?.eyes?.anyShown ? <Spark /> : undefined} onClose={onClose}>
      <div className="treasure-item" data-toast-above>
        {worth && (
          <p>
            <em>{worth}</em>
          </p>
        )}
        {paragraphs.map((paragraph, n) => (
          <p key={n}>
            <LinkedNote text={paragraph} home={home} links={links} />
          </p>
        ))}
        {magic && <MagicRows face={magic.eyes?.face ?? magic.face} rows={magic.eyes?.rows ?? magic.rows} eyes={magic.eyes} />}
        {magic?.retry && <PictureFailed words={EYES_UNREAD} onRetry={magic.retry} />}
        {fields && <ItemFieldLines fields={fields} />}
        {of > 1 && (
          <div className="treasure-item__count">
            <label htmlFor={id}>How many</label>
            <TypedStepper id={id} label="How many" value={count.text} onChange={count.type} onStep={count.step} wide={of > 999} />
            {picked && <span className="treasure-item__picked">{picked}</span>}
          </div>
        )}
      </div>
      {blocked.sheet}
      <div className="dialog__actions">
        {onDestroy && (
          <button type="button" className="button-secondary" onClick={(event) => count.withCount(event.currentTarget, (qty) => void onDestroy(qty).then((went) => went && count.reset()))}>
            <Icon name="delete" size={24} />
            {said('Destroy')}
          </button>
        )}
        <button type="button" className="button-primary" onClick={(event) => count.withCount(event.currentTarget, (qty) => onGive(event.currentTarget, qty))}>
          <Icon name="open-palm" size={24} />
          {said('Give')}
        </button>
      </div>
    </Dialog>
  );
}
