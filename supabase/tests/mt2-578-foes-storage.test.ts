// Monsters at the table, MT-2 (#578; docs/specs/monsters-at-the-table.md, "D. Storage and commands" and Testing
// Decisions, seam 2; supabase/migrations/20261216230000_mt2_578_foes_storage.sql). TEST project, or a local stack;
// invented names only ("Mudling", "Reed drake, grown").
//   1. The picked kind: the GM picks one of a row's kinds for the row now picked; a player and an outsider are refused
//      and read nothing of it; a pick for another row hides the old one in the app and erases nothing; Undo from the
//      log puts the old pick back.
//   2. The foes: the GM adds them, numbered on from the highest of the kind on the card, an undone foe's number
//      included; each starts at its maximum (none: "Set max"), its eye shut; hit points are whole numbers, never below
//      0; a player and an outsider can't read or write them, and can't add, change or show one. An add's Undo marks
//      its foes undone and erases nothing. The same request sent again changes nothing.
//   3. The players' reader: per shown, not undone foe, the kind's name, the number and the word, worked out here by
//      the same rule as the app's (foeWordCases.ts: every case, the edges at exactly half, 0 and no maximum); never
//      hit points; a hidden or undone foe is not returned, nor one whose card or its hit was undone; a shown foe stays
//      after the GM's Done or Dismiss (ruled 17 Dec) until the GM shuts its eye; an outsider reads nothing.
//   4. Hidden means hidden in the log too: the four commands' lines are the GM's alone, and Undo from the log reverses
//      each (the logged-commands check, m3-health).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { dismissEncounter, queueEncounter, startEncounter, toWaitingEncounter, type WaitingEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addEncounterFoes, loadEncounterFoes, loadShownFoes, pickEncounterKind, pickedKindOf, rowKeyOf, setFoeHp, showFoe, type EncounterFoe } from '../../src/modules/expedition/encounterFoes.ts';
import { FOE_WORD_CASES } from '../../src/modules/expedition/foeWordCases.ts';
import { recordCheck, type CheckResult } from '../../src/modules/expedition/reminderPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

/** What a foe's row may hold; the players' reader must hold none of its hit points. */
const PLAYER_KEYS = ['id', 'kind_name', 'number', 'stat_block_id', 'word'];

let campaignId: string;

/** A fresh waiting card in the campaign, from a hit the GM recorded and queued. */
async function freshCard(): Promise<WaitingEncounter> {
  const hit = (await ok(as(world.gm, recordCheck, { campaignId, record: { checkKey: `check:mode:wander-${crypto.randomUUID()}`, name: 'Wandering things', source: 'mode' as const, outcome: 'hit' as const, modifiers: [] } }))) as CheckResult;
  return ok(as(world.gm, queueEncounter, { campaignId, result: hit }));
}
const add = (person: Person, card: WaitingEncounter, maxima: (number | null)[], statBlockId = 'mudling', kindName = 'Mudling') =>
  as(person, addEncounterFoes, { campaignId, encounterId: card.id, statBlockId, packId: null, kindName, maxima });
const foesOf = async (card: WaitingEncounter) => (await loadEncounterFoes(asDb(world.gm), card.id))!;
const cardRow = async (card: WaitingEncounter) => toWaitingEncounter(must(await world.admin.from('waiting_encounters').select('*').eq('id', card.id).single()));
/** The newest line of a kind that isn't itself undone, undone from the log by the GM. */
async function undoNewest(type: string) {
  const made = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }));
  const undone = new Set(must(await world.admin.from('events').select('reverts_event_id').eq('campaign_id', campaignId).not('reverts_event_id', 'is', null)).map((e) => e.reverts_event_id));
  const newest = made.find((e) => !undone.has(e.id))!;
  return as(world.gm, undoChange, { campaignId, eventId: newest.id as string, authorUserId: world.gm.id });
}

beforeAll(async () => {
  world = await buildWorld();
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Mudflats', created_by: world.gm.id }).select().single());
  campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Reed the Ferrywarden', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 }).select('id'));
  // The cards wait on the expedition under way, as the GM's Scene reads them.
  await ok(as(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Mudflats' }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await tearDownWorld(world);
}, 60_000);

describe('1. the picked kind is the GM alone, for the row it was picked for', () => {
  it('the GM picks a kind; a pick for another row hides it in the app and erases nothing; Undo from the log puts the old pick back', async () => {
    const card = await freshCard();
    const first = await ok(as(world.gm, pickEncounterKind, { campaignId, encounter: card, statBlockId: 'reed-drake-grown', packId: null, row: rowKeyOf('bog-things', '3') }));
    expect(pickedKindOf(first, { tableId: 'bog-things', roll: '3' })).toEqual({ statBlockId: 'reed-drake-grown', packId: null });
    // The same kind for the same row again is refused (nothing would change, and its Undo would reach an older pick).
    expect(said(await as(world.gm, pickEncounterKind, { campaignId, encounter: first, statBlockId: 'reed-drake-grown', packId: null, row: rowKeyOf('bog-things', '3') }))).toBe('That kind is picked already.');
    // Another row picked on the card: the old pick no longer shows, and stays stored.
    expect(pickedKindOf(await cardRow(card), { tableId: 'bog-things', roll: '4-5' })).toBeNull();
    expect((await cardRow(card)).kind).toEqual({ statBlockId: 'reed-drake-grown', packId: null, row: 'bog-things#3' });
    const second = await ok(as(world.gm, pickEncounterKind, { campaignId, encounter: first, statBlockId: 'reed-drake-young', packId: null, row: rowKeyOf('bog-things', '3') }));
    expect(second.kind?.statBlockId).toBe('reed-drake-young');
    expect(said(await undoNewest('encounter.pickKind'))).toBe('done');
    expect((await cardRow(card)).kind?.statBlockId).toBe('reed-drake-grown');
  });

  it("a player and an outsider are refused, and read nothing of the card's pick", async () => {
    const card = await freshCard();
    for (const person of [world.playerA, world.outsider]) {
      expect(said(await as(person, pickEncounterKind, { campaignId, encounter: card, statBlockId: 'reed-drake-grown', packId: null, row: 'bog-things#3' }))).toBe("You don't have permission to do that.");
      expect((await person.db.rpc('pick_encounter_kind', { encounter: card.id, stat_block: 'reed-drake-grown', row_key: 'bog-things#3' })).error?.code).toBe('42501');
      expect(must(await person.db.from('waiting_encounters').select('id, kind_stat_block').eq('id', card.id))).toEqual([]);
      const tried = await person.db.from('waiting_encounters').update({ kind_stat_block: 'mudling', kind_row: 'bog-things#3' }).eq('id', card.id).select();
      expect(tried.data ?? []).toEqual([]);
    }
    expect((await cardRow(card)).kind).toBeNull();
  });
});

describe('2. the foes on a card are the GM alone', () => {
  it('numbers carry on from the highest of the kind, an undone foe included; each starts at its maximum, its eye shut', async () => {
    const card = await freshCard();
    const two = await ok(add(world.gm, card, [6, null]));
    expect(two.map((f) => [f.kindName, f.number, f.hp, f.hpMax, f.shown])).toEqual([
      ['Mudling', 1, 6, 6, false],
      ['Mudling', 2, null, null, false],
    ]);
    // Another kind on the same card starts at 1.
    expect((await ok(add(world.gm, card, [11], 'reed-drake-grown', 'Reed drake, grown'))).map((f) => f.number)).toEqual([1]);
    // The add's Undo marks its foes undone and erases nothing ...
    const third = await ok(add(world.gm, card, [5]));
    expect(third.map((f) => f.number)).toEqual([3]);
    expect(said(await undoNewest('encounter.addFoes'))).toBe('done');
    const after = await foesOf(card);
    expect(after.filter((f) => f.statBlockId === 'mudling').map((f) => [f.number, f.undone])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ]);
    // ... and the next add carries on past it.
    expect((await ok(add(world.gm, card, [4, 4]))).map((f) => f.number)).toEqual([4, 5]);
  });

  it('the same request sent again (its answer lost) changes nothing: the add gives back its foes, the show its foe', async () => {
    const card = await freshCard();
    const requestId = crypto.randomUUID();
    const first = await ok(as(world.gm, addEncounterFoes, { campaignId, encounterId: card.id, statBlockId: 'mudling', packId: null, kindName: 'Mudling', maxima: [4, 4] }, requestId));
    const again = await ok(as(world.gm, addEncounterFoes, { campaignId, encounterId: card.id, statBlockId: 'mudling', packId: null, kindName: 'Mudling', maxima: [4, 4] }, requestId));
    expect(again.map((f) => f.id)).toEqual(first.map((f) => f.id));
    expect((await foesOf(card)).map((f) => f.number)).toEqual([1, 2]);
    const showing = crypto.randomUUID();
    const shown = await ok(as(world.gm, showFoe, { campaignId, foe: first[0]!, shown: true }, showing));
    const shownAgain = await ok(as(world.gm, showFoe, { campaignId, foe: first[0]!, shown: true }, showing));
    expect([shown.shown, shownAgain.shown, shownAgain.version]).toEqual([true, true, shown.version]);
    expect(must(await world.admin.from('events').select('id').eq('request_id', showing))).toHaveLength(1);
  });

  it("an add's Undo from the log marks every foe of that add undone", async () => {
    const card = await freshCard();
    await ok(add(world.gm, card, [3, 3, 3]));
    expect(said(await undoNewest('encounter.addFoes'))).toBe('done');
    expect((await foesOf(card)).map((f) => f.undone)).toEqual([true, true, true]);
  });

  it('hit points are whole numbers, 0 allowed, never below 0; "Set max" fills the empty current ones; Undo puts each back', async () => {
    const card = await freshCard();
    const [full, unset] = await ok(add(world.gm, card, [8, null]));
    const down = await ok(as(world.gm, setFoeHp, { campaignId, foe: full!, part: 'current' as const, value: 0 }));
    expect([down.hp, down.hpMax]).toEqual([0, 8]);
    expect(said(await as(world.gm, setFoeHp, { campaignId, foe: down, part: 'current' as const, value: -1 }))).toBe('Hit points are a whole number, 0 or more.');
    expect(said(await as(world.gm, setFoeHp, { campaignId, foe: down, part: 'current' as const, value: 2.5 }))).toBe('Hit points are a whole number, 0 or more.');
    // The database refuses them too, whatever a device sends.
    for (const value of [-1, 2.5]) {
      expect((await world.gm.db.rpc('set_foe_hp', { foe: down.id, part: 'current', value })).error).not.toBeNull();
    }
    expect((await world.gm.db.rpc('add_encounter_foes', { encounter: card.id, stat_block: 'mudling', kind_name: 'Mudling', maxima: [-3] })).error?.message).toBe('Hit points are a whole number, 0 or more.');
    expect((await world.admin.from('encounter_foes').update({ hp: -1 }).eq('id', down.id).select()).error).not.toBeNull();
    const set = await ok(as(world.gm, setFoeHp, { campaignId, foe: unset!, part: 'max' as const, value: 12 }));
    expect([set.hp, set.hpMax]).toEqual([12, 12]);
    expect(said(await undoNewest('encounter.foeHp'))).toBe('done');
    const back = (await foesOf(card)).find((f) => f.id === unset!.id)!;
    expect([back.hp, back.hpMax]).toEqual([null, null]);
  });

  it('a player and an outsider read no foe and change none; the API refuses a direct write, even the GM’s', async () => {
    const card = await freshCard();
    const [foe] = await ok(add(world.gm, card, [8]));
    for (const person of [world.playerA, world.outsider]) {
      expect(must(await person.db.from('encounter_foes').select('id').eq('encounter_id', card.id))).toEqual([]);
      for (const call of [
        person.db.rpc('add_encounter_foes', { encounter: card.id, stat_block: 'mudling', kind_name: 'Mudling', maxima: [8] }),
        person.db.rpc('set_foe_hp', { foe: foe!.id, part: 'current', value: 1 }),
        person.db.rpc('show_foe', { foe: foe!.id, shown: true }),
      ]) {
        expect((await call).error?.code).toBe('42501');
      }
      expect((await person.db.from('encounter_foes').update({ hp: 1 }).eq('id', foe!.id).select()).data ?? []).toEqual([]);
    }
    expect((await world.gm.db.from('encounter_foes').update({ hp: 1 }).eq('id', foe!.id).select()).error?.code).toBe('42501');
    expect((await world.gm.db.from('encounter_foes').insert({ campaign_id: campaignId, encounter_id: card.id, stat_block_id: 'mudling', kind_name: 'Mudling', number: 9 }).select()).error).not.toBeNull();
    expect((await foesOf(card)).map((f) => [f.hp, f.shown])).toEqual([[8, false]]);
  });

});

describe("3. the players' reader gives each shown foe's word, never its hit points", () => {
  let card: WaitingEncounter;
  let foes: EncounterFoe[];

  beforeAll(async () => {
    card = await freshCard();
    // One foe a case, its maximum as the case has it; each shown, then its current hit points set as the case has them.
    foes = await ok(add(world.gm, card, FOE_WORD_CASES.map((c) => c.hpMax)));
    for (const [i, c] of FOE_WORD_CASES.entries()) {
      let foe = foes[i]!;
      foe = await ok(as(world.gm, showFoe, { campaignId, foe, shown: true }));
      if (c.hp !== null && c.hp !== foe.hp) foe = await ok(as(world.gm, setFoeHp, { campaignId, foe, part: 'current' as const, value: c.hp }));
      foes[i] = foe;
    }
  }, 120_000);

  it.each(FOE_WORD_CASES.map((c, i) => [c.says, i] as const))('%s', async (_says, i) => {
    const shown = (await loadShownFoes(asDb(world.playerA), campaignId))!;
    const read = shown.find((f) => f.id === foes[i]!.id);
    expect(read?.word ?? null).toBe(FOE_WORD_CASES[i]!.word);
  });

  it('a player reads the name, the number and the word, and no hit points', async () => {
    const rows = must(await world.playerA.db.rpc('foes_for_players', { campaign: campaignId }));
    expect(rows.length).toBeGreaterThanOrEqual(FOE_WORD_CASES.length);
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(PLAYER_KEYS);
    expect(JSON.stringify(rows)).not.toMatch(/hp/);
    const first = (rows as { id: string; kind_name: string; number: number; word: string | null }[]).find((r) => r.id === foes[0]!.id)!;
    expect([first.kind_name, first.number, first.word]).toEqual(['Mudling', 1, 'Unhurt']);
  });

  it('a hidden foe is not returned; Undo of a show hides it again; an undone foe or card sends nothing', async () => {
    const wisps = async () => (await loadShownFoes(asDb(world.playerA), campaignId))!.filter((f) => f.kindName === 'Bog wisp').map((f) => f.number);
    // An undone add's foes: never shown, never returned.
    const early = await freshCard();
    await ok(add(world.gm, early, [5], 'bog-wisp', 'Bog wisp'));
    expect(said(await undoNewest('encounter.addFoes'))).toBe('done');
    // A card with three: the first left hidden, the second shown and its show undone, the third shown.
    const extra = await freshCard();
    const [, shut, open] = await ok(add(world.gm, extra, [5, 5, 5], 'bog-wisp', 'Bog wisp'));
    await ok(as(world.gm, showFoe, { campaignId, foe: shut!, shown: true }));
    expect(said(await undoNewest('encounter.showFoe'))).toBe('done');
    await ok(as(world.gm, showFoe, { campaignId, foe: open!, shown: true }));
    expect(await wisps()).toEqual([3]);
    // The card itself undone (its queue's Undo): its shown foe goes from the players too, and no row is erased.
    expect(said(await undoNewest('encounter.queue'))).toBe('done');
    expect(await wisps()).toEqual([]);
    expect(must(await world.admin.from('encounter_foes').select('id').eq('encounter_id', extra.id))).toHaveLength(3);
  });

  it("a shown foe stays with the players after the GM's Done or Dismiss (ruled 17 Dec), and goes when its hit is undone", async () => {
    const shownGoblins = async () => (await loadShownFoes(asDb(world.playerA), campaignId))!.filter((f) => f.kindName === 'Fen goblin').length;
    const shownOn = async () => {
      const card = await freshCard();
      const [foe] = await ok(add(world.gm, card, [6], 'fen-goblin', 'Fen goblin'));
      const open = await ok(as(world.gm, showFoe, { campaignId, foe: foe!, shown: true }));
      return { card: await cardRow(card), foe: open };
    };
    // Its hit undone: the GM's card goes with it (encounterCardsOf), and so does the players' foe.
    await shownOn();
    expect(await shownGoblins()).toBe(1);
    expect(said(await undoNewest('check.record'))).toBe('done');
    expect(await shownGoblins()).toBe(0);
    // Done (the card started) and Dismiss: the shown foe stays on the players' Scene, its word as before.
    const done = await shownOn();
    expect(await shownGoblins()).toBe(1);
    await ok(as(world.gm, startEncounter, { campaignId, encounter: done.card }));
    expect(await shownGoblins()).toBe(1);
    const dismissed = await shownOn();
    expect(await shownGoblins()).toBe(2);
    await ok(as(world.gm, dismissEncounter, { campaignId, encounter: dismissed.card }));
    expect(await shownGoblins()).toBe(2);
    // Nothing erased: the foes are all still stored, eyes open.
    expect(must(await world.admin.from('encounter_foes').select('shown').eq('campaign_id', campaignId).eq('stat_block_id', 'fen-goblin')).map((f) => f.shown)).toEqual([true, true, true]);
    // The GM's eye still shuts after Done (the command; no screen reaches that card yet): it leaves the players.
    await ok(as(world.gm, showFoe, { campaignId, foe: done.foe, shown: false }));
    expect(await shownGoblins()).toBe(1);
  });

  it('an outsider reads nothing', async () => {
    expect(must(await world.outsider.db.rpc('foes_for_players', { campaign: campaignId }))).toEqual([]);
  });
});

describe('4. hidden means hidden in the log too', () => {
  it("the four commands' lines and their Undo lines are the GM's alone; a player reads none", async () => {
    const types = ['encounter.pickKind', 'encounter.addFoes', 'encounter.foeHp', 'encounter.showFoe'];
    const lines = must(await world.admin.from('events').select('type, audience, level').eq('campaign_id', campaignId).in('type', types));
    expect(new Set(lines.map((l) => l.type))).toEqual(new Set(types));
    expect([...new Set(lines.map((l) => `${l.audience} ${l.level}`))]).toEqual(['gm verbose']);
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaignId).in('type', types))).toEqual([]);
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'encounter_foes'))).toEqual([]);
  });
});
