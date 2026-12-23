// An item's face as a player's device holds it (hard rule 5; #750): the database sends an item this person must not know
// (unidentified or cursed) under its own id, with the words of its face, and takes the item's own `name` off its data
// (private.item_face_data); every other item's data keeps it. The mark is set on the rows as they were sent, before
// anything is laid over them (`settingInPlay`), so it stays.

/** An entry's row; `face` is the mark kept from the row as it was sent. */
interface FaceRow {
  kind: string;
  data: Record<string, unknown>;
  face?: true;
}

/** Whether an item's row is its face. An item with no name in its data is read as one, so a doubt hides, never shows. */
export function isItemFace(row: FaceRow): boolean {
  if (row.kind !== 'item') return false;
  return row.face === true || typeof row.data.name !== 'string' || row.data.name.trim() === '';
}

/** The rows with each item's face marked; every other row is the same object. */
export const withFacesMarked = <T extends FaceRow>(rows: readonly T[]): T[] => rows.map((row) => (isItemFace(row) ? { ...row, face: true as const } : row));
