// The rest of a player's character on their page of a town (#2273, #2274; docs/specs/town.md, TWN11, L9; mockups M126,
// approved 2026-12-27, M128 and M146): one tile over the card, until when they rest, or what their nights gave. The tiles
// themselves are TownRestTiles.tsx. Nothing to say, or not read yet: no tile, and nothing of it on another player's page.
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { useLogVersion, useVersionOf } from './campaignLog.tsx';
import { useLiveRead } from './liveRead.ts';
import { loadTownRest, RestingTile, WakingTile, type TownRestNow } from './TownRestTiles.tsx';

const asRead = (read: TownRestNow) => read;

/** `asPlayer`: the GM's view as that player. */
export function usePlayersTownRest({ db, user, campaignId, character, asPlayer }: { db: Db; user: CurrentUser; campaignId: string; character: Buyer; asPlayer?: string | undefined }): ReactNode {
  const { id: userId } = user;
  const load = useCallback(() => loadTownRest(db, { userId, campaignId, who: character.id, ...(asPlayer ? { player: asPlayer } : {}) }).catch(() => null), [db, userId, campaignId, character.id, asPlayer]);
  const { value, read } = useLiveRead({ load, hold: asRead, active: true, version: useVersionOf('rests') });
  if (value?.resting) return <RestingTile rest={value.resting} time={value.time} />;
  if (!value?.waking) return null;
  return (
    <>
      <ReadWithLog read={read} />
      <WakingTile db={db} user={user} campaignId={campaignId} character={character} waking={value.waking} time={value.time} onRefused={read} />
    </>
  );
}

/** While they wake, a hit point won or lost elsewhere changes the tile, so it is read with every line of the log. */
function ReadWithLog({ read }: { read: () => void }) {
  const version = useLogVersion();
  const seen = useRef(version);
  useEffect(() => {
    if (seen.current === version) return;
    seen.current = version;
    read();
  }, [version, read]);
  return null;
}
