// The GM's eye on a creature's or a person's picture (M3 of the Scene build, #1664; SB4 "Pictures"): the players' copy is
// made on the GM's device from the pack's own picture, then shown. A step that fails shows nothing and says so; the next
// tap starts again with a new copy (one uploaded and never shown stays the GM's alone, read by nobody).
import { failed, ok, runCommand, type CommandRegistry, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { addPictureCopy, loadPictureEye, showPicture, type PictureInput } from '../modules/expedition/pictureShows.ts';
import { loadPackPicture } from '../modules/expedition/placeMap.ts';
import { PACK_PICTURE_UNREAD_WORDS } from './packMapTie.ts';

/** Shows the entry's picture to the group. Its answer is the show, for the toast's Undo; null: it was shown already. */
export async function showEntryPicture(registry: CommandRegistry, db: Db, user: CurrentUser, input: PictureInput): Promise<CommandResult<string | null>> {
  const eye = await loadPictureEye(db, input);
  if (!eye) return failed("Couldn't show the picture. Check your connection and try again.");
  if (eye.shown) return ok(null);
  if (!eye.picture) return failed("There's no picture of that to show.");
  const image = await loadPackPicture(db, eye.picture.path);
  if (!image) return failed(PACK_PICTURE_UNREAD_WORDS);
  const copy = await runCommand(registry, db, user, addPictureCopy, { campaignId: input.campaignId, image });
  if (!copy.ok) return copy;
  return runCommand(registry, db, user, showPicture, { ...input, copyId: copy.value });
}
