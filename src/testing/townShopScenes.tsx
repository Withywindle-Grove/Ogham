// The pop-up of a town's shop, drawn alone for the layout checks (#2259; tests/layout/townShop.spec.ts) inside the app's own
// wrappers, until the player's town page opens it (#2256). The town is townShopWorld.ts's. Invented names only.
//   ?townShop=place | stores   the netmaker's, where Wren and Briar stand, or the common shop;
//   &goods=none|many|long      nothing for sale; 60 things more; long names;
//   &coins=few|none|much       a purse of 2 gp, of nothing, of 999 of each coin;
//   &read=wait|fail            the shop's read never comes, or fails until Try again;
//   &refuse=stock|price        the purchase finds the thing out of stock, or at another price.
import { useState } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { TownShopPopUp } from '../app/TownShopPopUp.tsx';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownShops, NETMAKER, STORES } from './townShopWorld.ts';

const REFUSALS = {
  stock: { code: 'GR427', message: 'This is out of stock now. You paid nothing.' },
  price: { code: 'GR426', message: 'The price is different now. You paid nothing.', details: '{"price": {"gp": 7}}' },
};
const COINS = { few: { gp: 2 }, none: {}, much: { gp: 999, sp: 999, cp: 999 } };

export interface TownShopSceneProps {
  db: Db;
  campaignId: string;
  townId: string;
  shopKey: string;
  wren: string;
  sam: string;
}

/** Adds the town by the page's address, and signs Wren's player in. */
export async function townShopScene(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, query: URLSearchParams): Promise<Omit<TownShopSceneProps, 'db'>> {
  const goods = query.get('goods');
  const coins = COINS[query.get('coins') as keyof typeof COINS];
  const { townId } = await addTownShops(world, people, { ...(coins ? { coins } : {}), empty: goods === 'none', long: goods === 'long', more: goods === 'many' ? 60 : 0 });
  world.signInAs(people.sam);
  const read = query.get('read');
  const refused = REFUSALS[query.get('refuse') as keyof typeof REFUSALS];
  const page = window as unknown as { __shopReads?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      if (name === 'town_shop_for_players' && read === 'wait') return new Promise(() => undefined);
      // `window.__shopReads = true` lets the next read through.
      if (name === 'town_shop_for_players' && read === 'fail' && !page.__shopReads) return Promise.resolve({ data: null, error: { message: 'no answer' } });
      return name === 'buy_in_town_shop' && refused ? Promise.resolve({ data: null, error: refused }) : rpc(name, args);
    },
  });
  return { campaignId: people.campaign, townId, shopKey: query.get('townShop') === 'stores' ? STORES : NETMAKER, wren: people.wren, sam: people.sam };
}

export function TownShopScene({ db, campaignId, townId, shopKey, wren, sam }: TownShopSceneProps) {
  const [open, setOpen] = useState(true);
  const user = { id: sam, roles: { [campaignId]: 'player' } } as CurrentUser;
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
                {open && <TownShopPopUp db={db} user={user} campaignId={campaignId} townId={townId} shopKey={shopKey} character={{ id: wren, name: 'Wren', campaignId, ownerUserId: sam }} onClose={() => setOpen(false)} />}
              </main>
            </BookFaces>
          </ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
