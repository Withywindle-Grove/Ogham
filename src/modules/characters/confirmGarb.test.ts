// A level's garb, against the stand-in database (the level-up loop, LU12a, #1329; Seam 2; lu-25 to lu-27, lu-31, lu-32;
// deletion exception 5, Francis 17 Dec 2026; the real database is supabase/tests/lu12a-1329-confirm-garb.test.ts's).
// Invented names only (hard rule 2). In plain words:
//   1. A level that reaches a garb tier puts each garb item in the pack, one line each, free, with the level; a level
//      with no garb puts none.
//   2. The level's Undo, the player's toast and the GM's log line alike, takes the garb back out with the level.
//   3. Once the garb has been used (worn, here), the level's Undo is refused and nothing is undone.
//   4. An item that is no patron's garb is refused, and nothing changes.
//   5. The command refuses while a roll, a choice or a need is left, and sends nothing.
//   6. Hit points that aren't a whole number are refused (the stand-in's words), as the database refuses them.
//   7. A garb id that isn't a uuid, and a level past 100, are refused, as the database refuses them.
//   8. One class goes by the character's level, also after the GM changed that by hand (#2003); two go each by its own.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoChange, undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { equipItem, type CarrierRef } from '../inventory/inventory.ts';
import { levelNotReady } from './levelConfirm.ts';
import { confirmLevel } from './levelUpData.ts';

const registry = createAppRegistry();
const READY = { rollLeft: false, choicesLeft: 0, needsMet: true };
// The library entry ids of the garb item and of an item no garb names (uuids, as the database's).
const MANTLE = '6c1f2a3b-0d4e-4f5a-8b6c-7d8e9f0a1b21';
const LAMP = '6c1f2a3b-0d4e-4f5a-8b6c-7d8e9f0a1b22';

function setup() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { level: 3, classes: [{ classRef: 'reed-chaplain', level: 3, xp: 5000 }], hp_max: 9, hp_current: 9 });
  fake.tables.campaign_packs.push({ campaign_id: camp, pack_id: 'pack-heron', priority: 1 });
  fake.tables.library_entries.push(
    { id: '6c1f2a3b-0d4e-4f5a-8b6c-7d8e9f0a1b20', pack_id: 'pack-heron', kind: 'patron', pack_entry_id: 'heron-mother', name: 'The Heron Mother', data: { holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle', itemIds: ['reed-mantle'] }] } },
    { id: MANTLE, pack_id: 'pack-heron', kind: 'item', pack_entry_id: 'reed-mantle', name: 'Reed mantle', data: { category: 'clothing' } },
    { id: LAMP, pack_id: 'pack-heron', kind: 'item', pack_entry_id: 'marsh-lamp', name: 'Marsh lamp', data: { category: 'light' } },
  );
  const db = fake.db as unknown as Db;
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const player = { id: playerId, roles: { [camp]: 'player' as const } };
  fake.signInAs(playerId);
  const character = { id: wren, campaignId: camp, ownerUserId: playerId };
  return { fake, db, gm, player, camp, wren, gmId, playerId, character };
}
type World = ReturnType<typeof setup>;

const take = (w: World, garb?: string[]) => runCommand(registry, w.db, w.player, confirmLevel, { character: w.character, classIndex: 0, level: 4, hpGain: 3, left: READY, ...(garb ? { garb } : {}) });
const sheet = (w: World) => {
  const hero = w.fake.tables.actors.find((a) => a.id === w.wren)!;
  return { level: hero.level, hp: hero.hp_max, garb: w.fake.tables.inventory_lines.filter((l) => l.actor_id === w.wren).map((l) => [l.name, l.qty, l.how_got]) };
};
const BEFORE = { level: 3, hp: 9, garb: [] };

describe('level.confirm with garb (LU12a, #1329)', () => {
  // Purpose (lu-27): the garb a level reaches goes in the pack with it, one line each, found (free), in its request.
  it('puts the garb in the pack with the level, and none when the level reaches none', async () => {
    const w = setup();
    expect((await take(w, [MANTLE])).ok).toBe(true);
    expect(sheet(w)).toEqual({ level: 4, hp: 12, garb: [['Reed mantle', 1, 'found']] });
    const record = w.fake.tables.level_ups[0]!;
    const lineEvent = w.fake.tables.events.find((e) => e.target_table === 'inventory_lines')!;
    expect(lineEvent.request_id).toBe(w.fake.tables.events.find((e) => e.target_table === 'level_ups')!.request_id);
    expect(record.picks).toEqual({ garb: [MANTLE] });
    const plain = setup();
    expect((await take(plain)).ok).toBe(true);
    expect(sheet(plain).garb).toEqual([]);
  });

  // Purpose (lu-31, lu-32, deletion exception 5; the two doors): the player's toast Undo and the GM's log Undo each take
  // the garb out with the level, and leave the same state.
  it("the toast's Undo and the log's take the garb back out with the level", async () => {
    const after: unknown[] = [];
    for (const door of ['toast', 'log'] as const) {
      const w = setup();
      await take(w, [MANTLE]);
      if (door === 'toast') {
        expect((await undoLatest(registry, w.db, w.player, w.camp, 'level.confirm', null)).kind).toBe('undone');
      } else {
        w.fake.signInAs(w.gmId);
        const eventId = String(w.fake.tables.events.find((e) => e.type === 'level.confirm' && e.target_table === 'actors')!.id);
        expect((await runCommand(registry, w.db, w.gm, undoChange, { campaignId: w.camp, eventId, authorUserId: w.playerId })).ok).toBe(true);
      }
      expect(w.fake.tables.level_ups[0]!.undone).toBe(true);
      // The garb's delete keeps a full copy, linked to the line's making.
      const made = w.fake.tables.events.find((e) => e.target_table === 'inventory_lines' && !e.before)!;
      const gone = w.fake.tables.events.find((e) => e.target_table === 'inventory_lines' && !e.after)!;
      expect(gone.reverts_event_id).toBe(made.id);
      expect((gone.before as { name: string }).name).toBe('Reed mantle');
      after.push(sheet(w));
    }
    expect(after).toEqual([BEFORE, BEFORE]);
  });

  // Purpose (deletion exception 5): garb used since (worn) can't be taken back, so the level's Undo is refused whole.
  it("refuses the level's Undo once the garb is used, and undoes nothing", async () => {
    const w = setup();
    await take(w, [MANTLE]);
    const line = w.fake.tables.inventory_lines.find((l) => l.actor_id === w.wren)!;
    const carrier: CarrierRef = { campaignId: w.camp, actorId: w.wren, locationId: null, ownerUserId: w.playerId, archived: false };
    expect((await runCommand(registry, w.db, w.player, equipItem, { line: { id: String(line.id), carrier, version: Number(line.version) }, equipped: true })).ok).toBe(true);
    const answer = await undoLatest(registry, w.db, w.player, w.camp, 'level.confirm', null);
    expect(answer).toMatchObject({ kind: 'undone', result: { ok: false, message: 'The garb has been used since. Put it back first.' } });
    expect(sheet(w)).toEqual({ level: 4, hp: 12, garb: [['Reed mantle', 1, 'found']] });
    expect(w.fake.tables.level_ups[0]!.undone).toBe(false);
    // Taken off again, it has still been used (bu-2b's test, as the database's): the Undo stays refused.
    const now = w.fake.tables.inventory_lines.find((l) => l.id === line.id)!;
    expect((await runCommand(registry, w.db, w.player, equipItem, { line: { id: String(now.id), carrier, version: Number(now.version) }, equipped: false })).ok).toBe(true);
    expect(await undoLatest(registry, w.db, w.player, w.camp, 'level.confirm', null)).toMatchObject({ result: { ok: false, message: 'The garb has been used since. Put it back first.' } });
  });

  // Purpose (hard rule 3): an item no patron's garb names is refused, and the level is not taken.
  it("refuses an item that is no patron's garb", async () => {
    const w = setup();
    const done = await take(w, [LAMP]);
    expect(done.ok ? 'done' : done.message).toBe("That item isn't in this campaign's setting rules.");
    expect(sheet(w)).toEqual(BEFORE);
  });

  // Purpose (review of #1049 delta, nit 2; delta 2, nit 3): the stand-in refuses hit points that aren't a whole number,
  // and the level is not taken. The database refuses them too (hp_gain is an integer there), but in its own words, not
  // these: this checks the stand-in only.
  it('refuses hit points that are not a whole number', async () => {
    const w = setup();
    const done = await runCommand(registry, w.db, w.player, confirmLevel, { character: w.character, classIndex: 0, level: 4, hpGain: 2.5, left: READY });
    expect(done.ok ? 'done' : done.message).toBe('Hit points are a whole number from 0 to 999.');
    expect(sheet(w)).toEqual(BEFORE);
  });

  // Purpose (#2003): as the database does, the stand-in takes the level after the character's own where its one class
  // still holds an older level, and writes both; with two classes, the class's own level decides.
  it('goes by the character’s level with one class, by the class’s with two', async () => {
    const w = setup();
    const hero = w.fake.tables.actors.find((a) => a.id === w.wren)!;
    hero.classes = [{ classRef: 'reed-chaplain', level: 1, xp: 5000 }];
    expect((await take(w)).ok).toBe(true);
    expect([hero.level, (hero.classes as { level: number }[])[0]!.level]).toEqual([4, 4]);
    const two = setup();
    two.fake.tables.actors.find((a) => a.id === two.wren)!.classes = [{ classRef: 'reed-chaplain', level: 1, xp: 5000 }, { classRef: 'lantern-warden', level: 2, xp: 0 }];
    const done = await take(two);
    expect(done.ok ? 'done' : done.message).toBe('A level is taken one at a time: the next is level 2.');
  });

  // Purpose (review of #1049 delta 2, nit 3): as the database does, the stand-in refuses a garb id that isn't a uuid
  // (the picks don't fit) and a level past 100 (one at a time, its words), and the level is not taken.
  it('refuses a garb id that is not a uuid, and a level past 100', async () => {
    const w = setup();
    const done = await take(w, ['entry-mantle']);
    expect(done.ok ? 'done' : done.message).toBe("The level's picks don't fit.");
    expect(sheet(w)).toEqual(BEFORE);
    Object.assign(w.fake.tables.actors.find((a) => a.id === w.wren)!, { level: 100, classes: [{ classRef: 'reed-chaplain', level: 100, xp: 5000 }] });
    const past = await runCommand(registry, w.db, w.player, confirmLevel, { character: w.character, classIndex: 0, level: 101, hpGain: 3, left: READY });
    expect(past.ok ? 'done' : past.message).toBe('A level is taken one at a time: the next is level 101.');
    expect(w.fake.tables.level_ups).toEqual([]);
  });

  // Purpose (#1729): as the database does, the stand-in refuses a level whose garb names one item twice.
  it('refuses a garb item named twice', async () => {
    const w = setup();
    const done = await take(w, [MANTLE, MANTLE]);
    expect(done.ok ? 'done' : done.message).toBe("The level's picks don't fit.");
    expect(sheet(w)).toEqual(BEFORE);
  });

  // Purpose (lu-25, story 66): while a roll, a choice or a need is left, the command refuses with the foot's words and
  // sends nothing.
  it('refuses while something is left, in the foot’s words', async () => {
    const w = setup();
    const done = await runCommand(registry, w.db, w.player, confirmLevel, { character: w.character, classIndex: 0, level: 4, hpGain: 3, left: { rollLeft: true, choicesLeft: 2, needsMet: true } });
    expect(done.ok ? 'done' : done.message).toBe('Still to do: your roll and 2 choices');
    expect(levelNotReady({ rollLeft: false, choicesLeft: 0, needsMet: false })).toBe("This level's needs aren't met yet.");
    expect(levelNotReady(READY)).toBeNull();
    expect(sheet(w)).toEqual(BEFORE);
    expect(w.fake.tables.events.filter((e) => e.type === 'level.confirm')).toEqual([]);
  });
});
