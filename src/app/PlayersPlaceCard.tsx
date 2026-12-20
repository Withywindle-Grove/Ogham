// The players' place card (plan dec-9-the-players-scene, row P4; rulings p4s-1 to p4s-4, p2p-24, p2p-11, p2p-1, p2p-3,
// rp-7, rp-8, mc-49; mockups: page 18 PL1, approved 2026-11-14; page 24 PL1b, PL1c and PL1d, approved 2026-11-18 as
// drawn; set 9's 09-PR1 to PR5b and 09-PR7*, approved 2026-11-13; the tap on a known Location has no frame and is
// approved from the real screen, p4s-4). Read-only: nothing here writes.
//   PlayersAreaCard, the right column's card: the Area's name as its heading only once the group was shown the Area (no
//     stand-in heading), then the other Locations of the Area the group knows, each with its number ("2. The Wreck")
//     and, under it on one line, the first piece the group was shown there (ppf-4, as PL1b draws it); a tap opens its
//     shown pieces in the standard sheet, p4s-4. No other known Location: no card, heading or not (fx3-5; 77-B1). Knowledge and the Rules row
//     left it for the Location's card (sf-10; page 44, PS1, approved 2026-11-26).
//   PlayersLocationCard, the left column's card (PL1b, PL1c, PL1d): the trail of shown names, "1. The Jetty", the rule's
//     icon button and the small picture button at the right of the head, then the shown pieces, then Knowledge and Area
//     Rules side by side as stacked buttons (sf-10, sb4-5, sc-2; page 44, PS1 and PS3 A; 81-1; a town's above the
//     pieces, 54-1; Knowledge always, sl-11; Area Rules only with a rule, alone Knowledge keeps half the row); the shown pieces in the
//     book's format (the description first, its words naming a shown piece bold and underlined; each further piece led
//     by its own word in bold). Approved from the real screen with three fixes (ppf-6, 2026-11-20) and on the players'
//     Scene, in place of today's place line.
// Hidden means hidden: every word here comes from the players' reads (place_card_for_players, knowledge_for_players,
// place_rules_for_players, known_places_campaign), which send only what this group was shown.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { leadWords } from '../modules/expedition/placeFacts.ts';
import { bookFormat, loadPlayersKnowledge, loadPlayersPlaceCards, numbered, sharedLine, type KnownPlace, type PlayersPlaceCard, type SharedKnowledge, type ShownPiece, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { loadShownPlaces } from '../modules/expedition/placePlay.ts';
import type { PlayersRule } from '../modules/expedition/placeRules.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { ListRow, OpenCard, RowList, StackedButton } from '../ui/parts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { useRevealGlow, withRevealGlow } from './revealGlow.ts';
import { namedParts, PictureFailed, PlacePicture, usePlacePicture } from './PlaceCard.tsx';
import { PlayersTile } from './PlayersScenePage.tsx';
import { SectionWords } from './PlaceFacts.tsx';
import { PlaceRuleButtons, usePlayersRules } from './PlaceRules.tsx';
import './PlayersPlaceCard.css';

/** Whether the Area's card has anything to show: another known Location. With none, no card, not even the Area's
 * heading, which only repeats the map's title (fx3-5, F-006; page 77, 77-B1). */
export const areaCardShows = (card: PlayersPlaceCard | null): boolean => !!card && card.known.length > 0;

/**
 * The shown pieces in the book's format (p2p-24; PL1b): the description first, its words that name another shown piece
 * bold and underlined (only a piece shown: an unshown piece's word is never sent, so never marked), then each further
 * piece led by its own word in bold. Shared by the Location's card and a known Location's sheet.
 */
export function ShownPiecesText({ pieces }: { pieces: readonly ShownPiece[] }) {
  const ordered = bookFormat(pieces);
  const names = ordered.filter((p) => p.kind !== 'description' && p.lead.trim()).map((p) => p.lead);
  // ST5 (spd-4): a piece shown while the card shows arrives with the reveal glow, once (none in the GM's view).
  const glowing = useRevealGlow(pieces.map((p) => p.id));
  return (
    <div className="players-place__pieces">
      {ordered.map((piece) => (
        <p key={piece.id} className={withRevealGlow('players-place__piece', glowing.has(piece.id))}>
          {piece.lead && (
            <>
              <strong>{leadWords(piece.lead)}</strong>{' '}
            </>
          )}
          {(piece.kind === 'description' ? namedParts(piece.text, names) : [{ text: piece.text, named: false }]).map((part, i) =>
            part.named ? (
              <strong key={i} className="players-place__named">
                {part.text}
              </strong>
            ) : (
              <Fragment key={i}>{part.text}</Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}

/** The trail of shown names over a place (PL1b): "Saltwick Island › The Drowned Harbour", the nearest in bold. Words only. */
export function PlayersTrail({ trail }: { trail: readonly string[] }) {
  if (trail.length === 0) return null;
  return (
    <nav className="players-place__trail" aria-label="Where this is">
      <ol>
        {trail.map((name, i) => (
          <li key={`${i}:${name}`}>
            {i > 0 && <Icon name="chevron" size={16} />}
            <span className={i === trail.length - 1 ? 'players-place__trail-here' : undefined}>{name}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The left column's card (PL1b, PL1c, PL1d; ppf-6): the trail, the numbered name, at the head's right the rule's icon
 * buttons, the place's picture as a small button once shown (ppf-6 c; a tap opens it whole) and Move on (sl-1), the shown
 * pieces in the book's format, Knowledge and Area Rules under them (sf-10, sc-2; a town's above them, 54-1), then what follows it (`children`). `group` ("Group 2") stands over it where a player has a card for each of their groups.
 */
export function PlayersLocationCard({
  card,
  pieces,
  rules,
  knowledge = [],
  turns = null,
  picture = null,
  group = null,
  moveOn = null,
  pairFirst = false,
  children = null,
}: {
  /** `area`: the Area's name once shown, over the Rules list and the shared sections' list. */
  card: Pick<PlayersPlaceCard, 'here' | 'trail'> & { area?: string | null };
  pieces: readonly ShownPiece[];
  rules: readonly PlayersRule[];
  /** The sections the GM has shared with this group (p4s-2), for Knowledge. */
  knowledge?: readonly SharedKnowledge[];
  turns?: TurnClock | null;
  /** The place's picture, once the GM shows it (with what PlacePicture needs). */
  picture?: { db: Db; campaignId: string; assetId: string } | null;
  group?: string | null;
  /** The accent Move on button at the head's right (sl-1; #914): the players' ask for the next place. */
  moveOn?: ReactNode;
  /** A town's card keeps Knowledge and Area Rules above its words, as its frame draws (54-1); a place's card has them
   * under its words (sc-2; 81-1, 81-P1). */
  pairFirst?: boolean;
  children?: ReactNode;
}) {
  const name = numbered(card.here);
  const pair = <PlayersPair here={card.here.name} over={card.area ?? null} knowledge={knowledge} rules={rules} turns={turns} />;
  // A picture that fails leaves the square out and says so under the head, with Try again (52-3, l5-5).
  const shown = usePlacePicture(picture);
  return (
    <PlayersTile className="players-place__tile">
      <section className="players-page__card players-place" aria-label={group ? `${group}: where you are: ${name}` : `Where you are: ${name}`}>
        {group && <p className="players-page__over">{group}</p>}
        <PlayersTrail trail={card.trail} />
        <div className="players-place__head">
          <h3 className="players-place__name">{name}</h3>
          <div className="players-place__tools">
            <PlaceRuleButtons rules={rules} />
            {picture && <PlacePicture load={shown} db={picture.db} campaignId={picture.campaignId} assetId={picture.assetId} name={name} small />}
            {moveOn}
          </div>
        </div>
        {picture && shown.link === 'failed' && <PictureFailed onRetry={shown.retry} />}
        {/* The place's words, then Knowledge and Area Rules under them (sc-2; 81-1, 81-P1); a town's pair above (54-1). */}
        {pairFirst && pair}
        <ShownPiecesText pieces={pieces} />
        {!pairFirst && pair}
        {children}
      </section>
    </PlayersTile>
  );
}

/**
 * Knowledge and Area Rules under the place's words (sf-10; sc-2, 81-1; page 44, PS1 and PS3 A, approved 2026-11-26; both
 * standing, one button group, la-4, page 79, 79-4 G2: the icon beside the word, a list where the two don't fit): two
 * stacked buttons side by side in two halves of the row, the longer word taking its own width where a half is too
 * narrow for it (PS3's fix). Knowledge always stands (sl-11); Area Rules only with a rule here, Knowledge alone then
 * in the first half (sb4-5). One shared section, or one rule, opens at once; more open their list. The sheets stand outside the
 * row, so one stays open while what opened it leaves the read (rp-8).
 */
function PlayersPair({ here, over, knowledge, rules, turns }: { here: string; over: string | null; knowledge: readonly SharedKnowledge[]; rules: readonly PlayersRule[]; turns: TurnClock | null }) {
  const known = usePlayersKnowledge({ knowledge, turns, over: over ?? here });
  const ruled = usePlayersRules({ rules, here, over });
  // Knowledge always stands (sl-11; 81-6); Area Rules only with a rule here, its words apart from Campaign Rules' (sl-10).
  const buttons = [
    { label: 'Knowledge', icon: 'open-book' as const, onClick: known.open },
    ruled.open && { label: 'Area Rules', icon: 'scales' as const, onClick: ruled.open },
  ].filter((b) => !!b);
  return (
    <>
      {buttons.length > 0 && (
        <div className={`players-place__pair${buttons.length === 1 ? ' players-place__pair--one' : ' players-place__pair--group'}`}>
          {buttons.length > 1 ? (
            <ButtonGroup>
              {buttons.map((b) => (
                <StackedButton key={b.label} icon={b.icon} label={b.label} aria-haspopup="dialog" onClick={b.onClick} />
              ))}
            </ButtonGroup>
          ) : (
            buttons.map((b) => <StackedButton key={b.label} icon={b.icon} label={b.label} aria-haspopup="dialog" onClick={b.onClick} />)
          )}
        </div>
      )}
      {known.sheets}
      {ruled.sheets}
    </>
  );
}

/** Knowledge with nothing shared (sl-11; 81-6 A). */
export const NO_KNOWLEDGE_WORDS = 'Nothing shared with you here yet. The GM shares what you learn.';

/**
 * Knowledge (p4s-2; under the place's name since sf-10; "What everyone knows" until sl-11): `open` is the button's tap,
 * always there. Nothing shared opens the standard pop-up with one line, body text (81-6 A); one section opens its
 * words at once; several open their list in the Wide pop-up (81-6 B), a row each (the open book, its heading, "Shared,
 * turn N."), as the Rules list does, each row opening that section's words over it. The sheet's title is the place, "Knowledge" over it.
 */
function usePlayersKnowledge({ knowledge, turns, over }: { knowledge: readonly SharedKnowledge[]; turns: TurnClock | null; over: string }): { open: () => void; sheets: ReactNode } {
  const [list, setList] = useState(false);
  const [section, setSection] = useState<SharedKnowledge | null>(null);
  const open = () => (knowledge.length === 1 ? setSection(knowledge[0]!) : setList(true));
  const sheets = (
    <>
      {list && (
        // Nothing shared (81-6 A) is the standard pop-up, its one line body text in ink; a list (81-6 B) the Wide one.
        <Dialog wide={knowledge.length > 0} label={over || 'Knowledge'} over={over ? 'Knowledge' : undefined} onClose={() => setList(false)}>
          {knowledge.length === 0 ? (
            <p>{NO_KNOWLEDGE_WORDS}</p>
          ) : (
            <div className="players-area__rows">
              {knowledge.map((shared) => {
                const line = sharedLine(shared.sharedClock, turns);
                const title = shared.section.heading || 'Knowledge';
                return <OpenCard key={shared.id} icon="open-book" title={title} summary={line} label={`${title}: ${line}`} onOpen={() => setSection(shared)} />;
              })}
            </div>
          )}
        </Dialog>
      )}
      {section && <SharedSectionSheet shared={section} onClose={() => setSection(null)} />}
    </>
  );
  return { open, sheets };
}

/** A shared section opened (p4s-2): the standard sheet titled with its heading, its full words, nothing else. */
function SharedSectionSheet({ shared, onClose }: { shared: SharedKnowledge; onClose: () => void }) {
  return (
    <Dialog wide label={shared.section.heading || 'Knowledge'} over={shared.placeName || undefined} onClose={onClose}>
      <SectionWords section={shared.section} />
    </Dialog>
  );
}

/**
 * A known Location opened (p4s-4): the standard sheet titled with its numbered name, holding its shown pieces in the
 * card's book format, nothing else. Its pieces are read when it opens (known_places_campaign: only what the group was
 * shown, on any visit), and again with the log.
 */
export function KnownLocationSheet({ db, campaignId, place, onClose, asPlayer }: { db: Db; campaignId: string; place: KnownPlace; onClose: () => void; asPlayer?: string }) {
  const logVersion = useLogVersion();
  const [read, setRead] = useState<{ pieces: ShownPiece[] } | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    void loadShownPlaces(db, campaignId, asPlayer).then((found) => {
      if (!live) return;
      if (!found) return setRead((was) => (was && was !== 'failed' ? was : 'failed'));
      const pieces = [...found.current, ...found.earlier].filter((p) => p.placeId === place.placeId).flatMap((p) => p.pieces.map((piece) => ({ id: piece.id, kind: piece.kind, text: piece.text, lead: piece.lead ?? '' })));
      setRead({ pieces });
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, place.placeId, logVersion, asPlayer]);
  return (
    <Dialog wide label={numbered(place)} onClose={onClose}>
      {read === null && <p className="auth__meta">Opening…</p>}
      {read === 'failed' && <p className="auth__meta">Couldn't open what you know of this place. Close this and try again.</p>}
      {read && read !== 'failed' && (read.pieces.length > 0 ? <ShownPiecesText pieces={read.pieces} /> : <p className="auth__meta">Nothing of it is shown to you now.</p>)}
    </Dialog>
  );
}

/**
 * The right column's card (PL1b; p4s-1, p4s-4): the Area's name and the other known Locations (Knowledge
 * and Rules stand on the Location's card since sf-10). `group` names whose card it is ("Group 2"), where a player has
 * one for each of their groups.
 */
export function PlayersAreaCard({
  db,
  campaignId,
  card,
  group = null,
  asPlayer,
}: {
  db: Db;
  campaignId: string;
  card: PlayersPlaceCard;
  group?: string | null;
  /** The GM's view as the player (C15f): whose reading a known Location opens with. */
  asPlayer?: string;
}) {
  const [location, setLocation] = useState<KnownPlace | null>(null);
  const label = card.area ?? 'This place';
  // The sheet stands outside the card, so it stays open while what opened it leaves the read (rp-8).
  const sheets = location && <KnownLocationSheet db={db} campaignId={campaignId} place={location} onClose={() => setLocation(null)} asPlayer={asPlayer} />;
  if (!areaCardShows(card)) return sheets;
  return (
    <>
      <PlayersTile className="players-area__tile">
        <section className="players-page__card players-area" aria-label={group ? `${group}: ${label}` : label}>
          {group && <p className="players-page__over">{group}</p>}
          {card.area && <h3 className="players-page__heading">{card.area}</h3>}
          {card.known.length > 0 && (
            <RowList label={card.area ? `Other places of ${card.area}` : 'Other places you know here'} dotted>
              {card.known.map((place) => (
                <ListRow key={place.placeId} title={numbered(place)} sub={place.line || undefined} onOpen={() => setLocation(place)} />
              ))}
            </RowList>
          )}
        </section>
      </PlayersTile>
      {sheets}
    </>
  );
}

/** A player's cards and shared knowledge. */
type CardsRead = { cards: ReadonlyMap<number, PlayersPlaceCard>; knowledge: readonly SharedKnowledge[] };
/** None: before the first read, and on a screen emptied by a refusal. */
const NO_CARDS: CardsRead = Object.freeze({ cards: new Map<number, PlayersPlaceCard>(), knowledge: Object.freeze([]) as readonly SharedKnowledge[] });

/**
 * A player's cards and shared knowledge; a failed read keeps the last good one (as the rules do, review of #726), so a
 * network blip never empties the card. Nothing for the GM. With `storeUser` (a player's own Scene, perf P2) they come
 * from the campaign store, read again on the campaign's tick; a refused read empties them. Without it (the GM's view as
 * the player, `asPlayer`, ⚑ 17) they are read here, again with every log line or group signal.
 */
export function usePlayersPlaceCards(db: Db, campaignId: string, player: boolean, asPlayer?: string, storeUser: string | null = null): CardsRead {
  const scene = usePlayersScene(db, player ? storeUser : null, campaignId);
  const own = useCardsRead(db, campaignId, player && storeUser === null, asPlayer);
  const stored = scene.value;
  const fromStore = useMemo(() => (stored ? { cards: stored.cards, knowledge: stored.knowledge } : NO_CARDS), [stored]);
  return storeUser === null ? own : fromStore;
}

/** The cards and knowledge read on their own, now and again with every log line or group signal. */
function useCardsRead(db: Db, campaignId: string, player: boolean, asPlayer?: string): CardsRead {
  const logVersion = useLogVersion();
  const [read, setRead] = useState<{ cards: ReadonlyMap<number, PlayersPlaceCard>; knowledge: readonly SharedKnowledge[] }>({ cards: new Map(), knowledge: [] });
  useEffect(() => {
    if (!player) return;
    let live = true;
    void Promise.all([loadPlayersPlaceCards(db, campaignId, asPlayer), loadPlayersKnowledge(db, campaignId, asPlayer)]).then(([cards, knowledge]) => {
      if (!live) return;
      setRead((was) => ({ cards: cards ?? was.cards, knowledge: knowledge ?? was.knowledge }));
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, player, logVersion, asPlayer]);
  return read;
}
