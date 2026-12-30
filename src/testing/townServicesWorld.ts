// The services that the services' pop-ups are pictured with (#2264; tests/layout/townServices.spec.ts), added to the town of
// the shop's pictures (townShopWorld.ts): a scribe's house where Wren and Briar stand, and a common service of the
// setting. Every name is invented (hard rule 2).
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import type { FakeWorld } from './fakeDb.ts';
import { addTownShops, type TownShopOptions, type TownShopWorld } from './townShopWorld.ts';

const PACK = 'pack-eel-market';
export const SCRIBE = 'place:ink-house';
export const BONES = 'service:bones';
/** What no player may read: the hidden lines and their prices. */
export const SERVICE_SECRETS = ['Ferry pass, forged', '551', 'A name for the drowned', '662'];
export const LONG_SERVICE = 'A letter of passage written, sealed and carried by hand to the ferry road before the morning bell';

type Line = Record<string, unknown> & { id: string; name: string };
/** `long`: longer names and prices; `none`: the hidden lines alone. */
export type ServiceLines = 'long' | 'none' | null;
const HIDDEN: Line[] = [
  { id: 'pass', name: 'Ferry pass, forged', itemId: 'chalk', price: { gp: 551 }, special: true },
  { id: 'name', name: 'A name for the drowned', price: { gp: 662 }, special: true },
];
const LINES: Line[] = [
  { id: 'letter', name: 'Letter, written', price: { gp: 1 }, per: 'page', note: 'In a fair hand, on paper made from reeds.' },
  { id: 'reading', name: 'Letter, read aloud', price: { sp: 5 }, per: 'page' },
  { id: 'copy', name: 'Map, copied', price: { from: { gp: 20 }, to: { gp: 60 } } },
  { id: 'deed', name: 'Deed, drawn up', price: 'By the length and the haste' },
  { id: 'advice', name: 'A word of advice', price: { gp: 0 }, note: 'Keep off the weir after dark.' },
  { id: 'rope', name: 'Cord for a bundle', itemId: 'rope', price: { sp: 1 }, per: 'yard' },
];
const LONG: Line[] = [
  { id: 'letter', name: LONG_SERVICE, price: { gp: 999, sp: 99, cp: 99 }, per: 'page of close writing, with the seal and the ribbon', note: 'In a fair hand.' },
  { id: 'deed', name: 'Deed, drawn up', price: 'By the length, the haste, the number of witnesses and the mood of the scribe that day' },
  { id: 'chalk', name: 'Chalk', itemId: 'chalk', price: { sp: 1 }, per: 'stick' },
];

/** Adds the town and its services, by the GM's and the players' own commands. The caller signs in again. */
export async function addTownServices(world: FakeWorld, people: { campaign: string; gm: string; sam: string; jo: string; wren: string }, lines: ServiceLines, options: TownShopOptions = {}): Promise<TownShopWorld> {
  const { campaign, gm, sam, jo, wren } = people;
  const made = await addTownShops(world, people, options);
  const entry = (kind: string, data: Line) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  const house: Line = {
    id: 'ink-house', name: options.long ? 'The Ink House by the Seven Stairs, Where the Old Weir Meets the Ferry Road' : 'The Ink House', key: '7', type: 'location', parentId: 'eel-market', offers: 'service',
    gm: { text: { blocks: [{ id: 'desks', p: 'Three desks stand by the window, and only one of them is in use.' }] } },
  };
  entry('location', house);
  entry('shop', { id: 'old-ink', name: 'Old Ink', locationId: house.id, services: [...(lines === 'none' ? [] : lines === 'long' ? LONG : LINES), ...HIDDEN] });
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
  return made;
}
