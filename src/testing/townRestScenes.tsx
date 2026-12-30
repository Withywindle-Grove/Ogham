// The screens of a rest in a town, drawn alone for the layout checks (#2273, #2274; tests/layout/townRest.spec.ts) in the
// frame of the player's town page, until the town's pages mount them. What the database would send is made here, so each
// state is one address; the rules behind it are tested on the stand-in (src/app/townRestScreens.test.tsx). Invented names.
//   ?townRest=here&rest=sleep|none|on|long   Rest here: both choices, Sleep alone, no room, resting already, long words;
//   ?townRest=resting&end=hour               the resting tile, to a dawn or to another hour;
//   ?townRest=waking&heals=night|many|words|none   one night; nights and days of 99 and 999; words for dice; full hit points;
//        &spells                             a caster (with the harness's &new=player&magic=1&embers=arcane|divine);
//   ?townRest=gm&rests=sleep                 the GM's rows in Lodgings and food; with one who only sleeps;
//   &read=wait|fail                          the read never comes, or fails until Try again;
//   &refuse                                  the act is refused.
import { useState, type ReactNode } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { GmTownRests } from '../app/GmTownRests.tsx';
import { RestHere } from '../app/RestHere.tsx';
import { loadGmTownRests } from '../app/townRestRead.ts';
import { loadTownRest, RestingTile, WakingTile } from '../app/TownRestTiles.tsx';
import { useOpenRead } from '../app/useOpenRead.tsx';
import { useWide } from '../app/useWide.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { BookTable } from '../ui/BookTable.tsx';
import { Dialog, ScenePopUpScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import '../app/GmTownPage.css';
import '../app/PlayersPlaceCard.css';
import '../app/PlayersScenePage.css';
import '../app/PlayersTownPage.css';

const DAY = 86400;
const HOUR = 3600;
/** The dawn of a day of the clock, counted from 1. */
const dawn = (day: number) => (day - 1) * DAY + 6 * HOUR;
const TOWN = 'town-eelwick';
const WORDS = 'Lie still by the fire from one waking to the next, with hot food and no errands. It heals 1d3 hit points.';
const LONG = `${WORDS} Who gets up to fight, to climb, to swim or to carry loads through the marsh has not rested, and the day counts for nothing at all.`;

type Kind = 'here' | 'resting' | 'waking' | 'gm';
export interface TownRestSceneProps {
  db: Db;
  campaignId: string;
  kind: Kind;
  wren: string;
  sam: string;
  gm: string;
}

const night = (id: string, day: number, heal: number) => ({ id, what: 'night', at: dawn(day), heal });
const HEALS: Record<string, unknown[]> = {
  both: [night('n1', 16, 1), { id: 'd1', what: 'day', at: dawn(16), heal: '1d3', least: 1, most: 3 }],
  night: [night('n1', 16, 1)],
  many: [night('n1', 99, 99), night('n2', 999, 999), { id: 'd1', what: 'day', at: dawn(99), heal: '9d10 + 99', least: 108, most: 189 }, { id: 'd2', what: 'day', at: dawn(999), heal: '1d3', least: 1, most: 3 }],
  words: [night('n1', 16, 1), { id: 'd1', what: 'day', at: dawn(16), heal: 'one die of the class for each level' }],
  none: [],
};

/** Puts the answers of the page's address in place of the database's, and signs the reader in. */
export function townRestScene(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, query: URLSearchParams): Omit<TownRestSceneProps, 'db'> {
  const kind = (query.get('townRest') || 'here') as Kind;
  world.signInAs(kind === 'gm' ? people.gm : people.sam);
  const [rest, heals, read] = [query.get('rest'), query.get('heals') ?? 'both', query.get('read')];
  const mine = { id: 'rest-1', kind: 'day', began: dawn(14) + 6 * HOUR, ends: query.get('end') === 'hour' ? 15 * DAY + 10 * HOUR : dawn(16) };
  let resting = kind === 'resting' || rest === 'on';
  let waking: Record<string, unknown> | null = kind === 'waking' ? { hp: heals === 'none' ? 24 : heals === 'many' ? 0 : 18, max: heals === 'many' ? 999 : 24, heals: HEALS[heals], prepare: query.has('spells') } : null;
  const briar = world.addCharacter(people.campaign, 'Briar', { ownerId: people.jo, approval: 'approved' });
  let rests = [people.wren, briar].map((actor, i) => ({ ...mine, id: `rest-${i}`, actor_id: actor, town_id: TOWN, ...(i === 1 && query.get('rests') === 'sleep' ? { kind: 'sleep', ends: dawn(15) } : {}) }));
  const page = window as unknown as { __restReads?: boolean };
  const reads: Record<string, () => unknown> = {
    town_rest_for_players: () => ({ mine: resting ? mine : null, sleep: resting || rest === 'none' ? null : dawn(15), day: resting || rest === 'none' || rest === 'sleep' ? null : { ends: dawn(16), text: rest === 'long' ? LONG : WORDS } }),
    town_waking: () => waking,
    town_rests_for_gm: () => rests,
  };
  const acts: Record<string, (args: Record<string, unknown>) => void> = {
    rest_in_town: () => void (resting = true),
    heal_in_town: () => void (waking = waking?.prepare ? { ...waking, hp: 21, heals: [] } : null),
    prepare_in_town: () => void (waking = null),
    set_town_rest_end: ({ rest: id, ends }) => void (rests = rests.map((r) => (r.id === id ? { ...r, ends: Number(ends) } : r))),
    end_town_rest: ({ rest: id }) => void (rests = rests.filter((r) => r.id !== id)),
  };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      const [answer, act] = [reads[name], acts[name]];
      if (answer && read === 'wait') return new Promise(() => undefined);
      // `window.__restReads = true` lets the next read through.
      if (answer && read === 'fail' && !page.__restReads) return Promise.resolve({ data: null, error: { message: 'no answer' } });
      if (answer) return Promise.resolve({ data: answer(), error: null });
      if (!act) return rpc(name, args);
      if (query.has('refuse')) return Promise.resolve({ data: null, error: { code: 'GR427', message: 'That time is past. Nothing changed.' } });
      act(args as Record<string, unknown>);
      return Promise.resolve({ data: 'rest-1', error: null });
    },
  });
  return { campaignId: people.campaign, kind, wren: people.wren, sam: people.sam, gm: people.gm };
}

/** The areas of the player's town page (PlayersTownPage.tsx), with a plain card and the tiles that are drawn beside it. */
function Page({ notices = null, children }: { notices?: ReactNode; children?: ReactNode }) {
  const wide = useWide();
  return (
    <main className="time-strip" style={{ margin: 'var(--space-4)' }}>
      <BookFaces>
        <div className="town-page town-page--player">
          {!wide && notices && (
            <div className="town-page__area" data-area="notices">
              {notices}
            </div>
          )}
          <div className="town-page__area" data-area="top">
            <RaisedTiles columns={2} label="The town">
              <RaisedTile icon={<Icon name="treasure-map" size={56} />} word="Map" onClick={() => undefined} />
              <RaisedTile icon={<Icon name="beer-stein" size={56} />} word="Lodgings and food" onClick={() => undefined} />
            </RaisedTiles>
          </div>
          <div className="town-page__area" data-area="card">
            {wide && notices}
            <section className="players-page__card tile-surface" aria-label="Where you are">
              <h1 className="notice-tile__title">2. The Dry Heron (Inn)</h1>
              <p className="notice-words">A tall house on stilts. The stair is wet, but the common room is warm and dry.</p>
            </section>
          </div>
        </div>
        {children}
      </BookFaces>
    </main>
  );
}

function PlayersRest({ db, user, campaignId, kind, wren, sam }: Omit<TownRestSceneProps, 'gm'> & { user: CurrentUser }) {
  const [open, setOpen] = useState(kind === 'here');
  const character = { id: wren, campaignId, ownerUserId: sam };
  const { value, again } = useOpenRead('rest', () => loadTownRest(db, { userId: user.id, campaignId, who: wren }));
  let tile: ReactNode = null;
  if (value?.resting) tile = <RestingTile rest={value.resting} time={value.time} />;
  else if (value?.waking)
    tile = (
      // The answers made here write no log line, so a tap in the tile reads them again.
      <div onClick={() => setTimeout(again, 300)}>
        <WakingTile db={db} user={user} campaignId={campaignId} character={character} waking={value.waking} time={value.time} onRefused={again} />
      </div>
    );
  return (
    <Page notices={open ? null : tile}>
      {open && (
        <RestHere
          db={db}
          user={user}
          campaignId={campaignId}
          character={character}
          onClose={() => {
            setOpen(false);
            again();
          }}
        />
      )}
    </Page>
  );
}

function GmsRests({ db, user, campaignId }: Pick<TownRestSceneProps, 'db' | 'campaignId'> & { user: CurrentUser }) {
  const { value, again } = useOpenRead('rests', () => loadGmTownRests(db, { userId: user.id, campaignId, townId: TOWN }));
  return (
    <Page>
      <Dialog label="Lodgings and food" onClose={() => undefined}>
        <BookTable title="Rooms" bar={false} head={['Room', 'A night']} wordsColumn={0} rows={[['Common floor', '5 cp'], ['Own room', '8 sp']]} />
        {value && <GmTownRests db={db} user={user} campaignId={campaignId} {...value} onRefused={again} />}
        <BookTable title="Food and more" bar={false} head={['Food and more', 'Price']} wordsColumn={0} rows={[['Eel pie', '3 sp']]} />
      </Dialog>
    </Page>
  );
}

export function TownRestScene({ gm, ...scene }: TownRestSceneProps) {
  const { db, campaignId, kind, sam } = scene;
  const user = { id: kind === 'gm' ? gm : sam, roles: { [campaignId]: kind === 'gm' ? 'gm' : 'player' } } as CurrentUser;
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <ScenePopUpScope.Provider value>{kind === 'gm' ? <GmsRests db={db} user={user} campaignId={campaignId} /> : <PlayersRest {...scene} user={user} />}</ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
