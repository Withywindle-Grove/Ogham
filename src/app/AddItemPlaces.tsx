// Where an added thing goes, on Add item's foot (85-C1; pt-21, pt-48 finding 3; LR-8 #1029): the foot's one button,
// "Into the Backpack ▾", and the sheet of places it opens, At hand first, as a J2 group. The places and the one chosen
// first are LR-2's reader (`addPlaces`, B5).
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import type { AddPlace } from '../modules/inventory/addItemTable.ts';
import { shownName } from '../modules/inventory/packView.ts';
import { withThe } from '../core/nameWords.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';

export const PLACE_ICON = { atHand: 'grab', carried: 'open-palm', worn: 'leather-boot', inHand: 'fist', container: 'swap-bag' } as const;

export const placeKey = (place: AddPlace) => (place.kind === 'container' ? `container:${place.containerLineId}` : place.kind);

/** A place's name on its button in the places sheet: "At hand", "Carried loose" (the stash's own name), "Worn", "In hand", the container's. */
export function placeName(place: AddPlace, carrier: NamedCarrier): string {
  if (place.kind === 'atHand') return 'At hand';
  if (place.kind === 'worn') return 'Worn';
  if (place.kind === 'inHand') return 'In hand';
  if (place.kind === 'container') return shownName(place.line?.name ?? '');
  return carrier.actorId ? 'Carried loose' : carrier.name;
}

/** The foot's place button (85-C1): "Into the Backpack", or the place's name. */
export function placeWords(place: AddPlace, carrier: NamedCarrier): string {
  return place.kind === 'container' ? `Into ${withThe(placeName(place, carrier))}` : placeName(place, carrier);
}

/**
 * The places sheet: each place as a J2 group, the chosen one pressed. A full container stays tappable and says why
 * (hard rule 10). Opened from inside Add item's sheet, so it keeps its own form.
 */
export function PlacesSheet({
  places,
  chosen,
  carrier,
  onPick,
  onFull,
  onClose,
}: {
  places: readonly AddPlace[];
  chosen: AddPlace;
  carrier: NamedCarrier;
  onPick: (place: AddPlace) => void;
  onFull: (place: AddPlace) => void;
  onClose: () => void;
}) {
  return (
    <SheetScope.Provider value={false}>
      <Dialog label="Where it goes" onClose={onClose}>
        <div role="group" aria-label="Where it goes">
          <ButtonGroup variant="track">
            {places.map((p) => (
              <button
                key={placeKey(p)}
                type="button"
                className="button-secondary button-secondary--small"
                aria-pressed={placeKey(p) === placeKey(chosen)}
                onClick={() => (p.full ? onFull(p) : onPick(p))}
              >
                <Icon name={PLACE_ICON[p.kind]} size={20} />
                {placeName(p, carrier)}
              </button>
            ))}
          </ButtonGroup>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
