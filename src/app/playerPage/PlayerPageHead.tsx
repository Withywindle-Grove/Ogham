// The new Player tab's head (#1833; 99-P1, Q2, G1): the portrait and the status rings, 84 px, at most four in view and
// then "+N" (ps-5), Down first; the GM's + at the row's end. The Down rule lives here: at or below the setting's
// threshold (`downAt`) the Down ring leads, and its tap opens the rule (#1841, DownRule.tsx).
import { useState, type ComponentProps, type ReactNode } from 'react';
import { isDown } from '../../modules/characters/hp.ts';
import { PlayerHead } from '../player/PlayerHead.tsx';
import { DownRule, type DownRuleData } from './DownRule.tsx';

export type HeadData = Omit<ComponentProps<typeof PlayerHead>, 'line' | 'fixed' | 'notices' | 'strip' | 'onDown'>;

/** `beside`: on a phone, the map tile (or null) at the portrait's side, and the rings under both; undefined, the rings stand beside it. */
export function PlayerPageHead({ data, down, beside }: { data: HeadData; down: DownRuleData; beside: ReactNode | undefined }) {
  const [ruleOpen, setRuleOpen] = useState(false);
  const { db, user, character, hp, downAt } = data;
  // A hit point gained takes the rule away with the ring, so it does not come back by itself at the next blow.
  const isNowDown = isDown(hp, downAt);
  if (ruleOpen && !isNowDown) setRuleOpen(false);
  return (
    <>
      <PlayerHead {...data} line="" fixed={false} notices={beside} onDown={() => setRuleOpen(true)} />
      {ruleOpen && isNowDown && downAt !== null && <DownRule db={db} user={user} character={character} downAt={downAt} data={down} onClose={() => setRuleOpen(false)} />}
    </>
  );
}
