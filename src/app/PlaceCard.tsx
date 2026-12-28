// What is left of a place's old card (#1693; the card itself is the book's words, PlaceBook.tsx):
//   PlacePicture, usePlacePicture, PictureFailed: a place's picture, its loading and its failed line with Try again
//   (TC8, page 52), for the GM and for players.
//   PictureSection: the picture's row on the GM's place page, with its own eye, Change and Take it off (TW13, ic-4).
//   EditPiece: the form that changes or removes a piece (sf-16; page 44, EP1), opened from Treasure here's and a
//   person's sheet's edit row; a piece changed while players see it reaches them quietly.
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { addPlacePicture, PLACE_PICTURE_SIZE, setPlacePicture } from '../modules/expedition/placePicture.ts';
import {
  hidePiece,
  PIECE_KIND_WORDS,
  PIECE_KINDS,
  PIECE_TEXT_MAX,
  showPiece,
  type GroupPlace,
  type Piece,
  type PicturePiece,
  type Place,
  type PieceKind,
} from '../modules/expedition/placePlay.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { StackedButton, WarningLine } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { PhotoError, shrinkImage } from './image.ts';
import './PlaceCard.css';
import { sayFailed } from '../ui/onScreen.ts';

/** Where a place's picture is: its file in a campaign. */
export type PictureSource = { db: Db; campaignId: string; assetId: string };

/**
 * A place's picture on its way (TC8, page 52): `link` is null while it is asked for, the link once given, or 'failed'
 * when no link comes (a failed link) or the image itself fails (`broke`, its error). `retry` asks once more: the still
 * block alone while it asks. No automatic retry. A null source asks for nothing (the picture is someone else's).
 */
export type PictureLoad = { link: string | null | 'failed'; retry: () => void; broke: () => void };

export function usePlacePicture(source: PictureSource | null): PictureLoad {
  const db = source?.db;
  const path = source ? assetPath(source.campaignId, source.assetId) : null;
  const [attempt, setAttempt] = useState(0);
  // What came for this path and this try (anything for an earlier picture, or an earlier try, reads as still asking).
  const ask = `${path ?? ''}#${attempt}`;
  const [got, setGot] = useState<{ ask: string; link: string | 'failed' } | null>(null);
  const link = path && got?.ask === ask ? got.link : null;
  useEffect(() => {
    if (!db || !path) return;
    let current = true;
    void fileLinks(db, [path]).then(
      (links) => current && setGot({ ask, link: links.get(path) ?? 'failed' }),
      () => current && setGot({ ask, link: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [db, path, ask]);
  return {
    link,
    retry: () => {
      // A link the file failed on is not asked for again from the cache.
      if (path) forgetFileLinks(path);
      setAttempt((n) => n + 1);
    },
    broke: () => setGot({ ask, link: 'failed' }),
  };
}

/** The failed picture's line (TC8, page 52; l5-4): the warning line and Try again, a plain 44 px button. `stacked`
 *  puts Try again under the line (the GM's picture row, 52-1); otherwise it stands at the line's right, wrapping.
 *  `words`: the same line for another read that failed (the players' town, 54-5 E and 54-6 D). */
export function PictureFailed({ onRetry, stacked = false, words = 'The picture couldn’t load.' }: { onRetry: () => void; stacked?: boolean; words?: string }) {
  return (
    <div className={`place-picture-failed${stacked ? ' place-picture-failed--stacked' : ''}`} role="alert">
      <WarningLine>{words}</WarningLine>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/**
 * A place's picture (M5b step 1 follow-up, build order 7): the picture across the card, its whole height kept in
 * bounds; a tap opens it full screen. Loading shows a quiet block; a picture that fails (no link, or the image's own
 * error) keeps the still block and says so with Try again (TC8, page 52). The GM's page and the players' card both
 * use it (a player's link exists only while the place is shown to their group). `load` is its parent's, where the
 * parent draws the failed line itself (the GM's row: `bare`; the players' card: `small`, which leaves the square out).
 */
export function PlacePicture({
  db,
  campaignId,
  assetId,
  name,
  bare = false,
  large = false,
  small = false,
  load = null,
}: {
  db: Db;
  campaignId: string;
  assetId: string;
  name: string;
  /** The picture alone, with no tap of its own (the place page's picture row is the tap: TW13). */
  bare?: boolean;
  /** Drawn large, as in the picture's pop-up (TW13). */
  large?: boolean;
  /** The **small** variant (ppf-6 c, PL1b): a square button the rule's icon button's size, at a card's head. */
  small?: boolean;
  load?: PictureLoad | null;
}) {
  const own = usePlacePicture(load ? null : { db, campaignId, assetId });
  const { link, retry, broke } = load ?? own;
  const [full, setFull] = useState(false);
  const label = `The picture of ${name || 'this place'}`;
  const size = small ? ' place-picture--small' : large ? ' place-picture--large' : '';
  if (link === 'failed') {
    // The still block keeps the picture's place; the players' card leaves its square out (52-3) and the GM's row draws
    // the line under "Picture." (52-1).
    if (small) return null;
    const still = <span className={`place-picture place-picture--loading${size}`} aria-hidden="true" />;
    if (bare) return still;
    return (
      <div className="place-picture-wait">
        {still}
        <PictureFailed onRetry={retry} />
      </div>
    );
  }
  if (link === null) return <span className={`place-picture place-picture--loading${size}`} role="img" aria-label={`${label}, loading`} />;
  if (bare || large) return <img className={large ? 'place-picture__full' : 'place-picture__img'} src={link} alt={large ? label : ''} onError={broke} />;
  return (
    <>
      <button type="button" className={`place-picture${size}`} aria-label={`Open ${label.charAt(0).toLowerCase()}${label.slice(1)}`} onClick={() => setFull(true)}>
        <img className="place-picture__img" src={link} alt="" onError={broke} />
      </button>
      {full && (
        <Dialog label={label} firstRow={null} onClose={() => setFull(false)}>
          <img
            className="place-picture__full"
            src={link}
            alt={label}
            onError={() => {
              setFull(false);
              broke();
            }}
          />
        </Dialog>
      )}
    </>
  );
}

/**
 * The picture's row on the GM's place page: the picture with its own eye (ruled B, 2026-11-03: players get it only when
 * the GM shows the picture itself, like a piece), Change and Take it off. A picture from the device is shrunk, uploaded
 * (place.addPicture) and made the place's picture piece, hidden (place.setPicture); Undo puts the one before back. The
 * eye is the pieces' own (place.showPiece / place.hidePiece), for this visit.
 */
export function PictureSection({
  db,
  user,
  campaign,
  place,
  row,
  picture,
  onChanged,
  onEyeBlocked,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  place: Place;
  row: GroupPlace;
  picture: PicturePiece;
  onChanged: () => void;
  /** The eye can't act here (in town between expeditions; piece E): a tap on it opens this pop-up and writes nothing. */
  onEyeBlocked?: () => void;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  // The place page's picture opened large in the standing pop-up (TW13, ic-4).
  const [opened, setOpened] = useState(false);
  // The row's thumbnail (52-1): while it fails, the row says so under "Picture." and opens no pop-up.
  const thumb = usePlacePicture({ db, campaignId: campaign.id, assetId: picture.assetId });

  /**
   * Undoes this person's newest change of a kind on one row (#711: the picture's piece, or its show on this visit): the
   * row the command answered (FX3-15, #938). None (a change that wrote no row): nothing to undo, never any row's.
   */
  const undoNewest = async (type: string, on: ChangeTarget | null) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaign.id, type, on) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };

  async function pick(file: File | undefined) {
    if (!file || uploading) return;
    setUploading(true);
    let image: Blob;
    try {
      image = await shrinkImage(file, PLACE_PICTURE_SIZE);
    } catch (problem) {
      setUploading(false);
      return show({ text: problem instanceof PhotoError ? problem.message : "Couldn't read that picture. Try a JPEG or PNG.", error: true });
    }
    const added = await runCommand(registry, db, user, addPlacePicture, { campaignId: campaign.id, place, image });
    if (!added.ok) {
      setUploading(false);
      return show({ text: added.message, error: true });
    }
    const linked = await runCommand(registry, db, user, setPlacePicture, { campaignId: campaign.id, place, assetId: added.value });
    setUploading(false);
    onChanged();
    if (!linked.ok) return show({ text: linked.message, error: true });
    // No toast (page 92 part 2, 92-7): the picture stands in its row, hidden; its Undo is the log's.
    setOpened(false);
  }

  async function takeOff() {
    if (uploading || busy) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, setPlacePicture, { campaignId: campaign.id, place, assetId: null });
    setBusy(false);
    onChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    setOpened(false);
    show({ text: 'Picture taken off.', onUndo: () => void undoNewest(setPlacePicture.name, result.target ?? null) });
  }

  // The eye (92-6): no toast; it glows once and a second tap hides it again. Refused while it is on the page: the
  // pop-up from it (92-8).
  async function toggle(button: Element) {
    if (onEyeBlocked) return onEyeBlocked();
    // It turns at the tap (#2315); taps go one after the other, so the last one stays.
    const command = picture.shown ? hidePiece : showPiece;
    const result = await runCommand(registry, db, user, command, { campaignId: campaign.id, row, piece: { id: picture.id } });
    onChanged();
    if (!result.ok) return sayFailed(blocked.explain, show, result.message, button);
    glow(picture.id);
  }

  const input = (
    <input
      ref={picker}
      type="file"
      accept="image/*"
      hidden
      aria-label="Choose a picture"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        void pick(file);
      }}
    />
  );
  // TW13 (ic-4, for first play): the row keeps the thumbnail, "Picture." and its eye; a tap on it opens the picture
  // large in the standing pop-up "Picture" (spoken; no title is drawn, #1745), whose foot carries Change (the easel) and Take it off (the cross) as
  // one button group across the foot (ic-1; la-4, #1121). Take it off happens at once, with Undo in the toast.
  return (
    <li className="place-page__piece place-page__piece--picture">
      {thumb.link === 'failed' ? (
        <div className="place-page__picture-open place-page__picture-open--failed">
          <span className="place-page__thumb">
            <PlacePicture bare load={thumb} db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
          </span>
          <span className="place-page__picture-words">
            <span className="book-label">Picture.</span>
            <PictureFailed stacked onRetry={thumb.retry} />
          </span>
        </div>
      ) : (
        <button type="button" className="place-page__picture-open" aria-label="Picture: open it" onClick={() => setOpened(true)}>
          <span className="place-page__thumb">
            <PlacePicture bare load={thumb} db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
          </span>
          <span className="book-label">Picture.</span>
        </button>
      )}
      <EyeButton shown={picture.shown} show="Show players the picture" hide="Hide the picture from players" onToggle={(e) => void toggle(e.currentTarget)} className={glowClass('', picture.id).trim()} />
      {input}
      {blocked.sheet}
      {opened && (
        <Dialog label="Picture" firstRow={null} onClose={() => setOpened(false)}>
          <PlacePicture large db={db} campaignId={campaign.id} assetId={picture.assetId} name={place.name} />
          {uploading ? (
            <p className="place-page__hint" role="status">
              Uploading the picture…
            </p>
          ) : (
            <div className="dialog__actions">
              {/* One button group in the foot's own box (la-4; 79-4 G2; #1121): the icon beside the word. */}
              <ButtonGroup>
                <StackedButton icon="easel" label="Change" aria-label="Change the picture" onClick={() => picker.current?.click()} />
                <StackedButton icon="cancel" label="Take it off" aria-label="Take the picture off" onClick={() => void takeOff()} />
              </ButtonGroup>
            </div>
          )}
        </Dialog>
      )}
    </li>
  );
}

/**
 * The bare eye (ds-2; page 11): the open eye while players see it, the closed eye while they don't, no word beside it;
 * its spoken label says what a tap does and `aria-pressed` says the state. 44 x 44.
 */
/** A piece's eye. `className`: added to its own, the reveal glow after its tap (page 92 part 2, 92-6). */
function EyeButton({ shown, show, hide, onToggle, className = '' }: { shown: boolean; show: string; hide: string; onToggle: (event: MouseEvent<HTMLButtonElement>) => void; className?: string }) {
  return (
    <button type="button" className={`place-page__eye${shown ? ' place-page__eye--shown' : ''}${className ? ` ${className}` : ''}`} aria-label={shown ? hide : show} aria-pressed={shown} onClick={onToggle}>
      <Icon name={shown ? 'eye' : 'eye-shut'} />
    </button>
  );
}

/** What the X dropped from Edit piece (sf-16; page 44, EP1 E): the words and kind as typed. */
export interface DroppedWords {
  kind: PieceKind;
  text: string;
}

/** A field that grows to its words, so a long text is never cut (EP1 C; as `WhatPlayersSee`'s). */
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
};

/**
 * Edit piece on the place page (sf-16; page 44, EP1, approved 2026-11-26): the standard pop-up. The words first, in a
 * box that grows with them; "Kind" as one row whose seven kinds unfold in place under it, the picked one ticked, a tap
 * picking and folding them again (no icon, no second view); "Remove this piece" a quiet row; "Save" alone in the foot,
 * the accent. The X (or Escape, or a tap outside) with something changed closes it and says "Changes dropped." with
 * Undo, which asks the place page to open it again with the words as typed (`onReopen`); with nothing changed it only
 * closes. On a phone a sheet from the foot, on a tablet a centred card (sf-28; EP1 D), as "What players see" is.
 */
export function EditPiece({
  editing,
  who,
  kept,
  onSave,
  onRemove,
  onReopen,
  onClose,
}: {
  editing: Piece;
  who?: string;
  /** The words the X dropped, when the toast's Undo opens it again; read once, as it opens. */
  kept?: DroppedWords;
  onSave: (kind: PieceKind, text: string) => Promise<boolean>;
  onRemove?: () => void;
  onReopen?: (words: DroppedWords) => void;
  onClose: () => void;
}) {
  const id = useId();
  const show = useToast();
  const [kind, setKind] = useState<PieceKind>(kept?.kind ?? editing.kind);
  const [text, setText] = useState(kept?.text ?? editing.text);
  const [kinds, setKinds] = useState(false);
  const drop = () => {
    onClose();
    if (kind === editing.kind && text === editing.text) return;
    const words = { kind, text };
    show({ text: 'Changes dropped.', onUndo: onReopen ? () => onReopen(words) : undefined });
  };
  return (
    <SheetScope.Provider value>
      <Dialog label="Edit piece" onClose={drop}>
        <form
          className="edit-piece"
          data-toast-above
          onSubmit={(event) => {
            event.preventDefault();
            void onSave(kind, text);
          }}
        >
          <div className="field">
            <label className="label" htmlFor={id}>
              What players will see
            </label>
            <textarea
              id={id}
              ref={grow}
              className="field__input field__textarea edit-piece__words"
              rows={3}
              maxLength={PIECE_TEXT_MAX}
              value={text}
              onChange={(event) => {
                // One line, as the piece is: Enter saves, as in the field it was.
                setText(event.target.value.replace(/\n/g, ' '));
                grow(event.target);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </div>
          {editing.shown && <p className="place-page__hint">{`Shown to ${who ?? 'the party'} now, players see the change as you save it.`}</p>}
          <div className="field">
            <span className="label" id={`${id}-kind`}>
              Kind
            </span>
            <div className={`edit-piece__kinds${kinds ? ' edit-piece__kinds--open' : ''}`}>
              <button type="button" className="edit-piece__kind" aria-expanded={kinds} aria-labelledby={`${id}-kind ${id}-picked`} onClick={() => setKinds(!kinds)}>
                <span id={`${id}-picked`}>{PIECE_KIND_WORDS[kind]}</span>
                <span className={`edit-piece__mark${kinds ? ' edit-piece__mark--open' : ''}`} aria-hidden="true">
                  <Icon name="chevron" size={20} />
                </span>
              </button>
              {kinds && (
                <div className="edit-piece__list" role="group" aria-labelledby={`${id}-kind`}>
                  {PIECE_KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`edit-piece__option${k === kind ? ' edit-piece__option--picked' : ''}`}
                      aria-pressed={k === kind}
                      onClick={() => {
                        setKind(k);
                        setKinds(false);
                      }}
                    >
                      <span className="edit-piece__tick" aria-hidden="true">
                        {k === kind && <Icon name="tick" size={20} />}
                      </span>
                      {PIECE_KIND_WORDS[k]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {onRemove && (
            <button type="button" className="edit-piece__remove" onClick={onRemove}>
              <Icon name="cancel" size={24} />
              Remove this piece
            </button>
          )}
          <div className="dialog__actions">
            <button type="submit" className="button-primary">
              Save
            </button>
          </div>
        </form>
      </Dialog>
    </SheetScope.Provider>
  );
}
