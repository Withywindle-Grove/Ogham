// A shop's stock for the day (W12): the defaults from an item's availability (pure), and the commands against the
// stand-in database (as supabase/tests/dec-3-w12-shop-stock.test.ts checks the real one).
import { describe, expect, it } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { latestChange, undoChange } from '../../core/undo.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { readClock } from '../expedition/clock.ts';
import { WITHOUT_AVAILABILITY, answerInForce, chanceSides, hasChance, isAlways, loadStockLines, readAvailability, resetStock, setStock, stockDefault } from './shopStock.ts';

describe("a chance's words (isAlways, chanceSides): one reading for the stock default and the ask card", () => {
  // Purpose: "Always" in any case and with spaces round it is always; an "x-in-y" chance names its die, however the pack spaces it; anything else names none.
  it('"Always " is always; "3-in-6" and "1 in 6" roll a 6; "rare" and "always" name no die', () => {
    expect(isAlways(' Always ')).toBe(true);
    expect(isAlways('3-in-6')).toBe(false);
    expect(chanceSides('3-in-6')).toBe(6);
    expect(chanceSides('1 in 6')).toBe(6);
    expect(chanceSides(' 2-in-8 ')).toBe(8);
    expect(chanceSides('always')).toBeNull();
    expect(chanceSides('rare')).toBeNull();
    expect(chanceSides('')).toBeNull();
  });
});

describe('what a thing reads as before the GM answers (stockDefault)', () => {
  // Purpose: a thing with no availability at all reads as in stock (w12-2), and the case sits in one named place.
  it('no availability at all: in, by the ruled default; the case can be read either way', () => {
    expect(WITHOUT_AVAILABILITY).toBe('in');
    expect(stockDefault(undefined, 'Village')).toBe('in');
    expect(stockDefault(null, null)).toBe('in');
    expect(stockDefault({}, 'Village')).toBe('in');
    // White space only is no availability, as an empty object is.
    expect(stockDefault(' \t\u00a0', 'Village')).toBe('in');
    // The other way, should the ruling change: only this case moves.
    expect(stockDefault(undefined, 'Village', 'undecided')).toBe('undecided');
    expect(stockDefault({ chance: 'always' }, 'Village', 'undecided')).toBe('in');
  });

  // Purpose: availability written as plain words ("towns only") waits for the GM (tac-6), whatever the town's size,
  // and the stand-in for "no availability" doesn't move it.
  it('plain words: undecided', () => {
    expect(stockDefault('towns only', null)).toBe('undecided');
    expect(stockDefault('  towns only  ', 'Village')).toBe('undecided');
    expect(stockDefault('towns only', 'Village', 'in')).toBe('undecided');
  });

  // Purpose: a chance of "always" reads in; an "x-in-y" chance reads undecided.
  it('a chance: "always" is in, "3-in-6" is undecided', () => {
    expect(stockDefault({ chance: 'always' }, null)).toBe('in');
    expect(stockDefault({ chance: 'Always' }, null)).toBe('in');
    expect(stockDefault({ chance: '3-in-6' }, 'Village')).toBe('undecided');
  });

  // Purpose: sold by size: in a listed size it is in, in another size out, in a town of unknown size undecided (tn-6).
  it('sold by size: listed size in, another size out, unknown size undecided', () => {
    const a = { where: ['Town', 'City'] };
    expect(stockDefault(a, 'Town')).toBe('in');
    expect(stockDefault(a, 'city')).toBe('in');
    expect(stockDefault(a, 'Hamlet')).toBe('out');
    expect(stockDefault(a, null)).toBe('undecided');
    expect(stockDefault(a, '')).toBe('undecided');
    // Not sold in this size wins over any chance.
    expect(stockDefault({ where: ['City'], chance: 'always' }, 'Hamlet')).toBe('out');
    // tn-6 before a chance: sold by size in a town of unknown size is undecided, even with "always".
    expect(stockDefault({ where: ['Town'], chance: 'always' }, null)).toBe('undecided');
    // A listed size with a chance follows the chance.
    expect(stockDefault({ where: ['Town'], chance: 'always' }, 'Town')).toBe('in');
    expect(stockDefault({ where: ['Town'], chance: '2-in-6' }, 'Town')).toBe('undecided');
  });

  // Purpose: only a rarity, or only a note, leaves the thing undecided.
  it('only a rarity or only a note: undecided', () => {
    expect(stockDefault({ rarity: 'Rare' }, 'Town')).toBe('undecided');
    expect(stockDefault({ note: 'Only from the travelling tinker' }, 'Town')).toBe('undecided');
  });

  // Purpose: the object is read safely, and "has a chance" means an x-in-y chance only (what Reset puts back).
  it('reads the object safely; a chance to decide is x-in-y only', () => {
    expect(readAvailability({ where: ['Town', 3, ''], chance: ' 1-in-6 ' })).toEqual({ where: ['Town'], chance: '1-in-6', rarity: '', note: '' });
    expect(hasChance({ chance: '1-in-6' })).toBe(true);
    expect(hasChance({ chance: 'always' })).toBe(false);
    expect(hasChance({ where: ['Town'] })).toBe(false);
    expect(hasChance(undefined)).toBe(false);
  });

  // Purpose: a stored answer always wins over the default.
  it('the stored answer wins over the default', () => {
    expect(answerInForce('out', 'in')).toBe('out');
    expect(answerInForce('undecided', 'in')).toBe('undecided');
    expect(answerInForce(null, 'in')).toBe('in');
  });

  // Purpose: the day is the clock's day as the app counts it (readClock), so a new day starts a new key.
  it('the day comes from readClock', () => {
    const units = { day: 86_400, hour: 3_600, turn: 600, round: 10 };
    expect(readClock(0, units).day).toBe(1);
    expect(readClock(86_400 * 2 + 5, units).day).toBe(3);
  });
});

describe('the record in the stand-in database', () => {
  const registry = createAppRegistry();
  const base = { campaignId: '', serviceId: 'svc-general', day: 1 };
  async function setup() {
    const fake = createFakeDb();
    const gmId = fake.addPerson('gm@example.test');
    const playerId = fake.addPerson('player@example.test');
    const outsiderId = fake.addPerson('outsider@example.test');
    const camp = fake.addCampaign('Fen', gmId);
    fake.addMember(camp, playerId, 'player');
    fake.addCampaign('Other', outsiderId);
    // The campaign's pack: a thing with no availability (in), a chance thing (undecided) and an "always" thing (in).
    fake.tables.packs.push({ id: 'pack-fen', kind: 'setting', owner_user_id: gmId, campaign_id: null });
    fake.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: camp, pack_id: 'pack-fen', priority: 0 });
    const item = (id: string, data: Record<string, unknown>) => ({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name: id, data: { category: 'gear', ...data } });
    fake.tables.library_entries.push(item('lantern', {}), item('rope', { availability: { chance: '3-in-6' } }), item('eel-trap', { availability: { chance: 'always' } }));
    const db = fake.db as unknown as Db;
    const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
    const player = { id: playerId, roles: { [camp]: 'player' as const } };
    base.campaignId = camp;
    return { fake, db, gm, player, gmId, playerId, outsiderId };
  }

  // Purpose: the GM reads the in, out and undecided lines; a player and an outsider read none of them.
  it('the GM reads every line; a player and an outsider none', async () => {
    const w = await setup();
    w.fake.signInAs(w.gmId);
    for (const [itemId, answer] of [['lantern', 'in'], ['rope', 'out'], ['eel-trap', 'in']] as const) {
      expect(await runCommand(registry, w.db, w.gm, setStock, { ...base, itemId, answer })).toMatchObject({ ok: true });
    }
    expect(await runCommand(registry, w.db, w.gm, resetStock, { ...base, itemIds: ['eel-trap'] })).toMatchObject({ ok: true, value: { count: 1 } });
    expect((await loadStockLines(w.db, base.campaignId, 'svc-general', 1))?.map((l) => [l.itemId, l.answer]).sort()).toEqual([['eel-trap', 'undecided'], ['lantern', 'in'], ['rope', 'out']]);
    w.fake.signInAs(w.playerId);
    expect((await loadStockLines(w.db, base.campaignId, 'svc-general', 1))?.map((l) => l.itemId)).toEqual([]);
    w.fake.signInAs(w.outsiderId);
    expect(await loadStockLines(w.db, base.campaignId, 'svc-general', 1)).toEqual([]);
  });

  // Purpose: a player can't set or reset, by the command or straight at the table.
  it("a player can't write", async () => {
    const w = await setup();
    w.fake.signInAs(w.playerId);
    expect(await runCommand(registry, w.db, w.player, setStock, { ...base, itemId: 'lantern', answer: 'in' })).toMatchObject({ ok: false });
    expect(await runCommand(registry, w.db, w.player, resetStock, { ...base, itemIds: ['lantern'] })).toMatchObject({ ok: false });
    expect((await w.db.rpc('set_shop_stock', { campaign: base.campaignId, service: 'svc-general', item: 'lantern', on_day: 1, answer: 'in' })).error).not.toBeNull();
    expect(w.fake.tables.shop_stock).toEqual([]);
  });

  // Purpose: set then Undo puts the thing back as it was (no row: its default; a row: its answer, undecided included).
  it('set and Undo; reset and Undo', async () => {
    const w = await setup();
    w.fake.signInAs(w.gmId);
    const undoLast = async (type: string) => {
      // Any row: each call undoes the newest change of its kind, as the test steps them one at a time.
      const eventId = await latestChange(w.db, base.campaignId, type, w.gmId, null);
      return runCommand(registry, w.db, w.gm, undoChange, { campaignId: base.campaignId, eventId: eventId!, authorUserId: w.gmId });
    };
    await runCommand(registry, w.db, w.gm, setStock, { ...base, itemId: 'lantern', answer: 'in' });
    expect(await undoLast('stock.set')).toMatchObject({ ok: true });
    expect(await loadStockLines(w.db, base.campaignId, 'svc-general', 1)).toEqual([]);
    expect(w.fake.tables.shop_stock).toHaveLength(1);
    // Undecided, then in, then Undo: undecided again.
    await runCommand(registry, w.db, w.gm, setStock, { ...base, itemId: 'rope', answer: 'out' });
    await runCommand(registry, w.db, w.gm, resetStock, { ...base, itemIds: ['rope'] });
    await runCommand(registry, w.db, w.gm, setStock, { ...base, itemId: 'rope', answer: 'in' });
    expect(await undoLast('stock.set')).toMatchObject({ ok: true });
    expect((await loadStockLines(w.db, base.campaignId, 'svc-general', 1))?.map((l) => [l.itemId, l.answer])).toEqual([['rope', 'undecided']]);
    expect(await undoLast('stock.reset')).toMatchObject({ ok: true });
    expect((await loadStockLines(w.db, base.campaignId, 'svc-general', 1))?.map((l) => [l.itemId, l.answer])).toEqual([['rope', 'out']]);
  });

  // Purpose: a new day reads clean, and yesterday's rows are still there.
  it('a new day reads clean; yesterday stays', async () => {
    const w = await setup();
    w.fake.signInAs(w.gmId);
    await runCommand(registry, w.db, w.gm, setStock, { ...base, itemId: 'lantern', answer: 'out' });
    expect(await loadStockLines(w.db, base.campaignId, 'svc-general', 2)).toEqual([]);
    expect((await loadStockLines(w.db, base.campaignId, 'svc-general', 1))?.map((l) => l.itemId)).toEqual(['lantern']);
  });
});
