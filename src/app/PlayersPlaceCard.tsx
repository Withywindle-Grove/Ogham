// The players' place card (scene-build SB14, "The card" and "Browsing"; #1688; page 97, frames 97-P2 and 97-P22, approved
// 2026-12-21 and 22, and the phone's 97-Q10 by Claude). Read-only: nothing here writes, and nothing on it moves the party.
//   - The GM's card without what is hidden: the trail, the name with no map number (sfm-3), the rows of the book's text shown to the group
//     (`PlayersBookRows`): no eye, no shaded box, nothing to tap. Nothing shown: the name alone, and no empty box.
//   - Under them what the GM shares of Knowledge and the open rules (rgs-2), each its heading and the book's words whole:
//     the place's own and those of the places it sits in. Sections of other places come last, under the place's name; one
//     whose place the group doesn't know names no place (#1924).
//   - Browsing: a place in the trail opens the Areas or Locations sheet with the places visited, and a row there reads that
//     place again, under "Back to the Scene": what was shown there and nothing else.
// Hidden means hidden: every word here comes from the players' reads (place_card_for_players, scene_place_rows,
// visited_place_names, knowledge_for_players, place_rules_for_players), which send only what this group may read.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Db } from '../core/supabase.ts';
import { loadShownBookRows, type ShownBookPlace, type ShownBookRow } from '../modules/expedition/bookRowShows.ts';
import { loadVisitedPlaces, type VisitedPlace } from '../modules/expedition/exploration.ts';
import { loadPlayersKnowledge, loadPlayersPlaceCards, type KnownPlace, type PlayersPlaceCard as CardRead, type SharedKnowledge } from '../modules/expedition/placeKnowledge.ts';
import { bookRowName } from '../modules/expedition/bookCard.ts';
import { playersTilesOf } from '../modules/expedition/bookTiles.ts';
import { blocksUnderName, sameName, type PlayersRule } from '../modules/expedition/placeRules.ts';
import { ancestorsOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { knowledgeAt, playersBookOf, visitedTreeOf } from '../modules/expedition/playersBook.ts';
import { PlayersBookRows } from '../ui/BookRows.tsx';
import { BookTile, BookTileList } from '../ui/BookTile.tsx';
import { HeadedPiece } from '../ui/HeadedPiece.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { PlacesSheet, PlaceTrail, ReadAheadBar } from './FindPlace.tsx';
import { PictureFailed, PlacePicture, usePlacePicture } from './PlaceCard.tsx';
import { SectionWords } from './PlaceFacts.tsx';
import { PlayersTile, SomewhereNew } from './PlayersScenePage.tsx';
import { useOpenTiles } from './openTiles.ts';
import { useRevealGlow, withRevealGlow } from './revealGlow.ts';
import { usePlayersScene } from './useCampaignStore.ts';
import './PlayersPlaceCard.css';

const NO_ROWS: readonly ShownBookRow[] = [];

export interface PlayersPlaceCardProps {
  /** The place the group is at; null where the players' reads name none. */
  here: KnownPlace | null;
  /** This group's own part of each read. */
  bookRows: readonly ShownBookPlace[];
  visited: readonly VisitedPlace[];
  knowledge: readonly SharedKnowledge[];
  /** The open rules of the place and of the places it sits in. */
  rules: readonly PlayersRule[];
  /** The place's picture, once the GM shows it (with what PlacePicture needs). */
  picture?: { db: Db; campaignId: string; assetId: string } | null;
  /** What follows the words of the group's own place: a town's places. */
  children?: ReactNode;
  /**
   * The card of a town's page (#2248; PlayersTownPage.tsx): the boxes and the rules stand as full tiles in `slot`, open or
   * minimized as `userId` left them in this campaign (twn-7). `mark` stands over the trail ("Offline").
   */
  town?: { slot: Element | null; userId: string; campaignId: string; mark?: ReactNode } | null;
}

/** The rule's words under a head that has its name. */
const RuleWords = ({ rule }: { rule: PlayersRule }) => (rule.blocks.length > 0 ? <RuleText blocks={blocksUnderName(rule.name, rule.blocks)} /> : <p className="auth__meta">The pack gives no words for this rule.</p>);

export function PlayersPlaceCard({ here, bookRows, visited, knowledge, rules, picture = null, children = null, town = null }: PlayersPlaceCardProps) {
  const tree = visitedTreeOf(visited);
  const current = here && tree.placeOf(here.placeId);
  // The place whose Areas or Locations are open, by its id in the tree: they stay open, and true, when the group moves.
  const [findingId, setFinding] = useState<string | null>(null);
  const finding = findingId === null ? null : tree.at(findingId);
  // The place read again: until the group moves, as the GM's reading ahead (GmPlacePage).
  const [again, setAgain] = useState<{ placeId: string; from: string } | null>(null);
  if (again && again.from !== here?.placeId) setAgain(null);
  const reading = again && again.placeId !== here?.placeId ? tree.placeOf(again.placeId) : null;

  const place = reading ?? current;
  const placeId = (reading && again?.placeId) || here?.placeId || '';
  const name = reading?.name ?? here?.name ?? '';
  const up = place ? ancestorsOf(tree.places, place) : [];
  const { here: shared, elsewhere } = knowledgeAt(reading ? [] : knowledge, [here?.name ?? '', ...up.map((p) => p.name)]);
  const rows = bookRows.find((p) => p.placeId === placeId)?.rows ?? NO_ROWS;
  const book = useMemo(() => playersBookOf(rows), [rows]);
  const inTown = town !== null;
  const { card, tiles } = useMemo(() => (inTown ? playersTilesOf(book.card, (at) => book.sparks.has(at)) : { card: book.card, tiles: [] }), [inTown, book]);
  // A rule that a shown box says already stands once.
  const ruleTiles = inTown && !reading ? rules.filter((rule) => !tiles.some(({ row }) => sameName(bookRowName(row), rule.name))) : [];
  const count = tiles.length + ruleTiles.length;
  const fold = useOpenTiles(town?.userId ?? '', `${town?.campaignId ?? ''}/${placeId}`, count);
  const foldOf = (key: string) => (count === 1 ? { open: true } : { open: fold.open(key), onToggle: () => fold.toggle(key) });
  // A failed picture leaves its square out and says so under the head, with Try again (52-3, l5-5).
  const drawn = usePlacePicture(picture);

  // ST5 (spd-4): what is shown while the card shows arrives with the reveal glow; a move to another place is a new card.
  const ruleId = (rule: PlayersRule) => `rule:${rule.placeName}:${rule.name}`;
  const glowing = useRevealGlow([...rows.map((r) => r.showId), ...knowledge.map((k) => k.id), ...rules.map(ruleId)], placeId);
  const glowOf = (at: number) => withRevealGlow('', !!book.showIds[at]?.some((id) => glowing.has(id)));
  const sections = (list: readonly SharedKnowledge[]) =>
    list.map(({ id, section }) => (
      <HeadedPiece key={id} heading={section.heading || 'Knowledge'} className={withRevealGlow('', glowing.has(id)).trim()}>
        <SectionWords section={section} />
      </HeadedPiece>
    ));
  const others = elsewhere.map((from) =>
    from.placeName ? (
      <section key={from.placeName} className="players-place__elsewhere" aria-label={from.placeName}>
        <h3 className="players-place__other">{from.placeName}</h3>
        {sections(from.sections)}
      </section>
    ) : (
      <div key="" className="players-place__elsewhere">
        {sections(from.sections)}
      </div>
    ),
  );
  if (!here) return <SomewhereNew>{others}</SomewhereNew>;

  const read = (at: PackPlace) => {
    setFinding(null);
    const id = tree.placeIdOf(at);
    if (id) setAgain({ placeId: id, from: here.placeId });
  };
  return (
    <PlayersTile className="players-place__tile">
      <section className={`players-page__card players-place${inTown ? ' tile-surface' : ''}`} aria-label={reading ? `Reading again: ${name}` : `Where you are: ${name}`}>
        {town?.mark}
        {reading && <ReadAheadBar partyAt={here.name} onBack={() => setAgain(null)} />}
        <PlaceTrail up={[...up].reverse()} onOpen={(at) => setFinding(at.entryId)} />
        <div className="players-place__head">
          <h3 className="players-place__name">{name}</h3>
          {picture && !reading && (
            <div className="players-place__tools">
              <PlacePicture load={drawn} db={picture.db} campaignId={picture.campaignId} assetId={picture.assetId} name={name} small />
            </div>
          )}
        </div>
        {picture && !reading && drawn.link === 'failed' && <PictureFailed onRetry={drawn.retry} />}
        {(card.parts.length > 0 || card.sections.length > 0) && <PlayersBookRows card={card} rowClass={glowOf} spark={(at) => book.sparks.has(at)} />}
        {!reading && (
          <>
            {sections(shared)}
            {!town &&
              rules.map((rule, i) => (
                <HeadedPiece key={i} heading={rule.name} className={withRevealGlow('', glowing.has(ruleId(rule))).trim()}>
                  <RuleWords rule={rule} />
                </HeadedPiece>
              ))}
            {others}
            {children}
          </>
        )}
        {town?.slot &&
          createPortal(
            <BookTileList>
              {tiles.map((part) => {
                const key = `show:${book.showIds[part.at]?.[0] ?? part.at}`;
                const { block } = part.row;
                const nameOnly = block.kind === 'box' && block.blocks.length === 0;
                return (
                  <BookTile key={key} title={bookRowName(part.row)} className={glowOf(part.at)} {...(nameOnly ? { open: true } : foldOf(key))}>
                    {!nameOnly && <PlayersBookRows card={{ pictures: [], parts: [part], sections: [], sources: [] }} rowClass={() => ''} spark={() => false} inTile />}
                  </BookTile>
                );
              })}
              {ruleTiles.map((rule) => (
                <BookTile key={ruleId(rule)} title={rule.name} className={withRevealGlow('', glowing.has(ruleId(rule)))} {...foldOf(ruleId(rule))}>
                  <RuleWords rule={rule} />
                </BookTile>
              ))}
            </BookTileList>,
            town.slot,
          )}
        {finding && <PlacesSheet of={finding} places={tree.places} partyAt={current} readable={(p) => tree.placeIdOf(p) !== null} onRead={read} onClose={() => setFinding(null)} />}
      </section>
    </PlayersTile>
  );
}

/** What the card draws, for every group of the player: the parts of the players' Scene it reads. */
export interface PlayersCardRead {
  cards: ReadonlyMap<number, CardRead>;
  knowledge: readonly SharedKnowledge[];
  bookRows: readonly ShownBookPlace[];
  visited: readonly VisitedPlace[];
}

/** The card's reads: null until the first answer; `failed`: there is none, and `retry` asks again. */
export interface PlayersCardReads {
  read: PlayersCardRead | null;
  failed: boolean;
  retry: () => void;
}

/**
 * The card's reads. A player's own Scene has them in the campaign store's one read (`storeUser`, perf P2), whose first
 * read, failure and refusal are the page's. In the GM's view as the player (`asPlayer`, ⚑ 17) they are read here, now and
 * with every log line or group signal; a failed read keeps the last good one (review of #726). Nothing for the GM.
 */
export function usePlayersPlaceCards(db: Db, campaignId: string, player: boolean, asPlayer?: string, storeUser: string | null = null): PlayersCardReads {
  const scene = usePlayersScene(db, player ? storeUser : null, campaignId);
  const own = useCardReads(db, campaignId, player && storeUser === null, asPlayer);
  return storeUser === null ? own : { read: scene.value, failed: scene.failed, retry: scene.retry };
}

function useCardReads(db: Db, campaignId: string, player: boolean, asPlayer?: string): PlayersCardReads {
  const logVersion = useLogVersion();
  const [tries, setTries] = useState(0);
  const [{ read, failed }, setRead] = useState<{ read: PlayersCardRead | null; failed: boolean }>({ read: null, failed: false });
  useEffect(() => {
    if (!player) return;
    let live = true;
    void Promise.all([loadPlayersPlaceCards(db, campaignId, asPlayer), loadPlayersKnowledge(db, campaignId, asPlayer), loadShownBookRows(db, campaignId, asPlayer), loadVisitedPlaces(db, campaignId, asPlayer)]).then(([cards, knowledge, bookRows, visited]) => {
      if (!live) return;
      setRead((was) => (cards && knowledge && bookRows && visited ? { read: { cards, knowledge, bookRows, visited }, failed: false } : { read: was.read, failed: was.read === null }));
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, player, logVersion, asPlayer, tries]);
  const retry = useCallback(() => {
    setRead((was) => ({ ...was, failed: false }));
    setTries((n) => n + 1);
  }, []);
  return { read, failed, retry };
}
