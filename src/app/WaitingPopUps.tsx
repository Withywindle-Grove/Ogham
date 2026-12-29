// Notices and the urgent "!" for the GM (spec docs/specs/notices-for-the-gm.md, ticket T2; page 92, frames 92-1, 92-2,
// 92-4, 92-5, 92-5d, 92-P1, 92-P2). Notices in the Menu bar's left group counts every slow item, the Scene's included,
// and opens the Notices pop-up: every slow item at once, whole, under its group's heading (Scene, then Players), each
// with its source line. The "!" in the right group, left of ✉, opens the Urgent pop-up: every urgent item at once,
// whole; it closes by itself once the last is answered. Neither ever opens by itself. Both pop-ups are centred (the
// app's "Wide" pop-up, the whole screen on a phone) and hold the sources' own cards (`CardHost`): a card answered
// leaves, and the count goes down. Off Scene the Scene's items stand as stubs (nfg-b4): they count, and a tap that
// needs their cards goes to Scene first, the pop-up opening there.
import { useEffect, useState, type ReactNode } from 'react';
import { waitingSplit, type WaitingItem } from '../modules/expedition/waitingModel.ts';
import { BlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookType } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { NoticesButton } from './NoticesButton.tsx';
import { CardHost, useWaitingPopUps, type PopUpItem } from './sceneWaiting.tsx';
import { UrgentButton } from './UrgentButton.tsx';
import './WaitingForYou.css';
import './WaitingPopUps.css';

/** Words of the two pop-ups and their doors (page 92; #1257). */
export const POP_UP_WORDS = {
  nothingWaits: 'Nothing waits for you.',
  nothingUrgent: 'Nothing urgent.',
  stillReading: 'Still reading what waits.',
} as const;

/** What the GM's campaign screen knows of the players' side, read on every tab (GmCampaign's reads). */
export interface PlayersCount {
  /** What waits from the players (`waitingTotal(gmWaiting)`). */
  total: number;
  /** Every read of the players' side is in (players, waiting counts, sheet changes): until then "nothing" is unknown. */
  read: boolean;
  /**
   * Callers' asks read from the requests: they count even where the Scene shows none (Scene not open, or no place page),
   * so Notices never says "Nothing waits for you." while one waits (covering review of PR 1056).
   */
  asks: number;
}

/**
 * Notices's three answers, tried in order (notices-for-the-gm, "Notices"): while a read of what waits loads or has
 * failed, the pop-up with what is known and "Still reading what waits."; else with nothing slow waiting, "Nothing waits
 * for you."; else the pop-up with the list.
 */
export function noticesAnswer({ reading, count }: { reading: boolean; count: number }): 'reading' | 'nothing' | 'list' {
  if (reading) return 'reading';
  if (count === 0) return 'nothing';
  return 'list';
}

/** The Scene's slow items (Notices counts them beside the players'): stubs off Scene included. */
function sceneSlow(all: readonly PopUpItem[]): PopUpItem[] {
  return waitingSplit(all).slow.items.filter((i) => i.kind !== 'playerItem');
}

/**
 * Notices in the Menu bar (mpd-3; 92-1, 92-2, 92-4): "Notices, N waiting" counts the players' items as read on every tab
 * plus the Scene's slow items (a caller's ask included). A tap opens the Notices pop-up; with nothing slow waiting, and
 * every read in, "Nothing waits for you." (#1257). Off Scene, with the Scene's slow items standing as stubs, it goes to
 * Scene first (`toScene`).
 */
export function GmNoticesDoor({ players, onScene, toScene }: { players: PlayersCount; onScene: boolean; toScene: () => void }) {
  const waiting = useWaitingPopUps();
  const [nothing, setNothing] = useState(false);
  const scene = waiting ? sceneSlow(waiting.all) : [];
  // A caller's ask the Scene does not show (yet): its item is a `way`, drawn only by the place page (sc-1).
  const unshownAsks = Math.max(0, players.asks - scene.filter((i) => i.kind === 'way').length);
  const count = players.total + scene.length + unshownAsks;
  const reading = !players.read || !!waiting?.playersReading || !(waiting?.settled ?? true);
  const answer = noticesAnswer({ reading, count });
  // Drawn only while nothing waits: something arriving behind it closes it, for good (delta review 1 of PR 1262).
  if (nothing && answer !== 'nothing') setNothing(false);
  const open = () => {
    if (answer === 'nothing') return setNothing(true);
    if (!onScene && (scene.some((i) => i.stub) || unshownAsks > 0)) toScene();
    waiting?.setPopup('notices');
  };
  return (
    <>
      <NoticesButton count={count} countWord="waiting" onOpen={open} />
      {nothing && answer === 'nothing' && <BlockedSheet title={POP_UP_WORDS.nothingWaits} why="" onClose={() => setNothing(false)} />}
    </>
  );
}

/**
 * The urgent "!" (92-1, 92-3b, 92-5d): on while anything urgent waits (stubs off Scene included). A tap opens the Urgent
 * pop-up (off Scene, going to Scene first when its items are stubs), or, quiet, "Nothing urgent." in the same pop-up as
 * "Nothing waits for you.".
 */
export function GmUrgentDoor({ onScene, toScene }: { onScene: boolean; toScene: () => void }) {
  const waiting = useWaitingPopUps();
  const [quiet, setQuiet] = useState(false);
  const urgent = waiting ? waitingSplit(waiting.all).urgent.items : [];
  const open = () => {
    if (urgent.length === 0) return setQuiet(true);
    if (!onScene && urgent.some((i) => 'stub' in i && i.stub)) toScene();
    waiting?.setPopup('urgent');
  };
  // Something urgent arriving behind "Nothing urgent." closes it.
  if (quiet && urgent.length > 0) setQuiet(false);
  return (
    <>
      <UrgentButton count={urgent.length} onOpen={open} />
      {quiet && <BlockedSheet title={POP_UP_WORDS.nothingUrgent} why="" onClose={() => setQuiet(false)} />}
    </>
  );
}

/** The open pop-up, if any (rendered once on the GM's campaign screen, under the provider). */
export function WaitingPopUps({ playersRead }: { playersRead: boolean }) {
  const waiting = useWaitingPopUps();
  if (!waiting?.popup) return null;
  const close = () => waiting.setPopup(null);
  const reading = !playersRead || waiting.playersReading || !waiting.settled;
  return waiting.popup === 'notices' ? <NoticesPopUp all={waiting.all} reading={reading} onClose={close} /> : <UrgentPopUp all={waiting.all} reading={reading} onClose={close} />;
}

/** The pop-up's head: its title, "N waiting" and ✕ (92-2, 92-5). */
function PopUpFrame({ title, count, onClose, children }: { title: 'Notices' | 'Urgent'; count: number; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} wide onClose={onClose} headAction={<span className={title === 'Notices' ? 'waiting-pop__count waiting-pop__count--notices' : 'waiting-pop__count'}>{`${count} waiting`}</span>}>
      <div className="waiting-pop">{children}</div>
    </Dialog>
  );
}

/**
 * One item: its whole card, as its source draws it (nfg-b2); in Urgent its source line above it. In Notices the heading
 * and the card's first line say it (#2484). A stub draws no card.
 */
function PopUpCard({ item, source = false }: { item: WaitingItem; source?: boolean }) {
  return (
    <div className="waiting-pop__item" data-kind={item.kind} data-title={item.title}>
      {source && <p className="waiting-pop__source">{item.source}</p>}
      <CardHost id={item.id} inPopUp />
    </div>
  );
}

function StillReading() {
  return (
    <p role="status" className="waiting-pop__reading">
      {POP_UP_WORDS.stillReading}
    </p>
  );
}

/** Notices (92-2, 92-P1, redrawn by #2484): the slow items in their groups, Scene first, then Players: a red heading over one tile. */
function NoticesPopUp({ all, reading, onClose }: { all: readonly PopUpItem[]; reading: boolean; onClose: () => void }) {
  const slow = waitingSplit(all.filter((i) => !i.stub)).slow;
  return (
    <PopUpFrame title="Notices" count={slow.count} onClose={onClose}>
      {slow.groups.map((group) => (
        <section key={group.group} className="waiting-pop__group" aria-label={group.group}>
          <SectionHeading level={3}>{group.group}</SectionHeading>
          <div className="waiting-pop__tile tile-surface">
            <BookType>
              {group.items.map((item) => (
                <PopUpCard key={item.id} item={item} />
              ))}
            </BookType>
          </div>
        </section>
      ))}
      {reading ? <StillReading /> : slow.count === 0 && <p className="waiting-card__none">{POP_UP_WORDS.nothingWaits}</p>}
    </PopUpFrame>
  );
}

/** Urgent (92-5, 92-P2): every urgent item; it closes by itself once the last is answered. */
function UrgentPopUp({ all, reading, onClose }: { all: readonly PopUpItem[]; reading: boolean; onClose: () => void }) {
  const urgent = waitingSplit(all).urgent.items;
  const drawn = urgent.filter((i) => !('stub' in i && i.stub));
  // It held something (its stubs count, after a tap off Scene): once nothing is left, and the Scene's side is known,
  // it closes.
  const [held, setHeld] = useState(urgent.length > 0);
  if (urgent.length > 0 && !held) setHeld(true);
  const empty = !reading && urgent.length === 0 && held;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  return (
    <PopUpFrame title="Urgent" count={drawn.length} onClose={onClose}>
      {drawn.map((item) => (
        <PopUpCard key={item.id} item={item} source />
      ))}
      {reading && <StillReading />}
    </PopUpFrame>
  );
}
