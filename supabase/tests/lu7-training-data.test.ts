// The level-up loop, LU7 (#830; docs/specs/level-up-loop.md, "The data" (LU7) and "The commands", Testing Decisions
// Seam 2; supabase/migrations/20261211200000_lu7_830_training_data.sql). TEST project only; invented names (Wren,
// Odo, Dame Orrin, the Fenwatch keep).
//   1. Hidden means hidden (hard rule 5): a mentor and its place are the GM's until shown, in the table and in the log;
//      once shown, every member reads it; hidden again, nobody but the GM. A player reads their own character's
//      training, level-up record and given level, not another player's. Nobody writes these tables through the API.
//   2. level.give (lu-28 to lu-30): the GM's; the next level only, once; the XP raised; undone from the log.
//   3. training.ask (lu-17): the owner's, alone or with a shown mentor; its request waits in the GM's Waiting for you;
//      one at a time; the owner's Undo from the log takes both back.
//   4. training.allow and training.notYet (lu-17): Allow takes the cost from the purse on a coin line of its own and
//      starts the weeks; a short purse refuses it whole; Not yet answers No and leaves the training asked. Each undone
//      from the log.
//   5. The mentor list (lu-16, lu-19): mark, unmark, show (a pack's mentor joins the list) and hide, each undone from
//      the log.
//   6. level.confirm (lu-25, lu-26, lu-31, lu-32): the owner takes the level (class level, character level, hit points,
//      figures, the record with its picks, the training done); the owner's Undo from the log and the GM's leave the
//      same state: the character back, the record kept and marked undone, the training still done. A score, a skipped
//      level and another player's character are refused.
//   7. The nine commands' rows in public.logged_commands.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import {
  allowTraining,
  askTraining,
  confirmLevel,
  giveLevel,
  hideMentor,
  markMentor,
  notYetTraining,
  showMentor,
  unmarkMentor,
  type LevellingCharacter,
  type MentorWords,
} from '../../src/modules/characters/levelUpData.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, reason?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, reason ? { reason } : {});
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

type Table = { campaignId: string; wren: LevellingCharacter; odo: LevellingCharacter; dame: string };

/**
 * A fresh campaign: Wren (player A's, a level 1 warden with 2,100 XP, 8 HP, 500 herons) and Odo (player B's, a level 3
 * caster), and Dame Orrin, a person of the campaign the GM may make a mentor.
 */
async function freshTable(): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fen Almanac', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person | null, level: number, classes: unknown[]) => ({
    campaign_id: campaign.id,
    kind: owner ? 'pc' : 'npc',
    name,
    owner_type: owner ? 'user' : 'gm',
    owner_user_id: owner?.id ?? null,
    approval: 'approved',
    status: 'active',
    level,
    classes,
    hp_max: 8,
    hp_current: 8,
  });
  const [wren, odo, dame] = must(
    await world.admin
      .from('actors')
      .insert([
        pc('Wren', world.playerA, 1, [{ classRef: 'lantern-warden', level: 1, xp: 2100 }]),
        pc('Odo', world.playerB, 3, [{ classRef: 'hedge-caster', level: 3, xp: 5000 }]),
        pc('Dame Orrin', null, 7, [{ classRef: 'lantern-warden', level: 7, xp: 0 }]),
      ])
      .select('id, campaign_id, owner_user_id'),
  ) as { id: string; campaign_id: string; owner_user_id: string | null }[];
  must(await world.admin.from('purses').update({ coins: { heron: 500 } }).eq('actor_id', wren!.id).select('id'));
  const ref = (row: { id: string; campaign_id: string; owner_user_id: string | null }): LevellingCharacter => ({ id: row.id, campaignId: row.campaign_id, ownerUserId: row.owner_user_id });
  return { campaignId: campaign.id as string, wren: ref(wren!), odo: ref(odo!), dame: dame!.id };
}

const ORRIN: MentorWords = { name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep, a day north' };
const latestEvent = async (t: Table, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, t: Table, eventId: string, author: Person) => as(person, undoChange, { campaignId: t.campaignId, eventId, authorUserId: author.id });
const actorOf = async (id: string) => must(await world.admin.from('actors').select('level, classes, hp_max, hp_current, fields').eq('id', id).single());
const trainingOf = async (id: string) => must(await world.admin.from('trainings').select('state, started_clock, undone, request_id').eq('id', id).single());
const requestOf = async (id: string) => must(await world.admin.from('requests').select('kind, status, answer, undone, requester_id').eq('id', id).single());
const coinsOf = async (actor: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', actor).single()).coins as Record<string, number>;
const mentorOf = async (id: string) => must(await world.admin.from('mentors').select('marked, shown, undone, from_pack, place').eq('id', id).single());
const versionOf = async (id: string) => must(await world.admin.from('mentors').select('version').eq('id', id).single()).version as number;

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. who reads and who writes', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (hard rule 5, lu-16): a mentor the GM marked and has not shown, and the place where to find them, reach
  // the GM alone: not in the table, not in the log. Shown, every member reads them (their words, LU7b); hidden again,
  // only the GM.
  it('a hidden mentor and its place are the GM’s alone, in the table and the log', async () => {
    const mentor = await ok(as(world.gm, markMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const read = async (person: Person) =>
      person === world.gm
        ? (must(await person.db.from('mentors').select('id, name, place').eq('campaign_id', t.campaignId)) as { id: string }[])
        : (must(await person.db.rpc('shown_mentors', { campaign: t.campaignId })) as { id: string; name: string; place: string }[]).map(({ id, name, place }) => ({ id, name, place }));
    const logged = async (person: Person) => must(await person.db.from('events').select('id').eq('campaign_id', t.campaignId).eq('target_table', 'mentors')) as { id: string }[];
    expect(await read(world.gm)).toEqual([{ id: mentor.id, name: 'Dame Orrin', place: 'The Fenwatch keep, a day north' }]);
    expect((await logged(world.gm)).length).toBeGreaterThan(0);
    for (const player of [world.playerA, world.playerB, world.outsider]) {
      expect(await read(player)).toEqual([]);
      expect(await logged(player)).toEqual([]);
    }
    await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    for (const player of [world.playerA, world.playerB]) {
      expect(await read(player)).toEqual([{ id: mentor.id, name: 'Dame Orrin', place: 'The Fenwatch keep, a day north' }]);
      expect(await logged(player)).toEqual([]);
    }
    expect(await read(world.outsider)).toEqual([]);
    await ok(as(world.gm, hideMentor, { mentor: { ...mentor, version: await versionOf(mentor.id) } }));
    expect(await read(world.playerA)).toEqual([]);
  });

  // Purpose (hard rule 5): a player reads their own character's training, level-up record and given level, and not
  // another player's; the GM reads them all; an outsider none.
  it("a player reads their own training, record and given level, and not another's", async () => {
    await ok(as(world.gm, giveLevel, { character: t.odo, classIndex: 0, level: 4, reason: 'The keep door held', gains: [] }));
    await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {} }));
    await ok(as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3 }));
    const owners = async (person: Person, table: string) =>
      ((must(await person.db.from(table).select('actor_id').eq('campaign_id', t.campaignId)) as { actor_id: string }[]).map((r) => r.actor_id));
    expect(await owners(world.playerA, 'trainings')).toEqual([t.wren.id]);
    expect(await owners(world.playerB, 'trainings')).toEqual([]);
    expect(await owners(world.playerB, 'given_levels')).toEqual([t.odo.id]);
    expect(await owners(world.playerA, 'given_levels')).toEqual([]);
    expect(await owners(world.playerB, 'level_ups')).toEqual([t.odo.id]);
    expect(await owners(world.playerA, 'level_ups')).toEqual([]);
    for (const table of ['trainings', 'given_levels', 'level_ups']) {
      expect((await owners(world.gm, table)).length).toBe(1);
      expect(await owners(world.outsider, table)).toEqual([]);
    }
  });

  // Purpose (hard rules 3 and 4): nobody writes these tables through the API, not even the GM, and nobody deletes a row.
  it('a direct write is refused, and nothing is deleted', async () => {
    for (const person of [world.playerA, world.gm]) {
      expect((await person.db.from('trainings').insert({ campaign_id: t.campaignId, actor_id: t.wren.id, level: 2, weeks: 1 }).select()).error).toBeTruthy();
      expect((await person.db.from('mentors').insert({ campaign_id: t.campaignId, actor_id: t.dame, name: 'Me', classes: 'any', level: 9 }).select()).error).toBeTruthy();
      expect((await person.db.from('level_ups').insert({ campaign_id: t.campaignId, actor_id: t.wren.id, class_index: 0, level: 2, hp_gain: 99 }).select()).error).toBeTruthy();
      expect((await person.db.from('given_levels').insert({ campaign_id: t.campaignId, actor_id: t.wren.id, class_index: 0, level: 2, reason: 'Me' }).select()).error).toBeTruthy();
      await person.db.from('trainings').delete().eq('campaign_id', t.campaignId);
      await person.db.from('mentors').delete().eq('campaign_id', t.campaignId);
    }
    expect((await world.gm.db.from('trainings').update({ state: 'done' }).eq('campaign_id', t.campaignId).select()).error).toBeTruthy();
    expect(must(await world.admin.from('trainings').select('state').eq('campaign_id', t.campaignId))).toEqual([{ state: 'asked' }]);
    expect(must(await world.admin.from('mentors').select('id').eq('campaign_id', t.campaignId))).toHaveLength(1);
  });

  // Purpose (hard rule 5, lu-16): a mentor the GM has not shown can't be picked for training.
  it("a player can't ask to train with a mentor the GM hasn't shown", async () => {
    const hidden = must(await world.admin.from('mentors').select('id, shown').eq('campaign_id', t.campaignId).single()) as { id: string; shown: boolean };
    expect(hidden.shown).toBe(false);
    expect(said(await as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {}, mentorId: hidden.id }))).toBe("That mentor isn't one your GM has shown.");
  });
});

describe('2. level.give (lu-28 to lu-30)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-29, lu-30): the GM gives the next level with a reason; the XP rises to the level's start; it is a ruling
  // with its reason on the line; Undo from the log takes the given level and the XP back.
  it('gives the next level with its reason, raises the XP, and is undone from the log', async () => {
    const given = await ok(as(world.gm, giveLevel, { character: t.odo, classIndex: 0, level: 4, reason: 'The keep door held', gains: [1000] }, 'The keep door held'));
    expect(given).toMatchObject({ level: 4, classIndex: 0, reason: 'The keep door held', undone: false });
    expect(((await actorOf(t.odo.id)).classes as { xp: number }[])[0]!.xp).toBe(6000);
    const line = must(await world.admin.from('events').select('fiat, reason').eq('campaign_id', t.campaignId).eq('type', 'level.give').eq('target_table', 'given_levels').single());
    expect(line).toEqual({ fiat: true, reason: 'The keep door held' });
    await ok(undo(world.gm, t, await latestEvent(t, 'level.give'), world.gm));
    expect(must(await world.admin.from('given_levels').select('undone').eq('id', given.id).single()).undone).toBe(true);
    expect(((await actorOf(t.odo.id)).classes as { xp: number }[])[0]!.xp).toBe(5000);
  });

  // Purpose: a level is given one at a time, the next only, and once; a player can't give one.
  it('refuses a skipped level, a second give, and a player', async () => {
    expect(said(await as(world.gm, giveLevel, { character: t.wren, classIndex: 0, level: 3, reason: 'Why not', gains: [] }))).toBe('A level is given one at a time: the next is level 2.');
    await ok(as(world.gm, giveLevel, { character: t.wren, classIndex: 0, level: 2, reason: 'Why not', gains: [] }));
    expect(said(await as(world.gm, giveLevel, { character: t.wren, classIndex: 0, level: 2, reason: 'Again', gains: [] }))).toBe('Level 2 is given already.');
    expect((await as(world.playerA, giveLevel, { character: t.wren, classIndex: 0, level: 2, reason: 'Me', gains: [] })).ok).toBe(false);
    expect(said(await as(world.gm, giveLevel, { character: t.odo, classIndex: 0, level: 4, reason: ' ', gains: [] }))).toBe('Say why you give the level.');
  });
});

describe('3. training.ask (lu-17)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-17): the owner asks to train with a mentor the GM has shown; the training is asked and its request, kind
  // `training`, waits for the GM with what was asked; the owner's Undo from the log takes both back.
  it('makes the training and its request, and the owner undoes both from the log', async () => {
    await ok(as(world.gm, markMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const mentor = await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const training = await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 3, cost: { heron: 600 }, mentorId: mentor.id, text: 'Wren asks to train for level 2' }));
    expect(training).toMatchObject({ level: 2, weeks: 3, cost: { heron: 600 }, mentorId: mentor.id, mentorName: 'Dame Orrin', state: 'asked', startedClock: null });
    const asked = await requestOf(training.requestId!);
    expect(asked).toMatchObject({ kind: 'training', status: 'waiting', requester_id: world.playerA.id, undone: false });
    // The GM reads it in Waiting for you; the other player does not.
    expect(must(await world.gm.db.from('requests').select('id').eq('id', training.requestId!))).toHaveLength(1);
    expect(must(await world.playerB.db.from('requests').select('id').eq('id', training.requestId!))).toEqual([]);
    await ok(undo(world.playerA, t, await latestEvent(t, 'training.ask'), world.playerA));
    expect(await trainingOf(training.id)).toMatchObject({ undone: true });
    expect(await requestOf(training.requestId!)).toMatchObject({ undone: true });
  });

  // Purpose: one training at a time: a second ask while one waits is refused; another player and the GM can't ask for
  // the character.
  it('refuses a second ask while one waits, and anyone but the owner', async () => {
    await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {} }));
    expect(said(await as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {} }))).toBe('A training is already asked for or under way.');
    expect((await as(world.playerB, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {} })).ok).toBe(false);
    expect((await as(world.gm, askTraining, { character: t.wren, level: 2, weeks: 2, cost: {} })).ok).toBe(false);
  });
});

describe('4. training.allow and training.notYet (lu-17)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-17): Allow takes the cost from the purse (its own coin line, with its words) and starts the weeks on the
  // campaign clock, and answers the request Yes. Undo of the Allow from the log puts the training and the request back;
  // the coin comes back by Undo on its own line.
  it('takes the cost, starts the weeks, answers Yes, and is undone from the log', async () => {
    const training = await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 2, cost: { heron: 300 } }));
    const allowed = await ok(as(world.gm, allowTraining, { training }));
    expect(allowed).toMatchObject({ state: 'allowed' });
    expect(allowed.startedClock).not.toBeNull();
    expect(await coinsOf(t.wren.id)).toEqual({ heron: 200 });
    expect((await requestOf(training.requestId!)).answer).toMatchObject({ kind: 'yesNo', yes: true });
    const coin = must(await world.admin.from('events').select('id, type, reason, request_id').eq('campaign_id', t.campaignId).eq('target_table', 'purses').eq('type', 'purse.remove').single()) as { id: string; type: string; reason: string; request_id: string };
    expect(coin).toMatchObject({ type: 'purse.remove', reason: 'Training for level 2' });
    const allowLine = must(await world.admin.from('events').select('request_id').eq('id', await latestEvent(t, 'training.allow')).single()) as { request_id: string };
    expect(coin.request_id).not.toBe(allowLine.request_id);

    await ok(undo(world.gm, t, await latestEvent(t, 'training.allow'), world.gm));
    expect(await trainingOf(training.id)).toMatchObject({ state: 'asked', started_clock: null });
    expect(await requestOf(training.requestId!)).toMatchObject({ status: 'waiting' });
    expect(await coinsOf(t.wren.id)).toEqual({ heron: 200 });
    await ok(undo(world.gm, t, coin.id, world.gm));
    expect(await coinsOf(t.wren.id)).toEqual({ heron: 500 });
  });

  // Purpose (lu-17): a purse short of the cost refuses the Allow whole, naming what the purse has; nothing changes.
  it('refuses a short purse, changing nothing', async () => {
    const other = await freshTable();
    const training = await ok(as(world.playerA, askTraining, { character: other.wren, level: 2, weeks: 3, cost: { heron: 900 } }));
    expect(said(await as(world.gm, allowTraining, { training }))).toBe('Wren has 500 heron.');
    expect(await trainingOf(training.id)).toMatchObject({ state: 'asked' });
    expect(await requestOf(training.requestId!)).toMatchObject({ status: 'waiting' });
    expect(await coinsOf(other.wren.id)).toEqual({ heron: 500 });
    expect((await as(world.playerA, allowTraining, { training })).ok).toBe(false);
  });

  // Purpose (lu-17): Not yet answers the request No; the training stays asked; Undo from the log puts the request back
  // to waiting; a training already answered can't be answered again.
  it('answers Not yet, and is undone from the log', async () => {
    const other = await freshTable();
    const training = await ok(as(world.playerA, askTraining, { character: other.wren, level: 2, weeks: 1, cost: {} }));
    await ok(as(world.gm, notYetTraining, { training, note: 'After the flood' }));
    expect((await requestOf(training.requestId!)).answer).toMatchObject({ kind: 'yesNo', yes: false, note: 'After the flood' });
    expect(await trainingOf(training.id)).toMatchObject({ state: 'asked' });
    expect(said(await as(world.gm, allowTraining, { training }))).toBe('That request was already answered.');
    // A new ask is let through once the last was answered Not yet.
    expect((await as(world.playerA, askTraining, { character: other.wren, level: 2, weeks: 1, cost: {} })).ok).toBe(true);
    await ok(undo(world.gm, other, await latestEvent(other, 'training.notYet'), world.gm));
    expect(await requestOf(training.requestId!)).toMatchObject({ status: 'waiting' });
    expect((await as(world.playerB, notYetTraining, { training })).ok).toBe(false);
  });
});

describe('5. the mentor list (lu-16, lu-19)', () => {
  let t: Table;
  beforeAll(async () => {
    t = await freshTable();
  }, 120_000);

  // Purpose (lu-19, lu-16): the GM marks a person, shows them, hides them and takes the mark off; each is undone from the
  // log, which puts the list back as it was.
  it('marks, shows, hides and unmarks, each undone from the log', async () => {
    const mentor = await ok(as(world.gm, markMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    expect(await mentorOf(mentor.id)).toMatchObject({ marked: true, shown: false, from_pack: false });
    await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    expect(await mentorOf(mentor.id)).toMatchObject({ shown: true });
    await ok(as(world.gm, hideMentor, { mentor: { ...mentor, version: await versionOf(mentor.id) } }));
    expect(await mentorOf(mentor.id)).toMatchObject({ shown: false });
    await ok(undo(world.gm, t, await latestEvent(t, 'mentor.hide'), world.gm));
    expect(await mentorOf(mentor.id)).toMatchObject({ shown: true });
    await ok(as(world.gm, unmarkMentor, { mentor: { ...mentor, version: await versionOf(mentor.id) } }));
    expect(await mentorOf(mentor.id)).toMatchObject({ marked: false, shown: false });
    await ok(undo(world.gm, t, await latestEvent(t, 'mentor.unmark'), world.gm));
    expect(await mentorOf(mentor.id)).toMatchObject({ marked: true, shown: true });
    await ok(undo(world.gm, t, await latestEvent(t, 'mentor.show'), world.gm));
    expect(await mentorOf(mentor.id)).toMatchObject({ shown: false });
    await ok(undo(world.gm, t, await latestEvent(t, 'mentor.mark'), world.gm));
    expect(await mentorOf(mentor.id)).toMatchObject({ undone: true });
  });

  // Purpose (lu-16): a pack's mentor joins the list when the GM shows it, marked as the pack's; a person neither the
  // pack's mentor nor marked can't be shown; a player can do none of it.
  it("shows a pack's mentor, and refuses the rest", async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: t.campaignId, name: 'Homebrew', kind: 'homebrew' }).select('id').single()).id as string;
    const shown = await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { packId: pack, entryId: 'gaffer-sedge' }, words: { ...ORRIN, name: 'Gaffer Sedge', level: 5, trainsTo: 4, place: 'The Mill House' } }));
    expect(await mentorOf(shown.id)).toMatchObject({ from_pack: true, marked: false, shown: true, place: 'The Mill House' });
    expect((must(await world.playerA.db.rpc('shown_mentors', { campaign: t.campaignId })) as { id: string; name: string }[]).filter((m) => m.id === shown.id).map((m) => m.name)).toEqual(['Gaffer Sedge']);
    const odoAsPerson = { actorId: t.odo.id };
    expect(said(await as(world.gm, showMentor, { campaignId: t.campaignId, person: odoAsPerson, words: ORRIN }))).toBe('Mark them as a mentor first.');
    expect((await as(world.playerA, markMentor, { campaignId: t.campaignId, person: odoAsPerson, words: ORRIN })).ok).toBe(false);
    expect(said(await as(world.gm, markMentor, { campaignId: t.campaignId, person: odoAsPerson, words: { ...ORRIN, level: 0 } }))).toBe("A mentor's level is a whole number from 1 to 100.");
  });
});

describe('6. level.confirm (lu-25, lu-26, lu-31, lu-32)', () => {
  // A training Wren has done with Dame Orrin, allowed by the GM, and the level taken with it.
  async function levelled(t: Table) {
    await ok(as(world.gm, markMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const mentor = await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const asked = await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 1, cost: { heron: 100 }, mentorId: mentor.id }));
    const training = await ok(as(world.gm, allowTraining, { training: asked }));
    const picks = { traits: { 'warden-talents': ['steady-flame'] }, spells: [] };
    const record = await ok(as(world.playerA, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 5, hpRoll: 5, figures: { attack: 2 }, picks, trainingId: training.id }));
    return { training, record, picks };
  }
  const before = { level: 1, classes: [{ classRef: 'lantern-warden', level: 1, xp: 2100 }], hp_max: 8, hp_current: 8 };

  // Purpose (lu-26): the owner takes the level: the class's level and the character's up by one, the hit points up by
  // the gain, the figures written; one record with the roll, the picks and the mentor; the training done.
  it('takes the level with its record, and the training is done', async () => {
    const t = await freshTable();
    const { training, record, picks } = await levelled(t);
    expect(await actorOf(t.wren.id)).toMatchObject({ level: 2, classes: [{ classRef: 'lantern-warden', level: 2, xp: 2100 }], hp_max: 13, hp_current: 13, fields: { attack: 2 } });
    expect(record).toMatchObject({ level: 2, classIndex: 0, hpRoll: 5, hpGain: 5, picks, mentorName: 'Dame Orrin', trainingId: training.id, undone: false });
    expect(await trainingOf(training.id)).toMatchObject({ state: 'done' });
    const lines = must(await world.admin.from('events').select('target_table').eq('campaign_id', t.campaignId).eq('type', 'level.confirm')) as { target_table: string }[];
    expect(lines.map((l) => l.target_table).sort()).toEqual(['actors', 'level_ups']);
  });

  // Purpose (lu-31, lu-32): the owner's Undo from the log puts the character back and marks the record undone, kept
  // with its picks; the training stays done and its cost spent.
  it("the owner's Undo puts the character back, keeps the record and the training done", async () => {
    const t = await freshTable();
    const { training, record, picks } = await levelled(t);
    await ok(undo(world.playerA, t, await latestEvent(t, 'level.confirm'), world.playerA));
    expect(await actorOf(t.wren.id)).toMatchObject({ ...before, fields: {} });
    expect(must(await world.playerA.db.from('level_ups').select('undone, picks').eq('id', record.id).single())).toEqual({ undone: true, picks });
    expect(await trainingOf(training.id)).toMatchObject({ state: 'done' });
    expect(await coinsOf(t.wren.id)).toEqual({ heron: 400 });
    // The level waits again: taking it once more is let through.
    expect((await as(world.playerA, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 5, hpRoll: 5 })).ok).toBe(true);
  });

  // Purpose (lu-32, the two doors): the GM's Undo of the same level from the log leaves the same state as the owner's.
  it("the GM's Undo leaves the same state as the owner's", async () => {
    const t = await freshTable();
    const { training, record } = await levelled(t);
    await ok(undo(world.gm, t, await latestEvent(t, 'level.confirm'), world.playerA));
    expect(await actorOf(t.wren.id)).toMatchObject({ ...before, fields: {} });
    expect(must(await world.admin.from('level_ups').select('undone').eq('id', record.id).single()).undone).toBe(true);
    expect(await trainingOf(training.id)).toMatchObject({ state: 'done' });
  });

  // Purpose (hard rule 3): a level skipped, a score in the figures, another player's character, and a training for
  // another level are refused; a player still can't change their approved character's level or Max HP by hand.
  it('refuses what does not fit, and the guards still hold outside it', async () => {
    const t = await freshTable();
    expect(said(await as(world.playerA, confirmLevel, { character: t.wren, classIndex: 0, level: 3, hpGain: 4 }))).toBe('A level is taken one at a time: the next is level 2.');
    expect((await as(world.playerB, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 4 })).ok).toBe(false);
    expect(said(await as(world.playerA, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 4, figures: { _details: {} } }))).toBe("A level-up doesn't change a score: your GM does, from Edit.");
    const asked = await ok(as(world.playerA, askTraining, { character: t.wren, level: 2, weeks: 1, cost: {} }));
    expect(said(await as(world.playerA, confirmLevel, { character: t.wren, classIndex: 0, level: 2, hpGain: 4, trainingId: asked.id }))).toBe("That training isn't for this level.");
    expect((await world.playerA.db.from('actors').update({ level: 5 }).eq('id', t.wren.id).select()).error).toBeTruthy();
    expect((await world.playerA.db.from('actors').update({ hp_max: 99 }).eq('id', t.wren.id).select()).error).toBeTruthy();
    expect((await world.playerA.db.from('actors').update({ classes: [{ classRef: 'lantern-warden', level: 9, xp: 2100 }] }).eq('id', t.wren.id).select()).error).toBeTruthy();
    expect(await actorOf(t.wren.id)).toMatchObject(before);
  });
});

describe('6b. only a real level-up opens the guards to its Undo', () => {
  // Purpose (hard rule 3; 20261211210000_lu7_830_confirm_proof.sql): a plain change of a character while it waits,
  // sent under the name level.confirm (a device names its own requests), is not a level-up: once the GM approves the
  // character, its owner's Undo of that line can't put back a level or a Max HP only the GM may change.
  it("refuses the owner's Undo of a change merely named level.confirm", async () => {
    const t = await freshTable();
    const waiting = must(
      await world.admin
        .from('actors')
        .insert({ campaign_id: t.campaignId, kind: 'pc', name: 'Wren the Second', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'pending', status: 'active', level: 1, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }], hp_max: 99 })
        .select('id')
        .single(),
    ).id as string;
    const named = taggedDb(world.playerA.db as unknown as Db, { type: 'level.confirm', level: 'simple', requestId: crypto.randomUUID() });
    must(await named.from('actors').update({ hp_max: 8, level: 2 }).eq('id', waiting).select('id'));
    must(await world.admin.from('actors').update({ approval: 'approved' }).eq('id', waiting).select('id'));
    expect((await undo(world.playerA, t, await latestEvent(t, 'level.confirm'), world.playerA)).ok).toBe(false);
    expect(await actorOf(waiting)).toMatchObject({ hp_max: 8, level: 2 });
  });
});

describe('7. the logged commands', () => {
  // Purpose: the group's nine commands are logged, Simple; all but the player's two (training.ask, level.confirm) the GM's.
  it('has the nine rows', async () => {
    const names = ['level.confirm', 'level.give', 'mentor.hide', 'mentor.mark', 'mentor.show', 'mentor.unmark', 'training.allow', 'training.ask', 'training.notYet'];
    const rows = must(await world.playerA.db.from('logged_commands').select('name, level, gm_only').in('name', names).order('name'));
    expect(rows).toEqual(names.map((name) => ({ name, level: 'simple', gm_only: name !== 'training.ask' && name !== 'level.confirm' })));
  });
});
