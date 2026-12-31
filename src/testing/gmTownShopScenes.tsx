// The GM's pop-up of a town's shop, drawn alone for the layout checks (#2260; tests/layout/gmTownShop.spec.ts) inside the
// app's own wrappers, until the GM's town page opens it (#2256). The town is townShopWorld.ts's, with what the GM alone
// reads. Invented names only.
//   ?gmShop=place | stores     the netmaker's, or the common shop;
//   &goods=none|many|long      nothing for sale; 60 things more; long names;
//   &read=wait|fail            the shop's read never comes, or fails until `window.__shopReads = true` and Try again;
//   &read=eyes                 the eyes of its hidden services can't be read;
//   &coins=none               the setting names no coins (#2280);
//   &refuse=1                 every change is refused.
import { useState } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { GmTownShopPopUp } from '../app/GmTownShopPopUp.tsx';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownShops, NETMAKER, STORES } from './townShopWorld.ts';

export interface GmTownShopSceneProps {
  db: Db;
  campaignId: string;
  townId: string;
  shopKey: string;
  gm: string;
}

/** Adds the town by the page's address, and signs the GM in. */
export async function gmTownShopScene(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, query: URLSearchParams): Promise<Omit<GmTownShopSceneProps, 'db'>> {
  const goods = query.get('goods');
  const { townId } = await addTownShops(world, people, { forGm: true, empty: goods === 'none', long: goods === 'long', more: goods === 'many' ? 60 : 0 });
  if (query.get('coins') === 'none') for (const entry of world.tables.library_entries) if (entry.kind === 'rulesSet') entry.data = { ...(entry.data as object), currency: [] };
  world.signInAs(people.gm);
  const read = query.get('read');
  const page = window as unknown as { __shopReads?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const failing: Record<string, unknown> = {};
  for (const step of ['select', 'eq', 'in', 'order']) failing[step] = () => failing;
  failing.then = (resolve: (value: unknown) => void) => resolve({ data: null, error: { message: 'no answer' } });
  Object.assign(world.db, {
    from: (table: string) => (table === 'place_row_shows' && read === 'eyes' ? failing : from(table)),
    rpc: (name: string, args?: unknown) => {
      if (name === 'town_shop_for_gm' && read === 'wait') return new Promise(() => undefined);
      if (name === 'town_shop_for_gm' && read === 'fail' && !page.__shopReads) return Promise.resolve({ data: null, error: { message: 'no answer' } });
      if (name === 'set_in_town_shop' && query.has('refuse')) return Promise.resolve({ data: null, error: { code: 'P0001', message: 'That item isn’t in this shop.' } });
      return rpc(name, args);
    },
  });
  return { campaignId: people.campaign, townId, shopKey: query.get('gmShop') === 'stores' ? STORES : NETMAKER, gm: people.gm };
}

export function GmTownShopScene({ db, campaignId, townId, shopKey, gm }: GmTownShopSceneProps) {
  const [open, setOpen] = useState(true);
  const user = { id: gm, roles: { [campaignId]: 'gm' } } as CurrentUser;
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <ScenePopUpScope.Provider value>
            <BookFaces>
              <main>
                <h1>Eel Market</h1>
                <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
                  Open the shop
                </button>
                {open && <GmTownShopPopUp db={db} user={user} campaign={{ id: campaignId, name: 'The Low Marsh' }} townId={townId} shopKey={shopKey} name={shopKey === STORES ? 'Stores' : '4. The Netmaker'} onClose={() => setOpen(false)} />}
              </main>
            </BookFaces>
          </ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
