// A creature's or a person's picture shown to a group (M3 of the Scene build, #1664; docs/specs/scene-build.md, SB4
// "Pictures"), and one that a place's text holds (#2043). Data and logic only.
// Players never read the pack or its files. The GM's device makes them a copy (picture.addCopy), then shows it
// (picture.show, src/app/showEntryPicture.ts does both): the database decides whether the entry has a picture that may be
// shown and copies its alternative text itself (public.show_picture). A player's device gets the copy and that text,
// nothing that names the creature, the pack or the image (hard rule 5).
import { defineCommand, failed, fromError, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import { assetPath, FILES_BUCKET } from '../../core/files.ts';
import { groupName } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { readsAs, showIdOf } from './placePlay.ts';
import { isPlayerOf, playersOwnLine } from './playerMarks.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/**
 * A stat block or a person, as the pack that holds its picture names it; or, of kind `image`, a picture of a place's
 * text, by its own id (a place may hold several).
 */
export interface PicturedEntry {
  packId: string;
  kind: 'statBlock' | 'npc' | 'image';
  entryId: string;
}

/** Whose picture, and the group on the page (1 is the party). */
export interface PictureInput {
  campaignId: string;
  group: number;
  entry: PicturedEntry;
}

/**
 * The players' copy, before it is shown: an asset only the GM reads (kind `mapView`, a players' copy, with no name) and
 * its file. Showing it is what lets players read the file. Making a file isn't undone.
 */
export const addPictureCopy = defineCommand({
  name: 'picture.addCopy',
  describe: (_entry, { by }) => by('readied a picture for players'),
  log: 'verbose',
  target: (input: { campaignId: string; image: Blob }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const made = fromWrite(await db.from('assets').insert({ campaign_id: input.campaignId, kind: 'mapView', name: '', visibility: 'gm' }).select('id'));
    if (!made.ok) return made.reason === 'not-allowed' ? made : failed("Couldn't show the picture. Try again.");
    const copyId = String(made.value.id);
    const upload = await db.storage
      .from(FILES_BUCKET)
      .upload(assetPath(input.campaignId, copyId), input.image, { upsert: true, contentType: input.image.type || 'image/jpeg' });
    if (upload.error) {
      // Nothing uploaded: the empty slot goes (it never held a picture).
      await db.from('assets').delete().eq('id', copyId);
      return failed("Couldn't show the picture. Check your connection and try again.");
    }
    return ok(copyId);
  },
});

/**
 * The GM's lines alone. The creature's name and the group when this line made the record; a change of it (a hide, a show
 * after one) holds only what changed.
 */
const pictureSentence =
  (show: boolean): LogSentence =>
  (entry, { by }) => {
    const after = entry.events.find((e) => e.targetTable === 'picture_shows')?.after ?? {};
    const group = typeof after.group_number !== 'number' ? 'players' : after.group_number !== 1 ? groupName(after.group_number) : 'the party';
    const what = typeof after.entry_name === 'string' && after.entry_name ? `the picture of “${after.entry_name}”` : 'a picture';
    return by(show ? `showed ${group} ${what}` : `hid ${what} from ${group}`);
  };

const theEntry = (input: PictureInput) => ({
  campaign: input.campaignId,
  party_group: input.group,
  pack: input.entry.packId,
  the_kind: input.entry.kind,
  the_entry: input.entry.entryId,
});

/** Shows the copy to the group. Its answer is the show, which its toast's Undo is on; shown already, the show there is. */
export const showPicture = defineCommand({
  name: 'picture.show',
  describe: pictureSentence(true),
  // The first show makes the record, and Undo marks it undone; a show after a hide is a change of it.
  undo: ['making'],
  log: 'verbose',
  target: (input: PictureInput & { copyId: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, showId: string) => ({ table: 'picture_shows', id: showId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('show_picture', { ...theEntry(input), players_copy: input.copyId });
    return error ? fromError(error) : ok(data.id);
  },
});

/** Hides it from every player of the group. Null: it was never shown to them. */
export const hidePicture = defineCommand({
  name: 'picture.hide',
  describe: pictureSentence(false),
  log: 'verbose',
  target: (input: PictureInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, showId: string | null) => (showId ? { table: 'picture_shows', id: showId } : null),
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    const { data, error } = await db.rpc('hide_picture', theEntry(input));
    return error ? fromError(error) : ok(showIdOf(data));
  },
});

/** ✕ on the picture's tile: put away for this player, on all their devices. Undo brings it back. */
export const putPictureAway = defineCommand({
  name: 'picture.putAway',
  describe: playersOwnLine(() => 'put away a picture'),
  undo: ['making'],
  log: 'verbose',
  target: (input: { campaignId: string; copyId: string }) => ({ campaignId: input.campaignId }),
  allowed: isPlayerOf,
  wrote: (_input, putAwayId: string) => ({ table: 'picture_put_aways', id: putAwayId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('put_picture_away', { campaign: input.campaignId, players_copy: input.copyId });
    return error ? fromError(error) : ok(data.id);
  },
});

export const PICTURE_COMMANDS = [addPictureCopy, showPicture, hidePicture, putPictureAway] as const;

/** The GM's eye on an entry's picture, for one group. */
export interface PictureEye {
  /** The picture as the pack keeps it, in `pack-files`; null: the entry has none that may be shown, so it has no eye. */
  picture: { path: string; alt: string } | null;
  /** Shown to the group now (still true when the pack has since lost the picture: it can be hidden). */
  shown: boolean;
}

/** Null if it couldn't be read. */
export async function loadPictureEye(db: Db, input: PictureInput): Promise<PictureEye | null> {
  const { data, error } = await db.rpc('picture_eye', theEntry(input));
  const row = data?.[0];
  if (error || !row) return null;
  return { picture: row.picture_path && row.alt ? { path: row.picture_path, alt: row.alt } : null, shown: row.shown };
}

/**
 * The ids of a pack's place pictures (kind `image`) that a group is shown now, for the GM: one read for all the eyes of a
 * place's text. Null if it couldn't be read.
 */
export async function loadPlacePictureEyes(db: Db, { campaignId, group, packId }: { campaignId: string; group: number; packId: string }): Promise<string[] | null> {
  const { data, error } = await db
    .from('picture_shows')
    .select('entry_id')
    .eq('campaign_id', campaignId)
    .eq('group_number', group)
    .eq('pack_id', packId)
    .eq('entry_kind', 'image')
    .eq('shown', true)
    .eq('undone', false)
    .eq('replaced', false);
  return error ? null : data.map((row) => row.entry_id);
}

/** A picture shown to a player's group, as they have it. */
export interface ShownPicture {
  /** The copy: the tile's key, and what `putPictureAway` names. */
  copyId: string;
  /** Its file in `campaign-files`; `fileLinks` gives its link. */
  path: string;
  /** Its alternative text. */
  alt: string;
}

/**
 * The pictures shown to a player's groups, by group, the oldest first, without those they put away. Null if they couldn't
 * be read. `asPlayer`: the GM's view as that player (see `readsAs`).
 */
export async function loadShownPictures(db: Db, campaignId: string, asPlayer?: string): Promise<Map<number, ShownPicture[]> | null> {
  const { data, error } = await db.rpc('shown_pictures', readsAs(campaignId, asPlayer));
  if (error) return null;
  const byGroup = new Map<number, ShownPicture[]>();
  for (const row of data) {
    const picture = { copyId: row.asset_id, path: assetPath(campaignId, row.asset_id), alt: row.alt };
    byGroup.set(row.group_number, [...(byGroup.get(row.group_number) ?? []), picture]);
  }
  return byGroup;
}
