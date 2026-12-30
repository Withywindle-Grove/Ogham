// The new Player tab's map tile (#1833; 99-P1, U1, Q2): the Scene's own tile for the player's group, its tap the Scene.
// What it shows is the Scene's rule (PartyGroups.tsx): on an expedition, the dungeon level the group stands on, else the
// map last shared with the group; none shared, no tile. The maps come from the campaign store, the dungeon by its read.
import { groupOf } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import type { PlayersMap } from '../../modules/expedition/placeMap.ts';
import type { PlayersDungeon } from '../../modules/expedition/playersMap.ts';
import type { PlayersScene } from '../../modules/expedition/sceneForPlayers.ts';
import { PlayersMapCard } from '../PlaceMap.tsx';
import { PlayersDungeonCard, usePlayersDungeons } from '../PlayersDungeonMap.tsx';

/** `scene`: the players' Scene in the store, null until its first answer, and where the page does not read it (the GM's view). */
export type MapData = { db: Db; campaignId: string; characterId: string; scene: PlayersScene | null };

export type ShownMap = { group: number } & ({ kind: 'dungeon'; dungeon: PlayersDungeon } | { kind: 'map'; map: PlayersMap });

/** The map the page shows; null for none. */
export function usePageMap({ db, campaignId, characterId, scene }: MapData): ShownMap | null {
  const time = scene?.time ?? null;
  const away = !!time?.scene.expedition;
  const placesKey = scene ? [...scene.places.values()].map((p) => `${p.group}:${p.placeId ?? p.name}`).join('|') : null;
  const dungeons = usePlayersDungeons(db, campaignId, away, placesKey);
  if (!scene || !time || !away) return null;
  const group = groupOf(time.members, characterId);
  const dungeon = dungeons?.get(group);
  if (dungeon) return { group, kind: 'dungeon', dungeon };
  const map = scene.maps.get(group);
  return map ? { group, kind: 'map', map } : null;
}

export function PlayerPageMap({ db, campaignId, shown, onOpenScene }: Pick<MapData, 'db' | 'campaignId'> & { shown: ShownMap; onOpenScene: () => void }) {
  return (
    <div className="player-page__map">
      {shown.kind === 'dungeon' ? (
        <PlayersDungeonCard db={db} campaignId={campaignId} dungeon={shown.dungeon} group={shown.group} label="The map" onOpenScene={onOpenScene} />
      ) : (
        <PlayersMapCard db={db} campaignId={campaignId} map={shown.map} label="The map" onOpenScene={onOpenScene} />
      )}
    </div>
  );
}
