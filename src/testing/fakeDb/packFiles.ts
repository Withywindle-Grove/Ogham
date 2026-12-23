// The stand-in's copy of who reads a file kept with a pack, in the bucket `pack-files` (spec docs/specs/print-sheets.md,
// PRS3; prs-7). One rule for a file's name in a list and for its bytes, as the database has one. Held to the real rule by
// src/testing/scenarios/packPictures.scenario.ts. The function copy, checked by the function-lineage check (#1546):
// mirrors: private.can_read_pack_file from 20261226010135_print_1977_players_read_sheet_pages.sql
type Row = Record<string, unknown>;

export interface PackFileTables {
  packs: Row[];
  campaign_packs: Row[];
  library_entries: Row[];
}

/** What the rule asks of the stand-in about the reader. */
export interface PackFileReader {
  me: string | null;
  isGm(campaignId: unknown): boolean;
  isMember(campaignId: unknown): boolean;
}

const objectOf = (value: unknown): Row => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Row) : {});

/** Whether the reader may read the file at `<pack id>/<name>`: the pack's owner and a GM who uses the pack read any; a
 *  member of a campaign that uses it reads a printed sheet's page that one of the pack's layouts names now, and no other. */
export function mayReadPackFile(tables: PackFileTables, packId: string, name: string, reader: PackFileReader): boolean {
  if (reader.me !== null && tables.packs.some((pack) => pack.id === packId && pack.owner_user_id === reader.me)) return true;
  const uses = tables.campaign_packs.filter((link) => link.pack_id === packId);
  if (uses.some((link) => reader.isGm(link.campaign_id))) return true;
  if (!uses.some((link) => reader.isMember(link.campaign_id))) return false;
  return tables.library_entries
    .filter((entry) => entry.pack_id === packId && entry.kind === 'fieldTemplate' && entry.removed !== true)
    .flatMap((entry) => {
      const { pages } = objectOf(objectOf(entry.data).printed);
      return Array.isArray(pages) ? pages.map((page) => objectOf(page).imageId) : [];
    })
    .some((imageId) => typeof imageId === 'string' && name === `sheet!${imageId}`);
}
