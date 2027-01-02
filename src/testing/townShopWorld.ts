// The town with two shops that the shop's pop-up is tested and pictured in (#2259; src/app/townShopPopUp.test.tsx,
// tests/layout/townShop.spec.ts): an invented market town where the party's expedition ended. Wren (the player's) stands
// at the netmaker's with Briar; the common shop is open from anywhere in the town. Every name is invented (hard rule 2).
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { setPlace, toPlace } from '../modules/expedition/placePlay.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { addCoin, type Coins } from '../modules/inventory/purse.ts';
import { answerShopAsk, askInShop, orderShopAsk } from '../modules/requests/townOrders.ts';
import { commonShop, merchantShop, setShopStock, showShopMake } from '../modules/requests/townShops.ts';
import type { FakeWorld } from './fakeDb.ts';

const PACK = 'pack-eel-market';
export const NETMAKER = 'place:net-house';
export const STORES = commonShop('stores');
/** What no player may read: the true name and words of the thing in the netmaker's window, and the make that is shut. */
export const SHOP_SECRETS = ['Bell of the Drowned King', 'It calls what sleeps', 'Moon-dipped', 'The weir keeper pays him'];
export const LONG_ITEM = 'Collapsible reed-and-eelskin fishing trap with its seven spare floats';

export interface TownShopOptions {
  /** Wren's purse. */
  coins?: Coins;
  /** So many things more in the common shop. */
  more?: number;
  /** The netmaker sells nothing. */
  empty?: boolean;
  /** Longer names: the shop's, the thing's and Briar's. */
  long?: boolean;
  /** What the GM's pop-up has more (#2260): a chance, the book's words on used items and on a price, hidden services, Wren's order. */
  forGm?: boolean;
}
export interface TownShopWorld {
  townId: string;
  briar: string;
}

const row = (id: string, name: string, value: unknown, extra: Record<string, unknown> = {}) => ({ id, name, category: 'gear', availability: { chance: 'always' }, ...(value === undefined ? {} : { value }), ...extra });
function itemsOf({ more = 0, long = false, forGm = false }: TownShopOptions) {
  return [
    ...(forGm ? [row('weir-lens', 'Weir lens', { gp: 40 }, { availability: { where: ['Village'], chance: '2-in-6', rarity: 'rare' }, description: 'A river pebble ground flat.' }), row('mending-charm', 'Charm of dry feet', { gp: 12 })] : []),
    row('eel-knife', long ? LONG_ITEM : 'Eel knife', { gp: 6 }, { category: 'weapon', description: 'A thin blade with a hooked point, for work in the dark.', weapon: { damage: '1d4', qualities: ['Melee'] }, weightCoin: 10, source: 'p. 12' }),
    row('hand-net', 'Hand net', { gp: 4 }, { description: 'A hoop of ash and a yard of mesh.', weightCoin: 20 }),
    row('reed-spear', 'Reed spear', { gp: 15 }, { category: 'weapon', weapon: { damage: '1d6', qualities: ['Melee'] }, weightCoin: 30 }),
    row('drowned-bell', 'Bell of the Drowned King', { gp: 900 }, { startsUnidentified: true, appearsAs: 'Green bell', description: 'It calls what sleeps in the weir.' }),
    row('rope', 'Rope, 50 feet', { gp: 1, sp: 5 }, { description: 'Twisted reed, tarred at both ends.' }),
    row('lamp-oil', 'Lamp oil', { sp: 5 }),
    row('chalk', 'Chalk', { gp: 0 }),
    row('skiff', 'Skiff', { from: { gp: 50 }, to: { gp: 200 } }),
    row('mending', 'Net mending', 'by the job'),
    ...Array.from({ length: more }, (_, n) => row(`thing-${n}`, `Market thing ${String(n + 1).padStart(2, '0')}`, { gp: n + 1 })),
  ];
}
const PLACES = [
  { id: 'eel-market', name: 'Eel Market', type: 'location', settlement: { size: 'Village' } },
  {
    id: 'net-house', name: 'The Netmaker', key: '4', type: 'location', parentId: 'eel-market', offers: 'shop',
    gm: { text: { blocks: [
      { id: 'beams', p: 'Nets hang from every beam, black with tar. The maker works by the window and talks while the hands go on.' },
      { id: 'secret', p: 'The weir keeper pays him to look away.' },
    ] } },
  },
];

/** Adds the town, by the GM's own commands and Wren's player's. The caller signs in again. */
export async function addTownShops(world: FakeWorld, { campaign, gm, sam, jo, wren }: { campaign: string; gm: string; sam: string; jo: string; wren: string }, options: TownShopOptions = {}): Promise<TownShopWorld> {
  const registry = createAppRegistry();
  const as = (id: string, role: 'gm' | 'player') => ({ id, roles: { [campaign]: role } }) as CurrentUser;
  const run = async <I, O, T>(user: CurrentUser, command: Command<I, O, T>, input: I): Promise<void> => {
    world.signInAs(user.id);
    const done = await runCommand(registry, world.db, user, command, input);
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  };
  const theGm = as(gm, 'gm');
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'Eel Market', version: '0.1', kind: 'setting', format_version: 4, source: 'Invented for tests', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: `campaign-${PACK}`, campaign_id: campaign, pack_id: PACK, option_choices: {}, overrides: {}, priority: 30 });
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  const goods = options.empty ? [] : [{ itemId: 'eel-knife', inStock: true }, { itemId: 'hand-net', inStock: true }, { itemId: 'reed-spear', inStock: false }];
  const places = PLACES.map((place) => (options.long && place.key ? { ...place, name: 'The Netmaker by the Seven Stairs, Where the Old Weir Meets the Ferry Road' } : { ...place }));
  if (options.forGm) {
    goods.push({ itemId: 'weir-lens' } as (typeof goods)[number]);
    const book = [{ id: 'keeper', title: 'Old Moss', box: [{ p: 'He hums when he lies.' }], tap: { npc: 'moss' } }, { id: 'friends', title: 'Friends of the weir', box: [{ p: 'He takes a fifth less from anyone who mended a net here.' }] }];
    const text = places[1]!.gm!.text;
    Object.assign(places[1]!, { gm: { text: { blocks: [...text.blocks, ...book] } } });
    entry('npc', { id: 'moss', name: 'Old Moss' });
  }
  for (const place of places) entry('location', place);
  for (const item of itemsOf(options)) entry('item', item);
  entry('condition', { id: 'tarred', name: 'Tarred', appliesTo: 'item', notes: 'It does not rot, and it smells of the boat.' });
  entry('rulesSet', {
    id: 'eel-rules', name: 'Eel rules',
    currency: [{ key: 'gp', label: 'gp', valueInBase: 100 }, { key: 'sp', label: 'sp', valueInBase: 10 }, { key: 'cp', label: 'cp', valueInBase: 1 }],
    settlement: { services: [{ id: 'stores', name: 'Stores', kind: 'buy' }] },
  });
  entry('shop', {
    id: 'old-moss', name: 'Old Moss', locationId: 'net-house',
    ...(options.forGm
      ? {
          buys: { share: 50, text: 'He pays half for nets and boat gear, and nothing for swords.' },
          services: [
            { id: 'charm', name: 'Charm sewn into a boot', special: true, itemId: 'mending-charm', price: { gp: 12 }, per: 'a pair' },
            { id: 'look-away', name: 'A night of not looking', special: true, price: 'what the fool will pay', note: 'Only for those who know the weir keeper.' },
          ],
        }
      : {}),
    trades: [
      { id: 'nets', name: 'Nets', icon: 'swap-bag', goods, makes: [{ id: 'plain', name: 'Plain' }, { id: 'tarred', name: 'Tarred', factor: 200, conditionId: 'tarred' }, { id: 'moon', name: 'Moon-dipped', factor: 900 }] },
      ...(options.empty ? [] : [{ id: 'finds', name: 'From the weir', goods: [{ itemId: 'drowned-bell', inStock: true, price: { gp: 9 } }] }]),
    ],
  });

  const briar = world.addCharacter(campaign, options.long ? 'Briar of the Third Lantern, Keeper of the Reed Ferry' : 'Briar', { ownerId: jo, approval: 'approved' });
  world.signInAs(gm);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'wilderness' } as never);
  const town = places[0]!;
  await run(theGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: town.id, name: town.name, data: town } });
  const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
  await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
  const placeRow = (id: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === id && !p.undone);
  const townId = String(placeRow('eel-market')!.id);
  await run(theGm, showTownPlace, { campaignId: campaign, place: toPlace(placeRow('eel-market')! as never, null), entry: { key: NETMAKER, name: places[1]!.name, group: 'shop' }, shown: true });
  const shop = { campaignId: campaign, townId, shop: merchantShop('old-moss') };
  for (const make of ['plain', 'tarred']) await run(theGm, showShopMake, { ...shop, trade: 'nets', make, shown: true });
  await run(theGm, setShopStock, { campaignId: campaign, townId, shop: STORES, trade: 'goods', make: '', itemId: 'lamp-oil', inStock: false });
  const coins = options.coins ?? { gp: 64, sp: 9 };
  if (Object.keys(coins).length > 0) await run(theGm, addCoin, { to: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, coins });
  await run(as(sam, 'player'), moveInTown, { campaignId: campaign, who: [{ id: wren, campaignId: campaign, ownerUserId: sam }], to: NETMAKER });
  await run(as(jo, 'player'), moveInTown, { campaignId: campaign, who: [{ id: briar, campaignId: campaign, ownerUserId: jo }], to: NETMAKER });
  const net = places[1]!;
  await run(theGm, placeFromPack, { campaignId: campaign, entry: { packId: PACK, packEntryId: net.id, name: net.name, data: net } });
  await run(theGm, showBookRow, { campaignId: campaign, placeId: String(placeRow('net-house')!.id), group: 1, rowId: 'beams' });
  if (options.forGm && !options.empty) {
    // Wren's player orders the tarred spear, which is out of stock, ready in seven days.
    const buyer = { id: wren, campaignId: campaign, ownerUserId: sam };
    await run(as(sam, 'player'), askInShop, { buyer, key: NETMAKER, trade: 'nets', make: 'tarred', ref: 'reed-spear', count: 1 });
    const asked = () => {
      const { id, version } = world.tables.requests.find((r) => r.kind === 'shopAsk' && !r.undone)!;
      return { id: String(id), campaignId: campaign, ownerUserId: sam, version: Number(version) };
    };
    await run(theGm, answerShopAsk, { ask: asked(), answer: { price: { gp: 28 }, days: 7 } });
    await run(as(sam, 'player'), orderShopAsk, { ask: asked() });
  }
  return { townId, briar };
}
