// The players' notices drawn (scene-build SB14, "Notifications"; #1689; page 97, 97-P1, 97-P23, 97-Q4, approved
// 2026-12-21): `PlayersNotices`, one glowing tile each above the place's card, and `NotificationsPopUps`, the menu under
// the Player and Pack tabs' Notices with a row for each one that waits, and the hook or the rumour a row opens (#2372:
// once those details are closed, or it is put away, it is gone). What they hold and
// what a tap does is playersNotices.ts.
// The pictures the GM shows the group stand above the notices in the same box (SB4 "Pictures"; #1673; 97-P21): `PictureTile`.
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { ShownPicture } from '../modules/expedition/pictureShows.ts';
import { noticeKey } from '../modules/expedition/playerMarks.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList } from '../ui/parts.tsx';
import { PlayersInnContext } from './InnNotices.tsx';
import { TurnButton } from './accentTurn.tsx';
import { noticesWords } from './player/PlayerNotices.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { PlayersAnswersContext } from './playersAnswers.ts';
import { AnswerTiles } from './PlayersAnswerTiles.tsx';
import { PlayersRestContext, PlayersRestTile } from './PlayersRestTile.tsx';
import { PlayersVoteContext } from './playersVote.ts';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { SuggestionTiles } from './PlayersSuggestionTile.tsx';
import { PlayersVoteTile } from './PlayersVoteTile.tsx';
import { PlayersTimerContext, PlayersTimerTile } from './PlayersTimerTile.tsx';
import { PlayersNoticesContext, type PlayersNotice, type PlayersNoticesView, type ToldWords } from './playersNotices.ts';
import { PlayersPicturesContext } from './playersPictures.ts';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';

const MARK = { hook: 'stabbed-note', rumour: 'beer-stein', level: 'crown', vote: 'vote', trap: 'pit-trap' } as const;

/** A notice's mark: a call, a rumour, a vote and a level are about people (std-24); a trap's pit is red. */
export function Mark({ kind }: { kind: PlayersNotice['kind'] }) {
  return (
    <span className={`notice-mark notice-mark--${kind === 'trap' ? 'trap' : 'people'}`} aria-hidden="true">
      <Icon name={MARK[kind]} size={kind === 'vote' || kind === 'trap' ? 36 : 32} />
    </span>
  );
}

/** The words told and what it pays, in the tile, the pop-up and the Quest sheet alike. */
export function Told({ told }: { told: ToldWords }) {
  return (
    <>
      <p className="notice-words">{told.words}</p>
      {told.pays && (
        <p className="notice-words">
          <span className="book-label">Pays</span>
          {told.pays}
        </p>
      )}
    </>
  );
}

/** Who gave it, then where and when, a line each; nothing where neither is known. */
export const Origin = ({ told }: { told: ToldWords }) =>
  told.origin.length > 0 ? (
    <div className="notice-origins">
      {told.origin.map((line, n) => (
        <p key={n} className="notice-origin">
          {line}
        </p>
      ))}
    </div>
  ) : null;

/**
 * One tile (97-P1). A hook or a rumour: its heading, its words, who gave it, where and when, "Got it". A level: its one
 * line, whose tap opens its pop-up, and ✕. A vote's result (97-P8): its one line, which opens nothing, and ✕. Got it and ✕
 * do the same: they put the tile away. What a trap did (97-P36): the whole tile is one tap that puts it away, its ✕ drawn.
 */
export function NoticeTile({ notice, only = true, onPutAway }: { notice: PlayersNotice; /** The one tile with a Got it on the page. */ only?: boolean; onPutAway: () => void }) {
  // The accent's edge and the glow are the raised tile's own.
  const look = 'notice-tile raised-tile--glowing';
  if (notice.kind === 'trap') {
    return (
      <button type="button" className={`${look} notice-tile--line notice-tile--trap notice-tile__away`} aria-label={`Put away: ${[notice.title, notice.did].join(' ').trim()}`} onClick={onPutAway}>
        <Mark kind="trap" />
        <span className="notice-tile__lines">
          <span className="notice-tile__title">{notice.title}</span>
          {notice.did && <span className="notice-tile__did">{notice.did}</span>}
        </span>
        <span className="close-button" aria-hidden="true">
          ✕
        </span>
      </button>
    );
  }
  if (notice.kind === 'level' || notice.kind === 'vote') {
    const line = (
      <>
        <Mark kind={notice.kind} />
        <span className="notice-tile__title">{notice.title}</span>
      </>
    );
    return (
      <div className={`${look} notice-tile--line`} role="group" aria-label={notice.title}>
        {notice.kind === 'level' ? (
          <button type="button" className="notice-tile__open" onClick={notice.open}>
            {line}
          </button>
        ) : (
          <span className="notice-tile__open notice-tile__open--still">{line}</span>
        )}
        <button type="button" className="close-button notice-tile__away" aria-label={`Put away: ${notice.title}`} onClick={onPutAway}>
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    );
  }
  return (
    <section className={look} aria-label={notice.title}>
      <div className="notice-tile__head">
        <Mark kind={notice.kind} />
        <h3 className="notice-tile__title">{notice.title}</h3>
      </div>
      <Told told={notice.told} />
      <div className="notice-tile__foot">
        <Origin told={notice.told} />
        {/* Several that stand together are a list: none has the main color (std-26). */}
        <TurnButton wants={only} className="notice-tile__away" aria-label={`Got it: ${notice.title}`} onClick={onPutAway}>
          <Icon name="check-mark" size={20} />
          Got it
        </TurnButton>
      </div>
    </section>
  );
}

/**
 * A picture shown to the group (97-P21), whole and with nothing round it but the tile's edge: the tile is one button, whose
 * tap puts it away. A screen reader hears its alternative text; nothing says what it is of (hard rule 5). One that can't
 * be loaded says so, with Try again and ✕.
 */
export function PictureTile({ db, picture, onPutAway }: { db: Db; picture: ShownPicture; onPutAway: () => void }) {
  const [link, setLink] = useState<string | 'failed' | null>(null);
  const [round, setRound] = useState(0);
  const { path, alt } = picture;
  useEffect(() => {
    let live = true;
    void fileLinks(db, [path]).then((links) => live && setLink(links.get(path) ?? 'failed'));
    return () => {
      live = false;
    };
  }, [db, path, round]);
  const words = `Put away the picture: ${alt}`;
  if (link === 'failed') {
    return (
      <div className="notice-tile raised-tile--glowing notice-tile--failed" role="group" aria-label={alt}>
        <PictureFailed
          onRetry={() => {
            forgetFileLinks(path);
            setLink(null);
            setRound((n) => n + 1);
          }}
        />
        <button type="button" className="close-button notice-tile__away" aria-label={words} onClick={onPutAway}>
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    );
  }
  return (
    <button type="button" className="notice-tile raised-tile--glowing notice-tile--picture notice-tile__away" aria-label={words} onClick={onPutAway}>
      {link === null ? <span className="notice-picture notice-picture--loading" /> : <img className="notice-picture" src={link} alt={alt} onError={() => setLink('failed')} />}
    </button>
  );
}

/**
 * The tiles, where the players' page puts them: an open vote's first (97-P24), then a rest's (97-P19), then the GM's
 * timer (97-P26), then what the players suggest to the caller (97-P17), then a town's shop's answers (#2261), then a room or a day of living that waits (#2271), then `group`'s pictures, then the notices;
 * nothing outside the contexts. The box stays in the page with no tile in it, without room, so a notice that arrives is
 * announced. When a tile goes with the focus, it moves to the next one's button, else to the bar's Notices.
 */
export function PlayersNotices({ group }: { group?: number | undefined }) {
  const view = useContext(PlayersNoticesContext);
  const shown = useContext(PlayersPicturesContext);
  const pictures = (group !== undefined && shown?.of(group)) || [];
  const box = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const answers = view?.open.filter((n) => n.kind === 'hook' || n.kind === 'rumour').length ?? 0;
  const suggested = useContext(PlayersSuggestionsContext)?.asked.length;
  const shopAnswers = useContext(PlayersAnswersContext)?.length;
  const inn = useContext(PlayersInnContext);
  const count = (view?.open.length ?? 0) + pictures.length + (suggested ?? 0) + (shopAnswers ?? 0);
  const vote = useContext(PlayersVoteContext)?.vote?.held.id;
  const rest = useContext(PlayersRestContext)?.asks.join();
  const timerClosed = useContext(PlayersTimerContext)?.closed;
  const leaves = () => {
    left.current = true;
  };
  useLayoutEffect(() => {
    if (!left.current) return;
    left.current = false;
    const at = document.activeElement;
    if (at && at !== document.body) return;
    const next = box.current?.querySelector<HTMLElement>('.notice-tile__away') ?? document.querySelector<HTMLElement>('.notices-button');
    next?.focus({ preventScroll: true });
  }, [count, vote, rest, timerClosed]);
  if (!view && !shown && suggested === undefined && shopAnswers === undefined && !inn) return null;
  return (
    <div ref={box} className="players-notices" aria-live="polite" aria-relevant="additions">
      <PlayersVoteTile onGone={leaves} />
      <PlayersRestTile onGone={leaves} />
      <PlayersTimerTile onClose={leaves} />
      <SuggestionTiles onGone={leaves} />
      <AnswerTiles onGone={leaves} />
      {inn}
      {shown &&
        pictures.map((picture) => (
          <PictureTile
            key={picture.copyId}
            db={shown.db}
            picture={picture}
            onPutAway={() => {
              left.current = true;
              shown.putAway(picture);
            }}
          />
        ))}
      {view?.open.map((notice) => (
        <NoticeTile
          key={noticeKey(notice.ref)}
          notice={notice}
          only={answers === 1}
          onPutAway={() => {
            left.current = true;
            view.putAway(notice);
          }}
        />
      ))}
    </div>
  );
}

/** What the bar's Notices shows on the Player and Pack tabs: its menu, or the hook or the rumour a row opened. */
export type NotificationsAt = 'menu' | Extract<PlayersNotice, { kind: 'hook' | 'rumour' }> | null;

/**
 * The Notifications menu (97-P23; #2372): a row for each notice that still waits. A tap on a hook, a rumour or a level
 * opens the same details as the tile, and closing them puts it away; a vote's result and what a trap did are all in the
 * row, so a tap puts it away. Both have the toast and its Undo. `levelOpen`: the level's pop-up is open. `others`: the Player tab's own notices,
 * still in that tab's sheet (#1670), one row that goes there.
 */
export function NotificationsPopUps({ view, at, setAt, levelOpen, others, onOthers }: { view: PlayersNoticesView; at: NotificationsAt; setAt: (at: NotificationsAt) => void; levelOpen: boolean; others: number; onOthers: () => void }): ReactNode {
  const list = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const count = view.open.length;
  // A row put away here takes the focus with it: it moves to the first row left, else to the words that say none is.
  useLayoutEffect(() => {
    if (!left.current) return;
    left.current = false;
    if (document.activeElement === document.body) (list.current?.querySelector('button') ?? list.current)?.focus({ preventScroll: true });
  }, [count]);
  // The level's pop-up is the screen's own: the row that opened it goes once it is closed, unless the level was taken.
  const level = useRef<PlayersNotice | null>(null);
  useEffect(() => {
    if (levelOpen || !level.current) return;
    const key = noticeKey(level.current.ref);
    level.current = null;
    const waits = view.open.find((n) => noticeKey(n.ref) === key);
    if (waits) view.read(waits);
    // Asked only as the pop-up opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelOpen]);
  if (at === null) return null;
  const close = () => setAt(null);
  if (at !== 'menu') {
    return (
      <Dialog
        label={at.title}
        reading
        onClose={() => {
          close();
          view.read(at);
        }}
      >
        <Told told={at.told} />
        <Origin told={at.told} />
      </Dialog>
    );
  }
  const tapped = (notice: PlayersNotice) => {
    if (notice.kind === 'vote' || notice.kind === 'trap') {
      left.current = true;
      view.putAway(notice);
      return;
    }
    if (notice.kind === 'level') {
      level.current = notice;
      close();
      notice.open();
    } else setAt(notice);
  };
  return (
    <Dialog label="Notifications" menu noClose onClose={close}>
      <div ref={list} className="notifications" tabIndex={-1}>
        {count === 0 && others === 0 ? (
          <p className="notifications__none">Nothing new.</p>
        ) : (
          <RowList>
            {view.open.map((notice) => (
              <ListRow
                key={noticeKey(notice.ref)}
                icon={<Mark kind={notice.kind} />}
                title={notice.title}
                {...('told' in notice && notice.told.origin.length > 0
                  ? {
                      sub: notice.told.origin.map((line, n) => (
                        <span key={n} className="notifications__origin">
                          {line}
                        </span>
                      )),
                      // Heard with a comma between the lines, as a row's plain words are.
                      openLabel: [notice.title, ...notice.told.origin].join(', '),
                    }
                  : {})}
                {...(notice.kind === 'trap' && notice.did ? { sub: notice.did } : {})}
                {...(notice.kind === 'vote' ? { openLabel: `Put away: ${notice.title}` } : {})}
                {...(notice.kind === 'trap' ? { openLabel: `Put away: ${[notice.title, notice.did].join(' ').trim()}` } : {})}
                chevron={false}
                onOpen={() => tapped(notice)}
              />
            ))}
            {others > 0 && (
              <ListRow
                title="More notices"
                sub={noticesWords(others)}
                onOpen={() => {
                  close();
                  onOthers();
                }}
              />
            )}
          </RowList>
        )}
      </div>
    </Dialog>
  );
}
