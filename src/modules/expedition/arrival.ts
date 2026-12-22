// A group has arrived at a place (docs/specs/scene-advance.md, SA4; #1638). Every move to a place calls this one step as
// soon as its command answers, before its own next step, so a step that throws never skips it (#1417 item 2). Today it
// counts the group's treasure for party XP (LU3, lu-3). The app hands the count in (src/app/partyXpFeed.ts): the
// characters module imports this one, so an import the other way would be a circle.
import type { CommandRegistry, CommandResult, CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { Moved } from './placePlay.ts';

/** What the app counts when a group arrives. */
export type CountOnArrival = (registry: CommandRegistry, db: Db, user: CurrentUser, input: { campaignId: string; placeId: string; group: number }) => Promise<unknown>;

/**
 * The group's move has answered (`moved`; null when there was no move to a place). Runs the count once when the move
 * succeeded and made a place the group's. Not waited for, and it never throws: an arrival never waits or fails for it.
 */
export function groupArrived(
  by: { registry: CommandRegistry; db: Db; user: CurrentUser; campaignId: string; group: number },
  moved: CommandResult<Pick<Moved, 'placeId'>> | null,
  count: CountOnArrival,
): void {
  if (!moved?.ok || !moved.value.placeId) return;
  const at = { campaignId: by.campaignId, placeId: moved.value.placeId, group: by.group };
  // An async function, so a count that throws at once is caught with one that fails later.
  // Its failure is dropped on purpose (cs-22): the move is saved and must stand, and the app's count already answers 0
  // instead of throwing (src/app/partyXpFeed.ts), so this holds only for a count that breaks that promise.
  void (async () => count(by.registry, by.db, by.user, at))().catch(() => undefined);
}
