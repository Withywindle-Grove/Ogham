// Giving a level, against the stand-in database (the level-up loop, LU9, #831; Seam 2; lu-28 to lu-30; the real
// database is supabase/tests/lu7-training-data.test.ts's). Invented names only (hard rule 2). In plain words:
//   1. A level the GM gives is taken at once: it is kept with its reason, the character's XP rises to the level's
//      start, one log line says who and why (a GM ruling), and one Undo, the toast's or the log's, puts it all back.
//   2. A character already past the level's start keeps their XP.
//   3. A player can't give a level.
//   4. The player reads the level given to their own character, to show its notice.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLog } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { giveLevel, loadLevelFacts } from './levelUpData.ts';

const registry = createAppRegistry();

function setup(xp = 5210) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp }] });
  const db = fake.db as unknown as Db;
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const player = { id: playerId, roles: { [camp]: 'player' as const } };
  fake.signInAs(gmId);
  const character = { id: wren, campaignId: camp, ownerUserId: playerId };
  return { fake, db, gm, player, camp, wren, playerId, character };
}

const classXp = (w: ReturnType<typeof setup>) => (w.fake.tables.actors.find((a) => a.id === w.wren)!.classes as { xp: number }[])[0]!.xp;

async function logLines(w: ReturnType<typeof setup>) {
  const none = new Map<string, string>();
  const names = { me: w.gm.id, people: none, characters: new Map([[w.wren, 'Wren']]), companies: none, fields: none, packs: none, items: none, places: none };
  return groupEntries((await loadLog(w.db, w.camp))!.events).map((entry) => ({ words: describeEntry(entry, names, registry), entry }));
}

describe('level.give (LU9, #831)', () => {
  // Purpose (stories 77, 78): the GM's level is kept with its reason and the XP rises to its start; the log says who
  // and why; Undo from the toast and from the log each put it all back.
  it('keeps the level with its reason, raises the XP, logs it, and one Undo puts it back', async () => {
    for (const door of ['toast', 'log'] as const) {
      const w = setup();
      const done = await runCommand(registry, w.db, w.gm, giveLevel, { character: w.character, classIndex: 0, level: 4, reason: 'At the keep’s door', gains: [1190] }, { reason: 'At the keep’s door' });
      expect(done.ok).toBe(true);
      expect(classXp(w)).toBe(6400);
      expect(w.fake.tables.given_levels.map((g) => [g.level, g.reason, g.undone])).toEqual([[4, 'At the keep’s door', false]]);
      const line = (await logLines(w)).find((l) => l.entry.main.type === 'level.give')!;
      expect(line.words).toBe('You gave Wren level 4.');
      expect(line.entry.main.fiat).toBe(true);
      expect(line.entry.main.reason).toBe('At the keep’s door');
      const on = done.ok ? (done.target ?? null) : null;
      expect(on).toEqual({ table: 'given_levels', id: w.fake.tables.given_levels[0]!.id });
      expect((await undoLatest(registry, w.db, w.gm, w.camp, 'level.give', door === 'toast' ? on : null)).kind).toBe('undone');
      expect(classXp(w)).toBe(5210);
      expect(w.fake.tables.given_levels[0]!.undone).toBe(true);
    }
  });

  // Purpose (story 77): the XP rises only when it is below the level's start; nothing else changes on the sheet.
  it('leaves XP already past the level’s start as it is', async () => {
    const w = setup(7000);
    const done = await runCommand(registry, w.db, w.gm, giveLevel, { character: w.character, classIndex: 0, level: 4, reason: 'A milestone', gains: [] }, { reason: 'A milestone' });
    expect(done.ok).toBe(true);
    expect(classXp(w)).toBe(7000);
    expect(w.fake.tables.actors.find((a) => a.id === w.wren)!.level).toBe(3);
  });

  // Purpose (lu-28): the exception is the GM's alone.
  it('refuses a player', async () => {
    const w = setup();
    w.fake.signInAs(w.playerId);
    const done = await runCommand(registry, w.db, w.player, giveLevel, { character: w.character, classIndex: 0, level: 4, reason: 'Me', gains: [1190] });
    expect(done.ok).toBe(false);
    expect(w.fake.tables.given_levels).toEqual([]);
  });

  // Purpose (75-G4): the player's device reads the level given to their own character, with its reason, and the
  // campaign's mode, for the notice.
  it('lets the owner read the level given, the trainings and the campaign’s mode', async () => {
    const w = setup();
    await runCommand(registry, w.db, w.gm, giveLevel, { character: w.character, classIndex: 0, level: 4, reason: 'At the keep’s door', gains: [1190] }, { reason: 'At the keep’s door' });
    w.fake.signInAs(w.playerId);
    const facts = await loadLevelFacts(w.db, w.camp, w.wren);
    expect(facts).not.toBeNull();
    expect(facts!.given.map((g) => [g.level, g.reason])).toEqual([[4, 'At the keep’s door']]);
    expect(facts!.trainings).toEqual([]);
    expect(facts!.phase).toBe('downtime');
    expect(facts!.levelUpWhen).toBeNull();
  });

  // Purpose (STL26, #1462; Francis, 20 Dec 2026, STL5 ⚑5): with no expedition open, the gate reads downtime, also
  // with the Adventure mode the first expedition left stored on the campaign (the app sets Downtime no more).
  it.fails('reads downtime between expeditions, though the campaign’s mode says adventure', async () => {
    const w = setup();
    Object.assign(w.fake.tables.campaigns.find((c) => c.id === w.camp)!, { mode: 'adventure' });
    w.fake.tables.expeditions.push({ id: 'old-trip', campaign_id: w.camp, session_id: null, mode: 'dungeon', started_at: 0, ended_at: 3600, who_went: [], summary: null, started_by: w.gm.id, undone: false, version: 2 });
    w.fake.signInAs(w.playerId);
    const facts = await loadLevelFacts(w.db, w.camp, w.wren);
    expect(facts!.phase).toBe('downtime');
  });

  // Purpose (STL26, #1462): while an expedition is open, the gate reads an adventure, also with Downtime stored.
  it.fails('reads an adventure while an expedition is open, though the campaign’s mode says downtime', async () => {
    const w = setup();
    Object.assign(w.fake.tables.campaigns.find((c) => c.id === w.camp)!, { mode: 'downtime' });
    w.fake.tables.expeditions.push({ id: 'trip', campaign_id: w.camp, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: w.gm.id, undone: false, version: 1 });
    w.fake.signInAs(w.playerId);
    const facts = await loadLevelFacts(w.db, w.camp, w.wren);
    expect(facts!.phase).toBe('adventure');
  });

  // Purpose (the stand-in kept to public.give_level, review of #1049, nit 4): a character out of play (benched, say,
  // not only archived) is given no level, and nothing is kept.
  it('refuses a level for a character not in play', async () => {
    const w = setup();
    w.fake.tables.actors.find((a) => a.id === w.wren)!.status = 'benched';
    const done = await runCommand(registry, w.db, w.gm, giveLevel, { character: w.character, classIndex: 0, level: 4, reason: 'At the keep’s door', gains: [1190] }, { reason: 'At the keep’s door' });
    expect(done.ok).toBe(false);
    expect(w.fake.tables.given_levels).toEqual([]);
    expect(classXp(w)).toBe(5210);
  });
});
