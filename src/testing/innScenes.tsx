// The two pop-ups of an inn for the layout checks (#2269; tests/layout/innPopUp.spec.ts), on the invented lake town of
// layoutTownPage.ts. No screen of the app opens them until #2256, so each is drawn alone, inside the wrappers that the
// player's and the GM's Scene put round a pop-up. Invented names and words only (hard rule 2).
//   ?inn=player | gm
//   &state=…   the player's: taken (by the day), ahead (paid in advance), shared (another pays), elsewhere (a room in
//              another inn), away (a room in another inn that another pays), short (one coin), food (no room to let), rooms (no food), noways (the setting names no way to
//              pay), crowd (eight share a room of nine beds), alone (a room for two, and nobody else in the town), long (long names and high prices), empty (nothing); the GM's: food, rooms, long, empty, resting (Wren sleeps till dawn)
//   &read=wait | fail | offline | closed (the inn is not in the pack any more)
//   &people=wait | fail   the same for who is in the town, which Share the room reads
//   &refuse=gone | price | asked   what a request that pays is answered: the row is gone, has another price, or is an Ask now
import type { ReactNode } from 'react';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { GmInnPopUp } from '../app/GmInnPopUp.tsx';
import { InnPopUp } from '../app/InnPopUp.tsx';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { serviceRowId } from '../modules/expedition/bookRowShows.ts';
import { toPlace } from '../modules/expedition/placePlay.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import { shareRoom, takeRoom, type RoomAsk } from '../modules/requests/townInn.ts';
import { restHere } from '../modules/requests/townRest.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ScenePopUpScope, SheetScope } from '../ui/Dialog.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { addTownPage } from './layoutTownPage.ts';

const PACK = 'pack-lake';
const HOST = 'bell-host';
const INN = 'place:lake-inn';
const OTHER_INN = 'place:lake-lodge';
const line = (id: string, name: string, price: unknown, more: Record<string, unknown> = {}) => ({ id, name, price, ...more });
const room = (id: string, name: string, price: unknown, more: Record<string, unknown> = {}) => line(id, name, price, { innList: 'lodging', ...more });

const ROOMS = [
  room('floor', 'Common room floor', { bit: 5 }),
  room('shared', 'Shared room', { heron: 4 }, { sleeps: 2 }),
  room('attic', 'The attic', { heron: 8 }, { note: 'Under the thatch. The window opens on the lake.' }),
  room('end', 'The end room', 'Ask the keeper'),
];
const FOOD = [
  line('perch', 'Smoked perch and turnips', { heron: 3 }, { note: 'Caught this morning, or so she says.' }),
  line('side', 'Bread and pickled reed', { heron: 2 }),
  line('bath', 'Bath in a private room', { heron: 5 }, { note: 'A copper tub, and a screen to stand behind.' }),
  line('stable', 'Stabling and fodder', { heron: 4 }, { per: 'night' }),
  line('water', 'Well water', { bit: 0 }),
  line('black', 'Black bell brandy', { crown: 1 }, { special: true, itemId: 'black-brandy', innList: 'food' }),
  line('green', 'Drowner’s green', { crown: 10 }, { special: true, itemId: 'drowners-green', innList: 'food' }),
];
const LONG = 'The long loft over the boathouse with seven hammocks, a stove and a view of the drowned causeway';

function linesOf(state: string) {
  if (state === 'empty') return [];
  if (state === 'food') return [...FOOD, line('feast', 'A feast for the whole house', 'Ask the keeper')];
  if (state === 'rooms') return ROOMS;
  if (state === 'crowd') return [...ROOMS, room('loft', 'The long loft', { heron: 99 }, { sleeps: 9 }), ...FOOD];
  if (state !== 'long') return [...ROOMS, ...FOOD];
  return [
    room('long', LONG, { crown: 999, heron: 11, bit: 99 }, { sleeps: 7, per: 'night' }),
    room('word', 'Sluicekeeperswidowslodgingsovertheweir', { bit: 1 }, { sleeps: 1 }),
    line('feast', 'The Reeve’s own feast for a table of twelve, with eel in nine sauces and a song at the end', { crown: 101, heron: 9 }, { per: 'table', note: 'Ask a day ahead.' }),
    line('cup', 'Cup', { bit: 1 }),
  ];
}

/** Adds the inn to the lake town, puts people in it, and answers the pop-up to draw. */
export async function innScene(world: FakeWorld, { campaign, gm, sam, jo, wren }: Record<'campaign' | 'gm' | 'sam' | 'jo' | 'wren', string>, query: URLSearchParams): Promise<ReactNode> {
  const state = query.get('state') ?? '';
  await addTownPage(world, { campaign, gm }, new URLSearchParams('townPage=inn&between=1'));
  const registry = createAppRegistry();
  const as = async <I, T, O>(id: string, command: Command<I, T, O>, input: I): Promise<O> => {
    world.signInAs(id);
    const done = await runCommand(registry, world.db, { id, roles: { [campaign]: id === gm ? 'gm' : 'player' } } as CurrentUser, command, input);
    if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
    return done.value;
  };
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  entry('location', { id: 'lake-lodge', name: 'The Eel Lodge', type: 'location', parentId: 'lake-town', offers: 'lodging' });
  entry('shop', { id: HOST, name: 'Widow Tamsel', locationId: 'lake-inn', services: linesOf(state) });
  entry('shop', { id: 'lodge-host', name: 'Old Moss', locationId: 'lake-lodge', services: [room('hammock', 'Hammock by the stove', { heron: 1 }, { sleeps: 2 })] });
  entry('item', { id: 'black-brandy', name: 'Black bell brandy', category: 'drink', description: 'It tastes of smoke and bells.' });
  entry('item', { id: 'drowners-green', name: 'Drowner’s green', category: 'drink', description: 'Two cups, and the lake looks shallow.' });
  entry('rulesSet', {
    id: 'lake-rules',
    name: 'Lake rules',
    currency: [
      { key: 'crown', label: 'crowns', unitName: 'crown', pluralName: 'crowns', valueInBase: 1000 },
      { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 100 },
      { key: 'bit', label: 'bits', unitName: 'bit', pluralName: 'bits', valueInBase: 1 },
    ],
    ...(state === 'noways' ? {} : { betweenAdventures: { lodging: { pay: ['byDay', 'inAdvance', 'afterwards'] } } }),
  });

  const briar = world.addCharacter(campaign, 'Briar of the Nine Wet Steps', { ownerId: jo, approval: 'approved' });
  world.tables.purses = world.tables.purses.filter((purse) => purse.actor_id !== wren);
  for (const [id, coins] of [[wren, state === 'short' ? { bit: 1 } : { crown: 40, heron: 60, bit: 90 }], [briar, { crown: 40 }]] as const)
    world.tables.purses.push({ id: `purse-inn-${id}`, campaign_id: campaign, actor_id: id, location_id: null, coins, version: 1 });
  const town = () => world.tables.places.find((place) => place.campaign_id === campaign && place.pack_entry_id === 'lake-town' && !place.undone)!;
  for (const [key, name] of [[INN, 'The Drowned Bell'], [OTHER_INN, 'The Eel Lodge']] as const) await as(gm, showTownPlace, { campaignId: campaign, place: toPlace(town(), null), entry: { key, name, group: 'other' }, shown: true });

  const guest = (id: string, owner: string) => ({ id, campaignId: campaign, ownerUserId: owner });
  const go = (id: string, owner: string, to: string) => as(owner, moveInTown, { campaignId: campaign, who: [guest(id, owner)], to });
  const take = async (id: string, owner: string, asked: Omit<Extract<RoomAsk, { pay: 'byDay' | 'afterwards' }>, 'buyer'> | Omit<Extract<RoomAsk, { pay: 'inAdvance' }>, 'buyer'>) => {
    const done = await as(owner, takeRoom, { ...asked, buyer: guest(id, owner) } as RoomAsk);
    if (!done.bought) throw new Error(done.message);
    return done.roomId;
  };
  const shared = { key: INN, ref: serviceRowId(HOST, 'shared'), price: { heron: 4 } };
  if (state === 'elsewhere') {
    await go(wren, sam, OTHER_INN);
    await take(wren, sam, { key: OTHER_INN, ref: serviceRowId('lodge-host', 'hammock'), price: { heron: 1 }, pay: 'inAdvance', nights: 3 });
  }
  if (state === 'away') {
    await go(wren, sam, OTHER_INN);
    await go(briar, jo, OTHER_INN);
    await as(jo, shareRoom, { payer: guest(briar, jo), roomId: await take(briar, jo, { key: OTHER_INN, ref: serviceRowId('lodge-host', 'hammock'), price: { heron: 1 }, pay: 'byDay' }), sharerIds: [wren] });
  }
  await go(wren, sam, INN);
  await go(briar, jo, INN);
  if (state === 'crowd') {
    const names = ['Ash', 'Ashling Marrowmere-of-the-Drowned-Causeway', 'Cy', 'Dov', 'Fern', 'Moss', 'Tansy', 'Yarrow'];
    const others = names.map((name) => world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' }));
    for (const id of others) await go(id, jo, INN);
    const loft = await take(wren, sam, { key: INN, ref: serviceRowId(HOST, 'loft'), price: { heron: 99 }, pay: 'byDay' });
    await as(sam, shareRoom, { payer: guest(wren, sam), roomId: loft, sharerIds: others });
  }
  if (query.get('more')) for (const name of ['Ash', 'Moss']) await go(world.addCharacter(campaign, name, { ownerId: jo, approval: 'approved' }), jo, INN);
  if (state === 'alone') {
    for (const actor of world.tables.actors) if (actor.campaign_id === campaign && actor.id !== wren) actor.status = 'archived';
    await take(wren, sam, { ...shared, pay: 'byDay' });
  }
  if (state === 'taken') await take(wren, sam, { ...shared, pay: 'byDay' });
  if (state === 'ahead') await take(wren, sam, { ...shared, pay: 'inAdvance', nights: 4 });
  if (state === 'shared' || (query.get('inn') === 'gm' && state === '')) await as(jo, shareRoom, { payer: guest(briar, jo), roomId: await take(briar, jo, { ...shared, pay: 'byDay' }), sharerIds: [wren] });
  if (state === 'long') await take(briar, jo, { key: INN, ref: serviceRowId(HOST, 'long'), price: { crown: 999, heron: 11, bit: 99 }, pay: 'byDay' });

  if (state === 'resting') {
    await take(wren, sam, { ...shared, pay: 'byDay' });
    await as(sam, restHere, { guest: guest(wren, sam), kind: 'sleep' });
  }

  const refused = { gone: { code: 'GR427', message: "That isn't here now. You paid nothing." }, price: { code: 'GR426', message: 'The price is different now. You paid nothing.', details: '{"price":{"heron":9}}' }, coins: { code: 'GR425', message: 'You have too little coin.', details: '{"missing":{}}' }, asked: { code: 'GR426', message: 'Ask your GM about the price. You paid nothing.', details: '{"price":null}' } }[query.get('refuse') ?? ''];
  if (refused) {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    const paying = ['take_town_room', 'buy_at_town_inn'];
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (paying.includes(name) ? Promise.resolve({ data: null, error: refused }) : rpc(name, args)) });
  }
  const held = query.get('read');
  if (held === 'closed') world.tables.library_entries = world.tables.library_entries.filter((one) => one.id !== 'entry-lake-inn');
  if (held === 'offline') Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
  for (const [how, read] of [[held, 'town_inn_for_'], [query.get('people'), 'town_whereabouts']] as const) {
    if (how !== 'wait' && how !== 'fail') continue;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    const answer = how === 'wait' ? new Promise(() => undefined) : Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name.startsWith(read) ? answer : rpc(name, args)) });
  }

  const asGm = query.get('inn') === 'gm';
  const reader = asGm ? gm : sam;
  world.signInAs(reader);
  const user = { id: reader, roles: { [campaign]: asGm ? 'gm' : 'player' } } as CurrentUser;
  const inn = world.tables.places.find((place) => place.campaign_id === campaign && place.pack_entry_id === 'lake-inn' && !place.undone)!;
  const popUp = asGm ? (
    <GmInnPopUp db={world.db} user={user} campaignId={campaign} townId={String(town().id)} place={{ key: INN, placeId: String(inn.id), make: () => Promise.resolve({ ok: true, value: { id: String(inn.id) } }) }} onClose={() => undefined} />
  ) : (
    <InnPopUp db={world.db} user={user} campaignId={campaign} placeKey={INN} character={{ id: wren, name: 'Wren', ownerUserId: sam }} onClose={() => undefined} />
  );
  return (
    <ToastHost>
      <main>
        <h1>The Drowned Bell</h1>
        <SheetScope.Provider value={!asGm}>
          <ScenePopUpScope.Provider value>
            <BookFaces>{popUp}</BookFaces>
          </ScenePopUpScope.Provider>
        </SheetScope.Provider>
      </main>
    </ToastHost>
  );
}
