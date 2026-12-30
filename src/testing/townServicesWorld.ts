// The services that the services' pop-ups are pictured with (#2264; tests/layout/townServices.spec.ts), added to the town of
// the shop's pictures (townShopWorld.ts): a scribe's house where Wren and Briar stand, and a common service of the
// setting. Every name is invented (hard rule 2).
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { serviceRowId, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { leaveItem, setReady } from '../modules/requests/townLeftItems.ts';
import { answerServiceAsk, askForService } from '../modules/requests/townServiceAsks.ts';
import { loadOpenServices } from '../modules/requests/townServices.ts';
import type { FakeWorld } from './fakeDb.ts';
import { addTownShops, type TownShopOptions, type TownShopWorld } from './townShopWorld.ts';

const PACK = 'pack-eel-market';
export const SCRIBE = 'place:ink-house';
export const BONES = 'service:bones';
/** What no player may read: the hidden lines and their prices. */
export const SERVICE_SECRETS = ['Ferry pass, forged', '551', 'A name for the drowned', '662'];
export const LONG_SERVICE = 'A letter of passage written, sealed and carried by hand to the ferry road before the morning bell';

const OWN_WORDS = 'A letter in the hand of the old weir keeper, good enough to pass at the ferry road.';
const LONG_WORDS = `${'I want a copy of the ledger that the ferry house keeps under the counter, with every name in it since the flood, and the marks beside the names copied as they stand. '.repeat(2)}I also want to know who has read it before me, how long the copying takes, and whether the ferry house may ever learn of it. Tell nobody.`;
/** What Wren asked for at the scribe's (#2680), in the order asked, and the GM's answer: a price, `null` for Not available, none while it waits. */
type Asked = ({ ref: string } | { words: string }) & { price?: Record<string, number> | null };
export type AskedState = 'waiting' | 'offer' | 'no' | 'deed' | 'atlas' | 'own' | 'long' | 'ledger' | 'each';
const ASKED: Record<AskedState, Asked[]> = {
  waiting: [{ ref: 'copy' }],
  offer: [{ ref: 'copy', price: { gp: 24 } }],
  no: [{ ref: 'copy', price: null }],
  deed: [{ ref: 'deed' }],
  atlas: [{ ref: 'atlas' }],
  own: [{ words: OWN_WORDS }],
  long: [{ words: LONG_WORDS, price: { gp: 999, sp: 99, cp: 99 } }, { ref: 'deed' }],
  ledger: [{ words: LONG_WORDS }],
  each: [{ ref: 'copy', price: { gp: 24 } }, { ref: 'deed' }, { words: OWN_WORDS, price: null }],
};

type Line = Record<string, unknown> & { id: string; name: string };
/** `long`: longer names and prices; `none`: the hidden lines alone. */
export type ServiceLines = 'long' | 'none' | null;
/** What Wren left at the scribe's (#2265): it waits for the GM; has its day, two days on; is ready with an answer, or with none; or one of each. */
export type LeftState = 'waiting' | 'day' | 'ready' | 'silent' | 'each' | null;
/** What no player may read before the day: that an answer is written, and its words. */
export const EARLY_ANSWER = 'The ring hums because the weir keeper wears its twin.';
export const ANSWER = 'It is a ferry pass from the old crossing.\nThe name on it has been scratched out.';
/** What the tarnished ring really is (#2682): the GM alone reads it. */
export const TRUTH = 'Ring of the Drowned Bell';
export const LONG_TRUTH = `${TRUTH}, Which Rang Once for Every Soul That the Old Ferry Lost Between the Weir and the Seven Stairs`;
const LONG_LOOK = 'Item, looked over by the light of three lamps and written down in the great book of the house';
const HIDDEN: Line[] = [
  { id: 'pass', name: 'Ferry pass, forged', itemId: 'chalk', price: { gp: 551 }, special: true },
  { id: 'name', name: 'A name for the drowned', price: { gp: 662 }, special: true },
];
const LINES: Line[] = [
  { id: 'letter', name: 'Letter, written', price: { gp: 1 }, per: 'page', note: 'In a fair hand, on paper made from reeds.' },
  { id: 'reading', name: 'Letter, read aloud', price: { sp: 5 }, per: 'page' },
  { id: 'look', name: 'Item, looked over', price: { gp: 2 }, per: 'item', onItem: true, note: 'The scribe keeps the item until the lamps are lit again.' },
  { id: 'copy', name: 'Map, copied', price: { from: { gp: 20 }, to: { gp: 60 } }, note: 'On vellum, with the roads as they were before the flood.' },
  { id: 'deed', name: 'Deed, drawn up', price: 'By the length and the haste', note: 'With two witnesses, who sign it at the desk.' },
  { id: 'advice', name: 'A word of advice', price: { gp: 0 }, note: 'Keep off the weir after dark.' },
  { id: 'rope', name: 'Cord for a bundle', itemId: 'rope', price: { sp: 1 }, per: 'yard' },
];
/** A price that opens with four digits (std-38). */
const ATLAS: Line = { id: 'atlas', name: 'Atlas of the marsh', price: { from: { gp: 1500 }, to: { gp: 4000 } } };
const LONG: Line[] = [
  { id: 'look', name: LONG_LOOK, price: { gp: 2 }, per: 'item', onItem: true, note: 'The scribe keeps the item until the lamps are lit again.' },
  { id: 'letter', name: LONG_SERVICE, price: { gp: 999, sp: 99, cp: 99 }, per: 'page of close writing, with the seal and the ribbon', note: 'In a fair hand.' },
  { id: 'deed', name: 'Deed, drawn up', price: 'By the length, the haste, the number of witnesses and the mood of the scribe that day' },
  { id: 'chalk', name: 'Chalk', itemId: 'chalk', price: { sp: 1 }, per: 'stick' },
];

/** Adds the town and its services, by the GM's and the players' own commands. The caller signs in again. */
export async function addTownServices(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, lines: ServiceLines, options: TownShopOptions & { asked?: AskedState | null; left?: LeftState; noItems?: boolean } = {}): Promise<TownShopWorld> {
  const { campaign, gm, sam, jo, wren } = people;
  const made = await addTownShops(world, people, options);
  const entry = (kind: string, data: Line) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  const house: Line = {
    id: 'ink-house', name: options.long ? 'The Ink House by the Seven Stairs, Where the Old Weir Meets the Ferry Road' : 'The Ink House', key: '7', type: 'location', parentId: 'eel-market', offers: 'service',
    gm: { text: { blocks: [{ id: 'desks', p: 'Three desks stand by the window, and only one of them is in use.' }] } },
  };
  entry('location', house);
  entry('shop', { id: 'old-ink', name: 'Old Ink', locationId: house.id, services: [...(lines === 'none' ? [] : lines === 'long' ? LONG : LINES), ...(options.asked === 'atlas' ? [ATLAS] : []), ...HIDDEN] });
  const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'eel-rules')!.data as { settlement: { services: Line[] } };
  rules.settlement.services.push({ id: 'bones', name: 'Bone reading', kind: 'identify', price: { gp: 3 }, per: 'item', note: 'She throws the bones, and says what she sees.' });

  const registry = createAppRegistry();
  const as = (id: string, role: 'gm' | 'player') => ({ id, roles: { [campaign]: role } }) as CurrentUser;
  const run = async <I, O, T>(user: CurrentUser, command: Command<I, O, T>, input: I): Promise<void> => {
    world.signInAs(user.id);
    const done = await runCommand(registry, world.db, user, command, input);
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  };
  const theGm = as(gm, 'gm');
  const placeRow = (id: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === id && !p.undone)!;
  await run(theGm, showTownPlace, { campaignId: campaign, place: toPlace(placeRow('eel-market') as never, null), entry: { key: SCRIBE, name: house.name, group: 'other' }, shown: true });
  await run(theGm, placeFromPack, { campaignId: campaign, entry: { packId: PACK, packEntryId: house.id, name: house.name, data: house } });
  await run(theGm, showBookRow, { campaignId: campaign, placeId: String(placeRow(house.id).id), group: 1, rowId: 'desks' });
  for (const [player, who] of [[sam, wren], [jo, made.briar]] as const) await run(as(player, 'player'), moveInTown, { campaignId: campaign, who: [{ id: who, campaignId: campaign, ownerUserId: player }], to: SCRIBE });

  // What Wren carries here: a plain thing, a stack, and a thing known by its face alone.
  world.tables.inventory_lines = options.noItems ? world.tables.inventory_lines.filter((l) => l.actor_id !== wren) : world.tables.inventory_lines;
  const line = (id: string, name: string, more: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({ id: `line-${id}`, campaign_id: campaign, actor_id: wren, location_id: null, name, category: 'gear', qty: 1, stack: 1, approval: 'approved', identified: true, item_data: {}, source_entry_id: null, version: 1, ...more });
  if (!options.noItems) {
    line('ring', options.long ? 'Tarnished ring with a band of river pearls and a word that nobody at the ferry can read' : 'Tarnished ring', { identified: false, source_pack_id: PACK, source_entry_id: 'bell-ring' });
    entry('item', { id: 'bell-ring', name: options.long ? LONG_TRUTH : TRUTH, category: 'ring', startsUnidentified: true, appearsAs: 'Tarnished ring' });
    line('pass', 'Torn pass');
    line('beads', 'Glass beads', { qty: 12, stack: 20 });
  }
  const states = options.left === 'each' ? (['waiting', 'day', 'ready'] as const) : options.left ? [options.left] : [];
  for (const [n, state] of states.entries()) {
    const buyer = { id: wren, campaignId: campaign, ownerUserId: sam };
    world.signInAs(sam);
    const services = await loadOpenServices(world.db, { campaignId: campaign, who: wren, key: SCRIBE });
    const row = services?.services?.rows.find((r) => r.onItem);
    if (!row?.price) throw new Error('No service on an item is here');
    await run(as(sam, 'player'), leaveItem, { buyer, key: SCRIBE, ref: row.ref, price: row.price, line: { id: ['line-ring', 'line-pass', 'line-beads'][n]! } });
    const item = world.tables.town_left_items.at(-1)!;
    const set = { waiting: null, day: { days: 2, answer: EARLY_ANSWER }, ready: { days: 0, answer: ANSWER }, silent: { days: 0, answer: '' } }[state];
    if (set) await run(theGm, setReady, { item: { id: String(item.id), campaignId: campaign, ownerUserId: sam }, ...set });
  }
  for (const one of options.asked ? ASKED[options.asked] : []) {
    const { price } = one;
    const what = 'words' in one ? { words: one.words } : { ref: serviceRowId('old-ink', one.ref) };
    await run(as(sam, 'player'), askForService, { buyer: { id: wren, campaignId: campaign, ownerUserId: sam }, key: SCRIBE, ...what });
    const { id, version } = world.tables.requests.at(-1)!;
    if (price !== undefined) await run(theGm, answerServiceAsk, { ask: { id: String(id), version: Number(version), campaignId: campaign, ownerUserId: null }, price });
  }
  return made;
}
