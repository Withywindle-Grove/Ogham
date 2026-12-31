// The money changer for the layout checks (#2266, #2268; docs/specs/town.md, TWN10), only with &changer=…: the invented
// lake town of layoutTownPage.ts between two expeditions, of a setting that changes coins and stores them. No page opens
// these pop-ups yet (#2256), so `window.__openChanger()` does, over the campaign's own page.
//   &changer=player   the player's, for Wren (?as=player); &changer=gm   the GM's fee (?as=gm);
//   &fee=pack|none    the pack gives the fee; no fee at all (left out: the GM's 3%);
//   &coins=messy      a purse of 0, 99, 999 and 1,240 coins of long names; &name=long: a long name for the money changer;
//   &read=wait|fail   its read never comes, or fails; &changes=none   the setting changes no coins now;
//   &refuse=change|undo   a change is refused, or its Undo is.
//   &stores=1         the setting stores coins too, 10% to take them out within a month (&stores=free: no fee);
//   &stored=some|waits|messy   40 crowns stored; Wren asked for them (the GM's Scene has the notice); three coins stored;
//   &refuse=store     a deposit, a withdrawal, a cancel and a confirm are refused.
// `window.__fee(n)`: the GM sets another fee meanwhile; `__dropStores()`: the setting stores no coins any more;
// `__fewerStored()`: 10 crowns are left of the 40 asked for; `__endRequest()`: the request is over;
// `__holdStores('wait' | 'fail')`: the GM's next read of the stored coins never comes, or fails.
import { useEffect, useState } from 'react';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { GmMoneyChangerPopUp } from '../app/GmMoneyChangerPopUp.tsx';
import { MoneyChangerPopUp } from '../app/MoneyChangerPopUp.tsx';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { setChangeFee } from '../modules/requests/moneyChanger.ts';
import { askCoins, storeCoins, type StoreOutcome } from '../modules/requests/storedCoins.ts';
import { commonShop } from '../modules/requests/townShops.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownPage } from './layoutTownPage.ts';

const KEY = commonShop('heron-scales');
const coin = (key: string, label: string, valueInBase: number, metal: string, one?: string) => ({ key, label, valueInBase, metal, ...(one ? { unitName: one, pluralName: label } : {}) });
const COINS = [coin('bit', 'bits', 1, 'copper', 'bit'), coin('heron', 'herons', 10, 'silver', 'heron'), coin('crown', 'crowns', 100, 'gold', 'crown'), coin('moon', 'moons', 1000, 'pale', 'moon')];
const LONG = [coin('bit', 'copper lantern bits', 1, 'copper', 'copper lantern bit'), coin('heron', 'silver herons of the lake', 10, 'silver', 'silver heron of the lake'), coin('crown', 'drowned crowns', 100, 'gold', 'drowned crown'), coin('moon', 'moons', 1000, 'pale', 'moon')];

interface People {
  campaign: string;
  gm: string;
  sam: string;
  wren: string;
}
const nameIn = (query: URLSearchParams) => (query.get('name') === 'long' ? 'The Heron Scales, Weighers and Changers to the Seven Lanterns' : 'The Heron Scales');
const townOf = (world: FakeWorld, campaign: string) => String(world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === 'lake-town' && !p.undone)!.id);

/** Adds the town with its money changer, and Wren's purse. */
export async function addMoneyChanger(world: FakeWorld, { campaign, gm, sam, wren }: People, query: URLSearchParams): Promise<void> {
  const town = new URLSearchParams(query);
  for (const key of ['name', 'read']) town.delete(key);
  town.set('townPage', 'town');
  town.set('between', '1');
  await addTownPage(world, { campaign, gm }, town);
  const messy = query.get('coins') === 'messy';
  const rules = {
    id: 'lake-rules',
    name: 'Lake rules',
    currency: messy ? LONG : COINS,
    settlement: { services: [{ id: 'heron-scales', name: nameIn(query), kind: 'change', ...(query.get('fee') === 'pack' ? { fee: { share: 5, unit: 'percent' } } : {}) }] },
    betweenAdventures: { coinChanging: query.get('changes') !== 'none' },
    ...(query.has('stores') ? { downtime: { storedPlaces: [{ id: 'reed-vault', name: 'The reed vault', kind: 'bank', ...(query.get('stores') === 'free' ? {} : { fee: { share: 10, unit: 'percent' }, freeAfter: { amount: 1, unit: 'month' } }) }] } } : {}),
  };
  world.tables.library_entries.push({ id: 'entry-lake-rules', pack_id: 'pack-lake', kind: 'rulesSet', pack_entry_id: rules.id, name: rules.name, data: rules });
  const coins = messy ? { bit: 1240, heron: 999, crown: 99 } : { bit: 1240, heron: 9, crown: 64 };
  const purse = world.tables.purses.find((p) => p.actor_id === wren);
  if (purse) purse.coins = coins;
  else world.tables.purses.push({ id: 'purse-wren', campaign_id: campaign, actor_id: wren, location_id: null, coins, version: 1 });
  // The town's page leaves the GM signed in.
  const asReader = () => world.signInAs(query.get('changer') === 'gm' ? gm : sam);
  const fee = async (percent: number) => {
    world.signInAs(gm);
    const set = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, setChangeFee, { campaignId: campaign, townId: townOf(world, campaign), shop: KEY, fee: percent });
    if (!set.ok) throw new Error(set.message);
    asReader();
  };
  if (!query.get('fee') && query.get('changes') !== 'none') await fee(3);
  asReader();
  (window as unknown as { __fee: typeof fee }).__fee = fee;
  const stored = query.get('stored');
  if (stored) {
    world.signInAs(sam);
    const player = { id: sam, roles: { [campaign]: 'player' } } as CurrentUser;
    const at = { who: { id: wren, campaignId: campaign, ownerUserId: sam }, key: KEY };
    const must = (said: CommandResult<StoreOutcome>) => {
      if (!said.ok || !said.value.done) throw new Error(said.ok ? 'Not stored' : said.message);
    };
    for (const [coin, count] of Object.entries(stored === 'messy' ? { bit: 1240, heron: 999, crown: 99 } : { crown: 40 })) must(await runCommand(createAppRegistry(), world.db, player, storeCoins, { ...at, coin, count }));
    if (stored === 'waits') must(await runCommand(createAppRegistry(), world.db, player, askCoins, { ...at, coin: 'crown', count: 40, seen: { crown: 4 } }));
    asReader();
  }
  Object.assign(window, {
    __dropStores: () => void delete (rules as { downtime?: unknown }).downtime,
    // Free coins went out while the request waited, or the player took the request back.
    __fewerStored: () => world.tables.town_deposits.forEach((deposit) => Object.assign(deposit, { count_left: 10 })),
    __endRequest: () => world.tables.town_coin_asks.splice(0),
  });
  const refused = { change: ['change_coins_in_town'], undo: ['undo_request_said'], store: ['store_coins_in_town', 'take_stored_coins', 'ask_stored_coins', 'cancel_stored_coins', 'give_stored_coins'] }[query.get('refuse') ?? ''];
  if (refused) {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (refused.includes(name) ?Promise.resolve({ data: null, error: { code: 'P0001', message: name === 'undo_request_said' ? 'That row isn’t in this place any more.' : 'The Heron Scales is closed now.' } }) : rpc(name, args)) });
  }
  const hold = (how: string | null, reads: readonly string[]) => {
    if (how !== 'wait' && how !== 'fail') return;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    const stopped = how === 'wait' ? new Promise(() => undefined) : Promise.resolve({ data: null, error: { message: 'No answer' } });
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (reads.includes(name) ? stopped : rpc(name, args)) });
  };
  hold(query.get('read'), ['money_changer_for_players', 'money_changer_for_gm']);
  // The GM's notice is read first, so what holds the pop-up's own read is asked for once the notice stands.
  (window as unknown as { __holdStores: (how: string) => void }).__holdStores = (how) => hold(how, ['stored_coins_for_gm']);
}

export function MoneyChangerScene({ db, world, people: { campaign, gm, sam, wren }, query }: { db: Db; world: FakeWorld; people: People; query: URLSearchParams }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    (window as unknown as { __openChanger: () => void }).__openChanger = () => setOpen(true);
  }, []);
  const shared = { db, name: nameIn(query), onClose: () => setOpen(false) };
  return (
    <ToastHost>
      {open &&
        (query.get('changer') === 'gm' ? (
          <GmMoneyChangerPopUp {...shared} user={{ id: gm, roles: { [campaign]: 'gm' } } as CurrentUser} at={{ campaignId: campaign, townId: townOf(world, campaign), shop: KEY }} />
        ) : (
          <MoneyChangerPopUp {...shared} user={{ id: sam, roles: { [campaign]: 'player' } } as CurrentUser} who={{ id: wren, campaignId: campaign, ownerUserId: sam }} changerKey={KEY} />
        ))}
    </ToastHost>
  );
}
