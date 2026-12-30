// The Scene's creature sheet and what it shares with the person sheet (scene-build SB4; #1673; page 97, 97-G32 and
// 97-G29, approved 2026-12-21 and 22): the picture with its eye, the pack's box, and the buttons at the foot. No title
// says again what was tapped (Francis, 2026-12-22; #1745): the ✕ stands at the right of the first row, and stays in view
// as a long box scrolls.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadPackPicture } from '../modules/expedition/placeMap.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { TILE_KIND_ICON } from '../ui/BookTile.tsx';
import { Icon } from '../ui/icons.tsx';
import { EyeToggle, SourceLine } from '../ui/parts.tsx';
import { NO_STAT_LINE } from './BookDetail.tsx';
import type { EntryWords } from './entryWords.ts';
import { PictureFailed } from './PlaceCard.tsx';
import { StatBlock } from './StatBlock.tsx';
import { usePictureEye } from './usePictureEye.tsx';
import '../ui/BookRows.css';
import './EntrySheet.css';

const PERSON_ICON = TILE_KIND_ICON.person;

type Explain = (title: string, why: string, button?: Element | null) => void;

/** Where the sheet stands: whose campaign, the group on the page, and what says why nothing here can be done. */
export interface EntrySheetAt {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  explain: Explain;
  /** Reading ahead: the buttons say that the party isn't here. Null: they work. */
  held: ((button: Element | null) => void) | null;
  /**
   * The closed eye's own: as `held`, and between expeditions, when nothing new is shown to players (town-rest, story 50).
   * A picture they still see has its eye open, and its tap hides it.
   */
  eyeHeld: ((button: Element | null) => void) | null;
  /**
   * A person's sheet in a town (#2246; M36): their icon and name as its title, the picture beside the words, and a slot
   * beside the ✕ for the eye of their row on the page: called with the slot as the sheet opens, and with null as it goes.
   */
  titled?: (personId: string, slot: HTMLElement | null) => void;
}

export const EYE_UNREAD = 'Couldn’t read whether the picture is shown.';

/** The picture, cropped to a band, with its eye on it. Its room is kept while it loads. */
function EntryPicture({ at, words }: { at: EntrySheetAt; words: EntryWords & { picture: { path: string; alt: string } } }) {
  const { db, eyeHeld } = at;
  const { path, alt } = words.picture;
  const [image, setImage] = useState<{ path: string; src: string | null } | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    let src: string | null = null;
    const done = (blob: Blob | null) => {
      if (!live) return;
      src = blob ? URL.createObjectURL(blob) : null;
      setImage({ path, src });
    };
    void loadPackPicture(db, path).then(done, () => done(null));
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [db, path, tries]);
  const eye = usePictureEye({ db, user: at.user, at: { campaignId: at.campaignId, group: at.group, entry: words.entry }, showHeld: eyeHeld, explain: at.explain });
  const now = image?.path === path ? image : null;
  return (
    <>
      {now && now.src === null ? (
        <div className="entry-picture entry-picture--failed">
          <PictureFailed
            onRetry={() => {
              setImage(null);
              setTries((n) => n + 1);
            }}
          />
        </div>
      ) : (
        <div className="entry-picture">
          {now?.src && <img src={now.src} alt={alt} onError={() => setImage({ path, src: null })} />}
          {eye.shown !== null && (
            <span className={eye.glowClass('entry-picture__eye')}>
              <EyeToggle label="Show the picture to the players" shown={eye.shown} onChange={eye.toggle} />
            </span>
          )}
        </div>
      )}
      {eye.failed && <PictureFailed words={EYE_UNREAD} onRetry={eye.retry} />}
    </>
  );
}

/** The pack's box: the name, then its own words, a person's lines, the stat block and the source, each once. */
function EntryBox({ words, titled = false }: { words: EntryWords; titled?: boolean }) {
  const { name, lead, paragraphs, lines, shown, uses, source } = words;
  return (
    <div className={titled ? 'entry-box entry-box--titled' : 'entry-box'}>
      {titled ? (
        lead && <p>{lead}</p>
      ) : (
        <p>
          <span className="book-rows__entry">{name}</span>
          {lead && (
            <>
              {' – '}
              {lead}
            </>
          )}
        </p>
      )}
      {paragraphs.map((paragraph, n) => (
        <p key={n}>{paragraph}</p>
      ))}
      {lines.map(({ label, text }, n) => (
        <p key={`${label}${n}`} className="entry-box__line">
          <strong>{`${label}:`}</strong> {text}
        </p>
      ))}
      {uses && <p className="book-rows__entry">{uses}</p>}
      {shown ? <StatBlock shown={shown} source={null} /> : <p className="entry-box__quiet">{NO_STAT_LINE}</p>}
      {source && <SourceLine>{source}</SourceLine>}
    </div>
  );
}

/** The sheet both are: the picture, the box, `children` under it, `foot` its buttons. */
export function EntrySheet({ at, words, children, foot, onClose }: { at: EntrySheetAt; words: EntryWords; children?: ReactNode; foot: ReactNode; onClose: () => void }) {
  const { picture } = words;
  const { titled } = at;
  const { entryId } = words.entry;
  const eyeSlot = useCallback((el: HTMLElement | null) => titled?.(entryId, el), [titled, entryId]);
  if (titled)
    return (
      <Dialog label={words.name} titleIcon={<span className="entry-sheet__person"><Icon name={PERSON_ICON} size={24} /></span>} headAction={<span ref={eyeSlot} className="entry-sheet__eye" />} onClose={onClose}>
        <div className="entry-sheet entry-sheet--titled" data-toast-above>
          <div className="entry-sheet__beside">
            {picture ? (
              <EntryPicture at={at} words={{ ...words, picture }} />
            ) : (
              <div className="entry-picture entry-picture--none" aria-hidden="true">
                <Icon name={PERSON_ICON} size={96} />
              </div>
            )}
          </div>
          <div className="entry-sheet__words">
            <EntryBox words={words} titled />
            {children}
          </div>
        </div>
        <div className="dialog__actions">{foot}</div>
      </Dialog>
    );
  return (
    <Dialog label={words.name} firstRow={null} onClose={onClose}>
      <div className="entry-sheet" data-toast-above>
        {picture && <EntryPicture at={at} words={{ ...words, picture }} />}
        <EntryBox words={words} />
        {children}
      </div>
      <div className="dialog__actions">{foot}</div>
    </Dialog>
  );
}

/** A foot's Fight: the accent on a creature's sheet, plain beside a person's other buttons. */
export function FightButton({ accent = false, onFight }: { accent?: boolean; onFight: (button: Element) => void }) {
  return (
    <button type="button" className={accent ? 'button-primary' : 'button-secondary'} onClick={(event) => onFight(event.currentTarget)}>
      <Icon name="crossed-swords" size={24} />
      Fight
    </button>
  );
}

/** A creature (97-G32): a stat line's tap in the book's words opens it. `onFight` meets it. */
export function CreatureSheet({ at, words, onFight, onClose }: { at: EntrySheetAt; words: EntryWords; onFight: (button: Element) => void; onClose: () => void }) {
  return <EntrySheet at={at} words={words} foot={<FightButton accent onFight={onFight} />} onClose={onClose} />;
}
