import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import './PatronIcon.css';

const SIZES = { small: 24, medium: 32, large: 40 } as const;

/**
 * **Patron icon** (MGT12, #2134; mgt-25, mgt-39, mgt-68; page 104, frames 104-A2, A4, A6 and A7, approved 2026-12-23 and
 * 2026-12-24; replaces the Patron mask): the patron's standing beside its name, gold in favour and red in disfavour. The
 * icons and the word are the pack's for that kind of patron (`patronWordsOf`): the app's own are the golden calf and the
 * ogre mask; a circle's stones keep one shape, so the spoken name says the standing too ("Circle, in disfavour"). Three
 * sizes: `small` (24 px, Pray's Notice), `medium` (32 px, the standing's chip), `large` (40 px, the patron's pop-up).
 */
export function PatronIcon({
  favoured,
  words,
  size = 'medium',
  quiet = false,
}: {
  favoured: boolean;
  words: { tile: string; icons: { favoured: IconName | SetIconName; disfavoured: IconName | SetIconName } };
  size?: keyof typeof SIZES;
  /** Beside words that say the standing themselves (the patron's page and its pop-up): the icon is not read. */
  quiet?: boolean;
}) {
  return (
    <span className={`patron-icon${favoured ? '' : ' patron-icon--disfavoured'}`} {...(quiet ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `${words.tile}, ${favoured ? 'favoured' : 'in disfavour'}` })}>
      <Icon name={favoured ? words.icons.favoured : words.icons.disfavoured} size={SIZES[size]} />
    </span>
  );
}
