// An item's face as a player's device holds it (hard rule 5; #750): the database sends an item this person must not know
// (unidentified or cursed) under its own id, with the words of its face, and takes the item's own `name` off its data
// (private.item_face_data); every other item's data keeps it. The mark is set on the rows as they were sent, before
// anything is laid over them (`settingInPlay`), so it stays.

/**
 * The parts of an item that its face may hold (private.face_keys): how it is carried, what it weighs and holds, how it
 * looks, and what players read of its use and its price. Every other part is the GM's until it is told.
 */
export const ITEM_FACE_KEYS: readonly string[] = [
  ...['id', 'category', 'weightCoin', 'slots', 'stack', 'bundle', 'container', 'fixedWeightCoin', 'weightEmpty', 'weightFull', 'unencumbering', 'treasure', 'animal', 'vehicle'],
  ...['looks', 'material', 'slot', 'hands', 'wornKind', 'weapon', 'armour', 'armourType', 'baseId', 'weaponTags', 'tags', 'qualities'],
  ...['usableBy', 'shareable', 'availability', 'forSale', 'lightTypeId', 'fuelItemId', 'fuel', 'consumed', 'food'],
  ...['fields', 'charges', 'truthPiece'],
];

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
