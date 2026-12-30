// The ways out of a town (#2254, #2255; docs/specs/town.md, TWN14). The GM's Start expedition stands on the page of a road
// that the pack marks a way out (M63), and at the foot of the big map and of Places (M64): each opens the ⋯ menu's own sheet
// (TownStart.tsx), and none is there while the menu has no such row. A player has Suggest a place at the same places; it
// opens TownSuggestPlace.tsx.
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { useGmScenePage } from './gmScenePageNow.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { START_EXPEDITION } from './StartExpedition.tsx';

export const SUGGEST_A_PLACE = 'Suggest a place';

/** Opens the GM's Start expedition; null while the ⋯ menu does not offer it. */
export function useStartFromTown(): (() => void) | null {
  const offered = useGmScenePage()?.now?.depart === true;
  const mover = useSceneMover();
  return offered ? () => mover()?.depart() : null;
}

/** The action tile of a road's page, filled, as wide as the row. */
export const WayOutTile = ({ icon = 'campfire', word, onTap }: { icon?: SetIconName; word: string; onTap: () => void }) => (
  <RaisedTiles columns={2} label="Out of the town">
    <RaisedTile look="accent" wide icon={<Icon name={icon} size={56} />} word={word} onClick={onTap} />
  </RaisedTiles>
);

/** The GM's foot of the big map and of Places: quiet, for Move on is not here (twn-57). */
export const StartFoot = ({ onTap }: { onTap: () => void }) => (
  <div className="dialog__actions">
    <button type="button" className="button-secondary" onClick={onTap}>
      <Icon name="campfire" size={24} />
      {START_EXPEDITION}
    </button>
  </div>
);
