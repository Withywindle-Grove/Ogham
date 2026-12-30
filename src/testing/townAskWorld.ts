// What stands at the netmaker's when the asks and Sell are pictured (#2261 to #2263; src/testing/townAskScenes.tsx,
// tests/layout/townAsk.spec.ts), over the town of townShopWorld.ts: asks in every state, and what Wren carries. By the app's
// own commands. Every name is invented (hard rule 2).
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import type { ItemCopy } from '../modules/inventory/inventory.ts';
import { answerShopAsk, askInShop, orderShopAsk, type ShopAnswer } from '../modules/requests/townOrders.ts';
import { answerSale, askSale } from '../modules/requests/townSell.ts';
import { merchantShop, setShopBuying } from '../modules/requests/townShops.ts';
import type { FakeWorld } from './fakeDb.ts';
import { addTownShops, NETMAKER, type TownShopOptions, type TownShopWorld } from './townShopWorld.ts';

/** `each`: one of most states; `gm`: three that wait for the GM; else that state alone. */
export type AskState = 'waiting' | 'offer' | 'now' | 'no' | 'order' | 'ready' | 'words' | 'made' | 'each' | 'gm' | null;
export const ASKED_WORDS = 'A hook with the ferry’s mark cut into it, small enough to hide in a boot.';
export const LONG_WORDS = `${ASKED_WORDS} It must look as if the weir keeper had made it, with the old nick in the shank. `.repeat(4).slice(0, 499).trim();
/** The thing that the GM made, and what of it no player may read. */
export const MADE_SECRETS = ['Hook of the Drowned Ferry', 'It pulls what it touches under'];
const MADE: ItemCopy = { libraryEntryId: null, name: MADE_SECRETS[0]!, category: 'gear', weightCoin: 5, slots: null, stack: 1, details: { startsUnidentified: true, appearsAs: 'Black hook', description: `${MADE_SECRETS[1]!}.` } };
const PLAIN_MADE: ItemCopy = { libraryEntryId: null, name: 'Marked hook', category: 'weapon', weightCoin: 5, slots: null, stack: 1, details: { description: 'The ferry’s mark is cut under the bend.', weapon: { damage: '1d4', qualities: ['Melee'] } } };

export interface AskOptions extends TownShopOptions {
  asks?: AskState;
  /** What Wren carries for Sell: some things, or none; with asks to sell in every state. */
  carries?: 'none' | 'some' | 'asked' | 'many' | null;
  longWords?: boolean;
}

export async function addTownAsks(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, { asks = null, carries = null, longWords = false, ...options }: AskOptions): Promise<TownShopWorld> {
  const { campaign, gm, sam, wren } = people;
  const made = await addTownShops(world, people, options);
  // What the book says of work to order: words for the GM alone.
  for (const entry of world.tables.library_entries) {
    const data = entry.data as { trades?: { id: string; specialWork?: string }[] } | null;
    for (const trade of data?.trades ?? []) if (trade.id === 'nets') trade.specialWork = 'A thing made to order takes 2d6 days.';
  }
  const registry = createAppRegistry();
  const run = async <I, O, T>(id: string, role: 'gm' | 'player', command: Command<I, O, T>, input: I): Promise<T> => {
    world.signInAs(id);
    const done = await runCommand(registry, world.db, { id, roles: { [campaign]: role } } as CurrentUser, command, input);
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
    return done.value;
  };
  const buyer = { id: wren, campaignId: campaign, ownerUserId: sam };
  const refTo = (id: string) => ({ id, campaignId: campaign, ownerUserId: sam, version: Number(world.tables.requests.find((r) => r.id === id)!.version) });
  const answer = (id: string, given: ShopAnswer) => run(gm, 'gm', answerShopAsk, { ask: refTo(id), answer: given });
  const thing = (ref: string, make = '', trade = 'nets') => run(sam, 'player', askInShop, { buyer, key: NETMAKER, trade, make, ref, count: 1 });
  const inWords = () => run(sam, 'player', askInShop, { buyer, key: NETMAKER, words: longWords ? LONG_WORDS : ASKED_WORDS });
  const has = (state: AskState) => asks === state || asks === 'each';

  // One thing of the shop holds one state, so an order takes the tarred spear and an offer the plain one.
  if (has('order')) {
    const id = await thing('reed-spear', 'tarred');
    await answer(id, { price: { gp: 28 }, days: 7 });
    await run(sam, 'player', orderShopAsk, { ask: refTo(id) });
  }
  if (asks === 'ready') {
    const id = await thing('reed-spear', 'tarred');
    await answer(id, { price: { gp: 28 }, days: 0 });
    await run(sam, 'player', orderShopAsk, { ask: refTo(id) });
  }
  if (has('offer')) await answer(await thing('reed-spear', 'plain'), { price: { gp: 14, sp: 5 }, days: 7 });
  if (asks === 'waiting' || asks === 'gm') await thing('reed-spear', 'plain');
  if (asks === 'now') await answer(await thing('reed-spear', 'plain'), { price: { gp: 14, sp: 5 }, days: 0 });
  if (asks === 'no') await answer(await thing('reed-spear', 'plain'), null);
  if (has('made')) await answer(await inWords(), { price: { gp: 9 }, days: 0, made: options.long ? PLAIN_MADE : MADE });
  if (asks === 'each') await answer(await inWords(), null);
  if (has('words') || asks === 'gm') await inWords();

  // The test campaign's own things go: what Wren carries here is this world's.
  if (carries) world.tables.inventory_lines = world.tables.inventory_lines.filter((l) => l.actor_id !== wren);
  if (carries && carries !== 'none') {
    await run(gm, 'gm', setShopBuying, { campaignId: campaign, townId: made.townId, shop: merchantShop('old-moss'), set: { share: 50 } });
    const line = (id: string, name: string, more: Record<string, unknown> = {}) =>
      world.tables.inventory_lines.push({ id: `line-${id}`, campaign_id: campaign, actor_id: wren, location_id: null, name, category: 'gear', qty: 1, stack: 10, approval: 'approved', identified: true, item_data: {}, conditions: [], source_pack_id: null, source_entry_id: null, version: 1, ...more });
    const ofPack = (itemId: string) => ({ source_pack_id: 'pack-eel-market', source_entry_id: itemId });
    line('net', 'Hand net', { ...ofPack('hand-net'), qty: 3 });
    line('knife', options.long ? 'Collapsible reed-and-eelskin fishing trap with its seven spare floats' : 'Eel knife', { ...ofPack('eel-knife'), category: 'weapon' });
    line('spear', 'Reed spear', { ...ofPack('reed-spear'), category: 'weapon', conditions: [{ kind: 'custom', id: 'bent', name: 'Bent', words: 'The shaft bows to the left.' }] });
    line('bell', 'Green bell', { identified: false });
    if (carries === 'many') for (let n = 1; n <= 40; n += 1) line(`many-${n}`, `Boat thing ${String(n).padStart(2, '0')}`, { ...ofPack('hand-net'), qty: 999 });
    if (carries === 'asked') {
      const ask = (id: string) => run(sam, 'player', askSale, { seller: buyer, key: NETMAKER, lineId: `line-${id}`, count: 1 });
      const name = async (id: string, price: Record<string, number> | null) => run(gm, 'gm', answerSale, { ask: refTo(id), price });
      await name(await ask('bell'), { gp: 5 });
      line('ring', 'Humming ring', { ...ofPack('drowned-bell'), identified: false });
      line('oar', 'Split oar');
      await ask('ring');
      await name(await ask('oar'), null);
    }
  }
  return made;
}
