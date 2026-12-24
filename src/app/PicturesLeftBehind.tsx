import { LEFT_BEHIND_WHERE, leftBehindWords, missingPagesWhere, missingPagesWords } from './packImport.ts';
import { ListRow, WarningSign } from '../ui/parts.tsx';

/**
 * The Pictures left behind row (fxl-9; page 67, frames 67-9 and 67-12 E, approved 2026-12-05; 06, Import result): the
 * warning sign in the icon column, "4 pictures did not come with this file.", and quiet under it where they are. The
 * import card's row, and the same row under the pack on New campaign.
 *
 * `zip`: the pack came in a .zip that lacks pages of its printed sheet (spec print-sheets, PRS5; page 101, frames 101-11
 * and 101-P8, approved 2026-12-23): "1 page of the printed sheet is not in this .zip.", and what to do.
 */
export function PicturesLeftBehindRow({ count, zip }: { count: number; zip: boolean }) {
  return <ListRow icon={<WarningSign size={20} />} title={zip ? missingPagesWords(count) : leftBehindWords(count)} sub={zip ? missingPagesWhere(count) : LEFT_BEHIND_WHERE} />;
}
