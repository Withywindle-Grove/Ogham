// Giving XP, against the stand-in database (the level-up loop, LU6, #829; Seam 2; lu-28, lu-29; the real database is
// supabase/tests/lu2-party-xp.test.ts's). Invented names only (hard rule 2). In plain words:
//   1. XP the GM gives to characters is taken at once: their XP rises, one log line says who got what and why (a GM
//      ruling), and one Undo, the toast's or the log's, puts it back.
//   2. XP the GM gives into party XP is a line that waits, the log says it and why, and Undo takes it out.
//   3. A player can't give XP.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLog } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { giveXp, loadPartyXpLines } from './partyXp.ts';

const registry = createAppRegistry();

function setup() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  const odo = fake.addCharacter(camp, 'Odo', { ownerId: gmId });
  fake.addMember(camp, playerId, 'player', wren);
  Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 1, xp: 40 }] });
  Object.assign(fake.tables.actors.find((a) => a.id === odo)!, { classes: [{ classRef: 'hedge-caster', level: 1, xp: 0 }] });
  const db = fake.db as unknown as Db;
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const player = { id: playerId, roles: { [camp]: 'player' as const } };
  fake.signInAs(gmId);
  return { fake, db, gm, player, camp, wren, odo };
}

const classXp = (w: ReturnType<typeof setup>, id: string) => (w.fake.tables.actors.find((a) => a.id === id)!.classes as { xp: number }[])[0]!.xp;

async function logLines(w: ReturnType<typeof setup>) {
  const none = new Map<string, string>();
  const names = { me: w.gm.id, people: none, characters: new Map([[w.wren, 'Wren'], [w.odo, 'Odo']]), companies: none, fields: none, packs: none, items: none, places: none };
  return groupEntries((await loadLog(w.db, w.camp))!.events).map((entry) => ({ words: describeEntry(entry, names, registry), entry }));
}

describe('xp.give (LU6, #829)', () => {
  // Purpose (stories 75, 78): the GM's XP to characters is theirs at once; the log says who got what and why; Undo
  // from the toast and from the log each put it all back.
  it('raises characters at once, logs who and why, and one Undo puts it back', async () => {
    for (const door of ['toast', 'log'] as const) {
      const w = setup();
      const done = await runCommand(registry, w.db, w.gm, giveXp, { campaignId: w.camp, to: 'characters', gives: [{ actorId: w.wren, gains: [150] }, { actorId: w.odo, gains: [150] }] }, { reason: 'At the keep’s door' });
      expect(done.ok).toBe(true);
      expect([classXp(w, w.wren), classXp(w, w.odo)]).toEqual([190, 150]);
      const line = (await logLines(w)).find((l) => l.entry.main.type === 'xp.give')!;
      expect(line.words).toContain('gave XP (Wren +150, Odo +150)');
      expect(line.entry.main.fiat).toBe(true);
      expect(line.entry.main.reason).toBe('At the keep’s door');
      const on = done.ok ? (done.target ?? null) : null;
      expect(on).toMatchObject({ table: 'actors', id: w.wren });
      expect((await undoLatest(registry, w.db, w.gm, w.camp, 'xp.give', door === 'toast' ? on : null)).kind).toBe('undone');
      expect([classXp(w, w.wren), classXp(w, w.odo)]).toEqual([40, 0]);
    }
  });

  // Purpose (story 76): the GM's XP into party XP waits there for safety like any other line; Undo takes it out.
  it('puts a line into party XP that waits, and Undo takes it out', async () => {
    const w = setup();
    const done = await runCommand(registry, w.db, w.gm, giveXp, { campaignId: w.camp, to: 'party', amount: 25, what: 'Saved the ferryman' }, { reason: 'Saved the ferryman' });
    expect(done.ok).toBe(true);
    const lines = (await loadPartyXpLines(w.db, w.camp))!;
    expect(lines.map((l) => [l.source, l.amount, l.what, l.sharedIn])).toEqual([['gm', 25, 'Saved the ferryman', null]]);
    expect(classXp(w, w.wren)).toBe(40);
    expect((await logLines(w)).some((l) => l.words.includes('gave 25 XP into party XP'))).toBe(true);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, 'xp.give', done.ok ? (done.target ?? null) : null)).kind).toBe('undone');
    expect((await loadPartyXpLines(w.db, w.camp))!.every((l) => l.undone)).toBe(true);
  });

  // Purpose (lu-28): giving XP is the GM's alone.
  it('refuses a player', async () => {
    const w = setup();
    w.fake.signInAs(w.player.id);
    const done = await runCommand(registry, w.db, w.player, giveXp, { campaignId: w.camp, to: 'characters', gives: [{ actorId: w.wren, gains: [150] }] });
    expect(done.ok).toBe(false);
    expect(classXp(w, w.wren)).toBe(40);
  });
});
