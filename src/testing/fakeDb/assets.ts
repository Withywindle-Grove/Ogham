// The stand-in's copy of who reads a campaign file (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split of
// fakeDb.ts, one file per module). The file's signed link (`mayReadAsset`) is private.can_read_file, newest in
// supabase/migrations/20270102000920_portrait_large_copy.sql (a portrait's larger copy: `assetAt` in fakeDb.ts; a place's picture: private.place_picture_shown_to_me,
// …_m5b_1b_place_picture.sql and …_dec_3_w4b_w4c_place_in_town.sql). The asset's row (`mayReadAssetRow`) is the policy
// "assets: read by visibility", newest in …_scene_2037_map_titles.sql: the same rule, but a player gets no row of a
// place's picture, nor of a map whose stored title is not the one they are told. Caught by
// src/testing/scenarios/fileVisibility.scenario.ts: the stand-in let every reader, an outsider included, read every
// asset row (and so a hidden file's name), where the real rule hands it only to those who may see it. The function copies,
// checked by the function-lineage check (#1546):
// mirrors: private.can_read_file from 20270102000920_portrait_large_copy.sql
// mirrors: private.group_copy_mine from 20261226021554_m11_1791_dungeon_doors.sql
// mirrors: private.place_picture_shown_to_me from 20261115130000_dec_3_w4b_w4c_place_in_town.sql
type Row = Record<string, unknown>;

/** What the rule asks of the stand-in about the reader. */
export interface AssetReader {
  me: string | null;
  isGm(campaignId: unknown): boolean;
  isMember(campaignId: unknown): boolean;
  /** HO-2 (private.group_copy_mine): a players' copy of a level's map, tied on a live grid to a group the reader is in. */
  groupCopyMine(asset: Row): boolean;
  /** private.place_picture_shown_to_me: a place's picture while its place (or a place in town's picture) is shown to the reader. */
  placePictureShown(asset: Row): boolean;
  /** #2037 (private.title_is_told): a map's stored title is the one this reader is told. */
  titleIsTold(asset: Row): boolean;
}

/** Whether the reader may read this asset's row. */
export const mayReadAssetRow = (asset: Row, reader: AssetReader): boolean =>
  mayReadAsset(asset, reader) && (reader.isGm(asset.campaign_id) || (asset.kind !== 'place' && (asset.kind !== 'map' || reader.titleIsTold(asset))));

/** Whether the reader may read this asset's file: its signed link, when the file is kept. */
export function mayReadAsset(asset: Row, reader: AssetReader): boolean {
  if (reader.isGm(asset.campaign_id)) return true;
  if (!reader.isMember(asset.campaign_id)) return false;
  // Any other asset by its visibility (#959: a gridded map stays the GM's).
  const byVisibility =
    asset.kind !== 'place' &&
    asset.kind !== 'mapView' &&
    (asset.visibility === 'all' || (asset.visibility === 'users' && ((asset.visible_to as unknown[] | undefined) ?? []).includes(reader.me)));
  return byVisibility || (asset.kind === 'mapView' && asset.visibility !== 'gm' && reader.groupCopyMine(asset)) || (asset.kind === 'place' && reader.placePictureShown(asset));
}
