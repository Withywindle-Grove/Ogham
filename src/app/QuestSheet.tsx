// The player's Quest sheet (scene-build SB17, "Quest"; #1691; page 97, 97-P10, 97-P11, 97-Q7, approved 2026-12-21): the
// hooks and the rumours they were given, in the book's words. What is in it, and the archive's tap, is playersQuest.ts.
//   - No title: the two tabs, each with its count, stand on the ✕'s line. It opens on Hooks.
//   - A hook says whom it is for, its words, what it pays, who gave it, where and when. The box at its right archives it for
//     this player alone; the archived ones and those the GM ended stand in the fold, where an ended one says so.
//   - Rumours by the area where they were heard (#2055): the newest area open, the next one folded, the others in one fold.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import type { QuestCard, QuestView, RumourPlace } from './playersQuest.ts';
import { Mark, Origin, Told } from './PlayersNotices.tsx';
import './QuestSheet.css';

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const placeName = (place: RumourPlace) => place.name ?? 'Place not known';

/** What the fold holds, in a word each: archived by the player, ended by the GM. */
function shutWords(shut: readonly QuestCard[]): string {
  const ended = shut.filter((card) => card.ended).length;
  return `${ended === 0 ? 'Archived' : ended === shut.length ? 'Ended' : 'Archived and ended'}, ${shut.length}`;
}

function Card({ card, onArchive }: { card: QuestCard; onArchive?: () => void }) {
  return (
    <li className="quest-card">
      <div className="quest-card__head">
        <Mark kind={card.send.kind} />
        <h3 className="quest-card__who">{card.who}</h3>
        {card.ended && <span className="quest-card__ended">Ended</span>}
        {onArchive && (
          <button type="button" className="quest-card__archive" aria-label={`Archive: ${card.who}, ${card.told.words}`} onClick={onArchive}>
            <Icon name="archive" size={28} />
          </button>
        )}
      </div>
      <Told told={card.told} />
      <Origin told={card.told} />
    </li>
  );
}

export const QuestCards = ({ cards, onArchive }: { cards: readonly QuestCard[]; onArchive?: (card: QuestCard) => void }) => (
  <ul className="quest-cards">
    {cards.map((card) => (
      <Card key={card.send.id} card={card} {...(onArchive && { onArchive: () => onArchive(card) })} />
    ))}
  </ul>
);

export function QuestFold({ words, startOpen = false, children }: { words: string; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <button type="button" className="quest-fold" aria-expanded={open} onClick={() => setOpen((on) => !on)}>
        <span>{words}</span>
        <Icon name={open ? 'chevron-down' : 'chevron'} size={20} />
      </button>
      {open && children}
    </>
  );
}

function Rumours({ places, unread }: { places: readonly RumourPlace[]; unread: boolean }) {
  const [newest, next, ...older] = places;
  if (!newest) return unread ? null : <p className="quest-sheet__none">No rumours yet.</p>;
  return (
    <>
      <h3 className="quest-sheet__place">{newest.cards.length > 1 ? `${placeName(newest)}, newest first` : placeName(newest)}</h3>
      <QuestCards cards={newest.cards} />
      {next && (
        <>
          <h3 className="quest-sheet__place">{placeName(next)}</h3>
          <QuestFold words={counted(next.cards.length, 'rumour')}>
            <QuestCards cards={next.cards} />
          </QuestFold>
        </>
      )}
      {older.length > 0 && (
        <>
          <h3 className="quest-sheet__place">Older places</h3>
          <QuestFold words={`${counted(older.length, 'place')}, ${counted(older.reduce((n, p) => n + p.cards.length, 0), 'rumour')}`}>
            {older.map((place) => (
              <section key={place.name ?? ''} className="quest-sheet__older">
                <h4 className="quest-sheet__place">{placeName(place)}</h4>
                <QuestCards cards={place.cards} />
              </section>
            ))}
          </QuestFold>
        </>
      )}
    </>
  );
}

export function QuestSheet({ quest, onClose }: { quest: QuestView; onClose: () => void }) {
  const [tab, setTab] = useState<'hooks' | 'rumours'>('hooks');
  const { hooks, shut, places, loading, unread } = quest;
  const body = useRef<HTMLDivElement>(null);
  // An archived card goes with the focus on it: the next one's button takes it, else the fold.
  const left = useRef(false);
  useLayoutEffect(() => {
    if (!left.current) return;
    left.current = false;
    const at = document.activeElement;
    if (!at || at === document.body) body.current?.querySelector<HTMLElement>('.quest-card__archive, .quest-fold')?.focus({ preventScroll: true });
  }, [hooks.length]);
  const turnTo = (next: typeof tab) => {
    setTab(next);
    // The other tab starts at its top.
    const card = body.current?.closest('[role="dialog"]');
    if (card) card.scrollTop = 0;
  };
  const tabs = (
    <div role="group" aria-label="Quest">
      <ButtonGroup variant="tabs">
        <button type="button" className="button-secondary" aria-pressed={tab === 'hooks'} onClick={() => turnTo('hooks')}>
          {loading ? 'Hooks' : `Hooks, ${hooks.length}`}
        </button>
        <button type="button" className="button-secondary" aria-pressed={tab === 'rumours'} onClick={() => turnTo('rumours')}>
          {loading ? 'Rumours' : `Rumours, ${places.reduce((n, p) => n + p.cards.length, 0)}`}
        </button>
      </ButtonGroup>
    </div>
  );
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label="Quest" wide firstRow={tabs} onClose={onClose}>
          <div ref={body} className="quest-sheet">
            {unread && (
              <p className="quest-sheet__none" role="status">
                Couldn’t read all of it. Close this and open it again.
              </p>
            )}
            {loading ? (
              <SkeletonRows rows={3} label="Loading your hooks and rumours" />
            ) : tab === 'rumours' ? (
              <Rumours places={places} unread={unread} />
            ) : (
              <>
                {hooks.length > 0 ? (
                  <QuestCards
                    cards={hooks}
                    onArchive={(card) => {
                      left.current = true;
                      quest.archive(card);
                    }}
                  />
                ) : (
                  !unread && <p className="quest-sheet__none">{shut.length > 0 ? 'No open hooks.' : 'No hooks yet.'}</p>
                )}
                {shut.length > 0 && (
                  <QuestFold words={shutWords(shut)}>
                    <QuestCards cards={shut} />
                  </QuestFold>
                )}
              </>
            )}
          </div>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
