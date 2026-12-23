// The rows of the GM's ⋯ on the Scene (scene-build SB2; #1670; 97-G2), as one list: a ticket that adds a row adds one
// entry to `menuRows` in SceneTime.tsx, in the spec's order. A row stands only while it works, so an entry may be false.
import type { SetIconName } from '../ui/iconSet.ts';
import type { IconName } from '../ui/icons.tsx';
import { MenuItem } from '../ui/MoreMenu.tsx';
import { SyncTag } from '../ui/parts.tsx';

export interface GmSceneMenuRow {
  id: string;
  icon: IconName | SetIconName;
  words: string;
  onTap: () => void;
  /** What the row opens still waits for a read (DC4): the waiting tag stands after the words. */
  waiting?: boolean;
}

export type GmSceneMenuRows = readonly (GmSceneMenuRow | false | null | undefined)[];

/** The rows, inside the menu's `MenuItems`. */
export function GmSceneMenu({ rows }: { rows: GmSceneMenuRows }) {
  return rows.map(
    (row) =>
      row && (
        <MenuItem key={row.id} icon={row.icon} onClick={row.onTap}>
          {row.words}
          {row.waiting !== undefined && <SyncTag waiting={row.waiting} />}
        </MenuItem>
      ),
  );
}
