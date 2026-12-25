// The new Player tab's head (#1833; 99-P1, Q2, G1): the portrait and the status rings, 84 px, at most four in view and
// then "+N" (ps-5), Down first; the GM's + at the row's end. The Down rule lives here: at or below the setting's
// threshold (`downAt`) the Down ring leads. #1841 gives it its tap.
import type { ComponentProps, ReactNode } from 'react';
import { PlayerHead } from '../player/PlayerHead.tsx';

export type HeadData = Omit<ComponentProps<typeof PlayerHead>, 'line' | 'fixed' | 'notices' | 'strip'>;

/** `beside`: on a phone, the map tile (or null) at the portrait's side, and the rings under both; undefined, the rings stand beside it. */
export function PlayerPageHead({ data, beside }: { data: HeadData; beside: ReactNode | undefined }) {
  return <PlayerHead {...data} line="" fixed={false} notices={beside} />;
}
