// A character's Gear, kept and saved in one place (#1986; gearSaves.ts), on the stand-in database behind a line that can be
// slow or lose what it carries. Every name and number is invented.
// Purposes:
//   A tap shows at once; the price, the list and the pack work it owes are saved together, and the pack work follows.
//   A save that fails takes the buy off the list and gives the gold back; several that fail are told once.
//   A lost answer costs nothing: one price and one thing, whether the save or the add got through or not.
//   A buy that the person was told failed never stays, also when its save shows later.
//   What the app left undone when it closed is done once at the next opening.
//   Two devices: both buys stand when the gold covers both; else the second is told what is left.
//   Undo of a buy that waits sends nothing; Undo of a saved one takes out exactly what it put in.
//   A thing that can't go in says why and keeps its price; a refused save loses nothing that was there.
//   What waits at sign-out is never sent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { editCharacter } from '../modules/characters/commands.ts';
import { changeCreation } from './creationRecord.ts';
import { notBoughtWords } from './gearChanges.ts';
import { owedOf,owing, packWith, withoutDone, type GearItem, type GearStep, type Rec } from './gearOwed.ts';
import { changeGear, dropWaiting, finishGear, gearAtRest, gearClock, gearNow, openGear, owedSince, type GearChange, type GearEnd, type GearOf } from './gearSaves.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

type What = 'save' | 'read' | 'pack' | 'lines' | 'log' | 'other';
/** `dead`: never gets there. `lost`: gets there, and its answer never comes. `cut`: gets there, and the line drops before its answer.`refused`: answered with an error. `late`: gets there after `after` ms. */
interface Fault {
  what: What;
  how: 'dead' | 'lost' | 'cut' | 'refused' | 'late';
  after?: number;
}
let faults: Fault[];
let sent: What[];

/** The stand-in behind a line: each request takes the first fault that names its kind. */
function onLineOf(world: FakeWorld): Db {
  const from = (table: string) => {
    const query = (world.db as unknown as { from: (table: string) => Record<string, unknown> }).from(table);
    let writes = false;
    for (const write of ['insert', 'update', 'delete'] as const) {
      const was = (query[write] as (...args: unknown[]) => unknown).bind(query);
      query[write] = (...args: unknown[]) => ((writes = true), was(...args));
    }
    const go = (query.then as (done?: unknown, fail?: unknown) => Promise<unknown>).bind(query);
    query.then = (done: (value: unknown) => unknown, fail: (reason: unknown) => unknown) => {
      const what: What = table === 'actors' ? (writes ? 'save' : 'read') : table === 'inventory_lines' ? (writes ? 'pack' : 'lines') : table === 'events' ? 'log' : 'other';
      sent.push(what);
      const at = faults.findIndex((one) => one.what === what);
      const [fault] = at < 0 ? [] : faults.splice(at, 1);
      const never = new Promise<unknown>(() => undefined);
      const answer = !fault
        ? go()
        : fault.how === 'dead'
          ? never
          : fault.how === 'refused'
            ? Promise.resolve({ data: null, error: { message: 'value too large for the record', code: '23514' } })
            : fault.how === 'lost'
              ? go().then(() => never)
              : fault.how === 'cut'
                ? go().then(() => ({ data: null, error: { message: 'Failed to fetch' } }))
              : new Promise((later) => setTimeout(later, fault.after)).then(() => go());
      return answer.then(done, fail);
    };
    return query;
  };
  return new Proxy(world.db as unknown as object, { get: (target, key) => (key === 'from' ? from : (Reflect.get(target, key) as unknown)) }) as Db;
}

const things: Record<string, string> = { rope: 'Reed rope', sling: 'Bog sling', lamp: 'Mire lamp' };
const itemOf = (ref: string): GearItem | null =>
  things[ref] ? { item: { libraryEntryId: null, name: things[ref], category: 'gear', weightCoin: 10, slots: 1, stack: 1 }, data: {} } : null;

let world: FakeWorld;
let campaign: string;
let actor: string;
let me: string;
let of: GearOf;
/** This player on a device of their own: its own line, its own store. */
const device = (): GearOf => ({
  db: onLineOf(world),
  user: { id: me, roles: { [campaign]: 'player' } },
  character: { id: actor, campaignId: campaign, ownerType: 'user', ownerUserId: me, approval: 'draft', archived: false },
  itemOf,
});
const row = () => world.tables.actors.find((a) => a.id === actor)!;
const record = () => row().creation as Rec;
const inPack = () => world.tables.inventory_lines.filter((l) => l.actor_id === actor).map((l) => l.name);
const boughtOf = (rec: Rec) => (rec.bought ?? []) as { line: string; ref: string; price: number }[];
const goldOf = (rec: Rec) => Number(rec.gold) - boughtOf(rec).reduce((sum, one) => sum + one.price, 0);

/** A buy as the shop makes it: refused when the gold doesn't cover it, and nothing more when it is made twice. */
function buy(ref: string, price: number, more: GearStep[] = [], place: 'carried' | 'on' = 'carried', withIt = true): GearChange & { line: string } {
  const line = crypto.randomUUID();
  return {
    line,
    buy: { label: things[ref] ?? ref, price },
    make: (rec) => {
      if (boughtOf(rec).some((one) => one.line === line)) return { record: rec };
      if (goldOf(rec) < price) return { left: goldOf(rec) };
      const steps: GearStep[] = [...more, { kind: 'add', id: line, ref, qty: 1, place }, ...(withIt ? [] : [{ kind: 'hold' as const, id: `hold-${line}`, line, first: [] }])];
      return { record: owing({ ...rec, bought: [...boughtOf(rec), { line, ref, price }] }, { cost: `${price} gp`, steps }) };
    },
    takeBack: (rec) => putBack(line)(rec),
  };
}
/** What Undo or Put back makes: off the list, and out of the pack. */
const putBack = (line: string) => {
  const id = crypto.randomUUID();
  return (rec: Rec): Rec => (boughtOf(rec).some((one) => one.line === line) ? owing({ ...rec, bought: boughtOf(rec).filter((one) => one.line !== line) }, { steps: [{ kind: 'out', id, line, qty: 1 }] }) : rec);
};
const undo = (line: string): GearChange => {
  const made = putBack(line);
  return { make: (rec) => ({ record: made(rec) }) };
};

/** Everything to its end, through every limit of an unanswered request. */
const end = async (whose: GearOf = of) => {
  await vi.advanceTimersByTimeAsync(TAP_LIMIT * 8);
  await gearAtRest(whose);
};
const clean = () => {
  expect(record().gearOwed).toBeUndefined();
};

beforeEach(() => {
  vi.useFakeTimers();
  faults = [];
  sent = [];
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  me = world.addPerson('wren@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  actor = world.addCharacter(campaign, 'Tam', { ownerId: me, approval: 'draft' });
  row().creation = { gold: 10 };
  world.signInAs(me);
  of = device();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a buy', () => {
  it('shows at once, and is in the pack with its price saved once all is done', async () => {
    const readAt = gearClock();
    const told = changeGear(of, buy('rope', 3));
    expect(goldOf(gearNow(of, { gold: 10 }))).toBe(7);
    expect(packWith([], owedSince(of, gearNow(of, { gold: 10 }), readAt), itemOf, { campaignId: campaign, actorId: actor }).map((l) => l.name)).toEqual(['Reed rope']);
    expect(inPack()).toEqual([]);
    await end();
    expect(await told).toEqual({ ok: true });
    expect(inPack()).toEqual(['Reed rope']);
    expect(goldOf(record())).toBe(7);
    clean();
    // Lines read before it was put in still lack it; lines read after it hold it.
    expect(owedSince(of, gearNow(of, {}), readAt)).toHaveLength(1);
    expect(owedSince(of, gearNow(of, {}), gearClock())).toEqual([]);
  });

  it('taps made while a save is slow all show at once, wait for no answer, and go in one save', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: 4000 }];
    const all = [changeGear(of, buy('rope', 3))];
    await vi.advanceTimersByTimeAsync(100);
    all.push(changeGear(of, buy('sling', 2)), changeGear(of, buy('lamp', 1)));
    expect(goldOf(gearNow(of, {}))).toBe(4);
    expect(sent.filter((what) => what === 'save')).toHaveLength(1);
    await end();
    expect(await Promise.all(all)).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    // The first, the two together, and the record without the pack work once it is done.
    expect(sent.filter((what) => what === 'save')).toHaveLength(3);
    expect(goldOf(record())).toBe(4);
    expect(inPack().sort()).toEqual(['Bog sling', 'Mire lamp', 'Reed rope']);
    clean();
  });

  it('is saved before the thing goes into the pack', async () => {
    await openGear(of);
    sent = [];
    void changeGear(of, buy('rope', 3));
    await end();
    expect(sent.filter((what) => what === 'save' || what === 'pack')).toEqual(['save', 'pack', 'save']);
  });
});

describe('a save that fails (cases 1, 3 and 8)', () => {
  it('takes the buy off the list, gives the gold back and says so', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'refused' }, { what: 'save', how: 'refused' }];
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toMatchObject({ ok: false, quiet: false, notBought: [{ label: 'Reed rope', price: 3, left: null }] });
    expect(goldOf(gearNow(of, {}))).toBe(10);
    expect([record(), inPack()]).toEqual([{ gold: 10 }, []]);
  });

  it('two that fail together are told once, by the first', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'dead' }, { what: 'read', how: 'dead' }];
    const told = Promise.all([changeGear(of, buy('rope', 3)), changeGear(of, buy('sling', 2))]);
    await end();
    const [first, second] = await told;
    expect(first).toMatchObject({ ok: false, quiet: false, message: NO_ANSWER, notBought: [{ label: 'Reed rope', left: null }, { label: 'Bog sling', left: null }] });
    expect(second).toMatchObject({ ok: false, quiet: true, notBought: [] });
    expect(goldOf(gearNow(of, {}))).toBe(10);
  });

  it('a buy made while a dead save waits ends with it, and is in the same message', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'dead' }, { what: 'read', how: 'dead' }];
    const first = changeGear(of, buy('rope', 3));
    await vi.advanceTimersByTimeAsync(100);
    void changeGear(of, buy('sling', 2));
    await end();
    expect((await first) as GearEnd).toMatchObject({ ok: false, notBought: [{ label: 'Reed rope' }, { label: 'Bog sling' }] });
    expect(record()).toEqual({ gold: 10 });
  });

  it('a save told as failed that shows later is taken back before anything else is done', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'lost' }, { what: 'read', how: 'dead' }, { what: 'read', how: 'dead' }];
    // Told once it is out again (#2111: a kit rolled again, whose old one went with that save), and not before.
    const wentBack = vi.fn();
    const told = changeGear(of, { ...buy('rope', 3), wentBack });
    await end();
    expect((await told).ok).toBe(false);
    // It got through after all.
    expect(goldOf(record())).toBe(7);
    expect(wentBack).not.toHaveBeenCalled();
    expect(await finishGearNow()).toBeNull();
    expect(goldOf(record())).toBe(10);
    expect(inPack()).toEqual([]);
    expect(wentBack).toHaveBeenCalledTimes(1);
    clean();
  });

  it('a buy tapped again after it was told as failed is counted without the one that shows late', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: TAP_LIMIT * 2.5 }, { what: 'save', how: 'dead' }];
    const told = changeGear(of, buy('rope', 8));
    await vi.advanceTimersByTimeAsync(TAP_LIMIT * 2.2);
    expect((await told).ok).toBe(false);
    // The first save lands only now; there is gold for one.
    const again = changeGear(of, buy('rope', 8));
    faults = [{ what: 'save', how: 'late', after: TAP_LIMIT * 0.6 }];
    await end();
    expect(await again).toEqual({ ok: true });
    expect([goldOf(record()), inPack()]).toEqual([2, ['Reed rope']]);
    clean();
  });

  it('a change that goes wrong in the app itself does not hold the ones after it', async () => {
    await openGear(of);
    let broken = true;
    const told = changeGear(of, { make: (rec) => { if (broken) throw new Error('a fault'); return { record: rec }; } });
    await vi.advanceTimersByTimeAsync(10);
    broken = false;
    expect((await told).ok).toBe(false);
    const next = changeGear(of, buy('rope', 3));
    await end();
    expect([await next, inPack()]).toEqual([{ ok: true }, ['Reed rope']]);
  });

  it('a refused buy loses nothing that was there, and the next smaller change still goes through', async () => {
    const had = buy('rope', 3);
    void changeGear(of, had);
    await end();
    const before = structuredClone(record());
    faults = [{ what: 'save', how: 'refused' }, { what: 'save', how: 'refused' }];
    const told = changeGear(of, buy('sling', 2));
    await end();
    expect((await told).ok).toBe(false);
    expect([record(), inPack()]).toEqual([before, ['Reed rope']]);
    const back = changeGear(of, undo(had.line));
    await end();
    expect(await back).toEqual({ ok: true });
    expect([goldOf(record()), inPack()]).toEqual([10, []]);
  });
});

const finishGearNow = async (whose: GearOf = of) => {
  const said = finishGear(whose);
  await end(whose);
  return said;
};

describe('an answer that is lost (cases 2, 4 and 5)', () => {
  it('of the save: one price, one thing and nothing said', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'lost' }];
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toEqual({ ok: true });
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
    clean();
  });

  it('of the add: one thing', async () => {
    faults = [{ what: 'pack', how: 'lost' }];
    void changeGear(of, buy('rope', 3));
    await end();
    expect(await finishGearNow()).toBeNull();
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
    clean();
  });

  it('of an add whose thing was taken away since: it is not put in a second time', async () => {
    faults = [{ what: 'pack', how: 'lost' }];
    void changeGear(of, buy('rope', 3));
    await end();
    world.tables.inventory_lines.splice(0);
    expect(await finishGearNow()).toBeNull();
    expect(inPack()).toEqual([]);
  });

  it('an add that fails stays owed with its price, and is tried again', async () => {
    faults = [{ what: 'pack', how: 'dead' }];
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toEqual({ ok: true });
    expect([goldOf(record()), inPack()]).toEqual([7, []]);
    expect(owedOf(record())).toHaveLength(1);
    expect(await finishGearNow()).toBeNull();
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
    clean();
  });

  it('a save that lands after its limit, when the next one is through, changes nothing', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: TAP_LIMIT + 5000 }];
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toEqual({ ok: true });
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
    clean();
  });
});

describe('the app closes, and another device (cases 6 and 7)', () => {
  it('what the record still owes goes in once at the next opening', async () => {
    faults = [{ what: 'pack', how: 'dead' }];
    void changeGear(of, buy('rope', 3));
    await end();
    expect(inPack()).toEqual([]);
    const next = device();
    void openGear(next);
    await end(next);
    void openGear(next);
    await end(next);
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
    clean();
  });

  it('two devices that finish the same work side by side put it in once', async () => {
    faults = [{ what: 'pack', how: 'dead' }];
    void changeGear(of, buy('rope', 3));
    await end();
    const [one, two] = [device(), device()];
    void openGear(one);
    // Both have read that it is owed; the second asks a moment later. (At the same instant, the line's id makes it one:
    // supabase/tests/gear-1986-conditional-save.test.ts.)
    faults = [{ what: 'log', how: 'late', after: 50 }];
    void openGear(two);
    await end(one);
    await end(two);
    expect(inPack()).toEqual(['Reed rope']);
    clean();
  });

  // The count of a line that is there already, changed by a step that both send: once more, or one less, in all.
  // `slow`: one device's read of the line comes after the other device is all done, so nothing is stale when it goes on.
  it.each([
    ['more', 3, 'in step'],
    ['out', 1, 'in step'],
    ['more', 3, 'slow'],
    ['out', 1, 'slow'],
  ] as const)('two devices that finish the same %s step count it once (%i, %s)', async (kind, qty, pace) => {
    const rope = buy('rope', 3);
    void changeGear(of, rope);
    await end();
    const line = world.tables.inventory_lines.find((l) => l.id === rope.line)!;
    line.qty = 2;
    row().creation = owing(record(), { steps: [{ kind, id: crypto.randomUUID(), line: rope.line, qty: 1, ref: 'rope' } as GearStep] });
    row().updated_at = '2026-12-24T01:00:00.000001+00:00';
    const [one, two] = [device(), device()];
    if (pace === 'slow') faults = [{ what: 'lines', how: 'late', after: 2000 }];
    void openGear(one);
    void openGear(two);
    await end(one);
    await end(two);
    expect(world.tables.inventory_lines.find((l) => l.id === rope.line)?.qty).toBe(qty);
    clean();
  });

  it('spent some of the gold, and enough is left: both buys stand', async () => {
    const other = device();
    await openGear(of);
    await openGear(other);
    void changeGear(other, buy('sling', 4));
    await end(other);
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toEqual({ ok: true });
    expect([goldOf(record()), inPack().sort()]).toEqual([3, ['Bog sling', 'Reed rope']]);
  });

  it('spent too much of it: the buy is told what is left, and leaves the list', async () => {
    const other = device();
    await openGear(of);
    await openGear(other);
    void changeGear(other, buy('sling', 8));
    await end(other);
    const told = changeGear(of, buy('rope', 3));
    await end();
    expect(await told).toMatchObject({ ok: false, notBought: [{ label: 'Reed rope', price: 3, left: 2 }] });
    expect([goldOf(gearNow(of, {})), inPack()]).toEqual([2, ['Bog sling']]);
  });

  it('both buy at the same moment: neither is lost', async () => {
    const other = device();
    await openGear(of);
    await openGear(other);
    const told = Promise.all([changeGear(of, buy('rope', 3)), changeGear(other, buy('sling', 4))]);
    await end();
    await end(other);
    expect(await told).toEqual([{ ok: true }, { ok: true }]);
    expect([goldOf(record()), inPack().sort()]).toEqual([3, ['Bog sling', 'Reed rope']]);
    clean();
  });
});

describe('Undo (cases 9 and 10)', () => {
  it('of a buy that still waits: nothing is sent, and nothing said', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: 2000 }];
    void changeGear(of, buy('rope', 3));
    await vi.advanceTimersByTimeAsync(100);
    const second = buy('sling', 2);
    const told = changeGear(of, second);
    expect(dropWaiting(of, second)).toBe(true);
    expect(await told).toMatchObject({ ok: false, quiet: true });
    await end();
    expect([goldOf(record()), inPack()]).toEqual([7, ['Reed rope']]);
  });

  it('of a buy on its way: after its save, and the pack ends without it', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: 2000 }];
    const first = buy('rope', 3);
    void changeGear(of, first);
    await vi.advanceTimersByTimeAsync(100);
    expect(dropWaiting(of, first)).toBe(false);
    void changeGear(of, undo(first.line));
    expect(goldOf(gearNow(of, {}))).toBe(10);
    await end();
    expect([goldOf(record()), inPack()]).toEqual([10, []]);
    clean();
  });

  it('of a thing whose add was lost: it is not left in the pack', async () => {
    faults = [{ what: 'pack', how: 'lost' }];
    const first = buy('rope', 3);
    void changeGear(of, first);
    await end();
    void changeGear(of, undo(first.line));
    await end();
    expect([goldOf(record()), inPack()]).toEqual([10, []]);
    clean();
  });

  it('of a buy into the hands: what it put away is in the hands again', async () => {
    const weapon = { category: 'weapon', item_data: { hands: 2, weapon: true }, equipped: true };
    const held = buy('lamp', 1);
    void changeGear(of, held);
    await end();
    Object.assign(world.tables.inventory_lines[0]!, weapon);
    const second = buy('sling', 2, [], 'carried', false);
    const wasItem = of.itemOf;
    of.itemOf = (ref) => {
      const found = wasItem(ref);
      return found && { item: { ...found.item, category: 'weapon', details: { hands: 2 } }, data: { hands: 2 } };
    };
    void changeGear(of, second);
    await end();
    const hands = () => world.tables.inventory_lines.filter((l) => l.equipped === true).map((l) => l.name);
    expect(hands()).toEqual(['Bog sling']);
    void changeGear(of, undo(second.line));
    await end();
    expect([inPack(), hands()]).toEqual([['Mire lamp'], ['Mire lamp']]);
    clean();
  });
});

describe('leaving the step (cases 11 and 12)', () => {
  it('a thing whose pack was taken off says why each time, and keeps its price', async () => {
    void changeGear(of, buy('gone', 3));
    await end();
    for (let time = 0; time < 2; time++) expect(await finishGearNow()).toBe("That entry isn't in the pack any more.");
    expect(goldOf(record())).toBe(7);
    // One that can't go in does not hold up the rest.
    void changeGear(of, buy('rope', 2));
    await end();
    expect(inPack()).toEqual(['Reed rope']);
  });

  it('and put back, neither is owed any more', async () => {
    const gone = buy('gone', 3);
    void changeGear(of, gone);
    await end();
    void changeGear(of, undo(gone.line));
    await end();
    expect([await finishGearNow(), goldOf(record())]).toEqual([null, 10]);
    clean();
  });

  it('what waits at sign-out is never sent', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: 3000 }];
    void changeGear(of, buy('rope', 3));
    await vi.advanceTimersByTimeAsync(100);
    const told = changeGear(of, buy('sling', 2));
    clearCampaignStores(of.db, null);
    await vi.advanceTimersByTimeAsync(TAP_LIMIT * 3);
    expect(await told).toMatchObject({ ok: false, quiet: true });
    expect(boughtOf(record()).map((one) => one.ref)).toEqual(['rope']);
    expect(sent.filter((what) => what === 'pack')).toEqual([]);
    expect(gearNow(of, { gold: 1 })).toEqual({ gold: 1 });
  });
});

describe('a save on the row as it was read', () => {
  // Purpose: it goes through once and answers the row's new stamp; on a row changed since it changes nothing and says
  // stale; on another player's character it is refused as any edit is.
  it('goes through on that row alone', async () => {
    const save = (seen: string, rope: number, user = of.user) => editCharacter.run(world.db, user, { character: of.character, changes: { creation: { rope } }, seen });
    const first = String(row().updated_at);
    const saved = await save(first, 1);
    expect(saved).toMatchObject({ ok: true, value: { id: actor, stamp: row().updated_at } });
    expect(row().updated_at).not.toBe(first);
    expect(await save(first, 2)).toMatchObject({ ok: false, reason: 'stale' });
    expect(record()).toEqual({ rope: 1 });
    const other = { id: 'someone-else', roles: { [campaign]: 'player' } } as const;
    expect(editCharacter.allowed(other, editCharacter.target({ character: of.character, changes: { creation: {} }, seen: first }))).toBe(false);
  });
});

describe('another step that writes the same record', () => {
  // Purpose: it waits for what the Gear step has on its way, and a buy saved between its read and its write is kept: it
  // reads again and makes its change on that record.
  it('keeps a buy still on its way, and one saved between its read and its write', async () => {
    await openGear(of);
    faults = [{ what: 'save', how: 'late', after: 3000 }];
    void changeGear(of, buy('rope', 3));
    let meanwhile: Promise<GearEnd> | null = null;
    const saved = changeCreation(of, (rec) => {
      // Its own save is slow, so the buy's lands first.
      if (!meanwhile) faults = [{ what: 'save', how: 'late', after: 500 }];
      meanwhile ??= changeGear(of, buy('sling', 2));
      return { ...rec, later: true };
    });
    await end();
    expect([await meanwhile, await saved]).toMatchObject([{ ok: true }, { ok: true }]);
    await end();
    expect(boughtOf(record()).map((one) => one.ref)).toEqual(['rope', 'sling']);
    expect(record().later).toBe(true);
    expect(inPack().sort()).toEqual(['Bog sling', 'Reed rope']);
    // The Gear goes on from the record as that step left it.
    expect(gearNow(of, {}).later).toBe(true);
  });

  it('says saved when the save got through and only its answer was lost, and failed when it did not', async () => {
    faults = [{ what: 'save', how: 'cut' }];
    expect(await changeCreation(of, (rec) => ({ ...rec, later: true }))).toEqual({ ok: true, value: { gold: 10, later: true } });
    faults = [{ what: 'save', how: 'refused' }];
    expect((await changeCreation(of, (rec) => ({ ...rec, more: true }))).ok).toBe(false);
    expect(record()).toEqual({ gold: 10, later: true });
  });

  // Purpose (#2163): what is saved with the record is worked out again from the fields as they are, when the row moved
  // between the read and the write.
  it('works out what is saved with it from the fields of the row it saves on', async () => {
    Object.assign(row(), { fields: { languages: 'Fen common' } });
    let workedOut = 0;
    const saved = await changeCreation(
      of,
      (rec) => ({ ...rec, later: true }),
      (fields) => {
        // Another device saves a language after the first read.
        if (workedOut++ === 0) Object.assign(row(), { fields: { languages: 'Fen common, Heron-call' }, updated_at: '2026-12-24T12:00:00Z' });
        return { backstory: String(fields.languages) };
      },
    );
    expect(saved.ok).toBe(true);
    expect(workedOut).toBe(2);
    expect(row()).toMatchObject({ backstory: 'Fen common, Heron-call', creation: { later: true } });
  });

  it('saves nothing when it changes nothing', async () => {
    const before = row().updated_at;
    expect(await changeCreation(of, () => null)).toEqual({ ok: true, value: { gold: 10 } });
    expect(row().updated_at).toBe(before);
  });
});

describe('what is said of what was not bought', () => {
  // Purpose: the three approved sentences (2026-12-24, frame 92-10), and several told together when the gold changed.
  it('names it, and what is back or left', () => {
    const show = (base: number) => (base % 10 === 0 ? `${base / 10} gp` : base > 10 ? `${Math.floor(base / 10)} gp ${base % 10} sp` : `${base} sp`);
    const words = (...list: [label: string, price: number, left: number | null][]) => notBoughtWords(list.map(([label, price, left]) => ({ label, price, left })), show, 'gold');
    expect(words(['Reed rope', 10, null])).toBe("Couldn't buy Reed rope. Your 1 gp is back. Try again.");
    expect(words(['Reed rope', 10, 5])).toBe("Couldn't buy Reed rope. Your gold changed: 5 sp left.");
    expect(words(['Reed rope', 10, null], ['Bog sling', 15, null])).toBe("Couldn't buy 2 things: Reed rope, Bog sling. Your 2 gp 5 sp is back. Try again.");
    // Three are all named; four or more give two names, then the count.
    const three: [string, number, null][] = [['Fen rations (1 week)', 50, null], ['Storm lantern', 80, null], ['Reed rope', 10, null]];
    expect(words(...three)).toBe("Couldn't buy 3 things: Fen rations (1 week), Storm lantern, Reed rope. Your 14 gp is back. Try again.");
    expect(words(...three, ['Waxed coat', 60, null])).toBe("Couldn't buy 4 things: Fen rations (1 week), Storm lantern and 2 more. Your 20 gp is back. Try again.");
    expect(words(['Reed rope', 10, 5], ['Bog sling', 15, 5])).toBe("Couldn't buy 2 things: Reed rope, Bog sling. Your gold changed: 5 sp left.");
  });
});

describe('how the record holds the pack work', () => {
  it('keeps every step it is given, and a step it does not know', () => {
    const steps: GearStep[] = [
      { kind: 'off', id: 'a', line: 'l1' },
      { kind: 'add', id: 'b', ref: 'rope', qty: 2, place: 'bag' },
      { kind: 'more', id: 'c', line: 'l2', qty: 3, ref: 'rope' },
      { kind: 'hold', id: 'd', line: 'b', first: ['l1'] },
      { kind: 'hold', id: 'd2', line: 'b', first: ['l1'], replace: 'l4', hands: { b: 1, l4: 2 } },
      { kind: 'out', id: 'e', line: 'l2', qty: 1 },
    ];
    const rec = owing({ gold: 1 }, { cost: '1 gp', bag: 'l3', steps });
    expect(owedOf(JSON.parse(JSON.stringify(rec)))).toEqual([{ cost: '1 gp', bag: 'l3', steps }]);
    expect(owedOf(withoutDone(rec, new Set(['a', 'c'])))[0]!.steps.map((step) => step.id)).toEqual(['b', 'd', 'd2', 'e']);
    expect(withoutDone(rec, new Set(['a', 'b', 'c', 'd', 'd2', 'e']))).toEqual({ gold: 1 });
    const newer = { gearOwed: [{ steps: [['?', 'z', 'later']] }] };
    expect(withoutDone(newer, new Set(['a']))).toEqual(newer);
  });
});
