// The log's Undo of a change, for tests of a tap whose toast went (page 92 part 2, 92-7; #1342): the newest event of a
// kind by this person is undone as the log's line does it (event.undo), after checking that the log offers Undo on
// that line (`mayUndo` over the line's events: the event and the others of its request), so a test checks the Undo the
// screen still offers.
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { mayUndo, undoChange } from '../core/undo.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import type { FakeWorld } from './fakeDb.ts';

export async function undoNewestFromLog(world: FakeWorld, user: CurrentUser, campaignId: string, type: string): Promise<CommandResult<unknown>> {
  const event = [...world.tables.events].reverse().find((e) => e.type === type && e.campaign_id === campaignId && e.actor_user_id === user.id);
  if (!event) throw new Error(`No ${type} event by ${user.id} to undo.`);
  const line = world.tables.events.filter((e) => e.id === event.id || (event.request_id && e.request_id === event.request_id && e.actor_user_id === event.actor_user_id));
  // The app's lists, as the log reads them (LogView passes registry.undoKinds()): a module's commands name their own
  // undo kinds on their definitions (LW6 on), so core's lists alone no longer hold them.
  const registry = createAppRegistry();
  if (!mayUndo(type, line.map((e) => ({ before: e.before, after: e.after, targetId: (e.target_id as string | null) ?? null })), registry.undoKinds())) {
    throw new Error(`The log offers no Undo on this ${type} line.`);
  }
  return runCommand(registry, world.db, user, undoChange, { campaignId, eventId: String(event.id), authorUserId: user.id });
}
