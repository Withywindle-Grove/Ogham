// The services' pop-ups in a town, drawn alone for the layout checks (#2264; tests/layout/townServices.spec.ts) inside the
// app's own wrappers, until the town's pages open them. The town is townServicesWorld.ts's. Invented names only.
//   ?townServices=place | common   the scribe's, where Wren and Briar stand, or the common service; ?as=gm: the GM's;
//   &lines=none|long               hidden lines alone; long names and prices;
//   &coins=few|none|much           a purse of 5 sp, of nothing, of 999 of each coin;
//   &left=waiting|day|ready|silent|each   what Wren left at the scribe's (#2265); &items=none: Wren carries nothing;
//   &asked=waiting|offer|no|deed|atlas|own|long|ledger|each   what Wren asked for (#2680); ?as=gm: the answer to the first ask is open;
//   &notices                       the GM's notices of what waits, in the page's own tile, with no pop-up open;
//   &read=wait|fail                the read never comes, or fails until Try again;
//   &refuse=price|gone             the payment finds another price, or the line gone.
import { useEffect, useState } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { GmLeftItemNotices } from '../app/GmLeftItemNotices.tsx';
import { GmServiceAnswer } from '../app/GmServiceAnswer.tsx';
import { GmTownServices } from '../app/GmTownServices.tsx';
import { GmNoticesProvider, GmNoticeTiles } from '../app/gmNotices.tsx';
import { TownServices } from '../app/TownServices.tsx';
import { registry } from '../app/services.ts';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { loadGmServiceAsks, type GmServiceAsk } from '../modules/requests/townServiceAsks.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownServices, BONES, SCRIBE, type AskedState, type LeftState, type ServiceLines } from './townServicesWorld.ts';

const REFUSALS = {
  gone: { code: 'GR427', message: "That isn't here now. You paid nothing." },
  price: { code: 'GR426', message: 'The price is different now. You paid nothing.', details: '{"price": {"gp": 7}}' },
};
const COINS = { few: { sp: 5 }, none: {}, much: { gp: 999, sp: 999, cp: 999 } };
const COIN_NAMES = [{ key: 'gp', label: 'gp', valueInBase: 100 }, { key: 'sp', label: 'sp', valueInBase: 10 }, { key: 'cp', label: 'cp', valueInBase: 1 }];
const READS = ['town_services_for_players', 'town_services_for_gm'];

export interface TownServicesSceneProps {
  db: Db;
  campaignId: string;
  townId: string;
  placeKey: string;
  wren: string;
  sam: string;
  /** Set: the GM's pop-up is drawn. */
  gm: string | null;
  /** The GM's notices alone. */
  notices: boolean;
  /** The GM answers what Wren asked for. */
  asked: boolean;
}

/** The GM's answer to the first ask, as the notice of the town's page (#2256) will open it. */
function FirstAnswer({ db, user, campaignId }: { db: Db; user: CurrentUser; campaignId: string }) {
  const [ask, setAsk] = useState<GmServiceAsk | null>(null);
  useEffect(() => void loadGmServiceAsks(db, campaignId).then((asks) => setAsk(asks?.[0] ?? null)), [db, campaignId]);
  return ask && <GmServiceAnswer db={db} user={user} campaignId={campaignId} ask={ask} who={{ name: 'Wren of the Lantern Wardens', portraitAssetId: null }} coins={COIN_NAMES} onClose={() => setAsk(null)} />;
}

/** Adds the town by the page's address, and signs Wren's player or the GM in. */
export async function townServicesScene(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, query: URLSearchParams): Promise<Omit<TownServicesSceneProps, 'db'>> {
  const lines = query.get('lines') as ServiceLines;
  const coins = COINS[query.get('coins') as keyof typeof COINS];
  const { townId } = await addTownServices(world, people, lines, { ...(coins ? { coins } : {}), long: lines === 'long', asked: query.get('asked') as AskedState | null, left: query.get('left') as LeftState, noItems: query.get('items') === 'none' });
  const gm = query.get('as') === 'gm' ? people.gm : null;
  world.signInAs(gm ?? people.sam);
  const read = query.get('read');
  const refused = REFUSALS[query.get('refuse') as keyof typeof REFUSALS];
  const page = window as unknown as { __serviceReads?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      if (READS.includes(name) && read === 'wait') return new Promise(() => undefined);
      // `window.__serviceReads = true` lets the next read through.
      if (READS.includes(name) && read === 'fail' && !page.__serviceReads) return Promise.resolve({ data: null, error: { message: 'no answer' } });
      return (name === 'pay_town_service' || name === 'leave_at_town_service') && refused ? Promise.resolve({ data: null, error: refused }) : rpc(name, args);
    },
  });
  return { campaignId: people.campaign, townId, placeKey: query.get('townServices') === 'common' ? BONES : SCRIBE, wren: people.wren, sam: people.sam, gm, notices: query.has('notices'), asked: query.has('asked') };
}

export function TownServicesScene({ db, campaignId, townId, placeKey, wren, sam, gm, notices, asked }: TownServicesSceneProps) {
  const [open, setOpen] = useState(true);
  const user = { id: gm ?? sam, roles: { [campaignId]: gm ? 'gm' : 'player' } } as CurrentUser;
  const onClose = () => setOpen(false);
  const place = placeKey === SCRIBE ? { id: null, packId: 'pack-eel-market', entryId: 'ink-house' } : null;
  // As the town's page makes it (GmTownPage.tsx).
  const makePlace = async (): Promise<CommandResult<{ id: string }>> => {
    const entry = place && (await readableEntryAtHand(db, { userId: user.id, campaignId }, place.packId, place.entryId));
    return entry ? runCommand(registry, db, user, placeFromPack, { campaignId, entry }) : { ok: false, reason: 'failed', message: 'Couldn’t read the place.' };
  };
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <ScenePopUpScope.Provider value>
            <BookFaces>
              <main>
                <h1>Eel Market</h1>
                <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
                  Open the services
                </button>
                {gm && notices && (
                  <GmNoticesProvider>
                    <GmNoticeTiles />
                    <GmLeftItemNotices db={db} user={user} campaignId={campaignId} townId={townId} active coins={COIN_NAMES} />
                  </GmNoticesProvider>
                )}
                {open && gm && !notices && <GmTownServices db={db} user={user} campaignId={campaignId} townId={townId} at={{ key: placeKey, name: place ? '7. The Ink House' : 'Bone reading', place }} makePlace={makePlace} onClose={onClose} />}
                {gm && asked && <FirstAnswer db={db} user={user} campaignId={campaignId} />}
                {open && !gm && <TownServices db={db} user={user} campaignId={campaignId} townId={townId} placeKey={placeKey} character={{ id: wren, campaignId, ownerUserId: sam }} onClose={onClose} />}
              </main>
            </BookFaces>
          </ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
