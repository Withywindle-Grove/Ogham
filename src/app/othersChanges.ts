// Which changes of another player's character the Player, Pack and Magic tabs may read later (#2328): those tabs show
// nothing of them, or a figure that may be up to 40 s old, and reading the whole Scene for each of them on every device
// at the table is what stopped the database. Everything not named here is read at once: a line this does not know, a
// status, a message, a vote, a gift, the reader's own characters, and an Undo.
import { useEffect } from 'react';
import { campaignStore } from '../core/campaignStore.ts';
import type { MayWait } from '../core/heardChanges.ts';
import type { Db } from '../core/supabase.ts';
import type { PlayersScene, PlayersShared } from '../modules/expedition/sceneForPlayers.ts';
import { SCENE_SLICE } from './storeSlices.ts';

/** The columns that may wait, by table: a line with any other column is read at once. */
const COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  actors: new Set(['hp_current', 'bonus_hp', 'bonus_hp_source', 'bonus_hp_until_rest', 'bonus_hp_ends_at']),
  inventory_lines: new Set(['equipped', 'qty', 'mode_id', 'pinned', 'at_hand_hidden']),
  character_play: new Set(['prepared', 'uses_spent', 'spells_cast']),
};

/**
 * The commands whose changes may wait. A command that also changes something a reader hears no line of would be explained
 * by its other line, so only those that change a sheet and nothing hidden are here. A typed count (`inventory.setQty`)
 * is not: Party XP on the Player tab counts the treasure everyone carries.
 */
const COMMANDS: ReadonlySet<string> = new Set([
  'character.setHp',
  'character.grantBonusHp',
  'inventory.equip',
  'inventory.equipAnyway',
  'inventory.pin',
  'inventory.atHand',
  'item.use',
  'item.setMode',
  'character.prepare',
  'character.useAbility',
  'character.castSpell',
  'character.uncastSpell',
]);

/** The character a line is about, as the last answer has it; null: none, not known, or the Party Stash. */
function characterOf(table: string, id: string, shared: PlayersShared): string | null {
  return table === 'inventory_lines' ? (shared.inventory?.lines.find((line) => line.id === id)?.actorId ?? null) : id;
}

const alive = (hp: unknown) => typeof hp === 'number' && hp > 0;

/** Whether a line of the log is of a change that reader `userId`'s tabs may show later, given the Scene last read. */
export const othersMayWait =
  (userId: string): MayWait =>
  (line, scene) => {
    const shared = (scene as PlayersScene | null)?.shared;
    const { targetTable: table = '', targetId, type = '', before, after } = line;
    const columns = COLUMNS[table];
    // No `before`, or no `after`: a row that is new or gone.
    if (!shared || !columns || !targetId || line.reverts || !COMMANDS.has(type) || !before || !after) return false;
    const changed = [...Object.keys(before), ...Object.keys(after)];
    if (changed.length === 0 || !changed.every((column) => columns.has(column))) return false;
    if ('hp_current' in after && !(alive(before.hp_current) && alive(after.hp_current))) return false;
    const character = characterOf(table, targetId, shared);
    const owner = shared.carriers.find((carrier) => carrier.actorId !== null && carrier.actorId === character)?.ownerUserId;
    return !!owner && owner !== userId && !shared.host.characters.some((row) => row.id === character);
  };

/**
 * While `allowed`, the player's Scene read may wait for changes that are another character's alone; when it ends (the
 * Scene or the Party Stash opens), one that waits is read at once. `userId` null: not on the store.
 */
export function useOthersMayWait(db: Db, userId: string | null, campaignId: string, allowed: boolean): void {
  useEffect(() => {
    if (userId === null || !allowed) return;
    const store = campaignStore(db, userId, campaignId);
    store.letWait(SCENE_SLICE, othersMayWait(userId));
    return () => store.letWait(SCENE_SLICE, null);
  }, [db, userId, campaignId, allowed]);
}
