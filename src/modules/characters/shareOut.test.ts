// Sharing party XP out, against the stand-in database (the level-up loop, LU4, #827; Seam 2; lu-8, lu-10, lu-11; the
// real database is supabase/tests/lu2-party-xp.test.ts's). Invented names only (hard rule 2). In plain words:
//   1. One share-out raises each chosen character's XP, writes each one's record with its parts, marks the lines
//      shared, in one request: one log line naming who got what, and one Undo (the toast's and the log's alike) that
//      puts every character's XP and every line back.
//   2. A player can't share party XP out, and reads only their own character's record.
//   3. The parts of a share say each source's part, each bonus by name, and what the cap took.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLog } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { addToPartyXp, loadPartyXpLines, shareOutPartyXp } from './partyXp.ts';
import { sharesOf, splitOf, type SharePerson } from './split.ts';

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
  return { fake, db, gm, player, gmId, playerId, camp, wren, odo };
}

const person = (id: string, name: string, extra: Partial<SharePerson> = {}): SharePerson => ({ id, name, kind: 'character', whose: null, hasClass: true, chosen: true, bonuses: [], xp: 0, level: 1, xpLevels: null, ...extra });
const RULES = { retainerShare: 0.5, hirelingShare: 0, rounding: 'nearest' as const, maxOneLevelPerSession: false, excess: 'lost' as const };

/** Two lines waiting (35 from foes, 20 from the GM), split between Wren (+10% by name) and Odo; gives the input. */
async function waiting(w: ReturnType<typeof setup>) {
  await runCommand(registry, w.db, w.gm, addToPartyXp, { campaignId: w.camp, source: 'foes', amount: 35, what: 'Bog lurker' });
  await runCommand(registry, w.db, w.gm, addToPartyXp, { campaignId: w.camp, source: 'gm', amount: 20, what: 'A clever plan' });
  const lines = (await loadPartyXpLines(w.db, w.camp))!;
  const split = splitOf({ total: 55, people: [person(w.wren, 'Wren', { bonuses: [{ name: 'Prime requisite', percent: 10 }] }), person(w.odo, 'Odo')], rules: RULES });
  return { campaignId: w.camp, lineIds: lines.map((l) => l.id), shares: sharesOf(split, lines) };
}

const classXp = (w: ReturnType<typeof setup>, id: string) => (w.fake.tables.actors.find((a) => a.id === id)!.classes as { xp: number }[])[0]!.xp;

describe('xp.shareOut (LU4, #827)', () => {
  // Purpose (stories 30, 31): one tap gives every character their XP, marks the lines shared and writes the records,
  // as one log line that says who got what; one Undo puts all of it back.
  it('gives out every share in one request, and one Undo from the log puts it back', async () => {
    const w = setup();
    const input = await waiting(w);
    const done = await runCommand(registry, w.db, w.gm, shareOutPartyXp, input);
    expect(done.ok).toBe(true);
    expect([classXp(w, w.wren), classXp(w, w.odo)]).toEqual([40 + 28 + 3, 28]);
    expect((await loadPartyXpLines(w.db, w.camp))!.every((l) => l.sharedIn !== null)).toBe(true);
    expect(w.fake.tables.xp_shares.map((r) => [r.actor_id, r.given])).toEqual([
      [w.wren, 31],
      [w.odo, 28],
    ]);
    const names = new Map([
      [w.wren, 'Wren'],
      [w.odo, 'Odo'],
    ]);
    const none = new Map<string, string>();
    const entries = groupEntries((await loadLog(w.db, w.camp))!.events).filter((e) => e.main.type === 'xp.shareOut');
    expect(entries).toHaveLength(1);
    expect(describeEntry(entries[0]!, { me: w.gmId, people: none, characters: names, companies: none, fields: none, packs: none, items: none, places: none })).toBe(
      'You shared out party XP (Wren +31, Odo +28).',
    );
    expect((await undoLatest(registry, w.db, w.gm, w.camp, shareOutPartyXp.name, null)).kind).toBe('undone');
    expect([classXp(w, w.wren), classXp(w, w.odo)]).toEqual([40, 0]);
    expect((await loadPartyXpLines(w.db, w.camp))!.every((l) => l.sharedIn === null)).toBe(true);
    expect(w.fake.tables.xp_shares.every((r) => r.undone === true)).toBe(true);
  });

  // Purpose (hard rule 10, two doors): the toast's Undo on the row the share-out answers leaves the same as the log's.
  it('answers its record, so the toast’s Undo takes the whole share-out back', async () => {
    const w = setup();
    const done = await runCommand(registry, w.db, w.gm, shareOutPartyXp, await waiting(w));
    expect(done.ok && done.target?.table).toBe('xp_shares');
    expect((await undoLatest(registry, w.db, w.gm, w.camp, shareOutPartyXp.name, done.ok ? (done.target ?? null) : null)).kind).toBe('undone');
    expect([classXp(w, w.wren), classXp(w, w.odo)]).toEqual([40, 0]);
  });

  // Purpose (03; hard rule 5): a player is refused, and reads their own character's record and its log line only.
  it('refuses a player, who reads only their own record', async () => {
    const w = setup();
    const input = await waiting(w);
    w.fake.signInAs(w.playerId);
    expect((await runCommand(registry, w.db, w.player, shareOutPartyXp, input)).ok).toBe(false);
    w.fake.signInAs(w.gmId);
    await runCommand(registry, w.db, w.gm, shareOutPartyXp, input);
    w.fake.signInAs(w.playerId);
    const { data } = await w.db.from('xp_shares').select('*');
    expect((data ?? []).map((r) => (r as { actor_id: string }).actor_id)).toEqual([w.wren]);
    const none = new Map<string, string>();
    const entries = groupEntries((await loadLog(w.db, w.camp))!.events).filter((e) => e.main.type === 'xp.shareOut');
    expect(describeEntry(entries[0]!, { me: w.playerId, people: new Map([[w.gmId, 'The GM']]), characters: new Map([[w.wren, 'Wren']]), companies: none, fields: none, packs: none, items: none, places: none })).toBe(
      'The GM shared out party XP (Wren +31).',
    );
  });

  // Purpose (lu-10, for where-from): each record keeps its share's parts: a part of each source, each bonus by name.
  it('keeps the parts of each share', async () => {
    const w = setup();
    await runCommand(registry, w.db, w.gm, shareOutPartyXp, await waiting(w));
    expect(w.fake.tables.xp_shares[0]!.parts).toEqual({
      sources: [
        { source: 'foes', amount: 18 },
        { source: 'gm', amount: 10 },
      ],
      bonuses: [{ name: 'Prime requisite', amount: 3 }],
      capLost: 0,
      trainingLost: 0,
    });
  });
});
