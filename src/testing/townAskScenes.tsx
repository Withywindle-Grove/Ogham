// Asking, ordering and selling at a town's shop, and the GM's answers, drawn alone for the layout checks (#2261 to #2263;
// tests/layout/townAsk.spec.ts) inside the app's own wrappers. The world is townAskWorld.ts's. Invented names only.
//   ?townAsk=shop     the netmaker's as Wren's player opens it; ?as=gm: the GM's notices, with no pop-up open;
//   ?townAsk=scene    the player's notices of a shop's answers;
//   &asks=waiting|offer|now|no|order|ready|words|made|each|gm   what was asked, and how far it is;
//   &carries=none|some|asked|many   what Wren has to sell;
//   &goods=none|long, &coins=few|much   as the shop's own page; &longWords: an ask of 499 characters;
//   &read=wait|fail   what Sell reads never comes, or fails until Try again (`window.__saleReads = true`);
//   &refuse=price     a sale finds another price;
//   &cheap            one of the first thing brings less than the least coin (#2280).
import { useState } from 'react';
import { CampaignLog } from '../app/campaignLog.tsx';
import { loadCampaignSetting } from '../app/campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from '../app/gmNotices.tsx';
import { GmShopAskNotices } from '../app/GmShopAskNotices.tsx';
import { PlayersNotices } from '../app/PlayersNotices.tsx';
import { PlayersShopAnswers } from '../app/PlayersShopAnswers.tsx';
import { TownShopPopUp } from '../app/TownShopPopUp.tsx';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope } from '../ui/Dialog.tsx';
import { BookToasts, ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownAsks, type AskOptions, type AskState } from './townAskWorld.ts';
import { NETMAKER } from './townShopWorld.ts';

const COINS = { few: { gp: 2 }, much: { gp: 999, sp: 999, cp: 999 } };
const NEW_PRICE = { code: 'GR426', message: 'The price is different now. You sold nothing.', details: '{"price": {"gp": 1}}' };

export interface TownAskSceneProps {
  db: Db;
  campaignId: string;
  townId: string;
  wren: string;
  sam: string;
  gm: string;
  at: 'shop' | 'scene' | 'gm';
  setting: CampaignSetting | null;
}

/** Adds the town and its asks by the page's address, and signs Wren's player or the GM in. */
export async function townAskScene(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, query: URLSearchParams): Promise<Omit<TownAskSceneProps, 'db'>> {
  const coins = COINS[query.get('coins') as keyof typeof COINS];
  const goods = query.get('goods');
  const { townId } = await addTownAsks(world, people, {
    ...(coins ? { coins } : {}),
    asks: query.get('asks') as AskState,
    carries: (query.get('carries') ?? null) as NonNullable<AskOptions['carries']> | null,
    long: goods === 'long',
    empty: goods === 'none',
    longWords: query.has('longWords'),
  });
  const gm = query.get('as') === 'gm';
  world.signInAs(gm ? people.gm : people.sam);
  const setting = await loadCampaignSetting(world.db, gm ? people.gm : people.sam, people.campaign);
  const read = query.get('read');
  const page = window as unknown as { __saleReads?: boolean };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
  const cheapSale = async (args: unknown) => {
    const { data } = (await rpc('shop_sale_for_players', args)) as { data: { rows: { name: string; prices: unknown[] | null }[] } };
    const rows = data.rows.map((row) => (row.name === 'Hand net' && row.prices ? { ...row, prices: [null, ...row.prices.slice(1)] } : row));
    return { data: { ...data, rows }, error: null };
  };
  Object.assign(world.db, {
    rpc: (name: string, args?: unknown) => {
      if (name === 'shop_sale_for_players' && read === 'wait') return new Promise(() => undefined);
      if (name === 'shop_sale_for_players' && read === 'fail' && !page.__saleReads) return Promise.resolve({ data: null, error: { message: 'no answer' } });
      if (name === 'shop_sale_for_players' && query.has('cheap')) return cheapSale(args);
      return name === 'sell_in_town_shop' && query.has('refuse') ? Promise.resolve({ data: null, error: NEW_PRICE }) : rpc(name, args);
    },
  });
  return { campaignId: people.campaign, townId, wren: people.wren, sam: people.sam, gm: people.gm, at: gm ? 'gm' : query.get('townAsk') === 'scene' ? 'scene' : 'shop', setting };
}

export function TownAskScene({ db, campaignId, townId, wren, sam, gm, at, setting }: TownAskSceneProps) {
  const [open, setOpen] = useState(true);
  const user = { id: at === 'gm' ? gm : sam, roles: { [campaignId]: at === 'gm' ? 'gm' : 'player' } } as CurrentUser;
  const character = { id: wren, name: 'Wren', campaignId, ownerUserId: sam };
  return (
    <ToastHost>
      <BookToasts>
        <CampaignLog db={db} user={user} campaignId={campaignId}>
          <ScenePopUpScope.Provider value>
            <BookFaces>
              <main>
                <h1>Eel Market</h1>
                {at === 'gm' && (
                  <GmNoticesProvider>
                    <GmNoticeTiles />
                    <GmShopAskNotices db={db} user={user} campaign={{ id: campaignId, name: 'The Low Marsh' }} active setting={setting} />
                  </GmNoticesProvider>
                )}
                {at === 'scene' && (
                  <PlayersShopAnswers db={db} user={user} character={character} setting={setting} active>
                    <PlayersNotices />
                  </PlayersShopAnswers>
                )}
                {at === 'shop' && open && <TownShopPopUp db={db} user={user} campaignId={campaignId} townId={townId} shopKey={NETMAKER} character={character} onClose={() => setOpen(false)} />}
              </main>
            </BookFaces>
          </ScenePopUpScope.Provider>
        </CampaignLog>
      </BookToasts>
    </ToastHost>
  );
}
