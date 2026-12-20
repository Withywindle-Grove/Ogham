// The caller's banner (mc-76; S12; page 04 frames C3, C5 and C8, approved 2026-11-12): at the head of the marching
// order's card, the banner's mark between two flourishes, then "Caller" in small capitals and the character's name. The
// whole banner is one button. A press opens the party's characters as bare circles under it (no hirelings: a caller is
// a person), the caller now marked by a second ring in ink and the name in bold, and "No caller" as an empty dashed
// circle last; a press on one changes it at once (the caller of `onChoose` gives the Undo toast) and closes the
// circles; ✕ closes them with nothing changed. The caller is kept in the campaign's settings (the lead, 2026-11-14).
// The tile look (`look="tile"`; GP4 #1388; pp93-1, frame 93-22, approved 2026-12-18): the Caller tile at the top left of
// the GM's place page's right column: the banner's mark centred with no flourishes, "Caller" under it, then the name,
// wrapping, never cut. The tile draws no circles of its own: the page puts `CallerPicker`, the same circles, under it.
import type { Db } from '../core/supabase.ts';
import { Icon } from '../ui/icons.tsx';
import { CloseButton } from '../ui/parts.tsx';
import { Portrait } from './Portrait.tsx';
import './CallerBanner.css';

export interface CallerChoice {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
}

export function CallerBanner({
  db,
  campaignId,
  people,
  caller,
  open,
  onPress,
  onClose,
  onChoose,
  look = 'banner',
}: {
  db: Db;
  campaignId: string;
  /** The party's characters who may be the caller (no hirelings). */
  people: readonly CallerChoice[];
  /** The caller now (a character's id), or null for none. */
  caller: string | null;
  /** The circles are showing. */
  open: boolean;
  /** A press on the banner: opens the circles, or says why not. */
  onPress: () => void;
  onClose: () => void;
  onChoose: (id: string | null) => void;
  /** `tile`: the Caller tile (93-22): the mark alone, the words stacked, and no circles (the page draws them). */
  look?: 'banner' | 'tile';
}) {
  const name = people.find((p) => p.id === caller)?.name ?? 'No caller';
  const tile = look === 'tile';
  return (
    <div className={tile ? 'caller caller--tile' : 'caller'}>
      <button type="button" className="caller__banner" aria-label={`Caller: ${name}. Change the caller`} aria-expanded={open} onClick={onPress}>
        <span className="caller__mark" aria-hidden="true">
          {!tile && <span className="caller__flourish" />}
          <Icon name="knight-banner" size={tile ? 32 : 52} />
          {!tile && <span className="caller__flourish caller__flourish--right" />}
        </span>
        <span className="caller__who" aria-hidden="true">
          <span className="caller__word">Caller</span> <b className="caller__name">{name}</b>
        </span>
      </button>
      {open && !tile && <CallerPicker db={db} campaignId={campaignId} people={people} caller={caller} onClose={onClose} onChoose={onChoose} />}
    </div>
  );
}

/**
 * The party's circles to choose the caller (C8): each character, the caller now marked, and "No caller" last; ✕ closes
 * them with nothing changed. One part for the banner and the Caller tile (gm-place-page spec, The right column).
 */
export function CallerPicker({
  db,
  campaignId,
  people,
  caller,
  onClose,
  onChoose,
}: {
  db: Db;
  campaignId: string;
  people: readonly CallerChoice[];
  caller: string | null;
  onClose: () => void;
  onChoose: (id: string | null) => void;
}) {
  return (
    <div className="caller__choose" role="group" aria-label="Choose the caller">
      <CloseButton onClose={onClose} className="caller__close" />
      <div className="caller__circles">
        {people.map((p) => (
          <button key={p.id} type="button" className={`caller__pick${p.id === caller ? ' caller__pick--now' : ''}`} aria-label={p.id === caller ? `${p.name}, the caller now` : p.name} onClick={() => onChoose(p.id)}>
            <span className="caller__disc" aria-hidden="true">
              <Portrait db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} initials={p.initials} size="medium" />
            </span>
            <span className="caller__pick-name" aria-hidden="true">
              {p.name}
            </span>
          </button>
        ))}
        <button type="button" className={`caller__pick caller__pick--none${caller === null ? ' caller__pick--now' : ''}`} aria-label={caller === null ? 'No caller, the caller now' : 'No caller'} onClick={() => onChoose(null)}>
          <span className="caller__disc" aria-hidden="true">
            <span className="caller__empty" />
          </span>
          <span className="caller__pick-name" aria-hidden="true">
            No caller
          </span>
        </button>
      </div>
    </div>
  );
}
