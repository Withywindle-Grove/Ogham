// fix-1193 (Francis's ruling of 2026-12-12 on #951's ⚑ 1): a trap's Sprung / Not sprung answer (a check result keyed
// `trap:<visit>:<hazard>`, src/modules/expedition/traps.ts) stays the GM's. It reaches players only once the GM has
// shown that trap's hazard to them (its look piece's eye, place.showPiece); once shown it stays revealed, even if the
// eye is closed again; an Undo of the show takes the reveal back. Until then the built rule (sf-22: every check result
// reaches players at the next Downtime) leaves a trap's answer out, its row and its log line alike. A revealed trap's
// answer follows the built rule as before (at Downtime). The GM's reads, log and Undo are unchanged.
// TEST project only (CI: a local Supabase); invented content.
//   Purpose:
//   1. Before Downtime, a player reads neither a trap's answer nor its log line (as built).
//   2. After Downtime, a player still reads no answer of a trap whose hazard was never shown, though another hazard of
//      the same place was shown.
//   3. After Downtime, a player reads no log line of that unrevealed trap's answer.
//   4. After Downtime, the GM reads the unrevealed trap's answer and its line, and a plain check result of the same
//      campaign reaches the player as before.
//   5. A trap whose hazard the GM showed, then hid again, reaches the player at Downtime, its row and its line.
//   6. A trap whose hazard's show the GM undid stays hidden from the player after Downtime.
//   7. At a place with no map key ("The pit", not "The pit in 3"), a shown trap's answer reaches the player at
//      Downtime too.
//   8. The GM's Undo of a trap's answer still works.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { hidePiece, loadGroupPlaces, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { endExpedition, startDowntime, startExpedition } from '../../src/modules/expedition/play.ts';
import { loadCheckResults, recordCheck } from '../../src/modules/expedition/reminderPlay.ts';
import { trapKey } from '../../src/modules/expedition/traps.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const latestEvent = async (campaignId: string, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = async (campaignId: string, type: string) => ok(as(world.gm, undoChange, { campaignId, eventId: await latestEvent(campaignId, type), authorUserId: world.gm.id }));
/** The names of the check results a person's device reads. */
const resultNames = async (person: Person, campaignId: string) => ((await loadCheckResults(asDb(person), campaignId)) ?? []).map((r) => r.name);
/** The log lines about one check result a person's device reads. */
const linesAbout = async (person: Person, campaignId: string, resultId: string) =>
  must(await person.db.from('events').select('id, type').eq('campaign_id', campaignId).eq('target_table', 'check_results').eq('target_id', resultId));

/**
 * A fresh campaign under way at a place made from a pack (map key 3, or none), with two hazards' look pieces as a pack's
 * place makes them (the GM's name for each in gm_value): the pit and a swinging blade. The GM answers the pit's trap
 * card (Not sprung). `then` runs while the expedition is under way; then the expedition ends and the campaign goes into
 * Downtime unless `downtime` is false.
 */
async function trapTable(opts: { key?: string | null; downtime?: boolean; then?: (t: { campaignId: string; visit: string; pit: string; blade: string }) => Promise<unknown> } = {}) {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Sunken Undercroft', created_by: world.gm.id }).select().single());
  const campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  const key = opts.key === undefined ? '3' : opts.key;
  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Flooded crypt (GM)', pack_key: key }).select('id').single()).id as string;
  const hazard = async (body: string, name: string, position: number) =>
    must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: placeId, kind: 'hazard', body, position, gm_value: name, gm_trigger: 'Stepped on' }).select('id').single()).id as string;
  const pit = await hazard('A seam of loose flagstones', 'The pit', 1);
  const blade = await hazard('A slot in the lintel, crusted with rust', 'A swinging blade', 2);
  const expedition = await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', placeId }));
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, expedition.id))!.get(1)!.id;
  const trapName = key ? `The pit in ${key}` : 'The pit';
  const answer = await ok(as(world.gm, recordCheck, { campaignId, record: { checkKey: trapKey(visit, 'hazard-0'), name: trapName, source: 'location' as const, outcome: 'miss' as const, modifiers: [] } }));
  const plain = await ok(as(world.gm, recordCheck, { campaignId, record: { checkKey: 'gm:listen', name: 'Listen for bog lurkers', source: 'gm' as const, outcome: 'miss' as const, modifiers: [] } }));
  await opts.then?.({ campaignId, visit, pit, blade });
  if (opts.downtime !== false) {
    await ok(as(world.gm, endExpedition, { campaignId, expedition }));
    await ok(as(world.gm, startDowntime, { campaignId, refills: {} }));
  }
  return { campaignId, visit, pit, blade, trapName, answer, plain };
}
const show = (t: { campaignId: string; visit: string }, piece: string) => ok(as(world.gm, showPiece, { campaignId: t.campaignId, row: { id: t.visit }, piece: { id: piece } }));
const hide = (t: { campaignId: string; visit: string }, piece: string) => ok(as(world.gm, hidePiece, { campaignId: t.campaignId, row: { id: t.visit }, piece: { id: piece } }));

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a trap whose hazard the GM never showed', () => {
  // The blade is shown, the pit never; then Downtime.
  let t: Awaited<ReturnType<typeof trapTable>>;
  beforeAll(async () => {
    t = await trapTable({ then: (at) => show(at, at.blade) });
  }, 120_000);

  it('before Downtime, a player reads neither its answer nor its line', async () => {
    const early = await trapTable({ downtime: false });
    expect(await resultNames(world.playerA, early.campaignId)).toEqual([]);
    expect(await linesAbout(world.playerA, early.campaignId, early.answer.id)).toEqual([]);
  });

  it.fails('after Downtime, a player still reads no answer of it, though another hazard of the place was shown', async () => {
    expect(await resultNames(world.playerA, t.campaignId)).not.toContain(t.trapName);
  });

  it.fails('after Downtime, a player reads no log line of its answer', async () => {
    expect(await linesAbout(world.playerA, t.campaignId, t.answer.id)).toEqual([]);
  });

  it('after Downtime, the GM reads its answer and its line, and a plain check result reaches the player as before', async () => {
    expect(await resultNames(world.gm, t.campaignId)).toContain(t.trapName);
    expect((await linesAbout(world.gm, t.campaignId, t.answer.id)).length).toBeGreaterThan(0);
    expect(await resultNames(world.playerA, t.campaignId)).toContain('Listen for bog lurkers');
  });
});

describe('a trap whose hazard the GM showed', () => {
  it('reaches the player at Downtime, its row and its line, even after the GM closed its eye again', async () => {
    const t = await trapTable({
      then: async (at) => {
        await show(at, at.pit);
        await hide(at, at.pit);
      },
    });
    expect(await resultNames(world.playerA, t.campaignId)).toContain(t.trapName);
    expect((await linesAbout(world.playerA, t.campaignId, t.answer.id)).length).toBeGreaterThan(0);
  });

  it.fails('stays hidden from the player after Downtime when the GM undid the show', async () => {
    const t = await trapTable({
      then: async (at) => {
        await show(at, at.pit);
        await undo(at.campaignId, 'place.showPiece');
      },
    });
    expect(await resultNames(world.playerA, t.campaignId)).not.toContain(t.trapName);
  });

  it('at a place with no map key, reaches the player at Downtime too', async () => {
    const t = await trapTable({ key: null, then: (at) => show(at, at.pit) });
    expect(t.trapName).toBe('The pit');
    expect(await resultNames(world.playerA, t.campaignId)).toContain('The pit');
  });
});

describe("the GM's Undo of a trap's answer", () => {
  it('still takes the answer back', async () => {
    const t = await trapTable({ downtime: false });
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', 'check.record').eq('target_id', t.answer.id).limit(1))[0]!.id as string;
    await ok(as(world.gm, undoChange, { campaignId: t.campaignId, eventId: line, authorUserId: world.gm.id }));
    expect(must(await world.admin.from('check_results').select('undone').eq('id', t.answer.id).single())).toEqual({ undone: true });
  });
});
