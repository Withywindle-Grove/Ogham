// Move to on an item's sheet (spec pack-tab-lists-and-rules, An item's sheet, A container's sheet; pt-8, pt-17, pt-18;
// critique finding 4; frames 85-B1, 85-B2; LR-7, #1028). Seam A. Purposes, in plain words:
//   An item lists only this character's places: worn or in hand where its slot lets it, Carried loose, each container,
//   then the Party stash; the place it is in comes first and is marked.
//   A thing with no slot has no Worn or In hand; armour is Worn; a thing for the hand is In hand.
//   A container that cannot take the thing is still listed, with why: the wrong kind, or full. The one it is in never is.
//   A container is moved to Worn (or In hand) and the Party stash, never Carried loose and never into another container;
//   where it is now still comes first and marked, Carried loose included.
//   Without a Party stash there is no stash place; the stash's own lines have no places at all.
// Invented names and numbers only (hard rule 2); whole numbers (hard rule 8).
import { describe, expect, it } from 'vitest';
import type { InventoryLine, NamedCarrier } from './inventory.ts';
import { moveToPlaces, type MovePlace } from './moveToPlaces.ts';
import { heldIn, roomLeft } from './packView.ts';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-saltmere',
  actorId: 'actor-wenna',
  locationId: null,
  libraryEntryId: null,
  name,
  category: 'gear',
  weightCoin: null,
  slots: null,
  stack: 1,
  qty: 1,
  containerLineId: null,
  version: 1,
  equipped: false,
  howGot: 'found',
  cost: '',
  notes: '',
  details: {},
  sourcePackId: null,
  sourceEntryId: null,
  chargesLeft: null,
  chargesHidden: false,
  chargesUsed: 0,
  spentShown: false,
  pinned: false,
  atHandHidden: false,
  approval: 'approved',
  perUnits: 1,
  baseArmourId: null,
  ...extra,
});

const WENNA = { actorId: 'actor-wenna', locationId: null, name: 'Wenna Rook', campaignId: 'campaign-saltmere' } as unknown as NamedCarrier;
const STASH = { actorId: null, locationId: 'stash-1', name: 'Party stash', campaignId: 'campaign-saltmere' } as unknown as NamedCarrier;

const words = (places: MovePlace[]) =>
  places.map((p) => `${p.kind === 'container' ? p.line.name : p.kind === 'equip' ? p.words : p.kind === 'loose' ? 'Carried loose' : 'Party stash'}${p.current ? ' (here)' : ''}${p.kind === 'container' && p.why ? ` [${p.why}]` : ''}`);

describe('Move to: the places this character has (pt-8, finding 4)', () => {
  const backpack = line('Backpack', { weightCoin: 20, details: { container: { capacityCoin: 400 } } });
  const pouch = line('Belt pouch', { weightCoin: 1, details: { container: { capacityCoin: 50 } } });
  const quiver = line('Quiver', { weightCoin: 5, details: { container: { capacityCount: 24, holds: ['ammunition'] } } });

  it('lists a rope in the backpack: the backpack first and marked, then Carried loose, the other containers, the stash', () => {
    const rope = line('Coil of rope', { weightCoin: 25, containerLineId: backpack.id });
    const lines = [backpack, pouch, quiver, rope];
    expect(words(moveToPlaces(rope, lines, 'coin', { carrier: WENNA, stash: STASH }))).toEqual([
      'Backpack (here)',
      'Carried loose',
      'Belt pouch',
      'Quiver [kind]',
      'Party stash',
    ]);
  });

  it('gives armour Worn and a thing for the hand In hand; a thing with no slot neither', () => {
    const coat = line('Quilted coat', { weightCoin: 100, details: { slot: 'armour' } });
    const knife = line('Eel knife', { weightCoin: 10, equipped: true, details: { slot: 'hand' } });
    const ladle = line('Copper ladle', { weightCoin: 5 });
    const lines = [coat, knife, ladle];
    expect(words(moveToPlaces(coat, lines, 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)', 'Worn']);
    expect(words(moveToPlaces(knife, lines, 'coin', { carrier: WENNA, stash: null }))).toEqual(['In hand (here)', 'Carried loose']);
    expect(words(moveToPlaces(ladle, lines, 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)']);
  });

  it('says a full container is full, and never says it of the one the thing is in', () => {
    const tiny = line('Snuff box', { weightCoin: 1, details: { container: { capacityCoin: 10 } } });
    const stone = line('Whetstone', { weightCoin: 8, containerLineId: tiny.id });
    const anvil = line('Small anvil', { weightCoin: 300 });
    const lines = [tiny, stone, anvil];
    expect(words(moveToPlaces(anvil, lines, 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)', 'Snuff box [full]']);
    expect(words(moveToPlaces(stone, lines, 'coin', { carrier: WENNA, stash: null }))).toEqual(['Snuff box (here)', 'Carried loose']);
  });

  it('takes arrows into the quiver that holds their kind', () => {
    const arrows = line('Reed arrows', { category: 'ammunition', qty: 18, stack: 24, weightCoin: 1 });
    expect(words(moveToPlaces(arrows, [quiver, arrows], 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)', 'Quiver']);
  });
});

describe('Move to: a container moves with all in it (pt-18)', () => {
  it('a worn backpack goes Worn (here), then the stash; never Carried loose or into another container', () => {
    const backpack = line('Backpack', { weightCoin: 20, equipped: true, details: { slot: 'worn', container: { capacityCoin: 400 } } });
    const sack = line('Sack', { weightCoin: 1, details: { container: { capacityCoin: 600 } } });
    expect(words(moveToPlaces(backpack, [backpack, sack], 'coin', { carrier: WENNA, stash: STASH }))).toEqual(['Worn (here)', 'Party stash']);
  });

  it('a sack carried loose shows Carried loose (here) first, then Worn and the stash', () => {
    const sack = line('Sack', { weightCoin: 1, details: { slot: 'worn', container: { capacityCoin: 600 } } });
    expect(words(moveToPlaces(sack, [sack], 'coin', { carrier: WENNA, stash: STASH }))).toEqual(['Carried loose (here)', 'Worn', 'Party stash']);
  });

  // The row's own words decide (`wornText`): a worn slot is Worn; a hand slot, or none, is In hand, so the list and the
  // sheet never disagree.
  it('a container for the hand, or with no slot, is In hand', () => {
    const basket = line('Eel basket', { weightCoin: 10, details: { slot: 'hand', container: { capacityCoin: 200 } } });
    const crate = line('Crate', { weightCoin: 30, details: { container: { capacityCoin: 500 } } });
    expect(words(moveToPlaces(basket, [basket], 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)', 'In hand']);
    expect(words(moveToPlaces(crate, [crate], 'coin', { carrier: WENNA, stash: null }))).toEqual(['Carried loose (here)', 'In hand']);
  });
});

describe("a container's sheet: what it holds (85-B2)", () => {
  // Purpose: past its most the container's line says what it truly holds ("520 of 400"), while room left stays 0.
  it('says what it holds past its most, and room left stays 0', () => {
    const sack = line('Sack', { weightCoin: 1, details: { container: { capacityCoin: 400 } } });
    const anvil = line('Small anvil', { weightCoin: 520, containerLineId: sack.id });
    expect(heldIn(sack, [sack, anvil], 'coin')).toEqual({ held: 520, of: 400 });
    expect(roomLeft(sack, [sack, anvil], 'coin')).toEqual({ left: 0, of: 400 });
    expect(heldIn(line('Bundle'), [], 'coin')).toBeNull();
  });
});

describe('Move to: whose places', () => {
  it('has no places for the stash’s own lines', () => {
    const kettle = line('Kettle', { actorId: null, locationId: 'stash-1' });
    expect(moveToPlaces(kettle, [kettle], 'coin', { carrier: STASH, stash: STASH })).toEqual([]);
  });
});
