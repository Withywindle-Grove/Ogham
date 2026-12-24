// The players' line on the dungeon map for the layout checks (`?playersMap=line|asked`, tests/layout/playersMapLine.spec.ts;
// #1794, SB23; 97-P32 to P34, 97-Q15, 97-Q16), on the layout page's invented Gull Tower (bigMapLayout.tsx). The app's own
// card, map and suggestions round it, and the caller's tile over it as the Scene's notices draw it.
//   line   Bryn's player looks, and Tam is the caller; the spec drags
//   asked  Tam's player looks, and Bryn has drawn a line of 80 ft where a turn takes 60
import type { ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlayersDungeon } from '../modules/expedition/playersMap.ts';
import type { FakeWorld } from './fakeDb.ts';
import '../app/PlayersNotices.css';

export const LINE_STATES = ['line', 'asked'] as const;
const PEOPLE = [
  { id: 'gull-bryn', name: 'Bryn', initials: 'B', portraitAssetId: null, ownerUserId: 'gull-player' },
  { id: 'gull-tam', name: 'Tam', initials: 'T', portraitAssetId: null, ownerUserId: 'gull-caller' },
];

/** Tam and their player, whom the campaign has as its caller; Bryn stands on the level already. The group came through the
 *  gate hall's open door. */
export function seedCaller(world: FakeWorld, campaign: string) {
  const looks = [{ door: 1, open: true }, { door: 5, open: false }];
  world.tables.group_sights.push({ id: 'gull-sight', campaign_id: campaign, group_number: 1, grid_id: 'grid-gull-ground', looks, rooms: [], undone: false, version: 1, created_by: 'gull-player', created_at: '2026-12-17T10:02:00.000Z' });
  world.tables.members.push({ campaign_id: campaign, user_id: 'gull-caller', base_role: 'player' });
  world.tables.actors.push({ id: 'gull-tam', campaign_id: campaign, name: 'Tam', kind: 'pc', owner_type: 'user', owner_user_id: 'gull-caller', approval: 'approved', status: 'active' });
  const row = world.tables.campaigns.find((c) => c.id === campaign)!;
  row.settings = { ...(row.settings as object), caller: 'gull-tam' };
}

/** The players' card with the suggestions round it, as the Scene has it. The person who looks is signed in. */
export async function drawPlayersLine(world: FakeWorld, campaign: string, state: string, db: Db, dungeon: PlayersDungeon): Promise<ReactNode> {
  const { PlayersDungeonCard } = await import('../app/PlayersDungeonMap.tsx');
  const { PlayersSuggestions } = await import('../app/PlayersSuggestions.tsx');
  const { SuggestionTiles } = await import('../app/PlayersSuggestionTile.tsx');
  const { ToastHost } = await import('../ui/ToastHost.tsx');
  const [bryn, tam] = [PEOPLE[0]!, PEOPLE[1]!];
  if (state === 'asked') {
    const path = [[12, 8], [13, 8], [14, 8], [14, 7], [14, 6], [14, 5], [14, 4], [14, 3]];
    world.tables.scene_suggestions.push({ id: 'gull-asked', campaign_id: campaign, player_user_id: bryn.ownerUserId, actor_id: bryn.id, group_number: 1, kind: 'travel', rest_length: null, wait_for: null, route_id: null, way_by: null, grid_id: 'grid-gull-ground', path, doors: [], feet: 80, to_gm: false, passed_by: null, passed_at: null, ended_at: null, ended_by: null, undone: false, version: 1, created_at: '2026-12-17T10:02:00.000Z' });
  }
  const me = state === 'asked' ? tam : bryn;
  world.signInAs(me.ownerUserId);
  const user = { id: me.ownerUserId, roles: { [campaign]: 'player' } } as unknown as CurrentUser;
  return (
    <ToastHost>
      <PlayersSuggestions
        db={db}
        user={user}
        campaignId={campaign}
        group={1}
        people={PEOPLE}
        caller={tam}
        suggestsAs={me}
        read={{ ways: [], failed: false, retry: () => undefined }}
        mode="dungeon"
        units={{ turn: 600 }}
        now={0}
        sun={null}
        rests={() => []}
        mapGrids={dungeon.levels.map((l) => l.level.gridId)}
      >
        <div className="book-faces players-notices">
          <SuggestionTiles onGone={() => undefined} />
        </div>
        <PlayersDungeonCard db={db} campaignId={campaign} dungeon={dungeon} group={1} label="The map" turn={{ unit: 'ft', distance: async () => 60 }} />
      </PlayersSuggestions>
    </ToastHost>
  );
}
