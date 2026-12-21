import './PatronMask.css';

/**
 * **Patron mask** (loop 9b, MP-5 #993; mt-31 to mt-34; page 84, frames 84-N1 and 84-N1b, approved 2026-12-10; sitting
 * B, B3): the patron's standing at a glance, beside the patron's name. Favoured: a smiling mask glowing gold;
 * disfavoured: a frowning mask glowing violet. Drawn for the app in the icon set's style (filled shapes on its 512
 * grid; never copied from Francis's picture), the face and its glow from the `--glow-favoured` and `--glow-disfavoured`
 * tokens, the features in `--mask-ink`. A screen reader reads "Favoured" or "Disfavoured". Three sizes: `small` (24 px,
 * Pray's Notice), `medium` (32 px, the Serves tile), `large` (40 px, the patron's pop-up). Readers: `MagicTiles`'
 * Serves tile, `PatronSheet`, `PrayScreen`'s disfavour Notice.
 */
export function PatronMask({ favoured, size = 'medium' }: { favoured: boolean; size?: 'small' | 'medium' | 'large' }) {
  return (
    <span className={`patron-mask patron-mask--${favoured ? 'favoured' : 'disfavoured'} patron-mask--${size}`} role="img" aria-label={favoured ? 'Favoured' : 'Disfavoured'}>
      <svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
        <path className="patron-mask__face" d="M96 112C176 70 336 70 416 112C442 258 402 378 330 434C296 460 216 460 182 434C110 378 70 258 96 112Z" />
        <path className="patron-mask__ink" d={favoured ? SMILE : FROWN} />
      </svg>
    </span>
  );
}

// The features, one filled path each way: almond eyes, then brows and mouth. Smiling: arched brows, an upturned
// crescent. Frowning: brows slanting down to the nose, a downturned crescent.
const EYES = 'M138 240C164 206 214 206 238 240C214 268 164 268 138 240Z M274 240C298 206 348 206 374 240C348 268 298 268 274 240Z';
const SMILE = `${EYES} M132 186C162 144 218 144 242 182C212 168 166 168 132 186Z M270 182C294 144 350 144 380 186C346 168 300 168 270 182Z M156 312C198 404 314 404 356 312C314 356 198 356 156 312Z`;
const FROWN = `${EYES} M124 158L246 200L238 226L116 184Z M388 158L266 200L274 226L396 184Z M156 404C198 312 314 312 356 404C314 366 198 366 156 404Z`;
