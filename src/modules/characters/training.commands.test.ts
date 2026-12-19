// Training and mentors against the stand-in database (the level-up loop, LU10, #832; Seam 2; lu-16 to lu-19; the real
// database is supabase/tests/lu7-training-data.test.ts's). Invented names only (hard rule 2). In plain words:
//   1. A player asks to train with a mentor the GM has shown; the request waits for the GM, and the purse is untouched.
//   2. The GM allows it: the cost leaves the purse and the weeks start; one Undo, from the toast or from the log, puts
//      the training, the request and the coin all back (Francis, 11 Dec, LU7 ⚑ 1), and both doors leave the same state.
//   3. Not yet leaves the purse as it is and answers the request No; its Undo puts the request back to waiting.
//   4. A player can't ask for another player's character, nor allow.
//   5. A player never reads a mentor the GM has not shown (hard rule 5); the GM reads every one, and the show, hide,
//      mark and unmark are each logged and undoable.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { findLatestChange, undoLatest } from '../../core/undo.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { allowTraining, askTraining, hideMentor, markMentor, notYetTraining, showMentor, toMentor, toTraining, unmarkMentor, type MentorWords } from './levelUpData.ts';
import { loadLog } from '../../core/events.ts';
import { loadMentorPlace, loadShownMentors } from './trainingData.ts';
import { undoAllowedTraining } from './trainingUndo.ts';

const registry = createAppRegistry();

const ORRIN: MentorWords = { name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep' };

function setup() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const otherId = fake.addPerson('other@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  const ash = fake.addCharacter(camp, 'Ash', { ownerId: otherId });
  fake.addMember(camp, playerId, 'player', wren);
  fake.addMember(camp, otherId, 'player', ash);
  Object.assign(fake.tables.actors.find((a) => a.id === wren)!, { level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 6457 }] });
  fake.tables.purses.push({ id: 'purse-wren', campaign_id: camp, actor_id: wren, location_id: null, coins: { heron: 840 }, version: 1 });
  const db = fake.db as unknown as Db;
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const player = { id: playerId, roles: { [camp]: 'player' as const } };
  const other = { id: otherId, roles: { [camp]: 'player' as const } };
  const character = { id: wren, campaignId: camp, ownerUserId: playerId };
  return { fake, db, gm, player, other, camp, wren, playerId, otherId, gmId, character };
}

type World = ReturnType<typeof setup>;
const herons = (w: World) => (w.fake.tables.purses.find((p) => p.id === 'purse-wren')!.coins as Record<string, number>).heron ?? 0;

async function shownMentor(w: World) {
  w.fake.signInAs(w.gmId);
  const shown = await runCommand(registry, w.db, w.gm, showMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
  if (!shown.ok) throw new Error(shown.message);
  return shown.value;
}

async function asked(w: World) {
  const mentor = await shownMentor(w);
  w.fake.signInAs(w.playerId);
  const done = await runCommand(registry, w.db, w.player, askTraining, { character: w.character, level: 4, weeks: 3, cost: { heron: 600 }, mentorId: mentor.id });
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** What the Allow and its Undo touch: the training, its request, the purse. */
const state = (w: World) => ({
  training: w.fake.tables.trainings.map((t) => [t.state, t.started_clock]),
  request: w.fake.tables.requests.map((r) => r.status),
  herons: herons(w),
});

describe('training.ask, allow and not yet (LU10, #832)', () => {
  // Purpose (stories 44, 48): the ask names the mentor and waits for the GM; nothing leaves the purse yet.
  it('asks with a shown mentor; the request waits, the purse untouched', async () => {
    const w = setup();
    const training = await asked(w);
    expect(training).toMatchObject({ level: 4, weeks: 3, mentorName: 'Dame Orrin', state: 'asked' });
    expect(w.fake.tables.requests.map((r) => [r.kind, r.status])).toEqual([['training', 'waiting']]);
    expect(herons(w)).toBe(840);
  });

  // Purpose (lu-17; Francis, 11 Dec): Allow takes the cost and starts the weeks; one Undo, from either door, puts
  // the training, the request and the coin all back, and both doors leave the same state.
  it('allows: the cost leaves the purse; one Undo from the toast or the log returns it all', async () => {
    const after: unknown[] = [];
    for (const door of ['toast', 'log'] as const) {
      const w = setup();
      const before = state(w);
      const training = await asked(w);
      const asking = state(w);
      w.fake.signInAs(w.gmId);
      const done = await runCommand(registry, w.db, w.gm, allowTraining, { training });
      expect(done.ok).toBe(true);
      expect(state(w)).toEqual({ training: [['allowed', 0]], request: ['answered'], herons: 240 });
      const found = await findLatestChange(w.db, w.camp, 'training.allow', w.gmId, door === 'toast' ? { table: 'trainings', id: training.id } : null);
      expect(found.kind).toBe('found');
      const undone = await undoAllowedTraining(registry, w.db, w.gm, w.camp, found.kind === 'found' ? found.eventId : '', w.gmId);
      expect(undone.ok).toBe(true);
      expect(state(w)).toEqual(asking);
      expect(before.herons).toBe(840);
      after.push(state(w));
    }
    expect(after[0]).toEqual(after[1]);
  });

  // Purpose (lu-17): a short purse refuses the Allow in the purse's own words, changing nothing.
  it('refuses an Allow the purse can’t pay, changing nothing', async () => {
    const w = setup();
    w.fake.tables.purses.find((p) => p.id === 'purse-wren')!.coins = { heron: 210 };
    const training = await asked(w);
    w.fake.signInAs(w.gmId);
    const done = await runCommand(registry, w.db, w.gm, allowTraining, { training });
    expect(done.ok).toBe(false);
    expect(state(w)).toEqual({ training: [['asked', null]], request: ['waiting'], herons: 210 });
  });

  // Purpose (lu-17): Not yet answers No and leaves the purse; its Undo puts the request back to waiting.
  it('says Not yet: the purse untouched, and Undo puts the request back', async () => {
    const w = setup();
    const training = await asked(w);
    w.fake.signInAs(w.gmId);
    const done = await runCommand(registry, w.db, w.gm, notYetTraining, { training });
    expect(done.ok).toBe(true);
    expect(state(w)).toEqual({ training: [['asked', null]], request: ['answered'], herons: 840 });
    expect((await undoLatest(registry, w.db, w.gm, w.camp, 'training.notYet', null)).kind).toBe('undone');
    expect(w.fake.tables.requests.map((r) => r.status)).toEqual(['waiting']);
  });

  // Purpose (seam 2): a player asks only for their own character, and never allows.
  it('refuses a player on another’s character, and a player’s Allow', async () => {
    const w = setup();
    const training = await asked(w);
    w.fake.signInAs(w.otherId);
    const theirs = await runCommand(registry, w.db, w.other, askTraining, { character: w.character, level: 4, weeks: 2, cost: {} });
    expect(theirs.ok).toBe(false);
    w.fake.signInAs(w.playerId);
    const allow = await runCommand(registry, w.db, w.player, allowTraining, { training });
    expect(allow.ok).toBe(false);
    expect(state(w)).toEqual({ training: [['asked', null]], request: ['waiting'], herons: 840 });
  });
});

describe('the GM’s mentors (LU10, #832)', () => {
  // Purpose (hard rule 5, lu-16; LU7b): a player reads a mentor only once shown, and then its words alone, never who it
  // is in the pack or the campaign; the GM reads them all.
  it('hides a mentor from players until shown, and again once hidden', async () => {
    const w = setup();
    w.fake.signInAs(w.gmId);
    const marked = await runCommand(registry, w.db, w.gm, markMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
    expect(marked.ok).toBe(true);
    const read = async () => ((await w.db.from('mentors').select('*')).data ?? []).map((r) => toMentor(r as Record<string, unknown>));
    expect((await read()).map((m) => [m.name, m.marked, m.shown])).toEqual([['Dame Orrin', true, false]]);
    w.fake.signInAs(w.playerId);
    const words = () => loadShownMentors(w.db, w.camp);
    expect(await words()).toEqual([]);
    w.fake.signInAs(w.gmId);
    const shown = await runCommand(registry, w.db, w.gm, showMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
    expect(shown.ok).toBe(true);
    w.fake.signInAs(w.playerId);
    const mentorId = shown.ok ? shown.value.id : '';
    expect(await words()).toEqual([{ id: mentorId, ...ORRIN }]);
    expect(await loadMentorPlace(w.db, w.camp, mentorId)).toBe('The Fenwatch keep');
    expect(await read()).toEqual([]);
    w.fake.signInAs(w.gmId);
    const hidden = await runCommand(registry, w.db, w.gm, hideMentor, { mentor: shown.ok ? shown.value : (null as never) });
    expect(hidden.ok).toBe(true);
    w.fake.signInAs(w.playerId);
    expect(await words()).toEqual([]);
    expect(await loadMentorPlace(w.db, w.camp, mentorId)).toBe('');
    // The hide is undone from the log: shown again.
    w.fake.signInAs(w.gmId);
    expect((await undoLatest(registry, w.db, w.gm, w.camp, 'mentor.hide', null)).kind).toBe('undone');
    w.fake.signInAs(w.playerId);
    expect((await words())?.map((m) => m.name)).toEqual(['Dame Orrin']);
  });

  // Purpose (lu-16): a player can't show a mentor.
  it('refuses a player’s show', async () => {
    const w = setup();
    w.fake.signInAs(w.playerId);
    const shown = await runCommand(registry, w.db, w.player, showMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
    expect(shown.ok).toBe(false);
    expect(w.fake.tables.mentors).toEqual([]);
  });

  // Purpose (the stand-in kept to public.unmark_mentor and public.mark_mentor, review of #1049, nit 4): taking the mark
  // off a pack's mentor the GM showed from the pack leaves it shown; a pack's person the GM marked first is no pack
  // mentor, so taking its mark off hides it again.
  it('unmark hides only a mentor the GM marked, never one shown from the pack', async () => {
    const w = setup();
    w.fake.signInAs(w.gmId);
    const shownFirst = await runCommand(registry, w.db, w.gm, showMentor, { campaignId: w.camp, person: { packId: 'pack-fen', entryId: 'orrin' }, words: ORRIN });
    if (!shownFirst.ok) throw new Error(shownFirst.message);
    const markedToo = await runCommand(registry, w.db, w.gm, markMentor, { campaignId: w.camp, person: { packId: 'pack-fen', entryId: 'orrin' }, words: ORRIN });
    if (!markedToo.ok) throw new Error(markedToo.message);
    expect((await runCommand(registry, w.db, w.gm, unmarkMentor, { mentor: markedToo.value })).ok).toBe(true);
    const sedge = { ...ORRIN, name: 'Gaffer Sedge' };
    const markedFirst = await runCommand(registry, w.db, w.gm, markMentor, { campaignId: w.camp, person: { packId: 'pack-fen', entryId: 'sedge' }, words: sedge });
    if (!markedFirst.ok) throw new Error(markedFirst.message);
    const shownThen = await runCommand(registry, w.db, w.gm, showMentor, { campaignId: w.camp, person: { packId: 'pack-fen', entryId: 'sedge' }, words: sedge });
    if (!shownThen.ok) throw new Error(shownThen.message);
    expect((await runCommand(registry, w.db, w.gm, unmarkMentor, { mentor: shownThen.value })).ok).toBe(true);
    w.fake.signInAs(w.playerId);
    expect((await loadShownMentors(w.db, w.camp))?.map((m) => m.name)).toEqual(['Dame Orrin']);
  });

  // Purpose (the stand-in kept to private.log_audience_mentors and log_audience_trainings, review of #1049, nit 4;
  // hard rule 5): a mentor's log lines are the GM's alone; a training's are its character's player's and the GM's.
  it('keeps a mentor’s log lines to the GM, and a training’s to its player', async () => {
    const w = setup();
    w.fake.signInAs(w.gmId);
    const marked = await runCommand(registry, w.db, w.gm, markMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
    if (!marked.ok) throw new Error(marked.message);
    const shown = await runCommand(registry, w.db, w.gm, showMentor, { campaignId: w.camp, person: { actorId: w.wren }, words: ORRIN });
    if (!shown.ok) throw new Error(shown.message);
    w.fake.signInAs(w.playerId);
    const asked = await runCommand(registry, w.db, w.player, askTraining, { character: w.character, level: 4, weeks: 3, cost: { heron: 600 }, mentorId: shown.value.id });
    expect(asked.ok).toBe(true);
    const tables = async () => ((await loadLog(w.db, w.camp, { verbose: true }))?.events ?? []).map((e) => e.targetTable);
    w.fake.signInAs(w.gmId);
    expect(await tables()).toEqual(expect.arrayContaining(['mentors', 'trainings']));
    w.fake.signInAs(w.playerId);
    const mine = await tables();
    expect(mine).not.toContain('mentors');
    expect(mine).toContain('trainings');
    w.fake.signInAs(w.otherId);
    const theirs = await tables();
    expect(theirs).not.toContain('mentors');
    expect(theirs).not.toContain('trainings');
  });

  // Purpose: the rows read back as the app's shapes.
  it('reads a training row as the app’s shape', () => {
    expect(toTraining({ id: 't', campaign_id: 'c', actor_id: 'a', level: 4, weeks: 3, cost: { heron: 600 }, state: 'allowed', started_clock: 10 })).toMatchObject({ state: 'allowed', startedClock: 10, cost: { heron: 600 } });
  });
});
