// The live rows whose changes the GM reads in the log (#2313, speed of the Scene; CampaignLog keeps it). On the GM's
// device the line reloads the screens, or is known as this device's own, so a row that comes with one reloads nothing:
// after the GM's own tap it read every part a second time. A row that comes with no line still reloads: another
// player's draft, whose line is not the GM's, can end what a group was shown in a town.
const GM_HEARS_LINES_OF: ReadonlySet<string> = new Set(['group_place_signals', 'places']);

/**
 * Calls `reload` once after a burst of rows with no line of the log within `wait` ms, before or after: a row and its
 * line come on two channels, in either order. Tell it of each `line` and each `row`, which answers whether the row's
 * table is one of these (any other is the caller's to reload for); `stop` forgets a waiting one.
 */
export function rowsAlone(reload: () => void, wait: number): { line: () => void; row: (table: string) => boolean; stop: () => void } {
  let lineAt = -Infinity;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(waiting);
  return {
    line: () => {
      lineAt = Date.now();
      stop();
    },
    row: (table) => {
      if (!GM_HEARS_LINES_OF.has(table)) return false;
      if (Date.now() - lineAt >= wait) {
        stop();
        waiting = setTimeout(reload, wait);
      }
      return true;
    },
    stop,
  };
}
