import { LEFT_BEHIND_WHERE, leftBehindWords } from './packImport.ts';
import { ListRow, WarningSign } from '../ui/parts.tsx';

/**
 * The Pictures left behind row (fxl-9; page 67, frames 67-9 and 67-12 E, approved 2026-12-05; 06, Import result): the
 * warning sign in the icon column, "4 pictures did not come with this file.", and quiet under it where they are. The
 * Imported panel's row, and the same row under the pack on New campaign.
 */
export function PicturesLeftBehindRow({ count }: { count: number }) {
  return <ListRow icon={<WarningSign size={20} />} title={leftBehindWords(count)} sub={LEFT_BEHIND_WHERE} />;
}
