// The rows of the GM's ⋯ on the Scene (scene-build SB2; #1670; 97-G2), as one list: a ticket that adds a row adds one
// entry to `menuRows` in SceneTime.tsx, at its place in the spec's order. A row stands only while it works, so an entry may be false.
import type { SetIconName } from '../ui/iconSet.ts';
import type { IconName } from '../ui/icons.tsx';
import { MenuItem, type MenuTone } from '../ui/MoreMenu.tsx';
import { SyncTag } from '../ui/parts.tsx';
import './GmSceneMenu.css';

export interface GmSceneMenuRow {
  id: string;
  icon: IconName | SetIconName;
  /** What the row is about: its icon's colour, as on the tiles (std-37). */
  tone: MenuTone;
  words: string;
  onTap: () => void;
  /** What the row opens still waits for a read (DC4): the waiting tag stands after the words. */
  waiting?: boolean;
  /** Why it can't be used now (#2466): the row looks inactive, a screen reader hears this, and the tap still runs, to say it. */
  unavailable?: string;
  /** What stands now, quiet at the row's right: "Exploration … Wilderness" (97-G46). */
  now?: string;
}

export type GmSceneMenuRows = readonly (GmSceneMenuRow | false | null | undefined)[];

/** The rows, inside the menu's `MenuItems`. */
export function GmSceneMenu({ rows }: { rows: GmSceneMenuRows }) {
  return rows.map(
    (row) =>
      row && (
        <MenuItem key={row.id} icon={row.icon} tone={row.tone} unavailable={row.unavailable} onClick={row.onTap}>
          {row.words}
          {row.waiting !== undefined && <SyncTag waiting={row.waiting} />}
          {row.now !== undefined && <span className="scene-menu__now"> {row.now}</span>}
        </MenuItem>
      ),
  );
}
