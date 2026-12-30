// A share-out of XP as the campaign's log brings it (campaignLog.tsx keeps the last ones for the player's "+N XP").
import type { LoggedChange } from '../core/events.ts';

/** A share-out record of a character, as its log line brought it (LU4, story 32): the player's "+N XP". */
export interface HeardShare {
  id: string;
  actorId: string;
  given: number;
}

/** A new xp_shares row in a log line (an insert holds the whole row), or null. */
export function heardShareOf(event: LoggedChange | undefined): HeardShare | null {
  const row = event?.targetTable === 'xp_shares' && !event.before ? event.after : null;
  if (!row || typeof row.id !== 'string' || typeof row.actor_id !== 'string' || typeof row.given !== 'number' || row.undone === true) return null;
  return { id: row.id, actorId: row.actor_id, given: row.given };
}
