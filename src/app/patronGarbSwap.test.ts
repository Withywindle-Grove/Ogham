// The patron's garb swap on its own (patronGarbSwap.ts; pt-6, pt-11, gs-1 to gs-5, #727), against the fake database:
// Change patron on the review takes the old patron's free garb out and puts the new one's in, over several saves that
// can each fail. One test per way it can stop half way, and the case where the new garb meets a same-name stack the
// player already owned. Invented names and items. Purposes:
//   With every save going through, the old patron's garb leaves, the new one's arrives, and the record names it.
//   When the record can't be cleared first, nothing in the pack moves and the record still names the old garb.
//   When the old garb can't come out, the record is already without it, so a later try never takes the player's own.
//   When a later piece of the new garb can't go in, the pieces that did go in come back out; a try after gives it whole.
//   When the record can't be written at the end, everything just put in comes back out; a try after finishes the swap.
//   Each failure hands back the record as it is really saved, so a walk on to Gear starts from the truth.
//   A same-name stack of the player's own is left exactly as it was when the swap fails: beside it on a draft (a
//   character waiting for approval keeps its lines apart), and when the garb joined it (an approved character).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { addItem, type CarrierRef } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { copyOf } from './itemCopy.ts';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { swapPatronGarb } from './patronGarbSwap.ts';
import { registry } from './services.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const HERON = { id: 'ex-patron-heron', name: 'The Still Heron', holyGarb: [{ atSpellLevel: 0, text: 'A reed-grey stole', itemIds: ['ex-garb-stole'] }] };
const MOTHER = {
  id: 'ex-patron-reed-mother',
  name: 'The Reed Mother',
  holyGarb: [{ atSpellLevel: 0, text: 'A rush cloak and a rush taper', itemIds: ['ex-garb-cloak', 'ex-garb-taper'] }],
};
const ITEMS = [
  { id: 'ex-garb-stole', name: 'Reed-grey stole', category: 'clothing', weightCoin: 10 },
  { id: 'ex-garb-cloak', name: 'Rush cloak', category: 'clothing', weightCoin: 10 },
  // Carried several to a slot, so a same-name stack can take it in.
  { id: 'ex-garb-taper', name: 'Rush taper', category: 'gear', weightCoin: 1, stack: 10 },
];

let world: FakeWorld;
let user: CurrentUser;
let setting: CampaignSetting;
let tam: CharacterRef;
let carrier: CarrierRef;

beforeEach(() => {
  forgetCampaignSetting();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A campaign with one pack (a class, two patrons and their garb), Sam's character Tam in it, and the setting read. */
async function setUp(approval: 'draft' | 'approved' = 'draft') {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  world.tables.campaign_packs.push({ id: 'link-pack-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name), data });
  entry('class', { id: 'marsh-chaplain', name: 'Marsh Chaplain' });
  for (const patron of [HERON, MOTHER]) entry('patron', patron);
  for (const item of ITEMS) entry('item', item);
  world.signInAs(sam);
  user = { id: sam, roles: { [campaign]: 'player' } };
  const id = world.addCharacter(campaign, 'Tam', { ownerId: sam, approval });
  tam = { id, campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval, archived: false };
  carrier = { campaignId: campaign, actorId: id, locationId: null, ownerUserId: sam, archived: false };
  setting = (await loadCampaignSetting(world.db, sam, campaign))!;
  expect(setting).toBeTruthy();
}

/** Puts an item from the pack into Tam's pack, as Add item does; the line it landed on. */
async function put(itemId: string, qty: number, howGot: 'found' | 'bought') {
  const item = setting.items.find((e) => e.packEntryId === itemId)!;
  const done = await runCommand(registry, world.db, user, addItem, { carrier, item: copyOf(item), qty, howGot, containerLineId: null, equipped: false });
  if (!done.ok) throw new Error(done.message);
  return done.value.id;
}

const actor = () => world.tables.actors.find((a) => a.id === tam.id)!;
const creation = () => actor().creation as Record<string, unknown>;
/** Tam's pack: each line's name and count. */
const pack = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam.id).map((l) => ({ id: String(l.id), name: String(l.name), qty: Number(l.qty) }));
const countOf = (name: string) => pack().filter((l) => l.name === name).reduce((n, l) => n + l.qty, 0);

/**
 * The heron's stole given (one), then the patron changed to the Reed Mother on the record, as Change patron on the
 * review leaves it before the swap runs. `stoles`: how many stoles the line holds (the player may have added more).
 */
async function heronGarbThenMother(stoles = 1) {
  const stole = await put('ex-garb-stole', 1, 'found');
  world.tables.inventory_lines.find((l) => l.id === stole)!.qty = stoles;
  actor().creation = {
    patron: { id: MOTHER.id, name: MOTHER.name },
    patronGarb: { patron: HERON.id, lines: [{ id: stole, qty: 1 }], items: ['ex-garb-stole'] },
  };
  return stole;
}

const swap = () => swapPatronGarb(world.db, user, setting, tam, { level: 1, classRef: 'marsh-chaplain', raceRef: null }, [], true);

/**
 * From here on the fake database refuses, as a lost connection does, each write `refuse` picks (by table, by insert,
 * update or delete, and by what is written).
 */
function refuseWhen(refuse: (table: string, method: 'insert' | 'update' | 'delete', value: unknown) => boolean) {
  const lost = { data: null, error: { message: 'Failed to fetch' } };
  // Any chain on a refused write ends in the lost connection.
  const dead: unknown = new Proxy(
    {},
    { get: (_target, key) => (key === 'then' ? (resolve: (value: unknown) => void) => resolve(lost) : () => dead) },
  );
  const from = world.db.from.bind(world.db);
  return vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table as never) as unknown as Record<string, (value?: unknown) => unknown>;
    for (const method of ['insert', 'update', 'delete'] as const) {
      const real = query[method]?.bind(query);
      if (real) query[method] = (value?: unknown) => (refuse(table, method, value) ? dead : real(value));
    }
    return query;
  }) as unknown as typeof world.db.from);
}

/** Refuses Tam's nth record write (1: the clearing write, 2: the final one). */
function refuseRecordWrite(nth: number) {
  let writes = 0;
  return refuseWhen((table, method, value) => table === 'actors' && method === 'update' && typeof value === 'object' && value !== null && 'creation' in value && ++writes === nth);
}

describe("the patron's garb swap (patronGarbSwap.ts, #727)", () => {
  it("takes the old patron's garb out, puts the new one's in, and the record names it", async () => {
    await setUp();
    await heronGarbThenMother();
    const result = await swap();
    expect(result.ok).toBe(true);
    expect(countOf('Reed-grey stole')).toBe(0);
    expect(countOf('Rush cloak')).toBe(1);
    expect(countOf('Rush taper')).toBe(1);
    const garb = creation().patronGarb as { patron: string; lines: { id: string; qty: number }[]; items: string[] };
    expect(garb.patron).toBe(MOTHER.id);
    expect(garb.lines.map((l) => l.qty)).toEqual([1, 1]);
    expect(garb.items).toEqual(['ex-garb-cloak', 'ex-garb-taper']);
    expect(result.creation).toEqual(creation());
  });

  // Purpose (#2686): one shield at most: garb that is a shield goes in hand while none is held, and is carried beside one.
  it.each([
    { held: false, inHand: ['Rush cloak'] },
    { held: true, inHand: ['Rush taper'] },
  ])('gives a shield as garb with a shield in hand: $held', async ({ held, inHand }) => {
    await setUp();
    await heronGarbThenMother();
    const cloak = setting.items.find((e) => e.packEntryId === 'ex-garb-cloak')!;
    cloak.data = { ...cloak.data, slot: 'shield' };
    if (held) {
      const own = await put('ex-garb-taper', 1, 'bought');
      Object.assign(world.tables.inventory_lines.find((l) => l.id === own)!, { equipped: true, item_data: { slot: 'shield' } });
    }
    expect((await swap()).ok).toBe(true);
    expect(world.tables.inventory_lines.filter((l) => l.actor_id === tam.id && l.equipped).map((l) => l.name)).toEqual(inHand);
    expect(countOf('Rush cloak')).toBe(1);
  });

  // Purpose (#1986): old garb the Gear step still owed the pack is owed no more, so it never comes in beside the new one;
  // what else is owed stays.
  it("drops the old patron's garb that had not gone in yet", async () => {
    await setUp();
    actor().creation = {
      patron: { id: MOTHER.id, name: MOTHER.name },
      patronGarb: { patron: HERON.id, lines: [{ id: 'stole-1', qty: 1 }], items: ['ex-garb-stole'] },
      gearOwed: [{ steps: [['+', 'stole-1', 'ex-garb-stole', 1, 0]] }, { cost: '1 gp', steps: [['+', 'rope-1', 'ex-rope', 1, 0]] }],
    };
    expect((await swap()).ok).toBe(true);
    expect(creation().gearOwed).toEqual([{ cost: '1 gp', steps: [['+', 'rope-1', 'ex-rope', 1, 0]] }]);
    expect([countOf('Reed-grey stole'), countOf('Rush cloak')]).toEqual([0, 1]);
  });

  it('moves nothing in the pack when the record cannot be cleared first', async () => {
    await setUp();
    const stole = await heronGarbThenMother();
    const before = structuredClone(creation());
    refuseRecordWrite(1);
    const result = await swap();
    expect(result.ok).toBe(false);
    expect(pack()).toEqual([{ id: stole, name: 'Reed-grey stole', qty: 1 }]);
    expect(creation()).toEqual(before);
    expect(result.creation).toEqual(creation());
  });

  it("leaves the record without the old garb when it can't come out, so a later try never takes the player's own", async () => {
    await setUp();
    // The player raised the stole's count to 3: one given, two their own.
    await heronGarbThenMother(3);
    const spy = refuseWhen((table, method) => table === 'inventory_lines' && (method === 'update' || method === 'delete'));
    const first = await swap();
    expect(first.ok).toBe(false);
    expect(countOf('Reed-grey stole')).toBe(3);
    expect(countOf('Rush cloak')).toBe(0);
    expect(creation().patronGarb).toBeUndefined();
    expect(first.creation).toEqual(creation());
    // The connection back: the new garb comes in whole, and no stole is taken (the given one stays, a free extra).
    spy.mockRestore();
    const again = await swap();
    expect(again.ok).toBe(true);
    expect(countOf('Reed-grey stole')).toBe(3);
    expect(countOf('Rush cloak')).toBe(1);
    expect(countOf('Rush taper')).toBe(1);
    expect((creation().patronGarb as { patron: string }).patron).toBe(MOTHER.id);
  });

  it("takes back out what went in when a later piece of the new garb can't go in", async () => {
    await setUp();
    await heronGarbThenMother();
    const spy = refuseWhen((table, method, value) => table === 'inventory_lines' && method === 'insert' && (value as { name?: unknown }).name === 'Rush taper');
    const first = await swap();
    expect(first.ok).toBe(false);
    expect(countOf('Reed-grey stole')).toBe(0);
    expect(countOf('Rush cloak')).toBe(0);
    expect(countOf('Rush taper')).toBe(0);
    expect(creation().patronGarb).toBeUndefined();
    expect(first.creation).toEqual(creation());
    spy.mockRestore();
    const again = await swap();
    expect(again.ok).toBe(true);
    expect(countOf('Rush cloak')).toBe(1);
    expect(countOf('Rush taper')).toBe(1);
    expect((creation().patronGarb as { patron: string }).patron).toBe(MOTHER.id);
  });

  it("takes back out everything just put in when the record can't be written at the end, and a try after finishes", async () => {
    await setUp();
    await heronGarbThenMother();
    const spy = refuseRecordWrite(2);
    const first = await swap();
    expect(first.ok).toBe(false);
    expect(pack()).toEqual([]);
    expect(creation().patronGarb).toBeUndefined();
    expect(first.creation).toEqual(creation());
    spy.mockRestore();
    const again = await swap();
    expect(again.ok).toBe(true);
    expect(countOf('Rush cloak')).toBe(1);
    expect(countOf('Rush taper')).toBe(1);
    expect(again.creation).toEqual(creation());
  });

  it("leaves the player's own same-name stack as it was on a draft, where the garb goes in beside it", async () => {
    await setUp('draft');
    await heronGarbThenMother();
    const own = await put('ex-garb-taper', 2, 'bought');
    refuseRecordWrite(2);
    const result = await swap();
    expect(result.ok).toBe(false);
    expect(pack().filter((l) => l.name === 'Rush taper')).toEqual([{ id: own, name: 'Rush taper', qty: 2 }]);
    expect(countOf('Rush cloak')).toBe(0);
  });

  it("leaves the player's own same-name stack at its count when the garb joined it, then the swap failed", async () => {
    await setUp('approved');
    await heronGarbThenMother();
    const own = await put('ex-garb-taper', 2, 'bought');
    refuseRecordWrite(2);
    const result = await swap();
    expect(result.ok).toBe(false);
    // The garb's taper did join the stack (counted up to 3) before the clean-up took one back out.
    expect(world.tables.events.some((e) => e.target_id === own && (e.after as { qty?: unknown } | null)?.qty === 3)).toBe(true);
    expect(pack().filter((l) => l.name === 'Rush taper')).toEqual([{ id: own, name: 'Rush taper', qty: 2 }]);
    expect(countOf('Rush cloak')).toBe(0);
  });
});
