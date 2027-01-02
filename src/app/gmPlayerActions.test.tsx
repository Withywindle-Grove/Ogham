// A character's choice for the turn, now that no screen asks for one (scene-build SB18, pts-1; #1693): the old Player
// Actions (DT2, #947, #948) left, and their commands stay for the lines a campaign holds and their Undo. Invented
// campaign, people, places and actions (hard rule 2), on the stand-in database. What it checks, in plain words:
//   * the GM's line for a character is set, and the log's Undo takes it back;
//   * a new choice replaces the old one;
//   * Next turn closes the turn's lines, and the log's one Next turn line names each character's action.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from './commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { loadTurnLineNames, turnLineIds } from '../modules/expedition/clockLog.ts';
import { setTurnAction } from '../modules/expedition/dungeonTurn.ts';
import { advanceTime } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let gmId: string;
let samId: string;
let wenna: string;
let tamsin: string;
const db = () => world.db as unknown as Db;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  samId = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Gull Tower', gmId);
  wenna = world.addCharacter(campaign, 'Wenna', { ownerId: samId });
  tamsin = world.addCharacter(campaign, 'Tamsin', { ownerId: samId });
  world.addMember(campaign, samId, 'player', wenna);
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  world.tables.group_places.push({ id: 'visit-1', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'gate-hall', shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  world.signInAs(gmId);
});

const live = () => world.tables.turn_actions.filter((t) => t.closed === null && !t.undone);
async function choose(actor: string, actionId: string, actionName: string) {
  const character = { id: actor, campaignId: campaign, ownerType: 'user' as const, ownerUserId: samId, approval: 'approved' as const, archived: false };
  const set = await runCommand(registry, db(), gm(), setTurnAction, { character, actionId, actionName, words: null });
  if (!set.ok) throw new Error(set.message);
}

describe('a character’s line for the turn', () => {
  // Purpose (story 26): the GM's line for a character is stored for its group and place, and the log's Undo takes it back.
  it("is set for that character; the log's Undo takes it back", async () => {
    await choose(wenna, 'hark', 'Hark at a door');
    expect(live()).toMatchObject([{ actor_id: wenna, action_id: 'hark', action_name: 'Hark at a door', group_number: 1, place_id: 'gate-hall', created_by: gmId }]);
    const line = world.tables.events.find((e) => e.type === 'turnAction.set')!;
    expect((await runCommand(registry, db(), gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId })).ok).toBe(true);
    expect(live()).toEqual([]);
  });

  // Purpose: a character has one live line: a new choice replaces the old one.
  it('is replaced by a new choice', async () => {
    await choose(wenna, 'search', 'Search');
    await choose(wenna, 'hark', 'Hark at a door');
    expect(live().map((t) => t.action_id)).toEqual(['hark']);
  });
});

describe('Next turn logs the turn (story 28)', () => {
  // Purpose: Next turn closes the turn's lines, and its one log line names each character's action and place.
  it("closes the lines and writes one log line naming each character's action", async () => {
    await choose(wenna, 'search', 'Search');
    await choose(tamsin, 'hark', 'Hark at a door');
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const moved = await runCommand(registry, db(), gm(), advanceTime, { campaignId: campaign, clock: { id: String(clock.id), campaignId: campaign, seconds: 0, version: Number(clock.version) }, seconds: 600 });
    expect(moved.ok).toBe(true);
    expect(live()).toEqual([]);
    const page = await loadLog(db(), campaign, { verbose: true });
    const entries = groupEntries(page!.events).filter((e) => e.main.type === 'time.advance');
    expect(entries).toHaveLength(1);
    const names = { ...(await loadLogNames(db(), campaign, gmId)), placeNames: new Map([['gate-hall', '1. Gate hall']]), turnLines: await loadTurnLineNames(db(), turnLineIds(page!.events)) };
    expect(describeEntry(entries[0]!, names, registry)).toBe('You moved the clock on 10 minutes. This turn: Wenna (Search, 1. Gate hall); Tamsin (Hark at a door, 1. Gate hall).');
  });
});
