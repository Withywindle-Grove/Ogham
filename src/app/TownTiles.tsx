// Parts of a town's page (GmTownPage.tsx; #2246; PlayersTownPage.tsx; #2248; docs/specs/town.md, TWN3): the action tiles Shops and Services,
// the grey blocks while it is read, and the full tile of the town's watch, a rule of the whole town (twn-7; r32).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import { couldNotRead, loadStatBlockName, type CouldNotRead } from '../modules/expedition/placePlay.ts';
import { TOWN_LISTS, type TownListKind } from '../modules/expedition/townLists.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { Icon } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import type { PlaceBookProps } from './PlaceBook.tsx';
import type { PlaceReads } from './placeBookHere.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { PlaceWatchBox } from './PlaceFacts.tsx';
import type { useCardLines } from './placeLinesAtHand.ts';
import type { TownOffers } from './townOffers.ts';

/** Shops and Services: with nothing in them (twn-18), as the GM and as a player read it. */
export const TOWN_LIST_WORDS = {
  shops: { word: 'Shops', icon: 'barrel', none: 'This town has no shops.', unknown: 'You know of no shops here.' },
  services: { word: 'Services', icon: 'sewing-needle', none: 'This town has no services.', unknown: 'You know of no services here.' },
} as const;

/**
 * Shops and Services, filled in the accent (twn-6; not counted as the page's one accent button). With nothing in one it
 * looks unavailable and its tap says so. `offers`: null while the packs are read, when neither is said to be empty.
 * `player`: `offers` is what this player was sent; one with nothing says the same words whether the town has none or the
 * GM hides them (L5). `onOpen`: a tap on one that has something (TownTrade.tsx).
 */
export function TownListTiles({ offers, player = false, explain, onOpen }: { offers: TownOffers | null; player?: boolean; onOpen: (which: TownListKind) => void; explain: (title: string, why: string, button: Element) => void }) {
  return (
    <RaisedTiles columns={2} label="In town">
      {TOWN_LISTS.map((which) => {
        const { word, icon, none, unknown } = TOWN_LIST_WORDS[which];
        const has = offers === null || offers[which];
        return <RaisedTile key={which} look={has ? 'accent' : 'quiet'} unavailable={!has} icon={<Icon name={icon} size={56} />} word={word} onClick={(event) => (has ? onOpen(which) : explain(player ? unknown : none, '', event.currentTarget))} />;
      })}
    </RaisedTiles>
  );
}

export const TOWN_UNREAD = 'Couldn’t read this place. Check your connection and try again.';
/** A place whose words got no answer (M117). */
export const TownUnread = ({ onRetry }: { onRetry: () => void }) => (
  <div className="town-page__unread" role="alert">
    <p>{TOWN_UNREAD}</p>
    <button type="button" className="button-secondary" onClick={onRetry}>
      Try again
    </button>
  </div>
);

/** Two grey blocks in the room of two tiles, or one across (`wide`), while the page is read (M115). The card's own grey lines say it aloud. */
export const GreyTiles = ({ wide = false }: { wide?: boolean }) => (
  <div className="town-page__waiting" aria-hidden="true">
    <span className="skeleton__row" />
    {!wide && <span className="skeleton__row" />}
  </div>
);

const WATCH_UNREAD = 'Couldn’t load the watch’s stat block.';

/** The watch's tile, for `PlaceBook`'s `tiles.more`: none for a place with no watch (`data` null: not a town's own page). */
export function useWatchTile(db: Db, data: Record<string, unknown> | null, packId: string, cardLines: ReturnType<typeof useCardLines>, { tries, retry }: Pick<PlaceReads, 'tries' | 'retry'>): NonNullable<NonNullable<PlaceBookProps['tiles']>['more']> {
  const watch = data ? readPlaceFacts(data).watch : null;
  const id = watch?.statBlockId ?? '';
  const key = id ? `${packId}:${id}#${tries}` : '';
  const [read, setRead] = useState<{ key: string; name: string | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    // A read that throws reads as one that failed.
    void loadStatBlockName(db, packId, id).then(
      (name) => live && setRead({ key, name }),
      () => live && setRead({ key, name: { kind: 'couldNotRead' } }),
    );
    return () => {
      live = false;
    };
  }, [db, key, packId, id]);
  if (!watch) return [];
  const name = read?.key === key ? read.name : '';
  const links = cardLines ? (link: LinkMark) => cardLines.linkDetail(link, packId || null) : undefined;
  const words = (
    <div className="town-page__watch">
      <PlaceWatchBox watch={watch} fightsAs={couldNotRead(name) ? '' : name} links={links} />
      {couldNotRead(name) && <PictureFailed words={WATCH_UNREAD} onRetry={retry} />}
    </div>
  );
  return [{ kind: 'rule', key: 'watch', title: 'The watch', words }];
}
