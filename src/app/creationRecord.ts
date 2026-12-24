// The one way another step than Gear writes the creation record (#1986): read, changed and saved on that same row; on one
// changed since, by the Gear step or another device, it is read and changed again. So no step puts an old record back over
// what the shop has just paid.
import { loadCreationRecord } from '../core/characterSheet.ts';
import { failed, ok, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { editCharacter, type CharacterChanges, type CharacterRef } from '../modules/characters/commands.ts';
import { sameRecord, type Rec } from './gearOwed.ts';
import { gearAtRest, gearSavedAs } from './gearSaves.ts';
import { registry } from './services.ts';

/** `make`: the record with the change made, from the one saved now; null when it changes nothing. `more`: what is saved with it. Answers the record as it is after. */
export async function changeCreation(of: { db: Db; user: CurrentUser; character: CharacterRef }, make: (record: Rec) => Rec | null, more: Omit<CharacterChanges, 'creation'> = {}): Promise<CommandResult<Rec>> {
  const { db, user, character } = of;
  let lost: CommandResult<Rec> | null = null;
  for (let attempt = 1; ; attempt++) {
    await gearAtRest(of);
    const found = await loadCreationRecord(db, character.id);
    if (!found) return lost ?? failed("Couldn't save that. Check your connection and try again.");
    const now = typeof found.creation === 'object' && found.creation !== null && !Array.isArray(found.creation) ? (found.creation as Rec) : {};
    const creation = make(now);
    // A save whose answer was lost got through when there is nothing left to change; else it is told as failed.
    if (lost) return creation === null || sameRecord(creation, now) ? ok(now) : lost;
    if (creation === null && Object.keys(more).length === 0) return ok(now);
    const saved = await runCommand(registry, db, user, editCharacter, { character, changes: { ...more, ...(creation ? { creation } : {}) }, ...(creation ? { seen: found.stamp } : {}) });
    if (saved.ok) {
      if (creation) gearSavedAs(of, creation, saved.value.stamp);
      return ok(creation ?? now);
    }
    if (saved.reason === 'failed' && creation) lost = saved;
    else if (saved.reason !== 'stale' || attempt === 5) return saved;
  }
}
