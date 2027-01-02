// Start expedition from a town for the layout checks (#2254, #2255; tests/layout/townStart.spec.ts). Invented names only.
// The GM's is the real page, layoutTownPage.ts's lake town after the expedition ended, with more of the land round it:
//   ?as=gm&townPage=town&between=1&townStart=gm
//   &land=long|many    long names; 60 more places in the town's Region;
//   &goes=many         fourteen more characters, so the circles take more than one line;
//   &visited=1|asked   two places that the campaign has, one typed by name; `asked`: Wren suggests the first;
//   &places=wait|fail  the packs' places never come, or fail until `window.__placesRead = true`.
// The player's is drawn alone, until the map opens it (#2250): the same address with &townStart=player and
//   &visited=none|long|many, &read=wait|fail (until `window.__placesRead = true`).
import { useState } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { TownSuggestPlace } from '../app/TownSuggestPlace.tsx';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';

const PACK = 'pack-lake';
const LONG = 'The Seventh Lantern Causeway and the Drowned Toll House Beyond the Leaning Light';
const read = window as unknown as { __placesRead?: boolean };
const never = () => new Promise(() => undefined);
const noAnswer = () => Promise.resolve({ data: null, error: { message: 'no answer' } });

/** The land round the lake town: a road, a dungeon that the pack marks, another settlement and a second Region. */
function landOf(land: string | null) {
  const long = land === 'long';
  return [
    { id: 'lake-causeway', name: long ? LONG : 'The Old Causeway', type: 'area', parentId: 'lake-shore' },
    { id: 'lake-toll', name: 'The Toll House', key: '1', type: 'location', parentId: 'lake-causeway' },
    { id: 'lake-span', name: 'The Broken Span', key: long ? '999' : '2', type: 'location', parentId: 'lake-causeway' },
    { id: 'lake-crypt', name: 'The Bell Crypt', type: 'location', parentId: 'lake-shore', exploration: 'dungeon' },
    { id: 'lake-hamlet', name: 'Perch Landing', type: 'area', parentId: 'lake-shore', settlement: { size: 'hamlet' } },
    { id: 'fell', name: 'The Heather Fells', type: 'region' },
    { id: 'fell-ring', name: 'The Leaning Ring', type: 'location', parentId: 'fell' },
    ...(land === 'many' ? Array.from({ length: 60 }, (_, i) => ({ id: `lake-isle-${i}`, name: `Reed isle ${i + 1}`, type: 'location', parentId: 'lake-shore' })) : []),
  ];
}

/** Adds the land (before the town's page moves the party there), and what the address asks of the reads. */
export function addTownStart(world: FakeWorld, { campaign, gm }: { campaign: string; gm: string }, query: URLSearchParams): void {
  for (const place of landOf(query.get('land'))) world.tables.library_entries.push({ id: `entry-${place.id}`, pack_id: PACK, kind: 'location', pack_entry_id: place.id, name: place.name, data: place });
  if (query.get('goes') === 'many') for (let i = 1; i <= 14; i += 1) world.addCharacter(campaign, `${['Bram', 'Cole', 'Dell', 'Fenn', 'Gale', 'Hobb', 'Isk'][i % 7]} ${i}`, { ownerId: gm });
}

/** &visited=1 on the GM's page: two places more that the campaign has, one of the pack and one typed by name. The party was at the first, and `suggests`, a player's character, asks to go there. */
export async function addVisited(world: FakeWorld, { campaign, gm, sam, wren }: { campaign: string; gm: string; sam: string; wren: string }, suggests: boolean): Promise<void> {
  const town = world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === 'lake-town' && !p.undone)!;
  const visit = world.tables.group_places.find((v) => v.place_id === town.id && !v.undone)!;
  const was = (hour: number) => `2026-10-01T0${hour}:00:00Z`;
  world.tables.places.push(
    { ...town, id: 'visited-toll', name: 'The Toll House', pack_entry_id: 'lake-toll', settlement: null, updated_at: was(2) },
    { ...town, id: 'visited-weir', name: 'The Weir of the Last Ferryman', pack_id: null, pack_entry_id: null, settlement: null, updated_at: was(1) },
  );
  world.tables.group_places.unshift({ ...visit, id: 'visit-toll', place_id: 'visited-toll', moved_on: true, created_at: was(2) });
  if (!suggests) return;
  world.signInAs(sam);
  const { error } = (await world.db.rpc('send_scene_suggestion' as never, { actor: wren, what: { kind: 'travel', place: 'visited-toll' } } as never)) as unknown as { error: { message: string } | null };
  if (error) throw new Error(error.message);
  world.signInAs(gm);
}

/** The start's own read of the campaign's places waits, or fails; the page behind it reads as ever. */
export function holdPlaces(world: FakeWorld, how: string | null): void {
  if (how !== 'wait' && how !== 'fail') return;
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const answer = how === 'wait' ? never() : noAnswer();
  const held: unknown = new Proxy({}, { get: (_, key) => (key === 'then' ? answer.then.bind(answer) : () => held) });
  Object.assign(world.db, { from: (table: string) => (table === 'exploration_choices' && !read.__placesRead ? held : from(table)) });
}

type Above = { at: number; name: string; kind: string };
function visitedRows(how: string | null, townId: string) {
  if (how === 'none') return [];
  const shore: Above = { at: 1, name: 'The Pale Shore', kind: 'region' };
  const causeway: Above = { at: 2, name: how === 'long' ? LONG : 'The Old Causeway', kind: 'area' };
  const row = (at: number, place_id: string, place_name: string, kind: string, above: Above[]) => ({ group_number: 1, at, place_id, place_name, kind, above });
  return [
    row(3, townId, 'Sallowmere', 'area', [shore]),
    row(4, 'seen-bell', 'The Drowned Bell', 'location', [shore, { at: 3, name: 'Sallowmere', kind: 'area' }]),
    row(5, 'seen-toll', 'The Toll House', 'location', [shore, causeway]),
    row(6, 'seen-light', 'The Leaning Light', 'location', [shore]),
    row(7, 'seen-ring', 'The Leaning Ring', 'location', [{ at: 8, name: 'The Heather Fells', kind: 'region' }]),
    ...(how === 'many' ? Array.from({ length: 60 }, (_, i) => row(20 + i, `seen-${i}`, `Reed isle ${i + 1}`, 'location', [shore])) : []),
  ];
}

export interface TownSuggestSceneProps {
  campaignId: string;
  townId: string;
  wren: string;
  sam: string;
}

/** What the player's own read answers, by the address. The read itself is checked in townSuggest.scenario.ts. */
export function townSuggestScene(world: FakeWorld, { campaign, sam, wren }: { campaign: string; sam: string; wren: string }, query: URLSearchParams): TownSuggestSceneProps {
  const townId = String(world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === 'lake-town' && !p.undone)!.id);
  world.signInAs(sam);
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      if (name !== 'places_to_suggest') return rpc(name, args);
      if (query.get('read') === 'wait') return never();
      if (query.get('read') === 'fail' && !read.__placesRead) return noAnswer();
      return Promise.resolve({ data: visitedRows(query.get('visited'), townId), error: null });
    },
  });
  return { campaignId: campaign, townId, wren, sam };
}

export function TownSuggestScene({ db, campaignId, townId, wren, sam }: TownSuggestSceneProps & { db: Db }) {
  const [open, setOpen] = useState(true);
  const user = { id: sam, roles: { [campaignId]: 'player' } } as CurrentUser;
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <ScenePopUpScope.Provider value>
            <BookFaces>
              <main>
                <h1>Sallowmere</h1>
                <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
                  Suggest a place
                </button>
                {open && (
                  <TownSuggestPlace
                    db={db}
                    user={user}
                    campaignId={campaignId}
                    character={{ id: wren, campaignId, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false }}
                    group={1}
                    townId={townId}
                    onClose={() => setOpen(false)}
                  />
                )}
              </main>
            </BookFaces>
          </ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
