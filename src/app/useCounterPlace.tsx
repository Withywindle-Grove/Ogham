// What a counter's frame shows of where it is (#2264; docs/specs/town.md, TWN8 and TWN9; as the shop's pop-up, #2259): the
// place's number and name, its shown words and who else is there, from the player's own store. A service of the setting has
// no place, and a place where the character does not stand has no words here.
import { useMemo, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { playersBookOf } from '../modules/expedition/playersBook.ts';
import { PlayersBookRows } from '../ui/BookRows.tsx';
import { whoIsHere } from './shopRows.ts';
import { usePlayersScene } from './useCampaignStore.ts';

export interface CounterPlace {
  /** '' until it is read. */
  title: string;
  /** Who else is here; null where the character does not stand. */
  here: string | null;
  words: ReactNode;
}

export function useCounterPlace({ db, userId, campaignId, townId, placeKey, characterId }: { db: Db; userId: string; campaignId: string; townId: string; placeKey: string; characterId: string }): CounterPlace {
  const scene = usePlayersScene(db, userId, campaignId).value;
  const town = scene?.town;
  const name = town?.names?.get(townId)?.find((n) => n.key === placeKey);
  const stands = !!name && !name.common && town?.where?.get(characterId)?.at?.key === placeKey;
  const placeId = stands ? (town?.here.get(characterId)?.placeId ?? null) : null;
  const rows = placeId ? scene?.bookRows.find((place) => place.placeId === placeId)?.rows : undefined;
  const book = useMemo(() => playersBookOf(rows ?? []), [rows]);
  return {
    title: name ? `${name.mapNumber ? `${name.mapNumber}. ` : ''}${name.name}` : '',
    here: stands ? whoIsHere(town?.where ?? new Map(), townId, placeKey, scene?.shared?.characters ?? [], characterId) : null,
    words: rows?.length ? <PlayersBookRows card={book.card} rowClass={() => ''} spark={(at) => book.sparks.has(at)} /> : null,
  };
}
