// The burning light in its own pop-up: what it says of itself (`lightFactsOf`) and its first rows, Refill and Use a
// charge (lsc-3; page 91, frame 91-R5). The old At hand rows' Attack, mode and blocked sheets went with them (#1887).
import type { ReactNode } from 'react';
import { Icon } from '../ui/icons.tsx';
import { ListRow } from '../ui/parts.tsx';
import { leftWords, lightState, secondsLeft } from '../modules/expedition/lightPlay.ts';
import type { CharacterLightView } from './LightSection.tsx';

/**
 * One fact of a thing At hand: its label and what it is now ("Charges", "3 left"; "Light", "Lit, 4 turns left"), in
 * words or as marks (an item's count as its embers, lsc-6 round 3; 91-F4).
 */
export interface AtHandFact {
  label: string;
  value: ReactNode;
}

/**
 * A burning light's facts for its pop-up (page M2, frame M2n): "Light", "Lit, 4 turns left", and where it can be
 * refilled "Refills", "3 left", the words of its rows At hand (LitLight); none for a line that isn't the light burning.
 */
export function lightFactsOf(view: CharacterLightView | null, lineId: string): AtHandFact[] {
  const light = view?.light;
  if (!view || !light || light === 'error' || light.lineId !== lineId) return [];
  const state = lightState(light, view.now);
  if (state !== 'lit' && state !== 'low') return [];
  const facts: AtHandFact[] = [{ label: 'Light', value: `Lit, ${leftWords(secondsLeft(light, view.now), view.unitOf(light.typeId))}` }];
  if (light.fuelItem && view.fuel.left > 0) facts.push({ label: 'Refills', value: `${view.fuel.left} left` });
  return facts;
}

/** A burning light's Refill in its own pop-up (lsc-3, 91-R5): how many refills are left, and the tile's refill. */
export interface LightRefill {
  left: number;
  run: () => void;
}

/**
 * A burning light's acts for its own pop-up (lsc-3; page 91, frame 91-R5): null for a line that isn't the light burning;
 * else its Refill where the holder has refills (as the tile's Refill: lit, a holder with fuel, some left), or null.
 */
export function lightActsOf(view: CharacterLightView | null, lineId: string): { refill: LightRefill | null } | null {
  const light = view?.light;
  if (!view || !light || light === 'error' || light.lineId !== lineId) return null;
  const state = lightState(light, view.now);
  if (state !== 'lit' && state !== 'low') return null;
  return { refill: light.fuelItem && view.fuel.left > 0 ? { left: view.fuel.left, run: () => void view.refill() } : null };
}

/**
 * The light's own pop-up's first rows (lsc-3, answered as drawn; page 91, frames 91-R5 and 91-RP's R5), above Give to and
 * Drop: "Refill (3 left)" where the holder has refills, then "Use a charge (2 left)" where the lit light's item has Use.
 * The counts are words (no embers here). Each row closes the pop-up and acts as the tile's button did, with its toast.
 */
export function LightPopupRows({
  refill,
  use,
  onClose,
}: {
  refill: LightRefill | null;
  /** The item's Use a charge: its words ("Use a charge"), the count left when the holder sees it, and the spend. */
  use: { words: string; left: number | null; run: () => void } | null;
  onClose: () => void;
}) {
  return (
    <>
      {refill && (
        <ListRow
          icon={<Icon name="jug" size={24} />}
          title={`Refill (${refill.left} left)`}
          chevron={false}
          onOpen={() => {
            onClose();
            refill.run();
          }}
        />
      )}
      {use && (
        <ListRow
          icon={<Icon name="pointing" size={24} />}
          title={use.left === null ? use.words : `${use.words} (${use.left} left)`}
          chevron={false}
          onOpen={() => {
            onClose();
            use.run();
          }}
        />
      )}
    </>
  );
}
