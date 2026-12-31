// Ask for… at a pack's shop, on the real database (ticket #288; review of #281, Spec 7; docs/specs/town-rest.md, Testing
// Decisions). The stand-in's cases are in src/modules/requests/askFor.test.ts and src/app/townRequests.test.tsx; a
// setting's shop is in dec-16-tc12-ask-at-once.test.ts. No migration. TEST project or a local database; invented names.
//
// The world: a pack with the town of Eelwick and its shop, the Reed Market. The party starts in the town, and the GM
// shows the market in the town's list. A pack's shop has a `place:<entry id>` key.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, loadReadablePlaceEntry } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { setStock } from '../../src/modules/requests/shopStock.ts';
import { askFor } from '../../src/modules/requests/townRequests.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TOWN = 'eelwick';
const MARKET = 'reed-market';
const SHOP = `place:${MARKET}`;
const OIL = 'marsh-oil';
const TRAP = 'marsh-eel-trap';

/** The shop's place, made from its pack as the GM's screen makes it (`place.fromPack`). */
async function makePlace(entryId: string) {
  const entry = await loadReadablePlaceEntry(asDb(world.gm), packId, entryId);
  if (!entry) throw new Error(`No entry ${entryId}.`);
  return as(world.gm, placeFromPack, { campaignId: world.campaignId, entry });
}

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Eelwick and its market', version: '0.1' },
      locations: [
        { id: TOWN, name: 'Eelwick', type: 'site', settlement: { size: 'town', population: 200 } },
        { id: MARKET, name: 'The Reed Market', type: 'area', parentId: TOWN, key: '3' },
      ],
      shops: [{ id: 'reed-market-shop', name: 'The Reed Market', locationId: MARKET }],
      items: [
        { id: OIL, name: 'Marsh oil', category: 'gear', value: { herons: 2 }, availability: { chance: '3-in-6' } },
        { id: TRAP, name: 'Eel trap', category: 'gear', value: { herons: 4 }, availability: { chance: 'always' } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const town = await makePlace(TOWN);
  const trip = await as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon', placeId: town.id });
  const visit = (await loadGroupPlaces(asDb(world.gm), world.campaignId, trip.id))!.get(1)!;
  await as(world.gm, showTownPlace, { campaignId: world.campaignId, place: visit.place!, entry: { key: SHOP, name: 'The Reed Market', group: 'shop' }, shown: true, visitId: visit.id });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const flip = (itemId: string, answer: 'in' | 'out') => as(world.gm, setStock, { campaignId: world.campaignId, serviceId: SHOP, itemId, day: 1, answer });
/** Wren's player asks for the thing at the market: the request's status and answer, and the same as stored. */
async function ask(itemId: string) {
  const { id, status, answer } = await as(world.playerA, askFor, {
    character: { id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id },
    text: `${itemId}, 3. The Reed Market`,
    day: 1,
    prompt: { serviceId: SHOP, shop: '3. The Reed Market', itemId, item: itemId, price: '' },
  });
  const stored = must(await world.playerA.db.from('requests').select('status, answer').eq('id', id).single());
  expect(stored).toEqual({ status, answer });
  return { status, answer };
}
const WAITS = { status: 'waiting', answer: null };
const inStock = (price: string) => ({ status: 'answered', answer: { kind: 'buy', result: 'inStock', price, note: '' } });
const NOT_HERE = { status: 'answered', answer: { kind: 'buy', result: 'notHere', price: '', note: '' } };

describe("an ask at a pack's shop (#288)", () => {
  // Purpose: a stock flip at a pack's shop answers the next ask at once, in or out, as soon as the shop's place exists in
  // the campaign; before that the same ask at the same shown shop waits for the GM.
  it("a stock flip answers the next ask at once, once the shop's place exists", async () => {
    await flip(OIL, 'in');
    expect(await ask(OIL)).toEqual(WAITS);
    await makePlace(MARKET);
    expect(await ask(OIL)).toEqual(inStock('2 herons'));
    await flip(OIL, 'out');
    expect(await ask(OIL)).toEqual(NOT_HERE);
    await flip(OIL, 'in');
    expect(await ask(OIL)).toEqual(inStock('2 herons'));
  });

  // Purpose: at a pack's shop only the GM's stored answer counts. A thing "Always to be had" with none waits for the GM
  // (at a setting's shop it would be answered at once); the GM's flip is what answers it.
  it('a thing "Always to be had" with no stored answer waits for the GM', async () => {
    await makePlace(MARKET);
    expect(await ask(TRAP)).toEqual(WAITS);
    await flip(TRAP, 'in');
    expect(await ask(TRAP)).toEqual(inStock('4 herons'));
  });
});
