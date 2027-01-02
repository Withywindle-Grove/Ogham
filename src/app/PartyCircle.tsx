// The party circle (S12 of the whole-Scene plan; mc-1, mc-5, mc-6; pictures R1 and page 16 T10): one character in the
// marching order. Circles only (#1128; Francis, 11 Dec 2026, ruled in for 20 Dec without a drawing): the portrait, or
// initials (two letters where they clash, mc-5); a lit light's ring draining round it in the lit-light glow, its halo
// still (mc-6), and a flame on its badge; at the top left the mark of who is hurt (#1284). No name, hit points, light words or statuses beside it: the whole circle is
// one button whose label says them to a screen reader (only what this viewer may see, hard rule 5), and a tap opens
// the character overview, which shows them. No "You" tag (ds-12).
import type { Db } from '../core/supabase.ts';
import type { Hurt } from '../modules/characters/hp.ts';
import { ringArc } from '../modules/expedition/statusLook.ts';
import { Icon, StatusIcon, type IconName } from '../ui/icons.tsx';
import { Portrait } from './Portrait.tsx';
import './PartyCircle.css';

export interface CircleLight {
  name: string;
  /** The share left, 0 to 1 (1: a light that never runs out). */
  fraction: number;
  /** Near its end: the ring in the warning colour. */
  low: boolean;
}

/** The light's ring, drawn in a 100-unit box with a 5-unit stroke (the Status ring's maths, `ringArc`). */
const RING_BOX = 100;
const RING_STROKE = 5;

export function PartyCircle({
  db,
  campaignId,
  name,
  initials,
  portraitAssetId,
  light,
  label,
  onOpen,
  you = false,
  toggle,
  icon,
  hurt = null,
}: {
  db: Db;
  campaignId: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
  light: CircleLight | null;
  /** What a screen reader hears for the whole circle: the name and the facts this viewer may see. */
  label: string;
  onOpen: () => void;
  /** The viewer's own character: the accent ring (page 97, 97-P1). */
  you?: boolean;
  /**
   * Variant **toggle** (LU4, #827; page 75, 75-B2): the circle as an on-off button (Who shares). Chosen: the 2 px
   * selected edge and a tick on the badge; left out: a dashed edge and the name muted. `words` under the name ("Full
   * share", "No share: a hireling"); `onOpen` toggles. Pressed for a screen reader when chosen.
   * Without `words` (#2254, who goes; M70): the circle alone, no name and no tick; chosen has the strong ring.
   */
  toggle?: { chosen: boolean; words?: string };
  /**
   * Variant **icon** (LU6, #829; page 75, 75-G2, P5): a symbol in the disc in place of a portrait or initials (Give to's
   * Party XP, the sack). With `toggle`, as any toggle.
   */
  icon?: IconName;
  /**
   * The mark at the top left (#1284; 137-1): a red skull for down, a drop for half of the hit points or less. Given only
   * where this viewer may see the character's hit points (hard rule 5); `label` says it in words.
   */
  hurt?: Hurt | null;
}) {
  const arc = light ? ringArc(light.fraction, RING_BOX, RING_STROKE) : null;
  return (
    <button
      type="button"
      className={`party-circle${light ? ' party-circle--lit' : ''}${light?.low ? ' party-circle--low' : ''}${you ? ' party-circle--you' : ''}${toggle ? ` party-circle--toggle${toggle.chosen ? '' : ' party-circle--out'}${toggle.words === undefined ? ' party-circle--bare' : ''}` : ''}`}
      onClick={onOpen}
      aria-label={label}
      aria-pressed={toggle ? toggle.chosen : undefined}
    >
      <span className="party-circle__mark" aria-hidden="true">
        {light && <span className="party-circle__halo" />}
        <span className="party-circle__disc">
          {icon ? (
            <span className="portrait portrait--large party-circle__icon">
              <Icon name={icon} size={28} />
            </span>
          ) : (
            <Portrait db={db} campaignId={campaignId} assetId={portraitAssetId} name={name} initials={initials} size="large" />
          )}
        </span>
        {arc && (
          <svg className="party-circle__ring" viewBox={`0 0 ${RING_BOX} ${RING_BOX}`}>
            <circle className="party-circle__track" cx={RING_BOX / 2} cy={RING_BOX / 2} r={arc.radius} strokeWidth={RING_STROKE} />
            <circle className="party-circle__arc" cx={RING_BOX / 2} cy={RING_BOX / 2} r={arc.radius} strokeWidth={RING_STROKE} strokeDasharray={arc.dash} />
          </svg>
        )}
        {light && (
          <span className="party-circle__badge">
            <StatusIcon name="flame" size={16} />
          </span>
        )}
        {hurt && (
          <span className={`party-circle__hurt party-circle__hurt--${hurt}`}>
            <StatusIcon name={hurt === 'down' ? 'skull' : 'drop'} size={16} />
          </span>
        )}
        {toggle?.chosen && toggle.words !== undefined && (
          <span className="party-circle__badge party-circle__badge--tick">
            <Icon name="check-mark" size={16} />
          </span>
        )}
      </span>
      {/* Variant toggle only (LU4; 75-B2): the name and the share in words under the circle. The marching order's
          circles carry neither (#1128). */}
      {toggle?.words !== undefined && (
        <>
          <span className={`party-circle__name${name.length > 20 ? ' party-circle__name--long' : ''}`} aria-hidden="true">
            {name}
          </span>
          <span className="party-circle__line party-circle__share" aria-hidden="true">
            {toggle.words}
          </span>
        </>
      )}
    </button>
  );
}
