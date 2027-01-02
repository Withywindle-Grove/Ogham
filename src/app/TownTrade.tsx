// The way in to what a town sells, at the action tiles' place on its page (#2256; docs/specs/town.md, TWN3 and TWN7), for
// the GM (GmTownPage.tsx) and a player (PlayersTownPage.tsx). On the town's own page: Shops and Services, each with its
// list. On the page of a place that offers something: a tile for it. A row or a tile opens the pop-up that townCounters.tsx
// names for its kind.
// Move on in a row takes the characters whose circles are picked, else all: the reader's own, and for the GM everybody.
import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlaceOffer } from '../modules/expedition/townFields.ts';
import { keyedName, type PackPlace } from '../modules/expedition/placeTree.ts';
import { playersLists, TOWN_LISTS, withLifestyle, type CommonOne, type CounterKind, type TownListKind, type TownListRow, type TownLists } from '../modules/expedition/townLists.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import type { TownName } from '../modules/expedition/townNames.ts';
import type { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Icon } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { GMS_COUNTERS, OFFER_TILES, PLAYERS_COUNTERS, type GmsCounterAt, type PlayersCounterAt } from './townCounters.tsx';
import { TownList } from './TownList.tsx';
import { alreadyThere, TOGETHER, useTownMover, type TownCircles, type TownPerson } from './TownMap.tsx';
import { offersAt, townLists } from './townOffers.ts';
import { goersOf, useTownPicks } from './townPicks.ts';
import { GreyTiles, TOWN_LIST_WORDS, TownListTiles, TownUnread } from './TownTiles.tsx';
import type { useGmTownMap } from './useGmTownMap.tsx';
import { useGroupSpot } from './useGroupSpot.ts';

type Explain = ReturnType<typeof useBlockedSheet>['explain'];

/** The place whose page is open, and what it offers. */
export interface PlaceThatSells {
  key: string;
  name: string;
  offers: readonly PlaceOffer[];
}
interface Opened {
  kind: CounterKind;
  key: string;
  name: string;
}

interface TownTradeProps {
  /** Null: not read yet. */
  lists: TownLists | null;
  /** The read got no answer: reads again. */
  unread: (() => void) | null;
  /** Null: the town's own page. */
  at: PlaceThatSells | null;
  player?: boolean;
  /** The kinds that have a pop-up. */
  opens: Partial<Record<CounterKind, unknown>>;
  counter: (opened: Opened, onClose: () => void) => ReactNode;
  /** Before a pop-up opens: false stops it. */
  ready?: (button: Element, kind: CounterKind) => Promise<boolean>;
  circles: TownCircles;
  eyeOf?: (row: TownListRow) => ReactNode;
  note?: ReactNode;
  moving: boolean;
  /** Whether they went. */
  onMove: (row: TownListRow, button: Element) => Promise<boolean>;
  onList?: (open: boolean) => void;
  explain: Explain;
}

function TownTrade({ lists, unread, at, player = false, opens, counter, ready, circles, eyeOf, note, moving, onMove, onList, explain }: TownTradeProps) {
  const [list, setList] = useState<TownListKind | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const drawn = (which: TownListKind) => lists && lists[which].filter((row) => !row.common || opens[row.common.counter]);
  const open = async (next: Opened, button: Element) => {
    if (ready && !(await ready(button, next.kind))) return;
    setList(null);
    setOpened(next);
  };
  const offers = (at?.offers ?? []).filter((offer) => opens[offer]);
  return (
    <>
      {!at ? (
        // A player's tiles tell what they know, so they wait for it.
        player && !lists && !unread ? <GreyTiles /> : <TownListTiles player={player} offers={lists && { shops: lists.shops.length > 0, services: lists.services.length > 0 }} explain={explain} onOpen={setList} />
      ) : (
        offers.length > 0 && (
          <RaisedTiles columns={offers.length > 2 ? 3 : 2} label="Here">
            {offers.map((offer) => (
              <RaisedTile
                key={offer}
                look="accent"
                wide={offers.length === 1}
                icon={<Icon name={OFFER_TILES[offer].icon} size={56} />}
                word={OFFER_TILES[offer].word}
                onClick={(event) => void open({ kind: offer, key: at.key, name: at.name }, event.currentTarget)}
              />
            ))}
          </RaisedTiles>
        )
      )}
      {TOWN_LISTS.map(
        (which) =>
          list === which && (
            <TownList
              key={which}
              which={which}
              rows={drawn(which)}
              none={TOWN_LIST_WORDS[which][player ? 'unknown' : 'none']}
              unread={unread}
              circles={circles}
              eyeOf={eyeOf}
              note={note}
              moving={moving}
              onMove={(row, button) => void onMove(row, button).then((went) => went && setList(null))}
              onCommon={(row, button) => row.common && void open({ kind: row.common.counter, key: row.key, name: row.name }, button)}
              onOpen={onList}
              onClose={() => setList(null)}
            />
          ),
      )}
      {opened && counter(opened, () => setOpened(null))}
    </>
  );
}

export interface PlayersTownTradeProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town's place in the campaign; null on an expedition, where the party moves as one. */
  townId: string | null;
  /** On an expedition with the party at a place of the town: its name, as this player was sent it. */
  stands: string | null;
  /** They read the town's own page from a place in it: its two lists, in place of what their own place offers. */
  townPage?: boolean;
  /** The names this player was sent; null: not read yet. */
  names: readonly TownName[] | null;
  unread: (() => void) | null;
  /** What the setting says about towns. */
  rules: TownRules | null;
  /** The setting has ways of living, and players pay by them (#2275): the row Lifestyle in Services. */
  lifestyle: boolean;
  people: readonly TownPerson[];
  /** Whose page this is, also in the GM's view as the player. */
  reader: string;
  asPlayer?: string | undefined;
  /** The reader's character whose page it is. */
  character: PlayersCounterAt['character'];
  explain: Explain;
}

export function PlayersTownTrade({ db, user, campaignId, townId, stands, townPage = false, names, unread, rules, lifestyle, people, reader, asPlayer, character, explain }: PlayersTownTradeProps) {
  const picks = useTownPicks(reader, campaignId, townId ?? '');
  const mover = useTownMover({ db, user, campaignId, picks, explain });
  const isOwn = (person: TownPerson) => person.ownerUserId === reader;
  const own = people.filter(isOwn);
  const at = people.find((person) => person.id === character.id)?.at ?? null;
  const here = at === null ? undefined : names?.find((name) => name.key === at);
  // On an expedition nobody has a place of their own: the group's is theirs.
  const group = useGroupSpot(db, { campaignId, who: character.id, place: stands, names, asPlayer });
  const move = async (row: TownListRow, button: Element) => {
    const goers = goersOf(own, picks.picked);
    if (townId === null) explain(TOGETHER.title, TOGETHER.why, button);
    else if (goers.every((person) => person.at === row.key)) explain(alreadyThere(goers), '', button);
    else return mover.move(goers, row.key, button);
    return false;
  };
  if (!townPage && group.failed) return <TownUnread onRetry={group.again} />;
  if (!townPage && group.spot === undefined) return <GreyTiles />;
  return (
    <TownTrade
      player
      lists={names && withLifestyle(playersLists(names, rules), lifestyle)}
      unread={unread}
      at={townPage ? null : at === null ? (group.spot ?? null) : { key: at, name: here?.name ?? '', offers: [...(here?.shop ? (['shop'] as const) : []), ...(here?.service ? (['service'] as const) : []), ...(here?.lodging ? (['lodging'] as const) : [])] }}
      opens={PLAYERS_COUNTERS}
      counter={({ kind, key, name }, onClose) => PLAYERS_COUNTERS[kind]?.({ db, user, campaign: { id: campaignId, name: '' }, townId: townId ?? '', key, name, character, asPlayer, onClose })}
      circles={{ db, campaignId, people, picks, mayPick: (person) => own.length > 1 && isOwn(person), isOwn }}
      moving={mover.moving}
      onMove={move}
      explain={explain}
    />
  );
}

export interface GmTownTradeProps {
  db: Db;
  user: CurrentUser;
  campaign: { id: string; name: string };
  /** The campaign's entries at hand, and the places of its packs; null: not read yet. */
  read: AtHandRead | null;
  packPlaces: readonly PackPlace[] | null;
  /** Null: a town made by hand. */
  town: PackPlace | null;
  common: readonly CommonOne[];
  /** The setting has ways of living, whether players pay by them or not: the row Lifestyle in Services. */
  lifestyle: boolean;
  /** The place whose page is open, and its row in the campaign; null: the town's own page. */
  at: PackPlace | null;
  placeId: string | null;
  unread: (() => void) | null;
  parts: ReturnType<typeof useGmTownMap>['trade'];
  /** Makes the open place in the campaign. */
  makePlace: GmsCounterAt['makePlace'];
  explain: Explain;
}

export function GmTownTrade({ db, user, campaign, read, packPlaces, town, common, lifestyle, at, placeId, makePlace, unread, parts, explain }: GmTownTradeProps) {
  // The town's row in the campaign, made at the first pop-up when there is none yet.
  const [townId, setTownId] = useState('');
  return (
    <TownTrade
      lists={read && packPlaces && withLifestyle(townLists(read, packPlaces, town, common), lifestyle)}
      unread={unread}
      at={at && { key: `place:${at.entryId}`, name: keyedName(at.key, at.name), offers: read ? offersAt(read, at) : [] }}
      opens={GMS_COUNTERS}
      ready={async (button, kind) => {
        // The ways of living are the setting's: they need no town in the campaign.
        if (kind === 'lifestyle') return true;
        const made = await parts.madeTown(button);
        if (made) setTownId(made);
        return made !== null;
      }}
      counter={({ kind, key, name }, onClose) => GMS_COUNTERS[kind]?.({ db, user, campaign, townId, key, name, place: at && { id: placeId, packId: at.packId, entryId: at.entryId }, makePlace, onClose })}
      circles={parts.circles}
      eyeOf={(row) => row.common?.kind !== 'lifestyle' && parts.eyeOf(row)}
      note={parts.note}
      moving={parts.moving}
      onMove={(row, button) => parts.goTo(row.key, button)}
      onList={parts.onEyes}
      explain={explain}
    />
  );
}
