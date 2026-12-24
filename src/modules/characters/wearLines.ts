import { fromWrite, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';

/**
 * Puts a character's inventory lines on, or takes them off, one after another; it stops at the first that isn't saved.
 * A line with its version is changed only if nobody changed it since it was read. Used by a command, inside its `run`.
 */
export async function wearLines(db: Db, characterId: string, lines: readonly { id: string; version?: number }[], equipped: boolean): Promise<CommandResult<null>> {
  for (const line of lines) {
    let query = db.from('inventory_lines').update({ equipped, container_line_id: null }).eq('id', line.id).eq('actor_id', characterId);
    if (line.version !== undefined) query = query.eq('version', line.version);
    const changed = fromWrite(await query.select('id'));
    if (!changed.ok) return changed;
  }
  return ok(null);
}
