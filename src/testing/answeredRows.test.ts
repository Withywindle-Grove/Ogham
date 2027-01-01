// The one generic test of FX3-15 (#866): every command that answers the row it wrote is run in the stand-in database,
// and its answer must name a row that holds the event this run wrote; a toast's Undo on that row then takes this change
// back. Each command's cases live in its group's file under answeredRows/; every command that declares a row must have
// one. The prior art is src/core/undoLatest.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type Command } from '../core/commands.ts';
import { findLatestChange, undoLatest } from '../core/undo.ts';
import { CAMP_TRAVEL_GROUP_ROW_CASES } from './answeredRows/campTravelGroups.ts';
import { CHARACTER_ROW_CASES } from './answeredRows/characters.ts';
import { CLOCK_AND_SESSION_ROW_CASES } from './answeredRows/clockAndSessions.ts';
import { INVENTORY_ROW_CASES } from './answeredRows/inventory.ts';
import { PLACE_ROW_CASES } from './answeredRows/places.ts';
import { REQUEST_ENCOUNTER_CHECK_ROW_CASES } from './answeredRows/requestsEncountersChecks.ts';
import { SCENE_AND_CAMPAIGN_ROW_CASES } from './answeredRows/sceneAndCampaign.ts';
import { DUNGEON_MAP_ROW_CASES } from './answeredRows/dungeonMaps.ts';
import { DUNGEON_TURN_ROW_CASES } from './answeredRows/dungeonTurn.ts';
import { PLAYER_MARK_ROW_CASES } from './answeredRows/playerMarks.ts';
import { SCENE_SUGGESTION_ROW_CASES } from './answeredRows/sceneSuggestions.ts';
import { SCENE_VOTE_ROW_CASES } from './answeredRows/sceneVotes.ts';
import { CHARACTER_SWITCH_ROW_CASES } from './answeredRows/characterSwitches.ts';
import { SENT_HOOK_ROW_CASES } from './answeredRows/sentHooks.ts';
import { PICTURE_ROW_CASES } from './answeredRows/pictures.ts';
import { TOWN_SHOP_ROW_CASES } from './answeredRows/townShops.ts';
import { TOWN_WHERE_ROW_CASES } from './answeredRows/townWhere.ts';
import { rowWorld, type RowCase } from './answeredRows.ts';

const CASES: RowCase[] = [
  ...TOWN_WHERE_ROW_CASES,
  ...SCENE_SUGGESTION_ROW_CASES,
  ...SCENE_VOTE_ROW_CASES,
  ...CHARACTER_SWITCH_ROW_CASES,
  ...SENT_HOOK_ROW_CASES,
  ...PICTURE_ROW_CASES,
  ...TOWN_SHOP_ROW_CASES,
  ...PLAYER_MARK_ROW_CASES,
  ...INVENTORY_ROW_CASES,
  ...CLOCK_AND_SESSION_ROW_CASES,
  ...CHARACTER_ROW_CASES,
  ...PLACE_ROW_CASES,
  ...REQUEST_ENCOUNTER_CHECK_ROW_CASES,
  ...CAMP_TRAVEL_GROUP_ROW_CASES,
  ...SCENE_AND_CAMPAIGN_ROW_CASES,
  ...DUNGEON_MAP_ROW_CASES,
  ...DUNGEON_TURN_ROW_CASES,
];

// Every command the app registers, seen as it is registered: the registry keeps no list of its own for a test to read
// (FX3 review, nit 10).
const seen = vi.hoisted(() => [] as Command<never, unknown, unknown>[]);
vi.mock('../core/commands.ts', async (original) => {
  const real = await original<typeof import('../core/commands.ts')>();
  return {
    ...real,
    createRegistry: () => {
      const made = real.createRegistry();
      return { ...made, register: (command: Command<never, unknown, unknown>) => (seen.push(command), made.register(command)) };
    },
  };
});

const registry = createAppRegistry();
/**
 * The commands that answer the row they wrote (`Command.wrote`), each once, sorted: the stand-in database makes its own
 * app registry too (src/testing/fakeDb.ts), so `seen` can hold a command twice.
 */
const rowNames = () => [...new Set(seen.filter((c) => c.wrote).map((c) => c.name))].sort();

describe('each command answers the row it wrote (FX3-15)', () => {
  // Purpose: a new command that declares its row can't go untested, so its Undo can't quietly pick the wrong row.
  it('every command that declares its row has a case', () => {
    expect([...new Set(CASES.map((c) => c.command.name))].sort()).toEqual(rowNames());
  });

  // Purpose: the row a command answers is the one its toast's Undo looks on, so it must hold this change's event, and
  // Undo there must take this change back (a GM or a player sees "Undone", never "Nothing to undo").
  it.each(CASES.map((c) => [c.what, c] as const))('%s: the answered row holds its event, and Undo there takes it back', async (_what, c) => {
    const w = rowWorld();
    const user = c.who === 'gm' ? w.gm : w.player;
    w.fake.signInAs(user.id);
    const input = c.input(w) as never;
    const requestId = crypto.randomUUID();
    const result = await runCommand(registry, w.fake.db, user, c.command, input, { requestId });
    expect(result.ok ? 'done' : result.message, 'the command runs').toBe('done');
    if (!result.ok) return;
    const target = result.target;
    expect(target, 'the command answers a row').toBeTruthy();
    if (!target) return;
    if (c.table) expect(target.table).toBe(c.table);
    const mine = w.fake.tables.events.filter((e) => e.request_id === requestId && e.type === c.command.name);
    expect(mine.length, 'the command wrote an event').toBeGreaterThan(0);
    expect(mine.some((e) => e.target_table === target.table && e.target_id === target.id), `an event of this run is on ${target.table} ${target.id}`).toBe(true);
    // The toast's look-up on that row finds this run's change, not another.
    const found = await findLatestChange(w.fake.db, w.campaignId, c.command.name, user.id, target);
    expect(found.kind).toBe('found');
    if (found.kind === 'found') expect(mine.map((e) => e.id)).toContain(found.eventId);
    if (c.noUndo) return;
    const undone = await undoLatest(registry, w.fake.db, user, w.campaignId, c.command.name, target);
    expect(undone).toMatchObject({ kind: 'undone', result: { ok: true } });
  });
});
